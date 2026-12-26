/**
 * 지구본에서 고른 분야를 나라 페이지로 잇기 (SOC-ADDICT-3 ■2) — 순수 함수(시험이 본다).
 *
 * 주소: /countries/<ISO3>?field=<분야 표>&ind=<지표 번호>
 *   분야 표 = 분야 부호(alcohol · gambling …). 부호에 글자 · 숫자 · 줄표 말고 다른 것이 있으면(한글 등) 차례 번호로 「f3」.
 *   지표 번호 = 실린 지표 목록의 번호(index.json 의 id) — 주소에 한글이 들지 않는다.
 *   field 가 없거나 이 페이지에 없는 분야면 「고르지 않음」 — 모든 분야를 펼친다.
 *   field 가 있고 그 분야에 이 나라의 지표 줄이 있으면 그 분야를 맨 위에 펼치고 나머지는 접는다.
 *   field 가 있는데 그 분야에 줄이 없으면 missing — 맨 위에 알리고 다른 분야를 모두 펼친다.
 */

export interface FieldFocus {
  /** 고른 분야 표 · 고르지 않았으면 null */
  field: string | null;
  /** 고른 지표 번호(그 줄에 표시) · 없으면 null */
  indicator: string | null;
  /** 고른 분야에 이 나라의 자료가 없다 */
  missing: boolean;
  /** 화면에 놓는 차례(분야 부호) */
  order: string[];
  /** 처음에 펼쳐 두는 분야 */
  open: string[];
}

/** 주소에 싣는 분야 표 — 부호가 영문 · 숫자 · 줄표뿐이면 부호 그대로, 아니면 「f<차례>」(0부터) */
export const fieldToken = (code: string, index: number): string => (/^[A-Za-z0-9_-]+$/.test(code) ? code : `f${index}`);

/** 나라 페이지 주소의 물음표 뒤 — 분야 표와 지표 번호를 붙인다. 분야가 없으면 빈 글. */
export function focusQuery(field: string | null | undefined, indicator?: number | null): string {
  if (!field) return '';
  const q = new URLSearchParams({ field });
  if (indicator !== null && indicator !== undefined) q.set('ind', String(indicator));
  return `?${q.toString()}`;
}

export function fieldFocus(search: string, sections: Array<{ code: string; rows: number }>): FieldFocus {
  const q = new URLSearchParams(search);
  const codes = sections.map((s) => s.code);
  const wanted = q.get('field');
  const hit = wanted ? sections.find((s) => s.code === wanted) : undefined;
  if (!hit) return { field: null, indicator: null, missing: false, order: codes, open: codes };
  const rest = codes.filter((c) => c !== hit.code);
  if (hit.rows === 0) {
    return { field: hit.code, indicator: null, missing: true, order: [hit.code, ...rest], open: rest };
  }
  return { field: hit.code, indicator: q.get('ind') || null, missing: false, order: [hit.code, ...rest], open: [hit.code] };
}

/** 처음 그려지기 전에 붙이는 꾸밈의 자리(<style> 의 id) — 화면이 주소를 읽고 나면 FieldSections 가 뗀다 */
export const EARLY_STYLE_ID = 'field-early';
const IND = '__IND__';

/**
 * 처음 그려질 때부터 고른 분야만 펼쳐져 보이게 하는 꾸밈 (SOC-ADDICT-4 ■5) — 분야마다 한 벌.
 * 서버가 지은 것은 「모두 펼침」이라, 브라우저가 화면을 깨울 때까지 이 꾸밈이 fieldFocus 와 같은 모습을 만든다.
 * 무엇을 펼치고 어떤 차례로 놓는지는 fieldFocus 가 정한다(규칙은 하나).
 * 문서가 다 읽히기 전([data-fields-end] 가 아직 없을 때)에는 고르지 않은 칸을 감춘다 — 위로 끼어들며 밀리지 않게.
 */
export function earlyFieldCss(sections: Array<{ code: string; rows: number }>): Record<string, string> {
  const root = '[data-fields]';
  const box = (code: string) => `${root}>[data-field="${code}"]`;
  return Object.fromEntries(
    sections.map(({ code }) => {
      const f = fieldFocus(`?field=${encodeURIComponent(code)}`, sections);
      const closed = sections.filter((s) => !f.open.includes(s.code)).map((s) => s.code);
      const css = [
        `${box(code)}{order:-1}`,
        `${root}:not(:has(>[data-fields-end]))>section:not([data-field="${code}"]){visibility:hidden}`,
        ...closed.map((c) => `${box(c)}>[data-field-body]{display:none}${box(c)} [data-mark]{font-size:0}${box(c)} [data-mark]::before{content:"+";font-size:1.125rem}`),
        `${root} [data-field-button]{background:var(--card-bg);border-color:var(--border);color:var(--text-main)}`,
        `${root} [data-field-button="${code}"]{background:var(--primary);border-color:var(--primary);color:#fff}`,
        f.missing
          ? `${root}>[data-field-missing]{display:block}`
          : `${box(code)}{border:2px solid var(--primary)}${box(code)} tr[data-ind="${IND}"] [data-picked-mark]{display:inline-block}${box(code)} tr[data-ind="${IND}"]>*{background:var(--primary-soft)}`,
      ];
      return [code, css.join('')];
    }),
  );
}

/** 분야 칸보다 앞에 놓는 짧은 글 — 주소의 분야가 이 페이지에 있을 때만 꾸밈을 붙인다(목록에 없는 말과 수가 아닌 지표 번호는 버린다) */
export function earlyFieldScript(sections: Array<{ code: string; rows: number }>): string {
  const map = JSON.stringify(earlyFieldCss(sections)).replace(/</g, '\\u003c');
  return `(function(){try{var m=${map},q=new URLSearchParams(location.search),f=q.get("field"),i=q.get("ind")||"";if(!f||!Object.prototype.hasOwnProperty.call(m,f))return;var s=document.createElement("style");s.id="${EARLY_STYLE_ID}";s.textContent=m[f].split("${IND}").join(/^[0-9]+$/.test(i)?i:"none");document.head.appendChild(s)}catch(e){}})()`;
}
