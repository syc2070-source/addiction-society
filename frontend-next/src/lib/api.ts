/**
 * 백엔드 API 클라이언트 (서버 컴포넌트용).
 * NEXT_PUBLIC_API_URL: 로컬 http://localhost:3001 / 운영 https://addiction-society-api.onrender.com
 *
 * 모든 fetcher는 실패 시 null을 반환하고, 화면은 "수집 중"으로 처리한다
 * (가짜 데이터 금지 — 블루프린트 불변 원칙 1).
 */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

/** 공통 GET. 실패/비200 → null. 기본 5분 재검증(발표 감시가 일 1회라 충분). */
async function get<T>(
  path: string,
  revalidate = 300,
  tags?: string[],
): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      next: { revalidate, tags },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

// ── 관측소 요약 ──

export interface SummaryItem {
  id: string;
  date: string;
  label: string;
  /** titleEn — /en 표시용. 구버전 API에는 없을 수 있어 optional */
  labelEn?: string;
  org: string;
}

export interface SourcesSummary {
  total: number;
  byScope: Record<string, number>;
  recent: SummaryItem[];
  upcoming: SummaryItem[];
}

export function fetchSourcesSummary() {
  return get<SourcesSummary>("/api/sources/summary");
}

// ── 소스 레지스트리 ──

export interface Source {
  id: string;
  org: string;
  orgKo: string;
  domain: string;
  scope: string;
  kind: string;
  titleKo: string;
  titleEn: string;
  url: string;
  cadence: string;
  lastPublishedAt: string | null;
  nextExpectedAt: string | null;
  status: string;
  license: string | null;
  reliability: number | null;
}

export interface SourceListResult {
  data: Source[];
  total: number;
}

export function fetchSources(params: {
  search?: string;
  domain?: string;
  scope?: string;
  cadence?: string;
}) {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.domain) qs.set("domain", params.domain);
  if (params.scope) qs.set("scope", params.scope);
  if (params.cadence) qs.set("cadence", params.cadence);
  const q = qs.toString();
  return get<SourceListResult>(`/api/sources${q ? `?${q}` : ""}`);
}

export function fetchCalendar() {
  return get<Source[]>("/api/sources/calendar");
}

/** 지난 예정 · 미확인 (SOC-R3) — 예정 월이 끝났는데 발표를 확인하지 못한 것. */
export interface MissedRelease {
  sourceId: string;
  titleKo: string;
  titleEn: string;
  orgKo: string;
  org: string;
  url: string;
  /** YYYY-MM */
  expected: string;
  /** YYYY-MM · 확인 필요면 null */
  next: string | null;
  action: "rolled" | "check";
  /**
   * 감시가 그 달 뒤에 원본을 읽었나 (SOC-R4) — 「읽지 못함」↔「발표 없음」.
   * 배포 사이 옛 API 응답엔 없을 수 있다.
   */
  monitor?: "unreadable" | "manual" | "unchecked" | "not_published";
}

export function fetchMissedReleases() {
  return get<MissedRelease[]>("/api/sources/calendar/missed");
}

// ── 자료실 3종 (페이지네이션 목록 공통 형태) ──

export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface PolicyDocument {
  id: number;
  title: string;
  country: string;
  year: number | null;
  description: string | null;
  summary: string | null;
  sourceUrl: string | null;
}

export interface Research {
  id: number;
  title: string;
  authors: string[] | null;
  year: number | null;
  abstract: string | null;
  summary: string | null;
  keywords: string[] | null;
  sourceUrl: string | null;
  /** 왜 공개됐나 (SOC-R2) — 'reviewed' 오너 검수 · 'gate' 관련성 관문. 구버전 API 에는 없음 */
  publicBasis?: "reviewed" | "gate";
  /** 근거 등급 자리 — Statory 내보내기(12월) 전까지 null */
  evidenceLevel?: string | null;
}

export interface RecoveryResource {
  id: number;
  name: string;
  type: string;
  description: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  website: string | null;
  isVerified: boolean;
}

function pagedQuery(params: { page?: number; search?: string }, limit = 12) {
  const qs = new URLSearchParams();
  qs.set("page", String(params.page || 1));
  qs.set("limit", String(limit));
  if (params.search) qs.set("search", params.search);
  return qs.toString();
}

export function fetchPolicyDocuments(params: {
  page?: number;
  search?: string;
}) {
  return get<Paginated<PolicyDocument>>(
    `/api/policy/documents?${pagedQuery(params)}`,
  );
}

/** 검수 창 결정 때 이 꼬리표로 캐시를 비운다(/api/revalidate/research, SOC-R1). */
export const RESEARCH_CACHE_TAG = "research";

export function fetchResearch(params: { page?: number; search?: string }) {
  return get<Paginated<Research>>(`/api/research?${pagedQuery(params)}`, 300, [
    RESEARCH_CACHE_TAG,
  ]);
}

export function fetchRecoveryResources(params: {
  page?: number;
  search?: string;
}) {
  return get<Paginated<RecoveryResource>>(
    `/api/recovery/resources?${pagedQuery(params, 24)}`,
  );
}

/** 첫 화면 회복자원 상자용 — 유형·지역을 세려고 한 번에 읽는다(지금 73곳). */
export function fetchRecoveryAll() {
  return get<Paginated<RecoveryResource>>(
    `/api/recovery/resources?page=1&limit=500`,
  );
}

// ── 지표 (indicators/observations) ──

export interface Indicator {
  id: number;
  code: string;
  domain: string;
  nameKo: string;
  nameEn: string | null;
  unit: string | null;
  definitionKo: string;
  methodNote: string | null;
  sourceId: string | null;
  /** 조사 설계 변경 해(SOC-R6 ■2) — 추세선을 이 해 앞에서 끊는다. 구버전 API 는 없음. */
  breakYears?: number[] | null;
  observationCount?: number;
}

export interface ObservationRevision {
  value: string;
  valueLow: string | null;
  valueHigh: string | null;
  qualifier: string | null;
  sourceUrl: string;
  fetchedAt: string;
  provisional?: boolean;
  note?: string | null;
  /** 고친 때 · 까닭 · 고친 뒤의 값(SOC-ADDICT-9 ■2) — 옛 기록에는 없다 */
  changedAt?: string;
  reason?: string;
  reasonEn?: string | null;
  newValue?: string;
  newSourceUrl?: string;
}

export interface Observation {
  id: number;
  indicatorId: number;
  sourceId: string | null;
  geo: string;
  period: string;
  value: string;
  valueLow: string | null;
  valueHigh: string | null;
  qualifier: string | null;
  revisions: ObservationRevision[] | null;
  fetchedAt: string;
  sourceUrl: string;
  /** 관측치별 단서 — 주로 조사대상(모집단). 회차 간 비교 주의 표시에 쓴다(AS-PDF-RUN). */
  note?: string | null;
  /** 잠정치인가 */
  provisional?: boolean;
}

export function fetchIndicators(params: { domain?: string } = {}) {
  const qs = new URLSearchParams();
  if (params.domain) qs.set("domain", params.domain);
  const q = qs.toString();
  return get<{ data: Indicator[]; total: number }>(
    `/api/indicators${q ? `?${q}` : ""}`,
  );
}

export function fetchIndicator(idOrCode: string) {
  return get<{ indicator: Indicator; observations: Observation[] }>(
    `/api/indicators/${encodeURIComponent(idOrCode)}`,
  );
}

// ── 새 발표 · 언제 기준 (SOC-ADDICT-8) ──

export interface PendingRelease {
  code: string;
  nameKo: string;
  nameEn: string | null;
  sourceId: string;
  /** 실은 마지막 값의 해 */
  valueYear: number;
  /** 발표된 결과의 해 */
  releaseYear: number;
  releasedAt: string | null;
  title: string;
  url: string;
  /** new = 새 해의 결과 · final = 실린 잠정값의 확정 결과(서버가 옛 판이면 없음) */
  kind?: 'new' | 'final';
}

export interface Releases {
  items: PendingRelease[];
  /** 값을 마지막으로 옮긴 때 */
  valuesUpdatedAt: string | null;
  /** 발표 감시가 마지막으로 읽은 때 */
  monitoredAt: string | null;
}

export function fetchReleases() {
  return get<Releases>("/api/indicators/releases");
}

/** 사흘 넘게 잇달아 실패한 감시 · 받기(관리자 화면) */
export function fetchWatchFailures() {
  return get<{
    channel: boolean;
    items: Array<{ label: string; days: number; since: string; notified: boolean }>;
  }>("/api/health/watch");
}

/** 방송을 마지막으로 살핀 때 — 밤 회차의 방송 걸음이 끝난 때(없거나 실패면 null) */
export async function fetchBroadcastsCheckedAt(): Promise<string | null> {
  const r = await get<{
    runs?: Array<{ steps: Array<{ step: string; status: string; finishedAt: string | null }> }>;
  }>("/api/health/nightly");
  for (const run of r?.runs ?? []) {
    const s = run.steps.find((x) => x.step === "collect:broadcasts" && x.status === "ok");
    if (s?.finishedAt) return s.finishedAt;
  }
  return null;
}

// ── 중독뉴스에서 받아 둔 기사 (SOC-ADDICT-8 ■3 · ■4) ──

export const NEWS_SITE = "https://www.addictionnews.net";

export interface NewsLine {
  id: number;
  title: string;
  source: string | null;
  /** YYYY-MM-DD */
  date: string;
  /** policy · substance · recovery · gambling · digital */
  field: string | null;
  url: string;
  top?: boolean;
}

export function fetchNewsHome() {
  return get<{ fetchedAt: string | null; ko: NewsLine[]; en: NewsLine[] }>("/api/news/home");
}

/** 나라 페이지 모두가 이 한 벌을 나눠 쓴다 — 한 시간에 한 번만 다시 받는다 */
export function fetchNewsCountries() {
  return get<{
    countries: Record<string, { fetchedAt: string; ko: NewsLine[]; en: NewsLine[] }>;
  }>("/api/news/countries", 3600);
}

// ── 관측소 활동 연대기 (source_events) ──

export interface TimelineEvent {
  id: number;
  sourceId: string;
  org: string | null;
  orgKo: string | null;
  titleKo: string | null;
  titleEn: string | null;
  url: string | null;
  eventType: string;
  detectedAt: string;
  prevPublishedAt: string | null;
  newPublishedAt: string | null;
  notified: boolean;
  detail: Record<string, unknown> | null;
  /** SOC-R9 ■2: 날짜·숫자 글자만 바뀐 것 등 「발간 아님」 표식(옛 API 는 없음) */
  notRelease?: boolean;
}

/** 활동 요약 — 사건이 없어도 "돌고 있다"를 말하기 위한 값 (AS-FIX-1) */
export interface ActivitySummary {
  periodDays: number;
  total: number;
  byType: Record<string, number>;
  sourcesChecked: number;
  lastEventAt: string | null;
}

/** 연대기 「방송」 줄 — 중독뉴스 공개 API 방송(매일 예약이 넣음, SOC-R1). */
export interface BroadcastItem {
  id: number;
  url: string;
  title: string;
  broadcaster: string | null;
  publishedAt: string | null;
  grade: string;
  /** 방송 영어 이름 — broadcast_items.source_en(SOC-R12 ■2 · 중독뉴스 program_en 정본) */
  sourceEn?: string | null;
}

export function fetchTimeline(params: { limit?: number; all?: boolean } = {}) {
  const qs = new URLSearchParams();
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.all) qs.set("all", "true");
  const q = qs.toString();
  return get<{
    data: TimelineEvent[];
    total: number;
    /** 구버전 API 호환을 위해 optional */
    summary?: ActivitySummary;
    /** SOC-R1 이전 API 에는 없음 */
    broadcasts?: BroadcastItem[];
  }>(`/api/timeline${q ? `?${q}` : ""}`);
}

// ── 분석실 (statory 프록시 GET /api/reports) ──

export interface ReportSection {
  type: string;
  title: string;
  title_en?: string | null;
  summary?: string | null;
  content?: { text_ko?: string; text_en?: string } | null;
}

export interface Report {
  id: string;
  scenario_id: string;
  scope: string | null;
  title_ko: string;
  title_en: string | null;
  summary_ko: string | null;
  conclusion_ko: string | null;
  key_findings: string[];
  domain: string | null;
  region: string | null;
  sections_count: number;
  published_at: string | null;
  sections_json: ReportSection[] | null;
}

export function fetchReports() {
  return get<{ count: number; items: Report[] }>("/api/reports?limit=50");
}

export function fetchReport(id: string) {
  return get<{ found: boolean; item: Report | null }>(
    `/api/reports/${encodeURIComponent(id)}?include_sections=true`,
  );
}
