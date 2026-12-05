import { useState, type FormEvent } from 'react';
import { Orbit, Send, X } from 'lucide-react';
import type { SatelliteMessage } from '../simulation/ecosystem';

interface SatelliteModalProps {
  open: boolean;
  satellites: SatelliteMessage[];
  playerName: string;
  onClose: () => void;
  onLaunch: (message: string) => void;
}

export function SatelliteModal({
  open,
  satellites,
  playerName,
  onClose,
  onLaunch,
}: SatelliteModalProps) {
  const [text, setText] = useState('');

  if (!open) return null;

  const trimmed = text.trim();

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    onLaunch(trimmed);
    setText('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="satellite-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/70"
      onClick={onClose}
    >
      <div
        className="hud-glass w-full max-w-md rounded-2xl p-5 text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <Orbit className="w-5 h-5 text-sky-300" aria-hidden="true" />
            <h2
              id="satellite-modal-title"
              className="font-display text-base font-extrabold text-white"
            >
              Thả vệ tinh lời nhắn
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại vệ tinh"
            className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-300 mb-3.5 leading-relaxed">
          Phóng một vệ tinh 3D mang lời nhắn của <span className="font-semibold text-white">{playerName}</span> bay quanh quỹ đạo hành tinh (hiển thị tối đa 5 vệ tinh mới nhất).
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="satellite-message-input"
                className="text-xs font-medium text-slate-300"
              >
                Lời nhắn quỹ đạo
              </label>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {text.length}/40
              </span>
            </div>
            <input
              id="satellite-message-input"
              type="text"
              maxLength={40}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="VD: Cùng giữ hành tinh luôn xanh nhé!"
              autoFocus
              className="w-full rounded-xl bg-slate-950/80 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-white/6 hover:bg-white/12 text-xs font-medium text-slate-300 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={!trimmed}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold text-slate-950 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Phóng vệ tinh</span>
            </button>
          </div>
        </form>

        {satellites.length > 0 && (
          <div className="mt-4 pt-3.5 border-t border-white/10">
            <div className="text-[11px] font-semibold text-slate-400 mb-2">
              Đang bay trên quỹ đạo ({satellites.length}/5)
            </div>
            <ul className="space-y-1.5 max-h-32 overflow-y-auto">
              {satellites.map((sat) => (
                <li
                  key={sat.id}
                  className="text-xs text-slate-200 flex items-center gap-2 truncate"
                >
                  <span style={{ color: sat.colorHex }} aria-hidden="true">
                    🛰️
                  </span>
                  <span className="font-semibold text-slate-300 shrink-0">
                    {sat.author}:
                  </span>
                  <span className="truncate">{sat.text}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
