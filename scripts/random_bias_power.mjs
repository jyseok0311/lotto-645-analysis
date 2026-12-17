// "5% 편향에 442년"이 번호 순서와 무관한 무작위 패턴 편향에서도 성립하는지 확인한다.
//   gradient : 편향이 번호 크기에 비례 (기존 power.mjs 의 인공 시나리오)
//   random   : 번호마다 편차를 [-s/2, +s/2] 균등분포에서 무작위로 뽑음 (제조 오차에 해당)
// 두 경우 모두 카이제곱 전방위 검정(유의수준 5%)의 검출력을 몬테카를로로 구한다.
//   실행:  node scripts/random_bias_power.mjs
import { rng } from './sim3d.mjs';

const R = rng(20261217);
const gauss = () => { let u = 0, v = 0; while (!u) u = R(); while (!v) v = R();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

function probs(spread, kind) {
  const dev = [...Array(45)].map((_, i) =>
    kind === 'gradient' ? (spread / 2) * ((i + 1) - 23) / 22 : spread * (R() - 0.5));
  const raw = dev.map(d => 1 + d), S = raw.reduce((a, c) => a + c, 0);
  return raw.map(v => v / S);                       // 공 1개가 그 번호일 확률 (합 1)
}
function multinomial(total, p) {
  const out = new Array(45); let rem = total, pr = 1;
  for (let i = 0; i < 44; i++) {
    const q = p[i] / pr, mu = rem * q, sd = Math.sqrt(Math.max(rem * q * (1 - q), 1e-9));
    let v = Math.round(mu + gauss() * sd); if (v < 0) v = 0; if (v > rem) v = rem;
    out[i] = v; rem -= v; pr -= p[i];
  }
  out[44] = Math.max(rem, 0); return out;
}
const CRIT = 61.656;                                 // 카이제곱(df 44) 상위 5% 임계값
function power(spread, kind, n, reps = 2000) {
  let hit = 0;
  for (let r = 0; r < reps; r++) {
    const cnt = multinomial(n * 6, probs(spread, kind));   // random 은 매 반복 새 볼세트
    const E = n * 6 / 45; let x2 = 0; for (const v of cnt) x2 += (v - E) ** 2 / E;
    if (x2 > CRIT) hit++;
  }
  return hit / reps;
}
function need80(spread, kind) {
  let lo = 500, hi = 400000;
  for (let i = 0; i < 14; i++) { const mid = Math.round(Math.sqrt(lo * hi)); power(spread, kind, mid, 1200) < 0.8 ? lo = mid : hi = mid; }
  return Math.round(Math.sqrt(lo * hi));
}

console.log('■ 카이제곱 검정으로 80% 검출에 필요한 회차 — 편향 패턴별 비교\n');
console.log('  편향(최대−최소)   번호 크기에 비례       번호와 무관한 무작위');
for (const s of [0.05, 0.10, 0.15]) {
  const g = need80(s, 'gradient'), r = need80(s, 'random');
  console.log(`  ${(s * 100).toFixed(0).padStart(6)}%        ${g.toLocaleString().padStart(8)}회차 (${Math.round(g / 52)}년)     ${r.toLocaleString().padStart(8)}회차 (${Math.round(r / 52)}년)`);
}
console.log('\n■ 1,241회차에서의 카이제곱 검출력');
for (const s of [0.05, 0.10, 0.15]) {
  console.log(`  편향 ${(s * 100).toFixed(0).padStart(2)}%   비례 ${(power(s, 'gradient', 1241) * 100).toFixed(0).padStart(3)}%   무작위 ${(power(s, 'random', 1241) * 100).toFixed(0).padStart(3)}%`);
}
console.log('\n  null 확인(편향 0): 기각률 ' + (power(0, 'random', 1241, 4000) * 100).toFixed(1) + '% (명목 5%)');
