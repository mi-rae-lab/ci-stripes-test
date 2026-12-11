# AGENTS.md — 이 저장소를 고치는 AI 에이전트에게

이 파일에는 이 저장소를 고치는 AI 에이전트가 지킬 규칙과 작업 순서가 있습니다.
- 사람용 안내: [README.md](README.md)
- 검사 방법과 근거: [방법.md](방법.md)

**일을 시작하기 전에 이 파일을 끝까지 읽어 주세요.**

## 1. 이 앱

- 인공와우 사용자(40대 이상 포함)가 링크 하나로 혼자 하는 **STRIPES 검사**(분광-시간 변조 분해능)입니다.
- 설치 없는 **정적 웹앱**으로, GitHub Pages로 배포합니다. 서버는 없습니다.
- 기록은 참가자 브라우저(`localStorage` 키 `ciStripes.v1`)에만 남습니다. 참가자가 ‘결과 파일 저장’을 눌러 JSON 파일을 직접 보냅니다.
- 빌드 도구 · 프레임워크(React 등) · npm 의존성을 들이지 마세요. 지금 파일 그대로 배포됩니다.

## 2. 바꾸지 말 것 (바꿔야 한다면 먼저 사용자에게 물을 것)

1. **절차 및 동결 음원 bank**
   - 음원: C1 `webstripes` 동결 MP3 3,800개(`D = 1.1..20.0`, 0.1 간격, up/down, 10 rove) + `calibration_sound.wav` + `silence_30s.mp3` + `audio/manifest.json` + `audio/LICENSE-webstripes.md`. 음원을 재인코딩하거나 수정하지 마세요.
   - 과제: 3I-2AFC (`A–X–B`), 가운데 `X`는 항상 하강(기준 소리), 첫 번째(`A`) 또는 세 번째(`B`)만 상승(표적).
   - 타이밍: 앞 무음 1.0 s, 구간 사이 1.0 s, B 끝 50 ms 후 응답, 피드백 2,000 ms.
   - 훈련 관문: 예시 6회(`D = 1.1`, 정답 초록 표시) → 5시행 중 4개 이상(`≥ 4/5`, 최대 4묶음) → 모두 실패 시 `D = 1.1` 30시행 고정 검사(정답률 + 95% Clopper–Pearson CI만 보고).
   - 계단(`proposed_switch_on_exit_v1`): 2-up/1-down, 1.1 시작, 경계 1.1–20.0, 보폭 0.5 → 4번째 반전을 빠져나가는 이동부터 0.2, 반전 8번 중 마지막 4번 평균(`RPO = D / 5`), 최대 200 유효 시행 / 10 기술적 실패.
   - 반복(`p8` 기본): 훈련 + 1회 → 2회 제안 → `|1차 − 2차| > 1.0 D`이면 3차 제안.
2. **검증된 핵심 모듈** `js/rng.js` · `js/protocol.js` · `js/staircase.js` · `js/analysis.js` · `js/bank.js`
   - 독립 파이썬(`tools/stripes_ref.py`)과 Lean 4(`tools/lean/STRIPES/*.lean`)로 대조 검증한 코드입니다. 되도록 건드리지 마세요.
   - 바꾼다면 `tools/stripes_ref.py` · `tools/lean/`도 같이 맞추고 6단계 전수 검산을 통과시키세요.
3. **‘모르겠음’**
   - 1번(`A`)·3번(`B`) 중 무편향 50:50 무작위 선택(자극용 `xoshiro128**`와 별도 Web Crypto 사용)으로 치며 `unsure: true`로 기록하고 A/B 치우침 점검에서 제외합니다.
   - 없애거나 “누르지 말라”는 문구를 넣지 마세요.
4. **개인정보 및 라이선스**
   - 이름·연락처를 묻지 않습니다.
   - 저장소 주인이나 참가자의 개인정보, 측정 기록(`data/`), 장치 정보, 컴퓨터 경로(`C:\Users\…`, `/home/…`)를 파일·커밋·문서에 넣지 마세요.
   - `README.md` · `README.en.md`의 ‘만든 사람 · 이해관계’ 단락과 C1 `webstripes` MIT 라이선스/비후원(non-endorsement) 고지는 지우지 마세요.
5. **밖으로 보내는 기능 및 인라인 스타일/스크립트 금지**
   - 분석 도구, 서버 전송, 외부 스크립트(CDN), 쿠키를 넣지 마세요.
   - 엄격한 CSP(`script-src 'self'`, `style-src 'self'`)를 유지하므로 HTML/JS에 인라인 `style=`이나 인라인 이벤트 핸들러를 쓰지 마세요.
6. **기록은 지우지 않기**
   - 버린 측정, 멈춤 창 문구와 답, 화면 가려짐, 받지 않은 키, 출력 끊김까지 남깁니다. 고르지 않은 선택 항목은 `null`입니다.
7. **결과 표시**
   - 30시행 고정 검사 결과는 역치(D) 숫자로 환산하지 말고 정답률(%)과 95% 신뢰구간만 표시합니다.
   - 문헌 수치와 견주어 순위를 매기지 말고, “진단이 아님” 문구를 유지하세요.

## 3. 참가자 화면의 글

- 짧고 쉬운 문장, 큰 글씨, 큰 단추로 씁니다.
- 색만으로 뜻을 전하지 말고 글자도 함께 씁니다.
- 휴대폰(가로 375 px)에서 가로로 넘치지 않게 하며, 어두운 화면(`prefers-color-scheme: dark`)도 확인하세요.

## 4. 고친 뒤 꼭 할 일

1. **판 번호 맞추기:** `js/app.js`의 `APP_VERSION`, `index.html`의 `?v=` 7곳, `CITATION.cff`, `README.md` / `README.en.md`의 인용 판 번호를 일치시킵니다.
2. **전수 검산 6단계 실행:** `python3 -I -X utf8 tools/run_checks.py` — 6단계 모두 통과해야 합니다.
   1. 계단 · 훈련 · 난수 · 음원 JS = 파이썬 (`tools/cross_check.py`)
   2. 화면 코드 점검 (`tools/app_check.js` + `tools/app_check_scope.js`)
   3. 결과 파일 독립 재현 (`tools/verify_result.py` + `tools/verify_result_check.py`)
   4. Lean 4 빌드 (`tools/lean/`)
   5. Lean 공리 감사 (`MyAudit.lean`)
   6. JS ↔ Lean 줄 단위 대조 (`tools/lean/cross_check.js` · `crosscheck`)
3. **통과 기록 함께 커밋:** 통과 시 갱신되는 `검증_통과.json`을 함께 커밋합니다.
4. **줄바꿈 유지:** `.gitattributes`가 `* -text`이므로 파일 바이트를 그대로 유지하세요.

미리 보기:
- 저장소 폴더에서 `python3 -m http.server 8822` → http://localhost:8822

## 5. 결과 파일 (`format: "ci-stripes-public"`, `formatVersion: 1`)

- 형식을 바꾸면 `formatVersion`을 올리고, ‘받은 결과 보기’(`js/app.js`)와 `tools/verify_result.py`는 옛 판도 계속 읽을 수 있게 유지하세요.
