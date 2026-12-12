# STRIPES (분광-시간 변조 분해능) 검사 — 인공와우 사용자용

**한국어** · [English](README.en.md)

> **English summary:** A free, open-source, browser-based STRIPES (Spectro-Temporal Ripple for Investigating Processor EffectivenesS) listening test for cochlear implant users. It runs entirely in the browser with no installation, no server, and no data collection; participants export their own result file. It uses the frozen MIT-licensed Cambridge **webSTRIPES** audio bank (3,800 MP3s, density 1.1–20.0, 5 oct/s glides, 3I-2AFC A–X–B task, 6-example + 4/5 screening gate + 30-trial fallback, 2-up/1-down adaptive staircase). The RNG, trial assignment, training gate, adaptive staircase, and binomial code are cross-checked against an independent Python implementation and formally verified in Lean 4. Not a diagnostic tool. → [English README](README.en.md)

세 소리 가운데 **가운데 기준 소리(2번, 아래로 내려가는 소리)와 반대 방향인 위로 올라가는 소리(1번 또는 3번)**를 찾는 듣기 검사입니다.
소리의 촘촘함(밀도 `D = 1.1–20.0`, `RPO = D / 5`)을 단계적으로 높여 가며 얼마나 촘촘한 분광-시간 무늬까지 구별할 수 있는지 측정합니다.
연구에서는 이를 **STRIPES**(Spectro-Temporal Ripple for Investigating Processor EffectivenesS) 검사라고 합니다.

이 검사는 인공와우 사용자가 평소 쓰는 음성처리기(인공와우 외부기기)를 거쳐 음향 자극을 듣는 원격·자율 검사로, 캠브리지 대학 MRC CBU의 공개 **webSTRIPES** 동결 음원(Archer-Boyd 등 2023; Bysouth-Young 등 2025; Goehring & Carlyon 2026)과 표준 절차를 바탕으로 만들었습니다.

## 바로 해보기

**https://mi-rae-lab.github.io/ci-stripes-test/**

별도 설치 없이 위 주소를 크롬·엣지·사파리에서 열면 바로 사용할 수 있습니다.
로컬에서 먼저 시험하려면 저장소 폴더에서 아래 명령을 실행하고 `http://localhost:8822`로 접속하세요.

```bash
python3 -m http.server 8822
```

## 이 검사를 하면 알 수 있는 것

- **분광-시간 분해능(`D` · `RPO`) 수준**: 음높이(주파수)와 시간에 따라 동시에 움직이는 소리의 방향(올라감/내려감)을 얼마나 촘촘한 밀도까지 구별하는지 그래프로 확인할 수 있습니다.
- **말소리·음악의 주파수-시간 단서 참고**: 모음의 포먼트 전이(formant transition), 자음·음절 경계, 억양과 멜로디의 움직임은 모두 주파수와 시간이 함께 변하는 분광-시간 패턴으로 전달됩니다.
- **양쪽 귀 및 설정 전후 비교**: 왼쪽·오른쪽 귀를 따로 해보거나, 음성처리기 프로그램·설정을 바꾸기 전과 후를 같은 조건으로 비교해 볼 수 있습니다.
- **상담용 보고서 저장**: 검사가 끝나면 **전문가용 보고서(`.html`)**로 저장해 청능사나 인공와우 엔지니어와 상담할 때 참고 자료로 활용할 수 있습니다.

### STRIPES로 알 수 있는 청각 과학 (주파수-시간 패턴 · 말소리 · 음악)

STRIPES는 음높이(250–8,000 Hz)가 초당 5옥타브 속도로 위로 올라가거나 아래로 내려가는 분광-시간 글라이드의 밀도(`D`)를 조절해, 청각계가 **주파수 축과 시간 축의 동시 변화(분광-시간 변조)**를 얼마나 세밀하게 분별하는지 살피는 음향심리학 과제입니다.

| 밀도(`D` / `RPO`) 특성 | 청각 신호에서 반영되는 단서 | 일상 소리 · 말소리 · 음악과의 관련성 |
|---|---|---|
| **낮은 밀도 (`D` 약 1.1–3.0, `RPO` 0.22–0.60)** | 넓게 떨어진 주파수 대역과 느린 방향 전환의 대조 | 굵직한 모음 변화, 큰 억양·음높이 오르내림, 음색의 큰 차이 |
| **중간 밀도 (`D` 약 3.1–7.0, `RPO` 0.62–1.40)** | 인접한 전극 채널·주파수 대역 사이의 분광-시간 대비 | 자음-모음 포먼트 전이, 화자별 음색 차이, 소음 속 말소리 분리 단서 |
| **높은 밀도 (`D` 7.1 이상, `RPO` 1.42+)** | 매우 촘촘한 주파수-시간 격자 속 방향 분별 | 세밀한 배음 구조와 미세한 음높이·음색 변화 |

- **집단 연구에서 보고된 경향:** 선행 인공와우 연구(Archer-Boyd 등 2018, 2023; Bysouth-Young 등 2025; Goehring & Carlyon 2026)에서는 집단 수준에서 STRIPES 역치가 전극 간 상호작용(channel interaction) 및 말소리 인지도 지표와 연관되는 경향이 보고되어 있습니다.
- *참고: 위 내용은 청각학·음향심리학의 일반적인 과학적 사실이며, 개인의 청력·말소리 이해도·인공와우 성능을 단정하거나 의학적으로 진단하는 기준이 아닙니다.*

## 준비할 것

- 조용한 장소
- 약 10–15분 (훈련 포함 1회 기준; 중간에 저장하고 나중에 이어서 할 수 있습니다)
- 평소 사용하는 음성처리기 프로그램과 볼륨
- 컴퓨터 사용을 권장합니다 (휴대폰·태블릿도 가능)
  - 아이폰은 측면 무음 스위치를 해제해야 소리가 납니다.

## 진행 순서

1. **시작하기**를 누르고 검사할 귀, 소리 듣는 방법, 검사 계획을 선택합니다.
   - 한쪽 귀만 검사할 때는 반대쪽 음성처리기(인공와우 외부기기)나 보청기를 잠시 빼 주세요.
   - 기본 설정은 **연습 문제 없이 바로 본 검사 시작**입니다. 처음 해 보시거나 소리 감을 먼저 익히고 싶다면 준비 화면에서 **‘처음에 연습 1회 먼저 하기 (예시 6회 · 확인 5회)’**에 체크하세요(소리 점검 결과 화면에서도 바로 선택 가능).
2. **소리 재생**을 누르고 `D = 5.0` STRIPES 보정음으로 기기 볼륨을 편안하게 잘 들리는 크기로 맞춥니다.
   - 처음 재생할 때는 기기 볼륨을 절반 이하로 낮춘 상태에서 시작해 주세요. 소리는 1.5초에 걸쳐 서서히 커집니다.
   - 앞부분 잘림을 막기 위해 18 Hz 유지 신호(기본) 또는 무음 MP3 반복을 선택해 사용할 수 있으며, 원하면 끌 수 있습니다.
   - 볼륨을 맞춘 뒤에는 검사가 끝날 때까지 바꾸지 말아 주세요.
3. **짧은 소리 점검**을 2번 진행합니다(각 3초 대기 후 짧은 소리 4개). 앞부분이 잘리는지 확인하며, 원하면 건너뛸 수 있습니다.
4. *(선택)* **처음에 연습 1회 먼저 하기**를 선택한 경우 **훈련(예시 6회 + 통과 검사)**을 진행합니다.
   - 예시 6회에서는 **위로 올라가는 정답 칸이 초록색**으로 표시됩니다.
   - 이어지는 통과 검사(`D = 1.1`)에서 5번 중 4번 이상 맞히면 본 검사로 넘어갑니다(최대 4묶음). 4묶음 모두 어렵다면 30시행 고정 검사(`D = 1.1`)로 전환해 정답률과 95% 신뢰구간을 기록합니다.
5. **본 검사**를 진행합니다. 소리가 날 때 1 · 2 · 3번 칸에 차례로 불이 켜집니다.
   - **2번(가운데)은 항상 아래로 내려가는 기준 소리**입니다. **1번** 또는 **3번** 중 **위로 올라가는 소리**를 선택해 주세요(키보드 `1`/`3`, `A`/`B`, `←`/`→`).
   - 조금이라도 올라가는 쪽이 느껴지면 그 번호를 고르세요. 세 소리가 완전히 똑같이 들릴 때만 **모르겠음**(키보드 `0`)을 눌러 주세요.
   - 소리가 너무 크거나 불편하면 **소리 끄기** 단추(또는 키보드 `Esc`)를 눌러 즉시 멈춘 뒤 볼륨을 조정하고 이어갈 수 있습니다.
   - 피곤할 때는 **잠깐 쉬기**로 숨을 돌리거나, 쉬는 화면에서 **저장하고 나중에 이어하기**를 눌러 나중에 이어서 진행할 수 있습니다.
6. 검사가 끝나면 **결과 파일 저장**을 눌러 저장하고, 필요하면 청능사나 연구자에게 전달합니다.
   - **전문가용 보고서 저장**(`.html`, 브라우저에서 열어 인쇄·PDF 저장 가능)도 지원합니다.
   - 시간이 되시면 **한 번 더 하기(2차 측정)**를 진행해 주세요. 1·2차 차이가 `1.0 D`를 넘으면 3차 측정을 제안합니다(Bysouth-Young 등 2025).

## 면책 조항 및 법적 고지 (Medical Device Disclaimer)

> **본 도구는 연구 및 교육 목적으로 제작되었으며, 공식적인 의학적 진단 기기를 대체하지 않습니다.**  
> **For research and educational purposes only. This software is not a medical device and does not replace official medical diagnostic instruments or professional clinical care.**

- **비의료기기 고지:** 본 도구는 대한민국 「의료기기법」·「디지털의료제품법」 및 해외(미국 FDA·EU MDR 등)에 따른 인허가·인증을 받은 의료기기(디지털의료기기소프트웨어, SaMD)가 아니며, 질병의 진단·치료·경감·처치·예방·모니터링 또는 인공와우 맵(MAP) 직접 설정·변경 용도로 제작·제공되지 않습니다.
- **음압 미보정 및 청력 보호:** 범용 컴퓨터·스마트폰과 브라우저에서 실행되므로 음압(dB SPL)이 교정되어 있지 않습니다. 반드시 편안한 볼륨으로 사용하시고, 과도한 음량으로 인한 청각 불편·손상에 유의해 주세요.
- **연구·임상 활용 시 법령 준수:** 면책 문구만으로 실제 임상 진료·진단 목적 사용에 대한 법적 규제가 면제되지는 않습니다. 사람을 대상으로 한 학술 연구에 활용할 때는 기관생명윤리위원회(IRB) 심의·참가자 동의 등 관련 법령(「생명윤리 및 안전에 관한 법률」 등)을 준수해야 하며, 임상시험에 해당하는 경우 관계 당국(식약처 등)의 사전 승인 여부를 별도로 확인해야 합니다.
- **무보증 및 책임 제한:** 본 소프트웨어는 MIT 라이선스에 따라 “있는 그대로(AS IS)” 어떠한 명시적·묵시적 보증 없이 제공됩니다. 결과 해석·의료적 판단·음성처리기 설정 변경은 반드시 자격 있는 의사·청능사와 상의해 주세요.
- **외부 음원 출처 및 비후원(Non-Endorsement) 고지:** 본 도구의 STRIPES 음원 파일은 캠브리지 대학 MRC Cognition and Brain Sciences Unit의 공개 **webSTRIPES** 저장소(commit `2743c07`, MIT 라이선스, [`audio/LICENSE-webstripes.md`](audio/LICENSE-webstripes.md))에서 가져온 동결 음원입니다. 본 웹앱은 독립적인 공개 구현이며, 캠브리지 대학·MRC CBU·원저자들과 공식 제휴·승인·후원 관계가 없습니다.

## 꼭 알아두세요

- **의학적 진단 도구가 아닙니다.** 음성처리기 설정(맵) 변경은 반드시 청능사와 상의해 주세요.
- 결과는 **청취자, 음성처리기, 소리 전달 경로가 모두 합쳐진 값**입니다.
  - 음성처리기 프로그램, 볼륨, 연결 방법이 바뀌면 결과도 달라질 수 있습니다.
  - 따라서 다른 사람의 수치와 직접 비교하기는 어렵습니다.
- 블루투스 연결은 소리 앞부분이 끊길 수 있습니다.

## 청력 보호 · 안전장치

ISO 14971 위험관리 관점(설계상 안전 → 방호 수단 → 안전 정보)을 참고해, 동결 음원과 문헌 절차를 해치지 않는 범위에서 다중 청력 안전장치를 적용했습니다.

- **디지털 헤드룸과 `-1 dBFS` 출력 리미터:** 동결 STRIPES 음원은 평균 약 `-20.6 dBFS`(최대 피크 `-5.76 dBFS`, 클리핑 0)이며, 출력 직전 `DynamicsCompressorNode`(`-1 dBFS` 브릭월 리미터)와 비정상 표본(`NaN`·`Infinity`·`> 0.99`) 차단 가드를 거쳐 돌발 피크 출력을 제한합니다.
- **소리 크기 맞추기 1.5초 점진적 페이드인(Soft-Start):** 기기 볼륨이 높게 설정된 상태의 급작스런 놀람을 줄이기 위해 `D = 5.0` 보정음은 1.5초에 걸쳐 서서히 커집니다.
- **1탭 즉시 `소리 끄기` 및 `Esc` 긴급 정지:** 볼륨 맞추기·소리 점검·검사 화면에서 확인 창 없이 즉시 모든 오디오(유지 신호 포함)를 차단하며, 볼륨을 낮춘 뒤 **소리 다시 재생**을 누르면 진행 기록을 잃지 않고 복원해 이어갈 수 있습니다.
- **사전 안내 및 높은 볼륨 경고:** 소리 크기 맞추기 상단에 청력 보호 안내를 표시하며, 기기 볼륨 수치에 `80%` 이상이 입력되면 즉시 경고를 띄웁니다.
- *참고: 위 소프트웨어 안전장치는 범용 기기의 물리적 음압(dB SPL) 교정이나 의료기기 규격 인증을 대체하지 않습니다.*

## 개인정보 · 보안

- **브라우저 내부 처리 원칙 (GitHub Pages 공개 페이지 포함):** 본 앱은 별도 백엔드 서버·데이터베이스·쿠키·분석 도구(Google Analytics 등)·외부 CDN/폰트/스크립트를 사용하지 않습니다. 정적 앱 파일 8개, `검증_통과.json`, 그리고 동일 출처(`'self'`) `audio/` 동결 음원 읽기(`GET`, `credentials: 'omit'`, `no-referrer`) 외에는 어떠한 네트워크 전송도 하지 않습니다.
- **엄격한 CSP 및 HTTPS:** `default-src 'none'`, `script-src 'self'`, `style-src 'self'`, `connect-src 'self'`, `font-src 'none'`, `media-src 'none'`, `frame-src 'none'`, `worker-src 'none'`, `form-action 'none'`, `object-src 'none'`, `no-referrer` 정책과 원격 HTTP → HTTPS 자동 전환을 적용했습니다.
- **입력 정보 보호:** 이름·연락처를 묻지 않으며, 입력 칸에 `spellcheck="false"`를 적용했습니다. 메모 칸에 전화번호·이메일·주민등록번호 패턴이 입력되면 브라우저 내부에서 즉시 경고를 표시합니다.
- **로컬 저장 및 즉시 삭제:** 결과는 **이 기기의 브라우저(`localStorage`, `ciStripes.v1`)에만** 저장되며, 참가자가 **‘결과 파일 저장’**을 직접 눌러야 파일로 내보내집니다. 공용 기기에서는 첫 화면의 **‘이 기기 기록 지우기’**로 즉시 완전 삭제할 수 있습니다.
- **서버 로그에 남지 않는 해시 링크(`#id=`):** 링크로 참가 번호를 전달할 때 `?id=` 대신 **`#id=P02`**(URL 해시)를 사용하면 HTTP 요청에 번호가 실리지 않습니다.

---

## 검사를 보내는 분께

- **링크로 번호·계획·연습·언어 지정 (`#` 해시 권장 — 서버 미전송):**
  - 참가 번호: `#id=P02`
  - 검사 계획: `#plan=p8` (기본: 1회 → 2회 제안 → 차이 > 1.0 D 시 3회 제안), `#plan=p8prac` (연습 1회 포함), `#plan=p9` (2회), `#plan=one` (1회)
  - 처음 연습 포함: `#practice=1` (기본은 체크 해제 — 연습 없이 바로 본 검사 시작; `#practice=1`을 붙이면 ‘처음에 연습 1회 먼저 하기’가 미리 체크됨)
  - 영어 화면: `#lang=en` (또는 화면 오른쪽 위 `EN` / `KO` 단추)
  - 예: `https://mi-rae-lab.github.io/ci-stripes-test/#id=P02&plan=p8&practice=1&lang=en`
- **결과 파일 열기 (청능사·연구자용):** 첫 화면 맨 아래에서 JSON 파일(여러 개 가능)을 열면 다음을 볼 수 있습니다.
  - 회기 요약 표, `D` / `RPO` 막대·비교 그래프, 측정별 계단 곡선, 유지 신호 방식 및 짧은 소리 점검 결과
  - 같은 참가 번호의 여러 회기를 자동 비교(단, **유지 신호 방식이 다른 회기는 합치지 않고 분리**)
  - 난수(`xoshiro128**`)·파일 배정·계단·역치 자체 재계산 감사, A/B 자리별 맞힘(모르겠음 제외) 점검
  - 전문가용 보고서(`.html`), 측정 CSV, 시행 CSV 저장
- **결과 파일 독립 점검하기 (Python stdlib 전용, 외부 패키지 불필요):**

  ```bash
  python3 -I -X utf8 tools/verify_result.py 받은파일.json
  ```

  앱 코드를 전혀 쓰지 않고 독립 Python으로 모든 시행의 RNG 전이, 표적·rove·파일명 배정, `audio/` MP3 SHA-256 해시, 적응 계단 및 훈련 관문 역치·신뢰구간을 처음부터 다시 계산해 대조합니다.
- **연구에 쓰려면** 기관 생명윤리위원회(IRB) 심의와 참가자 동의가 먼저 필요합니다.

## 검사 방법 (요약)

자세한 내용은 [방법.md](방법.md)에 있습니다.

| | |
|---|---|
| 과제 | 3I-2AFC (`A–X–B`): 가운데 `X`는 항상 하강(기준), 1번(`A`) 또는 3번(`B`) 중 상승(표적) 찾기 |
| 음원 | 동결 C1 `webstripes` MP3 3,800개 (`D = 1.1–20.0`, 0.1 간격 × 상승/하강 × 10 rove, 44.1 kHz, 250–8,000 Hz, 5 oct/s) |
| 타이밍 | 앞 무음 1.0 s · 구간 사이 1.0 s · 세 번째 소리 끝 50 ms 후 응답 · 피드백 2.0 s |
| 훈련 관문 | 예시 6회(`D = 1.1`, 정답 초록 표시) → 5시행 중 4개 이상(`≥ 4/5`, 최대 4묶음) → 모두 실패 시 `D = 1.1` 30시행 고정 검사(정답률 + 95% Clopper–Pearson CI) |
| 계단 | 2-up / 1-down (`proposed_switch_on_exit_v1`, 70.7% 수렴). `1.1 D` 시작, `1.1–20.0 D` 경계, 보폭 `0.5` → 4번째 반전 빠져나갈 때 `0.2`, 8반전 중 마지막 4반전 평균 (`RPO = D / 5`) |
| 반복 | 기본 `p8`: 훈련 + 1회 → 2회 제안 → 1·2차 차이 `> 1.0 D`이면 3회 제안 (Bysouth-Young 등 2025) |
| 검증 | 로드마다 MP3 SHA-256 검증 + `xoshiro128**` 시행별 상태 기록으로 100% 재현 가능 |

## 검증

핵심 계산 모듈(`js/rng.js` · `js/protocol.js` · `js/staircase.js` · `js/analysis.js` · `js/bank.js`)과 화면 흐름(`js/app.js`)은 다음 6단계 전수 검산으로 확인했습니다.

- 독립 Python 기준 구현 및 3,802개 동결 음원 SHA-256 전수 대조 (`tools/cross_check.py`, `tools/stripes_ref.py`)
- 가짜 DOM·가짜 AudioContext·실제 디스크 MP3 해시 기반 화면·보안·다국어 점검 (`tools/app_check.js`, `tools/app_check_scope.js`)
- 내보낸 결과 파일 독립 재현 및 9종 변조 탐지 (`tools/verify_result.py`, `tools/verify_result_check.py`)
- **순수 Lean 4 형식 증명 및 공리 감사** (`tools/lean/STRIPES/*.lean`, `MyAudit.lean`)
- JS ↔ Lean 4 줄 단위 대조 및 5개 범주 변조 감지 (`tools/lean/cross_check.js`, `CrossCheck.lean`)

### Lean 4 버전 및 6단계 전수 검산 결과

- **Lean 4**: `leanprover/lean4:v4.36.0` ([`tools/lean/lean-toolchain`](tools/lean/lean-toolchain), 외부 Mathlib 의존성 없는 순수 코어 빌드)
- **최근 6단계 전수 검산 결과 (`2026-12-12`, 앱 `1.0.2`, `build 11a8de248820`, 총 `21.9 s` — 전체 통과)**:

| 단계 | 항목 | 결과 | 소요 | 핵심 수치 |
|---:|---|---|---:|---|
| 1 | 계단 · 훈련 · 난수 · 음원 JS = 파이썬 | 통과 | 0.6 s | RNG 25 · TrialPlan 500 · 계단 260 · 훈련 104 · 이항통계 84 (최대 차 `6.55e-15`) · 음원 **3,802/3,802 SHA-256 일치** |
| 2 | 화면 · 보안 · 다국어 점검 (`app_check.js`) | 통과 | 15.5 s | **91 / 91 통과** (연습 생략 기본 흐름 · 연습 1회 선택 · 훈련·고정검사·계단·저장/이어하기·`loading` RNG 보존·`ephemeralReplay` 격리·화살표 키·`Esc`·CSP/XSS·KO/EN·뷰어·CSV/HTML) |
| 3 | 결과 파일 독립 재현 (`verify_result.py` · `verify_result_check.py`) | 통과 | 0.5 s | 회기 3개 · 측정 7/7 · 재생 음원 SHA-256 일치 · 검산기 변조 탐지 **9 / 9 통과** |
| 4 | Lean 4 처음부터 재빌드 (`lake build`) | 통과 | 4.0 s | `24 jobs` 완료 · `warning` · `error` · `sorry` 0건 |
| 5 | Lean 공리 감사 (`MyAudit.lean`) | 통과 | 1.0 s | `consts=752` · `theorems=219` · `axiomDecls=0` · `UNION {Classical.choice, Quot.sound, propext}` · **`NONSTANDARD 0`** |
| 6 | JS ↔ Lean 줄 단위 대조 | 통과 | 0.1 s | `RNG 50/50` · `DRAW 60/60` · `STAIR 188/188` · `GATE 84/84` · `BINOM 46/46` (`3.55e-15`) · 변조 감지 **5 / 5** |

- 상세 Lean 증명 보고서: [tools/lean/검증_결과.md](tools/lean/검증_결과.md) · 원본 통과 기록: [검증_통과.json](검증_통과.json)

```bash
python3 -I -X utf8 tools/run_checks.py
```

- 필요: Python 3(표준 라이브러리만으로 동작), [deno](https://deno.com), Lean 4(`~/.elan`)
- 6단계가 모두 통과하면 `검증_통과.json`에 앱 파일 8개의 해시가 기록됩니다.

| 파일 · 폴더 | 내용 |
|---|---|
| `index.html` · `style.css` · `js/app.js` | 참가자 화면, 기록, 검사 흐름, 결과, 전문가 보고서, 받은 결과 보기 |
| `js/rng.js` · `js/protocol.js` · `js/staircase.js` · `js/analysis.js` · `js/bank.js` | `xoshiro128**` 난수, 절차, 적응 계단·훈련 관문, 통계·감사, 동결 음원 로더·SHA-256 검증 |
| `audio/` | 동결 C1 `webstripes` MP3 3,800개, `calibration_sound.wav`, `silence_30s.mp3`, `manifest.json`, `LICENSE-webstripes.md` |
| `tools/` | 6단계 전수 검산 (`run_checks.py`, `cross_check.*`, `stripes_ref.py`, `app_check*.js`, `verify_result*.py`, `lean/`) |
| `.github/` | GitHub Actions 자동 검산·보안 CI (`workflows/ci-checks.yml`) 및 Dependabot (`dependabot.yml`) |
| `방법.md` · `방법.en.md` · `검증_통과.json` · `SECURITY.md` · `AGENTS.md` | 문헌 대조 상세 방법(한·영), 6단계 전수 검산 통과 기록, 보안 정책, 저장소 유지 규칙 |

## 웹 표준

별도 빌드 도구나 외부 프레임워크 없이 웹 표준을 준수해 제작했습니다.

- **시맨틱 HTML5 · 표준 CSS3:** `<header>`, `<main>`, `<section>`, `<footer>`, `<details>` 등 의미 있는 마크업과 반응형 레이아웃(가로 375 px 지원), 시스템 다크 모드(`prefers-color-scheme`), 동작 줄이기(`prefers-reduced-motion`)를 지원합니다.
- **표준 Web API:** 브라우저 내장 표준 API(Web Audio API, Web Crypto API, Web Storage, Screen Wake Lock, Content Security Policy)만으로 동작합니다.
- **웹 접근성(WAI-ARIA) 및 터치 사용성:** 키보드 조작, 포커스 표시, `role`·`aria-label`·`aria-live`·`aria-pressed`·`aria-current` 속성을 적용하고 색상만으로 정보를 전달하지 않습니다.

## 관련 도구

- **webSTRIPES** (Archer-Boyd 등, 2023): 캠브리지 대학 MRC CBU의 온라인 STRIPES 원조 구현 및 공개 음원 저장소. https://doi.org/10.1121/10.0016838
- **AUDITO** (Goehring & Carlyon, 2026): 인공와우 원격 청각 연구용 웹 플랫폼. https://doi.org/10.1177/23312165261416179
- **PART** (Lelo de Larrea-Mancera 등, 2020): 분광-시간 변조 등 다종 청각 검사 앱. https://doi.org/10.1121/10.0002108
- **TMTF 검사 (인공와우 사용자용)** (`ci-tmtf-test`): 같은 웹뷰·안전장치·검증 체계를 공유하는 시간 변조 탐지 검사. https://github.com/mi-rae-lab/ci-tmtf-test

## 인용하기

연구에 쓰셨다면 저장소 오른쪽의 **Cite this repository** 단추나 [CITATION.cff](CITATION.cff)의 정보로 인용해 주세요.

> mi-rae-lab. (2026). *STRIPES Test for Cochlear Implant Users: a browser-based Spectro-Temporal Ripple test* (Version 1.0.2) [Computer software]. https://github.com/mi-rae-lab/ci-stripes-test

## 참고 문헌

절차의 원문 대조와 세부 사항은 [방법.md](방법.md)에 정리되어 있습니다.

1. Levitt, H. (1971). Transformed up-down methods in psychoacoustics. *The Journal of the Acoustical Society of America*, 49(2B), 467–477. https://doi.org/10.1121/1.1912375
2. Archer-Boyd, A. W., Southwell, R. V., Deeks, J. M., Turner, R. E., & Carlyon, R. P. (2018). Development and validation of a spectro-temporal processing test for cochlear-implant listeners. *The Journal of the Acoustical Society of America*, 144(5), 2983–2997. https://doi.org/10.1121/1.5079636
3. Archer-Boyd, A. W., Harland, A. J., Goehring, T., & Carlyon, R. P. (2023). An online implementation of a measure of spectro-temporal processing by cochlear-implant listeners. *JASA Express Letters*, 3(1), 014402. https://doi.org/10.1121/10.0016838
4. Bysouth-Young, D., et al. (2025). Remote evaluation of spectro-temporal processing with webSTRIPES in cochlear implant listeners. *PMC12533785*. https://pmc.ncbi.nlm.nih.gov/articles/PMC12533785/
5. Goehring, T., & Carlyon, R. P. (2026). A web-based listening test system for cochlear implant research and its validation for remote testing. *Trends in Hearing*, 30, 23312165261416179. https://doi.org/10.1177/23312165261416179

## 만든 사람 · 이해관계

저는 인공와우 사용자입니다. 제가 듣는 소리를 객관적으로 알고 싶어서 이 검사를 만들었습니다.

이 도구와 관련된 이해관계는 없습니다. 연구비 지원을 받지 않았고, 인공와우 제조사나 다른 회사와 관계가 없으며, 상업적 목적도 없습니다.

## 라이선스

MIT — [LICENSE](LICENSE) · 동결 STRIPES 음원: MIT ([`audio/LICENSE-webstripes.md`](audio/LICENSE-webstripes.md))
