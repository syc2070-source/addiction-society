'use client';

import { useEffect } from 'react';

/** 맨 위로 돌아왔다고 볼 자리(px) */
const TOP = 4;

/**
 * 슬로건 접기 (SOC-ADDICT-16 ■2) — 슬로건이 로고 아래에 있는 너비에서만, 내려 읽으면 접고 맨 위로 오면 편다.
 * 접어서 줄어든 높이는 머리 아래 빈 자리(.site-header-space · --slogan-fold)으로 그대로 남겨 본문의 자리가 바뀌지 않는다.
 * 넓은 화면은 접어도 높이가 같아(줄어드는 높이 0) 접지 않는다.
 */
export default function SloganFold() {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>('.site-header');
    if (!header) return;
    const root = document.documentElement;
    let width = window.innerWidth;
    let folded = false;
    let space = 0;

    const open = () => {
      folded = false;
      header.removeAttribute('data-folded');
      root.style.removeProperty('--slogan-fold');
    };
    // 접었을 때 줄어드는 높이를 잰다(글의 줄 수와 너비에 따라 다르다)
    const measure = () => {
      open();
      const full = header.getBoundingClientRect().height;
      header.setAttribute('data-folded', '');
      space = full - header.getBoundingClientRect().height;
      header.removeAttribute('data-folded');
    };
    const update = () => {
      const y = window.scrollY;
      if (!folded && space > 0 && y > space) {
        folded = true;
        root.style.setProperty('--slogan-fold', `${space}px`);
        header.setAttribute('data-folded', '');
      } else if (folded && y <= TOP) {
        open();
      }
    };
    // 휴대전화는 주소 줄이 숨을 때도 크기가 바뀌었다고 알린다 — 너비가 바뀐 때만 다시 잰다
    const remeasure = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      measure();
      update();
    };

    measure();
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', remeasure);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', remeasure);
      open();
    };
  }, []);
  return null;
}
