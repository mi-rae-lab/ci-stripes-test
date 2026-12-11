// STRIPES 절차 설정 — Archer-Boyd et al. (2023, P6) · Bysouth-Young et al. (2025, P8) · Goehring & Carlyon (2026, P9) · C1 webSTRIPES (2743c07) · C2 AJHarland/WebSTRIPES.
// 값마다 근거 종류를 붙인다: PAPER(원 논문) · CODE(공개 코드/음원) · DERIVED(수식) · PROPOSED(이 앱이 정함) · UNRESOLVED.
'use strict';

const PROTOCOL = Object.freeze({
  spec_version: 'STRIPES-public-web-1.0.0',
  protocol_id: 'STRIPES_PUBLIC_C1BANK_v1',
  validation_status: 'research_use_self_test',
  stimulus: {
    mode: 'frozen_bank',
    version: 'C1-webstripes-2743c07-mp3',
    provenance_commit: '2743c07f2056a2bb0d137f99a52c4b0c674d39e7',
    f_low_hz: 250,
    f_high_hz: 8000,
    single_sweep_duration_s: 1.0,
    density_unit: 'dimensionless_D',
    ripple_density_relation: 'RPO = D / log2(8000/250) = D/5',
    density_range_ticks: [11, 200],
    rove_mode: 'ten_discrete',
    rove_grid_origin: 'C1 bank: rove 0 starts sweep at 0.25 s; rove m advances grid by m*delta/10',
    rove_sampling_policy: 'C1: 3 without replacement from 0-9 per trial — 0: target(up), 1: X(down), 2: other(down)',
    carrier_phase_policy: 'Fixed in C1 bank files (original MATLAB generator unavailable — UNRESOLVED)',
    core_duration_rule: 'C1 bank: file = 1.5 + delta s (0.25 s bookend noise each + core 1 + delta s)',
    sample_rate_hz: 44100,
    channel_count_and_mapping: 'mono 1ch → identical signal to all output channels',
    output_format_and_codec: 'MP3 96 kb/s CBR, LAME 3.99r (C1 bank unchanged) → browser OfflineAudioContext 44.1 kHz',
    normalization_region_and_order: 'C1 bank unchanged (no renormalization, measured RMS -20.77 to -20.41 dBFS)',
    inverse_preemphasis: 'none',
  },
  task: {
    type: '3I2AFC',
    order: 'A-X-B',
    target_direction: 'up',
    reference_direction: 'down',
    target_intervals: ['A', 'B'],
    middle_interval: 'down',
    target_position_policy: 'independent_uniform',
    chance: 0.5,
    isi_s: 1.0,
    isi_definition: 'previous_file_output_end_to_next_file_output_start',
    lead_s: 1.0,
    response_enable_after_b_s: 0.05,
    feedback: 'correct_incorrect_2s',
    feedback_ms: 2000,
    examples: 6,
    examples_show_answer: true,
    training_density_ticks: 11,
    gate_block_valid_trials: 5,
    gate_min_correct: 4,
    gate_max_failed_blocks: 4,
    fallback_valid_trials: 30,
    fallback_outcome: 'percent_correct_at_D_1.1',
    response_timeout_policy: 'none',
    rt_reference: 'response_window_open',
    early_input_policy: 'ignored_and_logged',
    unsure_policy: 'unbiased_random_AB_logged_excluded_from_bias',
    replay_policy: 'no_replay_except_technical_failure_linked',
    audio_clock_tolerance: 0.02,
    training_policy: 'once_per_session',
  },
  staircase: {
    version: 'proposed_switch_on_exit_v1',
    density_tick_size: 0.1,
    start_ticks: 11,
    lower_bound_ticks: 11,
    upper_bound_ticks: 200,
    correct_required_for_harder: 2,
    incorrect_required_for_easier: 1,
    coarse_step_ticks: 5,
    fine_step_ticks: 2,
    switch_on_exit_from_genuine_reversal: 4,
    total_genuine_reversals: 8,
    retained_reversals: 4,
    invalid_trial_policy: 'preserve_staircase_state',
    boundary_policy: 'clamp_log_effective_move_no_zero_move_reversal',
    max_valid_trials: 200,
    max_technical_failures: 10,
    boundary_analysis_policy: 'include_with_flag',
  },
  delivery: {
    keepalive_default: 'tone18all',
    keepalive_modes: ['tone18all', 'silence_loop', 'off'],
    calibration_stimulus_default: 'bank_D5_ud_alternating',
  },
  analysis: {
    version: 'analysis_v1',
    threshold: 'mean_of_last_4_genuine_reversals_presented_D',
    se_policy: 'no_sd_over_sqrt4',
    deviation_policy: 'audit_fail_to_protocol_deviation_exclude_from_mean_keep_reference',
    p8_extra_diff_D: 1.0,
  },
});

const PROTO_ROWS = [
  ['과제', '3구간 2선택(3I-2AFC): 1(A)–2(기준 X)–3(B). 가운데(X)는 늘 하강, 첫 번째(1)와 세 번째(3) 중 하나만 상승(표적). 1 또는 3 선택 (우연 = 1/2)', 'PAPER', 'P6 (Archer-Boyd et al. 2023) §2.1'],
  ['자극', 'C1 공개 webSTRIPES bank 3,800개 그대로: 1 s sweep, 250–8000 Hz, 5 oct/s, D 1.1–20.0 (0.1 간격) × 상승/하강 × rove 10, 앞뒤 masking noise 포함, MP3 96 kb/s', 'CODE', 'C1 webstripes 2743c07 (MIT)'],
  ['밀도 D · RPO', '동시에 겹치는 sweep 평균 개수 D. RPO = D/5, sweep 시작 간격 δ = 1/D s, ridge 재방문률 = D Hz (높을수록 어려움)', 'PAPER', 'P6 §2.1'],
  ['rove', '10개 고정 시작 위상(한 주기를 10등분). 시행마다 3개 비복원 추출(표적·X·나머지), xoshiro128** 시드·상태 기록', 'CODE', 'P6 · C1 · PROPOSED(RNG)'],
  ['시간 · ISI', '첫 소리 앞 1.0 s · 구간 사이(ISI) 1.0 s (한 연속 버퍼로 재생) · B 끝 50 ms 뒤 응답 · 피드백 2.0 s', 'PAPER/CODE', 'P6 (ISI 1 s) · C2 stimuli_timing'],
  ['연결 유지', '18 Hz −45 dBFS 연속 유지 신호(기본, 1초 출력 감시) · P6 무음 MP3 반복(silence_30s.mp3) · 끄기 중 선택', 'PAPER/PROPOSED', 'P6 §3.1 (silence_30s.mp3) · ci-tmtf/srd 연속 유지'],
  ['크기 맞추기', 'D = 5.0 STRIPES 반복(1.5 s 점진적 페이드인)으로 편안한 크기 맞춤, 검사 중 고정', 'PAPER', 'P6 §3.1 · P8 (RD = 5)'],
  ['예시 · 통과 검사', 'D = 1.1 예시 6회(정답 초록 표시) → 5회 중 4개 이상 통과(최대 4묶음) → 모두 못 넘으면 D = 1.1 고정 30시행(정답률만 보고)', 'PAPER', 'P6 §3.1'],
  ['적응 계단', 'D = 1.1 시작, 2-up/1-down(70.7%), 보폭 0.5 → 4번째 실제 반전을 떠나는 이동부터 0.2, 실제 반전 8번에서 종료, 마지막 4번 평균', 'PAPER/PROPOSED', 'P6 · C2 jsStaircase 일치 검증'],
  ['경계 · 상한', 'D 1.1–20.0 (clamp, 경계 막힘 0이동은 반전 아님), 유효 200시행 상한, 기술적 실패 10회 중단', 'CODE/PROPOSED', 'C1 min/max_density · max_adaptive_trials = 200'],
  ['반복 규칙', '본 1차 완료 → 2차 제안 → 본 1·2차 차이가 1.0 D 넘으면 3차 제안, 정상 본 측정 전체 평균 (선택: 연습 측정 1회 포함)', 'PAPER', 'P8 (Bysouth-Young et al. 2025) · P9 (Goehring & Carlyon 2026)'],
  ['모르겠음', '1(A)와 3(B) 중 치우침 없는 무작위 1/2 선택(Web Crypto 기각 표집), unsure 기록 · 자리 치우침 통계 제외', 'PROPOSED', '자리 치우침 방지 규칙'],
  ['출력 시계 · 무결성', '모든 음원 원 파일 SHA-256 · 디코딩 대조, 재생 중 오디오 시계 1 ± 0.02 확인, 기록 대조 실패 시 절차 어긋남(평균 제외)', 'PROPOSED', '독립 Python · Lean 4 전수 검증'],
];

const PROTO_ROWS_EN = [
  ['Task', '3-interval 2-alternative forced choice (3I-2AFC): 1(A)–2(Ref X)–3(B). Middle X is always downward; target (upward) is 1 or 3 (chance = 1/2).', 'PAPER', 'P6 (Archer-Boyd et al. 2023) §2.1'],
  ['Stimuli', 'Frozen C1 webSTRIPES bank (3,800 MP3s): 1 s sweeps, 250–8000 Hz, 5 oct/s, D 1.1–20.0 (0.1 step) × up/down × 10 roves, bookend noise, 96 kb/s MP3.', 'CODE', 'C1 webstripes 2743c07 (MIT)'],
  ['Density D & RPO', 'Mean concurrent sweeps D. RPO = D/5, sweep onset spacing δ = 1/D s, ridge repetition rate = D Hz (higher is harder).', 'PAPER', 'P6 §2.1'],
  ['Rove', '10 fixed starting-phase roves (1 cycle / 10). 3 sampled without replacement per trial (target, X, other) with xoshiro128** state logged.', 'CODE', 'P6 · C1 · PROPOSED(RNG)'],
  ['Timing & ISI', '1.0 s lead silence · 1.0 s ISI (single continuous buffer) · response enabled 50 ms after B ends · 2.0 s visual feedback.', 'PAPER/CODE', 'P6 (ISI 1 s) · C2 stimuli_timing'],
  ['Keepalive', '18 Hz −45 dBFS continuous tone (default, 1 s output monitor) · P6 silence_30s.mp3 loop · or Off.', 'PAPER/PROPOSED', 'P6 §3.1 · continuous keepalive'],
  ['Volume calibration', 'D = 5.0 STRIPES alternating loop with 1.5 s soft-start fade-in; kept fixed during test.', 'PAPER', 'P6 §3.1 · P8 (RD = 5)'],
  ['Training & gate', '6 guided examples at D = 1.1 (answer shown) → 4/5 screening gate (up to 4 blocks) → if failed, 30 fixed trials at D = 1.1 (% correct only).', 'PAPER', 'P6 §3.1'],
  ['Adaptive staircase', 'Start D = 1.1, 2-up/1-down (70.7%), step 0.5 → 0.2 exiting 4th genuine reversal, 8 genuine reversals, mean of last 4.', 'PAPER/PROPOSED', 'P6 · verified identical to C2 jsStaircase'],
  ['Bounds & caps', 'D 1.1–20.0 (clamped, blocked zero moves are not reversals), max 200 valid trials, stop at 10 technical failures.', 'CODE/PROPOSED', 'C1 limits & max_adaptive_trials = 200'],
  ['Repetition rule', 'Main Run 1 → optional Run 2 → optional Run 3 if |Run 1 − Run 2| > 1.0 D; mean of all valid main runs (optional practice run excluded).', 'PAPER', 'P8 (Bysouth-Young et al. 2025) · P9 (Goehring & Carlyon 2026)'],
  ['Not sure button', 'Unbiased 50/50 random A/B pick via Web Crypto rejection sampling; logged as unsure and excluded from position-bias stats.', 'PROPOSED', 'Bias-prevention rule'],
  ['Clock & integrity', 'Per-file SHA-256 & decode check against manifest.json, playback audio clock tolerance 1 ± 0.02, replay audit failure → protocol_deviation.', 'PROPOSED', 'Verified against Python & Lean 4'],
];

const PLANS = [
  { id: 'p8', label: '표준 검사 (본 1차 → 2차 제안 → 차이 > 1.0 D 시 3차)', labelEn: 'Standard (Run 1 → offer Run 2 → Run 3 if diff > 1.0 D)', sub: 'P8 · P9 기준, 누구나 부담 없이 1차부터 시작 가능', subEn: 'P8/P9 rule — start with 1 run, then add 2nd/3rd run', practice: 0, test: 1, offerSecond: true, p8: true, src: 'PAPER' },
  { id: 'p8prac', label: '연습 측정 1회 포함 (연습 1 + 본 1차 → 2차/+3차)', labelEn: 'With practice run (Practice 1 + Run 1 → offer Run 2/+3)', sub: 'P8 토론 권고: 첫 적응 측정을 연습으로 분리(평균 제외)', subEn: 'P8 discussion recommendation: separate practice run excluded from mean', practice: 1, test: 1, offerSecond: true, p8: true, src: 'PAPER+PROPOSED' },
  { id: 'p9', label: '2회 연속 (본 2회 평균)', labelEn: '2 runs back-to-back (P9 average)', sub: 'P9 (AUDITO): 본 측정 2회 진행 후 평균', subEn: 'P9 (AUDITO): 2 main runs averaged', practice: 0, test: 2, offerSecond: false, p8: false, src: 'PAPER' },
  { id: 'one', label: '1회 측정 (본 1회)', labelEn: 'Single run (P6)', sub: 'P6 방식 1회 측정 (추가 제안 없음)', subEn: 'Single adaptive run (no extra offer)', practice: 0, test: 1, offerSecond: false, p8: false, src: 'PAPER' },
];

// canonical JSON (키 정렬) → SHA-256 16진
function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
}

async function sha256Hex(data) {
  const buf = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const h = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
}

const configHash = () => sha256Hex(canonical(PROTOCOL));

if (typeof module !== 'undefined') module.exports = { PROTOCOL, PROTO_ROWS, PROTO_ROWS_EN, PLANS, canonical, sha256Hex, configHash };
