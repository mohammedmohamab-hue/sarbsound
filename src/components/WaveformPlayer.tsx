import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { TakeRecord } from '../types';
import { downloadWavBase64, formatTimecode } from '../utils/audio';

interface WaveformPlayerProps {
  activeTake: TakeRecord | null;
  isGenerating: boolean;
  error: string | null;
  onGenerate: () => void;
  onDismissError: () => void;
}

const PLAYBACK_RATES = [0.9, 1.0, 1.1, 1.25];

export function WaveformPlayer({
  activeTake,
  isGenerating,
  error,
  onGenerate,
  onDismissError,
}: WaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [hoverProgress, setHoverProgress] = useState<number | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(activeTake?.durationSec ?? 0);

    if (activeTake?.audioUrl) {
      audio.src = activeTake.audioUrl;
      audio.playbackRate = playbackRate;
      audio.load();
    } else {
      audio.removeAttribute('src');
    }
  }, [activeTake?.id, activeTake?.audioUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const audio = audioRef.current;
      if (audio) {
        setCurrentTime(audio.currentTime);
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(audio.duration);
        }
      }
      if (isPlaying) {
        rafId = requestAnimationFrame(tick);
      }
    };
    if (isPlaying) {
      rafId = requestAnimationFrame(tick);
    }
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying]);

  // Draw sharp Sarb Academy cinema waveform on canvas (#D4FF00 Electric Lime active bars)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeTake) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    const width = rect.width;
    const height = rect.height;
    ctx.clearRect(0, 0, width, height);

    const peaks = activeTake.peaks;
    const barCount = peaks.length;
    const gap = 3;
    const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);
    const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
    const midY = height / 2;

    // Subtle monochrome centerline
    ctx.fillStyle = 'rgba(173, 165, 165, 0.16)';
    ctx.fillRect(0, midY - 0.5, width, 1);

    // Draw Hook -> Explainer transition marker in crisp White
    if (activeTake.hookSplitRatio > 0.08 && activeTake.hookSplitRatio < 0.85) {
      const splitX = Math.round(activeTake.hookSplitRatio * width);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(splitX, 6);
      ctx.lineTo(splitX, height - 6);
      ctx.stroke();
      ctx.restore();
    }

    // Draw sharp vertical amplitude bars
    for (let i = 0; i < barCount; i++) {
      const x = i * (barWidth + gap);
      const barCenterRatio = (x + barWidth / 2) / width;
      const barHeight = Math.max(4, peaks[i] * (height - 18));
      const y = midY - barHeight / 2;

      const isPlayed = barCenterRatio <= progress;
      const isHovered =
        hoverProgress !== null && barCenterRatio <= hoverProgress && !isPlayed;

      if (isPlayed) {
        ctx.fillStyle = '#D4FF00';
      } else if (isHovered) {
        ctx.fillStyle = 'rgba(212, 255, 0, 0.42)';
      } else {
        ctx.fillStyle = '#333333';
      }

      ctx.fillRect(x, y, barWidth, barHeight);
    }

    // Playhead bar
    if (progress > 0) {
      const playheadX = Math.min(width - 1, Math.max(1, progress * width));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(playheadX - 0.75, 2, 1.5, height - 4);
    }
  }, [activeTake, currentTime, duration, hoverProgress]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !activeTake) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        if (audio.ended) {
          audio.currentTime = 0;
        }
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleRestart = async () => {
    const audio = audioRef.current;
    if (!audio || !activeTake) return;
    audio.currentTime = 0;
    setCurrentTime(0);
    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const audio = audioRef.current;
    const canvas = canvasRef.current;
    if (!audio || !canvas || duration <= 0) return;

    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  };

  const handleCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    setHoverProgress(
      Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    );
  };

  const safeSlug = (activeTake?.title || 'sarb-take')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  return (
    <section
      aria-label="Studio Acoustic Player"
      className="rounded-sm border border-[#262626] bg-[#101010] p-5"
    >
      <audio
        ref={audioRef}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(duration);
        }}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />

      {/* Error State Banner */}
      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-3 rounded-sm border border-red-500/40 bg-red-950/35 px-4 py-3 text-sm text-red-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="w-4 h-4 text-red-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="text-xs font-bold text-red-300 hover:text-white whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top Metadata Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-[#FFFFFF] truncate">
            {isGenerating
              ? 'Synthesizing Studio Audio...'
              : activeTake
                ? activeTake.title
                : 'Acoustic Monitor Ready'}
          </h3>
          <div className="text-xs text-[#ADA5A5] mt-0.5 flex items-center gap-2 flex-wrap">
            {activeTake ? (
              <>
                <span className="text-[#E6E6E6] font-medium">
                  Sarb Host
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {(activeTake.sampleRate / 1000).toFixed(0)}kHz 16-bit WAV
                </span>
                <span aria-hidden="true">·</span>
                <span>YouTube</span>
                <span aria-hidden="true">·</span>
                <span>
                  {activeTake.model === 'gemini-3.8-flash-lite-tts'
                    ? 'Voice Lock'
                    : 'Expressive FX'}
                </span>
              </>
            ) : (
              <span>
                Locked Sarb Host synthesis renders your opening hook and explanatory body into a crisp 24kHz WAV master.
              </span>
            )}
          </div>
        </div>

        {/* Timecode Readout */}
        <div className="font-mono-tabular text-xs shrink-0">
          <span className="text-[#D4FF00] font-semibold">
            {formatTimecode(currentTime)}
          </span>
          <span className="text-[#525252] mx-1.5">/</span>
          <span className="text-[#ADA5A5]">{formatTimecode(duration)}</span>
        </div>
      </div>

      {/* Waveform Stage */}
      <div className="relative rounded-sm bg-[#000000] border border-[#262626] px-4 py-3 min-h-[104px] flex flex-col justify-center">
        {isGenerating ? (
          <div className="space-y-3 py-2" aria-busy="true">
            <div className="flex items-center gap-1 h-12">
              {Array.from({ length: 48 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex-1 bg-[#D4FF00]/30 animate-pulse"
                  style={{
                    height: `${24 + Math.abs(Math.sin(idx * 0.55)) * 68}%`,
                    animationDelay: `${(idx % 8) * 90}ms`,
                  }}
                />
              ))}
            </div>
            <div className="flex items-center justify-center gap-2 text-xs text-[#E6E6E6]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4FF00]" />
              <span>
                Rendering White Saudi articulation and Hook-to-Explainer transition...
              </span>
            </div>
          </div>
        ) : activeTake ? (
          <>
            <canvas
              ref={canvasRef}
              onClick={handleSeek}
              onMouseMove={handleCanvasMove}
              onMouseLeave={() => setHoverProgress(null)}
              aria-label="Audio waveform scrubber"
              className="w-full h-[76px] cursor-pointer block"
            />
            {activeTake.hookSplitRatio > 0.08 &&
              activeTake.hookSplitRatio < 0.85 && (
                <div className="flex items-center justify-between text-[11px] text-[#ADA5A5] mt-1.5 select-none">
                  <span>01. Opening Hook (Fast & Punchy)</span>
                  <span className="text-[#D4FF00] font-mono-tabular">
                    Pace transition · {Math.round(activeTake.hookSplitRatio * 100)}%
                  </span>
                  <span>02. Explanatory Body (Rhythmic)</span>
                </div>
              )}
          </>
        ) : (
          <div className="py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-[#ADA5A5]">
              <Volume2 className="w-5 h-5 text-[#ADA5A5] shrink-0" aria-hidden="true" />
              <p className="text-xs leading-relaxed">
                No audio take rendered yet. Click Generate Audio to audition the active script in modern White Saudi dialect.
              </p>
            </div>
            <button
              type="button"
              onClick={onGenerate}
              className="px-4 py-2.5 min-h-[40px] rounded-sm bg-[#D4FF00] hover:bg-[#c5ee00] text-[#101010] text-xs font-bold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4FF00]"
            >
              Generate Audio
            </button>
          </div>
        )}
      </div>

      {/* Transport Controls */}
      {activeTake && !isGenerating && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-sm bg-[#D4FF00] hover:bg-[#c5ee00] text-[#101010] text-xs font-bold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4FF00]"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  Play Take
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleRestart}
              aria-label="Restart take from beginning"
              className="inline-flex items-center justify-center w-10 h-10 rounded-sm border border-[#262626] bg-[#000000] text-[#E6E6E6] hover:text-[#FFFFFF] hover:border-[#404040] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4FF00]"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            {/* Playback Speed Segmented Bar */}
            <div
              role="group"
              aria-label="Playback speed"
              className="flex items-center gap-0.5 p-1 rounded-sm bg-[#000000] border border-[#262626] ml-1"
            >
              {PLAYBACK_RATES.map((rate) => {
                const active = playbackRate === rate;
                return (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setPlaybackRate(rate)}
                    className={`px-2 py-1 text-[11px] font-mono-tabular rounded-sm transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#D4FF00] text-[#101010] font-bold'
                        : 'text-[#ADA5A5] hover:text-[#FFFFFF]'
                    }`}
                  >
                    {rate}x
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              downloadWavBase64(activeTake.audioBase64, `${safeSlug}.wav`)
            }
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-sm border border-[#262626] bg-[#171717] hover:border-[#D4FF00] text-[#FFFFFF] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4FF00]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download WAV
          </button>
        </div>
      )}
    </section>
  );
}
