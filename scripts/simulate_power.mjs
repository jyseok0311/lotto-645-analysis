// 편향 검출력 몬테카를로 → data/power.json
//   random   : 번호와 무관한 무작위 패턴 편향 + 카이제곱 (제조 오차에 해당하는 현실적 경우)
//   gradient : 번호 크기에 비례하는 편향 + 카이제곱
//   trend    : 번호 크기에 비례하는 편향 + 추세검정 (편향 방향을 미리 아는 경우에만 가능)
//   tolerance: 볼 질량을 4g ±5% 안에서 무작위 배정, 질량 민감도 S 로 확률 편향 환산
//   실행:  node scripts/simulate_power.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rng } from './sim3d.mjs';
import { sum, mean } from './stats.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const N_NOW = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'lotto_all.json'), 'utf8')).length;

// 비너스 사양 시뮬레이터에서 직접 잰 값 (scripts/tol_measure.mjs, 볼세트 4벌) — 고정 상수
const TOL = { S: -1.39, massTol: 0.05, ballMassG: 4.0,
  sets: [ { seed: 8121, mode: '균등', draws: 233886, spread: 13.74, S: -1.397, rTrend: -0.148 },
          { seed: 4242, mode: '균등', draws: 126599, spread: 15.30, S: -1.386, rTrend: -0.262 },
          { seed: 1357, mode: '균등', draws: 126755, spread: 13.54, S: -1.398, rTrend: -0.236 },
          { seed: 9090, mode: '정규', draws: 126751, spread: 13.91, S: -1.388, rTrend: 0.142 } ] };

const R = rng(20261217);
const gauss = () => { let u = 0, v = 0; while (!u) u = R(); while (!v) v = R();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const IDX = [...Array(45)].map((_, i) => i + 1);
const SXX = sum(IDX.map(x => (x - 23) ** 2));

function devs(spread, mode) {
  if (mode === 'tolerance') { const m = IDX.map(() => 1 + TOL.massTol * (2 * R() - 1)), mm = mean(m);
    return m.map(v => TOL.S * (v - mm) / mm); }
  return IDX.map(i => mode === 'random' ? spread * (R() - 0.5) : (spread / 2) * (i - 23) / 22);
}
function trial(spread, mode, n) {
  const raw = devs(spread, mode).map(d => 1 + d), S = sum(raw);
  let rem = n * 6, pr = 1, x2 = 0, sxy = 0, sy = 0, syy = 0; const E = n * 6 / 45, c = new Array(45);
  for (let i = 0; i < 45; i++) { let v;
    if (i < 44) { const p = raw[i] / S, q = p / pr, mu = rem * q, sdv = Math.sqrt(Math.max(rem * q * (1 - q), 1e-9));
      v = Math.round(mu + gauss() * sdv); if (v < 0) v = 0; if (v > rem) v = rem; rem -= v; pr -= p; } else v = rem;
    c[i] = v; x2 += (v - E) ** 2 / E; sy += v; }
  const my = sy / 45; for (let i = 0; i < 45; i++) { sxy += (i + 1 - 23) * (c[i] - my); syy += (c[i] - my) ** 2; }
  const r = sxy / Math.sqrt(SXX * syy), tz = r * Math.sqrt(43 / Math.max(1 - r * r, 1e-12));
  return { chi: x2 > 61.656, trend: Math.abs(tz) > 1.959964 };
}
function power(spread, mode, n, reps = 1500) {
  const key = mode === 'trend' ? 'trend' : 'chi', m = mode === 'trend' ? 'gradient' : mode; let hit = 0;
  for (let i = 0; i < reps; i++) if (trial(spread, m, n)[key]) hit++;
  return hit / reps;
}
function need80(spread, mode) {
  let lo = 100, hi = 2e6; if (power(spread, mode, hi, 300) < 0.8) return null;
  for (let i = 0; i < 16; i++) { const mid = Math.round(Math.sqrt(lo * hi)); power(spread, mode, mid, 1000) < 0.8 ? lo = mid : hi = mid; }
  return Math.round(Math.sqrt(lo * hi));
}
function limitAt(mode, n) {            // n회차에서 80% 로 잡히는 최소 편향
  let lo = 0.01, hi = 0.8;
  for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; power(mid, mode, n, 1500) < 0.8 ? lo = mid : hi = mid; }
  return +((lo + hi) / 2).toFixed(3);
}

const NS = [1000, 2500, 5000, 10000, 25000, 50000, 100000];
const SPREADS = [0.05, 0.10, 0.15, 0.20, 0.25];
const MODES = ['random', 'gradient', 'trend'];
const t0 = Date.now();
const curves = SPREADS.map(s => ({ spread: s, random: NS.map(n => +power(s, 'random', n).toFixed(3)) }));
const table = SPREADS.map(s => { const row = { spread: s };
  for (const m of MODES) row[m] = { need80: need80(s, m), atNow: +power(s, m, N_NOW, 3000).toFixed(3) };
  return row; });
const nullRate = +power(0, 'random', N_NOW, 6000).toFixed(3);
const tolNeed = need80(0, 'tolerance'), tolNow = +power(0, 'tolerance', N_NOW, 6000).toFixed(3);
const tolSpread = +mean(TOL.sets.map(s => s.spread)).toFixed(1);
const ink = [5, 20, 50].map(mg => { const dm = mg / 1000 / TOL.ballMassG * 100, bias = dm * Math.abs(TOL.S);
  const n = Math.round(tolNeed * (tolSpread / bias) ** 2);
  return { label: '인쇄 잉크', mg, dm: +dm.toFixed(2), bias: +bias.toFixed(2), n, yrs: Math.round(n / 52) }; });
ink.push({ label: '공식 허용오차 ±5%', mg: 400, dm: 10, bias: tolSpread, n: tolNeed, yrs: Math.round(tolNeed / 52) });

const out = { nNow: N_NOW, NS, curves, table, nullRate,
  limit: { trend: limitAt('trend', N_NOW), random: limitAt('random', N_NOW) },
  five: table[0],
  tol: { ...TOL, spreadMean: tolSpread, spreadMin: Math.min(...TOL.sets.map(s => s.spread)), spreadMax: Math.max(...TOL.sets.map(s => s.spread)),
         need80: tolNeed, yrs80: Math.round(tolNeed / 52), atNow: tolNow }, ink,
  generated: new Date().toISOString().slice(0, 10) };
fs.writeFileSync(path.join(ROOT, 'data', 'power.json'), JSON.stringify(out), 'utf8');
console.log(`검출력 시뮬 완료 (${((Date.now() - t0) / 1000).toFixed(0)}초) → data/power.json`);
console.log(`  현재 ${N_NOW}회차 검출 한계: 방향 아는 경우 ${(out.limit.trend * 100).toFixed(0)}% / 무작위 패턴 ${(out.limit.random * 100).toFixed(0)}%  (null 기각률 ${(nullRate * 100).toFixed(1)}%)`);
table.forEach(r => console.log(`  편향 ${(r.spread * 100).toFixed(0).padStart(2)}%  무작위 ${String(r.random.need80).padStart(7)}회차 (지금 ${(r.random.atNow * 100).toFixed(0)}%) · 비례+카이 ${String(r.gradient.need80).padStart(7)} · 비례+추세 ${String(r.trend.need80).padStart(7)} (지금 ${(r.trend.atNow * 100).toFixed(0)}%)`));
console.log(`  허용오차 볼세트: 80% 검출 ${tolNeed.toLocaleString()}회차 (${out.tol.yrs80}년), 지금 검출력 ${(tolNow * 100).toFixed(0)}%`);
