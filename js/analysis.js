// 시행 계획(표적 위치·rove)·결과 분류·기록 다시 계산 — 순수 함수
'use strict';

// 시행마다: 표적 위치(A/B) 한 번, rove 3개 비복원 — 표적 위치와 rove 는 따로 기록
const TrialPlan = {
  draw(rng) {
    const rngBefore = rng.hex();
    const targetPos = rng.int(2) === 0 ? 'A' : 'B';
    const a = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = 0; i < 3; i++) {
      const j = i + rng.int(10 - i);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return { rngBefore, targetPos, roves: a.slice(0, 3), rngAfter: rng.hex() };
  },
  // C2 plugin 순서: 표적이 A 면 [상승(r0), 하강(r1), 하강(r2)], B 면 [하강(r2), 하강(r1), 상승(r0)]. X 는 늘 r1
  assets(ticks, d) {
    const D = (ticks / 10).toFixed(1);
    const up = `stripes_u_${D}_${d.roves[0]}.mp3`;
    const x = `stripes_d_${D}_${d.roves[1]}.mp3`;
    const other = `stripes_d_${D}_${d.roves[2]}.mp3`;
    return d.targetPos === 'A' ? [up, x, other] : [other, x, up];
  },
  parse(name) {
    const m = /^stripes_([ud])_(\d+\.\d)_(\d)\.mp3$/.exec(name || '');
    return m ? { dir: m[1], ticks: Math.round(parseFloat(m[2]) * 10), text: m[2], rove: +m[3] } : null;
  },
};

const Stats = (() => {
  function pmfs(n, p) {   // 이항 확률 0…n (로그로 계산해 넘침 방지)
    const out = new Array(n + 1);
    let lc = 0;
    const lp = Math.log(p), lq = Math.log(1 - p);
    for (let k = 0; k <= n; k++) {
      if (k > 0) lc += Math.log((n - k + 1) / k);
      out[k] = Math.exp(lc + (p > 0 ? k * lp : (k ? -Infinity : 0)) + (p < 1 ? (n - k) * lq : (n - k ? -Infinity : 0)));
    }
    return out;
  }
  const ge = (k, n, p) => Math.min(1, pmfs(n, p).slice(k).reduce((a, b) => a + b, 0));
  const le = (k, n, p) => Math.min(1, pmfs(n, p).slice(0, k + 1).reduce((a, b) => a + b, 0));
  const twoSided = (k, n, p = 0.5) => n ? Math.min(1, 2 * Math.min(le(k, n, p), ge(k, n, p))) : null;
  function clopperPearson(k, n, alpha = 0.05) {
    if (!n) return null;
    const bis = f => {
      let lo = 0, hi = 1;
      for (let i = 0; i < 60; i++) {
        const m = (lo + hi) / 2;
        if (f(m)) hi = m; else lo = m;
      }
      return (lo + hi) / 2;
    };
    const lower = k === 0 ? 0 : bis(p => ge(k, n, p) >= alpha / 2);
    const upper = k === n ? 1 : bis(p => le(k, n, p) <= alpha / 2);
    return [lower, upper];
  }
  const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const sd = a => a.length > 1 ? Math.sqrt(a.reduce((s, x) => s + (x - mean(a)) ** 2, 0) / (a.length - 1)) : null;
  return { pmfs, ge, le, twoSided, clopperPearson, mean, sd };
})();

const Analysis = (() => {
  const STATUS_TXT = {
    complete_in_range: '정상 완료',
    analysis_window_boundary_affected: '완료 · 경계(1.1/20.0) 영향',
    training_gate_failed: '연습 확인 미통과 (고정 30회)',
    technical_failure: '기술적 오류로 중단',
    participant_aborted: '중간에 멈춤',
    trial_cap_before_reversal_target: '시행 상한 도달 (반전 부족)',
    protocol_deviation: '절차 어긋남',
    insufficient_data: '자료 부족',
    passed: '통과',
    running: '진행 중',
  };
  const STATUS_TXT_EN = {
    complete_in_range: 'Normal complete',
    analysis_window_boundary_affected: 'Complete · boundary affected',
    training_gate_failed: 'Gate not passed (fixed 30)',
    technical_failure: 'Technical failure',
    participant_aborted: 'Stopped early',
    trial_cap_before_reversal_target: 'Trial cap reached (<8 rev)',
    protocol_deviation: 'Protocol deviation',
    insufficient_data: 'Insufficient data',
    passed: 'Passed',
    running: 'Running',
  };
  const FLAG_TXT = {
    possible_floor: '바닥(1.1) 영향 가능',
    possible_ceiling: '천장(20.0) 영향 가능',
    unverified_vs_chance: '우연(50%)보다 낫다고 확인 안 됨',
  };
  const FLAG_TXT_EN = {
    possible_floor: 'Possible floor (D=1.1)',
    possible_ceiling: 'Possible ceiling (D=20.0)',
    unverified_vs_chance: 'Not above chance (50%)',
  };

  // 끝난 적응 run 분류. 분석 구간 = 남긴 첫 반전이 나온 시행부터 끝까지
  function classifyAdaptive(run, cfg) {
    const st = run.state, flags = [];
    const thr = st ? Stair.threshold(st, cfg) : null;
    let status;
    if (run.endReason === 'participant_aborted') status = 'participant_aborted';
    else if (!st) status = 'insufficient_data';
    else if (st.status === 'technical_failure') status = 'technical_failure';
    else if (st.status === 'trial_cap_before_reversal_target') status = 'trial_cap_before_reversal_target';
    else if (st.status === 'reversal_target_reached' && thr) status = 'complete_in_range';
    else status = 'insufficient_data';

    const valid = (run.trials || []).filter(t => t.valid);
    if (thr && status === 'complete_in_range') {
      const firstKept = st.reversals[st.reversals.length - cfg.retained];
      const win = valid.filter(t => t.tr && t.tr.validNo >= firstKept.validNo);
      const kept = st.reversals.slice(-cfg.retained);
      if (win.some(t => t.presentedTicks <= cfg.lowerTicks) || kept.some(r => r.atBound === 'lower')) flags.push('possible_floor');
      if (win.some(t => t.presentedTicks >= cfg.upperTicks) || kept.some(r => r.atBound === 'upper')) flags.push('possible_ceiling');
      if (flags.length) status = 'analysis_window_boundary_affected';
    } else if (status === 'trial_cap_before_reversal_target') {
      const tail = valid.slice(-20);
      if (tail.length && tail.every(t => t.presentedTicks <= cfg.lowerTicks)) flags.push('possible_floor');
      if (tail.length && tail.every(t => t.presentedTicks >= cfg.upperTicks)) flags.push('possible_ceiling');
    }

    const k = valid.filter(t => t.correct).length, n = valid.length;
    const at11 = valid.filter(t => t.presentedTicks === cfg.lowerTicks);
    const k11 = at11.filter(t => t.correct).length;
    const pAll = n ? Stats.ge(k, n, 0.5) : null;
    if (n && pAll > 0.05) flags.push('unverified_vs_chance');
    const direct = valid.filter(t => !t.unsure);
    const nUnsure = n - direct.length;
    const nRespA = direct.filter(t => t.response === 'A').length;
    const revs = st ? st.reversals : [];
    const kept = thr ? st.reversals.slice(-cfg.retained).map(r => r.ticks / 10) : [];
    return {
      status,
      flags,
      thr: thr ? thr.D : null,
      rpo: thr ? thr.rpo : null,
      sumTicks: thr ? thr.sumTicks : null,
      count: thr ? thr.count : null,
      retained: kept,
      reversals: revs.map(r => r.ticks / 10),
      sdLast4: kept.length > 1 ? Stats.sd(kept) : null,
      nValid: n,
      nCorrect: k,
      pCorrect: n ? k / n : null,
      pVsChance: pAll,
      n11: at11.length,
      k11,
      nAttempts: st ? st.attemptCount : 0,
      nTechnical: st ? st.technicalCount : 0,
      nUnsure,
      nDirect: direct.length,
      nRespA,
      pBiasA: direct.length ? Stats.twoSided(nRespA, direct.length) : null,
      nBlocked: valid.filter(t => t.tr && t.tr.move === 'BLOCKED_ZERO_MOVE').length,
    };
  }

  function classifyGate(run) {
    const st = run.state;
    if (!st) return { status: 'insufficient_data' };
    const r = {
      status: run.endReason === 'participant_aborted' ? 'participant_aborted' : st.status,
      blocks: st.blocks,
      failedBlocks: st.failed,
      phase: st.phase,
    };
    if (st.phase === 'fallback' || st.phase === 'fallback_done') {
      r.fallback = {
        n: st.fbN,
        k: st.fbK,
        pct: st.fbN ? 100 * st.fbK / st.fbN : null,
        ci95: Stats.clopperPearson(st.fbK, st.fbN),
        pVsChance: st.fbN ? Stats.ge(st.fbK, st.fbN, 0.5) : null,
        assumption: 'Independent Bernoulli(p) across 30 trials (P6 §3.1)',
      };
    }
    return r;
  }

  // 저장된 시행으로 계단·훈련을 처음부터 다시 돌려 기록과 대조
  function audit(run, P) {
    const issues = [];
    const isAd = run.kind === 'adaptive';
    const cfg = isAd ? Stair.cfgFrom(P) : Gate.cfgFrom(P);
    let st = isAd ? Stair.init(cfg) : Gate.init(cfg);
    let prevAfter = run.seed || null;
    const seen = new Set();
    if (run.clockOverride) issues.push('출력 시계 점검을 끈 채 잰 측정 — 절차 어긋남');

    (run.trials || []).forEach((t, i) => {
      const where = `${i + 1}번째 시행`;
      if (seen.has(t.id)) issues.push(`${where}: 같은 trial ID 가 두 번 (${t.id})`);
      seen.add(t.id);

      // RNG: 이어지는 상태 + 같은 추출 (끊긴 노출 run.abandoned 거쳐 이어짐)
      let guard = 0;
      while (prevAfter && t.rngBefore !== prevAfter && guard++ < 20) {
        const a = (run.abandoned || []).find(x => x.rngBefore === prevAfter);
        if (!a) break;
        try {
          const d = TrialPlan.draw(Rng.fromHex(a.rngBefore));
          if (d.targetPos !== a.targetPos || d.roves.join() !== (a.roves || []).join() || d.rngAfter !== a.rngAfter) {
            issues.push(`끊긴 노출 ${a.trialId}: RNG 로 다시 뽑은 값이 기록과 다름`);
          }
        } catch (e) { issues.push(`끊긴 노출 ${a.trialId}: RNG 오류 ${e.message}`); }
        prevAfter = a.rngAfter;
      }
      if (prevAfter && t.rngBefore !== prevAfter) issues.push(`${where}: RNG 상태가 앞 시행과 이어지지 않음`);
      try {
        const d = TrialPlan.draw(Rng.fromHex(t.rngBefore));
        if (d.targetPos !== t.targetPos || d.roves.join() !== (t.roves || []).join()) issues.push(`${where}: RNG 로 다시 뽑은 표적·rove 가 기록과 다름`);
        if (d.rngAfter !== t.rngAfter) issues.push(`${where}: RNG 다음 상태가 기록과 다름`);
      } catch (e) { issues.push(`${where}: RNG 다시 뽑기 실패 — ${e.message}`); }
      prevAfter = t.rngAfter;

      // 음원 이름 ↔ 제시 밀도 ↔ 표적 위치
      const want = TrialPlan.assets(t.presentedTicks, t);
      if ((t.assets || []).join() !== want.join()) issues.push(`${where}: 튼 파일이 표적·rove·밀도에서 나오는 파일과 다름`);
      (t.assets || []).forEach((a, k) => {
        const p = TrialPlan.parse(a);
        if (!p || p.ticks !== t.presentedTicks) issues.push(`${where}: ${'AXB'[k]} 파일 밀도 ≠ 제시 밀도`);
        const shouldUp = (k === 0 && t.targetPos === 'A') || (k === 2 && t.targetPos === 'B');
        if (p && (p.dir === 'u') !== shouldUp) issues.push(`${where}: ${'AXB'[k]} 방향이 표적 위치와 맞지 않음`);
      });

      if (t.valid) {
        if ((t.response === t.targetPos) !== !!t.correct) issues.push(`${where}: 응답 ${t.response} · 표적 ${t.targetPos} 인데 정오 기록 ${t.correct}`);
        if (!t.decodeOk) issues.push(`${where}: 음원 검증이 통과하지 않은 파일로 채점됨`);
        const cr = t.timing && t.timing.clockRate;
        if (typeof cr === 'number' && Math.abs(cr - 1) > P.task.audio_clock_tolerance && !run.clockOverride) {
          issues.push(`${where}: 출력 시계 ${cr} 인 시행이 채점됨`);
        }
      }

      // 상태 전이 다시 계산
      try {
        const r = (isAd ? Stair : Gate).step(st, cfg, { trialId: t.id, presentedTicks: t.presentedTicks, valid: t.valid, correct: t.correct, reason: t.invalidReason });
        if (r.duplicate) { issues.push(`${where}: 다시 계산에서 중복으로 처리됨`); return; }
        const a = r.tr, b = t.tr || {};
        const keys = isAd
          ? ['nextTicks', 'reversal', 'reversalNo', 'move', 'requestedStepTicks', 'effectiveStepTicks', 'statusAfter']
          : ['phaseAfter', 'statusAfter', 'blockNo'];
        for (const k of keys) {
          if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) issues.push(`${where}: 다시 계산한 ${k} = ${JSON.stringify(a[k])}, 기록 = ${JSON.stringify(b[k])}`);
        }
        st = r.state;
      } catch (e) { issues.push(`${where}: 다시 계산 오류 — ${e.message}`); }
    });

    if (run.state) {
      const same = isAd
        ? st.densityTicks === run.state.densityTicks && st.status === run.state.status && st.reversals.map(r => r.ticks).join() === run.state.reversals.map(r => r.ticks).join()
        : st.phase === run.state.phase && st.status === run.state.status && st.validCount === run.state.validCount;
      if (!same) issues.push('마지막 상태가 다시 계산한 상태와 다름');
    }

    let thrCheck = null;
    if (isAd && run.result) {
      const th = Stair.threshold(st, cfg);
      const recD = th ? th.D : null;
      const stored = run.result.status === 'protocol_deviation' && run.result.thrComputed !== undefined ? run.result.thrComputed : run.result.thr;
      thrCheck = { recomputed: recD, stored };
      if ((recD === null) !== (stored === null) || (recD !== null && Math.abs(recD - stored) > 1e-12)) issues.push(`역치: 다시 계산 ${recD}, 기록 ${stored}`);
      if (th && run.result.sumTicks !== th.sumTicks) issues.push(`반전 합(tick): 다시 계산 ${th.sumTicks}, 기록 ${run.result.sumTicks}`);
      if (th && th.sumTicks / (10 * th.count) !== th.D) issues.push('역치 ≠ 합/개수');
    }
    return { ok: issues.length === 0, issues, thrCheck, replayState: st };
  }

  const INCLUDED = new Set(['complete_in_range', 'analysis_window_boundary_affected']);

  function finalize(run, P) {
    const isAd = run.kind === 'adaptive';
    const res = isAd ? classifyAdaptive(run, Stair.cfgFrom(P)) : classifyGate(run);
    run.result = res;
    const au = audit(run, P);
    if (!au.ok) {
      res.statusBeforeAudit = res.status;
      res.status = 'protocol_deviation';
      if (isAd) {
        res.thrComputed = res.thr;
        res.rpoComputed = res.rpo;
        res.thr = null;
        res.rpo = null;
      }
    }
    return { result: res, audit: { ok: au.ok, issues: au.issues.slice(0, 20), at: new Date().toISOString() } };
  }

  const isIncluded = r => !!(r && r.kind === 'adaptive' && !r.practice && r.result && INCLUDED.has(r.result.status) && r.result.thr !== null && r.result.thr !== undefined);
  const gatePassed = r => !!(r && r.result && (r.result.statusBeforeAudit || r.result.status) === 'passed');

  function sessionSummary(plan, runs) {
    const tests = (runs || []).filter(r => r.kind === 'adaptive' && !r.practice);
    const numeric = tests.filter(isIncluded);
    const vals = numeric.map(r => r.result.thr);
    const excluded = tests.filter(r => r.result && !isIncluded(r)).map(r => ({
      id: r.id,
      status: r.result.status,
      thrComputed: r.result.thrComputed !== undefined ? r.result.thrComputed : r.result.thr,
    }));
    const out = {
      nTests: tests.length,
      nNumeric: numeric.length,
      mean: Stats.mean(vals),
      meanRpo: vals.length ? Stats.mean(vals) / 5 : null,
      sd: Stats.sd(vals),
      values: vals,
      excluded,
      boundaryAffected: numeric.some(r => r.result.status === 'analysis_window_boundary_affected'),
      p8: null,
    };
    if (plan && plan.p8 && numeric.length >= 2) {
      const d = Math.abs(numeric[0].result.thr - numeric[1].result.thr);
      out.p8 = { diff12: d, thirdNeeded: d > 1, thirdDone: numeric.length >= 3 || tests.length >= 3 };
    }
    return out;
  }

  return {
    STATUS_TXT, STATUS_TXT_EN, FLAG_TXT, FLAG_TXT_EN, INCLUDED,
    classifyAdaptive, classifyGate, audit, finalize, isIncluded, gatePassed, sessionSummary,
  };
})();

if (typeof module !== 'undefined') module.exports = { TrialPlan, Stats, Analysis };
