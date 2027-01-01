/**
 * 나라 자료의 영어 지표 이름을 사람 말로 (SOC-ADDICT-8 ■7). 순수 함수 · 자료 파일은 고치지 않는다(보일 때만 바꾼다).
 *
 * 자료의 name_en 은 출처 표의 자리를 그대로 이은 글이라 부호 꼬리가 붙어 있다:
 *   「… | SEX_BTSX」 「Annex 1.2 | sheet: Cannabis | CANNABIS」 「SUMMARY TABLE D | TOTAL GAMBLING EXPENDITURE | 2024–25 | Casino」
 * 뜻을 가르는 꼬리(남녀 · 주종 · 나이 · 약물)는 떼지 않고 말로 바꾼다.
 */
const WORDS: Record<string, string> = {
  SEX_BTSX: 'both sexes',
  SEX_MLE: 'male',
  SEX_FMLE: 'female',
  AGEGROUP_YEARSALL: 'all ages',
  ALCOHOLTYPE_SA_TOTAL: 'all beverage types',
  ALCOHOLTYPE_SA_BEER: 'beer',
  ALCOHOLTYPE_SA_WINE: 'wine',
  ALCOHOLTYPE_SA_SPIRITS: 'spirits',
  ADVERTISINGTYPE_SA_BEER_ADS: 'beer',
  ADVERTISINGTYPE_SA_SPIRITS_ADS: 'spirits',
};

const MPOWER: Record<string, string> = {
  M: 'monitoring tobacco use and prevention policies',
  P: 'protecting people from tobacco smoke',
  O: 'offering help to quit',
  W: 'warning about the dangers (health warnings on packs)',
  'W-MM': 'warning about the dangers (mass media campaigns)',
  E: 'enforcing bans on advertising, promotion and sponsorship',
  R: 'raising taxes on tobacco',
};

const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
/** 모두 큰 글자인 토막을 문장 꼴로(짧은 약자와 이름은 그대로) */
const KEEP = new Set(['GGR', 'GGY', 'PAGCOR', 'LPM', 'FY', 'CY', 'NPS']);
const sentence = (s: string) =>
  /[a-z]/.test(s.replace(/\(.*?\)/g, ''))
    ? s
    : s
        .split(' ')
        .map((w, i) => (KEEP.has(w) || /\d/.test(w) ? w : i === 0 ? w[0] + w.slice(1).toLowerCase() : w.toLowerCase()))
        .join(' ');

const CODE = /^[A-Z0-9]+(_[A-Za-z0-9-]+)+$/;
/** 말로 바꿀 줄 모르는 부호 — 있으면 시험이 붉어진다(뜻을 말없이 빼지 않게) */
export const unknownCodes = (name: string): string[] =>
  name
    .split('|')
    .map((p) => p.trim())
    .filter((p) => CODE.test(p) && !WORDS[p] && !MPOWER[/^TOBACCO_INDICATOR_(.+)_Group$/.exec(p)?.[1] ?? '']);

/**
 * acrossCountries — 여러 나라를 한 이름으로 부르는 자리(지구본). 치료받은 사람의 약물은 나라마다
 * 더 좁게 적은 곳이 있어(묶음 Hallucinogens · 적힌 것 LSD) 그 자리에서는 묶음 이름만 쓴다.
 */
export function readableIndicatorEn(name: string, acrossCountries = false): string {
  if (!name.includes('|')) return name;
  const parts = name
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean);
  const [head, ...rest] = parts;

  const mpower = /TOBACCO_INDICATOR_([A-Z]+(?:-MM)?)_Group/.exec(name);
  if (mpower && MPOWER[mpower[1]]) return `MPOWER tobacco control (WHO overview): ${MPOWER[mpower[1]]}`;

  // 유엔마약범죄사무소 세계마약보고서 부록
  const annex = /^Annex (\d\.\d)$/.exec(head)?.[1];
  if (annex === '1.2' || annex === '1.4') {
    const sheet = /^sheet:\s*(.+)$/.exec(rest[0] ?? '')?.[1];
    if (sheet) {
      const drug =
        sheet === 'NPS'
          ? 'new psychoactive substances (NPS)'
          : sheet === 'Ecstasy'
            ? '“ecstasy”-type substances'
            : sheet.replace(/\b[A-Z](?=[a-z])/g, (c) => c.toLowerCase());
      return `Prevalence of use: ${drug}, ${annex === '1.2' ? 'general population' : 'young people'}`;
    }
  }
  if (annex === '5.1') {
    const of = (k: string) =>
      parts
        .find((p) => p.startsWith(`${k}:`))
        ?.slice(k.length + 1)
        .trim();
    const group = of('DrugGroup') ?? of('Drug');
    const drug = of('Drug') ?? group;
    if (group && drug) {
      const own = /^sin dato$/i.test(drug) ? 'drug not recorded' : `recorded as ${lowerFirst(drug)}`;
      const narrower = acrossCountries || drug === group ? '' : ` (${own})`;
      return `People treated for drug problems, by primary drug: ${lowerFirst(group)}${narrower}`;
    }
  }

  // 호주 도박 통계
  const au = /^SUMMARY TABLE [A-Z]$/.test(head) ? /^TOTAL GAMBLING (\w+)$/.exec(rest[0] ?? '') : null;
  if (au && rest.length === 3) return `Gambling ${au[1].toLowerCase()} ${rest[1]}: ${rest[2]}`;
  // 필리핀 · 네바다
  if (/^PHILIPPINE GAMING INDUSTRY DATA/.test(head)) {
    const last = rest[rest.length - 1];
    return `Gross gaming revenue, Philippines, ${/\d{4}/.exec(head)?.[0] ?? ''}: ${/^TOTAL INDUSTRY/.test(last) ? 'total industry' : last}`;
  }
  if (/^NEVADA GAMING CONTROL BOARD/.test(head)) {
    const what = sentence(rest[0]).replace(/\bjune\b/, 'June');
    return `Nevada: ${lowerFirst(what)}${rest[1] && !/^(Statewide|Total)$/.test(rest[1]) ? `, ${rest[1]}` : ''}`;
  }

  // 나머지: 자료 갈래 글(source: · topic: · sheet:)은 떼고, 부호는 말로, 표의 줄 이름은 「:」 뒤에
  const codes: string[] = [];
  const text: string[] = [];
  for (const p of rest) {
    if (/^(source|topic|sheet):/.test(p)) continue;
    // 이름에 나이가 이미 적혀 있으면((15+)) 「all ages」는 어긋난 말이 된다
    if (p === 'AGEGROUP_YEARSALL' && /\(\d+\+\s*\)/.test(head)) continue;
    if (WORDS[p]) codes.push(WORDS[p]);
    else if (!CODE.test(p)) text.push(sentence(p));
  }
  const base = codes.includes('all beverage types') ? head.replace(/, by beverage type$/, '') : head;
  return [[sentence(base), ...codes].join(', '), ...text].join(': ');
}
