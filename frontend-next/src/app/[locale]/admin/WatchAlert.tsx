import { fetchWatchFailures } from '@/lib/api';

/** 관리자 화면 맨 위 붉은 줄 — 사흘 넘게 잇달아 실패한 감시와 받기 (SOC-ADDICT-9 ■4). 없으면 아무것도 그리지 않는다. */
export default async function WatchAlert() {
  const w = await fetchWatchFailures();
  if (!w || w.items.length === 0) return null;
  return (
    <section className="watch-alert" role="alert">
      <strong>사흘 넘게 잇달아 실패한 것 {w.items.length}개</strong>
      <ul>
        {w.items.map((i) => (
          <li key={i.label}>
            {i.label} · {i.days}일째({i.since}부터){i.notified ? ' · 알림 보냄' : ''}
          </li>
        ))}
      </ul>
      {!w.channel && <p>알림 통로가 설정되어 있지 않아 여기에만 보입니다.</p>}
    </section>
  );
}
