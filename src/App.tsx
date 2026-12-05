import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eraser,
  Loader2,
  Play,
  Plus,
  Scissors,
  Wand2,
} from 'lucide-react';
import { PersonaSidebar } from './components/PersonaSidebar';
import { ScriptAdapterView } from './components/ScriptAdapterView';
import { TakesLibraryView } from './components/TakesLibraryView';
import { WaveformPlayer } from './components/WaveformPlayer';
import { SCRIPT_TEMPLATES } from './data/presets';
import { AdaptedScriptResult, TakeRecord, WorkspaceTab } from './types';
import {
  base64WavToObjectUrl,
  countVocalCues,
  countWords,
  estimateSeconds,
  extractEnglishTechTerms,
  extractWaveformPeaks,
  stripVocalCues,
} from './utils/audio';

type ComposerMode = 'split' | 'single';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('desk');
  const [composerMode, setComposerMode] = useState<ComposerMode>('single');

  const initialTemplate = SCRIPT_TEMPLATES[0];
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    initialTemplate.id
  );
  const [scriptTitle, setScriptTitle] = useState(initialTemplate.title);
  const [hookText, setHookText] = useState(initialTemplate.hookText);
  const [bodyText, setBodyText] = useState(initialTemplate.bodyText);
  const [fullScriptText, setFullScriptText] = useState(
    `${initialTemplate.hookText}\n\n${initialTemplate.bodyText}`
  );
  const [englishTranslation, setEnglishTranslation] = useState(
    initialTemplate.englishTranslation
  );
  const [showTranslation, setShowTranslation] = useState(false);

  const [takes, setTakes] = useState<TakeRecord[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDirectingCues, setIsDirectingCues] = useState(false);
  const [isSplitting, setIsSplitting] = useState(false);
  const [synthError, setSynthError] = useState<string | null>(null);

  const hookRef = useRef<HTMLTextAreaElement | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const blobUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const activeTake = useMemo(
    () => takes.find((t) => t.id === activeTakeId) ?? null,
    [takes, activeTakeId]
  );

  const activeCombinedText = useMemo(
    () =>
      composerMode === 'single' ? fullScriptText : `${hookText} ${bodyText}`,
    [composerMode, fullScriptText, hookText, bodyText]
  );

  const detectedTerms = useMemo(
    () => extractEnglishTechTerms(activeCombinedText),
    [activeCombinedText]
  );

  const cueCounts = useMemo(
    () => countVocalCues(activeCombinedText),
    [activeCombinedText]
  );

  const cueSummaryParts = useMemo(() => {
    const list: string[] = [];
    if (cueCounts.pauses > 0) {
      list.push(`${cueCounts.pauses} ${cueCounts.pauses === 1 ? 'pause' : 'pauses'}`);
    }
    if (cueCounts.breaths > 0) {
      list.push(`${cueCounts.breaths} ${cueCounts.breaths === 1 ? 'breath' : 'breaths'}`);
    }
    if (cueCounts.whispers > 0) {
      list.push(`${cueCounts.whispers} ${cueCounts.whispers === 1 ? 'whisper' : 'whispers'}`);
    }
    if (cueCounts.laughs > 0) {
      list.push(`${cueCounts.laughs} ${cueCounts.laughs === 1 ? 'laugh' : 'laughs'}`);
    }
    if (cueCounts.gasps > 0) {
      list.push(`${cueCounts.gasps} ${cueCounts.gasps === 1 ? 'gasp' : 'gasps'}`);
    }
    return list;
  }, [cueCounts]);

  const timingEstimate = useMemo(() => {
    if (composerMode === 'single') {
      return estimateSeconds('', fullScriptText);
    }
    return estimateSeconds(hookText, bodyText);
  }, [composerMode, fullScriptText, hookText, bodyText]);

  const totalWordCount = useMemo(
    () => countWords(activeCombinedText),
    [activeCombinedText]
  );

  const switchComposerMode = (nextMode: ComposerMode) => {
    if (nextMode === composerMode) return;
    if (nextMode === 'single') {
      const merged = [hookText.trim(), bodyText.trim()]
        .filter(Boolean)
        .join('\n\n');
      setFullScriptText(merged);
    }
    setComposerMode(nextMode);
    setSynthError(null);
  };

  const handleSelectTemplate = (templateId: string) => {
    const found = SCRIPT_TEMPLATES.find((t) => t.id === templateId);
    if (!found) return;
    setSelectedTemplateId(found.id);
    setScriptTitle(found.title);
    setHookText(found.hookText);
    setBodyText(found.bodyText);
    setFullScriptText(`${found.hookText}\n\n${found.bodyText}`);
    setEnglishTranslation(found.englishTranslation);
    setSynthError(null);
  };

  const insertVocalCue = (
    target: 'hook' | 'body',
    cue: '<breath>' | '<laugh>' | '<gasp>' | '[pause]' | 'whisper'
  ) => {
    const el = target === 'hook' ? hookRef.current : bodyRef.current;
    const currentVal = target === 'hook' ? hookText : bodyText;
    const setter = target === 'hook' ? setHookText : setBodyText;

    if (cue === 'whisper') {
      if (!el) {
        setter(`${currentVal.trim()} [whisper]السر هنا[/whisper]`.trimStart());
        return;
      }
      const start = el.selectionStart ?? currentVal.length;
      const end = el.selectionEnd ?? currentVal.length;
      const selected = currentVal.slice(start, end);
      const inner = selected.trim() || 'السر هنا';
      const prefix = currentVal.slice(0, start);
      const suffix = currentVal.slice(end);
      const padLeft = prefix.length > 0 && !prefix.endsWith(' ') ? ' ' : '';
      const padRight = suffix.length > 0 && !suffix.startsWith(' ') ? ' ' : '';
      const wrapped = `[whisper]${inner}[/whisper]`;
      const updated = `${prefix}${padLeft}${wrapped}${padRight}${suffix}`;
      setter(updated);

      requestAnimationFrame(() => {
        el.focus();
        const innerStart = start + padLeft.length + '[whisper]'.length;
        el.setSelectionRange(innerStart, innerStart + inner.length);
      });
      return;
    }

    if (!el) {
      setter(`${currentVal.trim()} ${cue} `.trimStart());
      return;
    }

    const start = el.selectionStart ?? currentVal.length;
    const end = el.selectionEnd ?? currentVal.length;
    const prefix = currentVal.slice(0, start);
    const suffix = currentVal.slice(end);
    const padLeft = prefix.length > 0 && !prefix.endsWith(' ') ? ' ' : '';
    const padRight = suffix.length > 0 && !suffix.startsWith(' ') ? ' ' : '';
    const updated = `${prefix}${padLeft}${cue}${padRight}${suffix}`;
    setter(updated);

    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + padLeft.length + cue.length + padRight.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const runAutoSplitScript = useCallback(
    async (
      rawScript: string,
      includeCues: boolean
    ): Promise<{ title: string; hookText: string; bodyText: string }> => {
      const res = await fetch('/api/script/split', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullScript: rawScript,
          includeCues,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to split script into Hook and Body.');
      }
      return {
        title: typeof data.title === 'string' ? data.title : '',
        hookText: typeof data.hookText === 'string' ? data.hookText : rawScript,
        bodyText: typeof data.bodyText === 'string' ? data.bodyText : '',
      };
    },
    []
  );

  const runAutoDirectCues = useCallback(
    async (
      sourceHook: string,
      sourceBody: string
    ): Promise<{ hookText: string; bodyText: string }> => {
      const res = await fetch('/api/script/direct-cues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hookText: sourceHook,
          bodyText: sourceBody,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to auto-direct vocal cues.');
      }
      return {
        hookText: typeof data.hookText === 'string' ? data.hookText : sourceHook,
        bodyText: typeof data.bodyText === 'string' ? data.bodyText : sourceBody,
      };
    },
    []
  );

  const handleSplitFullScriptClick = async () => {
    const cleanFull = fullScriptText.trim();
    if (!cleanFull) {
      setSynthError(
        'Paste or write your full script first so we can identify the Hook and Body.'
      );
      return;
    }

    setIsSplitting(true);
    setSynthError(null);
    try {
      const shouldAddCues = countVocalCues(cleanFull).total === 0;
      const result = await runAutoSplitScript(cleanFull, shouldAddCues);
      setHookText(result.hookText);
      setBodyText(result.bodyText);
      setFullScriptText(
        [result.hookText, result.bodyText].filter(Boolean).join('\n\n')
      );
      if (result.title && !selectedTemplateId) {
        setScriptTitle(result.title);
      }
      setComposerMode('split');
    } catch (err) {
      setSynthError(
        err instanceof Error
          ? err.message
          : 'Unable to split script right now.'
      );
    } finally {
      setIsSplitting(false);
    }
  };

  const handleAutoDirectClick = async () => {
    if (composerMode === 'single') {
      await handleSplitFullScriptClick();
      return;
    }

    const cleanHook = hookText.trim();
    const cleanBody = bodyText.trim();
    if (!cleanHook && !cleanBody) {
      setSynthError(
        'Enter text in the Opening Hook or Explanatory Body before auto-directing cues.'
      );
      return;
    }

    setIsDirectingCues(true);
    setSynthError(null);
    try {
      const directed = await runAutoDirectCues(cleanHook, cleanBody);
      setHookText(directed.hookText);
      setBodyText(directed.bodyText);
    } catch (err) {
      setSynthError(
        err instanceof Error
          ? err.message
          : 'Unable to add automatic vocal cues right now.'
      );
    } finally {
      setIsDirectingCues(false);
    }
  };

  const handleClearCues = () => {
    if (composerMode === 'single') {
      setFullScriptText((prev) => stripVocalCues(prev));
    } else {
      setHookText((prev) => stripVocalCues(prev));
      setBodyText((prev) => stripVocalCues(prev));
    }
  };

  const synthesizeScript = useCallback(
    async (overrides?: {
      title?: string;
      hookText?: string;
      bodyText?: string;
    }) => {
      let targetHook = (overrides?.hookText ?? hookText).trim();
      let targetBody = (overrides?.bodyText ?? bodyText).trim();
      let targetTitle =
        (overrides?.title ?? scriptTitle).trim() || 'Untitled Voiceover Take';

      const isSingleInput =
        !overrides && composerMode === 'single';

      if (isSingleInput) {
        if (!fullScriptText.trim()) {
          setSynthError(
            'Paste or write your script before generating audio.'
          );
          return;
        }
      } else if (!targetHook && !targetBody) {
        setSynthError(
          'Add text to either the Opening Hook or Explanatory Body before generating audio.'
        );
        return;
      }

      setActiveTab('desk');
      setIsGenerating(true);
      setSynthError(null);

      try {
        if (isSingleInput) {
          // Automatically identify Hook & Body and apply mandatory Balanced cues if none exist
          setIsSplitting(true);
          try {
            const cleanFull = fullScriptText.trim();
            const shouldAddCues = countVocalCues(cleanFull).total === 0;
            const splitRes = await runAutoSplitScript(cleanFull, shouldAddCues);
            targetHook = splitRes.hookText;
            targetBody = splitRes.bodyText;
            if (splitRes.title && !selectedTemplateId) {
              targetTitle = splitRes.title;
              setScriptTitle(splitRes.title);
            }
            setHookText(targetHook);
            setBodyText(targetBody);
            setFullScriptText(
              [targetHook, targetBody].filter(Boolean).join('\n\n')
            );
            setComposerMode('split');
          } finally {
            setIsSplitting(false);
          }
        } else {
          // Mandatory Auto-Direct Balanced cues when script has no cues yet
          const existingCues = countVocalCues(`${targetHook} ${targetBody}`).total;
          if (existingCues === 0) {
            setIsDirectingCues(true);
            try {
              const directed = await runAutoDirectCues(targetHook, targetBody);
              targetHook = directed.hookText;
              targetBody = directed.bodyText;
              setHookText(targetHook);
              setBodyText(targetBody);
              setFullScriptText(
                [targetHook, targetBody].filter(Boolean).join('\n\n')
              );
            } finally {
              setIsDirectingCues(false);
            }
          }
        }

        const res = await fetch('/api/voice/synthesize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            hookText: targetHook,
            bodyText: targetBody,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Voice synthesis failed.');
        }

        const audioUrl = base64WavToObjectUrl(data.audioBase64);
        blobUrlsRef.current.add(audioUrl);
        const peaks = await extractWaveformPeaks(data.audioBase64, 96);
        const splitInfo = estimateSeconds(targetHook, targetBody);

        const newTake: TakeRecord = {
          id: `take-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: targetTitle,
          hookText: targetHook,
          bodyText: targetBody,
          model: data.model || 'gemini-3.8-flash-lite-tts',
          durationSec: data.durationSec || splitInfo.totalSec,
          sampleRate: data.sampleRate || 24000,
          audioUrl,
          audioBase64: data.audioBase64,
          peaks,
          hookSplitRatio: splitInfo.hookSplitRatio,
          createdAt: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        };

        setTakes((prev) => [newTake, ...prev]);
        setActiveTakeId(newTake.id);
      } catch (err) {
        setSynthError(
          err instanceof Error
            ? err.message
            : 'Unable to synthesize audio. Please try again.'
        );
      } finally {
        setIsGenerating(false);
      }
    },
    [
      bodyText,
      composerMode,
      fullScriptText,
      hookText,
      runAutoDirectCues,
      runAutoSplitScript,
      scriptTitle,
      selectedTemplateId,
    ]
  );

  const handleApplyAdaptedScript = (
    adapted: AdaptedScriptResult,
    autoSynthesize: boolean
  ) => {
    setSelectedTemplateId(null);
    setScriptTitle(adapted.title);
    setHookText(adapted.hookText);
    setBodyText(adapted.bodyText);
    setFullScriptText(`${adapted.hookText}\n\n${adapted.bodyText}`);
    setEnglishTranslation(adapted.englishTranslation);
    setShowTranslation(Boolean(adapted.englishTranslation));
    setComposerMode('split');
    setActiveTab('desk');

    if (autoSynthesize) {
      void synthesizeScript({
        title: adapted.title,
        hookText: adapted.hookText,
        bodyText: adapted.bodyText,
      });
    }
  };

  const handleDeleteTake = (id: string) => {
    setTakes((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target) {
        URL.revokeObjectURL(target.audioUrl);
        blobUrlsRef.current.delete(target.audioUrl);
      }
      const next = prev.filter((t) => t.id !== id);
      if (activeTakeId === id) {
        setActiveTakeId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleLoadTakeIntoEditor = (take: TakeRecord) => {
    setSelectedTemplateId(null);
    setScriptTitle(take.title);
    setHookText(take.hookText);
    setBodyText(take.bodyText);
    setFullScriptText(`${take.hookText}\n\n${take.bodyText}`);
    setEnglishTranslation('');
    setComposerMode('split');
    setActiveTakeId(take.id);
    setActiveTab('desk');
  };

  const busy = isGenerating || isDirectingCues || isSplitting;

  return (
    <div className="min-h-screen bg-[#000000] text-[#FFFFFF] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract — Sarb Academy Bold & Edgy Header */}
      <header className="sticky top-0 z-30 h-16 px-6 border-b border-[#262626] bg-[#101010] flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('desk')}
          className="text-[18px] font-bold tracking-tight text-[#FFFFFF] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4FF00] rounded-sm"
        >
          Sarb Academy<span className="text-[#D4FF00]">.</span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Primary studio navigation"
          className="flex items-center gap-6 overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => setActiveTab('desk')}
            className={`py-1.5 text-sm border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4FF00] ${
              activeTab === 'desk'
                ? 'border-[#D4FF00] text-[#FFFFFF] font-bold'
                : 'border-transparent text-[#ADA5A5] hover:text-[#FFFFFF] font-medium'
            }`}
          >
            Voice Desk
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('adapter')}
            className={`py-1.5 text-sm border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4FF00] ${
              activeTab === 'adapter'
                ? 'border-[#D4FF00] text-[#FFFFFF] font-bold'
                : 'border-transparent text-[#ADA5A5] hover:text-[#FFFFFF] font-medium'
            }`}
          >
            Script Adapter
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('takes')}
            className={`py-1.5 text-sm border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4FF00] ${
              activeTab === 'takes'
                ? 'border-[#D4FF00] text-[#FFFFFF] font-bold'
                : 'border-transparent text-[#ADA5A5] hover:text-[#FFFFFF] font-medium'
            }`}
          >
            Takes Library{takes.length > 0 ? ` (${takes.length})` : ''}
          </button>
        </nav>

        {/* Zone 3: 1 primary CTA in Electric Lime #D4FF00 */}
        <div className="shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void synthesizeScript()}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-sm bg-[#D4FF00] hover:bg-[#c5ee00] disabled:opacity-60 disabled:cursor-not-allowed text-[#101010] text-xs font-bold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4FF00]"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                {isSplitting
                  ? 'Splitting Script...'
                  : isDirectingCues
                    ? 'Directing Cues...'
                    : 'Rendering...'}
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                Generate Audio
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Left Locked Voice Profile Sidebar */}
        <PersonaSidebar />

        {/* Right Primary Studio Viewport */}
        <main className="flex-1 min-w-0 px-6 py-7 lg:px-10 lg:py-8 overflow-y-auto bg-[#000000]">
          <div className="max-w-4xl mx-auto">
            {activeTab === 'desk' && (
              <div className="space-y-6">
                {/* Script Header & Template Switcher */}
                <div className="space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <label htmlFor="script-title-input" className="sr-only">
                        Take title
                      </label>
                      <input
                        id="script-title-input"
                        type="text"
                        value={scriptTitle}
                        onChange={(e) => {
                          setScriptTitle(e.target.value);
                          setSelectedTemplateId(null);
                        }}
                        placeholder="Untitled episode take..."
                        className="w-full bg-transparent text-2xl sm:text-[28px] font-bold text-[#FFFFFF] tracking-tight focus:outline-none placeholder:text-[#525252]"
                      />
                      <div className="mt-1.5 flex items-center gap-2 text-xs text-[#ADA5A5] flex-wrap">
                        <span className="text-[#D4FF00] font-semibold">
                          Pan-Gulf
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>YouTube</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {totalWordCount} words
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          ~{timingEstimate.totalSec}s est.
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          Voice Lock #202642
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Curated Sarb Academy White Saudi Creator Templates */}
                  <div
                    role="group"
                    aria-label="Sarb Academy creator script templates"
                    className="flex items-center gap-1.5 overflow-x-auto pb-1"
                  >
                    {SCRIPT_TEMPLATES.map((tpl) => {
                      const active = selectedTemplateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleSelectTemplate(tpl.id)}
                          className={`px-3 py-2 rounded-sm text-xs border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4FF00] ${
                            active
                              ? 'bg-[#171717] border-[#D4FF00] text-[#FFFFFF] font-bold'
                              : 'bg-[#101010] border-[#262626] text-[#ADA5A5] hover:text-[#FFFFFF] hover:border-[#404040] font-medium'
                          }`}
                        >
                          {tpl.title}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Script Composer (Supports Full Script Auto-Split OR Hook + Body) */}
                <section
                  aria-label="Script Composer"
                  className="rounded-sm border border-[#262626] bg-[#101010] divide-y divide-[#262626]"
                >
                  {/* Top Control Strip: Mode Switch + Auto-Split / Auto-Direct Actions */}
                  <div className="px-5 py-3 bg-[#0A0A0A] flex flex-wrap items-center justify-between gap-3">
                    <div
                      role="radiogroup"
                      aria-label="Script input mode"
                      className="inline-flex items-center gap-1 p-1 rounded-sm bg-[#000000] border border-[#262626]"
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={composerMode === 'single'}
                        onClick={() => switchComposerMode('single')}
                        className={`px-3 py-1.5 text-xs rounded-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4FF00] ${
                          composerMode === 'single'
                            ? 'bg-[#D4FF00] text-[#101010] font-bold'
                            : 'text-[#ADA5A5] hover:text-[#FFFFFF] font-medium'
                        }`}
                      >
                        Full Script (Auto-Split)
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={composerMode === 'split'}
                        onClick={() => switchComposerMode('split')}
                        className={`px-3 py-1.5 text-xs rounded-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4FF00] ${
                          composerMode === 'split'
                            ? 'bg-[#D4FF00] text-[#101010] font-bold'
                            : 'text-[#ADA5A5] hover:text-[#FFFFFF] font-medium'
                        }`}
                      >
                        Hook + Body
                      </button>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {cueCounts.total > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleClearCues}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-sm border border-[#262626] bg-[#000000] hover:border-[#404040] text-xs font-medium text-[#ADA5A5] hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0"
                        >
                          <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                          Clear Cues
                        </button>
                      )}

                      {composerMode === 'single' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSplitFullScriptClick()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[34px] rounded-sm border border-[#D4FF00]/70 bg-[#171717] hover:border-[#D4FF00] disabled:opacity-50 text-xs font-bold text-[#D4FF00] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4FF00]"
                        >
                          {isSplitting ? (
                            <>
                              <Loader2
                                className="w-3.5 h-3.5 animate-spin"
                                aria-hidden="true"
                              />
                              Splitting Hook & Body...
                            </>
                          ) : (
                            <>
                              <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
                              Auto-Split Hook & Body
                            </>
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAutoDirectClick()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-sm border border-[#D4FF00]/60 bg-[#171717] hover:border-[#D4FF00] disabled:opacity-50 text-xs font-bold text-[#D4FF00] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4FF00]"
                        >
                          {isDirectingCues ? (
                            <>
                              <Loader2
                                className="w-3.5 h-3.5 animate-spin"
                                aria-hidden="true"
                              />
                              Directing Cues...
                            </>
                          ) : (
                            <>
                              <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Auto-Direct Cues
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {composerMode === 'single' ? (
                    <div className="p-5 space-y-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <label
                          htmlFor="full-script-input"
                          className="text-xs font-bold text-[#FFFFFF]"
                        >
                          Full Script (One Block)
                        </label>
                        <span className="text-xs text-[#ADA5A5]">
                          Paste your full text — click Auto-Split or Generate Audio to separate the Hook and Body automatically
                        </span>
                      </div>

                      <textarea
                        id="full-script-input"
                        dir="rtl"
                        rows={7}
                        value={fullScriptText}
                        onChange={(e) => {
                          setFullScriptText(e.target.value);
                          setSelectedTemplateId(null);
                        }}
                        placeholder="الصق النص كامل هنا دفعة واحدة، والنظام راح يحدد لك الـ Hook السريع ويفصل الـ Body تلقائياً بدون ما يغير كلماتك..."
                        className="w-full font-arabic text-[16px] leading-[1.95] text-[#FFFFFF] bg-[#000000] border border-[#262626] rounded-sm px-4 py-3.5 placeholder:text-[#525252] focus:outline-none focus:border-[#D4FF00] resize-y"
                      />
                    </div>
                  ) : (
                    <>
                      {/* Stage 01: Opening Hook */}
                      <div className="p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                          <div>
                            <label
                              htmlFor="hook-script-input"
                              className="text-xs font-bold text-[#FFFFFF]"
                            >
                              01. Opening Hook
                            </label>
                            <span className="text-xs text-[#ADA5A5] ml-2.5">
                              Fast-paced & punchy ·{' '}
                              <span className="font-mono-tabular text-[#D4FF00]">
                                ~{timingEstimate.hookSec}s
                              </span>
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => insertVocalCue('hook', '[pause]')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#262626] bg-[#000000] hover:border-[#D4FF00] text-[11px] font-mono-tabular text-[#E6E6E6] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              pause
                            </button>
                            <button
                              type="button"
                              onClick={() => insertVocalCue('hook', '<breath>')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#262626] bg-[#000000] hover:border-[#D4FF00] text-[11px] font-mono-tabular text-[#E6E6E6] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              breath
                            </button>
                            <button
                              type="button"
                              onClick={() => insertVocalCue('hook', 'whisper')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#262626] bg-[#000000] hover:border-[#D4FF00] text-[11px] font-mono-tabular text-[#E6E6E6] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              whisper
                            </button>
                            <button
                              type="button"
                              onClick={() => insertVocalCue('hook', '<laugh>')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#262626] bg-[#000000] hover:border-[#D4FF00] text-[11px] font-mono-tabular text-[#E6E6E6] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              laugh
                            </button>
                            <button
                              type="button"
                              onClick={() => insertVocalCue('hook', '<gasp>')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#262626] bg-[#000000] hover:border-[#D4FF00] text-[11px] font-mono-tabular text-[#E6E6E6] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              gasp
                            </button>
                          </div>
                        </div>

                        <textarea
                          ref={hookRef}
                          id="hook-script-input"
                          dir="rtl"
                          rows={2}
                          value={hookText}
                          onChange={(e) => {
                            setHookText(e.target.value);
                            setSelectedTemplateId(null);
                          }}
                          placeholder="اكتب جملة البداية السريعة والجذابة هنا..."
                          className="w-full font-arabic text-[17px] leading-[1.9] text-[#FFFFFF] bg-[#000000] border border-[#262626] rounded-sm px-4 py-3 placeholder:text-[#525252] focus:outline-none focus:border-[#D4FF00] resize-y"
                        />
                      </div>

                      {/* Stage 02: Explanatory Body */}
                      <div className="p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                          <div>
                            <label
                              htmlFor="body-script-input"
                              className="text-xs font-bold text-[#FFFFFF]"
                            >
                              02. Explanatory Body
                            </label>
                            <span className="text-xs text-[#ADA5A5] ml-2.5">
                              Clear, expressive & rhythmic ·{' '}
                              <span className="font-mono-tabular text-[#E6E6E6]">
                                ~{timingEstimate.bodySec}s
                              </span>
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => insertVocalCue('body', '[pause]')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#262626] bg-[#000000] hover:border-[#D4FF00] text-[11px] font-mono-tabular text-[#E6E6E6] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              pause
                            </button>
                            <button
                              type="button"
                              onClick={() => insertVocalCue('body', '<breath>')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#262626] bg-[#000000] hover:border-[#D4FF00] text-[11px] font-mono-tabular text-[#E6E6E6] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              breath
                            </button>
                            <button
                              type="button"
                              onClick={() => insertVocalCue('body', 'whisper')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#262626] bg-[#000000] hover:border-[#D4FF00] text-[11px] font-mono-tabular text-[#E6E6E6] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              whisper
                            </button>
                            <button
                              type="button"
                              onClick={() => insertVocalCue('body', '<laugh>')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#262626] bg-[#000000] hover:border-[#D4FF00] text-[11px] font-mono-tabular text-[#E6E6E6] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              laugh
                            </button>
                            <button
                              type="button"
                              onClick={() => insertVocalCue('body', '<gasp>')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-[#262626] bg-[#000000] hover:border-[#D4FF00] text-[11px] font-mono-tabular text-[#E6E6E6] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              gasp
                            </button>
                          </div>
                        </div>

                        <textarea
                          ref={bodyRef}
                          id="body-script-input"
                          dir="rtl"
                          rows={4}
                          value={bodyText}
                          onChange={(e) => {
                            setBodyText(e.target.value);
                            setSelectedTemplateId(null);
                          }}
                          placeholder="اشرح الفكرة بأسلوب مباشر وعملي مع دمج المصطلحات الإنجليزية بشكل طبيعي..."
                          className="w-full font-arabic text-[16px] leading-[1.9] text-[#E6E6E6] bg-[#000000] border border-[#262626] rounded-sm px-4 py-3 placeholder:text-[#525252] focus:outline-none focus:border-[#D4FF00] resize-y"
                        />
                      </div>
                    </>
                  )}

                  {/* Bilingual Tech Terms, Active Cues & Optional English Meaning Bar */}
                  <div className="px-5 py-3.5 flex flex-col gap-2.5 bg-[#0A0A0A]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-[#ADA5A5] min-w-0 space-y-1">
                        <div>
                          <span className="text-[#FFFFFF] font-semibold mr-2">
                            English Terms:
                          </span>
                          {detectedTerms.length > 0 ? (
                            <span className="font-mono-tabular text-[#D4FF00]">
                              {detectedTerms.join(' · ')}
                            </span>
                          ) : (
                            <span className="text-[#666666]">
                              None detected in current script
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="text-[#FFFFFF] font-semibold mr-2">
                            Active Cues:
                          </span>
                          {cueSummaryParts.length > 0 ? (
                            <span className="font-mono-tabular text-[#E6E6E6]">
                              {cueSummaryParts.join(' · ')}
                            </span>
                          ) : (
                            <span className="text-[#ADA5A5]">
                              Will auto-place (Balanced) on Generate Audio
                            </span>
                          )}
                        </div>
                      </div>

                      {englishTranslation && (
                        <button
                          type="button"
                          onClick={() => setShowTranslation((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#ADA5A5] hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0"
                        >
                          {showTranslation ? (
                            <>
                              Hide English Meaning
                              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                            </>
                          ) : (
                            <>
                              Show English Meaning
                              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {showTranslation && englishTranslation && (
                      <p className="text-xs text-[#ADA5A5] leading-relaxed pt-2.5 border-t border-[#262626]">
                        {englishTranslation}
                      </p>
                    )}
                  </div>
                </section>

                {/* Studio Acoustic Waveform Player */}
                <WaveformPlayer
                  activeTake={activeTake}
                  isGenerating={isGenerating}
                  error={synthError}
                  onGenerate={() => void synthesizeScript()}
                  onDismissError={() => setSynthError(null)}
                />
              </div>
            )}

            {activeTab === 'adapter' && (
              <ScriptAdapterView onApplyToDesk={handleApplyAdaptedScript} />
            )}

            {activeTab === 'takes' && (
              <TakesLibraryView
                takes={takes}
                activeTakeId={activeTakeId}
                onSelectTake={(take) => {
                  setActiveTakeId(take.id);
                  setActiveTab('desk');
                }}
                onLoadIntoEditor={handleLoadTakeIntoEditor}
                onDeleteTake={handleDeleteTake}
                onGoToDesk={() => setActiveTab('desk')}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
