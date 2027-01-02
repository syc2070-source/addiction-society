import { revalidateTag } from 'next/cache';
import { WRITINGS_TAG } from '@/lib/writings';
import { POLICY_UPDATES_TAG } from '@/lib/policyUpdates';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

/** 관리자 화면에서 저장한 글과 정책 갱신을 바로 싣는다 (SOC-ADDICT-12 ■4) — 넘어온 로그인을 서버가 확인한 뒤에만 비운다. */
export async function POST(request: Request) {
  const auth = request.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return Response.json({ ok: false }, { status: 401 });
  const me = await fetch(`${API_URL}/api/auth/me`, { headers: { Authorization: auth }, cache: 'no-store' }).catch(() => null);
  if (!me?.ok) return Response.json({ ok: false }, { status: me?.status ?? 502 });
  const { role } = (await me.json()) as { role?: string };
  if (role !== 'admin' && role !== 'trial') return Response.json({ ok: false }, { status: 403 });
  revalidateTag(WRITINGS_TAG, { expire: 0 });
  if (role === 'admin') revalidateTag(POLICY_UPDATES_TAG, { expire: 0 });
  return Response.json({ ok: true });
}
