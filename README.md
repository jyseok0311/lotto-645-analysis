# 로또 6/45 전수 분석

동행복권 로또 6/45 **1회차(2002-12-07)부터 최신 회차까지** 전수 데이터 분석과, 실제 추첨기 사양을 반영한 3D 추첨 시뮬레이터.

🔗 **웹앱**: https://jyseok0311.github.io/lotto-645-analysis/

| | |
|---|---|
| [전수 분석 리포트](https://jyseok0311.github.io/lotto-645-analysis/report/) | 무작위성 검정 10종 · 구매자 선호도 · 조작 의혹 검정 · 무더기 1등의 원인 · 검출력 분석 |
| [비인기 조합 추첨기](https://jyseok0311.github.io/lotto-645-analysis/picker/) | 비너스 추첨기 사양 기반 3D 시뮬레이션으로 매주 5게임 추천 |
| [용지 스마트 판독](https://jyseok0311.github.io/lotto-645-analysis/scan/) | 용지 사진·카메라 → QR 판독(실패 시 OCR) → 당첨 확인 + 조합 인기도 진단 |

---

## 결론 요약

수치는 매주 다시 계산되므로 여기에는 적지 않는다. 최신 값은 [리포트](https://jyseok0311.github.io/lotto-645-analysis/report/)와 [`data/analysis.json`](data/analysis.json)에 있다.

- **추첨 자체에는 패턴이 없다.** 번호별 균등성, 홀짝, 합계, 연속번호, 회차 간 독립성, 시대별 변화, 주기성, 재출현 간격, 조합 중복 — 10개 검정이 무작위 가설과 일치한다.
- **그러나 1등 당첨금은 영향을 받는다.** 당첨금은 정해진 몫을 당첨자끼리 나눈 값이라, 같은 조합을 몇 명이 골랐는지가 금액을 정한다. 작은 번호, 낮은 합계, 좁게 몰린 조합에 사람이 쏠리고 연속번호는 기피된다.
- **무더기 1등은 용지에서 나온다.** 용지 위에서 도형이 되는 조합은 손으로 찍은 사람이 많아, 당첨되면 수십 명이 동시에 나온다. 이 효과는 실제 용지 배열인 7칸 격자에서 잡힌다.
- **검출 한계가 있다.** 지금 표본으로 배제할 수 있는 건 큰 편향뿐이다. 볼 무게 허용오차(4g ±5%)가 만들 수 있는 편향은 번호 순서와 무관해 방향을 겨냥한 검정을 쓸 수 없고, 지금 표본으로는 있어도 놓칠 가능성이 더 크다. 단, 그 편향의 크기는 시뮬레이터의 공기 흐름 모델에 의존하므로 실제 추첨기의 값이 아니다.

> **당첨 확률을 높이는 방법은 없습니다.** 모든 조합이 1/8,145,060로 동일합니다. 당첨금 지급률이 판매액의 50%로 고정돼 있어 기대수익률은 어떤 조합에서도 마이너스입니다. 도박 문제 상담: 국번 없이 **1336**.

---

## 수치는 어떻게 만들어지나

```
data/lotto_all.json ──▶ analyze.mjs ────────▶ data/analysis.json ─┐
                    └─▶ simulate_power.mjs ─▶ data/power.json ────┴─▶ build_pages.mjs ─▶ index.html · report/ · picker/
```

페이지 안의 숫자에는 `<span data-v="a.pref.corr" data-f="f3">` 같은 표시가 붙어 있고, `build_pages.mjs`가 결과 파일의 값으로 채운다. 리포트의 차트는 같은 결과를 페이지에 심어 둔 JSON에서 읽는다. 문장을 고칠 때는 HTML을 직접 고치고, 숫자는 손으로 고치지 않는다.

### 주간 갱신

```bash
node scripts/weekly.mjs
```

새 회차 수집 → 분석 → 검출력 계산 → 페이지 채우기를 차례로 실행한다. GitHub Actions(`.github/workflows/weekly.yml`)가 매주 토요일 밤 같은 명령을 돌리고, 새 회차가 있으면 커밋한다.

### 검산

```bash
node scripts/analyze.mjs --upto 1241     # 특정 회차까지만으로 다시 계산해 출력 (파일은 쓰지 않음)
```

### 시뮬레이터 검증

```bash
node scripts/venus_check.mjs 120000                 # 비너스 사양 시뮬레이터 균등성
node scripts/tol_measure.mjs 240000 8121 uniform    # 허용오차 볼세트의 편향 직접 측정
```

Node 18+ 필요(내장 `fetch`). 외부 의존성 없음.

## 저장소 구조

```
├── index.html                  개요
├── report/index.html           분석 리포트
├── picker/index.html           3D 추첨기
├── scan/index.html             용지 판독
├── assets/nav.css              공통 메뉴 스타일 (inject_nav.mjs 가 각 페이지에 심음)
├── data/
│   ├── lotto_all.csv / .json   1회차~최신 회차 전수
│   ├── analysis.json           분석 결과 (analyze.mjs)
│   ├── power.json              검출력 시뮬레이션 결과 (simulate_power.mjs)
│   └── number_stats.csv        번호별 출현·미출현 기간·선호도 (analyze.mjs)
├── docs/                       초기 분석 기록, 동행복권 공식 추첨장비·추첨방법 자료
└── scripts/
    ├── weekly.mjs              주간 갱신 일괄 실행
    ├── update_lotto.mjs        새 회차 수집
    ├── analyze.mjs             검정 10종 · 선호도 · 용지 배열 분석
    ├── simulate_power.mjs      편향 검출력 몬테카를로
    ├── build_pages.mjs         결과를 페이지에 채움
    ├── inject_nav.mjs          공통 메뉴 주입
    ├── stats.mjs               통계 유틸
    ├── sim3d.mjs · sim_venus.mjs    3D 강체 시뮬레이터 (원통 초기 모델 · 공식 사양 모델)
    └── tol_*.mjs · calib.mjs · power.mjs 등   질량 민감도 측정과 초기 실험
```

`docs/`의 보고서들은 1,241회차 시점의 작업 기록이다. 최신 수치는 리포트를 본다.

## 데이터 출처와 주의사항

- 동행복권 공식 추첨결과 API: `dhlottery.co.kr/lt645/selectPstLt645InfoNew.do`
- 널리 알려진 구 API(`common.do?method=getLottoNumber`)는 사이트 개편으로 **폐기**되어 홈으로 리다이렉트된다.
- API의 `rlvtEpsdSumNtslAmt` 필드는 판매액이 아니라 **총 당첨금**이다(465회차 이후 등수별 지급액 합계와 정확히 일치). 실제 판매액은 이 API에 없다.
- 선호도는 1등 당첨자 수에서 역산한 간접 지표이며 실제 구매 조합 데이터가 아니다. 노출량은 앞뒤 회차 기준으로 잡아 당첨번호와 독립시켰다.
- 용지 판독 페이지는 열릴 때 `data/lotto_all.csv`·`number_stats.csv`·`analysis.json` 을 읽어 당첨 확인과 인기도 계수 모두 최신 값을 쓴다. 파일을 못 읽으면 페이지에 적힌 기본 계수로 동작한다.

## 라이선스

분석 코드와 문서는 MIT. 원본 추첨 데이터와 동행복권 공식 PDF의 저작권은 동행복권에 있다.
