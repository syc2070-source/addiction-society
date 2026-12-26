'use client';

import { useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';

/**
 * 머리 띠의 차림표 (SOC-ADDICT-4 ■6) — 좁은 화면에서는 단추 하나로 접고, 누르면 띠 아래에 펼친다.
 * 넓은 화면에서는 단추가 없고 차림표가 늘 보인다(globals.css .site-menu).
 * 단추는 aria-expanded · aria-controls 를 갖고, Esc 를 누르면 닫히며 초점이 단추로 돌아온다. 고리를 누르면 닫힌다.
 */
export default function HeaderMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !open) return;
    setOpen(false);
    button.current?.focus();
  };
  const onClick = (e: MouseEvent) => {
    if ((e.target as Element).closest('a')) setOpen(false);
  };
  return (
    <div className="site-menu" data-open={open} onKeyDown={onKeyDown} onClick={onClick}>
      <button
        ref={button}
        type="button"
        className="site-menu-button"
        aria-expanded={open}
        aria-controls="site-nav"
        onClick={() => setOpen(!open)}
      >
        <span aria-hidden="true">{open ? '×' : '≡'}</span>
        {label}
      </button>
      {children}
    </div>
  );
}
