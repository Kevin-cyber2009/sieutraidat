import { useState } from 'react';
import { ChevronDown, ChevronUp, MessageSquareText } from 'lucide-react';
import type { FeedItem } from '../simulation/ecosystem';

interface LiveFeedProps {
  items: FeedItem[];
}

function getToneTextClass(tone: FeedItem['tone']): string {
  switch (tone) {
    case 'danger':
      return 'text-rose-200';
    case 'sky':
      return 'text-sky-200';
    case 'amber':
      return 'text-amber-100';
    case 'pink':
      return 'text-pink-100';
    case 'evolution':
      return 'text-yellow-200 font-semibold';
    default:
      return 'text-emerald-100';
  }
}

export function LiveFeed({ items }: LiveFeedProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <aside
      aria-label="Nhật ký hoạt động trực tiếp"
      className="pointer-events-none fixed left-3 sm:left-5 bottom-[116px] sm:bottom-[136px] z-20 max-w-[270px] sm:max-w-[310px]"
    >
      {/* Mobile compact toggle so small screens keep full planet visibility */}
      <div className="sm:hidden pointer-events-auto mb-1.5">
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          className="hud-glass-soft rounded-xl px-3 py-2 text-xs font-medium text-slate-200 flex items-center gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <MessageSquareText className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
          <span className="whitespace-nowrap">Nhật ký ({items.length})</span>
          {mobileOpen ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Live Feed Panel */}
      <div
        data-testid="live-feed-panel"
        className={`pointer-events-auto hud-glass-soft rounded-2xl px-3.5 py-2.5 transition-all ${
          mobileOpen ? 'block' : 'hidden sm:block'
        }`}
      >
        <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-white/10">
          <span className="text-[11px] font-semibold text-slate-300 tracking-wide">
            Hoạt động trực tiếp
          </span>
          <span className="text-[10px] text-slate-400 tabular-nums">
            {items.length} sự kiện gần nhất
          </span>
        </div>

        <ul className="space-y-1.5" aria-live="polite">
          {items.map((item, idx) => (
            <li
              key={item.id}
              className="feed-item-enter flex items-start gap-2 text-xs leading-snug"
              style={{ opacity: Math.max(0.55, 1 - idx * 0.1) }}
            >
              <span className="shrink-0 text-sm leading-tight" aria-hidden="true">
                {item.icon}
              </span>
              <span
                className={`${getToneTextClass(item.tone)} ${
                  item.isLocal ? 'font-semibold' : 'font-normal'
                }`}
              >
                {item.message}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
