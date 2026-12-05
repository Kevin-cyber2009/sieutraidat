import { Crosshair, Timer } from 'lucide-react';
import type { RaidState } from '../simulation/ecosystem';

interface RaidBannerProps {
  raid: RaidState;
}

export function RaidBanner({ raid }: RaidBannerProps) {
  if (raid.status !== 'active') return null;

  const hpPercent = Math.max(0, Math.min(100, (raid.hp / raid.maxHp) * 100));

  return (
    <section
      aria-label="Sự kiện thảm họa toàn cầu"
      data-testid="raid-banner"
      className="pointer-events-none fixed top-[146px] sm:top-[84px] inset-x-0 z-20 px-3 sm:px-5 flex justify-center"
    >
      <div className="pointer-events-auto w-full max-w-[540px] rounded-2xl px-4 py-3 bg-[linear-gradient(180deg,rgba(69,10,20,0.92)_0%,rgba(38,7,16,0.9)_100%)] border border-rose-400/45 shadow-[0_14px_36px_rgba(159,18,57,0.4)]">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <Crosshair className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-xs sm:text-sm font-extrabold text-white truncate">
              {raid.title}
            </h2>
          </div>

          <div className="flex items-center gap-1 shrink-0 font-mono text-xs sm:text-sm font-bold text-amber-300 tabular-nums">
            <Timer className="w-3.5 h-3.5" aria-hidden="true" />
            <span data-testid="raid-timer">{Math.ceil(raid.remainingSeconds)}s</span>
          </div>
        </div>

        {/* Red Boss HP Bar */}
        <div
          role="progressbar"
          aria-label="Máu của Boss"
          aria-valuenow={Math.round(raid.hp)}
          aria-valuemin={0}
          aria-valuemax={raid.maxHp}
          className="relative w-full h-3.5 rounded-full bg-rose-950/90 border border-rose-400/30 overflow-hidden mb-1.5"
        >
          <div
            data-testid="raid-hp-fill"
            className="h-full bg-[linear-gradient(90deg,#ef4444_0%,#f97316_65%,#facc15_100%)] transition-[width] duration-150"
            style={{ width: `${hpPercent}%` }}
          />
          <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-bold text-white drop-shadow tabular-nums">
            HP {Math.round(raid.hp)} / {raid.maxHp}
          </span>
        </div>

        <p className="text-[11px] text-rose-100/90 text-center">
          {raid.subtitle}
        </p>
      </div>
    </section>
  );
}
