import { useState, type FormEvent } from 'react';
import {
  Building2,
  Camera,
  Check,
  Flame,
  Globe2,
  Leaf,
  Pencil,
  Snowflake,
  Sparkles,
  Sun,
  Thermometer,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  formatPlanetLabel,
  type EcosystemStats,
  type PlanetStatusTone,
} from '../simulation/ecosystem';

interface TopHudProps {
  planetNumber: number;
  playerName: string;
  stats: EcosystemStats;
  onlineCount: number;
  isMuted: boolean;
  onRenamePlayer: (name: string) => void;
  onToggleMute: () => void;
  onCaptureScreenshot: () => void;
}

function getStatusAccent(tone: PlanetStatusTone): {
  textClass: string;
  Icon: typeof Sparkles;
} {
  switch (tone) {
    case 'paradise':
      return { textClass: 'text-emerald-300', Icon: Sparkles };
    case 'burning':
      return { textClass: 'text-rose-400', Icon: Flame };
    case 'frozen':
      return { textClass: 'text-sky-300', Icon: Snowflake };
    case 'urban':
      return { textClass: 'text-amber-300', Icon: Building2 };
    case 'arid':
      return { textClass: 'text-orange-300', Icon: Sun };
    default:
      return { textClass: 'text-teal-300', Icon: Globe2 };
  }
}

function getTempColor(temp: number): string {
  if (temp >= 45) return 'text-rose-400';
  if (temp >= 30) return 'text-amber-300';
  if (temp <= 5) return 'text-sky-300';
  return 'text-emerald-200';
}

export function TopHud({
  planetNumber,
  playerName,
  stats,
  onlineCount,
  isMuted,
  onRenamePlayer,
  onToggleMute,
  onCaptureScreenshot,
}: TopHudProps) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(playerName);

  const { textClass: statusTextClass, Icon: StatusIcon } = getStatusAccent(
    stats.statusTone
  );

  const handleSaveName = (e: FormEvent) => {
    e.preventDefault();
    const clean = draftName.trim().slice(0, 16);
    onRenamePlayer(clean || 'Bạn');
    setEditingName(false);
  };

  return (
    <header className="pointer-events-none fixed top-0 inset-x-0 z-20 px-3 pt-3 sm:px-5 sm:pt-4 flex justify-center">
      <div className="pointer-events-auto hud-glass w-full max-w-[1360px] rounded-2xl px-3 py-2 sm:px-5 sm:py-3">
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 sm:gap-4">
          {/* Brand, Planet Number & Community Online Count */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink">
            <div
              className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-emerald-400/15 border border-emerald-300/25 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Globe2 className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5 sm:gap-2">
                <h1 className="font-display text-[13px] sm:text-base font-extrabold tracking-tight text-white leading-tight whitespace-nowrap">
                  Hành Tinh Sống Chung
                </h1>
                <span
                  data-testid="planet-number"
                  className="text-[10px] sm:text-[11px] font-mono font-semibold text-emerald-300/95 whitespace-nowrap"
                >
                  <span className="sm:hidden">#{String(planetNumber).padStart(2, '0')}</span>
                  <span className="hidden sm:inline">{formatPlanetLabel(planetNumber)}</span>
                </span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-slate-300/90 leading-tight">
                <span data-testid="online-count" className="tabular-nums whitespace-nowrap">
                  {onlineCount} online
                </span>
                <span aria-hidden="true" className="text-slate-500">
                  ·
                </span>
                {editingName ? (
                  <form onSubmit={handleSaveName} className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      maxLength={16}
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      aria-label="Nhập tên hiển thị của bạn"
                      autoFocus
                      className="w-20 sm:w-24 px-1.5 py-0.5 rounded bg-slate-950/90 border border-sky-400/60 text-[11px] text-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Lưu tên"
                      className="p-0.5 rounded bg-emerald-500/25 text-emerald-300 hover:bg-emerald-500/40 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(playerName);
                      setEditingName(true);
                    }}
                    aria-label={`Đổi tên hiển thị (hiện tại: ${playerName})`}
                    title="Đổi tên khắc lên công trình của bạn"
                    className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Tên: {playerName}</span>
                    <Pencil className="w-2.5 h-2.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 5 Global Real-Time Ecosystem Metrics (including Biodiversity species count) */}
          <div
            role="status"
            aria-label="Chỉ số hệ sinh thái hành tinh"
            className="order-3 lg:order-2 w-full lg:w-auto grid grid-cols-3 sm:flex sm:items-center gap-x-2.5 gap-y-1.5 sm:gap-4 xl:gap-5 pt-2 lg:pt-0 border-t lg:border-t-0 border-white/10"
          >
            {/* 1. Nhiệt độ */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <Thermometer
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${getTempColor(stats.temperature)}`}
                aria-hidden="true"
              />
              <div>
                <div className="text-[10px] sm:text-[11px] text-slate-400 leading-none whitespace-nowrap">
                  Nhiệt độ
                </div>
                <div
                  data-testid="stat-temp"
                  className={`font-mono text-xs sm:text-sm font-semibold tabular-nums leading-snug whitespace-nowrap ${getTempColor(
                    stats.temperature
                  )}`}
                >
                  {stats.temperature.toFixed(1)}°C
                </div>
              </div>
            </div>

            {/* 2. Độ xanh / Oxy */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <Leaf
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-emerald-400"
                aria-hidden="true"
              />
              <div>
                <div className="text-[10px] sm:text-[11px] text-slate-400 leading-none whitespace-nowrap">
                  Oxy
                </div>
                <div
                  data-testid="stat-oxygen"
                  className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-emerald-300 leading-snug whitespace-nowrap"
                >
                  {stats.oxygen}%
                </div>
              </div>
            </div>

            {/* 3. Dân số / Sinh vật */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <Users
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-amber-300"
                aria-hidden="true"
              />
              <div>
                <div className="text-[10px] sm:text-[11px] text-slate-400 leading-none whitespace-nowrap">
                  Dân số
                </div>
                <div
                  data-testid="stat-population"
                  className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-amber-200 leading-snug whitespace-nowrap"
                >
                  {stats.population}
                </div>
              </div>
            </div>

            {/* 4. Đa dạng sinh học */}
            <div
              className="flex items-center gap-1.5 sm:gap-2 shrink-0"
              title={
                stats.activeSpecies.length > 0
                  ? `Các loài đang sống: ${stats.activeSpecies.join(', ')}`
                  : 'Chưa có loài sinh vật nào'
              }
            >
              <span className="text-xs sm:text-sm leading-none shrink-0" aria-hidden="true">
                🐾
              </span>
              <div>
                <div className="text-[10px] sm:text-[11px] text-slate-400 leading-none whitespace-nowrap">
                  Đa dạng
                </div>
                <div
                  data-testid="species-count"
                  className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-pink-200 leading-snug whitespace-nowrap"
                >
                  {stats.speciesCount} loài
                </div>
              </div>
            </div>

            {/* 5. Trạng thái hành tinh */}
            <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 sm:gap-2 shrink-0">
              <StatusIcon
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${statusTextClass}`}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] text-slate-400 leading-none whitespace-nowrap">
                  Trạng thái
                </div>
                <div
                  data-testid="stat-status"
                  className={`text-xs sm:text-sm font-semibold leading-snug whitespace-nowrap truncate ${statusTextClass}`}
                >
                  {stats.statusTitle}
                </div>
              </div>
            </div>
          </div>

          {/* Right Action Controls: Audio Toggle & Screenshot */}
          <div className="order-2 lg:order-3 flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={!isMuted}
              aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              title={isMuted ? 'Bật âm thanh (M)' : 'Tắt âm thanh (M)'}
              className="h-8 w-8 sm:h-10 sm:w-auto sm:px-3 rounded-xl bg-white/8 hover:bg-white/15 active:scale-95 border border-white/12 text-slate-100 flex items-center justify-center gap-1.5 text-xs font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 cursor-pointer whitespace-nowrap"
            >
              {isMuted ? (
                <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400" aria-hidden="true" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300" aria-hidden="true" />
              )}
              <span className="hidden xl:inline">
                {isMuted ? 'Tắt tiếng' : 'Âm thanh'}
              </span>
            </button>

            <button
              type="button"
              onClick={onCaptureScreenshot}
              aria-label="Chụp ảnh hành tinh"
              title="Chụp ảnh hành tinh để chia sẻ"
              className="h-8 w-8 sm:h-10 sm:w-auto sm:px-3.5 rounded-xl bg-sky-500/22 hover:bg-sky-500/32 active:scale-95 border border-sky-300/30 text-sky-100 flex items-center justify-center gap-1.5 text-xs font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Chụp ảnh hành tinh</span>
              <span className="hidden sm:inline md:hidden">Chụp ảnh</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
