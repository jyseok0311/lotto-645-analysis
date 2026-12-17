// 주간 갱신 한 번에: 새 회차 수집 → 분석 → 검출력 → 페이지 채우기
//   실행:  node scripts/weekly.mjs
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DIR = path.dirname(fileURLToPath(import.meta.url));
for (const s of ['update_lotto.mjs', 'analyze.mjs', 'simulate_power.mjs', 'build_pages.mjs']) {
  console.log(`\n── ${s}`);
  execFileSync(process.execPath, [path.join(DIR, s)], { stdio: 'inherit' });
}
