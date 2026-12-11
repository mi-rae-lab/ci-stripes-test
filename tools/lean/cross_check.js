// JS ↔ Lean 4 줄 단위 대조 (6단계 전수 검산)
// 사용:
//   deno run --allow-read --allow-write tools/lean/cross_check.js input <in.txt> <js.txt>
//   deno run --allow-read tools/lean/cross_check.js check <js.txt> <lean.txt>
const root = new URL('../../', import.meta.url);
const load = f => Deno.readTextFileSync(new URL(f, root));
const scope = new Function(
  "'use strict';\n" +
  ['js/rng.js', 'js/protocol.js', 'js/staircase.js', 'js/analysis.js'].map(load).join('\n;\n') +
  "\nreturn { Rng, PROTOCOL, Stair, Gate, TrialPlan, Stats };"
)();
const { Rng, PROTOCOL, Stair, Gate, TrialPlan, Stats } = scope;
const SCFG = Stair.cfgFrom(PROTOCOL);
const GCFG = Gate.cfgFrom(PROTOCOL);

function genSeq(seed, len, pC, pX) {
  const r = Rng.make([seed, seed * 3 + 1, seed * 7 + 2, seed * 11 + 3]);
  let s = '';
  for (let i = 0; i < len; i++) {
    const u = r.u32() / 0x100000000;
    s += u < pX ? 'X' : (u < pX + pC ? 'C' : 'W');
  }
  return s;
}

const [mode, p1, p2] = Deno.args;

if (mode === 'input') {
  const inLines = [];
  const jsLines = [];

  // 1. RNG (50 seeds × 10 u32)
  const rngSeeds = [[1, 2, 3, 4], [0xffffffff, 1, 0x12345678, 0x9abcdef0]];
  const g0 = Rng.make([2026, 12, 9, 1]);
  for (let i = 0; i < 48; i++) rngSeeds.push([g0.u32() || 1, g0.u32(), g0.u32(), g0.u32()]);
  for (const w of rngSeeds) {
    inLines.push(`RNG ${w.join(' ')} 10`);
    const r = Rng.make(w);
    const vs = Array.from({ length: 10 }, () => r.u32());
    jsLines.push(`RNG ${r.hex()} ${vs.join(',')}`);
  }

  // 2. DRAW (60 seeds × 5 draws)
  for (let i = 0; i < 60; i++) {
    const w = [g0.u32() || 1, g0.u32(), g0.u32(), g0.u32()];
    const ticks = 11 + (i * 3) % 190;
    inLines.push(`DRAW ${w.join(' ')} ${ticks} 5`);
    const r = Rng.make(w);
    const items = [];
    for (let k = 0; k < 5; k++) {
      const d = TrialPlan.draw(r);
      const as = TrialPlan.assets(ticks, d);
      items.push(`${d.targetPos}:${d.roves.join(',')}:${as.join('|')}:${d.rngAfter}`);
    }
    jsLines.push(`DRAW ${items.join(';')}`);
  }

  // 3. STAIR (fixtures + 180 random sequences)
  const stairSeqs = [
    'CCCCWCCWCCWCCWCC',
    'WWCCW',
    'CCCC',
    'CWC',
    'CXC',
    'C'.repeat(210),
    'W'.repeat(210),
    'X'.repeat(12),
  ];
  for (let i = 0; i < 180; i++) stairSeqs.push(genSeq(100 + i, 120, 0.45 + (i % 9) * 0.055, i % 5 === 0 ? 0.05 : 0));
  for (const seq of stairSeqs) {
    inLines.push(`STAIR ${seq}`);
    let st = Stair.init(SCFG);
    for (let i = 0; i < seq.length && st.status === 'running'; i++) {
      const ch = seq[i];
      st = Stair.step(st, SCFG, { trialId: 't' + i, presentedTicks: st.densityTicks, valid: ch !== 'X', correct: ch === 'C' }).state;
    }
    const th = Stair.threshold(st, SCFG);
    const revs = st.reversals.map(x => x.ticks).join(',');
    jsLines.push(`STAIR ${st.status} ${st.densityTicks} ${st.validCount} ${st.attemptCount} [${revs}] ${th ? th.sumTicks : 'none'}`);
  }

  // 4. GATE (fixtures + 80 random sequences)
  const gateSeqs = [
    'CCCCCC' + 'CWCCC',
    'CCCCCC' + 'WWCCC' + 'CCCCW',
    'CCCCCC' + 'WWCCC'.repeat(4) + 'CW'.repeat(15),
    'CC' + 'X'.repeat(12),
  ];
  for (let i = 0; i < 80; i++) gateSeqs.push(genSeq(500 + i, 60, 0.35 + (i % 10) * 0.06, i % 6 === 0 ? 0.04 : 0));
  for (const seq of gateSeqs) {
    inLines.push(`GATE ${seq}`);
    let st = Gate.init(GCFG);
    for (let i = 0; i < seq.length && st.status === 'running'; i++) {
      const ch = seq[i];
      st = Gate.step(st, GCFG, { trialId: 'g' + i, presentedTicks: GCFG.ticks, valid: ch !== 'X', correct: ch === 'C' }).state;
    }
    jsLines.push(`GATE ${st.status} ${st.phase} ${st.blocks.length} ${st.failed} ${st.fbN} ${st.fbK}`);
  }

  // 5. BINOM (p = 0.5, exact ratio vs JS Float64)
  for (const n of [5, 10, 15, 20, 30, 40]) {
    for (let k = 0; k <= n; k += Math.max(1, Math.floor(n / 6))) {
      inLines.push(`BINOM ${k} ${n}`);
      jsLines.push(`BINOM ${Stats.ge(k, n, 0.5)} ${Stats.le(k, n, 0.5)}`);
    }
  }

  Deno.writeTextFileSync(p1, inLines.join('\n') + '\n');
  Deno.writeTextFileSync(p2, jsLines.join('\n') + '\n');
  console.log(`입력 생성 완료: ${inLines.length}줄`);
} else if (mode === 'check') {
  const jsL = Deno.readTextFileSync(p1).trim().split('\n');
  const lnL = Deno.readTextFileSync(p2).trim().split('\n');
  if (jsL.length !== lnL.length) {
    console.log(`줄 수 불일치: JS ${jsL.length} ≠ Lean ${lnL.length}`);
    console.log('판정: 실패');
    Deno.exit(1);
  }
  function compareAll(jArr, lArr) {
    const counts = { RNG: [0, 0], DRAW: [0, 0], STAIR: [0, 0], GATE: [0, 0], BINOM: [0, 0] };
    let maxBinErr = 0;
    const bad = [];
    for (let i = 0; i < jArr.length; i++) {
      const kind = jArr[i].split(' ')[0];
      counts[kind][1]++;
      if (kind === 'BINOM') {
        const [, jGe, jLe] = jArr[i].split(' ');
        const [, lGeNum, lLeNum, lDen] = lArr[i].split(' ');
        const den = Number(lDen);
        const eGe = Math.abs(Number(jGe) - Number(lGeNum) / den);
        const eLe = Math.abs(Number(jLe) - Number(lLeNum) / den);
        maxBinErr = Math.max(maxBinErr, eGe, eLe);
        if (Math.max(eGe, eLe) <= 1e-12) counts[kind][0]++;
        else bad.push(`L${i + 1} BINOM err=${Math.max(eGe, eLe)}`);
      } else {
        if (jArr[i] === lArr[i]) counts[kind][0]++;
        else bad.push(`L${i + 1} ${kind} JS=${jArr[i].slice(0, 60)} vs Lean=${lArr[i].slice(0, 60)}`);
      }
    }
    return { counts, maxBinErr, bad };
  }
  const res = compareAll(jsL, lnL);
  for (const [k, [okN, tot]] of Object.entries(res.counts)) {
    console.log(`${k} ${okN}/${tot}${k === 'BINOM' ? ` (최대 오차 ${res.maxBinErr.toExponential(2)})` : ''}`);
  }
  if (res.bad.length) {
    for (const b of res.bad.slice(0, 10)) console.log('  ✗', b);
    console.log('판정: 실패');
    Deno.exit(1);
  }
  // Tamper self-check: perturb 1 line of every category and confirm comparator rejects it
  let tamperOk = 0;
  const kinds = ['RNG', 'DRAW', 'STAIR', 'GATE', 'BINOM'];
  for (const kind of kinds) {
    const idx = lnL.findIndex(l => l.startsWith(kind + ' '));
    const mod = lnL.slice();
    if (kind === 'BINOM') {
      const p = mod[idx].split(' ');
      p[1] = String(Number(p[1]) + 1);
      mod[idx] = p.join(' ');
    } else {
      mod[idx] = mod[idx] + '_TAMPER';
    }
    if (compareAll(jsL, mod).bad.length > 0) tamperOk++;
  }
  console.log(`변조 감지 ${tamperOk}/${kinds.length}`);
  if (tamperOk !== kinds.length) {
    console.log('판정: 실패');
    Deno.exit(1);
  }
  console.log('판정: 통과');
} else {
  console.error('Usage: cross_check.js input|check <p1> <p2>');
  Deno.exit(2);
}
