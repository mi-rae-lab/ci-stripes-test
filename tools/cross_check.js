// JS(Deno) 측 대조 실행기 — tools/cross_check.py 가 stdin 으로 준 사례를 앱의 js/rng.js · js/protocol.js · js/staircase.js · js/analysis.js 그대로 돌려 JSON 으로 출력.
const root = new URL('../', import.meta.url);
const load = f => Deno.readTextFileSync(new URL(f, root));
const scope = new Function(
  "'use strict';\n" +
  ['js/rng.js', 'js/protocol.js', 'js/staircase.js', 'js/analysis.js'].map(load).join('\n;\n') +
  "\nreturn { Rng, PROTOCOL, Stair, Gate, TrialPlan, Stats, Analysis };"
)();
const { Rng, PROTOCOL, Stair, Gate, TrialPlan, Stats } = scope;
const SCFG = Stair.cfgFrom(PROTOCOL);
const GCFG = Gate.cfgFrom(PROTOCOL);

const raw = await new Response(Deno.stdin.readable).text();
const req = JSON.parse(raw);
const out = { rng: [], draws: [], stairs: [], gates: [], stats: [] };

for (const c of req.rng || []) {
  const r = Rng.make(c.words);
  const vals = Array.from({ length: c.n }, () => r.u32());
  out.rng.push({ vals, hex: r.hex() });
}
for (const c of req.draws || []) {
  const r = Rng.fromHex(c.seed);
  const ds = [];
  for (let i = 0; i < c.n; i++) {
    const d = TrialPlan.draw(r);
    ds.push({ ...d, assets: TrialPlan.assets(c.ticks[i], d) });
  }
  out.draws.push(ds);
}
for (const c of req.stairs || []) {
  let st = Stair.init(SCFG);
  if (c.startOverride) Object.assign(st, c.startOverride);
  const rows = [];
  for (let i = 0; i < c.seq.length && st.status === 'running'; i++) {
    const ch = c.seq[i];
    const r = Stair.step(st, SCFG, {
      trialId: c.ids ? c.ids[i] : 't' + i,
      presentedTicks: st.densityTicks,
      valid: ch !== 'X',
      correct: ch === 'C',
      reason: ch === 'X' ? 'tech' : null,
    });
    rows.push(r.duplicate ? { duplicate: true } : {
      p: r.tr.presentedTicks, n: r.tr.nextTicks, m: r.tr.move,
      rs: r.tr.requestedStepTicks, es: r.tr.effectiveStepTicks,
      cl: r.tr.clamped, rv: r.tr.reversal, rn: r.tr.reversalNo,
      rb: r.tr.reversalAtBound, ba: r.tr.blockedAt, st: r.tr.statusAfter,
    });
    st = r.state;
  }
  const th = Stair.threshold(st, SCFG);
  out.stairs.push({ status: st.status, ticks: st.densityTicks, revs: st.reversals.map(x => x.ticks), thr: th ? th.D : null, sumTicks: th ? th.sumTicks : null, rows });
}
for (const c of req.gates || []) {
  let st = Gate.init(GCFG);
  const rows = [];
  for (let i = 0; i < c.seq.length && st.status === 'running'; i++) {
    const ch = c.seq[i];
    const r = Gate.step(st, GCFG, {
      trialId: 'g' + i,
      presentedTicks: GCFG.ticks,
      valid: ch !== 'X',
      correct: ch === 'C',
      reason: ch === 'X' ? 'tech' : null,
    });
    rows.push({ ph: r.tr.phase, pa: r.tr.phaseAfter, st: r.tr.statusAfter, bn: r.tr.blockNo });
    st = r.state;
  }
  out.gates.push({ status: st.status, phase: st.phase, failed: st.failed, fbN: st.fbN, fbK: st.fbK, blocks: st.blocks, rows });
}
for (const c of req.stats || []) {
  out.stats.push({
    ge: Stats.ge(c.k, c.n, c.p),
    le: Stats.le(c.k, c.n, c.p),
    two: Stats.twoSided(c.k, c.n, c.p),
    cp: Stats.clopperPearson(c.k, c.n),
  });
}
console.log(JSON.stringify(out));
