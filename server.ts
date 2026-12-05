import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared Gemini client for script adaptation and dialect crafting
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client required for Gemini 3.8 TTS speechMetadata and speechConfig
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const FIXED_VOICE = 'Fenrir';
const FIXED_VOICE_SEED = 202642;
const LOCKED_PRIMARY_MODEL = 'gemini-3.8-flash-lite-tts';
const FALLBACK_TTS_MODEL = 'gemini-3.8-flash-tts';

// Mandatory locked Sarb Academy voice configuration
const LOCKED_HOOK_ENERGY =
  'High-energy, bright, fast-moving creator intro with enthusiastic upward inflection';
const LOCKED_EXPLAINER_RHYTHM =
  'Clear, expressive, and rhythmic explanatory pace with natural emphasis on key takeaways';
const LOCKED_DIALECT =
  'Neutral modern Saudi-Gulf (Pan-Gulf) conversational dialect suited for regional creator and tech audiences';
const LOCKED_PLATFORM_CADENCE =
  'YouTube tutorial cadence: confident teacher authority, structured rhythmic delivery, clear emphasis on technical terms';
const LOCKED_CUE_GUIDANCE =
  'Balanced creator pacing: add 2–3 natural [pause] beats before punchlines or transitions, 1–2 <breath> intakes, at most 1 short [whisper]...[/whisper] phrase (2–5 words) for an insider secret or aside if fitting, and at most 1 subtle <laugh> or <gasp> where genuinely natural.';

function mergeWavBuffers(buffers: Buffer[]): Buffer {
  if (buffers.length === 1) return buffers[0];

  const validBuffers = buffers.filter((b) => b.length > 44);
  if (validBuffers.length === 0) return buffers[0] ?? Buffer.alloc(0);
  if (validBuffers.length === 1) return validBuffers[0];

  const header = Buffer.from(validBuffers[0].subarray(0, 44));
  const pcmParts = validBuffers.map((buf) => {
    const hasRiff = buf.subarray(0, 4).toString('ascii') === 'RIFF';
    return hasRiff ? buf.subarray(44) : buf;
  });

  const combinedPcm = Buffer.concat(pcmParts);
  const totalDataLen = combinedPcm.length;
  header.writeUInt32LE(36 + totalDataLen, 4);
  header.writeUInt32LE(totalDataLen, 40);

  return Buffer.concat([header, combinedPcm]);
}

function getWavMetadata(wavBuffer: Buffer): {
  sampleRate: number;
  durationSec: number;
} {
  if (wavBuffer.length <= 44) {
    return { sampleRate: 24000, durationSec: 0 };
  }
  const hasRiff = wavBuffer.subarray(0, 4).toString('ascii') === 'RIFF';
  if (!hasRiff) {
    const sampleRate = 24000;
    const durationSec = wavBuffer.length / (sampleRate * 2);
    return { sampleRate, durationSec };
  }
  const sampleRate = wavBuffer.readUInt32LE(24) || 24000;
  const byteRate = wavBuffer.readUInt32LE(28) || sampleRate * 2;
  const dataSize = wavBuffer.length - 44;
  const durationSec = byteRate > 0 ? dataSize / byteRate : 0;
  return { sampleRate, durationSec };
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Gemini API access was denied. Please check your API key in the Settings > Secrets panel.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    const isDailyFreeTier =
      raw.includes('PerDay') || raw.includes('per day limit exceeded');
    if (isDailyFreeTier) {
      return {
        status: 429,
        message:
          'Daily Free Tier TTS quota reached (10 requests/day per model). Upgrade to a paid tier and select a billing-enabled API key in Settings > Secrets for higher limits.',
      };
    }
    return {
      status: 429,
      message:
        'Gemini API rate limit reached. Please wait a minute and try again, or select a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: `Requested Gemini model was not found: ${raw}`,
    };
  }
  return {
    status: 500,
    message: raw || 'An unexpected error occurred while calling Gemini.',
  };
}

interface CachedTtsEntry {
  audioBase64: string;
  sampleRate: number;
  durationSec: number;
  voiceName: string;
  model: string;
}

const TTS_CACHE_MAX = 30;
const ttsCache = new Map<string, CachedTtsEntry>();

function setTtsCache(key: string, value: CachedTtsEntry): void {
  if (ttsCache.has(key)) {
    ttsCache.delete(key);
  }
  ttsCache.set(key, value);
  if (ttsCache.size > TTS_CACHE_MAX) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
}

function prepareUnifiedTtsText(
  raw: string,
  allowVocalBursts: boolean
): { text: string; hasPause: boolean; hasWhisper: boolean } {
  const hasPause = /\[pause\]/i.test(raw);
  const hasWhisper = /\[whisper\][\s\S]*?\[\/whisper\]/i.test(raw);

  let out = raw;
  out = out.replace(/\[pause\]/gi, ' ... ');
  out = out.replace(/\[whisper\]([\s\S]*?)\[\/whisper\]/gi, '«$1»');
  out = out.replace(/\[\/?whisper\]/gi, '');

  if (!allowVocalBursts) {
    out = out.replace(/<(breath|laugh|gasp)>/gi, ' ');
  }

  return {
    text: out.replace(/\s{2,}/g, ' ').trim(),
    hasPause,
    hasWhisper,
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/voice/synthesize', async (req: Request, res: Response) => {
    try {
      const { hookText = '', bodyText = '' } = req.body ?? {};

      const cleanHook = typeof hookText === 'string' ? hookText.trim() : '';
      const cleanBody = typeof bodyText === 'string' ? bodyText.trim() : '';

      if (!cleanHook && !cleanBody) {
        res.status(400).json({
          error: 'Please enter a hook or explanatory script before generating audio.',
        });
        return;
      }

      if (cleanHook.length + cleanBody.length > 4500) {
        res.status(400).json({
          error: 'Script is too long. Please keep total script length under 4,500 characters.',
        });
        return;
      }

      const rawCombined =
        cleanHook && cleanBody
          ? `${cleanHook}\n\n${cleanBody}`
          : cleanHook || cleanBody;

      const cacheKey = JSON.stringify({
        rawCombined,
        voice: FIXED_VOICE,
        seed: FIXED_VOICE_SEED,
        model: LOCKED_PRIMARY_MODEL,
      });

      const cached = ttsCache.get(cacheKey);
      if (cached) {
        res.json({
          ...cached,
          mimeType: 'audio/wav',
          cached: true,
        });
        return;
      }

      const pacingRule =
        cleanHook && cleanBody
          ? `Deliver the opening paragraph with: ${LOCKED_HOOK_ENERGY}. Then transition smoothly for the remaining paragraphs into: ${LOCKED_EXPLAINER_RHYTHM}.`
          : cleanHook
            ? `Delivery pacing: ${LOCKED_HOOK_ENERGY}.`
            : `Delivery pacing: ${LOCKED_EXPLAINER_RHYTHM}.`;

      const runTtsForModel = async (targetModel: string, useSeed: boolean) => {
        const allowBursts = targetModel === FALLBACK_TTS_MODEL;
        const prepared = prepareUnifiedTtsText(rawCombined, allowBursts);
        const pauseRule = prepared.hasPause
          ? ' Honor every "..." with a clean, deliberate 0.45-second studio silence pause.'
          : '';
        const whisperRule = prepared.hasWhisper
          ? ' Deliver any phrase enclosed in «guillemets» in a slightly softer, close-mic intimate tone without changing the speaker voice.'
          : '';
        const unifiedStyle =
          `Keep the exact same consistent prebuilt male studio voice timbre throughout (warm, confident, medium-low pitch, crisp studio articulation). Dialect: ${LOCKED_DIALECT}. Seamless natural pronunciation of English technical terms. ${LOCKED_PLATFORM_CADENCE}. ${pacingRule}${pauseRule}${whisperRule}`;

        return ttsAi.models.generateContent({
          model: targetModel,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: prepared.text,
                  speechMetadata: {
                    style: unifiedStyle,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            ...(useSeed ? { seed: FIXED_VOICE_SEED } : {}),
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: FIXED_VOICE },
              },
            },
          },
        });
      };

      const callWithSeedFallback = async (targetModel: string) => {
        try {
          return await runTtsForModel(targetModel, true);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (/seed/i.test(msg)) {
            return await runTtsForModel(targetModel, false);
          }
          throw err;
        }
      };

      let usedModel = LOCKED_PRIMARY_MODEL;
      let response;
      try {
        response = await callWithSeedFallback(LOCKED_PRIMARY_MODEL);
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          usedModel = FALLBACK_TTS_MODEL;
          response = await callWithSeedFallback(FALLBACK_TTS_MODEL);
        } else {
          throw firstErr;
        }
      }

      const responseParts = response.candidates?.[0]?.content?.parts ?? [];
      const audioBuffers: Buffer[] = [];

      for (const part of responseParts) {
        const inlineData = part.inlineData;
        if (inlineData?.data) {
          audioBuffers.push(Buffer.from(inlineData.data, 'base64'));
        }
      }

      if (audioBuffers.length === 0) {
        res.status(502).json({
          error:
            'The voice model returned no audio data for this script. Try simplifying unusual punctuation and generate again.',
        });
        return;
      }

      const finalWav = mergeWavBuffers(audioBuffers);
      const { sampleRate, durationSec } = getWavMetadata(finalWav);

      const entry: CachedTtsEntry = {
        audioBase64: finalWav.toString('base64'),
        sampleRate,
        durationSec: Number(durationSec.toFixed(2)),
        voiceName: FIXED_VOICE,
        model: usedModel,
      };
      setTtsCache(cacheKey, entry);

      res.json({
        ...entry,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      console.error('[TTS Error]', err);
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/script/direct-cues', async (req: Request, res: Response) => {
    try {
      const { hookText = '', bodyText = '' } = req.body ?? {};

      const cleanHook = typeof hookText === 'string' ? hookText.trim() : '';
      const cleanBody = typeof bodyText === 'string' ? bodyText.trim() : '';

      if (!cleanHook && !cleanBody) {
        res.status(400).json({
          error: 'Write a hook or explanatory body before auto-directing vocal cues.',
        });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Add natural voiceover performance cues to this modern Pan-Gulf / White Saudi script without changing or translating the spoken words.\n\nPlatform cadence: ${LOCKED_PLATFORM_CADENCE}\nCue density rule: ${LOCKED_CUE_GUIDANCE}\n\nOpening Hook:\n"""\n${cleanHook}\n"""\n\nExplanatory Body:\n"""\n${cleanBody}\n"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are a veteran Arabic broadcast voice director for Sarb Academy.
Your job is ONLY to annotate an existing script with natural spoken performance tags so TTS sounds remarkably human, rhythmic, and studio-directed.
Allowed tags (use ONLY these exact tokens):
- [pause] — a crisp dramatic pause/beat before a reveal, answer, or key takeaway.
- <breath> — a natural close-mic breath intake before a punchy phrase or transition.
- [whisper]...[/whisper] — wraps a short 2–6 word aside/secret phrase (like "السر الحقيقي هنا" or "صدقني") to be spoken in a warm, intimate close-mic whisper. NEVER wrap a full paragraph in [whisper].
- <laugh> — a subtle, warm relatable chuckle ONLY if a phrase is genuinely playful or ironic.
- <gasp> — a quick hook intake ONLY if there is a surprising fact.

Strict rules:
1. Preserve 100% of the original Arabic wording and English technical terms verbatim—do NOT rewrite, add, or delete words.
2. Remove any duplicate/messy tags first, then place clean, tasteful tags strictly following the requested cue density rule.
3. If hookText or bodyText was empty, return it empty.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hookText: {
                type: Type.STRING,
                description: 'Opening hook with natural vocal cues inserted.',
              },
              bodyText: {
                type: Type.STRING,
                description: 'Explanatory body with natural vocal cues inserted.',
              },
            },
            required: ['hookText', 'bodyText'],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      const parsed = JSON.parse(rawJson);

      res.json({
        hookText: typeof parsed.hookText === 'string' ? parsed.hookText : cleanHook,
        bodyText: typeof parsed.bodyText === 'string' ? parsed.bodyText : cleanBody,
      });
    } catch (err) {
      console.error('[Direct Cues Error]', err);
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/script/split', async (req: Request, res: Response) => {
    try {
      const {
        fullScript = '',
        includeCues = true,
      } = req.body ?? {};

      const cleanScript = typeof fullScript === 'string' ? fullScript.trim() : '';
      if (!cleanScript) {
        res.status(400).json({
          error: 'Paste or write your full script first so we can identify the Hook and Body.',
        });
        return;
      }

      if (cleanScript.length > 4500) {
        res.status(400).json({
          error: 'Script is too long. Please keep total length under 4,500 characters.',
        });
        return;
      }

      const cueDirective = includeCues
        ? `Additionally, annotate the split hookText and bodyText with natural voiceover performance cues (${LOCKED_CUE_GUIDANCE}) using ONLY these exact tokens: [pause], <breath>, [whisper]...[/whisper], <laugh>, <gasp>. Never alter, translate, or remove any spoken word.`
        : `Do NOT add any extra tags or rewrite any words—preserve the exact original Arabic and English words verbatim.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Split the following single spoken voiceover script into its Opening Hook (high-energy, fast-moving attention-grabber, typically the first 1–2 sentences) and its Explanatory Body (the rest of the explanation).\n\nPlatform cadence: ${LOCKED_PLATFORM_CADENCE}\n\nFull Script:\n"""\n${cleanScript}\n"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are a precision Arabic/English broadcast voiceover director for Sarb Academy.
Your job is to take a creator's single continuous script and find the exact natural boundary between:
1. hookText: The opening hook (usually the first 1–2 punchy sentences, question, or bold claim meant to be spoken fast and punchy).
2. bodyText: The remaining explanatory sentences meant to be spoken in a clear, expressive, rhythmic explanatory pace.

Rules:
- Preserve 100% of the creator's original spoken words verbatim (do NOT summarize, delete, or rewrite sentences).
- If the script is very short (only 1 sentence), put it in hookText and leave bodyText empty.
- ${cueDirective}
- Also provide a concise 3–6 word title reflecting the topic of the script.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: 'Concise 3-6 word title for this voiceover take.',
              },
              hookText: {
                type: Type.STRING,
                description: 'The identified fast, punchy Opening Hook sentences verbatim from the script.',
              },
              bodyText: {
                type: Type.STRING,
                description: 'The remaining Explanatory Body sentences verbatim from the script.',
              },
            },
            required: ['title', 'hookText', 'bodyText'],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      const parsed = JSON.parse(rawJson);

      res.json({
        title: typeof parsed.title === 'string' ? parsed.title : '',
        hookText: typeof parsed.hookText === 'string' ? parsed.hookText : cleanScript,
        bodyText: typeof parsed.bodyText === 'string' ? parsed.bodyText : '',
      });
    } catch (err) {
      console.error('[Split Script Error]', err);
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/script/adapt', async (req: Request, res: Response) => {
    try {
      const {
        rawInput = '',
        targetSeconds = 30,
      } = req.body ?? {};

      const cleanInput = typeof rawInput === 'string' ? rawInput.trim() : '';
      if (!cleanInput) {
        res.status(400).json({
          error: 'Enter a topic, rough notes, or English script to adapt into Pan-Gulf / White Saudi.',
        });
        return;
      }

      const safeDuration = Math.min(90, Math.max(15, Number(targetSeconds) || 30));

      const cueInstruction = `3. Naturally weave in balanced studio performance cues (${LOCKED_CUE_GUIDANCE}) using ONLY these exact tokens: [pause], <breath>, [whisper]...[/whisper], <laugh>, <gasp>. Keep cues tasteful and never overdone.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Transform the following topic or draft into a ready-to-record spoken voiceover script for Sarb Academy (a 25-year-old Saudi male creator teaching video editing and digital craft).\n\nTarget duration: ~${safeDuration} seconds.\nDialect style: ${LOCKED_DIALECT}.\nPlatform tone: ${LOCKED_PLATFORM_CADENCE}.\nOpening Hook pace: ${LOCKED_HOOK_ENERGY}.\nExplainer rhythm: ${LOCKED_EXPLAINER_RHYTHM}.\n\nSource input:\n"""\n${cleanInput}\n"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are the lead scriptwriter for Sarb Academy — a bold, cinematic Saudi content creation & video editing brand.
Brand Voice Principles:
- Confident, not arrogant. Direct & punchy. Cut the fluff and get to the point immediately.
- Teacher, not a preacher: give practical, actionable value every time.
- Natural, conversational modern White Saudi Arabic (لهجة سعودية بيضاء عصرية وطبيعية جداً — NOT stiff Modern Standard Arabic, and NOT exaggerated slang).
Rules:
1. Split the script into two distinct beats:
   - hookText: A fast-paced, punchy 1–2 sentence opening hook that grabs attention immediately.
   - bodyText: A clear, expressive, rhythmic 3–5 sentence explanation like a sharp creator friend teaching real craft.
2. Keep genuine English technical terms in clean Latin English script (e.g., Timeline, B-Roll, Color Grading, LUT, J-Cut, Bitrate, Keyframes, API, Latency) right inside the Arabic sentences—exactly how modern Saudi creators naturally code-switch.
${cueInstruction}
4. Provide a concise English title, an English translation summary, and the list of key English technical terms used in the script.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: 'Concise 3-6 word English title for this tech voiceover take.',
              },
              hookText: {
                type: Type.STRING,
                description: 'Fast-paced punchy opening hook in modern White Saudi dialect with natural English tech terms.',
              },
              bodyText: {
                type: Type.STRING,
                description: 'Clear, rhythmic explanatory body in modern White Saudi dialect with natural English tech terms.',
              },
              englishTerms: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Key English technical terms embedded in the Arabic script.',
              },
              englishTranslation: {
                type: Type.STRING,
                description: 'Clean natural English translation of the full script for reference.',
              },
            },
            required: ['title', 'hookText', 'bodyText', 'englishTerms', 'englishTranslation'],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      const parsed = JSON.parse(rawJson);

      res.json({
        title: parsed.title || 'Adapted White Saudi Script',
        hookText: parsed.hookText || '',
        bodyText: parsed.bodyText || '',
        englishTerms: Array.isArray(parsed.englishTerms) ? parsed.englishTerms : [],
        englishTranslation: parsed.englishTranslation || '',
      });
    } catch (err) {
      console.error('[Script Adapt Error]', err);
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sada Studio listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
