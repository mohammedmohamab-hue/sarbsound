import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Download,
  Play,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import { TakeRecord } from '../types';
import { downloadWavBase64, formatTimecode } from '../utils/audio';

interface TakesLibraryViewProps {
  takes: TakeRecord[];
  activeTakeId: string | null;
  onSelectTake: (take: TakeRecord) => void;
  onLoadIntoEditor: (take: TakeRecord) => void;
  onDeleteTake: (id: string) => void;
  onGoToDesk: () => void;
}

export function TakesLibraryView({
  takes,
  activeTakeId,
  onSelectTake,
  onLoadIntoEditor,
  onDeleteTake,
  onGoToDesk,
}: TakesLibraryViewProps) {
  const [query, setQuery] = useState('');

  const filteredTakes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return takes;
    return takes.filter(
      (take) =>
        take.title.toLowerCase().includes(q) ||
        take.hookText.toLowerCase().includes(q) ||
        take.bodyText.toLowerCase().includes(q)
    );
  }, [takes, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#FFFFFF] tracking-tight">
            Takes Library
          </h1>
          <p className="text-sm text-[#ADA5A5] mt-1">
            Review, audition, reload, or export rendered 24kHz WAV masters from this studio session.
          </p>
        </div>
        <span className="text-xs font-mono-tabular text-[#ADA5A5]">
          {takes.length} {takes.length === 1 ? 'take' : 'takes'} recorded
        </span>
      </div>

      {/* Search Bar */}
      {takes.length > 0 && (
        <div className="relative max-w-sm">
          <Search
            className="w-4 h-4 text-[#ADA5A5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search takes or script text..."
            aria-label="Search takes"
            className="w-full pl-9 pr-3 py-2 min-h-[40px] rounded-sm bg-[#101010] border border-[#262626] text-xs text-[#FFFFFF] placeholder:text-[#666666] focus:outline-none focus:border-[#D4FF00]"
          />
        </div>
      )}

      {/* Empty State */}
      {takes.length === 0 ? (
        <div className="rounded-sm border border-[#262626] bg-[#101010] px-6 py-14 text-center">
          <Volume2
            className="w-7 h-7 text-[#ADA5A5] mx-auto mb-3"
            aria-hidden="true"
          />
          <h2 className="text-sm font-bold text-[#FFFFFF]">
            No audio takes in this session yet
          </h2>
          <p className="text-xs text-[#ADA5A5] mt-1.5 max-w-md mx-auto leading-relaxed">
            Every synthesized voiceover take is archived here for instant playback and one-click WAV exports.
          </p>
          <button
            type="button"
            onClick={onGoToDesk}
            className="mt-5 px-4 py-2 min-h-[40px] rounded-sm bg-[#D4FF00] hover:bg-[#c5ee00] text-[#101010] text-xs font-bold transition-colors whitespace-nowrap shrink-0"
          >
            Open Voice Desk
          </button>
        </div>
      ) : filteredTakes.length === 0 ? (
        <div className="rounded-sm border border-[#262626] bg-[#101010] px-6 py-10 text-center text-xs text-[#ADA5A5]">
          No takes match your current search query.
        </div>
      ) : (
        <div className="rounded-sm border border-[#262626] bg-[#101010] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#262626] text-[11px] font-semibold text-[#ADA5A5]">
                  <th className="py-3 px-4 font-semibold">Take</th>
                  <th className="py-3 px-4 font-semibold">Recorded</th>
                  <th className="py-3 px-4 font-semibold text-right">Duration</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626] text-xs">
                {filteredTakes.map((take) => {
                  const isCurrent = take.id === activeTakeId;
                  const slug = take.title
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/(^-|-$)/g, '');
                  return (
                    <tr
                      key={take.id}
                      className={`transition-colors ${
                        isCurrent ? 'bg-[#171717]' : 'hover:bg-[#151515]'
                      }`}
                    >
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-bold text-[#FFFFFF] truncate">
                          {take.title}
                        </div>
                        <div
                          dir="rtl"
                          className="font-arabic text-[12px] text-[#ADA5A5] truncate mt-0.5"
                        >
                          {take.hookText || take.bodyText}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono-tabular text-[#ADA5A5]">
                        {take.createdAt}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right font-mono-tabular text-[#D4FF00] font-medium">
                        {formatTimecode(take.durationSec)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectTake(take)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-[#262626] bg-[#000000] hover:border-[#D4FF00] text-[#FFFFFF] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                          >
                            <Play className="w-3 h-3" aria-hidden="true" />
                            Audition
                          </button>
                          <button
                            type="button"
                            onClick={() => onLoadIntoEditor(take)}
                            title="Load script into editor"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-[#262626] bg-[#000000] hover:border-[#404040] text-[#E6E6E6] text-xs transition-colors whitespace-nowrap shrink-0"
                          >
                            <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                            Load
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadWavBase64(take.audioBase64, `${slug}.wav`)
                            }
                            aria-label={`Download ${take.title} WAV`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-sm border border-[#262626] bg-[#000000] hover:border-[#D4FF00] text-[#E6E6E6] hover:text-[#FFFFFF] transition-colors shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTake(take.id)}
                            aria-label={`Delete ${take.title}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-sm border border-[#262626] bg-[#000000] hover:border-red-500/60 hover:text-red-400 text-[#ADA5A5] transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
