import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface StudioMenuItem {
  label: string;
  icon: React.ReactNode;
  action: () => void;
  disabled?: boolean;
  danger?: boolean;
  hint?: string;
}

export function StudioContextMenu({ x, y, title, items, onClose }: {
  x: number; y: number; title: string; items: StudioMenuItem[]; onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });
  useLayoutEffect(() => {
    const rect = ref.current?.getBoundingClientRect();
    if (rect) setPosition({ left: Math.max(4, Math.min(x, window.innerWidth - rect.width - 4)), top: Math.max(4, Math.min(y, window.innerHeight - rect.height - 4)) });
    ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [x, y]);
  useEffect(() => {
    const dismiss = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[(index + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
      }
    };
    const resize = () => onClose();
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', key, true);
    window.addEventListener('resize', resize);
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', key, true); window.removeEventListener('resize', resize); };
  }, [onClose]);
  return createPortal(<div ref={ref} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }} role="menu" aria-label={title} style={{ position: 'fixed', left: position.left, top: position.top }} className="z-[200] w-56 max-h-[calc(100vh-8px)] overflow-y-auto rounded-xl border border-[#394258] bg-[#151a24] p-1.5 text-slate-200 shadow-2xl">
    <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">{title}</div>
    {items.map((item) => <button key={item.label} type="button" role="menuitem" disabled={item.disabled} onClick={() => { onClose(); item.action(); }} className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold outline-none disabled:opacity-35 ${item.danger ? 'text-red-300 hover:bg-red-500/15 focus:bg-red-500/15' : 'hover:bg-white/10 focus:bg-white/10'}`}>
      <span className="flex h-4 w-4 shrink-0 items-center justify-center [&>svg]:h-4 [&>svg]:w-4">{item.icon}</span><span className="flex-1">{item.label}</span>{item.hint && <span className="text-[10px] font-normal text-slate-500">{item.hint}</span>}
    </button>)}
  </div>, document.body);
}
