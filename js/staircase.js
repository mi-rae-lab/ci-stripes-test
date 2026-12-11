// 계단법·훈련 통과 규칙 — 화면·소리와 떨어진 순수 상태 전이 (proposed_switch_on_exit_v1 · P6 §3.1).
// 상태는 그대로 두고 새 상태와 전이 기록을 돌려준다. 밀도는 0.1 단위 정수 tick (1.1 = 11, 20.0 = 200).
'use strict';

const Stair = (() => {
  const cloneState = o => JSON.parse(JSON.stringify(o));

  function cfgFrom(P) {
    const s = P.staircase;
    return {
      version: s.version,
      startTicks: s.start_ticks,
      lowerTicks: s.lower_bound_ticks,
      upperTicks: s.upper_bound_ticks,
      nHarder: s.correct_required_for_harder,
      nEasier: s.incorrect_required_for_easier,
      coarseTicks: s.coarse_step_ticks,
      fineTicks: s.fine_step_ticks,
      switchFrom: s.switch_on_exit_from_genuine_reversal,
      totalReversals: s.total_genuine_reversals,
      retained: s.retained_reversals,
      maxValid: s.max_valid_trials,
      maxTechnical: s.max_technical_failures,
    };
  }

  function init(cfg) {
    if (cfg.nEasier !== 1) throw new Error('이 구현은 1번 틀리면 쉬워지는 규칙만 지원');
    return {
      densityTicks: cfg.startTicks,
      correctStreak: 0,
      lastDir: null,
      reversals: [],
      attemptCount: 0,
      validCount: 0,
      technicalCount: 0,
      moves: 0,
      processed: [],
      status: 'running',
    };
  }

  // outcome = { trialId, presentedTicks, valid, correct, reason }
  function step(state, cfg, outcome) {
    if (state.processed.includes(outcome.trialId)) return { duplicate: true, state, tr: null };
    if (state.status !== 'running') throw new Error('이미 끝난 계단: ' + state.status);
    if (outcome.presentedTicks !== state.densityTicks) {
      throw new Error(`제시 밀도 ${outcome.presentedTicks} ≠ 계단 상태 ${state.densityTicks}`);
    }
    const next = cloneState(state);
    next.attemptCount++;
    next.processed.push(outcome.trialId);
    const tr = {
      trialId: outcome.trialId,
      attemptNo: next.attemptCount,
      validNo: null,
      presentedTicks: state.densityTicks,
      valid: !!outcome.valid,
      correct: outcome.valid ? !!outcome.correct : null,
      reason: outcome.valid ? null : (outcome.reason || 'invalid'),
      preStreak: state.correctStreak,
      postStreak: state.correctStreak,
      requestedDir: 0,
      requestedStepTicks: 0,
      effectiveStepTicks: 0,
      move: 'NONE',
      clamped: false,
      reversal: false,
      reversalNo: null,
      reversalAtBound: null,
      blockedAt: null,
      nextTicks: state.densityTicks,
      nextPresented: null,
      statusAfter: null,
    };
    if (!outcome.valid) {
      // 기술적 실패·유효하지 않은 응답: attempt 만 세고 D·streak·반전은 그대로
      next.technicalCount++;
      tr.move = 'INVALID_NO_CHANGE';
      if (next.technicalCount >= cfg.maxTechnical) next.status = 'technical_failure';
    } else {
      next.validCount++;
      tr.validNo = next.validCount;
      let dir = 0;
      if (outcome.correct) {
        next.correctStreak++;
        if (next.correctStreak >= cfg.nHarder) { next.correctStreak = 0; dir = +1; }
      } else {
        next.correctStreak = 0;
        dir = -1;
      }
      tr.requestedDir = dir;
      tr.postStreak = next.correctStreak;
      if (dir === 0) tr.move = 'STAY';
      else {
        const atLow = state.densityTicks <= cfg.lowerTicks;
        const atHigh = state.densityTicks >= cfg.upperTicks;
        const blocked = (dir < 0 && atLow) || (dir > 0 && atHigh);
        // 반전 판정은 실제 이동에만. 경계에서 막힌 0 이동은 반전이 될 수 없음
        const reversal = !blocked && state.lastDir !== null && dir !== state.lastDir;
        const nextCount = state.reversals.length + (reversal ? 1 : 0);
        const stepTicks = nextCount < cfg.switchFrom ? cfg.coarseTicks : cfg.fineTicks;
        tr.requestedStepTicks = stepTicks;
        if (blocked) {
          tr.move = 'BLOCKED_ZERO_MOVE';
          tr.blockedAt = dir < 0 ? 'lower' : 'upper';
        } else {
          const want = state.densityTicks + dir * stepTicks;
          const got = Math.min(cfg.upperTicks, Math.max(cfg.lowerTicks, want));
          if (got === state.densityTicks) throw new Error('실제 이동인데 D 가 그대로');
          next.densityTicks = got;
          tr.effectiveStepTicks = Math.abs(got - state.densityTicks);
          tr.clamped = got !== want;
          tr.move = 'MOVE';
          if (reversal) {
            const b = state.densityTicks === cfg.lowerTicks ? 'lower' : state.densityTicks === cfg.upperTicks ? 'upper' : null;
            next.reversals.push({ ticks: state.densityTicks, validNo: tr.validNo, attemptNo: tr.attemptNo, trialId: outcome.trialId, dirAfter: dir, atBound: b });
            tr.reversal = true;
            tr.reversalNo = next.reversals.length;
            tr.reversalAtBound = b;
          }
          next.lastDir = dir;
          next.moves++;
        }
      }
      if (next.reversals.length >= cfg.totalReversals) next.status = 'reversal_target_reached';
      else if (next.validCount >= cfg.maxValid) next.status = 'trial_cap_before_reversal_target';
    }
    tr.nextTicks = next.densityTicks;
    tr.nextPresented = next.status === 'running';
    tr.statusAfter = next.status;
    return { duplicate: false, state: next, tr };
  }

  // 역치 = 마지막 retained 개 실제 반전에서 제시한 D 의 평균. 정확한 합(tick)·개수를 함께
  function threshold(state, cfg) {
    const R = state.reversals.length;
    if (R < cfg.totalReversals) return null;
    const kept = state.reversals.slice(R - cfg.retained);
    const sumTicks = kept.reduce((s, r) => s + r.ticks, 0);
    const D = sumTicks / (10 * kept.length);
    if (!Number.isFinite(D) || kept.length !== cfg.retained) return null;
    return { D, rpo: D / 5, sumTicks, count: kept.length, retainedTicks: kept.map(r => r.ticks), allTicks: state.reversals.map(r => r.ticks) };
  }

  return { cfgFrom, init, step, threshold };
})();

// 훈련: 예시 6 → 통과 검사(5 시행 중 4개 이상, 최대 4 묶음) → 못 넘으면 고정 30 시행 (P6 §3.1)
const Gate = (() => {
  const cloneState = o => JSON.parse(JSON.stringify(o));

  function cfgFrom(P) {
    const t = P.task;
    return {
      examples: t.examples,
      block: t.gate_block_valid_trials,
      minCorrect: t.gate_min_correct,
      maxFailed: t.gate_max_failed_blocks,
      fallback: t.fallback_valid_trials,
      ticks: t.training_density_ticks,
      maxTechnical: P.staircase.max_technical_failures,
    };
  }

  function init(cfg) {
    return {
      phase: cfg.examples > 0 ? 'examples' : 'screen',
      exDone: 0,
      cur: [],
      blocks: [],
      failed: 0,
      fbN: 0,
      fbK: 0,
      attemptCount: 0,
      validCount: 0,
      technicalCount: 0,
      processed: [],
      status: 'running',
    };
  }

  function step(state, cfg, outcome) {
    if (state.processed.includes(outcome.trialId)) return { duplicate: true, state, tr: null };
    if (state.status !== 'running') throw new Error('이미 끝난 훈련: ' + state.status);
    if (outcome.presentedTicks !== cfg.ticks) throw new Error(`훈련 밀도 ${outcome.presentedTicks} ≠ ${cfg.ticks}`);
    const next = cloneState(state);
    next.attemptCount++;
    next.processed.push(outcome.trialId);
    const tr = {
      trialId: outcome.trialId,
      attemptNo: next.attemptCount,
      phase: state.phase,
      valid: !!outcome.valid,
      correct: outcome.valid ? !!outcome.correct : null,
      reason: outcome.valid ? null : (outcome.reason || 'invalid'),
      blockNo: null,
      posInBlock: null,
      blockDone: null,
      phaseAfter: null,
      statusAfter: null,
    };
    if (!outcome.valid) {
      next.technicalCount++;
      if (next.technicalCount >= cfg.maxTechnical) next.status = 'technical_failure';
    } else {
      next.validCount++;
      if (state.phase === 'examples') {
        next.exDone++;
        if (next.exDone >= cfg.examples) next.phase = 'screen';
      } else if (state.phase === 'screen') {
        next.cur.push(!!outcome.correct);
        tr.blockNo = next.blocks.length + 1;
        tr.posInBlock = next.cur.length;
        if (next.cur.length >= cfg.block) {
          const k = next.cur.filter(Boolean).length;
          const pass = k >= cfg.minCorrect;
          next.blocks.push({ n: next.cur.length, k, pass, seq: next.cur.map(c => c ? 'C' : 'W').join('') });
          tr.blockDone = { k, n: next.cur.length, pass };
          next.cur = [];
          if (pass) {
            next.phase = 'passed';
            next.status = 'passed';
          } else {
            next.failed++;
            if (next.failed >= cfg.maxFailed) next.phase = cfg.fallback > 0 ? 'fallback' : 'failed';
            if (next.phase === 'failed') next.status = 'training_gate_failed';
          }
        }
      } else if (state.phase === 'fallback') {
        next.fbN++;
        if (outcome.correct) next.fbK++;
        if (next.fbN >= cfg.fallback) {
          next.phase = 'fallback_done';
          next.status = 'training_gate_failed';
        }
      }
    }
    tr.phaseAfter = next.phase;
    tr.statusAfter = next.status;
    return { duplicate: false, state: next, tr };
  }

  return { cfgFrom, init, step };
})();

if (typeof module !== 'undefined') module.exports = { Stair, Gate };
