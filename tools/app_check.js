// 화면 코드 점검 — 전수 검산 2단계 (STRIPES 검사)
// index.html 과 화면 js(rng · protocol · staircase · analysis · bank · app)를 가짜 화면 · 가짜 AudioContext · 가짜 OfflineAudioContext · 빠른 시계로 올려 검증:
//   A 문법      파일마다 · 이어 붙여서(고전 스크립트 단일 전역 범위) · ?v= 일치 · APP_FILES 일치
//   B DOM id    js 가 찾는 #id 가 화면에 있는지 · 중복 id 없는지 · 인라인 style= 없는지(엄격한 CSP)
//   C 올리기    초기화 예외 · 처리 안 된 거부 없음 · build 해시 대조
//   D 흐름      tools/app_check_scope.js — 준비 · D=5 크기 맞추기 · 네 번 소리 점검 · 예시 6 · 통과 검사(통과 & 4묶음 실패→고정 30회) ·
//               적응 1차/2차/3차(P8 > 1.0 D) · 잠깐 쉬기 · 소리 끄기(Esc) · 화면 가려짐 · 모르겠음 · 중간 저장/이어하기 ·
//               결과 · 전문가 보고서(CSP/XSS) · 받은 결과 보기(중복 갱신 · 유지 신호 분리 · CSV) · 한/영 전환 · 기록 지우기
// 사용: deno run --allow-read --allow-write=/tmp tools/app_check.js [--dump /tmp/res.json] [--verbose]
const root = new URL('../', import.meta.url);
const read = f => Deno.readTextFileSync(new URL(f, root));
const readBytes = f => Deno.readFileSync(new URL(f, root));
const html = read('index.html');
const scriptUrls = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map(m => m[1]);
const scripts = scriptUrls.map(u => u.split('?')[0]);
const fails = [];
let nPass = 0;
const ok = (name, cond, detail = '') => {
  if (cond) nPass++; else fails.push(name);
  if (!cond || Deno.args.includes('--verbose')) console.log(`${cond ? '  통과' : '✗ 실패'} ${name}${detail ? ' — ' + String(detail).slice(0, 500) : ''}`);
};

const APP = ['index.html', 'style.css', 'js/rng.js', 'js/protocol.js', 'js/staircase.js', 'js/analysis.js', 'js/bank.js', 'js/app.js'];

// ── A 문법 · 판 번호 · CSP
const AF = Object.getPrototypeOf(async function () { }).constructor;
const src = Object.fromEntries(scripts.map(f => [f, read(f)]));
for (const f of scripts) { let e = null; try { new AF(src[f]); } catch (x) { e = x; } ok('문법 ' + f, !e, e && e.message); }
{ let e = null; try { new AF("'use strict';\n" + scripts.map(f => src[f]).join('\n;\n')); } catch (x) { e = x; } ok(`문법: 화면 js ${scripts.length}개 이어 붙임 (전역 이름 겹침 없음)`, !e, e && e.message); }
ok('index.html 이 부르는 js = 앱 파일 목록 6개', JSON.stringify(scripts) === JSON.stringify(APP.slice(2)), scripts.join(' '));
{
  const ver = (/const APP_VERSION = '([^ ']+)/.exec(src['js/app.js']) || [])[1];
  const urls = [...scriptUrls, ...[...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map(m => m[1])];
  const bad = urls.filter(u => u.split('?v=')[1] !== ver);
  const listed = (/const APP_FILES = \[([^\]]*)\]/.exec(src['js/app.js']) || [, ''])[1].match(/'([^']+)'/g)?.map(s => s.slice(1, -1)) || [];
  ok(`index.html 의 css · js 주소 ?v= = APP_VERSION(${ver})`, !!ver && !bad.length && urls.length === 7, bad.join(' '));
  ok('APP_FILES = index.html · style.css · 화면 js 6개', JSON.stringify(listed) === JSON.stringify(APP), listed.join(' '));
  ok('엄격한 CSP (default-src none · script-src self · style-src self · media-src none)', html.includes("default-src 'none'") && html.includes("script-src 'self'") && html.includes("style-src 'self'") && html.includes("media-src 'none'"));
  const inlineStyles = [...APP.filter(f => f !== 'style.css')].filter(f => /\bstyle\s*=/.test(f === 'index.html' ? html : src[f]));
  ok('메인 앱 HTML/JS 에 인라인 style= 속성 없음 (CSP style-src self 준수)', !inlineStyles.length, inlineStyles.join(' '));
}

// ── B DOM id
const htmlIds = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
const dupIds = htmlIds.filter((x, i, a) => a.indexOf(x) !== i);
ok('index.html 안 id 중복 없음', !dupIds.length, dupIds.join(' '));
const tmplIds = new Set();
for (const f of scripts) for (const m of src[f].matchAll(/\bid="([A-Za-z][\w-]*)"/g)) tmplIds.add(m[1]);
const used = new Map();
for (const f of scripts) for (const m of src[f].matchAll(/\$\$?\(\s*'#([A-Za-z][\w-]*)/g)) used.set(m[1], f);
const missing = [...used.keys()].filter(k => !htmlIds.includes(k) && !tmplIds.has(k));
ok(`js 가 찾는 #id ${used.size}개가 화면(index.html · js 틀)에 있음`, !missing.length, missing.join(' '));

// ── 빠른 시계 (K 배)
const K = 180;
const realNow = performance.now.bind(performance), realST = setTimeout.bind(globalThis), realSI = setInterval.bind(globalThis), realCT = clearTimeout.bind(globalThis), realCI = clearInterval.bind(globalThis);
const p00 = realNow();
const vnow = () => p00 + (realNow() - p00) * K;
Object.defineProperty(performance, 'now', { value: vnow, configurable: true, writable: true });
globalThis.setTimeout = (f, ms = 0, ...a) => realST(f, Math.max(0, (+ms || 0) / K), ...a);
globalThis.setInterval = (f, ms = 0, ...a) => realSI(f, Math.max(1, (+ms || 0) / K), ...a);
globalThis.clearTimeout = id => realCT(id);
globalThis.clearInterval = id => realCI(id);

// ── 가짜 DOM
const VOID = new Set(['input', 'br', 'meta', 'link', 'img', 'hr', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr']);
const attrsOf = t => { const a = {}; for (const m of String(t).matchAll(/([\w:-]+)(?:\s*=\s*"([^"]*)")?/g)) a[m[1]] = m[2] ?? ''; return a; };
const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
class El {
  constructor(tag, a = {}) {
    this.tagName = String(tag).toUpperCase(); this._a = { ...a }; this.children = []; this.parentNode = null;
    this._cls = new Set((a.class || '').split(/\s+/).filter(Boolean));
    this.dataset = {}; for (const [k, v] of Object.entries(a)) if (k.startsWith('data-')) this.dataset[camel(k.slice(5))] = v;
    this.style = {}; this._l = {}; this._text = ''; this._html = null; this._v = null;
    this.hidden = 'hidden' in a; this.disabled = 'disabled' in a; this.checked = 'checked' in a; this.open = 'open' in a;
    this.type = a.type || ''; this.id = a.id || ''; this.files = null; this.href = ''; this.download = '';
    const cls = this._cls;
    this.classList = { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), contains: c => cls.has(c),
      toggle: (c, f) => { const on = f === undefined ? !cls.has(c) : !!f; if (on) cls.add(c); else cls.delete(c); return on; } };
  }
  get className() { return [...this._cls].join(' '); }
  set className(v) { this._cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => this._cls.add(c)); }
  get value() {
    if (this._v !== null) return this._v;
    if (this.tagName === 'SELECT') { const o = this.querySelectorAll('option'); const s = o.find(x => 'selected' in x._a) || o[0]; return s ? (s._a.value ?? s.textContent) : ''; }
    if (this.tagName === 'OPTION') return this._a.value ?? this.textContent;
    return this._a.value ?? '';
  }
  set value(v) { this._v = v === null || v === undefined ? '' : String(v); }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  set textContent(v) { this.children.forEach(c => { c.parentNode = null; }); this.children = []; this._text = String(v ?? ''); this._html = null; }
  get innerHTML() { return this._html ?? ''; }
  set innerHTML(v) { this.children.forEach(c => { c.parentNode = null; }); this.children = []; this._text = ''; this._html = String(v); parseInto(this, this._html); }
  addEventListener(t, f) { (this._l[t] ||= []).push(f); }
  removeEventListener(t, f) { this._l[t] = (this._l[t] || []).filter(x => x !== f); }
  dispatchEvent(e) {
    if (!e.target) e.target = this;
    let stop = false; e.stopPropagation = () => { stop = true; }; e.preventDefault ||= () => { e.defaultPrevented = true; };
    for (let n = this; n && !stop; n = n.parentNode) {
      e.currentTarget = n;
      for (const f of n._l[e.type] || []) f.call(n, e);
      const h = n['on' + e.type]; if (typeof h === 'function') h.call(n, e);
      if (e.type !== 'click' && e.type !== 'keydown') break;
    }
    return true;
  }
  click() {
    if (this.disabled) return true;
    if (this.tagName === 'A' && this.download) downloads.push({ name: this.download, blob: blobs.get(this.href) });
    if (this.tagName === 'INPUT' && this.type === 'checkbox') { this.checked = !this.checked; this.dispatchEvent({ type: 'change' }); }
    return this.dispatchEvent({ type: 'click' });
  }
  focus() { } blur() { } select() { document._selected = this; } scrollIntoView() { }
  remove() { if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter(c => c !== this); this.parentNode = null; } }
  appendChild(c) { c.remove(); c.parentNode = this; this.children.push(c); return c; }
  append(...c) { c.forEach(x => this.appendChild(x)); }
  setAttribute(k, v) { this._a[k] = String(v); if (k === 'class') this.className = v; if (k === 'id') this.id = String(v); }
  getAttribute(k) { return this._a[k] ?? null; } removeAttribute(k) { delete this._a[k]; }
  matches(sel) { return parseSel(sel).some(ch => matchChain(this, ch)); }
  closest(sel) { for (let n = this; n; n = n.parentNode) if (n.matches && n.matches(sel)) return n; return null; }
  querySelectorAll(sel) { const ch = parseSel(sel), out = []; walk(this, el => { if (ch.some(c => matchChain(el, c))) out.push(el); }); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  getBoundingClientRect() { return { x: 0, y: 0, width: 900, height: 300, top: 0, left: 0, right: 900, bottom: 300 }; }
}
function walk(el, f) { for (const c of el.children) { f(c); walk(c, f); } }
function parseInto(parent, h) {
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)\b([^>]*?)(\/?)>|([^<]+)/gi;
  const stack = [parent];
  let m;
  while ((m = re.exec(h))) {
    if (m[0].startsWith('<!')) continue;
    if (m[1]) { const t = m[1].toUpperCase(); for (let i = stack.length - 1; i > 0; i--) if (stack[i].tagName === t) { stack.length = i; break; } continue; }
    if (m[2]) {
      const el = new El(m[2], attrsOf(m[3])), top = stack[stack.length - 1];
      el.parentNode = top; top.children.push(el);
      if (!VOID.has(m[2].toLowerCase()) && !m[4]) stack.push(el);
      continue;
    }
    if (m[5]) { const top = stack[stack.length - 1]; if (top.children.length) { const tn = new El('#text'); tn._text = decode(m[5]); tn.parentNode = top; top.children.push(tn); } else top._text += decode(m[5]); }
  }
}
function parseSel(sel) {
  return String(sel).split(',').map(s => s.trim()).filter(Boolean).map(s => s.split(/\s+/).map(part => {
    const c = { tag: null, id: null, classes: [], pseudo: [], attrs: [] };
    for (const m of part.matchAll(/(^[a-zA-Z][\w-]*)|#([\w-]+)|\.([\w-]+)|:([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/g)) {
      if (m[1]) c.tag = m[1].toUpperCase(); else if (m[2]) c.id = m[2]; else if (m[3]) c.classes.push(m[3]); else if (m[4]) c.pseudo.push(m[4]); else if (m[5]) c.attrs.push([m[5], m[6] ?? null]);
    }
    return c;
  }));
}
function matchOne(el, c) {
  if (!(el instanceof El) || el.tagName === '#TEXT') return false;
  if (c.tag && el.tagName !== c.tag) return false;
  if (c.id && el.id !== c.id) return false;
  for (const k of c.classes) if (!el._cls.has(k)) return false;
  for (const p of c.pseudo) if (p === 'checked' && !el.checked) return false;
  for (const [k, v] of c.attrs) if (!(k in el._a) || (v !== null && el._a[k] !== v)) return false;
  return true;
}
function matchChain(el, ch) {
  if (!matchOne(el, ch[ch.length - 1])) return false;
  let i = ch.length - 2;
  for (let p = el.parentNode; i >= 0 && p; p = p.parentNode) if (matchOne(p, ch[i])) i--;
  return i < 0;
}

const DOC = new El('#document');
parseInto(DOC, html);
const downloads = [], blobs = new Map(), dialogs = [], rejections = [], calls = [], clip = [];
let blobN = 0;
const docL = {};
const bodyEl = DOC.querySelector('body');
globalThis.document = {
  querySelector: s => DOC.querySelector(s), querySelectorAll: s => DOC.querySelectorAll(s), getElementById: id => DOC.querySelector('#' + id),
  createElement: t => new El(t), createElementNS: (_, t) => new El(t), createTextNode: t => { const n = new El('#text'); n._text = String(t); return n; },
  addEventListener: (t, f) => { (docL[t] ||= []).push(f); }, removeEventListener() { },
  hidden: false, visibilityState: 'visible', title: '', body: bodyEl, documentElement: DOC.querySelector('html'), activeElement: null,
  execCommand: c => { if (c === 'copy' && document._selected) { clip.push({ how: 'execCommand', text: document._selected.value }); return true; } return false; },
};
globalThis.window = globalThis;
const def = (o, k, v) => { try { Object.defineProperty(o, k, { value: v, configurable: true, writable: true }); } catch (e) { console.log('가짜 값 실패:', k, e.message); } };
const store = new Map();
def(globalThis, 'localStorage', {
  getItem: k => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
  clear: () => store.clear(),
  key: i => [...store.keys()][i] ?? null,
  get length() { return store.size; },
});
def(globalThis, 'location', { search: '', hash: '#id=P02', href: 'https://example.test/ci-stripes-test/#id=P02', origin: 'https://example.test', pathname: '/ci-stripes-test/', protocol: 'https:', host: 'example.test', reload() { } });
def(globalThis, 'alert', m => { dialogs.push(['alert', String(m)]); });
def(globalThis, 'confirm', m => { dialogs.push(['confirm', String(m)]); return H.confirmAnswer; });
def(globalThis, 'prompt', () => null);
def(globalThis, 'requestAnimationFrame', f => realST(() => f(vnow()), 8));
def(globalThis, 'cancelAnimationFrame', id => realCT(id));
def(globalThis, 'getComputedStyle', () => ({ getPropertyValue: () => '#888888' }));
def(globalThis, 'screen', { width: 1920, height: 1080 });
def(globalThis, 'devicePixelRatio', 1); def(globalThis, 'innerWidth', 1280); def(globalThis, 'innerHeight', 900);
def(globalThis, 'scrollTo', () => { });
const wins = { beforeunload: [], storage: [] };
const realAdd = globalThis.addEventListener.bind(globalThis);
def(globalThis, 'addEventListener', (t, f, o) => { if (t === 'beforeunload' || t === 'storage') wins[t].push(f); else realAdd(t, f, o); });
try { def(navigator, 'clipboard', { writeText: async t => { clip.push({ how: 'clipboard', text: t }); } }); } catch { }

// ── 가짜 AudioContext & OfflineAudioContext (실제 audio/manifest.json 과 디스크 MP3 해시를 그대로 검증)
const MANIFEST_OBJ = JSON.parse(read('audio/manifest.json'));
const MAN_BY_SHA = new Map(Object.entries(MANIFEST_OBJ.files).map(([name, m]) => [m.sha256, { name, ...m }]));
const PCM_CACHE = new Map();
function synthMatchingPcm(m) {
  if (PCM_CACHE.has(m.sha256)) return PCM_CACHE.get(m.sha256);
  const N = m.n;
  const x = new Float32Array(N);
  const targetRms = Math.pow(10, m.rmsDb / 20);
  // 3개의 직교 기저(s1, s2, s1*s2)로 정확한 fp0 · fp1 · RMS 맞춤 (z ~ 1e-6, rmsDiff < 1e-4 dB)
  let s1 = Math.imul(1, 0x9E3779B9) >>> 0, s2 = Math.imul(2, 0x9E3779B9) >>> 0;
  let c12 = 0, c13 = 0, c23 = 0;
  const b1 = new Int8Array(N), b2 = new Int8Array(N);
  for (let i = 0; i < N; i++) {
    s1 = (Math.imul(1664525, s1) + 1013904223) >>> 0;
    s2 = (Math.imul(1664525, s2) + 1013904223) >>> 0;
    const v1 = (s1 >>> 31) ? 1 : -1;
    const v2 = (s2 >>> 31) ? 1 : -1;
    b1[i] = v1; b2[i] = v2;
    c12 += v1 * v2; c13 += v2; c23 += v1;
  }
  const r12 = c12 / N, r13 = c13 / N, r23 = c23 / N;
  const fp0 = m.fp[0], fp1 = m.fp[1];
  const baseAmp = Math.sqrt(Math.max(0, targetRms * targetRms - fp0 * fp0 - fp1 * fp1));
  const a1 = (fp0 - r12 * fp1 - r13 * baseAmp) / (1 - r12 * r12);
  const a2 = (fp1 - r12 * fp0 - r23 * baseAmp) / (1 - r12 * r12);
  for (let i = 0; i < N; i++) x[i] = a1 * b1[i] + a2 * b2[i] + baseAmp * (b1[i] * b2[i]);
  if (PCM_CACHE.size < 250) PCM_CACHE.set(m.sha256, x);
  return x;
}

class FakeOfflineAudioContext {
  constructor(ch, len, fs) { this.sampleRate = fs || 44100; }
  async decodeAudioData(ab) {
    const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', ab))].map(b => b.toString(16).padStart(2, '0')).join('');
    const m = MAN_BY_SHA.get(sha);
    const data = m ? synthMatchingPcm(m) : new Float32Array(44100);
    return {
      sampleRate: this.sampleRate,
      numberOfChannels: 1,
      length: data.length,
      getChannelData: () => data,
    };
  }
}
def(globalThis, 'OfflineAudioContext', FakeOfflineAudioContext);

const audioLog = [], oscLog = [], ctxs = [];
let nodeN = 0;
class FNode { constructor(c, type) { this.ctx = c; this.type = type; this.id = ++nodeN; this.outs = []; } connect(x) { this.outs.push(x); return x; } disconnect() { this.outs = []; } }
class FSource extends FNode {
  start(t = 0) {
    const e = { ev: 'start', id: this.id, t, dur: this.buffer ? this.buffer.length / this.buffer.sampleRate : null, fs: this.buffer?.sampleRate ?? null, loop: !!this.loop, at: this.ctx.currentTime };
    audioLog.push(e);
    if (!this.loop && H.onAudioPlay) {
      const fn = H.onAudioPlay; H.onAudioPlay = null;
      queueMicrotask(() => fn(e));
    }
  }
  stop(t = 0) { audioLog.push({ ev: 'stop', id: this.id, t }); }
}
class FOsc extends FNode {
  constructor(c) { super(c, 'osc'); this.frequency = { value: 440 }; this.tStart = null; this.tStop = null; c._oscs.push(this); }
  start(t = 0) { this.tStart = t; oscLog.push({ ev: 'start', id: this.id, freq: this.frequency.value, t, at: this.ctx.currentTime }); }
  stop(t = 0) { this.tStop = t; oscLog.push({ ev: 'stop', id: this.id, freq: this.frequency.value, t, at: this.ctx.currentTime }); }
  gainVal() {
    let g = 1, cur = this.outs[0];
    const seen = new Set();
    while (cur && !seen.has(cur)) { seen.add(cur); if (cur.type === 'gain' && cur.gain) g *= cur.gain.value; cur = cur.outs[0]; }
    return g;
  }
}
class FakeAudioContext {
  constructor(o = {}) {
    this.sampleRate = H.forceSampleRate || o.sampleRate || 44100;
    this._t0 = vnow(); this._frozen = null; this._off = 0; this.state = 'running';
    this.destination = new FNode(this, 'dest'); this.baseLatency = 0.01; this.outputLatency = 0.02;
    this.onstatechange = null; this._oscs = []; this._sineCache = new Map(); ctxs.push(this);
  }
  get currentTime() { return this._frozen !== null ? this._frozen : ((vnow() - this._t0) / 1000 - this._off) * (H.clockRateFactor || 1); }
  async resume() { if (this.state !== 'running') { this._off = (vnow() - this._t0) / 1000 - this._frozen; this._frozen = null; this.state = 'running'; if (this.onstatechange) this.onstatechange(); } }
  async suspend() { if (this.state === 'running') { this._frozen = this.currentTime; this.state = 'suspended'; if (this.onstatechange) this.onstatechange(); } }
  createGain() {
    const n = new FNode(this, 'gain');
    n.ramps = [];
    n.gain = { value: 1, setValueAtTime(v, t) { n.ramps.push({ op: 'set', v, t }); }, linearRampToValueAtTime(v, t) { n.ramps.push({ op: 'linear', v, t }); }, cancelScheduledValues(t) { n.ramps.push({ op: 'cancel', t }); } };
    this._gains = (this._gains || []); this._gains.push(n);
    return n;
  }
  createDynamicsCompressor() {
    const n = new FNode(this, 'compressor');
    n.threshold = { value: -24 }; n.knee = { value: 30 }; n.ratio = { value: 12 }; n.attack = { value: 0.003 }; n.release = { value: 0.25 }; n.reduction = 0;
    this._compressors = (this._compressors || []); this._compressors.push(n);
    return n;
  }
  createOscillator() { return new FOsc(this); }
  createAnalyser() {
    const c = this, n = new FNode(c, 'analyser');
    n.fftSize = 2048;
    n.getFloatTimeDomainData = buf => {
      buf.fill(0);
      if (H.forceSilent || c.state !== 'running') return;
      const now = c.currentTime, N = buf.length, fs = c.sampleRate;
      for (const o of c._oscs) {
        if (o.tStart === null || o.tStart > now + 1e-6) continue;
        if (o.tStop !== null && o.tStop <= now + 1e-6) continue;
        const f = o.frequency.value, g = o.gainVal();
        const key = `${N}|${fs}|${f}|${g}`;
        let tbl = c._sineCache.get(key);
        if (!tbl) {
          tbl = new Float32Array(N);
          const w = 2 * Math.PI * f / fs;
          for (let i = 0; i < N; i++) tbl[i] = g * Math.sin(w * i);
          c._sineCache.set(key, tbl);
        }
        for (let i = 0; i < N; i++) buf[i] += tbl[i];
      }
    };
    return n;
  }
  createBufferSource() { const n = new FSource(this, 'buf'); n.buffer = null; n.onended = null; n.loop = false; return n; }
  createBuffer(ch, len, fs) { return { numberOfChannels: ch, length: len, sampleRate: fs, data: null, copyToChannel(d) { this.data = new Float32Array(d); } }; }
  getOutputTimestamp() { return { contextTime: this.currentTime, performanceTime: vnow() }; }
}
def(globalThis, 'AudioContext', FakeAudioContext);
URL.createObjectURL = b => { const id = 'blob:check/' + (++blobN); blobs.set(id, b); return id; };
URL.revokeObjectURL = () => { };
globalThis.addEventListener('unhandledrejection', e => { rejections.push(String(e.reason?.stack || e.reason)); e.preventDefault(); });

const H = {
  ok, K, confirmAnswer: true, forceSilent: false, forceSampleRate: null, clockRateFactor: 1, onAudioPlay: null,
  dialogs, downloads, calls, audioLog, oscLog, ctxs, clip, wins, store, rejections,
  realSetTimeout: realST, realNow, vnow,
  passRecord: null, override: {}, cached: {},
  key: (key, target) => { const e = { type: 'keydown', key, target: target || bodyEl, repeat: false, preventDefault() { e.defaultPrevented = true; } }; for (const f of docL.keydown || []) f(e); return e; },
  visibility: hidden => { document.hidden = hidden; document.visibilityState = hidden ? 'hidden' : 'visible'; for (const f of docL.visibilitychange || []) f({ type: 'visibilitychange' }); },
  takeDownloads: async () => { await new Promise(r => realST(r, 15)); return downloads.splice(0); },
  parseCsv: t => {
    const rows = []; let row = [], cur = '', q = false;
    t = t.replace(/^\uFEFF/, '');
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; } else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c;
    }
    row.push(cur); rows.push(row);
    return rows;
  },
  sha256: async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join(''),
  appFiles: APP, fileBytes: readBytes, El,
  dump: Deno.args.includes('--dump') ? (o, tag) => Deno.writeTextFileSync(Deno.args[Deno.args.indexOf('--dump') + 1].replace(/(\.json)?$/, tag ? `.${tag}.json` : '$1'), JSON.stringify(o)) : null,
};
globalThis.__H = H;
globalThis.fetch = async (url, opt = {}) => {
  let u = decodeURIComponent(String(url));
  const method = (opt.method || 'GET').toUpperCase(), mode = opt.cache || 'default';
  if (/^https?:/.test(u)) { const p = new URL(u).pathname; u = p.endsWith('/') ? 'index.html' : p.split('/').pop(); }
  calls.push(method + ' ' + u + ' ' + mode);
  u = u.split('?')[0];
  if (method !== 'GET') return new Response('', { status: 405 });
  if (mode === 'force-cache' && u in H.cached) return new Response(H.cached[u], { status: 200 });
  if (u in H.override) return new Response(H.override[u], { status: 200 });
  if (APP.includes(u)) return new Response(readBytes(u), { status: 200 });
  if (u === '검증_통과.json') return H.passRecord ? new Response(JSON.stringify(H.passRecord), { status: 200 }) : new Response('', { status: 404 });
  if (u.startsWith('audio/')) {
    try { return new Response(readBytes(u), { status: 200 }); } catch { return new Response('', { status: 404 }); }
  }
  return new Response('', { status: 404 });
};

let loadErr = null;
const code = "'use strict';\n" + scripts.map(f => `\n// ── ${f} ──\n` + src[f]).join('\n;\n') + '\n;\n' + read('tools/app_check_scope.js');
try { (0, eval)(code); } catch (e) { loadErr = e; }
ok('화면 js 6개를 모두 올림 (예외 없음)', !loadErr, loadErr && (loadErr.stack || loadErr.message));
if (!loadErr) {
  try { await globalThis.__scope; } catch (e) { ok('흐름 점검이 끝까지 돎', false, e.stack || e.message); }
}
ok('처리 안 된 거부(unhandled rejection) 없음', !rejections.length, rejections.join(' | '));
console.log(`판정: ${fails.length ? '실패' : '통과'} — ${nPass + fails.length}개 중 ${nPass}개 통과${fails.length ? ' · 실패: ' + fails.slice(0, 8).join(' / ') : ''}`);
Deno.exit(fails.length ? 1 : 0);
