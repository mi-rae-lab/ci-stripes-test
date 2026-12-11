Lean 4 형식 검증 — STRIPES (분광-시간 변조 분해능 검사)의 난수 · 시행 배정 · 계단 · 훈련 관문 · 이항 확률

Lean:   ~/.elan (또는 %USERPROFILE%\.elan), leanprover/lean4:v4.36.0 (이 폴더의 lean-toolchain 참조)
        외부 Mathlib 의존성 없는 순수 Lean 4 코어 증명으로 오프라인 환경에서도 몇 초 만에 처음부터 빌드됨.

무엇을 증명했나 (정확한 정수 · 32비트 · 유리수 모형 — JS 실행 자체의 증명이 아님. JS ↔ 이 모형은 6단계 대조로 확인)
  STRIPES/Rng.lean       xoshiro128** 32비트 상태 전이 · 공식 참조 벡터([1,2,3,4]) 일치 · 거부 표집(rejection sampling)
                         범위 보장(rngInt < n) 및 균등성(n | rejectLimit n)
  STRIPES/TrialPlan.lean 3구간 2AFC(A-X-B) 배정: 10개 rove 중 3개 비복원 추출(모두 0..9 범위 · 서로 다름),
                         가운데 X 구간은 항상 하강(down), 표적 위치(A 또는 B)만 상승(up), 세 구간의 밀도(ticks) 일치
  STRIPES/Staircase.lean 적응 계단(proposed_switch_on_exit_v1, 2-up/1-down):
                         경계 [11, 200] (1.1–20.0 D) 불변량 · 중복 trialId 무변화(idempotent) · 기술적 실패 시 계단 상태 보존 ·
                         문헌 기준 16시행 fixture(반전 8개 [2.1,1.6,2.1,1.6,1.8,1.6,1.8,1.6], 합 68 tick = 1.7 D) ·
                         하한 1.1 막힘 0이동 · 상한 20.0 클램프 · 기술적 실패 10회 중단
  STRIPES/Gate.lean      훈련 관문(예시 6 → 4/5 통과 검사 최대 4묶음 → 30시행 고정 검사):
                         기술적 실패 시 진행 상태 보존 · CWCCC 통과 · 4묶음 실패 후 30시행 고정 검사 종료
  STRIPES/Binomial.lean  우연 수준(chance = 1/2) 정확한 이항 계수 · 꼬리 확률 분자 합 = 2^n ·
                         O(n^2) 파스칼 행 고속 계산기(binomGeNumFast / binomLeNumFast)가 정의와 동치임을 형식 증명 ·
                         5시행 관문 우연 통과 확률 정확히 6/32

  implemented_by · extern · native_decide · sorry · 사용자 정의 axiom 없음.
  모든 계산 확인은 커널 `decide`와 표준 공리({propext, Classical.choice, Quot.sound})만 사용.

모형 밖 (Lean 이 증명하지 않음):
  - 브라우저 Float64 이항 꼬리 반올림 오차 (1단계 Python 대조 및 6단계 BINOM 대조로 ≤ 1e-12 확인)
  - C1 webSTRIPES 동결 MP3 음원의 실제 디코딩 파형 (1단계 3,802개 SHA-256 전수 검증 + 2·3단계 결과 JSON 음원 해시 대조)

돌리는 법 (이 폴더에서)
  lake build
  lake env lean MyAudit.lean
  저장소 루트에서:
    deno run --allow-read --allow-write=/tmp tools/lean/cross_check.js input /tmp/in.txt /tmp/js.txt
    tools/lean/.lake/build/bin/crosscheck /tmp/in.txt /tmp/lean.txt
    deno run --allow-read tools/lean/cross_check.js check /tmp/js.txt /tmp/lean.txt
  전수 검산(python3 -I -X utf8 tools/run_checks.py)의 4 · 5 · 6단계가 위를 차례로 수행.
