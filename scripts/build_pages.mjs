// data/analysis.json · data/power.json 의 값을 페이지에 채워 넣는다. 여러 번 실행해도 결과가 같다.
//   - <span data-v="a.meta.draws" data-f="int">…</span>  → 값으로 채움 (a = analysis, p = power)
//   - <script id="report-data" type="application/json">…</script> → 차트용 데이터 전체
//   실행:  node scripts/build_pages.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = { a: JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'analysis.json'), 'utf8')),
            p: JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'power.json'), 'utf8')) };
const PAGES = ['index.html', 'report/index.html', 'picker/index.html'];

const minus = s => String(s).replace(/-/g, '−');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FMT = {
  raw: v => String(v),
  txt: v => esc(v),
  int: v => Math.round(v).toLocaleString('en-US'),
  f0: v => minus(Number(v).toFixed(0)), f1: v => minus(Number(v).toFixed(1)),
  f2: v => minus(Number(v).toFixed(2)), f3: v => minus(Number(v).toFixed(3)),
  pct0: v => minus((v * 100).toFixed(0)) + '%', pct1: v => minus((v * 100).toFixed(1)) + '%',
  p: v => v < 0.001 ? minus(v.toExponential(1)) : v.toFixed(3),
  date: v => String(v).replace(/-/g, '.'),
  yrs: v => Math.round(v / 52).toLocaleString('en-US'),
  fewer: v => ((1 - v) * 100).toFixed(0) + '%',          // 선호도 0.90 → "10%"
};
const get = p => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), V);

let total = 0;
for (const page of PAGES) {
  const fp = path.join(ROOT, page);
  if (!fs.existsSync(fp)) continue;
  let h = fs.readFileSync(fp, 'utf8'), n = 0;
  h = h.replace(/<span data-v="([^"]+)" data-f="([^"]+)">[^<]*<\/span>/g, (m, key, f) => {
    const v = get(key);
    if (v === undefined || v === null) throw new Error(`${page}: 값 없음 — ${key}`);
    if (!FMT[f]) throw new Error(`${page}: 알 수 없는 형식 — ${f}`);
    n++; return `<span data-v="${key}" data-f="${f}">${FMT[f](v)}</span>`;
  });
  if (h.includes('<script id="report-data" type="application/json">')) {
    h = h.replace(/(<script id="report-data" type="application\/json">)[\s\S]*?(<\/script>)/,
      (m, a, b) => a + JSON.stringify(V).replace(/</g, '\\u003c') + b);
  }
  fs.writeFileSync(fp, h, 'utf8');
  console.log(`  ✓ ${page}  (${n}곳)`); total += n;
}
console.log(`페이지 갱신 완료: 1~${V.a.meta.draws}회차 기준, 총 ${total}곳`);
