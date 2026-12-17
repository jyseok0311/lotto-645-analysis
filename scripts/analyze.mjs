// 리포트의 모든 데이터 기반 수치를 data/lotto_all.json 에서 다시 계산한다.
//   실행:  node scripts/analyze.mjs            → data/analysis.json, data/number_stats.csv
//          node scripts/analyze.mjs --upto 1241  (특정 회차까지만 써서 검산, 파일은 쓰지 않음)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chi2p, normP2, hyper, C, lnGamma, sum, mean, sd } from './stats.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const argUpto = process.argv.indexOf('--upto');
const UPTO = argUpto > 0 ? Number(process.argv[argUpto + 1]) : Infinity;
const DRY = argUpto > 0;

const ALL = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'lotto_all.json'), 'utf8'));
const D = ALL.filter(r => r.draw <= UPTO);
const N = D.length, T = N * 6, TOT = C(45, 6);
const r4 = x => +x.toFixed(4);
const pois = (k, l) => Math.exp(-l + k * Math.log(l) - lnGamma(k + 1));
const sortedNums = r => [...r.numbers].sort((a, b) => a - b);
const corr = (xs, ys) => { const mx = mean(xs), my = mean(ys);
  return sum(xs.map((x, i) => (x - mx) * (ys[i] - my))) / Math.sqrt(sum(xs.map(x => (x - mx) ** 2)) * sum(ys.map(y => (y - my) ** 2))); };
const corrP = (r, n) => normP2(r * Math.sqrt((n - 2) / Math.max(1 - r * r, 1e-12)));
const IDX = [...Array(45)].map((_, i) => i + 1);

// ───────────────────────── 1부. 무작위성 검정 10종 ─────────────────────────
const tests = [];
const freq = Array(46).fill(0); D.forEach(r => r.numbers.forEach(n => freq[n]++));
const E = T / 45, SDn = Math.sqrt(E * (1 - 1 / 45));
{ let x2 = 0; for (let i = 1; i <= 45; i++) x2 += (freq[i] - E) ** 2 / E;
  tests.push({ name: '번호별 출현 균등성', stat: `χ²=${x2.toFixed(2)} (df 44)`, p: chi2p(x2, 44) }); }
const bfreq = Array(46).fill(0); D.forEach(r => bfreq[r.bonus]++);
let bonusStat;
{ let x2 = 0; const Eb = N / 45; for (let i = 1; i <= 45; i++) x2 += (bfreq[i] - Eb) ** 2 / Eb;
  bonusStat = { x2, p: chi2p(x2, 44) };
  tests.push({ name: '보너스 번호 균등성', stat: `χ²=${x2.toFixed(2)} (df 44)`, p: bonusStat.p }); }
{ const oc = Array(7).fill(0); D.forEach(r => oc[r.numbers.filter(n => n % 2).length]++);
  let x2 = 0; for (let k = 0; k <= 6; k++) { const e = N * hyper(k, 45, 23, 6); x2 += (oc[k] - e) ** 2 / e; }
  tests.push({ name: '홀짝 구성 분포', stat: `χ²=${x2.toFixed(2)} (df 6)`, p: chi2p(x2, 6) }); }
const sums = D.map(r => sum(r.numbers));
const theoSD = Math.sqrt(6 * ((45 * 45 - 1) / 12) * (39 / 44));
{ const z = (mean(sums) - 138) / (theoSD / Math.sqrt(N));
  tests.push({ name: '번호 합계 평균', stat: `z=${z.toFixed(2)}`, p: normP2(z) }); }
const hasCons = s => s.some((v, i) => i && v === s[i - 1] + 1);
const consCount = D.filter(r => hasCons(sortedNums(r))).length;
const pCons = 1 - C(40, 6) / TOT;
{ const z = (consCount - N * pCons) / Math.sqrt(N * pCons * (1 - pCons));
  tests.push({ name: '연속번호 출현율', stat: `z=${z.toFixed(2)}`, p: normP2(z) }); }
{ const occ = Array(7).fill(0);
  for (let i = 1; i < N; i++) { const a = new Set(D[i - 1].numbers); occ[D[i].numbers.filter(n => a.has(n)).length]++; }
  let x2 = 0, cells = 0;
  for (let k = 0; k <= 6; k++) { const e = (N - 1) * hyper(k, 45, 6, 6); if (e < 1) continue; x2 += (occ[k] - e) ** 2 / e; cells++; }
  tests.push({ name: '직전 회차 중복수', stat: `χ²=${x2.toFixed(2)} (df ${cells - 1})`, p: chi2p(x2, cells - 1) }); }
let eraStat;
{ const K = 4, seg = Math.ceil(N / K), tab = [...Array(K)].map(() => Array(46).fill(0));
  D.forEach((r, i) => r.numbers.forEach(n => tab[Math.min(K - 1, Math.floor(i / seg))][n]++));
  const colT = IDX.map(n => sum(tab.map(t => t[n]))), rowT = tab.map(t => sum(t.slice(1))), G = sum(rowT);
  let x2 = 0; for (let k = 0; k < K; k++) for (let n = 1; n <= 45; n++) { const e = rowT[k] * colT[n - 1] / G; x2 += (tab[k][n] - e) ** 2 / e; }
  eraStat = { x2, df: (K - 1) * 44, p: chi2p(x2, (K - 1) * 44) };
  tests.push({ name: '시대별 분포 동질성', stat: `χ²=${x2.toFixed(1)} (df ${eraStat.df})`, p: eraStat.p }); }
{ let zsum = 0;
  for (let n = 1; n <= 45; n++) { const seq = D.map(r => r.numbers.includes(n) ? 1 : 0);
    const n1 = sum(seq), n0 = N - n1; let runs = 1; for (let i = 1; i < N; i++) if (seq[i] !== seq[i - 1]) runs++;
    const mu = 2 * n1 * n0 / N + 1, va = 2 * n1 * n0 * (2 * n1 * n0 - N) / (N * N * (N - 1));
    zsum += (runs - mu) / Math.sqrt(va); }
  const zc = zsum / Math.sqrt(45);                    // 45개 번호 결합 z
  tests.push({ name: '런 검정 (주기성)', stat: `평균 z=${(zsum / 45).toFixed(2)}`, p: normP2(zc) }); }
{ const gaps = []; const pg = 6 / 45, bins = [1, 2, 3, 4, 5, 6, 7, 8, 10, 13, 17, 25];
  for (let n = 1; n <= 45; n++) { let last = -1; D.forEach((r, i) => { if (r.numbers.includes(n)) { if (last >= 0) gaps.push(i - last); last = i; } }); }
  let x2 = 0;
  for (let b = 0; b < bins.length; b++) { const lo = bins[b], hi = b + 1 < bins.length ? bins[b + 1] - 1 : Infinity;
    const o = gaps.filter(g => g >= lo && g <= hi).length;
    const e = gaps.length * (Math.pow(1 - pg, lo - 1) - (hi === Infinity ? 0 : Math.pow(1 - pg, hi)));
    x2 += (o - e) ** 2 / e; }
  tests.push({ name: '재출현 간격 분포', stat: `χ²=${x2.toFixed(2)} (df ${bins.length - 1})`, p: chi2p(x2, bins.length - 1) }); }
{ const seen = new Set(); let dup = 0;
  D.forEach(r => { const k = sortedNums(r).join('-'); seen.has(k) ? dup++ : seen.add(k); });
  const lam = N * (N - 1) / 2 / TOT; let cum = 0; for (let k = 0; k < dup; k++) cum += pois(k, lam);
  tests.push({ name: '동일 조합 중복', stat: `${dup}건 / 기대 ${lam.toFixed(2)}건`, p: Math.min(1, 1 - cum) }); }
tests.forEach(t => t.p = r4(t.p));

// 번호 빈도 요약
const zOf = n => (freq[n] - E) / SDn;
const byFreq = [...IDX].sort((a, b) => freq[b] - freq[a]);
const maxAbsZ = Math.max(...IDX.map(n => Math.abs(zOf(n))));
const outside2s = IDX.filter(n => Math.abs(zOf(n)) > 2).length;

// 합계 분포 (이론값은 전수 DP)
const cnt = Array.from({ length: 7 }, () => new Float64Array(300)); cnt[0][0] = 1;
for (let v = 1; v <= 45; v++) for (let k = 5; k >= 0; k--) for (let s = 0; s + v < 300; s++) if (cnt[k][s]) cnt[k + 1][s + v] += cnt[k][s];
const bins = [];
for (let b = 40; b < 250; b += 15) { let e = 0; for (let s = b; s < b + 15; s++) e += cnt[6][s] || 0;
  bins.push({ lo: b, hi: b + 14, obs: sums.filter(t => t >= b && t < b + 15).length, exp: +(e / TOT * N).toFixed(2) }); }

// ───────────────────────── 2부. 구매자 선호도 ─────────────────────────
// 게임 수는 5등 당첨자수로 추정하되, 그 회차 당첨번호의 인기도가 섞이지 않도록 앞뒤 회차 평균을 쓴다.
const P5 = 20 * C(39, 3) / TOT;
D.forEach(r => r.g = r.rank5.winners / P5);
const adjCount = (s, W) => { let c = 0;
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const d = Math.abs(s[i] - s[j]);
    if (d === W) c++; else if (d === 1 && Math.floor((s[i] - 1) / W) === Math.floor((s[j] - 1) / W)) c++; }
  return c; };
const A = [];
for (let i = 1; i < N - 1; i++) { const r = D[i], s = sortedNums(r);
  A.push({ draw: r.draw, date: r.date, nums: s, w: r.rank1.winners, prize: r.rank1.prize, exp1: (D[i - 1].g + D[i + 1].g) / 2 / TOT,
    f: { sum: sum(s), spread: s[5] - s[0], le31: s.filter(n => n <= 31).length, ge32: s.filter(n => n >= 32).length, cons: hasCons(s), adj: adjCount(s, 7) } }); }
const Knorm = sum(A.map(r => r.w)) / sum(A.map(r => r.exp1)); A.forEach(r => r.exp1 *= Knorm);
function RR(label, sel) { const g = A.filter(sel), o = sum(g.map(r => r.w)), e = sum(g.map(r => r.exp1));
  if (o < 1) return { label, n: g.length, rr: null, lo: null, hi: null, p: null };
  const rr = o / e, se = 1 / Math.sqrt(o);
  return { label, n: g.length, rr: r4(rr), lo: r4(rr * Math.exp(-1.96 * se)), hi: r4(rr * Math.exp(1.96 * se)), p: normP2(Math.log(rr) / se) }; }

const nums = IDX.map(n => { const r = RR('' + n, x => x.nums.includes(n)); return { n, freq: freq[n], rr: r.rr, lo: r.lo, hi: r.hi }; });
const prefCorr = corr(IDX, nums.map(x => x.rr));
const mxN = 23, myR = mean(nums.map(x => x.rr));
const prefSlope = sum(IDX.map((x, i) => (x - mxN) * (nums[i].rr - myR))) / sum(IDX.map(x => (x - mxN) ** 2));
const byPref = [...nums].sort((a, b) => b.rr - a.rr);

const feats = [
  RR('합계 110 이하', r => r.f.sum <= 110), RR('합계 111~130', r => r.f.sum > 110 && r.f.sum <= 130),
  RR('합계 131~150', r => r.f.sum > 130 && r.f.sum <= 150), RR('합계 151~170', r => r.f.sum > 150 && r.f.sum <= 170),
  RR('합계 171 이상', r => r.f.sum > 170),
  RR('폭 20 이하', r => r.f.spread <= 20), RR('폭 21~35', r => r.f.spread > 20 && r.f.spread <= 35), RR('폭 36 이상', r => r.f.spread > 35),
  RR('연속번호 포함', r => r.f.cons), RR('연속번호 없음', r => !r.f.cons),
  RR('31 이하 6개', r => r.f.le31 === 6), RR('31 이하 3개 이하', r => r.f.le31 <= 3),
];
const featBy = l => feats.find(f => f.label === l);
const hotType = RR('폭 20 이하 · 31 이하 5개 이상', r => r.f.spread <= 20 && r.f.le31 >= 5);
const coldType = RR('폭 36 이상 · 31 이하 3개 이하', r => r.f.spread > 35 && r.f.le31 <= 3);
const vmr = sum(A.map(r => (r.w - r.exp1) ** 2 / r.exp1)) / A.length;

// 추첨기 조건(합계≥165 · 32이상≥2 · 폭≥33 · 용지 인접 1~2쌍)에 맞았던 과거 회차
const pickerRule = RR('추첨기 조건', r => r.f.sum >= 165 && r.f.ge32 >= 2 && r.f.spread >= 33 && r.f.adj >= 1 && r.f.adj <= 2);

// ───────────────────────── 3부. 물리 가설 ─────────────────────────
const allNums = D.flatMap(r => r.numbers);
const zTrend = (mean(allNums) - 23) / (Math.sqrt((45 * 45 - 1) / 12) / Math.sqrt(T));
const freqCorr = corr(IDX, IDX.map(n => freq[n]));
const c19 = sum(IDX.filter(n => n < 10).map(n => freq[n])), e19 = T * 9 / 45;
const z19 = (c19 - e19) / Math.sqrt(e19 * (1 - 9 / 45));
const byY = {}; D.forEach(r => { const y = r.date.slice(0, 4); (byY[y] ??= []).push(...r.numbers); });
const yrs = Object.keys(byY).sort(), yr = corr(yrs.map(Number), yrs.map(y => mean(byY[y])));
const phys = [
  { hyp: '번호가 클수록 잉크가 많아 무겁다', name: '번호값 ↔ 출현빈도 추세', stat: `r = ${freqCorr.toFixed(3)} / z = ${zTrend.toFixed(2)}`, p: r4(normP2(zTrend)) },
  { hyp: '각인 면적 차이로 질량이 다르다', name: '한 자리(1–9) vs 두 자리', stat: `z = ${z19.toFixed(2)}`, p: r4(normP2(z19)) },
  { hyp: '볼 마모·세트 교체로 시기별 편향', name: '연도별 추첨번호 평균 추세', stat: `r = ${yr.toFixed(3)}`, p: r4(corrP(yr, yrs.length)) },
  { hyp: '추첨기 교체 시점에 분포가 달라진다', name: '시대별 번호분포 동질성', stat: `χ² = ${eraStat.x2.toFixed(1)} (df ${eraStat.df})`, p: r4(eraStat.p) },
  { hyp: '마지막 추출 위치에 편향이 있다', name: '보너스볼(최종 추출) 균등성', stat: `χ² = ${bonusStat.x2.toFixed(2)} (df 44)`, p: r4(bonusStat.p) },
].map(t => ({ ...t, stat: t.stat.replace(/-/g, '−') }));
const perNumCI = 1.96 * Math.sqrt((1 / 45) * (44 / 45) / T) / (1 / 45);

// ───────────────────────── 4부. 무더기 1등 · 용지 배열 ─────────────────────────
const B = [[0, 0], [1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 13], [14, 16], [17, 20], [21, 25], [26, 35], [36, 400]];
const dist = B.map(([lo, hi]) => { let e = 0; const top = Math.min(hi, 120);
  A.forEach(r => { for (let k = lo; k <= top; k++) e += pois(k, r.exp1); });
  return { lo, hi, obs: A.filter(r => r.w >= lo && r.w <= hi).length, exp: +e.toFixed(2), label: lo === hi ? `${lo}` : hi >= 400 ? `${lo}+` : `${lo}–${hi}` }; });
const tailAt = t => { let e = 0; A.forEach(r => { let c = 0; for (let k = 0; k < t; k++) c += pois(k, r.exp1); e += 1 - c; });
  return { t, obs: A.filter(r => r.w >= t).length, exp: e }; };
const tail30 = tailAt(30);
const top = [...A].sort((a, b) => b.w - a.w).slice(0, 8).map(r => ({ draw: r.draw, date: r.date, w: r.w, nums: r.nums, adj: r.f.adj, sum: r.f.sum, prize: Math.round(r.prize / 1e8) }));
const slip = [RR('인접쌍 0개', r => r.f.adj === 0), RR('인접쌍 1개', r => r.f.adj === 1), RR('인접쌍 2개', r => r.f.adj === 2), RR('인접쌍 3개 이상', r => r.f.adj >= 3)];
const widths = [5, 6, 7, 9].map(W => { const o = RR('', r => adjCount(r.nums, W) >= 3); return { W, n: o.n, rr: o.rr, p: o.p }; });

// ───────────────────────── 문장 조각 (수치에 따라 달라지는 서술) ─────────────────────────
const pv = tests.map(t => t.p), pMin = Math.min(...pv), pMax = Math.max(...pv);
const passed = tests.filter(t => t.p >= 0.05).length, bonf = Math.min(1, pMin * tests.length);
const noPattern = bonf >= 0.05;
const dot = s => s.join('·');
const shapeDraws = top.filter(t => t.adj >= 3);
const sigW = widths.filter(w => w.p < 0.05).map(w => w.W);
const phr = {
  verdictHead: noPattern ? '패턴 없음' : '재확인 필요',
  verdictBody: passed === tests.length
    ? `균등성·독립성·주기성·시대별 변화까지 ${tests.length}개 검정이 모두 무작위 가설과 일치했다. 과거 번호에 다음 회차를 예측할 정보는 없다.`
    : noPattern
      ? `${tests.length}개 검정 중 ${passed}개가 무작위 가설과 일치했다. 나머지 ${tests.length - passed}개는 5% 기준에 걸렸지만, 검정을 ${tests.length}개 돌리면 우연히 하나쯤 걸리는 수준이고 다중비교를 보정하면 유의하지 않다(보정 p = ${bonf.toFixed(2)}).`
      : `${tests.length}개 검정 중 ${tests.length - passed}개가 다중비교 보정 후에도 무작위 가설에서 벗어났다(보정 p = ${bonf.toFixed(3)}). 아래 해당 검정을 직접 확인할 것.`,
  testsLead: passed === tests.length
    ? `실제 결과는 ${pMin.toFixed(2)}에서 ${pMax.toFixed(2)}까지 넓게 퍼졌다 — 교과서적인 무작위 신호다.`
    : `실제 결과는 ${pMin.toFixed(2)}에서 ${pMax.toFixed(2)}까지 퍼졌다. ${tests.length - passed}개가 0.05 아래지만, ${tests.length}개를 한꺼번에 보면 우연히 하나쯤 걸리는 건 정상 범위다(다중비교 보정 p = ${bonf.toFixed(2)}).`,
  sigmaNote: outside2s === 0
    ? '45개 번호 전부가 ±2σ 범위 안에 있고'
    : `±2σ 범위를 벗어난 번호는 ${outside2s}개로, 균등 난수에서도 45개 중 2개쯤은 벗어나는 게 정상이며`,
  shapeNote: shapeDraws.length
    ? `${shapeDraws.map(t => `${t.draw}회 ${dot(t.nums)}`).join(', ')}는 용지 위에서 맞붙은 칸이 3쌍 이상인 덩어리 도형이 된다. 손으로 모양을 그려 찍은 사람이 그만큼 많았다는 뜻이다.`
    : '최다 회차들 가운데 용지 위에서 덩어리 도형이 되는 조합은 현재 없다.',
  widthNote: sigW.length === 1 && sigW[0] === 7
    ? '실제 용지 배열인 7칸에서만 유의하게 잡히고 나머지 폭에서는 사라진다. 이 효과가 “숫자”가 아니라 종이 위 공간 배치에서 온다는 방증이다.'
    : sigW.includes(7)
      ? `7칸에서 유의하지만 ${sigW.filter(w => w !== 7).join('·')}칸에서도 유의하게 나와, 7칸 배열만의 효과라고 단정하기는 어렵다.`
      : '현재 데이터에서는 실제 용지 배열인 7칸에서도 통계적으로 유의하지 않다. 이전 시점에 보였던 효과는 표본이 늘면서 약해졌다.',
};

const out = {
  meta: { draws: N, first: D[0].date, last: D[N - 1].date, balls: T, exp: +E.toFixed(2), sd: +SDn.toFixed(2),
          years: Math.round((new Date(D[N - 1].date) - new Date(D[0].date)) / (365.25 * 86400e3)), analyzed: A.length, generated: new Date().toISOString().slice(0, 10) },
  tests, testSummary: { total: tests.length, passed, pMin: r4(pMin), pMax: r4(pMax), bonf: r4(bonf) },
  freq: freq.slice(1),
  freqSummary: { most: byFreq[0], mostN: freq[byFreq[0]], least: byFreq[44], leastN: freq[byFreq[44]], diff: freq[byFreq[0]] - freq[byFreq[44]],
                 twoSigma: +(2 * SDn).toFixed(1), outside2s, maxZ: +maxAbsZ.toFixed(2), bonfP: r4(Math.min(1, normP2(maxAbsZ) * 45)) },
  sumSummary: { mean: +mean(sums).toFixed(2), sd: +sd(sums).toFixed(2), theoSD: +theoSD.toFixed(2) }, bins,
  cons: { share: r4(consCount / N), theory: r4(pCons), rr: featBy('연속번호 포함').rr, fewer: r4(1 - featBy('연속번호 포함').rr) },
  nums, pref: { corr: r4(prefCorr), p: corrP(prefCorr, 45), slope: +prefSlope.toFixed(5), min: byPref[44].rr, max: byPref[0].rr,
                le31: r4(mean(nums.filter(x => x.n <= 31).map(x => x.rr))), ge32: r4(mean(nums.filter(x => x.n >= 32).map(x => x.rr))),
                top: byPref.slice(0, 6).map(x => x.n), bottom: byPref.slice(-6).reverse().map(x => x.n) },
  feats, vmr: +vmr.toFixed(2), hotType, coldType, gap: r4(hotType.rr / coldType.rr - 1), pickerRule,
  phys, perNumCI: r4(perNumCI),
  dist, tail30: { obs: tail30.obs, exp: +tail30.exp.toFixed(3), ratio: Math.round(tail30.obs / tail30.exp) }, top, maxW: top[0].w, maxWDraw: top[0].draw,
  scanPref: {
    le31: [RR('', r => r.f.le31 === 6), RR('', r => r.f.le31 === 5), RR('', r => r.f.le31 === 4), RR('', r => r.f.le31 === 3), RR('', r => r.f.le31 <= 2)],
    sum: feats.slice(0, 5), spread: feats.slice(5, 8), run: feats.slice(8, 10), adj: slip,
  },
  slip, widths, width7: { p: r4(widths.find(w => w.W === 7).p), bonf: r4(Math.min(1, widths.find(w => w.W === 7).p * widths.length)) }, phr,
};

if (DRY) {
  console.log(`[검산] 1~${D[N - 1].draw}회차`);
  console.log(' 검정:', tests.map(t => `${t.stat} p=${t.p}`).join(' | '));
  console.log(` 선호도 상관 r=${out.pref.corr} p=${out.pref.p.toExponential(1)}  VMR=${out.vmr}  격차=${(out.gap * 100).toFixed(1)}%  30명+ ${out.tail30.ratio}배`);
  console.log(' 조합:', feats.map(f => `${f.label} ${f.rr}`).join(' | '));
  console.log(' 용지:', slip.map(f => `${f.label} ${f.rr}`).join(' | '), '/ 폭', widths.map(w => `${w.W}:${w.rr}(p=${w.p.toFixed(4)})`).join(' '));
  console.log(` 추첨기 조건: ${pickerRule.n}회차 rr=${pickerRule.rr} [${pickerRule.lo}~${pickerRule.hi}] p=${pickerRule.p.toFixed(4)}`);
} else {
  fs.writeFileSync(path.join(ROOT, 'data', 'analysis.json'), JSON.stringify(out), 'utf8');
  const lastSeen = n => { let last = -1; D.forEach((r, i) => { if (r.numbers.includes(n)) last = i; }); return N - 1 - last; };
  const rows = [['번호', '본번호출현', '기대대비', '보너스출현', '최근미출현(회)', '사람선호도', '선호도95%CI하한', '선호도95%CI상한'],
    ...nums.map(x => [x.n, x.freq, (x.freq / E).toFixed(3), bfreq[x.n], lastSeen(x.n), x.rr.toFixed(3), x.lo.toFixed(3), x.hi.toFixed(3)])];
  fs.writeFileSync(path.join(ROOT, 'data', 'number_stats.csv'), '﻿' + rows.map(r => r.join(',')).join('\r\n'), 'utf8');
  console.log(`분석 완료: 1~${D[N - 1].draw}회차 → data/analysis.json, data/number_stats.csv`);
  console.log(`  검정 ${passed}/${tests.length} 통과 (최소 p=${pMin}, 보정 p=${bonf.toFixed(2)}) · 선호도 상관 ${out.pref.corr} · VMR ${out.vmr} · 격차 ${(out.gap * 100).toFixed(0)}%`);
}
