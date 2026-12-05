import { AlertTriangle, Globe2, Skull, Sparkles, Timer, Users } from 'lucide-react';
import { formatPlanetLabel, type PlanetObituary } from '../simulation/ecosystem';

interface ApocalypseOverlayProps {
  countdownSeconds: number | null;
  criticalReason: string | null;
  obituary: PlanetObituary | null;
  onRebirth: () => void;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  if (mins === 0) return `${secs} giây`;
  return `${mins} phút ${String(secs).padStart(2, '0')} giây`;
}

export function ApocalypseOverlay({
  countdownSeconds,
  criticalReason,
  obituary,
  onRebirth,
}: ApocalypseOverlayProps) {
  // State 1: Urgent 10-second countdown warning before explosion
  if (!obituary && countdownSeconds !== null && criticalReason) {
    return (
      <div
        role="alert"
        data-testid="apocalypse-warning"
        className="pointer-events-none fixed top-[146px] sm:top-[84px] inset-x-0 z-30 px-3 flex justify-center"
      >
        <div className="pointer-events-auto max-w-[520px] w-full rounded-2xl px-4 py-3 bg-[linear-gradient(180deg,rgba(127,29,29,0.94)_0%,rgba(69,10,10,0.94)_100%)] border border-rose-400/60 shadow-[0_14px_40px_rgba(220,38,38,0.45)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="font-display text-xs sm:text-sm font-extrabold text-white">
                CẢNH BÁO TẬN THẾ! Hành tinh sắp phát nổ!
              </div>
              <div className="text-[11px] text-rose-100 truncate">
                {criticalReason}
              </div>
            </div>
          </div>
          <div className="font-mono text-lg sm:text-xl font-extrabold text-amber-300 tabular-nums shrink-0">
            {Math.max(1, Math.ceil(countdownSeconds))}s
          </div>
        </div>
      </div>
    );
  }

  // State 2: Planet Obituary Modal & Rebirth Button
  if (!obituary) return null;

  const currentLabel = formatPlanetLabel(obituary.planetNumber);
  const nextLabel = formatPlanetLabel(obituary.planetNumber + 1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="obituary-title"
      data-testid="obituary-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/72"
    >
      <div className="hud-glass w-full max-w-md rounded-3xl p-6 text-center border-rose-400/35">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/35 flex items-center justify-center mx-auto mb-3">
          <Skull className="w-6 h-6 text-rose-300" aria-hidden="true" />
        </div>

        <h2
          id="obituary-title"
          className="font-display text-xl sm:text-2xl font-extrabold text-white mb-1"
        >
          Bản Cáo Phó {currentLabel}
        </h2>
        <p className="text-xs sm:text-sm text-rose-200 mb-5 leading-relaxed">
          {obituary.cause}
        </p>

        <div className="grid grid-cols-3 gap-2.5 mb-6 text-left">
          <div className="rounded-xl bg-white/6 border border-white/10 p-3">
            <div className="flex items-center gap-1 text-[11px] text-slate-400 mb-1">
              <Timer className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
              <span>Tồn tại</span>
            </div>
            <div className="font-mono text-xs sm:text-sm font-bold text-white tabular-nums">
              {formatDuration(obituary.survivedSeconds)}
            </div>
          </div>

          <div className="rounded-xl bg-white/6 border border-white/10 p-3">
            <div className="flex items-center gap-1 text-[11px] text-slate-400 mb-1">
              <Users className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
              <span>Đỉnh dân số</span>
            </div>
            <div className="font-mono text-xs sm:text-sm font-bold text-amber-200 tabular-nums">
              {obituary.peakPopulation}
            </div>
          </div>

          <div className="rounded-xl bg-white/6 border border-white/10 p-3">
            <div className="flex items-center gap-1 text-[11px] text-slate-400 mb-1">
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
              <span>Tiến hóa</span>
            </div>
            <div className="font-mono text-xs sm:text-sm font-bold text-emerald-200 tabular-nums">
              {obituary.evolutionsCount}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onRebirth}
          data-testid="rebirth-btn"
          className="w-full py-3 px-5 rounded-2xl bg-emerald-400 hover:bg-emerald-300 active:scale-[0.99] text-slate-950 font-display text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_10px_28px_rgba(52,211,153,0.35)]"
        >
          <Globe2 className="w-5 h-5" aria-hidden="true" />
          <span>🌍 Khởi tạo {nextLabel}</span>
        </button>
      </div>
    </div>
  );
}
