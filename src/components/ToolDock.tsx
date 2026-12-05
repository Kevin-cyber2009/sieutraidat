import { ChevronDown, ChevronUp, Eye } from 'lucide-react';
import {
  getCooldownRemainingMs,
  TOOL_CONFIGS,
  TOOL_ORDER,
  type CooldownMap,
  type CrowdMode,
  type ToolId,
} from '../simulation/ecosystem';

interface ToolDockProps {
  activeTool: ToolId | null;
  cooldowns: CooldownMap;
  nowMs: number;
  collapsed: boolean;
  showHint: boolean;
  raidActive: boolean;
  satelliteCount: number;
  crowdMode: CrowdMode;
  onSelectTool: (tool: ToolId | null) => void;
  onToggleCollapse: () => void;
  onOpenSatelliteModal: () => void;
  onTriggerTestRaid: () => void;
  onToggleCrowdMode: () => void;
}

export function ToolDock({
  activeTool,
  cooldowns,
  nowMs,
  collapsed,
  showHint,
  raidActive,
  satelliteCount,
  crowdMode,
  onSelectTool,
  onToggleCollapse,
  onOpenSatelliteModal,
  onTriggerTestRaid,
  onToggleCrowdMode,
}: ToolDockProps) {
  const activeConfig = activeTool ? TOOL_CONFIGS[activeTool] : null;
  const isCrowded = crowdMode === 'crowded';

  return (
    <>
      {/* Bottom-right compact utility actions: Crowd Mode, Satellite Launch & Quick Raid */}
      <div className="pointer-events-none fixed right-3 sm:right-5 bottom-[114px] sm:bottom-[136px] z-20 flex flex-col items-end gap-1.5">
        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={onToggleCrowdMode}
            aria-pressed={isCrowded}
            data-testid="crowd-mode-btn"
            aria-label={
              isCrowded
                ? 'Chế độ Siêu đông đang bật, bấm để chuyển sang Bình thường'
                : 'Chế độ Bình thường, bấm để bật chế độ Siêu đông'
            }
            title="Chuyển đổi mật độ & tốc độ hoạt động của cộng đồng bot"
            className={`hud-glass-soft rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400 ${
              isCrowded
                ? 'border-amber-400/55 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                : 'text-slate-100 hover:bg-white/15'
            }`}
          >
            <span>{isCrowded ? '🔥 Siêu đông' : '👥 Bình thường'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSatelliteModal}
            data-testid="open-satellite-btn"
            aria-label="Thả vệ tinh lời nhắn"
            title="Phóng vệ tinh mang lời nhắn bay quanh hành tinh"
            className="hud-glass-soft hover:bg-sky-500/20 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs font-semibold text-sky-100 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <span>🛰️ Thả vệ tinh</span>
            {satelliteCount > 0 && (
              <span className="font-mono text-[10px] text-sky-300/90 tabular-nums">
                ({satelliteCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onTriggerTestRaid}
            disabled={raidActive}
            data-testid="trigger-raid-btn"
            aria-label="Thử sự kiện Raid thảm họa"
            title="Kích hoạt nhanh sự kiện UFO hoặc Siêu thiên thạch"
            className="hud-glass-soft hover:bg-rose-500/22 disabled:opacity-45 disabled:cursor-not-allowed rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs font-semibold text-rose-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-rose-400"
          >
            <span>⚡ Thử Raid</span>
          </button>
        </div>

        {/* Quiet static community 4-role legend on desktop */}
        <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-950/60 border border-white/8 text-[10px] text-slate-300">
          <span className="text-emerald-300">✦ Thần Rừng</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-amber-300">✦ Kiến Trúc</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-pink-300">✦ Yêu Thú</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-rose-300">✦ Phá Đám</span>
        </div>
      </div>

      {/* Bottom Center Floating 5-Tool Dock */}
      <div className="pointer-events-none fixed bottom-0 inset-x-0 z-20 px-3 pb-3 sm:px-5 sm:pb-4 flex flex-col items-center">
        {/* Contextual hint (desktop only so mobile keeps wide uncluttered planet view) */}
        {!collapsed && (showHint || activeTool === null) && (
          <div className="hidden sm:block mb-2 px-3.5 py-1.5 rounded-xl bg-slate-950/78 border border-white/10 text-xs text-slate-200 text-center">
            {activeConfig ? (
              <>
                Chạm đất liền hoặc đại dương để{' '}
                <span className="font-semibold text-white">
                  {activeConfig.label.toLowerCase()}
                </span>{' '}
                · Chạm lại nút đang chọn để xem tên chủ công trình
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-sky-200">
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                Chế độ quan sát: Chạm hoặc rê chuột vào vật thể để xem tên chủ
              </span>
            )}
          </div>
        )}

        {/* Collapse / Expand toggle */}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Hiện bảng công cụ' : 'Thu gọn bảng công cụ'}
          className="pointer-events-auto mb-1.5 px-3 py-1 rounded-t-xl rounded-b-md bg-slate-900/80 hover:bg-slate-800/90 border border-white/12 text-[11px] font-medium text-slate-300 flex items-center gap-1 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          {collapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hiện công cụ</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Thu gọn</span>
            </>
          )}
        </button>

        {/* Main 5-tool floating bottom dock */}
        {!collapsed && (
          <nav
            aria-label="Bộ công cụ tác động hành tinh"
            className="pointer-events-auto hud-glass w-full max-w-[660px] rounded-2xl p-2 sm:p-2.5"
          >
            <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
              {TOOL_ORDER.map((toolId) => {
                const cfg = TOOL_CONFIGS[toolId];
                const isActive = activeTool === toolId;
                const remainingMs = getCooldownRemainingMs(cooldowns, toolId, nowMs);
                const isOnCooldown = remainingMs > 0;
                const progressPct = isOnCooldown
                  ? Math.min(100, (remainingMs / cfg.cooldownMs) * 100)
                  : 0;
                const remainingSec = (remainingMs / 1000).toFixed(1);

                return (
                  <button
                    key={toolId}
                    type="button"
                    onClick={() => onSelectTool(isActive ? null : toolId)}
                    aria-pressed={isActive}
                    aria-label={`${cfg.label}${
                      isOnCooldown ? ` (hồi chiêu ${remainingSec} giây)` : ''
                    }`}
                    title={`${cfg.label} (${cfg.shortcut}) — ${cfg.description}`}
                    data-testid={`tool-btn-${toolId}`}
                    className={`relative overflow-hidden min-h-[58px] sm:min-h-[64px] rounded-xl px-1.5 py-2 sm:px-2.5 sm:py-2 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 ${
                      isActive
                        ? 'bg-white/16 border-2 text-white shadow-lg -translate-y-0.5'
                        : 'bg-white/5 hover:bg-white/11 border border-white/10 text-slate-200'
                    } ${isOnCooldown ? 'opacity-80' : ''}`}
                    style={
                      isActive
                        ? {
                            borderColor: cfg.accentHex,
                            boxShadow: `0 6px 20px -4px ${cfg.accentHex}55`,
                          }
                        : undefined
                    }
                  >
                    {isOnCooldown && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 bg-slate-950/65 pointer-events-none transition-[height] duration-75"
                        style={{ height: `${progressPct}%` }}
                      />
                    )}

                    <span
                      aria-hidden="true"
                      className="hidden sm:block absolute top-1 right-1.5 text-[10px] font-mono text-slate-400/80"
                    >
                      {cfg.shortcut}
                    </span>

                    <span
                      className="relative z-10 text-lg sm:text-xl leading-none"
                      aria-hidden="true"
                    >
                      {cfg.emoji}
                    </span>

                    <span className="relative z-10 text-[11px] sm:text-xs font-semibold leading-tight text-center whitespace-nowrap truncate max-w-full">
                      {isOnCooldown ? (
                        <span className="font-mono tabular-nums text-sky-200">
                          {remainingSec}s
                        </span>
                      ) : (
                        <>
                          <span className="hidden sm:inline">{cfg.label}</span>
                          <span className="sm:hidden">{cfg.shortLabel}</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </>
  );
}
