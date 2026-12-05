import { useState } from 'react';
import { Lock, Mic } from 'lucide-react';

const PORTRAIT_SRC = '/src/assets/images/saudi_creator_portrait_1796320694863.jpg';

const LOCKED_SPECS: Array<{ label: string; value: string; accent?: boolean }> = [
  { label: 'Platform Cadence', value: 'YouTube · Structured authority' },
  { label: 'Opening Hook Pace', value: 'High Energy' },
  { label: 'Explainer Rhythm', value: 'Rhythmic' },
  { label: 'Dialect Texture', value: 'Pan-Gulf' },
  { label: 'Pauses & Whispers', value: 'Auto-Direct · Balanced' },
  { label: 'Voice Consistency', value: 'Voice Lock · #202642', accent: true },
];

export function PersonaSidebar() {
  const [imgError, setImgError] = useState(false);

  return (
    <aside
      aria-label="Locked Sarb Academy Voice Profile"
      className="w-full lg:w-[300px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#262626] bg-[#101010] flex flex-col"
    >
      {/* Talent Profile Header */}
      <div className="p-5 border-b border-[#262626]">
        <div className="flex items-center gap-3.5">
          <div className="w-14 h-14 rounded-sm overflow-hidden shrink-0 bg-[#000000] border border-[#262626] flex items-center justify-center">
            {!imgError ? (
              <img
                src={PORTRAIT_SRC}
                alt="Portrait of a 25-year-old Saudi male creator in a dark acoustic studio"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Mic className="w-6 h-6 text-[#ADA5A5]" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-[#FFFFFF] leading-snug truncate">
              Tariq — Sarb Host
            </h2>
            <p className="text-xs text-[#ADA5A5] mt-1 flex items-center gap-1.5 flex-wrap">
              <span>Pan-Gulf</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-[#D4FF00]">24kHz WAV</span>
            </p>
          </div>
        </div>
      </div>

      {/* Locked Mandatory Voice Settings Spec Sheet */}
      <div className="p-5 space-y-5 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#FFFFFF]">
            Locked Studio Profile
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D4FF00]">
            <Lock className="w-3 h-3" aria-hidden="true" />
            Enforced
          </span>
        </div>

        <dl className="divide-y divide-[#262626] border-y border-[#262626]">
          {LOCKED_SPECS.map((spec) => (
            <div
              key={spec.label}
              className="py-3 flex flex-col gap-0.5"
            >
              <dt className="text-[11px] font-medium text-[#ADA5A5]">
                {spec.label}
              </dt>
              <dd
                className={`text-xs font-semibold ${
                  spec.accent
                    ? 'text-[#D4FF00] font-mono-tabular'
                    : 'text-[#FFFFFF]'
                }`}
              >
                {spec.value}
              </dd>
            </div>
          ))}
        </dl>

        <p className="text-xs text-[#ADA5A5] leading-relaxed">
          All voice parameters are locked server-side to guarantee the same speaker voice, pacing, and Pan-Gulf delivery on every take.
        </p>
      </div>
    </aside>
  );
}
