/** 「한국의 중독정책」 화면에 싣는 갱신 (SOC-ADDICT-12 ■5) — 오너가 정부 원문으로 확인해 승인한 것만 온다. */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
export const POLICY_UPDATES_TAG = 'policy-updates';

/** 화면의 모든 수치와 제도 설명을 원문과 맞추어 본 마지막 날 — 관리자 화면에서 점검을 마치면 그날로 바뀐다 */
export const POLICY_REVIEWED_ON = '2027-01-02';

export interface PolicyUpdates {
  items: Array<{ id: number; title: string; url: string; org: string; date: string; checkedOn: string | null }>;
  reviewedOn: string | null;
}

export async function fetchPolicyUpdates(): Promise<PolicyUpdates | null> {
  try {
    const res = await fetch(`${API_URL}/api/policy-updates`, { next: { revalidate: 300, tags: [POLICY_UPDATES_TAG] } });
    return res.ok ? ((await res.json()) as PolicyUpdates) : null;
  } catch {
    return null;
  }
}
