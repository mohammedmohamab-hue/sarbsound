export function base64WavToObjectUrl(base64: string): string {
  const binaryStr = atob(base64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

export async function extractWaveformPeaks(
  base64: string,
  barCount = 96
): Promise<number[]> {
  try {
    const binaryStr = atob(base64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
    const channelData = audioBuffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
    const peaks: number[] = [];

    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      const end = Math.min(channelData.length, start + blockSize);
      let sumSquares = 0;
      let peak = 0;
      for (let j = start; j < end; j++) {
        const val = Math.abs(channelData[j]);
        if (val > peak) peak = val;
        sumSquares += val * val;
      }
      const rms = Math.sqrt(sumSquares / Math.max(1, end - start));
      // Blend RMS and peak for a natural studio broadcast meter look
      peaks.push(peak * 0.45 + rms * 0.55);
    }

    await ctx.close();

    const maxPeak = Math.max(...peaks, 0.01);
    return peaks.map((p) => Math.max(0.08, Math.min(1, p / maxPeak)));
  } catch {
    // Graceful visual fallback if decodeAudioData is unavailable
    return Array.from({ length: barCount }, (_, i) =>
      Math.max(0.15, Math.abs(Math.sin(i * 0.42)) * 0.75 + 0.15)
    );
  }
}

export interface VocalCueCounts {
  breaths: number;
  pauses: number;
  whispers: number;
  laughs: number;
  gasps: number;
  total: number;
}

export function countVocalCues(text: string): VocalCueCounts {
  const breaths = (text.match(/<breath>/gi) ?? []).length;
  const pauses = (text.match(/\[pause\]/gi) ?? []).length;
  const whispers = (text.match(/\[whisper\][\s\S]*?\[\/whisper\]/gi) ?? []).length;
  const laughs = (text.match(/<laugh>/gi) ?? []).length;
  const gasps = (text.match(/<gasp>/gi) ?? []).length;
  return {
    breaths,
    pauses,
    whispers,
    laughs,
    gasps,
    total: breaths + pauses + whispers + laughs + gasps,
  };
}

export function stripVocalCues(text: string): string {
  return text
    .replace(/<(breath|laugh|gasp)>/gi, ' ')
    .replace(/\[pause\]/gi, ' ')
    .replace(/\[\/?whisper\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function extractEnglishTechTerms(text: string): string[] {
  // Remove vocal cue tags like <breath>, <laugh>, <gasp>, [pause], [whisper] before scanning
  const cleaned = text
    .replace(/<[a-zA-Z]+>/g, ' ')
    .replace(/\[\/?(pause|whisper)\]/gi, ' ');
  const matches = cleaned.match(/\b[A-Za-z][A-Za-z0-9.+#/-]{1,}(?:\s+[A-Z][A-Za-z0-9.+#/-]+)*/g);
  if (!matches) return [];
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const m of matches) {
    const trimmed = m.trim().replace(/[.,!?;:]+$/, '');
    if (trimmed.length < 2) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(trimmed);
    }
  }
  return unique.slice(0, 14);
}

export function countWords(text: string): number {
  const cleaned = text
    .replace(/<[a-zA-Z]+>/g, ' ')
    .replace(/\[\/?(pause|whisper)\]/gi, ' ')
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

export function estimateSeconds(hookText: string, bodyText: string): {
  hookSec: number;
  bodySec: number;
  totalSec: number;
  hookSplitRatio: number;
} {
  const hookWords = countWords(hookText);
  const bodyWords = countWords(bodyText);
  // Punchy opening hook averages ~2.8 words/sec; expressive explainer averages ~2.25 words/sec
  const hookSec = hookWords > 0 ? Math.max(1, Math.round(hookWords / 2.7)) : 0;
  const bodySec = bodyWords > 0 ? Math.max(1, Math.round(bodyWords / 2.25)) : 0;
  const totalSec = hookSec + bodySec;
  const hookSplitRatio =
    totalSec > 0 && hookSec > 0 && bodySec > 0
      ? Math.min(0.55, Math.max(0.12, hookSec / totalSec))
      : 0;
  return { hookSec, bodySec, totalSec, hookSplitRatio };
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function downloadWavBase64(base64: string, filename: string): void {
  const url = base64WavToObjectUrl(base64);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.wav') ? filename : `${filename}.wav`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
