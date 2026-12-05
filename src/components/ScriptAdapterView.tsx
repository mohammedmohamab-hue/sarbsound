import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Loader2,
  Play,
  Wand2,
} from 'lucide-react';
import { ADAPTER_STARTER_TOPICS } from '../data/presets';
import { AdaptedScriptResult } from '../types';

interface ScriptAdapterViewProps {
  onApplyToDesk: (result: AdaptedScriptResult, autoSynthesize: boolean) => void;
}

const DURATION_OPTIONS = [20, 35, 50];

export function ScriptAdapterView({ onApplyToDesk }: ScriptAdapterViewProps) {
  const [rawInput, setRawInput] = useState(ADAPTER_STARTER_TOPICS[0].prompt);
  const [targetSeconds, setTargetSeconds] = useState(35);
  const [isAdapting, setIsAdapting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AdaptedScriptResult | null>(null);

  const handleAdapt = async () => {
    if (!rawInput.trim() || isAdapting) return;
    setIsAdapting(true);
    setError(null);

    try {
      const res = await fetch('/api/script/adapt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawInput,
          targetSeconds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to adapt script.');
      }
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to adapt script right now.'
      );
    } finally {
      setIsAdapting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-[#FFFFFF] tracking-tight">
          Pan-Gulf Script Adapter
        </h1>
        <p className="text-sm text-[#ADA5A5] mt-1.5 max-w-2xl leading-relaxed">
          Paste rough English notes, a formal Arabic draft, or any editing topic. The adapter rewrites it in Sarb Academy’s locked YouTube Pan-Gulf voice—split into a high-energy opening hook and rhythmic explainer body with balanced cues.
        </p>
      </div>

      {/* Quick Starter Topics */}
      <div>
        <span className="block text-xs font-semibold text-[#ADA5A5] mb-2.5">
          Creator & Editing Starters
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {ADAPTER_STARTER_TOPICS.map((starter) => (
            <button
              key={starter.label}
              type="button"
              onClick={() => setRawInput(starter.prompt)}
              className="px-3 py-2 rounded-sm border border-[#262626] bg-[#101010] hover:border-[#D4FF00] text-xs font-medium text-[#E6E6E6] hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4FF00]"
            >
              {starter.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input Composer */}
      <div className="rounded-sm border border-[#262626] bg-[#101010] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label
            htmlFor="raw-adapter-input"
            className="text-xs font-semibold text-[#FFFFFF]"
          >
            Source Notes, Topic, or Formal Draft
          </label>
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#ADA5A5]">Target Length</span>
            <div
              role="radiogroup"
              aria-label="Target duration"
              className="flex items-center gap-1 p-1 rounded-sm bg-[#000000] border border-[#262626]"
            >
              {DURATION_OPTIONS.map((sec) => {
                const active = targetSeconds === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setTargetSeconds(sec)}
                    className={`px-2.5 py-1 text-xs font-mono-tabular rounded-sm transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#D4FF00] text-[#101010] font-bold'
                        : 'text-[#ADA5A5] hover:text-[#FFFFFF]'
                    }`}
                  >
                    {sec}s
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <textarea
          id="raw-adapter-input"
          rows={5}
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          placeholder="Example: Explain how to cut talking-head videos tighter with J-Cuts and L-Cuts..."
          className="w-full rounded-sm bg-[#000000] border border-[#262626] px-4 py-3 text-sm text-[#FFFFFF] placeholder:text-[#666666] leading-relaxed focus:outline-none focus:border-[#D4FF00] resize-y"
        />

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 text-xs text-red-300 bg-red-950/35 border border-red-500/40 rounded-sm px-3 py-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end">
          <button
            type="button"
            disabled={isAdapting || !rawInput.trim()}
            onClick={handleAdapt}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-sm bg-[#D4FF00] hover:bg-[#c5ee00] disabled:opacity-50 disabled:cursor-not-allowed text-[#101010] text-xs font-bold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4FF00]"
          >
            {isAdapting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Adapting Script...
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                Adapt to Sarb Voice
              </>
            )}
          </button>
        </div>
      </div>

      {/* Adapted Script Output */}
      {result && (
        <div className="rounded-sm border border-[#262626] bg-[#101010] p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#262626]">
            <div>
              <h2 className="text-base font-bold text-[#FFFFFF]">
                {result.title}
              </h2>
              {result.englishTerms.length > 0 && (
                <p className="text-xs text-[#D4FF00] mt-1 font-mono-tabular">
                  {result.englishTerms.join(' · ')}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onApplyToDesk(result, false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-sm border border-[#262626] bg-[#171717] hover:border-[#D4FF00] text-[#FFFFFF] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Load in Voice Desk
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onApplyToDesk(result, true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-sm bg-[#D4FF00] hover:bg-[#c5ee00] text-[#101010] text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Send & Generate Audio
              </button>
            </div>
          </div>

          <div className="space-y-5">
            <div>
              <span className="block text-xs font-semibold text-[#ADA5A5] mb-2">
                01. Opening Hook (High Energy)
              </span>
              <p
                dir="rtl"
                className="font-arabic text-base text-[#FFFFFF] leading-loose bg-[#000000] rounded-sm border border-[#262626] px-4 py-3.5"
              >
                {result.hookText}
              </p>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#ADA5A5] mb-2">
                02. Explanatory Body (Rhythmic)
              </span>
              <p
                dir="rtl"
                className="font-arabic text-base text-[#E6E6E6] leading-loose bg-[#000000] rounded-sm border border-[#262626] px-4 py-3.5"
              >
                {result.bodyText}
              </p>
            </div>

            {result.englishTranslation && (
              <div className="pt-3 border-t border-[#262626]">
                <span className="block text-xs font-semibold text-[#ADA5A5] mb-1.5">
                  English Reference Meaning
                </span>
                <p className="text-xs text-[#ADA5A5] leading-relaxed">
                  {result.englishTranslation}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
