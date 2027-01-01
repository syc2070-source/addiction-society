import { fetchReleases } from '@/lib/api';
import { timeText } from '@/lib/asOf';

/** 관리자 화면 맨 위 — 발표는 나왔고 값은 아직 옮기지 않은 지표 (SOC-ADDICT-8 ■2). 손님 화면의 「새 발표」 줄과 같은 목록. */
export default async function PendingReleases() {
  const r = await fetchReleases();
  return (
    <section className="report-section" aria-labelledby="pending-releases">
      <h2 id="pending-releases">옮길 값이 있는 지표{r ? ` ${r.items.length}개` : ''}</h2>
      {!r ? (
        <p className="status-note">목록을 불러오지 못했습니다.</p>
      ) : r.items.length === 0 ? (
        <p className="status-note">없습니다. 마지막으로 살핀 때: {timeText(r.monitoredAt, 'ko') ?? '모름'}</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>지표</th>
                <th>실린 마지막 값</th>
                <th>나온 결과</th>
                <th>발표 날</th>
                <th>원문</th>
              </tr>
            </thead>
            <tbody>
              {r.items.map((i) => (
                <tr key={i.code}>
                  <td>{i.nameKo}</td>
                  <td>{i.valueYear}년</td>
                  <td>{i.releaseYear}년{i.kind === 'final' ? ' 확정' : ''}</td>
                  <td>{i.releasedAt ?? '모름'}</td>
                  <td>
                    <a href={i.url} target="_blank" rel="noopener noreferrer" className="ext-link">
                      {i.title} ↗
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
