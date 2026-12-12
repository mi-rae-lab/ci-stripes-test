// STRIPES 검사 — 참가자용 화면 · 기록 · 검사 흐름 · 전문가 보고서 · 결과 파일 뷰어
// 핵심 로직은 js/rng.js · js/protocol.js · js/staircase.js · js/analysis.js · js/bank.js 사용 (독립 Python · Lean 4 대조 검증).
// 기록은 이 기기 브라우저(localStorage)에만 — 참가자가 ‘결과 파일 저장’을 눌러야 파일로 나감. 서버 전송 없음.
'use strict';

const APP_VERSION = '1.0.2 (2026-12-12)';   // 1.0.2: 기본은 연습 문제 없이 바로 본 검사 시작 · 준비 화면 ‘처음에 연습 1회 먼저 하기’ 체크 옵션 및 #practice=1 지원 (trainingSkipped 기록)
//   1.0.1: loading 중 쉬기/음소거/멈춤 RNG 누락 방지 · 이어하기 예시(ephemeralReplay) 기술실패 격리 · 화살표 키(←/→) 지원
const APP_FILES = ['index.html', 'style.css', 'js/rng.js', 'js/protocol.js', 'js/staircase.js', 'js/analysis.js', 'js/bank.js', 'js/app.js'];
const FORMAT = 'ci-stripes-public';
const FORMAT_VERSION = 1;
const STORE_KEY = 'ciStripes.v1';
const PROC_KEY = 'STRIPES·3I2AFC·A-X-B·C1bank·D1.1-20.0·2up1down·0.5→0.2@rev4·8rev·last4';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const iso = () => new Date().toISOString();
const fin = v => (typeof v === 'number' && Number.isFinite(v)) ? v : null;
const finOr = (v, d) => fin(v) ?? d;
const round2 = v => Math.round(v * 100) / 100;
const meanOf = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
const medianOf = xs => {
  if (!xs.length) return null;
  const a = xs.slice().sort((x, y) => x - y), m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
// 치우침 없는 정수 난수 (‘모르겠음’ A/B 무작위 선택용 — 자극 xoshiro128** 와 분리)
const randInt = n => {
  if (!(n > 1)) return 0;
  try {
    const limit = Math.floor(0x100000000 / n) * n, buf = new Uint32Array(1);
    while (limit > 0) {
      const v = crypto.getRandomValues(buf)[0];
      if (v < limit) return v % n;
    }
  } catch { }
  return Math.floor(Math.random() * n);
};
const localTime = t => { try { return new Date(t).toLocaleString(LANG === 'en' ? 'en-US' : 'ko-KR'); } catch { return String(t); } };
const fmtD = d => fin(d) !== null ? fin(d).toFixed(2) : '';
const fmtRpo = d => fin(d) !== null ? (fin(d) / 5).toFixed(2) : '';

/* ───────────── HTTPS 보안 연결 확인 ───────────── */
const isLocalHost = h => {
  const s = String(h || '').toLowerCase();
  return s === 'localhost' || s === '127.0.0.1' || s === '[::1]' || s === '::1';
};
function httpsRedirectUrl(loc = location) {
  if (!loc || loc.protocol !== 'http:') return null;
  const host = loc.hostname || String(loc.host || '').split(':')[0];
  if (!host || isLocalHost(host)) return null;
  return 'https://' + (loc.host || host) + (loc.pathname || '/') + (loc.search || '') + (loc.hash || '');
}
function isInsecureHttp(loc = location) { return !!httpsRedirectUrl(loc); }
function isSecureOrigin(loc = location) {
  if (!loc) return false;
  if (loc.protocol === 'https:') return true;
  const host = loc.hostname || String(loc.host || '').split(':')[0];
  return loc.protocol === 'http:' && isLocalHost(host);
}
const HTTPS_UPGRADE = httpsRedirectUrl();
if (HTTPS_UPGRADE) { try { location.replace(HTTPS_UPGRADE); } catch { } }

/* ───────────── 라벨 · 링크 파라미터 (#id=P02&plan=p8&keep=tone18all&lang=en 권장 · ? 하위 호환) ───────────── */
const EAR = { L: '왼쪽', R: '오른쪽', B: '양쪽' };
const EAR_EN = { L: 'Left', R: 'Right', B: 'Both' };
const PATH = { speaker: '컴퓨터·휴대폰 스피커', headphone: '이어폰·헤드폰', wired: '유선 연결 (오디오 케이블·유선 스트리머)', bt: '블루투스 연결 (음성처리기 무선 연결)', other: '기타 방법' };
const PATH_EN = { speaker: 'Computer / phone speaker', headphone: 'Earphones / headphones', wired: 'Wired to sound processor (audio cable / wired streamer)', bt: 'Bluetooth to sound processor', other: 'Other' };
const FOCUS = { good: '잘 됨', mid: '보통', bad: '잘 안 됨' };
const FOCUS_EN = { good: 'Good', mid: 'Okay', bad: 'Hard to focus' };
const AGE_LBL = { '-19': '10대 이하', '20s': '20대', '30s': '30대', '40s': '40대', '50s': '50대', '60s': '60대', '70+': '70대 이상' };
const AGE_EN = { '-19': 'Under 20', '20s': '20s', '30s': '30s', '40s': '40s', '50s': '50s', '60s': '60s', '70+': '70+' };
const YEARS_LBL = { '<1': '1년 미만', '1-5': '1–5년', '5-10': '5–10년', '10+': '10년 이상', unknown: '모름' };
const YEARS_EN = { '<1': 'Under 1 year', '1-5': '1–5 years', '5-10': '5–10 years', '10+': 'Over 10 years', unknown: 'Not sure' };
const ONSET_LBL = { pre: '말을 배우기 전', post: '말을 배운 뒤', unknown: '모름' };
const ONSET_EN = { pre: 'Before learning speech', post: 'After learning speech', unknown: 'Not sure' };
const MAKER_LBL = { cochlear: '코클리어', medel: '메드엘', ab: '어드밴스드 바이오닉스', oticon: '오티콘', todoc: '토닥', other: '기타', unknown: '모름' };
const MAKER_EN = { cochlear: 'Cochlear', medel: 'MED-EL', ab: 'Advanced Bionics', oticon: 'Oticon', todoc: 'TODOC', other: 'Other', unknown: 'Not sure' };

function parseLinkParams(hashStr = location.hash || '', searchStr = location.search || '') {
  const out = new URLSearchParams();
  try { for (const [k, v] of new URLSearchParams(searchStr || '')) out.set(k, v); } catch { }
  const h = String(hashStr || '').replace(/^#/, '');
  if (h && h.includes('=')) {
    try { for (const [k, v] of new URLSearchParams(h)) out.set(k, v); } catch { }
  }
  return out;
}
const QS = parseLinkParams();
let LANG = /^en\b/i.test(QS.get('lang') || '') ? 'en' : 'ko';
const tx = (ko, en) => LANG === 'en' ? en : ko;
const earName = k => (LANG === 'en' ? EAR_EN[k] : EAR[k]) || k || '';
const pathName = k => (LANG === 'en' ? PATH_EN[k] : PATH[k]) || k || '';
const focusName = k => (LANG === 'en' ? FOCUS_EN[k] : FOCUS[k]) || k || '';
const ageName = k => (LANG === 'en' ? AGE_EN[k] : AGE_LBL[k]) || k || '';
const yearsName = k => (LANG === 'en' ? YEARS_EN[k] : YEARS_LBL[k]) || k || '';
const onsetName = k => (LANG === 'en' ? ONSET_EN[k] : ONSET_LBL[k]) || k || '';
const makerName = k => (LANG === 'en' ? MAKER_EN[k] : MAKER_LBL[k]) || k || '';
const statusText = st => (LANG === 'en' ? Analysis.STATUS_TXT_EN[st] : Analysis.STATUS_TXT[st]) || st || '';
const flagText = fl => (LANG === 'en' ? Analysis.FLAG_TXT_EN[fl] : Analysis.FLAG_TXT[fl]) || fl || '';
const planById = id => PLANS.find(p => p.id === id) || PLANS[0];
const planLabel = p => (LANG === 'en' ? p.labelEn : p.label);

function endReasonText(r) {
  if (!r || LANG !== 'en') return r || '';
  if (r === '계획한 측정 모두 마침') return 'Completed all planned runs';
  if (r === '화면이 닫힘 (다음에 열었을 때 발견)') return 'Page closed (detected on next open)';
  if (r === '훈련 통과 검사 미통과 — D=1.1 고정 30회 완료') return 'Gate not passed — completed 30 fixed trials at D=1.1';
  if (r === '훈련 중 기술적 오류로 중단') return 'Stopped due to technical failures during training';
  const m = /^중간에 끝냄 \(남은 측정 (\d+)개\)$/.exec(r);
  if (m) return `Stopped early (${m[1]} run(s) remaining)`;
  return r;
}
function onsetVerdictText(v) {
  if (!v || LANG !== 'en') return v || '';
  return ({ '정상': 'Normal', '가끔 누락': 'Occasional miss', '온셋 잘림 의심': 'Possible onset clipping', '건너뜀': 'Skipped' })[v] || v;
}
function gapWhyText(w) {
  if (!w || LANG !== 'en') return w || '';
  if (w === '출력에 18 Hz 없음') return '18 Hz signal missing at output';
  let m = /^오디오가 (.+)$/.exec(w);
  if (m) return `Audio state: ${m[1]}`;
  m = /^오디오 시계 ([^ ]+) \(실제 시간과 다름\)$/.exec(w);
  if (m) return `Audio clock rate ${m[1]} (drifted from wall clock)`;
  m = /^출력 18 Hz 크기 (.+) dBFS$/.exec(w);
  if (m) return `18 Hz output level ${m[1]} dBFS`;
  return w;
}
function inAppBrowser(ua = navigator.userAgent) {
  const s = String(ua || '');
  if (/KAKAOTALK/i.test(s)) return tx('카카오톡', 'KakaoTalk');
  if (/NAVER\(/i.test(s) || /\bNAVER\b/i.test(s)) return tx('네이버 앱', 'Naver app');
  if (/Instagram/i.test(s)) return tx('인스타그램', 'Instagram');
  if (/FBAN|FBAV/i.test(s)) return tx('페이스북', 'Facebook');
  if (/Line\//i.test(s)) return tx('라인', 'LINE');
  if (/DaumApps/i.test(s)) return tx('다음 앱', 'Daum app');
  if (/Everytime/i.test(s)) return tx('에브리타임', 'Everytime');
  return null;
}
const cleanCode = s => String(s || '').normalize('NFC').replace(/[^0-9A-Za-z가-힣_-]/g, '').slice(0, 20);
const hasPiiLike = s => {
  const t = String(s || '');
  return /\b01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}\b/.test(t)
    || /\b0\d{1,2}[-\s.]\d{3,4}[-\s.]\d{4}\b/.test(t)
    || /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(t)
    || /\b\d{6}[-\s]?[1-4]\d{6}\b/.test(t);
};
const VALID_PLANS = new Set(PLANS.map(p => p.id));
const VALID_KEEPS = new Set(['tone18all', 'silence_loop', 'off']);
const PRAC_RAW = QS.get('practice') ?? QS.get('training');
const LINK = {
  code: cleanCode(QS.get('id') ?? QS.get('code') ?? ''),
  plan: VALID_PLANS.has(QS.get('plan')) ? QS.get('plan') : null,
  planRaw: QS.get('plan'),
  keep: VALID_KEEPS.has(QS.get('keep')) ? QS.get('keep') : null,
  practice: PRAC_RAW === '1' || /^true$/i.test(PRAC_RAW || ''),
  allowClockDrift: QS.get('allowClockDrift') === '1',
};

/* ───────────── 기록 (이 기기 브라우저 localStorage) ───────────── */
let DB = { format: FORMAT, formatVersion: FORMAT_VERSION, rev: null, sessions: [], decisions: [] };
const STORE = { ok: true, error: null, blocked: false, moved: null, bytes: 0, syncedRev: null };
const STORE_WARN_BYTES = 3 * 1024 * 1024;
let saveTimer = null, saveDirty = false;
let BANK_ERR = null;

function clearViewerState() {
  VIEW.sessions = []; VIEW.rendered.clear();
  if ($('#vList')) $('#vList').innerHTML = '';
  if ($('#vCompare')) $('#vCompare').innerHTML = '';
  if ($('#vState')) $('#vState').textContent = '';
  if ($('#vReport')) $('#vReport').disabled = true;
  if ($('#vCsvRuns')) $('#vCsvRuns').disabled = true;
  if ($('#vCsvTrials')) $('#vCsvTrials').disabled = true;
}
function clearEndState(keepActive = null) {
  if (SHOWN && SHOWN !== keepActive) {
    SHOWN = null;
    if ($('#endWho')) $('#endWho').textContent = '';
    if ($('#endTable')) $('#endTable').innerHTML = '';
    if ($('#endChart')) $('#endChart').innerHTML = '';
    if ($('#endNotes')) $('#endNotes').innerHTML = '';
    if ($('#againBox')) $('#againBox').hidden = true;
    if ($('#sendState')) $('#sendState').textContent = '';
    if ($('#pgEnd')?.classList.contains('on')) showPage('pgHome', { noScroll: true, noFocus: true });
  }
  if (JUST && JUST !== keepActive) JUST = null;
}
function applyExternalWipe() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  saveDirty = false;
  const act = S?.session || null;
  DB.sessions = act ? [act] : [];
  DB.decisions = [];
  DB.rev = null;
  STORE.syncedRev = null;
  STORE.bytes = 0;
  clearEndState(act);
  clearViewerState();
  if (typeof renderHome === 'function') renderHome();
}
function loadStore() {
  let raw = null;
  try { raw = localStorage.getItem(STORE_KEY); } catch (e) { STORE.ok = false; STORE.error = String(e && e.name || e); return; }
  if (!raw) { STORE.syncedRev = null; STORE.bytes = 0; return; }
  STORE.bytes = raw.length * 2;
  try {
    const o = JSON.parse(raw);
    if (!o || !Array.isArray(o.sessions)) throw new Error('형식이 다름');
    const rev = typeof o.rev === 'string' && o.rev ? o.rev : 'legacy';
    DB = { ...DB, ...o, formatVersion: FORMAT_VERSION, rev, sessions: o.sessions, decisions: Array.isArray(o.decisions) ? o.decisions : [] };
    STORE.syncedRev = rev;
  } catch {
    const k = STORE_KEY + '.unreadable.' + Date.now();
    try { localStorage.setItem(k, raw); STORE.moved = k; } catch { STORE.blocked = true; }
    STORE.error = '전에 저장된 기록을 읽지 못했습니다';
  }
}
function adoptStoredSessions(stored) {
  const act = S?.session || null, mine = new Map(DB.sessions.map(x => [x.id, x]));
  const list = stored.map(x => {
    if (act && x.id === act.id) return act;
    const m = mine.get(x.id);
    return m && String(m.updated || '') >= String(x.updated || '') ? m : x;
  });
  if (act && !list.includes(act)) list.push(act);
  DB.sessions = list;
  const now = o => (o && list.find(x => x.id === o.id)) || o;
  SHOWN = now(SHOWN); JUST = now(JUST);
}
function saveStore() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  saveDirty = false;
  if (STORE.blocked) return false;
  try {
    let curRaw = null;
    try { curRaw = localStorage.getItem(STORE_KEY); } catch { }
    if (STORE.syncedRev !== null && curRaw === null) {
      applyExternalWipe();
      if (!DB.sessions.length && !DB.decisions.length) return true;
    } else if (curRaw !== null) {
      try {
        const cur = JSON.parse(curRaw);
        const curRev = cur && typeof cur.rev === 'string' && cur.rev ? cur.rev : 'legacy';
        if (cur && Array.isArray(cur.sessions) && curRev !== STORE.syncedRev) {
          adoptStoredSessions(cur.sessions);
          const dById = new Map((Array.isArray(cur.decisions) ? cur.decisions : []).map(d => [d.id, d]));
          for (const ld of DB.decisions) if (ld && ld.id && !dById.has(ld.id)) dById.set(ld.id, ld);
          DB.decisions = [...dById.values()];
        }
      } catch { }
    }
    DB.rev = uid();
    const raw = JSON.stringify(DB);
    const wasHigh = STORE.bytes >= STORE_WARN_BYTES;
    localStorage.setItem(STORE_KEY, raw);
    STORE.syncedRev = DB.rev;
    STORE.bytes = raw.length * 2;
    if (!STORE.ok || (!wasHigh && STORE.bytes >= STORE_WARN_BYTES)) { STORE.ok = true; STORE.error = null; renderEnvWarn(); }
    return true;
  } catch (e) { STORE.ok = false; STORE.error = String(e && e.name || e); renderEnvWarn(); return false; }
}
function handleStorageEvent(e) {
  if (e && e.key !== null && e.key !== STORE_KEY) return;
  if (!e || e.newValue === null) { applyExternalWipe(); return; }
  try {
    const o = JSON.parse(e.newValue);
    if (!o || !Array.isArray(o.sessions)) return;
    const rev = typeof o.rev === 'string' && o.rev ? o.rev : 'legacy';
    const act = S?.session || null;
    adoptStoredSessions(o.sessions);
    DB = { ...DB, ...o, formatVersion: FORMAT_VERSION, rev, sessions: DB.sessions, decisions: Array.isArray(o.decisions) ? o.decisions : [] };
    STORE.syncedRev = rev;
    STORE.bytes = e.newValue.length * 2;
    if (SHOWN && !DB.sessions.some(x => x.id === SHOWN.id)) clearEndState(act);
    if (typeof renderHome === 'function') renderHome();
  } catch { }
}
window.addEventListener('storage', handleStorageEvent);
function scheduleSave(ms = 150) {
  saveDirty = true;
  if (saveTimer) return;
  saveTimer = setTimeout(() => { saveTimer = null; if (saveDirty) saveStore(); }, ms);
}
function flushSave() { if (saveDirty) saveStore(); }
function closeOrphans() {
  let n = 0;
  for (const s of DB.sessions) {
    if (s.end || s.paused) continue;
    const last = Date.parse(s.updated || s.start || '') || 0;
    if (Date.now() - last < 120000) continue;
    if (s.current) {
      s.events.push({ t: iso(), s: null, type: 'run-abandoned', stopVia: 'page-closed', ...s.current });
      s.current = null;
    }
    s.end = s.updated || s.start;
    s.endReason = '화면이 닫힘 (다음에 열었을 때 발견)';
    s.closedFoundAt = iso();
    n++;
  }
  if (n) saveStore();
  return n;
}
function logDecision(what, answer, detail = {}) { DB.decisions.push({ id: uid(), at: iso(), what, answer, ...detail }); saveStore(); }

/* ───────────── 프로그램 파일 확인 (build) ───────────── */
let BUILD_LOAD = null;
let CONFIG_SHA = null;
function assetUrl(f, mode) {
  if (f === 'index.html') {
    if (mode === 'force-cache') return (location.origin && location.origin !== 'null' ? location.origin : '') + (location.pathname || 'index.html');
    return 'index.html';
  }
  const el = $$('script, link').find(x => String(x.getAttribute('src') || x.getAttribute('href') || '').split('?')[0] === f);
  return el ? (el.getAttribute('src') || el.getAttribute('href')) : f;
}
const BUILD_FETCH_TIMEOUT_MS = 5000;
function withFetchTimeout(fn, ms = BUILD_FETCH_TIMEOUT_MS) {
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  let tid = null;
  const tP = new Promise((_, rej) => {
    tid = setTimeout(() => { try { if (ac) ac.abort(); } catch { } rej(new Error('timeout')); }, ms);
  });
  const work = Promise.resolve().then(() => fn(ac ? ac.signal : undefined));
  work.catch(() => { });
  return Promise.race([work, tP]).finally(() => { if (tid) clearTimeout(tid); });
}
async function computeBuild(mode = 'no-store') {
  try {
    if (location.protocol === 'file:') return { ok: false, error: 'file', mode };
    if (!(window.crypto && crypto.subtle)) return { ok: false, error: 'no-subtle', mode };
    const fetchOpt = (c, signal) => (signal ? { cache: c, credentials: 'omit', referrerPolicy: 'no-referrer', signal } : { cache: c, credentials: 'omit', referrerPolicy: 'no-referrer' });
    const recP = withFetchTimeout(async signal => {
      const r = await fetch('검증_통과.json', fetchOpt('no-store', signal));
      return r.ok ? { rec: await r.json(), err: null } : { rec: null, err: 'http ' + r.status };
    }).catch(e => ({ rec: null, err: String(e && e.message || e) }));
    const fileRes = await Promise.all(APP_FILES.map(async f => withFetchTimeout(async signal => {
      const r = await fetch(assetUrl(f, mode), fetchOpt(mode, signal));
      if (!r.ok) return { f, err: `${f}: ${r.status}` };
      const buf = await r.arrayBuffer();
      const sha = await sha256Hex(buf);
      const ver = f === 'js/app.js' ? (/const APP_VERSION = '([^']+)'/.exec(new TextDecoder().decode(buf)) || [])[1] || null : null;
      return { f, sha, ver, err: null };
    })));
    const bad = fileRes.find(x => x.err);
    if (bad) return { ok: false, error: bad.err, mode };
    const files = {};
    let version = null;
    for (const x of fileRes) {
      files[x.f] = x.sha;
      if (x.f === 'js/app.js') version = x.ver;
    }
    const [whole, recOut] = await Promise.all([
      sha256Hex(new TextEncoder().encode(Object.keys(files).sort().map(k => `${k}:${files[k]}\n`).join(''))),
      recP,
    ]);
    const verified = recOut.rec ? verifyBuild(recOut.rec, whole, files) : { status: 'no-record', error: recOut.err };
    return { ok: true, buildSha256: whole, files, version, verified, passRec: recOut.rec, at: iso(), mode };
  } catch (e) { return { ok: false, error: String(e && e.message || e), mode }; }
}
function verifyBuild(rec, whole, files) {
  const hist = (rec.history || []).filter(x => x && x.buildSha256), hit = hist.find(x => x.buildSha256 === whole);
  if (hit) return { status: 'pass', at: hit.at || null, appVersion: hit.appVersion || null };
  const lf = rec.last && rec.last.ok && rec.last.files;
  const differ = lf ? APP_FILES.filter(f => lf[f] !== files[f]) : APP_FILES.slice();
  if (lf && differ.length === 1 && differ[0] === 'index.html') return { status: 'pass-code', at: rec.last.at || null, appVersion: rec.last.appVersion || null, differ };
  return { status: 'not-checked', differ, lastPass: hist.length ? hist[hist.length - 1].buildSha256 : null };
}
const VERIFIED_TXT = { pass: '검산 통과 코드', 'pass-code': '검산 통과 코드 (index.html 만 다름 — 오는 길에 바뀐 것으로 보임)', 'not-checked': '검산 기록과 다른 코드', 'no-record': '검산 기록을 못 읽음' };
const VERIFIED_TXT_EN = { pass: 'Verified code', 'pass-code': 'Verified code (only index.html differed — likely modified in transit)', 'not-checked': 'Code differs from verification record', 'no-record': 'Verification record unavailable' };
const verifiedText = vs => (LANG === 'en' ? VERIFIED_TXT_EN[vs] : VERIFIED_TXT[vs]) || '';
const STALE_MSG = '프로그램이 새 버전으로 업데이트되었습니다.\n화면을 새로고침한 뒤 다시 시작해 주세요.';
const STALE_MSG_EN = 'A new version of this app is available.\nPlease refresh the page and start again.';

/* ───────────── 소리 · 연결 유지 신호(18 Hz / 무음 MP3) · 청력 안전장치 ───────────── */
const KEEP_HZ = 18;
const KEEP_DBFS = -45;
const KEEP_TOL_DB = 1.5;
const KEEP_WARMUP_MS = 3000;
const SAFETY_SOFT_START_S = 1.5, SAFETY_DEMO_FADE_S = 0.15, SAFETY_PEAK_CEIL = 0.99, SAFETY_LIMITER_DB = -1;
let ctx = null, master = null, limiter = null, live = [], mon = null, AUDIO_ERR = null;
let silenceData = null;
let keep = null;
let keepMode = (LINK.keep && LINK.keep !== 'off') ? LINK.keep : PROTOCOL.delivery.keepalive_default;
let keepUserOff = LINK.keep === 'off';
let keepMuted = false;
const wins = [];

function sanitizeAudioBuffer(data) {
  let bad = false, peak = 0;
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    if (!Number.isFinite(v)) { bad = true; continue; }
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }
  if (!bad && peak <= SAFETY_PEAK_CEIL) return data;
  const out = new Float32Array(data.length);
  const scale = peak > SAFETY_PEAK_CEIL ? SAFETY_PEAK_CEIL / peak : 1;
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    out[i] = Number.isFinite(v) ? v * scale : 0;
  }
  return out;
}
const keepKindOf = m => (m === 'tone18all' || m === 'silence_loop') ? m : null;
const effectiveKeepMode = () => keepUserOff ? 'off' : keepMode;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('이 브라우저는 소리를 만들 수 없습니다 (AudioContext 없음)');
    try { ctx = new AC({ sampleRate: Bank.FS, latencyHint: 'interactive' }); } catch {
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch { ctx = new AC(); }
    }
    master = ctx.createGain();
    try {
      if (typeof ctx.createDynamicsCompressor === 'function') {
        limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = SAFETY_LIMITER_DB; limiter.knee.value = 0; limiter.ratio.value = 20;
        limiter.attack.value = 0.001; limiter.release.value = 0.05;
        master.connect(limiter); limiter.connect(ctx.destination);
      } else { limiter = null; master.connect(ctx.destination); }
    } catch { limiter = null; master.connect(ctx.destination); }
    try { mon = ctx.createAnalyser(); mon.fftSize = 32768; master.connect(mon); } catch { mon = null; }
    ctx.onstatechange = () => { try { keepMonTick(); } catch { } };
  }
  if (ctx.state !== 'running') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => { }); } catch { } }
  return ctx;
}
function audioOk() {
  try { audio(); return true; }
  catch (e) { AUDIO_ERR = String(e && e.message || e); renderEnvWarn(); alert(tx('이 브라우저에서는 소리를 재생할 수 없습니다. 최신 버전의 크롬·엣지·사파리로 열어 주세요.', 'This browser cannot play sound. Please open in the latest Chrome, Edge, or Safari.')); return false; }
}
const AUDIO_RESUME_TIMEOUT_MS = 1500;
async function ensureAudioRunning() {
  if (!audioOk()) return false;
  if (ctx.state === 'running') return true;
  let tid = null;
  try {
    const p = ctx.resume();
    if (p && typeof p.then === 'function') await Promise.race([p, new Promise(r => { tid = setTimeout(r, AUDIO_RESUME_TIMEOUT_MS); })]);
  } catch { } finally { if (tid) clearTimeout(tid); }
  return !!(ctx && ctx.state === 'running');
}
async function ensureSilenceLoaded() {
  if (silenceData) return silenceData;
  try {
    const e = await Bank.get('silence_30s.mp3');
    if (e && e.data) silenceData = sanitizeAudioBuffer(e.data);
  } catch { }
  return silenceData;
}
function keepStart(when) {
  const kind = keepKindOf(keepMode);
  if (when === undefined) keepMuted = false;
  if (!kind || keepUserOff) return;
  if (when === undefined && keep && ctx && keep.kind === kind && keep.from <= ctx.currentTime + 0.005) return;
  if (keep) { try { keep.node.stop(0); } catch { } keep = null; }
  if (!ctx) return;
  const t = Math.max(when ?? 0, ctx.currentTime);
  const wall = new Date(Date.now() + (t - ctx.currentTime) * 1000).toISOString();
  const perf = performance.now() + (t - ctx.currentTime) * 1000;
  if (kind === 'tone18all') {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = KEEP_HZ;
    g.gain.value = 10 ** (KEEP_DBFS / 20);
    o.connect(g); g.connect(master); o.start(t);
    keep = { node: o, gain: g, kind, from: t, wall, perf };
  } else if (kind === 'silence_loop') {
    if (!silenceData) {
      ensureSilenceLoaded().then(d => { if (d && !keepUserOff && keepMode === 'silence_loop' && !keepMuted && !keep) keepStart(); });
      return;
    }
    const s = ctx.createBufferSource();
    const b = ctx.createBuffer(1, silenceData.length, Bank.FS);
    b.copyToChannel(silenceData, 0);
    s.buffer = b; s.loop = true; s.connect(master); s.start(t);
    keep = { node: s, kind, from: t, wall, perf };
  }
  if (when === undefined && keep) {
    if (!KEEPMON.firstKeepAt) KEEPMON.firstKeepAt = wall;
    if (KEEPMON.keepWarmSince === null) KEEPMON.keepWarmSince = perf;
    renderKeepUi();
  }
}
function keepStop(when) {
  if (keep) { try { keep.node.stop(when === undefined ? 0 : Math.max(when, ctx.currentTime)); } catch { } keep = null; }
  if (when === undefined) { KEEPMON.keepWarmSince = null; renderKeepUi(); }
}
const keepState = () => keep ? { kind: keep.kind, since: keep.from, wall: keep.wall, mode: keepMode, duringTrials: keepMode === 'tone18all', hz: keep.kind === 'tone18all' ? KEEP_HZ : null, dbfs: keep.kind === 'tone18all' ? KEEP_DBFS : null } : null;
function keepUnmute(how) {
  if (!keepMuted) return;
  if (ctx && !keepUserOff) keepStart();
  keepMuted = false;
  logEv('safety-unmute', { how, keepalive: effectiveKeepMode(), keepOn: !!keep, warmupMs: keepWarmupRemainMs() });
}
function keepWarmupRemainMs() {
  if (keepUserOff || !keepKindOf(keepMode) || KEEPMON.keepWarmSince === null) return 0;
  return Math.max(0, Math.round(KEEP_WARMUP_MS - (performance.now() - KEEPMON.keepWarmSince)));
}
function play(data, when, opt = {}) {
  const safe = opt.sanitized ? data : sanitizeAudioBuffer(data);
  const bufFs = opt.fs || ctx.sampleRate;
  const b = ctx.createBuffer(1, safe.length, bufFs);
  b.copyToChannel(safe, 0);
  const s = ctx.createBufferSource(); s.buffer = b;
  const durS = safe.length / bufFs;
  const fade = opt.fadeInS > 0 ? Math.min(opt.fadeInS, durS) : 0;
  if (fade > 0) {
    const fg = ctx.createGain();
    if (fg.gain && typeof fg.gain.setValueAtTime === 'function' && typeof fg.gain.linearRampToValueAtTime === 'function') {
      fg.gain.setValueAtTime(0.001, when);
      fg.gain.linearRampToValueAtTime(1, when + fade);
    }
    s.connect(fg); fg.connect(master);
  } else s.connect(master);
  s.start(when);
  const tEnd = when + durS;
  wins.push({ t0: when, tEnd }); if (wins.length > 50) wins.shift();
  // silence_loop 는 시행 버퍼 동안 멈추고 끝에서 재개(겹치지 않게) · tone18all 은 계속 유지
  if (keepMode === 'silence_loop' && !keepUserOff && !opt.noKeepSwitch) { keepStop(when); keepStart(tEnd); }
  live.push(s); s.onended = () => { live = live.filter(x => x !== s); };
  return { node: s, tEnd, durS };
}
function stopAll() {
  for (const s of live) { try { s.stop(); } catch { } } live = [];
  if (ctx) for (const w of wins) if (w.tEnd > ctx.currentTime) w.tEnd = Math.max(w.t0, ctx.currentTime);
}
// [1.0 s 무음][A][1.0 s 무음][X][1.0 s 무음][B] 를 표본 단위로 정확하게 한 버퍼로 합성 (44.1 kHz)
function buildTrialBuffer(datas, leadS, isiS, fs = Bank.FS) {
  const lead = Math.round(leadS * fs), gap = Math.round(isiS * fs);
  const len = lead + datas.reduce((s, d) => s + d.length, 0) + gap * (datas.length - 1);
  const buf = new Float32Array(len);
  const on = [], off = [];
  let pos = lead;
  datas.forEach((d, i) => {
    buf.set(d, pos);
    on.push(pos);
    off.push(pos + d.length);
    pos += d.length + (i < datas.length - 1 ? gap : 0);
  });
  return { buf, on, off, fs, lead, gap };
}
// 네 번 소리 점검용 삑 하나 (1 kHz 1·2·3·4배음, 120 ms, 올림 코사인 20 ms, RMS −24 dBFS)
function onsetBeep(sr, dur = 120) {
  const n = Math.round(dur / 1000 * sr), x = new Float32Array(n);
  for (let h = 1; h <= 4; h++) { const w = 2 * Math.PI * 1000 * h / sr; for (let i = 0; i < n; i++) x[i] += (1 / h) * Math.sin(w * i); }
  const up = Math.round(0.02 * sr), dn = Math.round(Math.min(0.02, dur / 4000) * sr);
  for (let i = 0; i < up && i < n; i++) x[i] *= 0.5 * (1 - Math.cos(Math.PI * i / up));
  for (let i = 0; i < dn && i < n; i++) x[n - 1 - i] *= 0.5 * (1 - Math.cos(Math.PI * i / dn));
  let ss = 0, pk = 0; for (let i = 0; i < n; i++) { ss += x[i] * x[i]; pk = Math.max(pk, Math.abs(x[i])); }
  let g = 10 ** (-24 / 20) / (Math.sqrt(ss / n) || 1); if (pk * g > 0.89) g = 0.89 / pk;
  for (let i = 0; i < n; i++) x[i] *= g;
  return x;
}
function fourBeeps(sr) {
  const b = onsetBeep(sr), pre = Math.round(0.03 * sr), gap = Math.round(0.13 * sr);
  const x = new Float32Array(pre + 4 * (b.length + gap));
  for (let k = 0, o = pre; k < 4; k++, o += b.length + gap) x.set(b, o);
  return x;
}
function heardTime() {
  try {
    const ts = ctx.getOutputTimestamp && ctx.getOutputTimestamp();
    if (ts && ts.contextTime > 0 && ts.performanceTime > 0) return ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
  } catch { }
  return ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0);
}
function audioEnv() {
  if (!ctx) return null;
  return {
    sampleRate: ctx.sampleRate,
    stimRate: Bank.FS,
    baseLatencyMs: ctx.baseLatency !== undefined ? +(ctx.baseLatency * 1000).toFixed(1) : null,
    outputLatencyMs: ctx.outputLatency !== undefined ? +(ctx.outputLatency * 1000).toFixed(1) : null,
    state: ctx.state,
    keepalive: effectiveKeepMode(),
    safety: { limiter: !!limiter, limiterThresholdDb: limiter ? SAFETY_LIMITER_DB : null, softStartS: SAFETY_SOFT_START_S, peakGuard: SAFETY_PEAK_CEIL },
  };
}
function systemEnv() {
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { }
  return {
    app: APP_VERSION,
    ua: navigator.userAgent,
    platform: navigator.userAgentData?.platform || navigator.platform || '',
    lang: navigator.language,
    uiLang: LANG,
    tz,
    cores: navigator.hardwareConcurrency || null,
    touch: navigator.maxTouchPoints || 0,
    screen: `${screen.width}x${screen.height}@${devicePixelRatio}`,
    window: `${innerWidth}x${innerHeight}`,
    origin: location.protocol === 'file:' ? 'file' : location.origin,
    secure: isSecureOrigin(),
  };
}

/* ───────────── 실제 출력 18 Hz · 연속성 감시 (1초마다) ───────────── */
let mbuf = null, mcos = null, msin = null, mwin = null, mws = 0, mfs = 0, mlast = null;
function monitor(needSignal = true) {
  if (!ctx || !mon) return null;
  const N = mon.fftSize, fs = ctx.sampleRate;
  let rms = 0, db18 = null;
  if (needSignal) {
    if (!mbuf || mbuf.length !== N || mfs !== fs) {
      mbuf = new Float32Array(N); mcos = new Float32Array(N); msin = new Float32Array(N); mwin = new Float32Array(N); mws = 0; mfs = fs;
      const w = 2 * Math.PI * KEEP_HZ / fs;
      for (let n = 0; n < N; n++) { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * n / (N - 1)); mwin[n] = h; mws += h; mcos[n] = Math.cos(w * n); msin[n] = Math.sin(w * n); }
    }
    mon.getFloatTimeDomainData(mbuf);
    let re = 0, im = 0, ss = 0;
    for (let n = 0; n < N; n++) { const x = mbuf[n], v = x * mwin[n]; re += v * mcos[n]; im += v * msin[n]; ss += x * x; }
    const amp = 2 * Math.hypot(re, im) / mws;
    rms = Math.sqrt(ss / N);
    db18 = amp > 1e-7 ? +(20 * Math.log10(amp)).toFixed(2) : null;
  }
  const now = ctx.currentTime, perf = performance.now(), winS = N / fs;
  const rate = mlast && perf - mlast.perf > 200 ? (now - mlast.ctx) / ((perf - mlast.perf) / 1000) : null;
  mlast = { ctx: now, perf };
  return {
    db18,
    rmsDb: needSignal && rms > 1e-7 ? +(20 * Math.log10(rms)).toFixed(2) : null,
    state: ctx.state,
    rate: rate === null ? null : +rate.toFixed(4),
    winS,
    inBuffer: wins.some(b => b.t0 < now && b.tEnd > now - winS),
    keep: keepState(),
    perf,
  };
}
const KEEPMON = {
  page: uid(), since: null, polls: 0, ok: 0, buffer: 0, off: 0, gaps: [], open: null,
  last: null, lastOkAt: null, lastOkPerf: null, firstKeepAt: null, keepWarmSince: null, db18Min: null, db18Max: null,
};
const KEEP_RATE_TOL = 0.05;
const keepMonSnap = () => ({
  page: KEEPMON.page, since: KEEPMON.since, polls: KEEPMON.polls, ok: KEEPMON.ok, buffer: KEEPMON.buffer, off: KEEPMON.off,
  gaps: KEEPMON.gaps.length, open: KEEPMON.open ? { ...KEEPMON.open } : null, lastOkAt: KEEPMON.lastOkAt,
});
function keepMonSince(k0) {
  const same = k0 && k0.page === KEEPMON.page, b = same ? k0 : { polls: 0, ok: 0, buffer: 0, gaps: 0 };
  return {
    mode: effectiveKeepMode(),
    polls: KEEPMON.polls - b.polls,
    ok: KEEPMON.ok - b.ok,
    buffer: KEEPMON.buffer - b.buffer,
    gaps: KEEPMON.gaps.slice(b.gaps),
    openAtEnd: KEEPMON.open ? { ...KEEPMON.open } : null,
    lastOkAt: KEEPMON.lastOkAt,
    lastDb18: KEEPMON.last?.db18 ?? null,
    db18Min: KEEPMON.db18Min,
    db18Max: KEEPMON.db18Max,
    spansReload: !same,
  };
}
function keepMonTick() {
  const exp = (S || ONSET.running) ? (keepMuted ? 'off' : effectiveKeepMode()) : null;
  const needSig = exp === 'tone18all';
  const m = monitor(needSig);
  if (!m) return null;
  let cls, why = null;
  if (!exp) cls = 'off';
  else if (m.state !== 'running') { cls = 'gap'; why = `오디오가 ${m.state}`; }
  else if (m.rate !== null && Math.abs(m.rate - 1) > KEEP_RATE_TOL) { cls = 'gap'; why = `오디오 시계 ${m.rate} (실제 시간과 다름)`; }
  else if (needSig) {
    if (m.db18 !== null && Math.abs(m.db18 - KEEP_DBFS) <= KEEP_TOL_DB) cls = 'ok';
    else if (keep && (ctx.currentTime - keep.from) < m.winS + 0.05 && (m.db18 === null || m.db18 < KEEP_DBFS)) cls = 'buffer';
    else { cls = 'gap'; why = m.db18 === null ? '출력에 18 Hz 없음' : `출력 18 Hz 크기 ${m.db18} dBFS`; }
  } else if (m.inBuffer) cls = 'buffer';
  else cls = 'ok';
  const at = iso();
  KEEPMON.polls++;
  if (cls !== 'gap') KEEPMON[cls]++;
  if (m.db18 !== null) {
    KEEPMON.db18Min = KEEPMON.db18Min === null ? m.db18 : Math.min(KEEPMON.db18Min, m.db18);
    KEEPMON.db18Max = KEEPMON.db18Max === null ? m.db18 : Math.max(KEEPMON.db18Max, m.db18);
  }
  if (cls === 'ok') { KEEPMON.lastOkAt = at; KEEPMON.lastOkPerf = m.perf; if (!KEEPMON.since) KEEPMON.since = at; }
  KEEPMON.last = { at, cls, why, db18: m.db18, rmsDb: m.rmsDb, rate: m.rate, state: m.state, mode: exp || effectiveKeepMode() };
  if (cls === 'gap') {
    if (!KEEPMON.open) {
      KEEPMON.open = { from: at, why, state: m.state, rate: m.rate, db18: m.db18, mode: exp, run: S?.cur ? S.idx + 1 : null, n: 0 };
      logEv('keep-gap-start', { ...KEEPMON.open });
    }
    KEEPMON.open.n++;
  } else if (KEEPMON.open) {
    const g = { ...KEEPMON.open, to: at, durS: +((Date.parse(at) - Date.parse(KEEPMON.open.from)) / 1000).toFixed(1), endedBy: cls };
    KEEPMON.gaps.push(g); KEEPMON.open = null;
    logEv('keep-gap-end', g);
  }
  return KEEPMON.last;
}
const KEEPMON_TIMER = setInterval(() => { if (!S && !ONSET.running && !KEEPMON.open) return; try { keepMonTick(); } catch (e) { console.error(e); } }, 1000);

/* ───────────── 화면 꺼짐 방지 (Screen Wake Lock) ───────────── */
let wake = null;
async function wakeOn() {
  try {
    if (!('wakeLock' in navigator) || wake || document.visibilityState !== 'visible') return;
    wake = await navigator.wakeLock.request('screen');
    logEv('wake-on');
    wake.addEventListener('release', () => { wake = null; logEv('wake-released'); });
  } catch (e) { logEv('wake-fail', { why: String(e && e.name || e) }); }
}
function wakeOff() { try { if (wake) wake.release(); } catch { } wake = null; }

/* ───────────── 화면 전환 · 환경 경고 ───────────── */
function showPage(id, opt = {}) {
  $$('.page').forEach(p => p.classList.toggle('on', p.id === id));
  if (!opt.noScroll) { try { window.scrollTo(0, 0); } catch { } }
  if (!opt.noFocus) {
    const pg = $('#' + id), hd = pg && (pg.querySelector('h2') || pg.querySelector('.ttl'));
    if (hd) { try { hd.setAttribute('tabindex', '-1'); hd.focus({ preventScroll: true }); } catch { } }
  }
}
function renderEnvWarn() {
  const m = [];
  const inApp = inAppBrowser();
  if (inApp) m.push(tx(`${inApp} 앱 내 브라우저에서는 결과 파일 저장이 되지 않을 수 있습니다. 메뉴에서 Safari(아이폰)나 Chrome(안드로이드)으로 열어 주세요.`, `Opening inside ${inApp} may block saving result files. Please open this link in Safari (iPhone) or Chrome (Android).`));
  if (isInsecureHttp()) m.push(tx('보안 연결(HTTPS)이 아닙니다. 주소가 https:// 로 시작하는지 확인해 주세요.', 'This connection is not HTTPS. Please make sure the address starts with https://.'));
  if (location.protocol === 'file:') m.push(tx('파일(file://)로 직접 열면 브라우저 보안 정책으로 음원 파일을 읽지 못합니다. 웹 주소(HTTPS) 또는 로컬 웹 서버(python3 -m http.server)로 열어 주세요.', 'Opening directly from file:// blocks fetching audio stimuli. Please open via HTTPS or a local web server (python3 -m http.server).'));
  if (AUDIO_ERR) m.push(tx('이 브라우저에서는 소리를 재생할 수 없습니다. 최신 버전의 크롬·엣지·사파리로 열어 주세요.', 'This browser cannot play sound. Please open in the latest Chrome, Edge, or Safari.'));
  if (BANK_ERR) m.push(tx(`STRIPES 음원 목록을 읽지 못했습니다: ${BANK_ERR}`, `Could not load STRIPES audio manifest: ${BANK_ERR}`));
  if (STORE.blocked || !STORE.ok) m.push(tx('이 브라우저는 결과를 저장하지 못합니다. 검사가 끝나면 반드시 ‘결과 파일 저장’을 눌러 주세요.', 'This browser cannot save records locally. Please be sure to tap “Save result file” when done.'));
  if (STORE.error && STORE.moved) m.push(tx('이전에 저장된 기록 하나를 읽지 못해 따로 보관했습니다.', 'An earlier saved record could not be read and was kept separately.'));
  if (STORE.bytes >= STORE_WARN_BYTES) m.push(tx('이 브라우저에 저장된 검사 기록이 많습니다. 먼저 ‘모두 파일로 저장’으로 백업해 주세요.', 'Many test records are stored in this browser. Please back them up using “Save all to file”.'));
  if (LINK.planRaw && !LINK.plan) m.push(tx('링크에 적힌 검사 구성을 읽지 못해 기본 구성으로 진행합니다.', 'Could not read the test plan in the link; using the default plan.'));
  if (LINK.allowClockDrift) m.push(tx('시험용 모드(allowClockDrift=1): 출력 시계 점검이 꺼져 있어 이 회기는 절차 어긋남으로 기록됩니다.', 'Test mode (allowClockDrift=1): audio clock check disabled; runs will be marked protocol_deviation.'));
  const el = $('#envWarn'); if (!el) return;
  el.hidden = !m.length; el.innerHTML = m.map(esc).join('<br>');
}

/* ── 처음 화면 ── */
function selectedPlan() {
  const v = $('#infoPlan')?.value || LINK.plan || 'p8';
  return planById(v);
}
const isTrainingIncluded = () => !!($('#includeTraining')?.checked);
function syncTrainingUi() {
  const inc = isTrainingIncluded();
  const os = $('#onsetSkip');
  if (os) os.textContent = inc ? tx('건너뛰고 연습 시작', 'Skip to practice') : tx('건너뛰고 바로 본 검사 시작', 'Skip & start main test');
  const ob = $('#onsetStart');
  if (ob) ob.textContent = inc ? tx('연습 시작하기', 'Start practice') : tx('본 검사 시작하기', 'Start main test');
  const op = $('#onsetStartPractice');
  if (op) op.hidden = inc;
  renderPlanInfo();
}
function renderPlanInfo() {
  const el = $('#planInfo'); if (!el) return;
  const p = selectedPlan();
  const trTxt = isTrainingIncluded()
    ? tx('연습 1회 먼저 포함', 'Practice included first')
    : tx('연습 없이 바로 본 검사', 'Direct main test (no practice)');
  const man = Bank.manifest();
  const bankTxt = man
    ? tx(`음원 준비됨 (${man.summary?.nStripes || 3800}개 · C1 webSTRIPES)`, `Audio ready (${man.summary?.nStripes || 3800} files · C1 webSTRIPES)`)
    : BANK_ERR ? tx('음원 목록 읽기 실패', 'Audio manifest error') : tx('음원 목록 확인 중...', 'Checking audio bank...');
  el.textContent = `${tx('검사 구성', 'Plan')}: ${planLabel(p)} · ${trTxt} · ${bankTxt}`;
}
function pausedIdxOf(s) {
  if (!s || !Array.isArray(s.plan) || !s.plan.length) return 0;
  const raw = Number.isInteger(s.resumeIdx) ? s.resumeIdx : (s.runs || []).length;
  return Math.max(0, Math.min(raw, s.plan.length));
}
function isResumable(s) {
  return !!(s && s.paused && !s.end && Array.isArray(s.plan) && pausedIdxOf(s) < s.plan.length);
}
function runCountLabel(s) {
  const ad = (s.runs || []).filter(r => r.kind === 'adaptive');
  const gt = (s.runs || []).find(r => r.kind === 'gate');
  if (ad.length) return tx(`측정 ${ad.length}회`, `${ad.length} run(s)`);
  if (gt && gt.result?.fallback) return tx(`고정 30회 (${Math.round(gt.result.fallback.pct ?? 0)}%)`, `Fixed 30 (${Math.round(gt.result.fallback.pct ?? 0)}%)`);
  return tx(`단계 ${(s.runs || []).length}개`, `${(s.runs || []).length} stage(s)`);
}
function renderHome() {
  const resumable = DB.sessions.filter(isResumable).slice().sort((a, b) => String(b.pausedAt || b.updated || b.start).localeCompare(String(a.pausedAt || a.updated || a.start)));
  if ($('#homeResume')) {
    $('#homeResume').hidden = !resumable.length;
    $('#homeResumeList').innerHTML = resumable.map(s => {
      const done = pausedIdxOf(s), total = s.plan.length, left = total - done;
      return `<div class="row wrap gap saved">
        <span>${esc(localTime(s.pausedAt || s.updated || s.start))} · ${esc(earName(s.ear))} · ${tx(`${done}/${total} 단계 완료 (남은 ${left}개)`, `${done}/${total} done (${left} left)`)}${s.code ? ' · ' + esc(s.code) : ''}</span>
        <span class="row wrap gap">
          <button class="btn primary small" type="button" data-resume="${esc(s.id)}">${tx('이어서 하기', 'Resume test')}</button>
          <button class="btn small" type="button" data-backup="${esc(s.id)}">${tx('결과 백업', 'Back up file')}</button>
          <button class="btn small" type="button" data-finish-paused="${esc(s.id)}">${tx('여기서 마치기', 'Finish here')}</button>
        </span></div>`;
    }).join('');
  }
  const ss = DB.sessions.filter(s => !isResumable(s) && (s.runs || []).length).slice().sort((a, b) => String(b.start).localeCompare(String(a.start)));
  const noRun = DB.sessions.filter(s => !isResumable(s) && !(s.runs || []).length).length;
  $('#homeSaved').hidden = !(DB.sessions.length || DB.decisions.length || STORE.moved || STORE.blocked);
  $('#homeSavedList').innerHTML = ss.slice(0, 12).map(s => `<div class="row wrap gap saved">
    <span>${esc(localTime(s.start))} · ${esc(earName(s.ear))} · ${esc(runCountLabel(s))}${s.code ? ' · ' + esc(s.code) : ''}</span>
    <button class="btn small" type="button" data-open="${esc(s.id)}">${tx('결과 보기', 'View results')}</button></div>`).join('')
    + (ss.length > 12 ? `<p class="hint">${tx(`이전 검사 ${ss.length - 12}개는 ‘모두 파일로 저장’에 포함되어 있습니다.`, `${ss.length - 12} older sessions are included in “Save all to file”.`)}</p>` : '')
    + (noRun ? `<p class="hint">${tx(`측정을 마치지 못한 검사 기록 ${noRun}개도 이 기기에 남아 있습니다.`, `${noRun} test record(s) without a finished run also remain on this device.`)}</p>` : '');
  renderEnvWarn();
  if (typeof syncStartLockUi === 'function' && STARTING) syncStartLockUi();
}
if ($('#homeResumeList')) $('#homeResumeList').addEventListener('click', e => {
  if (STARTING) return;
  const rId = e.target?.dataset?.resume, bId = e.target?.dataset?.backup, fId = e.target?.dataset?.finishPaused;
  if (rId) { resumeSession(rId); return; }
  if (bId) { const s = DB.sessions.find(x => x.id === bId); if (s) saveFile([s], 'single'); return; }
  if (fId) {
    const s = DB.sessions.find(x => x.id === fId); if (!s || !isResumable(s)) return;
    const left = s.plan.length - pausedIdxOf(s);
    if (!confirm(tx('진행 중인 검사를 여기서 마치고 지금까지의 결과를 볼까요?', 'Finish this saved test here and view the results so far?'))) return;
    s.paused = false; delete s.resumeIdx; s.end = iso(); s.endReason = `중간에 끝냄 (남은 측정 ${left}개)`;
    s.events = Array.isArray(s.events) ? s.events : [];
    s.events.push({ t: iso(), s: null, type: 'session-end', reason: s.endReason, fromPaused: true });
    s.updated = iso();
    saveStore(); renderHome();
    if ((s.runs || []).length) showEnd(s, { offers: false });
  }
});
$('#homeSavedList').addEventListener('click', e => { if (STARTING) return; const id = e.target?.dataset?.open; if (!id) return; const s = DB.sessions.find(x => x.id === id); if (s) showEnd(s, { offers: false }); });
$('#homeSaveAll').onclick = () => { if (STARTING) return; saveFile(DB.sessions.filter(s => (s.runs || []).length || (s.events || []).length), 'all'); };
$('#homeClearAll').onclick = () => {
  if (STARTING) return;
  const msg = tx('이 기기 브라우저에 저장된 검사 기록을 모두 삭제할까요?\n파일로 저장하지 않은 기록은 복구할 수 없습니다.',
    'Delete all saved test records from this browser?\nRecords not saved to a file cannot be recovered.');
  if (!confirm(msg)) return;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  saveDirty = false;
  DB.sessions = []; DB.decisions = []; DB.rev = null;
  STORE.bytes = 0; STORE.syncedRev = null;
  try {
    localStorage.removeItem(STORE_KEY);
    if (STORE.moved) { localStorage.removeItem(STORE.moved); STORE.moved = null; }
    STORE.blocked = false; STORE.ok = true; STORE.error = null;
  } catch (e) { STORE.ok = false; STORE.error = String(e && e.name || e); }
  clearViewerState();
  clearEndState(null);
  resetSetupForm();
  renderHome();
};
$('#goSetup').onclick = () => { if (STARTING) return; PRE.setupAt = PRE.setupAt || iso(); Bank.preloadBasics(); showPage('pgSetup'); renderPlanInfo(); };
$('#goViewer').onclick = () => { if (STARTING) return; showPage('pgViewer'); };
$('#goMethods').onclick = () => { if (STARTING) return; renderMethods(); showPage('pgMethods'); };
$('#mHome').onclick = () => { renderHome(); showPage('pgHome'); };

/* ── 준비 ── */
const PRE = { ear: null, path: null, noise: [], demo: [], volOkAt: null, setupAt: null, keepEvents: [], warmupWaitedMs: 0, onset: null, onsetHistory: [] };
function renderKeepUi() {
  const badge = $('#keepBadge'), btn = $('#keepToggle'), sel = $('#keepModeSel');
  if (sel && sel.value !== keepMode && keepKindOf(keepMode)) sel.value = keepMode;
  if (!badge || !btn) return;
  const modeShort = keepMode === 'silence_loop' ? tx('무음 MP3', 'Silence MP3') : tx('18 Hz', '18 Hz');
  if (keepUserOff || !keepKindOf(keepMode)) {
    badge.className = 'pill off';
    badge.textContent = tx('꺼짐', 'Off');
    btn.textContent = tx('유지 신호 다시 켜기', 'Turn steady signal on');
    btn.setAttribute('aria-pressed', 'false');
  } else if (keep) {
    badge.className = 'pill ok';
    badge.textContent = tx(`켜짐 (${modeShort} 유지 중)`, `On (${modeShort} active)`);
    btn.textContent = tx('유지 신호 끄기', 'Turn steady signal off');
    btn.setAttribute('aria-pressed', 'true');
  } else {
    badge.className = 'pill ok';
    badge.textContent = tx(`소리 재생 시 자동 켜짐 (${modeShort})`, `Turns on with sound (${modeShort})`);
    btn.textContent = tx('유지 신호 끄기', 'Turn steady signal off');
    btn.setAttribute('aria-pressed', 'true');
  }
}
$('#keepToggle').onclick = () => {
  keepUserOff = !keepUserOff;
  if (keepUserOff) {
    keepStop();
    PRE.keepEvents.push({ at: iso(), action: 'user-off', mode: 'off' });
  } else {
    if (audioOk()) keepStart();
    PRE.keepEvents.push({ at: iso(), action: 'user-on', mode: keepMode });
  }
  renderKeepUi();
};
if ($('#keepModeSel')) $('#keepModeSel').addEventListener('change', () => {
  const v = $('#keepModeSel').value;
  if (!keepKindOf(v)) return;
  keepMode = v;
  PRE.keepEvents.push({ at: iso(), action: 'mode-change', mode: v });
  if (v === 'silence_loop') ensureSilenceLoaded();
  if (!keepUserOff && ctx) { keepStop(); keepStart(); }
  renderKeepUi();
});
function pick(groupSel, key) {
  $(groupSel).addEventListener('click', e => {
    const b = e.target.closest ? e.target.closest('.choice') : e.target;
    if (!b || !b.dataset || !b.dataset.v) return;
    PRE[key] = b.dataset.v;
    $$(groupSel + ' .choice').forEach(x => { const on = x.dataset.v === PRE[key]; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    syncSetup();
  });
}
pick('#earPick', 'ear'); pick('#pathPick', 'path');
function syncSetup() {
  const isBt = PRE.path === 'bt';
  $('#btNote').hidden = !isBt;
  if ($('#soundBtNote')) $('#soundBtNote').hidden = !isBt;
  const ready = !!(PRE.ear && PRE.path);
  $('#setupNext').disabled = !ready; $('#setupNeed').hidden = ready;
}
function resetSetupForm() {
  PRE.ear = null; PRE.path = null;
  $$('#earPick .choice, #pathPick .choice').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
  $('#codeIn').value = '';
  $('#infoAge').value = ''; $('#infoYears').value = ''; $('#infoOnset').value = ''; $('#infoMaker').value = '';
  if ($('#infoPlan')) $('#infoPlan').value = LINK.plan || 'p8';
  if ($('#includeTraining')) $('#includeTraining').checked = LINK.practice;
  $('#infoNote').value = ''; $('#moreBox').open = false; $('#notePrivWarn').hidden = true;
  $('#osVol').value = ''; if ($('#volHighWarn')) $('#volHighWarn').hidden = true; $('#volOk').checked = false; $('#soundNext').disabled = true;
  syncSetup();
  syncTrainingUi();
}
$('#setupBack').onclick = () => showPage('pgHome');
$('#setupNext').onclick = () => { if (PRE.ear && PRE.path) { syncSetup(); Bank.preloadBasics(); showPage('pgSound'); } };
if ($('#infoPlan')) $('#infoPlan').addEventListener('change', renderPlanInfo);
if ($('#includeTraining')) $('#includeTraining').addEventListener('change', syncTrainingUi);
const optVal = id => { const v = $(id)?.value; return v === '' || v === undefined ? null : v; };
function checkNotePrivacy() {
  const w = $('#notePrivWarn'); if (!w) return;
  w.hidden = !hasPiiLike($('#infoNote').value);
}
$('#infoNote').addEventListener('input', checkNotePrivacy);
function infoNow() {
  const note = $('#infoNote').value.trim();
  return { age: optVal('#infoAge'), ciYears: optVal('#infoYears'), onset: optVal('#infoOnset'), maker: optVal('#infoMaker'), note: note || null, shown: !!$('#moreBox').open };
}

/* ── 소리 크기 맞추기 (D = 5.0 STRIPES · 1.5 s 점진적 페이드인) ── */
let noiseTimer = null;
function checkOsVolWarn() {
  const w = $('#volHighWarn'); if (!w) return;
  const raw = $('#osVol').value;
  w.hidden = !(raw !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 80);
}
$('#osVol').addEventListener('input', checkOsVolWarn);
$('#noisePlay').onclick = async () => {
  if (!audioOk()) return;
  if (!keepUserOff) keepStart();
  stopAll(); clearTimeout(noiseTimer); noiseTimer = null;
  $('#noiseState').textContent = tx('음원을 준비하고 있습니다...', 'Loading calibration sound...');
  try {
    await Bank.init();
    const names = ['stripes_u_5.0_0.mp3', 'stripes_d_5.0_1.mp3', 'stripes_u_5.0_2.mp3', 'stripes_d_5.0_3.mp3', 'stripes_u_5.0_4.mp3'];
    const entries = await Promise.all(names.map(n => Bank.get(n)));
    if (entries.some(e => !e.decodeOk)) throw new Error(tx('음원 무결성 확인 실패', 'Audio verification failed'));
    const gap = Math.round(0.25 * Bank.FS);
    const totalLen = entries.reduce((s, e) => s + e.data.length, 0) + gap * (entries.length - 1);
    const buf = new Float32Array(totalLen);
    let pos = 0;
    for (let i = 0; i < entries.length; i++) {
      buf.set(entries[i].data, pos);
      pos += entries[i].data.length + (i < entries.length - 1 ? gap : 0);
    }
    const durS = +(totalLen / Bank.FS).toFixed(2);
    play(buf, ctx.currentTime + 0.05, { fs: Bank.FS, fadeInS: SAFETY_SOFT_START_S });
    PRE.noise.push({ at: iso(), assets: names, density: 5.0, durS, rmsDb: entries[0].rmsDb, sampleRate: ctx.sampleRate, softStartS: SAFETY_SOFT_START_S });
    $('#noiseState').textContent = tx(`기준 소리(D=5.0) 재생 중 (약 ${Math.round(durS)}초)`, `Playing calibration sound D=5.0 (~${Math.round(durS)} s)`);
    noiseTimer = setTimeout(() => { noiseTimer = null; $('#noiseState').textContent = ''; }, Math.round(durS * 1000) + 200);
  } catch (e) {
    $('#noiseState').textContent = tx('음원을 불러오지 못했습니다. 연결을 확인해 주세요.', 'Could not load audio. Please check your connection.');
    BANK_ERR = String(e && e.message || e); renderEnvWarn();
  }
};
$('#noiseStop').onclick = () => {
  const wasNoise = noiseTimer !== null;
  stopAll(); clearTimeout(noiseTimer); noiseTimer = null; $('#noiseState').textContent = '';
  if (wasNoise) { const L = PRE.noise[PRE.noise.length - 1]; if (L && !L.stoppedAt) L.stoppedAt = iso(); }
};
async function playDemoDir(up) {
  if (!audioOk()) return;
  if (!keepUserOff) keepStart();
  stopAll(); clearTimeout(noiseTimer); noiseTimer = null; $('#noiseState').textContent = '';
  const name = up ? 'stripes_u_1.1_0.mp3' : 'stripes_d_1.1_0.mp3';
  try {
    await Bank.init();
    const e = await Bank.get(name);
    if (!e.decodeOk) throw new Error('decode failed');
    play(e.data, ctx.currentTime + 0.05, { fs: Bank.FS, fadeInS: SAFETY_DEMO_FADE_S });
    PRE.demo.push({ at: iso(), kind: up ? 'up' : 'down', asset: name, density: 1.1, rmsDb: e.rmsDb, srcSha: e.srcSha, fadeInS: SAFETY_DEMO_FADE_S });
  } catch (err) {
    BANK_ERR = String(err && err.message || err); renderEnvWarn();
  }
}
$('#demoUp').onclick = () => playDemoDir(true);
$('#demoDown').onclick = () => playDemoDir(false);
$('#volOk').addEventListener('change', () => { PRE.volOkAt = $('#volOk').checked ? iso() : null; $('#soundNext').disabled = !$('#volOk').checked; });
$('#soundBack').onclick = () => { stopAll(); clearTimeout(noiseTimer); noiseTimer = null; $('#noiseState').textContent = ''; showPage('pgSetup'); };
$('#soundNext').onclick = () => {
  if (!audioOk()) return;
  stopAll(); clearTimeout(noiseTimer); noiseTimer = null; $('#noiseState').textContent = '';
  if (!keepUserOff) keepStart();
  openOnsetCheck();
};

/* ───────────── 짧은 소리 점검 (네 번 소리 · 앞 무음 3초 × 2회) ───────────── */
const ONSET_GAPS = [3000, 3000];
const ONSET = { running: false, token: 0, idx: 0, phase: 'idle', trials: [], cur: null, timer: null };
function summarizeOnset(trials) {
  const T = trials || [], resp = T.map(t => t.resp), miss = resp.filter(v => v < 4).length;
  const grp = new Map();
  for (const t of T) { const k = t.silenceBeforeMs; if (!grp.has(k)) grp.set(k, []); grp.get(k).push(t); }
  const byGap = [...grp.entries()].sort((a, b) => a[0] - b[0]).map(([gap, a]) => ({
    gap,
    n: a.length,
    meanResp: round2(meanOf(a.map(t => t.resp))),
    miss: round2(a.filter(t => t.resp < 4).length / a.length),
    firstWeak: round2(a.filter(t => t.first === 'yes').length / a.length),
  }));
  const worst = Math.max(0, ...byGap.map(g => Math.max(g.miss, g.firstWeak)));
  const verdict = !T.length ? '건너뜀' : worst >= 0.34 ? '온셋 잘림 의심' : (miss || T.some(t => t.first === 'yes')) ? '가끔 누락' : '정상';
  return { resp, missed: miss, byGap, verdict };
}
function cancelOnsetTimer() {
  ONSET.token++;
  if (ONSET.timer) { clearTimeout(ONSET.timer); ONSET.timer = null; }
  stopAll();
}
function setOnProg(v) {
  const c = Math.max(0, Math.min(1, v));
  $('#onProgBar').style.width = (100 * c).toFixed(1) + '%';
  const w = $('#onProgWrap'); if (w) w.setAttribute('aria-valuenow', String(Math.round(c * 100)));
}
function setOnState(cls, txt) {
  const el = $('#onState'); if (!el) return;
  el.className = 'on-state' + (cls ? ' ' + cls : '');
  el.textContent = txt;
}
function renderOnsetLive() {
  if (!ONSET.running) return;
  const gapMs = ONSET_GAPS[ONSET.idx] ?? ONSET_GAPS[0];
  $('#onTitle').textContent = tx(`소리 점검 ${ONSET.idx + 1} / ${ONSET_GAPS.length}`, `Sound check ${ONSET.idx + 1} / ${ONSET_GAPS.length}`);
  if (ONSET.phase === 'warmup') setOnState('busy', tx('소리가 안정될 때까지 잠시 기다립니다 (3초)...', 'Warming up audio (3 s)...'));
  else if (ONSET.phase === 'waiting') setOnState('busy', tx(`${gapMs / 1000}초 동안 조용히 기다린 뒤 짧은 소리가 나옵니다...`, `Waiting ${gapMs / 1000} s quietly before the beeps...`));
  else if (ONSET.phase === 'playing') setOnState('busy', tx('짧은 소리가 나오는 중입니다...', 'Playing short beeps...'));
  else if (ONSET.phase === 'awaiting') setOnState('ready', tx('들린 대로 선택해 주세요.', 'Please select what you heard.'));
  else if (ONSET.phase === 'suspended') setOnState('busy', tx('오디오가 일시 정지되었습니다. ‘다시 듣기’를 눌러 소리를 다시 재생해 주세요.', 'Audio was paused by the browser. Tap “Replay” to resume and play the beeps.'));
}
function setOnLocked(locked, allowReplay = false) {
  $$('#onCountPick .choice').forEach(b => { b.disabled = locked; });
  $('#onReplay').disabled = locked && !allowReplay;
}
function suspendOnset() {
  if (ONSET.timer) { clearTimeout(ONSET.timer); ONSET.timer = null; }
  stopAll();
  ONSET.phase = 'suspended';
  setOnLocked(true, true);
  renderOnsetLive();
}
function openOnsetCheck() {
  cancelOnsetTimer();
  ONSET.running = true; ONSET.idx = 0; ONSET.trials = []; ONSET.cur = null; ONSET.phase = 'idle';
  $('#onsetTrialCard').hidden = false;
  $('#onsetResCard').hidden = true;
  showPage('pgOnset');
  runOnsetTrial();
}
function playOnsetBeeps(tok, isReplay) {
  if (!isReplay && !ONSET.cur) {
    ONSET.cur = { gapMs: ONSET_GAPS[ONSET.idx], replays: 0, resp: null, first: null, tEnd: null, keepAtPlay: keepState(), keepMode: effectiveKeepMode() };
  }
  const go = () => {
    if (ONSET.token !== tok || !ONSET.running) return;
    if (!ctx || ctx.state !== 'running' || document.hidden) { suspendOnset(); return; }
    ONSET.phase = 'playing';
    setOnLocked(true);
    setOnState('busy', tx('짧은 소리가 나오는 중입니다...', 'Playing short beeps...'));
    const buf = fourBeeps(ctx.sampleRate);
    const tStart = ctx.currentTime + 0.04, durS = buf.length / ctx.sampleRate, tEnd = tStart + durS;
    play(buf, tStart, { fs: ctx.sampleRate });
    const durMs = Math.round(durS * 1000) + 60;
    ONSET.timer = setTimeout(() => {
      if (ONSET.token !== tok || !ONSET.running) return;
      ONSET.timer = null;
      if (!ctx || ctx.state !== 'running' || document.hidden || ctx.currentTime < tEnd - 0.06) { suspendOnset(); return; }
      ONSET.phase = 'awaiting';
      if (!isReplay && ONSET.cur) ONSET.cur.tEnd = performance.now();
      setOnLocked(false);
      setOnState('ready', tx('들린 대로 선택해 주세요.', 'Please select what you heard.'));
    }, durMs);
  };
  if (ctx && ctx.state === 'running') { go(); return; }
  ONSET.phase = 'playing'; setOnLocked(true);
  ensureAudioRunning().then(ok => { if (ok) go(); else if (ONSET.token === tok && ONSET.running) suspendOnset(); });
}
function runOnsetTrial() {
  const tok = ++ONSET.token;
  if (ONSET.timer) { clearTimeout(ONSET.timer); ONSET.timer = null; }
  const gapMs = ONSET_GAPS[ONSET.idx];
  $('#onTitle').textContent = tx(`소리 점검 ${ONSET.idx + 1} / ${ONSET_GAPS.length}`, `Sound check ${ONSET.idx + 1} / ${ONSET_GAPS.length}`);
  setOnProg(ONSET.idx / ONSET_GAPS.length);
  $$('#onCountPick .choice').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
  $$('#onFirstPick .choice').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
  $('#onFirstBox').hidden = true;
  $('#onTrialNext').disabled = true;
  setOnLocked(true);
  const startWait = () => {
    ONSET.phase = 'waiting';
    setOnState('busy', tx(`${gapMs / 1000}초 동안 조용히 기다린 뒤 짧은 소리가 나옵니다...`, `Waiting ${gapMs / 1000} s quietly before the beeps...`));
    ONSET.timer = setTimeout(() => {
      if (ONSET.token !== tok || !ONSET.running) return;
      ONSET.timer = null;
      playOnsetBeeps(tok, false);
    }, gapMs);
  };
  const warm = ONSET.idx === 0 ? keepWarmupRemainMs() : 0;
  if (warm > 0) {
    ONSET.phase = 'warmup';
    setOnState('busy', tx('소리가 안정될 때까지 잠시 기다립니다 (3초)...', 'Warming up audio (3 s)...'));
    ONSET.timer = setTimeout(() => {
      if (ONSET.token !== tok || !ONSET.running) return;
      ONSET.timer = null;
      PRE.warmupWaitedMs = (PRE.warmupWaitedMs || 0) + warm;
      startWait();
    }, warm);
  } else startWait();
}
function commitOnsetTrial() {
  if (!ONSET.running || !ONSET.cur || ONSET.cur.resp === null) return;
  if (ONSET.cur.resp > 0 && !ONSET.cur.first) return;
  const c = ONSET.cur;
  ONSET.trials.push({
    presented: 4,
    resp: c.resp,
    first: c.resp > 0 ? c.first : null,
    silenceBeforeMs: c.gapMs,
    rt: c.tEnd !== null ? Math.round(performance.now() - c.tEnd) : 0,
    replays: c.replays,
    keepalive: { mode: c.keepMode, active: !!c.keepAtPlay, db18: KEEPMON.last?.db18 ?? null },
    at: iso(),
  });
  ONSET.cur = null;
  ONSET.idx++;
  if (ONSET.idx < ONSET_GAPS.length) { runOnsetTrial(); return; }
  ONSET.running = false; ONSET.phase = 'done';
  setOnProg(1);
  PRE.onset = {
    skipped: false,
    gaps: ONSET_GAPS.slice(),
    keepaliveMode: effectiveKeepMode(),
    keepaliveAtStart: keepState(),
    trials: ONSET.trials.slice(),
    summary: summarizeOnset(ONSET.trials),
    completedAt: iso(),
  };
  $('#onsetTrialCard').hidden = true;
  $('#onsetResCard').hidden = false;
  renderOnsetResult();
}
function renderOnsetResult() {
  const o = PRE.onset; if (!o || !o.summary) return;
  const msgEl = $('#onResMsg'), listEl = $('#onResList');
  const hasZero = o.trials.some(t => t.resp === 0);
  const v = o.summary.verdict;
  if (hasZero) {
    msgEl.className = 'on-res warn';
    msgEl.textContent = tx('소리가 들리지 않은 것으로 보입니다. 기기 연결과 볼륨, 무음 스위치를 확인해 주세요.',
      'It looks like no sound was heard. Please check your connection, volume, and silent switch.');
  } else if (v === '온셋 잘림 의심' || v === '가끔 누락') {
    msgEl.className = 'on-res warn';
    msgEl.textContent = tx('소리 앞부분이 잘리는 것으로 보입니다. 가능하면 유선 연결이나 스피커를 사용해 주세요. 그대로 진행하셔도 됩니다.',
      'The start of sounds may be getting cut off. Use a wired connection or speaker if possible, though you may still continue.');
  } else {
    msgEl.className = 'on-res ok';
    msgEl.textContent = isTrainingIncluded()
      ? tx('짧은 소리가 모두 정상적으로 들렸습니다. 이제 예시 듣기와 연습을 시작하시면 됩니다.',
        'All four short beeps were heard clearly. You are ready to start the guided examples.')
      : tx('짧은 소리가 모두 정상적으로 들렸습니다. 이제 바로 본 검사를 시작하시면 됩니다.',
        'All four short beeps were heard clearly. You are ready to start the main test.');
  }
  syncTrainingUi();
  const fTxt = f => f === 'yes' ? tx('첫 소리 약함/짧음', 'first softer/shorter')
    : f === 'no' ? tx('첫 소리 같음', 'first normal')
    : f === 'unsure' ? tx('첫 소리 모르겠음', 'first unsure') : tx('소리 안 들림', 'no sound');
  listEl.innerHTML = o.trials.map((t, i) => `<li>${tx(`${i + 1}회 (${t.silenceBeforeMs / 1000}초 대기): ${t.resp}개 들림 · ${fTxt(t.first)}`,
    `Check ${i + 1} (${t.silenceBeforeMs / 1000} s wait): ${t.resp} heard · ${fTxt(t.first)}`)}${t.replays ? tx(` · 다시 듣기 ${t.replays}회`, ` · replayed ${t.replays}x`) : ''}</li>`).join('');
}
$('#onCountPick').addEventListener('click', e => {
  const b = e.target.closest ? e.target.closest('.choice') : e.target;
  if (!b || b.disabled || !b.dataset || b.dataset.v === undefined || !ONSET.running || ONSET.phase !== 'awaiting' || !ONSET.cur) return;
  const val = Number(b.dataset.v);
  ONSET.cur.resp = val;
  $$('#onCountPick .choice').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  if (val === 0) { ONSET.cur.first = null; $('#onFirstBox').hidden = true; commitOnsetTrial(); return; }
  $('#onFirstBox').hidden = false;
  $('#onTrialNext').disabled = !ONSET.cur.first;
});
$('#onFirstPick').addEventListener('click', e => {
  const b = e.target.closest ? e.target.closest('.choice') : e.target;
  if (!b || !b.dataset || !b.dataset.v || !ONSET.running || ONSET.phase !== 'awaiting' || !ONSET.cur) return;
  ONSET.cur.first = b.dataset.v;
  $$('#onFirstPick .choice').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  $('#onTrialNext').disabled = false;
});
$('#onTrialNext').onclick = () => commitOnsetTrial();
$('#onReplay').onclick = () => {
  if (!ONSET.running || (ONSET.phase !== 'awaiting' && ONSET.phase !== 'suspended')) return;
  if (!ONSET.cur) {
    if (ONSET.phase !== 'suspended') return;
    if (audioOk() && !keepUserOff) keepStart();
    runOnsetTrial();
    return;
  }
  const wasSusp = ONSET.phase === 'suspended';
  if (!wasSusp) ONSET.cur.replays++;
  const tok = ++ONSET.token;
  if (audioOk() && !keepUserOff) keepStart();
  playOnsetBeeps(tok, !wasSusp);
};
$('#onsetSkip').onclick = () => {
  cancelOnsetTimer();
  ONSET.running = false; ONSET.phase = 'idle';
  PRE.onset = {
    skipped: true,
    gaps: ONSET_GAPS.slice(),
    keepaliveMode: effectiveKeepMode(),
    keepaliveAtStart: keepState(),
    trials: ONSET.trials.slice(),
    summary: summarizeOnset(ONSET.trials),
    skippedAt: iso(),
  };
  startSession();
};
$('#onsetBack').onclick = () => {
  cancelOnsetTimer();
  ONSET.running = false; ONSET.phase = 'idle';
  if (PRE.onset) { PRE.onsetHistory.push(PRE.onset); PRE.onset = null; }
  showPage('pgSound');
};
$('#onsetAgain').onclick = () => {
  if (PRE.onset) { PRE.onsetHistory.push(PRE.onset); PRE.onset = null; }
  openOnsetCheck();
};
$('#onsetStart').onclick = () => { startSession(); };
if ($('#onsetStartPractice')) $('#onsetStartPractice').onclick = () => { startSession({ includeTraining: true }); };

/* ───────────── STRIPES 검사 진행 ───────────── */
let S = null;
function logEv(type, detail = {}) { if (S?.session) { S.session.events.push({ t: iso(), s: +((performance.now() - S.t0) / 1000).toFixed(2), type, ...detail }); S.session.updated = iso(); } }

let STARTING = false, START_KIND = null, START_WITH_TRAINING = false;
function syncStartLockUi() {
  const on = STARTING;
  for (const q of ['#onsetSkip', '#onsetStart', '#onsetStartPractice', '#onsetBack', '#onsetAgain', '#goSetup', '#homeSaveAll', '#homeClearAll', '#goViewer', '#goMethods']) {
    const el = $(q); if (el) el.disabled = on;
  }
  $$('#homeResumeList button, #homeSavedList button').forEach(b => { b.disabled = on; });
  $('#soundNext').disabled = on || !$('#volOk').checked;
  const hrs = $('#homeResumeState');
  if (hrs) {
    const show = on && START_KIND === 'resume';
    hrs.hidden = !show;
    hrs.textContent = show ? tx('이어서 할 준비를 하고 있습니다. 잠시만 기다려 주세요...', 'Preparing to resume, please wait...') : '';
  }
  const oss = $('#onsetStartState');
  const startMsg = START_WITH_TRAINING
    ? tx('음원과 예시를 준비하고 있습니다. 잠시만 기다려 주세요...', 'Preparing audio and examples, please wait...')
    : tx('음원과 본 검사를 준비하고 있습니다. 잠시만 기다려 주세요...', 'Preparing audio and main test, please wait...');
  if (oss) {
    const show = on && START_KIND === 'start';
    oss.hidden = !show;
    oss.textContent = show ? startMsg : '';
  }
  if (on && START_KIND === 'start' && !$('#onsetTrialCard').hidden) {
    setOnState('busy', startMsg);
  }
}
function setStartLock(on, kind = null, withTraining = false) {
  STARTING = on;
  START_KIND = on ? kind : null;
  START_WITH_TRAINING = !!(on && withTraining);
  syncStartLockUi();
}
function buildPlanItems(planObj, includeTraining = false) {
  const items = includeTraining ? [{ kind: 'gate', practice: false, extra: false }] : [];
  for (let i = 0; i < (planObj.practice || 0); i++) items.push({ kind: 'adaptive', practice: true, extra: false });
  for (let i = 0; i < (planObj.test || 1); i++) items.push({ kind: 'adaptive', practice: false, extra: false });
  return items;
}
async function startSession(opt = {}) {
  if (S || STARTING) return;
  if (!audioOk()) return;
  const includeTraining = opt.includeTraining !== undefined ? !!opt.includeTraining : isTrainingIncluded();
  setStartLock(true, 'start', includeTraining);
  try { await beginSession({ includeTraining }); } finally { setStartLock(false); }
}
async function beginSession(opt = {}) {
  const includeTraining = opt.includeTraining !== undefined ? !!opt.includeTraining : isTrainingIncluded();
  keepMuted = false;
  if (!keepUserOff) {
    if (keepMode === 'silence_loop') await ensureSilenceLoaded();
    keepStart();
  }
  cancelOnsetTimer(); ONSET.running = false; ONSET.phase = 'idle';
  stopAll(); clearTimeout(noiseTimer); noiseTimer = null; $('#noiseState').textContent = '';

  try { await Bank.init(); } catch (e) {
    BANK_ERR = String(e && e.message || e);
    renderEnvWarn();
    alert(tx('STRIPES 음원 목록(audio/manifest.json)을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.', 'Could not load STRIPES audio manifest (audio/manifest.json). Please refresh and try again.'));
    return;
  }
  const bi = await computeBuild('no-store');
  if (bi.ok && bi.version && bi.version !== APP_VERSION) {
    alert(tx(STALE_MSG, STALE_MSG_EN));
    logDecision('session-start', 'blocked', { reason: 'new-version', running: APP_VERSION, server: bi.version, pageBuild: BUILD_LOAD?.ok ? BUILD_LOAD.buildSha256 : null, fileBuild: bi.buildSha256 });
    return;
  }
  const run0 = BUILD_LOAD?.ok ? BUILD_LOAD : null, base = run0 || (bi.ok ? bi : null);
  const differ = run0 && bi.ok ? APP_FILES.filter(f => run0.files[f] !== bi.files[f]) : null;
  const runVerified = run0 ? (bi.ok && bi.passRec ? verifyBuild(bi.passRec, run0.buildSha256, run0.files) : run0.verified) : null;
  const pack = (b, v) => b && b.ok ? { sha256: b.buildSha256, files: b.files, version: b.version, verified: v || b.verified } : { sha256: null, error: b ? b.error : 'not-ready' };

  const warmRemain = keepWarmupRemainMs();
  if (warmRemain > 0) {
    await new Promise(r => setTimeout(r, warmRemain));
    PRE.warmupWaitedMs = (PRE.warmupWaitedMs || 0) + warmRemain;
  }

  const planObj = selectedPlan();
  const planItems = buildPlanItems(planObj, includeTraining);
  const osv = $('#osVol').value.trim();
  const onsetSnap = PRE.onset ? { ...PRE.onset, retries: PRE.onsetHistory.slice() }
    : { skipped: true, gaps: ONSET_GAPS.slice(), keepaliveMode: effectiveKeepMode(), keepaliveAtStart: keepState(), trials: [], summary: summarizeOnset([]), retries: PRE.onsetHistory.slice() };
  const cfgSha = CONFIG_SHA || await configHash().catch(() => null);
  CONFIG_SHA = cfgSha;

  const session = {
    id: uid(), format: FORMAT, formatVersion: FORMAT_VERSION, app: APP_VERSION, start: iso(), end: null, endReason: null, updated: iso(),
    code: cleanCode($('#codeIn').value) || null, ear: PRE.ear, path: PRE.path, osVolume: osv === '' || !isFinite(+osv) ? null : +osv, info: infoNow(),
    procKey: PROC_KEY, protocolId: PROTOCOL.protocol_id, configSha256: cfgSha, protocol: PROTOCOL,
    planId: planObj.id, trainingSkipped: !includeTraining, plan: planItems.map(x => ({ ...x })),
    link: { code: LINK.code || null, plan: LINK.plan || null, keep: LINK.keep || null, practice: LINK.practice, allowClockDrift: LINK.allowClockDrift },
    bank: { manifestSha256: Bank.manifestSha(), version: PROTOCOL.stimulus.version, nStripes: Bank.manifest()?.summary?.nStripes || 3800 },
    runs: [], events: [], decisions: [], current: null,
    setup: { setupAt: PRE.setupAt, noise: PRE.noise.slice(), demo: PRE.demo.slice(), volOkAt: PRE.volOkAt },
    keepalive: {
      mode: effectiveKeepMode(), configMode: keepMode, userOff: keepUserOff,
      hz: effectiveKeepMode() === 'tone18all' ? KEEP_HZ : null, dbfs: effectiveKeepMode() === 'tone18all' ? KEEP_DBFS : null,
      stateAtStart: keepState(), warmupWaitedMs: PRE.warmupWaitedMs || 0, toggles: PRE.keepEvents.slice(),
    },
    onsetCheck: onsetSnap,
    env: { ...systemEnv(), audio: audioEnv() },
    build: {
      sha256: base ? base.buildSha256 : null,
      verified: run0 ? runVerified : base ? base.verified : null,
      from: run0 ? 'load' : base ? 'server' : null,
      running: pack(BUILD_LOAD, runVerified),
      server: pack(bi),
      differ,
    },
    buildAtLoad: BUILD_LOAD?.ok ? BUILD_LOAD.buildSha256 : null,
    keepMonAtStart: null, keepMonitor: null, focusEnd: null, focusEndShown: false,
  };
  DB.sessions.push(session);
  PRE.noise = []; PRE.demo = []; PRE.volOkAt = null; PRE.setupAt = null; PRE.keepEvents = []; PRE.warmupWaitedMs = 0; PRE.onset = null; PRE.onsetHistory = [];
  resetSetupForm();
  JUST = null;
  S = { session, plan: planItems, idx: 0, cur: null, token: null, t0: performance.now(), lastEnd: null, offer: null, replayHint: false };
  mlast = null;
  session.keepMonAtStart = keepMonSnap();
  logEv('session-start', {
    planId: planObj.id, trainingSkipped: !includeTraining, keepalive: session.keepalive.mode, onsetVerdict: onsetSnap.summary?.verdict ?? null,
    build: session.build.sha256, verified: session.build.verified?.status ?? null, differ, manifestSha: session.bank.manifestSha256,
  });
  saveStore();
  wakeOn();
  Bank.prefetch([11, 16, 21]);
  startPlannedRun();
}
async function resumeSession(id) {
  if (S || STARTING) return;
  if (!isResumable(DB.sessions.find(x => x.id === id))) return;
  if (!audioOk()) return;
  setStartLock(true, 'resume');
  try { await continueSession(id); } finally { setStartLock(false); }
}
async function continueSession(id) {
  let sess = DB.sessions.find(x => x.id === id);
  const ka = sess.keepalive;
  if (ka && typeof ka === 'object') {
    if (keepKindOf(ka.configMode)) keepMode = ka.configMode;
    keepUserOff = ka.userOff === true || ka.mode === 'off';
  }
  keepMuted = false;
  try { await Bank.init(); } catch (e) {
    BANK_ERR = String(e && e.message || e); renderEnvWarn();
    alert(tx('음원 목록을 읽지 못해 이어할 수 없습니다.', 'Could not load audio manifest to resume.'));
    return;
  }
  if (keepUserOff) keepStop();
  else {
    if (keepMode === 'silence_loop') await ensureSilenceLoaded();
    keepStart();
  }
  renderKeepUi();
  cancelOnsetTimer(); ONSET.running = false; ONSET.phase = 'idle';
  stopAll(); clearTimeout(noiseTimer); noiseTimer = null; if ($('#noiseState')) $('#noiseState').textContent = '';
  const bi = await computeBuild('no-store');
  if (bi.ok && bi.version && bi.version !== APP_VERSION) {
    alert(tx(STALE_MSG, STALE_MSG_EN));
    logDecision('session-resume', 'blocked', { reason: 'new-version', sessionId: sess.id, running: APP_VERSION, server: bi.version });
    return;
  }
  const warmRemain = keepWarmupRemainMs();
  if (warmRemain > 0) await new Promise(r => setTimeout(r, warmRemain));
  sess = DB.sessions.find(x => x.id === id);
  if (S || !isResumable(sess)) return;
  const plan = sess.plan.map(x => ({ ...x }));
  const idx = pausedIdxOf(sess);
  const pausedAt = sess.pausedAt || null;
  sess.paused = false;
  sess.resumedAt = iso();
  delete sess.resumeIdx;
  JUST = null;
  S = { session: sess, plan, idx, cur: null, token: null, t0: performance.now(), lastEnd: null, offer: null, replayHint: false };
  mlast = null;
  logEv('session-resume', { done: idx, total: plan.length, left: plan.length - idx, pausedAt, audio: audioEnv() });
  saveStore();
  wakeOn();
  Bank.prefetch([11, 16, 21]);
  showBreak('resume', { done: idx, total: plan.length, left: plan.length - idx, pausedAt });
}
function pauseSessionForLater() {
  if (!S) return;
  // gate 중간 전환(예시→통과검사)에서 저장 누르면 다음 이어하기 때 gate 전체를 깔끔히 다시 시작
  if (S.cur && S.cur.kind === 'gate') {
    const C = S.cur;
    logEv('run-abandoned', { kind: 'gate', stopVia: 'save-later', phase: C.state.phase, order: S.idx + 1, startedAt: C.startIso, trials: C.trials, state: C.state });
    clearCurTimers(C); S.cur = null; S.session.current = null;
  }
  const sess = S.session, left = S.plan.length - S.idx;
  if (left <= 0) { planDone(); return; }
  clearCurTimers(S.cur); stopAll(); awaiting = null;
  const before = { paused: sess.paused, pausedAt: sess.pausedAt, resumeIdx: sess.resumeIdx, current: sess.current, end: sess.end, endReason: sess.endReason }, nEv = sess.events.length;
  sess.paused = true; sess.pausedAt = iso(); sess.resumeIdx = S.idx;
  sess.current = null; sess.end = null; sess.endReason = null;
  logEv('session-pause', { done: S.idx, total: S.plan.length, left });
  if (!saveStore()) {
    sess.events.length = nEv;
    for (const [k, v] of Object.entries(before)) { if (v === undefined) delete sess[k]; else sess[k] = v; }
    logEv('session-pause-failed', { done: S.idx, total: S.plan.length, left, error: STORE.error || null });
    if (LAST_BREAK) { LAST_BREAK.info = { ...LAST_BREAK.info, saveFailed: true }; renderBreakContent(LAST_BREAK.kind, LAST_BREAK.info); }
    return;
  }
  wakeOff();
  S = null; LAST_BREAK = null;
  renderHome();
  showPage('pgHome');
}

const IV_BTNS = $$('.iv');
const IV_ANS_BTNS = [IV_BTNS[0], IV_BTNS[2]];
function setTitle(t) { $('#tTitle').textContent = t; }
function setProg(v) {
  const c = Math.max(0, Math.min(1, v));
  $('#progBar').style.width = (100 * c).toFixed(1) + '%';
  const w = $('#progWrap'); if (w) w.setAttribute('aria-valuenow', String(Math.round(c * 100)));
}
let LAST_FB = null, LAST_TNOTE = null;
function setFb(cls, t, meta = null) { LAST_FB = meta; const el = $('#fb'); el.className = 'fb' + (cls ? ' ' + cls : ''); el.textContent = t; }
function setTNote(kind) {
  LAST_TNOTE = kind || null;
  const el = $('#tNote');
  el.classList.toggle('rest-tip', kind === 'rest-paused');
  el.textContent = kind === 'examples' ? tx('초록색으로 표시된 번호가 ‘위로 올라가는 소리’입니다. 소리를 들은 뒤 그 번호를 눌러 감을 익혀 보세요 (6회).', 'The green button shows the upward sweep. Listen and tap it to learn the cue (6 examples).')
    : kind === 'gate' ? tx('이제 표시 없이 스스로 골라 보세요. 5문제 중 4개 이상 맞히면 본 검사로 넘어갑니다.', 'Now choose on your own. Get at least 4 of 5 right to start the main test.')
    : kind === 'fallback' ? tx('가장 쉬운 소리로 30번 천천히 진행합니다. 조금이라도 다르게 느껴지는 쪽을 골라 주세요.', 'We will play 30 trials at the easiest level. Pick whichever feels even slightly different.')
    : kind === 'practice-run' ? tx('연습 측정입니다. 결과는 참고로만 기록되며 본 평균에는 들어가지 않습니다.', 'This is a practice run. It is logged for reference and excluded from your main average.')
    : kind === 'loading' ? tx('다음 소리를 불러오고 있습니다...', 'Loading next sound...')
    : kind === 'replay' ? tx('다른 화면으로 이동하여 같은 난이도로 다시 들려드립니다.', 'You switched away, so we will play another trial at the same level.')
    : kind === 'rest-paused' ? tx('잠시 쉬고 있습니다. 지금까지 진행한 내용은 그대로 유지됩니다. 눈과 귀를 잠시 쉬신 뒤 준비되면 아래 ‘이어서 듣기’를 눌러 주세요. (더 길게 쉬고 싶으면 위 ‘잠시 멈춤’ 뒤 쉬는 화면에서 저장하고 내일 이어서 하실 수 있습니다.)', 'Taking a short rest. Your progress in this run is kept. Rest your eyes and ears, then tap “Continue listening” below when ready. (For a longer break, use “Pause” above and save from the break screen.)')
    : kind === 'safety-muted' ? tx('소리를 즉시 멈췄습니다. 볼륨을 편안하게 조정한 뒤 아래 ‘소리 다시 재생’을 눌러 이어가 주세요.', 'Sound stopped immediately. Adjust your volume to a comfortable level, then tap “Resume sound” below to continue.')
    : kind === 'warmup' ? tx('소리가 안정될 때까지 잠시 기다립니다 (3초)...', 'Warming up audio (3 s)...')
    : kind === 'clock-drift' ? tx('오디오 출력 속도가 일시적으로 흔들려 이번 시행은 제외했습니다. 아래 단추를 눌러 이어가 주세요.', 'Audio timing drifted temporarily, so that trial was excluded. Tap below to continue.')
    : kind === 'bank-error' ? tx('음원을 불러오지 못했습니다. 네트워크를 확인한 뒤 아래 단추를 눌러 다시 시도해 주세요.', 'Could not load audio stimulus. Check your connection and tap below to retry.')
    : kind === 'audio-paused' ? tx('오디오가 일시 정지되었습니다. 아래 단추를 눌러 소리를 다시 재생해 주세요.', 'Audio was paused by the browser. Tap the button below to resume and replay.') : '';
}
function clearCurTimers(C) {
  if (!C) return;
  if (C.replayTimer) { clearTimeout(C.replayTimer); C.replayTimer = null; }
  if (C.nextTimer) { clearTimeout(C.nextTimer); C.nextTimer = null; }
}
function resetIvClasses() {
  IV_BTNS.forEach((b, idx) => {
    b.className = idx === 1 ? 'iv ref' : 'iv';
    b.disabled = true;
    b.removeAttribute('aria-busy');
  });
}
function showAudioResume(C, noteKind = 'audio-paused') {
  stopAll(); S.token = null; awaiting = null;
  clearCurTimers(C);
  resetIvClasses();
  $('#dunno').disabled = true;
  if ($('#restBtn')) $('#restBtn').disabled = true;
  C.phase = 'suspended';
  setTNote(noteKind);
  if ($('#resumeAudioBtn')) $('#resumeAudioBtn').textContent = noteKind === 'rest-paused' ? tx('이어서 듣기', 'Continue listening') : tx('소리 다시 재생', 'Resume sound');
  if ($('#resumeAudioWrap')) $('#resumeAudioWrap').hidden = false;
}
function recordAbandonedPending(C, why) {
  if (!C || !C.pend || C.pend.recorded) return;
  C.pend.recorded = true;
  C.abandoned.push({
    trialId: C.pend.id,
    rngBefore: C.pend.draw.rngBefore,
    targetPos: C.pend.draw.targetPos,
    roves: C.pend.draw.roves.slice(),
    rngAfter: C.pend.draw.rngAfter,
    presentedTicks: C.pend.ticks,
    why,
    at: iso(),
  });
  C.pendingReplaces = C.pend.id;
}
function emergencyMute(via = 'button') {
  stopAll();
  const C = S?.cur || null;
  if ($('#pgTest').classList.contains('on') && C) {
    const phase = C.phase || null, keepWasOn = !!keep;
    if (C.restStartPt !== null && C.restStartPt !== undefined) {
      logEv('short-rest-end', { kind: C.kind, durS: +((performance.now() - C.restStartPt) / 1000).toFixed(1), endedBy: 'safety-mute' });
      C.restStartPt = null;
    }
    if ((phase === 'loading' || phase === 'playing' || phase === 'awaiting') && C.pend && !C.pend.recorded) {
      recordAbandonedPending(C, 'safety-mute');
    }
    keepStop(); keepMuted = true;
    C.replays++; C.needReplay = false;
    logEv('safety-mute', { via, kind: C.kind, phase, keepOff: keepWasOn });
    showAudioResume(C, 'safety-muted');
  }
}
function takeShortRest() {
  const C = S?.cur || null;
  if (!C || !$('#pgTest').classList.contains('on') || C.phase === 'suspended') return;
  const phase = C.phase || null;
  stopAll();
  if ((phase === 'loading' || phase === 'playing' || phase === 'awaiting') && C.pend && !C.pend.recorded) {
    recordAbandonedPending(C, 'short-rest');
    logEv('trial-void', { kind: C.kind, why: 'short-rest', trialId: C.pend.id, ticks: C.pend.ticks });
    C.replays++;
  }
  C.needReplay = false;
  C.restStartPt = performance.now();
  logEv('short-rest', { kind: C.kind, phase, validCount: C.state.validCount, ticks: C.kind === 'adaptive' ? C.state.densityTicks : C.cfg.ticks });
  saveStore();
  showAudioResume(C, 'rest-paused');
}
function runTitleOf(C) {
  if (!C) return '';
  if (C.kind === 'gate') {
    const st = C.state;
    if (st.phase === 'examples') {
      const k = Math.min(C.cfg.examples, st.exDone + (C.phase === 'feedback' ? 0 : 1));
      return tx(`예시 듣기 ${k} / ${C.cfg.examples}`, `Examples ${k} / ${C.cfg.examples}`);
    }
    if (st.phase === 'screen') {
      const blk = st.blocks.length + 1;
      const pos = Math.min(C.cfg.block, st.cur.length + (C.phase === 'feedback' ? 0 : 1));
      return tx(`연습 확인 (${blk}번째 · ${pos}/${C.cfg.block})`, `Practice check (Set ${blk} · ${pos}/${C.cfg.block})`);
    }
    if (st.phase === 'fallback' || st.phase === 'fallback_done') {
      const k = Math.min(C.cfg.fallback, st.fbN + (C.phase === 'feedback' ? 0 : 1));
      return tx(`기본 구별 검사 ${k} / ${C.cfg.fallback}`, `Basic discrimination ${k} / ${C.cfg.fallback}`);
    }
    return tx('연습 확인', 'Practice check');
  }
  if (C.practice) return tx('연습 측정', 'Practice run');
  const mainBefore = (S?.session?.runs || []).filter(r => r.kind === 'adaptive' && !r.practice).length;
  const mainNo = mainBefore + 1;
  return C.extra ? tx(`추가 검사 (${mainNo}차)`, `Extra check (Run ${mainNo})`) : tx(`본 검사 ${mainNo}차`, `Main test ${mainNo}`);
}
function defaultNoteOf(C) {
  if (!C) return null;
  if (C.kind === 'gate') {
    if (C.state.phase === 'examples') return 'examples';
    if (C.state.phase === 'screen') return 'gate';
    if (C.state.phase === 'fallback') return 'fallback';
  }
  if (C.practice) return 'practice-run';
  return null;
}
function renderTestLive() {
  const C = S?.cur; if (!C) return;
  setTitle(runTitleOf(C));
  setTNote(LAST_TNOTE);
  if ($('#resumeAudioBtn')) $('#resumeAudioBtn').textContent = LAST_TNOTE === 'rest-paused' ? tx('이어서 듣기', 'Continue listening') : tx('소리 다시 재생', 'Resume sound');
  if (LAST_FB) {
    const f = LAST_FB;
    const posTxt = f.tg === 'A' ? tx('1번(첫 번째)', '#1 (First)') : tx('3번(세 번째)', '#3 (Third)');
    if (f.kind === 'dunno') setFb('mid', tx(`위로 올라가는 소리는 ${posTxt}였습니다`, `The upward sweep was ${posTxt}`), f);
    else if (f.kind === 'ok') setFb('ok', tx('맞았습니다', 'Correct'), f);
    else if (f.kind === 'no') setFb('no', tx(`아쉽습니다. ${posTxt}였습니다`, `Not quite. It was ${posTxt}`), f);
    else if (f.kind === 'err') setFb('no', tx('소리를 준비하지 못했습니다. 다시 시도해 주세요.', 'Could not prepare audio. Please try again.'), f);
  }
}
function progressOf(C) {
  if (!C) return 0;
  if (C.kind === 'gate') {
    if (C.state.phase === 'examples') return C.state.exDone / Math.max(1, C.cfg.examples);
    if (C.state.phase === 'screen') return C.state.cur.length / Math.max(1, C.cfg.block);
    if (C.state.phase === 'fallback' || C.state.phase === 'fallback_done') return C.state.fbN / Math.max(1, C.cfg.fallback);
    return 1;
  }
  return C.state.reversals.length / Math.max(1, C.cfg.totalReversals);
}

function startPlannedRun(overrideItem = null) {
  const item = overrideItem || S.plan[S.idx];
  if (!item) { planDone(); return; }
  const now = performance.now();
  const isGate = item.kind === 'gate';
  const cfg = isGate ? Gate.cfgFrom(PROTOCOL) : Stair.cfgFrom(PROTOCOL);
  const seed = Rng.freshSeedHex();
  const rng = Rng.fromHex(seed);
  const state = isGate ? Gate.init(cfg) : Stair.init(cfg);
  S.cur = {
    id: uid(),
    kind: item.kind,
    practice: !!item.practice,
    extra: !!item.extra,
    ephemeralReplay: !!overrideItem,
    cfg,
    seed,
    rng,
    state,
    trials: [],
    abandoned: [],
    startIso: iso(),
    startPt: now,
    breakS: S.lastEnd !== null ? +((now - S.lastEnd) / 1000).toFixed(1) : null,
    replays: 0,
    phase: 'idle',
    pend: null,
    pendingReplaces: null,
    clockOverride: LINK.allowClockDrift,
    keepMonAtStart: keepMonSnap(),
  };
  logEv('run-start', { runId: S.cur.id, kind: item.kind, practice: !!item.practice, extra: !!item.extra, order: S.idx + 1, seed });
  showPage('pgTest');
  setTitle(runTitleOf(S.cur));
  setProg(0);
  setTNote(defaultNoteOf(S.cur));
  saveCurrent(true);
  nextTrial();
}
function saveCurrent(immediate = false) {
  const C = S?.cur;
  if (!C || C.ephemeralReplay) return;
  S.session.current = {
    id: C.id, kind: C.kind, practice: C.practice, extra: C.extra, order: S.idx + 1,
    startedAt: C.startIso, seed: C.seed, rngHex: C.rng.hex(),
    state: C.state, trials: C.trials, abandoned: C.abandoned,
  };
  S.session.updated = iso();
  if (immediate) saveStore(); else scheduleSave();
}

let awaiting = null;
function commitInvalidTrial(C, reason) {
  if (!C || !C.pend || C.pend.recorded) return;
  C.pend.recorded = true;
  const p = C.pend;
  const stepRes = (C.kind === 'gate' ? Gate : Stair).step(C.state, C.cfg, {
    trialId: p.id, presentedTicks: p.ticks, valid: false, correct: null, reason,
  });
  C.state = stepRes.state;
  const rec = {
    id: p.id, at: iso(), phase: C.kind === 'gate' ? stepRes.tr.phase : 'adaptive',
    presentedTicks: p.ticks, valid: false, invalidReason: reason,
    rngBefore: p.draw.rngBefore, targetPos: p.draw.targetPos, roves: p.draw.roves.slice(), rngAfter: p.draw.rngAfter,
    assets: p.assets.slice(), srcSha: p.srcSha || null, pcmSha: p.pcmSha || null, rmsDb: p.rmsDb || null, peakDb: p.peakDb || null,
    decodeOk: !!p.decodeOk, exactDecodeOk: !!p.exactDecodeOk,
    response: null, unsure: false, correct: null, inp: null, rt: null,
    replacesTrialId: p.replacesTrialId || null,
    timing: p.timing || null, tr: stepRes.tr, earlyInputs: p.earlyInputs || [], sr: ctx?.sampleRate ?? null,
  };
  C.trials.push(rec);
  C.pendingReplaces = p.id;
  logEv('trial-invalid', { runId: C.id, trialId: p.id, reason, ticks: p.ticks, technicalCount: C.state.technicalCount });
  saveCurrent(false);
}

function nextTrial() {
  const C = S?.cur; if (!C) return;
  clearCurTimers(C);
  if (C.state.status !== 'running') {
    if ($('#resumeAudioWrap')) $('#resumeAudioWrap').hidden = true;
    finishRun();
    return;
  }
  if (document.hidden) { C.needReplay = true; return; }
  if ($('#resumeAudioWrap')) $('#resumeAudioWrap').hidden = true;
  if ($('#restBtn')) $('#restBtn').disabled = false;

  keepUnmute('next-trial');
  const warm = keepWarmupRemainMs();
  if (warm > 30) {
    C.phase = 'replay-wait'; setTNote('warmup');
    C.replayTimer = setTimeout(() => { C.replayTimer = null; if (S?.cur !== C) return; setTNote(defaultNoteOf(C)); nextTrial(); }, warm);
    return;
  }

  const runNow = async () => {
    if (S?.cur !== C) return;
    if (document.hidden) { C.needReplay = true; return; }
    if (!ctx || ctx.state !== 'running') { logEv('audio-suspended', { kind: C.kind }); showAudioResume(C); return; }

    stopAll();
    const token = {};
    S.token = token;
    C.phase = 'loading';
    C.needReplay = false;
    setTitle(runTitleOf(C));
    setFb('', '');
    resetIvClasses();
    const isExample = C.kind === 'gate' && C.state.phase === 'examples';
    $('#dunno').hidden = isExample;
    $('#dunno').disabled = true;

    const ticks = C.kind === 'gate' ? C.cfg.ticks : C.state.densityTicks;
    const draw = TrialPlan.draw(C.rng);
    const assets = TrialPlan.assets(ticks, draw);
    const trialId = uid();
    const replacesTrialId = C.pendingReplaces || null;
    C.pendingReplaces = null;

    C.pend = {
      id: trialId, ticks, draw, assets, replacesTrialId, recorded: false,
      decodeOk: false, exactDecodeOk: false, srcSha: null, pcmSha: null, rmsDb: null, peakDb: null,
      earlyInputs: [], timing: null,
    };

    // 인접 밀도 미리 읽기
    if (C.kind === 'adaptive') Bank.prefetch([ticks, ticks + 5, ticks - 5, ticks + 2, ticks - 2]);
    else Bank.prefetch([11]);

    setTNote('loading');
    let entries;
    try {
      entries = await Promise.all(assets.map(n => Bank.get(n)));
    } catch (e) {
      if (S?.token !== token || S?.cur !== C) return;
      commitInvalidTrial(C, 'bank_fetch_error');
      if (C.state.status !== 'running') { finishRun(); return; }
      showAudioResume(C, 'bank-error');
      return;
    }
    if (S?.token !== token || S?.cur !== C) return;
    if (document.hidden) {
      recordAbandonedPending(C, 'hidden_during_load');
      C.needReplay = true;
      return;
    }

    C.pend.srcSha = entries.map(e => e.srcSha);
    C.pend.pcmSha = entries.map(e => e.pcmSha);
    C.pend.rmsDb = entries.map(e => e.rmsDb);
    C.pend.peakDb = entries.map(e => e.peakDb);
    C.pend.nDiff = entries.map(e => e.nDiff);
    C.pend.decodeOk = entries.every(e => e.decodeOk);
    C.pend.exactDecodeOk = entries.every(e => e.exactDecodeOk);

    if (!C.pend.decodeOk) {
      commitInvalidTrial(C, 'decode_error');
      if (C.state.status !== 'running') { finishRun(); return; }
      showAudioResume(C, 'bank-error');
      return;
    }

    setTNote(defaultNoteOf(C));
    // 예시 6회: 표적 버튼(1 또는 3)을 처음부터 초록으로 표시
    if (isExample) {
      const hintBtn = draw.targetPos === 'A' ? IV_BTNS[0] : IV_BTNS[2];
      hintBtn.classList.add('hint-target');
    }

    const datas = entries.map(e => sanitizeAudioBuffer(e.data));
    const T = buildTrialBuffer(datas, PROTOCOL.task.lead_s, PROTOCOL.task.isi_s, Bank.FS);
    const t0 = ctx.currentTime + 0.10;
    const played = play(T.buf, t0, { fs: Bank.FS, sanitized: true });
    const tEnd = played.tEnd;
    const h0 = heardTime(), p0 = performance.now();
    const ctxStart = ctx.currentTime;
    const onS = T.on.map(s => t0 + s / Bank.FS);
    const offS = T.off.map(s => t0 + s / Bank.FS);
    const enableAtS = tEnd + PROTOCOL.task.response_enable_after_b_s;

    C.phase = 'playing';
    C.pend.timing = {
      scheduledAtCtx: +ctxStart.toFixed(4),
      t0Ctx: +t0.toFixed(4),
      tEndCtx: +tEnd.toFixed(4),
      bufDurS: +played.durS.toFixed(4),
      leadS: PROTOCOL.task.lead_s,
      isiS: PROTOCOL.task.isi_s,
      late: ctxStart > t0 - 0.02,
      latMs: ctx.outputLatency !== undefined ? +(ctx.outputLatency * 1000).toFixed(1) : null,
      driftMs: null,
      clockRate: null,
      limiterMinDb: 0,
      hid: false,
      kOkAgoMs: KEEPMON.lastOkPerf ? Math.round(p0 - KEEPMON.lastOkPerf) : null,
      kGapOpen: !!KEEPMON.open,
    };

    const expect0 = p0 + (onS[0] - h0) * 1000;
    let lit = -1;
    const frame = () => {
      if (S?.token !== token || S?.cur !== C) return;
      if (!ctx || ctx.state !== 'running') {
        C.replays++;
        commitInvalidTrial(C, 'audio_suspended');
        if (C.state.status !== 'running') { finishRun(); return; }
        showAudioResume(C, 'audio-paused');
        return;
      }
      if (limiter && typeof limiter.reduction === 'number' && limiter.reduction < C.pend.timing.limiterMinDb) {
        C.pend.timing.limiterMinDb = +limiter.reduction.toFixed(2);
      }
      const h = heardTime();
      let on = -1;
      for (let i = 0; i < 3; i++) if (h >= onS[i] && h < offS[i]) on = i;
      if (on !== lit) {
        IV_BTNS.forEach((b, i) => {
          b.classList.toggle('playing', i === on);
          if (i === on) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
        });
        if (on === 0 && C.pend.timing.driftMs === null) C.pend.timing.driftMs = Math.round(performance.now() - expect0);
        lit = on;
      }
      if (h >= enableAtS) {
        const wallS = (performance.now() - p0) / 1000;
        const audS = ctx.currentTime - ctxStart;
        const cr = wallS > 0.2 ? +(audS / wallS).toFixed(4) : 1.0;
        C.pend.timing.clockRate = cr;
        if (!C.clockOverride && Math.abs(cr - 1) > PROTOCOL.task.audio_clock_tolerance) {
          C.replays++;
          commitInvalidTrial(C, 'audio_clock_rate');
          if (C.state.status !== 'running') { finishRun(); return; }
          showAudioResume(C, 'clock-drift');
          return;
        }
        IV_BTNS.forEach(b => { b.classList.remove('playing'); b.removeAttribute('aria-busy'); });
        IV_ANS_BTNS.forEach(b => { b.disabled = false; b.classList.add('ready'); });
        $('#dunno').disabled = isExample;
        C.phase = 'awaiting';
        awaiting = { tOpen: performance.now(), trialStartPerf: p0, isExample };
        return;
      }
      nextFrame(frame);
    };
    nextFrame(frame);
  };

  if (ctx && ctx.state === 'running') { runNow(); return; }
  const waitTok = {}; S.token = waitTok; C.phase = 'resuming';
  ensureAudioRunning().then(ok => {
    if (S?.token !== waitTok || S?.cur !== C) return;
    if (ok) runNow();
    else { logEv('audio-suspended', { kind: C.kind }); showAudioResume(C); }
  });
}
$('#resumeAudioBtn').onclick = async () => {
  const C = S?.cur; if (!C || C.phase !== 'suspended') return;
  const ok = await ensureAudioRunning();
  if (!ok || S?.cur !== C) return;
  if (C.restStartPt !== null && C.restStartPt !== undefined) {
    const durS = +((performance.now() - C.restStartPt) / 1000).toFixed(1);
    C.restStartPt = null;
    logEv('short-rest-end', { kind: C.kind, durS });
  }
  if (keepMuted) keepUnmute('resume-button');
  else if (!keepUserOff) {
    if (keepMode === 'silence_loop') await ensureSilenceLoaded();
    keepStart();
  }
  if ($('#resumeAudioWrap')) $('#resumeAudioWrap').hidden = true;
  if ($('#restBtn')) $('#restBtn').disabled = false;
  setTNote(defaultNoteOf(C));
  nextTrial();
};
function nextFrame(f) {
  let done = false, rid = 0, tid = 0;
  const go = () => {
    if (done) return;
    done = true;
    if (rid) { try { cancelAnimationFrame(rid); } catch { } }
    if (tid) clearTimeout(tid);
    f();
  };
  rid = requestAnimationFrame(go);
  if (!done) tid = setTimeout(go, 50);
}

function answer(pos, dunno, inp) {
  if (!awaiting || !S?.cur || !S.cur.pend || S.cur.pend.recorded) return;
  const C = S.cur, a = awaiting, p = C.pend;
  if (dunno && a.isExample) return;
  if (!dunno && pos !== 'A' && pos !== 'B') { logEv('ignored-input', { key: pos, how: inp, phase: 'awaiting', why: 'invalid-pos' }); return; }
  awaiting = null;
  p.recorded = true;
  const chosen = dunno ? (randInt(2) === 0 ? 'A' : 'B') : pos;
  const correct = chosen === p.draw.targetPos;
  const nowPerf = performance.now();
  const rt = Math.round(nowPerf - a.tOpen);
  const rtFromTrialStart = Math.round(nowPerf - a.trialStartPerf);

  IV_ANS_BTNS.forEach(b => { b.disabled = true; b.classList.remove('ready', 'hint-target'); try { b.blur(); } catch { } });
  $('#dunno').disabled = true;

  const tgBtn = p.draw.targetPos === 'A' ? IV_BTNS[0] : IV_BTNS[2];
  const chBtn = chosen === 'A' ? IV_BTNS[0] : IV_BTNS[2];
  const tgTxt = p.draw.targetPos === 'A' ? tx('1번(첫 번째)', '#1 (First)') : tx('3번(세 번째)', '#3 (Third)');
  tgBtn.classList.add('right');
  if (dunno) setFb('mid', tx(`위로 올라가는 소리는 ${tgTxt}였습니다`, `The upward sweep was ${tgTxt}`), { kind: 'dunno', tg: p.draw.targetPos });
  else if (correct) setFb('ok', tx('맞았습니다', 'Correct'), { kind: 'ok', tg: p.draw.targetPos });
  else { chBtn.classList.add('wrong'); setFb('no', tx(`아쉽습니다. ${tgTxt}였습니다`, `Not quite. It was ${tgTxt}`), { kind: 'no', tg: p.draw.targetPos }); }

  const prevGatePhase = C.kind === 'gate' ? C.state.phase : null;
  const stepRes = (C.kind === 'gate' ? Gate : Stair).step(C.state, C.cfg, {
    trialId: p.id, presentedTicks: p.ticks, valid: true, correct,
  });
  C.state = stepRes.state;
  C.phase = 'feedback';

  const rec = {
    id: p.id, at: iso(), phase: C.kind === 'gate' ? stepRes.tr.phase : 'adaptive',
    presentedTicks: p.ticks, valid: true, invalidReason: null,
    rngBefore: p.draw.rngBefore, targetPos: p.draw.targetPos, roves: p.draw.roves.slice(), rngAfter: p.draw.rngAfter,
    assets: p.assets.slice(), srcSha: p.srcSha, pcmSha: p.pcmSha, rmsDb: p.rmsDb, peakDb: p.peakDb, nDiff: p.nDiff,
    decodeOk: p.decodeOk, exactDecodeOk: p.exactDecodeOk,
    response: chosen, unsure: !!dunno, correct, inp, rt, rtFromTrialStart,
    replacesTrialId: p.replacesTrialId || null,
    timing: p.timing, tr: stepRes.tr, earlyInputs: p.earlyInputs || [], sr: ctx?.sampleRate ?? null,
  };
  C.trials.push(rec);
  C.replays = 0;
  setProg(progressOf(C));
  saveCurrent(false);

  // 예시 6회 → 통과 검사 전환, 또는 통과 검사 4묶음 실패 → 고정 30시행 전환 시 안내 쉬기 화면
  const gateTransition = C.kind === 'gate' && C.state.status === 'running' && prevGatePhase !== C.state.phase ? C.state.phase : null;
  C.nextTimer = setTimeout(() => {
    C.nextTimer = null;
    if (S?.cur !== C) return;
    if (C.state.status !== 'running') { finishRun(); return; }
    if (gateTransition === 'screen') {
      if (C.ephemeralReplay) {
        // 이어하기 화면에서 ‘예시 다시 듣기’만 눌렀던 경우
        clearCurTimers(C); S.cur = null; S.token = null;
        showBreak('resume', { done: S.idx, total: S.plan.length, left: S.plan.length - S.idx });
        return;
      }
      C.phase = 'gate-break';
      showBreak('examples-done');
      return;
    }
    if (gateTransition === 'fallback') {
      C.phase = 'gate-break';
      showBreak('gate-fallback');
      return;
    }
    nextTrial();
  }, PROTOCOL.task.feedback_ms);
}

IV_BTNS[0].addEventListener('click', () => answer('A', false, 'click'));
IV_BTNS[2].addEventListener('click', () => answer('B', false, 'click'));
$('#dunno').onclick = () => answer(null, true, 'click');

function notTaken(key, how) {
  const C = S?.cur; if (!C) return;
  const k = key === '0' ? 'dunno' : key;
  if (C.phase === 'playing' && C.pend && !C.needReplay) {
    C.pend.earlyInputs.push({ t: iso(), key: k, how });
    return;
  }
  logEv('ignored-input', { key: k, how, phase: C.phase, kind: C.kind, validCount: C.state?.validCount ?? null });
}
const isTyping = t => !!(t && typeof t.matches === 'function' && t.matches('input,select,textarea'));
const focusedControl = t => (t && typeof t.closest === 'function' && t.closest('button, a[href], summary, input, select, textarea, [role="button"]')) || null;
const shortcutFree = t => { const c = focusedControl(t); return !c || (c.classList.contains('choice') && c.classList.contains('on')); };

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !e.repeat) {
    if ($('#pgSound').classList.contains('on')) { e.preventDefault(); $('#noiseStop').click(); return; }
    if ($('#pgOnset').classList.contains('on') && ONSET.running) { e.preventDefault(); suspendOnset(); return; }
    if ($('#pgTest').classList.contains('on') && S?.cur) { e.preventDefault(); emergencyMute('key-esc'); return; }
  }
  if (isTyping(e.target) || e.repeat) return;
  if ($('#pgTest').classList.contains('on') && S?.cur) {
    const k = String(e.key || '').toLowerCase();
    const map = { '1': 'A', 'a': 'A', 'arrowleft': 'A', '3': 'B', 'b': 'B', 'arrowright': 'B', '0': '0' };
    if (!(k in map)) return;
    e.preventDefault();
    if (!awaiting) { notTaken(map[k], 'key'); return; }
    if (map[k] === '0') answer(null, true, 'key');
    else answer(map[k], false, 'key');
  } else if ($('#pgOnset').classList.contains('on')) {
    if (ONSET.running && ONSET.phase === 'awaiting') {
      if (['0', '1', '2', '3', '4'].includes(e.key)) { e.preventDefault(); const b = $('#onCountPick').querySelector(`[data-v="${e.key}"]`); if (b) b.click(); }
      else if (e.key === 'Enter' && shortcutFree(e.target) && !$('#onTrialNext').disabled) { e.preventDefault(); $('#onTrialNext').click(); }
      else if ((e.key === 'r' || e.key === 'R') && !$('#onReplay').disabled) { e.preventDefault(); $('#onReplay').click(); }
    } else if (!$('#onsetResCard').hidden && e.key === 'Enter' && shortcutFree(e.target)) { e.preventDefault(); $('#onsetStart').click(); }
  } else if ($('#pgBreak').classList.contains('on') && (e.key === 'Enter' || e.key === ' ') && shortcutFree(e.target) && !$('#bNext').hidden) {
    e.preventDefault(); $('#bNext').click();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    flushSave();
    if (ONSET.running && ONSET.phase === 'playing') suspendOnset();
  }
  if (!S) return;
  logEv(document.hidden ? 'hidden' : 'visible', { phase: S.cur?.phase || 'break' });
  if (!document.hidden) wakeOn();
  const C = S.cur; if (!C) return;
  if (document.hidden) {
    if (C.replayTimer) { clearTimeout(C.replayTimer); C.replayTimer = null; C.needReplay = true; }
    if (C.phase === 'playing') {
      stopAll(); S.token = null; C.phase = 'voided'; C.replays++; C.needReplay = true;
      commitInvalidTrial(C, 'hidden_during_playback');
      logEv('trial-void', { kind: C.kind, why: 'hidden_during_playback', trialId: C.pend?.id, ticks: C.pend?.ticks });
    } else if (C.phase === 'resuming') {
      S.token = null; C.phase = 'voided'; C.needReplay = true;
    } else if (C.phase === 'awaiting' && C.pend?.timing) {
      C.pend.timing.hid = true;
    }
  } else if (C.needReplay) {
    if (C.state.status !== 'running') { finishRun(); return; }
    if (C.replayTimer) { clearTimeout(C.replayTimer); C.replayTimer = null; }
    C.phase = 'replay-wait';
    setTNote('replay');
    C.replayTimer = setTimeout(() => {
      C.replayTimer = null;
      if (S?.cur !== C || document.hidden) return;
      C.needReplay = false;
      setTNote(defaultNoteOf(C));
      nextTrial();
    }, 700);
  }
});
window.addEventListener('pagehide', () => flushSave());
window.addEventListener('beforeunload', e => { flushSave(); if (S && !S.session.end) { e.preventDefault(); e.returnValue = ''; } });

function finishRun() {
  const C = S?.cur; if (!C) return;
  if (C.ephemeralReplay) {
    clearCurTimers(C); stopAll(); awaiting = null; S.cur = null; S.token = null;
    showBreak('resume', { done: S.idx, total: S.plan.length, left: S.plan.length - S.idx });
    return;
  }
  const endPt = performance.now();
  const run = {
    id: C.id,
    kind: C.kind,
    practice: C.practice,
    extra: C.extra,
    order: S.session.runs.length + 1,
    t: iso(),
    startedAt: C.startIso,
    durS: +((endPt - C.startPt) / 1000).toFixed(1),
    breakBeforeS: C.breakS,
    sinceSessionStartS: +((C.startPt - S.t0) / 1000).toFixed(1),
    seed: C.seed,
    rngAlgo: Rng.ALGO,
    clockOverride: C.clockOverride,
    state: C.state,
    trials: C.trials,
    abandoned: C.abandoned,
    endReason: null,
    stopVia: null,
    app: APP_VERSION,
    audio: audioEnv(),
    keepMonitor: keepMonSince(C.keepMonAtStart),
  };
  const finOut = Analysis.finalize(run, PROTOCOL);
  run.result = finOut.result;
  run.audit = finOut.audit;
  S.session.runs.push(run);
  S.session.current = null;
  logEv('run-end', {
    runId: run.id, kind: run.kind, practice: run.practice, status: run.result.status,
    thr: run.result.thr ?? null, rpo: run.result.rpo ?? null, auditOk: run.audit.ok, validTrials: run.state.validCount,
  });
  saveStore();
  clearCurTimers(C); S.idx++; S.lastEnd = endPt; S.cur = null; S.token = null;

  if (run.kind === 'gate' && !Analysis.gatePassed(run)) {
    // 통과 검사 4묶음 미통과(고정 30회 완료) 또는 기술적 실패 → 적응 측정으로 강제 진행하지 않고 종료
    S.plan = S.plan.slice(0, S.idx);
    S.session.plan = S.plan.map(x => ({ ...x }));
    const reason = run.result.status === 'technical_failure' ? '훈련 중 기술적 오류로 중단' : '훈련 통과 검사 미통과 — D=1.1 고정 30회 완료';
    planDone(reason);
    return;
  }
  if (S.idx < S.plan.length) {
    showBreak(run.kind === 'gate' ? 'gate-passed' : 'next', { lastRun: run });
  } else {
    planDone();
  }
}

let LAST_BREAK = null;
function renderBreakContent(kind, info = {}) {
  if (!S) return;
  const left = S.plan.length - S.idx, total = S.plan.length, done = total - left;
  const restTip = tx(
    '<p class="rest-tip"><b>지금까지 잘하셨습니다.</b> 머리가 아프거나 피곤하면 무리하지 마시고 아래 <b>‘저장하고 나중에 이어하기’</b>를 눌러 주세요. 같은 귀와 비슷한 볼륨으로 내일 이어서 하셔도 정확도는 같습니다.</p>',
    '<p class="rest-tip"><b>You are doing great so far.</b> If you feel tired or get a headache, please do not push yourself—tap <b>“Save &amp; resume later”</b> below. Resuming tomorrow with the same ear and a similar comfortable volume keeps your results just as accurate.</p>'
  );
  let title = '', h = '';
  $('#bPractice').hidden = kind !== 'resume';
  if ($('#bSaveLater')) $('#bSaveLater').hidden = left <= 0 || kind === 'gate-fallback';
  $('#bNext').hidden = false;

  if (kind === 'examples-done') {
    title = tx('예시 6회 완료', 'Examples complete (6 / 6)');
    h = tx('<p>올라가는 소리 감을 익히셨나요? 이제 초록 표시 없이 <b>연습 확인</b>을 시작합니다.</p><p>5문제 중 <b>4개 이상</b> 맞히면 곧바로 본 검사로 넘어갑니다. (최대 4묶음)</p><p class="hint">검사가 끝날 때까지 볼륨은 바꾸지 말아 주세요.</p>',
      '<p>Now that you have heard the 6 guided examples, we will do a short <b>practice check</b> without the green hint.</p><p>Get at least <b>4 of 5</b> right to move straight into the main test (up to 4 sets).</p><p class="hint">Please keep your volume fixed until the test finishes.</p>');
    $('#bNext').textContent = tx('연습 확인 시작', 'Start practice check');
  } else if (kind === 'gate-fallback') {
    title = tx('기본 구별 검사로 진행합니다', 'Continuing with basic discrimination');
    h = tx('<p>연습 확인이 조금 까다로웠습니다. 괜찮습니다!</p><p>지금부터는 가장 쉬운 소리(밀도 1.1)로 <b>30번</b> 천천히 들으며 구별해 봅니다. 결과는 정답률(%)로 안내해 드립니다.</p>',
      '<p>The practice check was challenging—that is completely okay.</p><p>Next, we will play <b>30 trials</b> at the easiest level (density 1.1) and report your percent correct.</p>');
    $('#bNext').textContent = tx('30회 검사 시작', 'Start 30 trials');
  } else if (kind === 'gate-passed') {
    const nextItem = S.plan[S.idx];
    title = tx('연습 확인 통과!', 'Practice check passed!');
    h = tx('<p>잘하셨습니다! 이제 <b>본 검사</b>를 시작합니다.</p><p>맞힐수록 소리가 촘촘해져 점점 어려워집니다. <b>조금이라도 위로 올라가거나 다르게 느껴지는 쪽을 선택해 주세요.</b> 둘이 완전히 똑같이 들릴 때만 ‘모르겠음’을 눌러 주세요.</p>',
      '<p>Great job! Now the <b>main test</b> begins.</p><p>The sounds get denser as you get answers right. <b>Pick whichever side feels even slightly upward or different.</b> Only press “Not sure” when both sound completely identical.</p>');
    if (nextItem?.practice) {
      h += tx('<p class="hint">선택하신 구성에 따라 첫 측정은 연습 측정(참고용)으로 진행됩니다.</p>',
        '<p class="hint">Per your selected plan, the first adaptive run is a practice run (excluded from the main mean).</p>');
    }
    h += tx('<p class="hint">집중하느라 피곤하면 검사 중 ‘잠깐 쉬기’로 숨을 돌리거나, 쉬는 화면에서 저장하고 내일 이어서 하실 수 있습니다.</p>',
      '<p class="hint">If you feel tired, use “Short rest” during a run or save on any break screen and continue tomorrow.</p>');
    $('#bNext').textContent = tx('본 검사 시작', 'Start main test');
  } else if (kind === 'resume') {
    title = tx('저장해 둔 검사 이어하기', 'Resume saved test');
    h = tx(`<p>${total}단계 중 <b>${done}단계</b>를 마쳤습니다. (남은 단계: ${left}개)</p><p class="hint">이전과 같은 귀(${esc(earName(S.session.ear))}) · 같은 연결 방법(${esc(pathName(S.session.path))})과 편안한 볼륨을 확인한 뒤 진행해 주세요. 소리를 다시 익히고 싶으면 ‘예시 다시 듣기’를 눌러 보실 수 있습니다.</p>`,
      `<p><b>${done}</b> / ${total} stages done. ${left} left.</p><p class="hint">Please make sure you are using the same ear (${esc(earName(S.session.ear))}), listening setup (${esc(pathName(S.session.path))}), and a comfortable volume. You can also tap “Replay examples” to warm up first.</p>`);
    $('#bNext').textContent = tx('이어서 시작', 'Resume test');
  } else if (kind === 'stopped') {
    title = tx('잠시 멈췄습니다', 'Paused');
    h = tx('<p>진행 중이던 구간은 처음부터 다시 시작합니다. 이미 마친 구간은 안전하게 저장되어 있습니다.</p><p class="hint">머리가 아프거나 피곤하시면 무리하지 마시고 ‘저장하고 나중에 이어하기’를 눌러 주세요. 같은 귀와 비슷한 볼륨으로 내일 이어서 하셔도 정확도는 같습니다.</p>',
      '<p>This run will restart from the beginning. Finished runs are saved.</p><p class="hint">If you feel tired or get a headache, please tap “Save &amp; resume later”. Resuming tomorrow with the same ear and similar volume keeps your results just as accurate.</p>');
    $('#bNext').textContent = tx('다시 시작', 'Restart');
  } else if (kind === 'round') {
    title = info.extra ? tx('3차 추가 확인 검사', '3rd extra confirmation run') : tx('2차 검사', '2nd main run');
    h = tx(`<p>${info.extra ? '1·2차 결과 차이가 1.0 D보다 커서 한 번 더 측정합니다.' : '정확도를 높이기 위해 같은 방식으로 한 번 더 측정합니다.'} (약 5–10분)</p>`,
      `<p>${info.extra ? 'Your first two runs differed by more than 1.0 D, so one extra run will improve reliability.' : 'We will run one more adaptive measurement to improve accuracy.'} (~5–10 min)</p>`)
      + restTip + tx('<p class="hint">준비되시면 ‘다음’을 눌러 주세요.</p>', '<p class="hint">Press “Next” when ready.</p>');
    $('#bNext').textContent = tx('다음', 'Next');
  } else {
    title = tx('잘하셨습니다', 'Nice work');
    h = tx(`<p>${total}단계 중 ${done}단계를 마쳤습니다. (남은 단계: ${left}개)</p>`, `<p>${done} / ${total} stages done. ${left} left.</p>`)
      + restTip
      + tx('<p class="hint">잠시 쉬신 뒤 준비되시면 ‘다음’을 눌러 주세요.</p>', '<p class="hint">Take a short break and press “Next” when ready.</p>');
    $('#bNext').textContent = tx('다음', 'Next');
  }
  if (info.saveFailed) {
    h += tx('<p class="hint warn" role="alert">지금 상태를 이 기기에 저장하지 못했습니다. 검사를 계속하시거나, ‘여기까지만 하기’를 누른 뒤 ‘결과 파일 저장’으로 지금까지의 결과를 보관해 주세요.</p>',
      '<p class="hint warn" role="alert">Could not save your progress on this device. You can keep going, or tap “Finish here” and then “Save result file” to keep your results so far.</p>');
  }
  $('#bTitle').textContent = title;
  $('#bBody').innerHTML = h;
}
function showBreak(kind, info = {}) {
  stopAll(); awaiting = null;
  if (kind !== 'examples-done' && kind !== 'gate-fallback') logEv('break', { kind });
  LAST_BREAK = { kind, info };
  renderBreakContent(kind, info);
  showPage('pgBreak');
}
$('#bNext').onclick = () => {
  if (!S) return;
  if (S.cur && S.cur.phase === 'gate-break') {
    showPage('pgTest');
    setTitle(runTitleOf(S.cur));
    setProg(0);
    setTNote(defaultNoteOf(S.cur));
    nextTrial();
    return;
  }
  if (S.idx < S.plan.length) startPlannedRun();
};
$('#bPractice').onclick = () => {
  if (!S) return;
  startPlannedRun({ kind: 'gate', practice: true, extra: false });
};
if ($('#bSaveLater')) $('#bSaveLater').onclick = () => pauseSessionForLater();
$('#bEnd').onclick = () => {
  if (!S) return;
  if (S.cur) {
    const C = S.cur;
    logEv('run-abandoned', { kind: C.kind, stopVia: 'end-session', phase: C.state?.phase, order: S.idx + 1, startedAt: C.startIso, trials: C.trials, state: C.state });
    clearCurTimers(C); S.cur = null; S.session.current = null;
  }
  const left = S.plan.length - S.idx;
  endSession(left > 0 ? `중간에 끝냄 (남은 측정 ${left}개)` : '계획한 측정 모두 마침');
};
if ($('#muteNowBtn')) $('#muteNowBtn').onclick = () => emergencyMute('button');
if ($('#restBtn')) $('#restBtn').onclick = () => takeShortRest();
$('#stopBtn').onclick = () => {
  const C = S?.cur || null; if (!C) return;
  const phase = C.phase || null;
  if (C.state.status !== 'running') {
    clearCurTimers(C);
    if ($('#resumeAudioWrap')) $('#resumeAudioWrap').hidden = true;
    finishRun();
    return;
  }
  if (C.ephemeralReplay) {
    clearCurTimers(C); stopAll(); awaiting = null; S.cur = null; S.token = null;
    showBreak('resume', { done: S.idx, total: S.plan.length, left: S.plan.length - S.idx });
    return;
  }
  const haltedPlay = phase === 'playing';
  if (haltedPlay) { stopAll(); S.token = null; IV_BTNS.forEach(b => { b.classList.remove('playing'); b.removeAttribute('aria-busy'); }); }
  const at = iso(), msg = tx('진행 중이던 구간은 취소하고 잠시 멈출까요?\n이미 마친 구간은 저장되어 있습니다.', 'Cancel the current run and pause?\nRuns you already finished are saved.');
  const go = confirm(msg);
  logEv('stop-dialog', { phase, text: msg, answer: go ? 'stop' : 'keep', openedAt: at, kind: C.kind, validCount: C.state.validCount });
  if (!go) {
    if (haltedPlay) {
      if (C.pend && !C.pend.recorded) recordAbandonedPending(C, 'stop-dialog-keep');
      C.replays++;
      logEv('trial-void', { kind: C.kind, why: 'stop-dialog-keep', trialId: C.pend?.id });
      if (document.hidden) { C.phase = 'voided'; C.needReplay = true; }
      else {
        C.phase = 'replay-wait';
        C.replayTimer = setTimeout(() => { C.replayTimer = null; if (S?.cur !== C) return; nextTrial(); }, 400);
      }
    }
    return;
  }
  if (C.restStartPt !== null && C.restStartPt !== undefined) {
    logEv('short-rest-end', { kind: C.kind, durS: +((performance.now() - C.restStartPt) / 1000).toFixed(1), endedBy: 'stop-button' });
    C.restStartPt = null;
  }
  if ((phase === 'loading' || phase === 'playing' || phase === 'awaiting') && C.pend && !C.pend.recorded) {
    recordAbandonedPending(C, 'stop-button');
  }
  logEv('run-abandoned', {
    runId: C.id, kind: C.kind, practice: C.practice, extra: C.extra, stopVia: 'stop-button', phase, order: S.idx + 1,
    startedAt: C.startIso, seed: C.seed, state: C.state, trials: C.trials, abandoned: C.abandoned, keepMonitor: keepMonSince(C.keepMonAtStart),
  });
  clearCurTimers(C); stopAll(); awaiting = null; S.session.current = null; S.token = null; S.cur = null; S.lastEnd = performance.now();
  saveStore();
  showBreak('stopped');
};

function planDone(customReason = null) {
  const sess = S.session;
  sess.paused = false; delete sess.resumeIdx;
  sess.end = iso();
  sess.endReason = customReason || '계획한 측정 모두 마침';
  sess.keepMonitor = keepMonSince(sess.keepMonAtStart);
  logEv('plan-done', { nRuns: sess.runs.length, reason: sess.endReason });
  saveStore();
  JUST = sess;
  S.offer = customReason ? null : makeOffer();
  if (!S.offer) { closeSession(); showEnd(sess, { offers: false }); return; }
  showEnd(sess, { offers: true });
}
function makeOffer() {
  const sess = S.session;
  const planObj = planById(sess.planId);
  const gateRun = (sess.runs || []).find(r => r.kind === 'gate');
  if (gateRun && !Analysis.gatePassed(gateRun)) return null;
  const summ = Analysis.sessionSummary(planObj, sess.runs || []);
  if (planObj.offerSecond && summ.nTests === 1 && summ.nNumeric >= 1) {
    return { kind: 'again' };
  }
  if (planObj.p8 && summ.p8 && summ.p8.thirdNeeded && !summ.p8.thirdDone) {
    return { kind: 'extra', diff12: summ.p8.diff12 };
  }
  return null;
}
function offerText(o) {
  if (!o) return '';
  const tail = tx('<p class="hint">한 번 더 진행하시면, 모두 끝난 뒤에 결과 파일을 저장해 주세요.</p>', '<p class="hint">If you do another run, please save your result file after finishing.</p>');
  if (o.kind === 'again') {
    return tx('<p><b>시간이 되시면 한 번 더 진행해 주세요.</b> 같은 방식으로 2차 측정을 진행하면 결과가 훨씬 정확해집니다 (약 5–10분).</p>',
      '<p><b>If you have time, please do one more run.</b> Completing a second run makes your threshold much more reliable (~5–10 min).</p>') + tail;
  }
  return tx(`<p><b>1·2차 결과 차이가 ${o.diff12.toFixed(2)} D로 1.0 D보다 큽니다.</b> P8 절차에 따라 3차 확인 측정을 한 번 더 진행하면 평균이 더 안정적입니다 (약 5–10분).</p>`,
    `<p><b>Your first two runs differed by ${o.diff12.toFixed(2)} D (&gt; 1.0 D).</b> Following the P8 rule, doing a 3rd run will make your average more reliable (~5–10 min).</p>`) + tail;
}
$('#againBtn').onclick = () => {
  if (!S?.offer) return;
  const o = S.offer, sess = S.session;
  sess.decisions.push({ at: iso(), what: o.kind === 'again' ? 'again-offer' : 'extra-offer', answer: 'yes' });
  sess.end = null; sess.endReason = null;
  const item = { kind: 'adaptive', practice: false, extra: o.kind === 'extra' };
  S.plan.push(item);
  sess.plan = S.plan.map(x => ({ ...x }));
  logEv('run-added', { extra: item.extra });
  S.offer = null; saveStore();
  showBreak('round', { extra: item.extra });
};
$('#finishBtn').onclick = () => {
  if (!S?.offer) return;
  const o = S.offer, sess = S.session;
  sess.decisions.push({ at: iso(), what: o.kind === 'again' ? 'again-offer' : 'extra-offer', answer: 'no' });
  S.offer = null; saveStore();
  closeSession();
  showEnd(sess, { offers: false });
};
function endSession(reason) {
  if (!S) return;
  const sess = S.session;
  clearCurTimers(S.cur); stopAll(); awaiting = null;
  sess.paused = false; delete sess.resumeIdx;
  sess.end = iso(); sess.endReason = reason; sess.keepMonitor = keepMonSince(sess.keepMonAtStart);
  logEv('session-end', { reason });
  saveStore();
  JUST = sess;
  closeSession();
  showEnd(sess, { offers: false });
}
function closeSession() {
  if (!S) return;
  logEv('session-close');
  S.session.updated = iso();
  saveStore();
  S = null;
  if (KEEPMON.open) { try { keepMonTick(); } catch { } }
  wakeOff();
}
$('#toHome').onclick = () => {
  if (S && S.offer) { S.session.decisions.push({ at: iso(), what: S.offer.kind === 'again' ? 'again-offer' : 'extra-offer', answer: 'left-page' }); S.offer = null; }
  if (S) closeSession();
  JUST = null; renderHome(); showPage('pgHome');
};

/* ───────────── 결과 (참가자) ───────────── */
function runRoleLabel(r, adIdx) {
  if (r.kind === 'gate') return r.result?.fallback ? tx('기본 구별 (D=1.1, 30회)', 'Basic (D=1.1, 30 trials)') : tx('연습 확인', 'Practice check');
  if (r.practice) return tx('연습 측정 (평균 제외)', 'Practice run (excl.)');
  return r.extra ? tx(`본 ${adIdx}차 (추가)`, `Main ${adIdx} (extra)`) : tx(`본 ${adIdx}차`, `Main ${adIdx}`);
}
function endTableHtml(sess) {
  const runs = sess.runs || [];
  const adRuns = runs.filter(r => r.kind === 'adaptive');
  const gateRun = runs.find(r => r.kind === 'gate');
  if (!adRuns.length && !(gateRun && gateRun.result?.fallback)) {
    return `<p>${tx('완료된 측정이 없습니다.', 'No completed runs.')}</p>`;
  }
  if (!adRuns.length && gateRun?.result?.fallback) {
    const fb = gateRun.result.fallback;
    const ci = fb.ci95 ? `${(100 * fb.ci95[0]).toFixed(1)}–${(100 * fb.ci95[1]).toFixed(1)}%` : '—';
    const pctTxt = fb.pct !== null ? `${fb.pct.toFixed(1)}% (${fb.k}/${fb.n})` : tx('자료 없음', 'No data');
    return `<table class="tbl"><tr><th>${tx('검사', 'Test')}</th><th>${tx('정답률 (D = 1.1)', 'Accuracy (D = 1.1)')}</th><th>${tx('95% 구간 · 참고', '95% CI · Note')}</th></tr>
      <tr><td class="hz">${tx('기본 구별 30회', 'Basic 30 trials')}</td><td><b>${esc(pctTxt)}</b></td><td>${esc(ci)}<small>${fb.pVsChance !== null ? `p = ${fb.pVsChance.toFixed(4)} (vs 50%)` : ''}</small></td></tr></table>`;
  }
  const planObj = planById(sess.planId);
  const summ = Analysis.sessionSummary(planObj, runs);
  let mainNo = 0;
  const body = adRuns.map(r => {
    if (!r.practice) mainNo++;
    const lbl = runRoleLabel(r, mainNo);
    const res = r.result || {};
    const flags = (res.flags || []).map(flagText).join(' · ');
    let valHtml;
    if (Analysis.INCLUDED.has(res.status) && fin(res.thr) !== null) {
      valHtml = `<b>${fmtD(res.thr)} D</b><small>RPO ${fmtRpo(res.thr)}${res.sdLast4 !== null ? ` · SD ${res.sdLast4.toFixed(2)}` : ''}</small>`;
    } else if (res.status === 'protocol_deviation' && fin(res.thrComputed) !== null) {
      valHtml = `${tx('평균 제외', 'Excluded')}<small>${tx('참고', 'ref')} ${fmtD(res.thrComputed)} D</small>`;
    } else {
      valHtml = `${tx('재지 못함', 'Not measured')}`;
    }
    const stHtml = `${esc(statusText(res.status))}${flags ? `<small>${esc(flags)}</small>` : ''}`;
    return `<tr><td class="hz">${esc(lbl)}</td><td>${valHtml}</td><td>${stHtml}</td></tr>`;
  }).join('');
  const avgRow = summ.nNumeric >= 2
    ? `<tr><td class="hz"><b>${tx(`본 측정 평균 (${summ.nNumeric}회)`, `Main average (${summ.nNumeric} runs)`)}</b></td><td><b>${fmtD(summ.mean)} D</b><small>RPO ${fmtRpo(summ.mean)}${summ.sd !== null ? ` · SD ${summ.sd.toFixed(2)}` : ''}</small></td><td>${summ.boundaryAffected ? esc(tx('경계 영향 측정 포함', 'Includes boundary-affected run')) : esc(tx('정상 완료', 'Normal complete'))}</td></tr>`
    : '';
  return `<table class="tbl"><tr><th>${tx('구분', 'Run')}</th><th>${tx('밀도 D (RPO)', 'Density D (RPO)')}</th><th>${tx('상태', 'Status')}</th></tr>${body}${avgRow}</table>`;
}
function niceMaxD(v) {
  const s = [3, 4, 5, 6, 8, 10, 12, 15, 20];
  return s.find(x => x >= v) || Math.min(20, Math.ceil(v));
}
function stairSvg(run, compact = true) {
  const valid = (run.trials || []).filter(t => t.valid);
  if (!valid.length) return '';
  const W = compact ? 320 : 620, H = compact ? 156 : 240, L = compact ? 36 : 48, R = 10, T = 12, B = 24;
  const maxD = niceMaxD(Math.max(2.5, ...valid.map(t => t.presentedTicks / 10)) + 0.5);
  const n = valid.length;
  const x = i => L + (W - L - R) * (n === 1 ? 0.5 : i / (n - 1));
  const y = d => T + (H - T - B) * (1 - d / maxD);
  const revs = run.state?.reversals || [];
  const revIds = new Set(revs.map(r => r.trialId));
  const keptIds = new Set(revs.slice(-4).map(r => r.trialId));
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${tx('계단 궤적 그림', 'Staircase trajectory chart')}">`;
  const step = maxD > 10 ? 4 : maxD > 5 ? 2 : 1;
  for (let d = 0; d <= maxD; d += step) {
    s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(d)}" y2="${y(d)}"/><text class="tick" x="${L - 5}" y="${y(d) + 4}" text-anchor="end">${d}</text>`;
  }
  s += `<line class="bound" x1="${L}" x2="${W - R}" y1="${y(1.1)}" y2="${y(1.1)}"/>`;
  s += `<polyline class="stair" points="${valid.map((t, i) => `${x(i).toFixed(1)},${y(t.presentedTicks / 10).toFixed(1)}`).join(' ')}"/>`;
  const thr = run.result?.thr;
  if (fin(thr) !== null) s += `<line class="thr" x1="${L}" x2="${W - R}" y1="${y(thr)}" y2="${y(thr)}"/>`;
  valid.forEach((t, i) => {
    const cx = x(i), cy = y(t.presentedTicks / 10);
    if (revIds.has(t.id)) {
      const rr = keptIds.has(t.id) ? 6.5 : 4.8;
      s += `<path class="${keptIds.has(t.id) ? 'rv-kept' : 'rv'}" d="M${cx},${cy - rr} L${cx + rr},${cy} L${cx},${cy + rr} L${cx - rr},${cy} Z"/>`;
    }
    s += `<circle class="${t.correct ? 'c1' : 'c0'}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${compact ? 2.6 : 3.2}"/>`;
  });
  return s + '</svg>';
}
function endChartHtml(sess) {
  const adRuns = (sess.runs || []).filter(r => r.kind === 'adaptive');
  if (!adRuns.length) return '';
  if (adRuns.length === 1) {
    return stairSvg(adRuns[0], false) + `<p class="hint">${tx('위로 갈수록 더 촘촘한 소리 변화를 구별한 것입니다. 초록 원 = 맞음, 빈 빨간 원 = 틀림, 파란 마름모 = 평균에 쓴 마지막 4회 반전, 점선 = 측정값(D).', 'Higher values mean discriminating denser spectro-temporal ripples. Green = correct, open red = incorrect, blue diamonds = last 4 reversals averaged, dashed line = threshold D.')}</p>`;
  }
  const summ = Analysis.sessionSummary(planById(sess.planId), sess.runs || []);
  const vals = adRuns.map(r => r.result?.thr).filter(v => fin(v) !== null);
  const maxD = niceMaxD(Math.max(4, ...vals, summ.mean || 0) + 0.8);
  const narrow = (window.innerWidth || 800) < 560;
  const W = narrow ? 360 : 620, H = narrow ? 230 : 260, L = narrow ? 48 : 56, R = 18, T = 18, B = 44;
  const x = i => L + (W - L - R) * ((i + 0.5) / adRuns.length);
  const y = d => T + (H - T - B) * (1 - d / maxD);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${tx('회차별 STRIPES 밀도 D 결과 그림', 'STRIPES threshold D chart across runs')}">`;
  const step = maxD > 10 ? 4 : maxD > 5 ? 2 : 1;
  for (let d = 0; d <= maxD; d += step) {
    s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(d)}" y2="${y(d)}"/><text class="tick" x="${L - 8}" y="${y(d) + 4}" text-anchor="end">${d} D</text>`;
  }
  if (fin(summ.mean) !== null && summ.nNumeric >= 2) {
    s += `<line class="thr" x1="${L}" x2="${W - R}" y1="${y(summ.mean)}" y2="${y(summ.mean)}"/>`;
  }
  let mainNo = 0;
  const pts = [];
  adRuns.forEach((r, i) => {
    if (!r.practice) mainNo++;
    const lbl = r.practice ? tx('연습', 'Prac') : tx(`${mainNo}차`, `Run ${mainNo}`);
    s += `<text class="tick" x="${x(i)}" y="${H - B + 18}" text-anchor="middle">${esc(lbl)}</text>`;
    const thr = r.result?.thr;
    if (fin(thr) !== null) {
      if (!r.practice && Analysis.isIncluded(r)) pts.push([x(i), y(thr)]);
      const cls = r.practice ? 'pt2' : (r.result?.status === 'analysis_window_boundary_affected' || (r.result?.flags || []).includes('unverified_vs_chance')) ? 'pt-ref' : 'pt';
      s += `<circle class="${cls}" cx="${x(i)}" cy="${y(thr)}" r="6.5"/>`;
      s += `<text class="tick" x="${x(i)}" y="${y(thr) - 10}" text-anchor="middle">${thr.toFixed(2)}</text>`;
    } else {
      const cx = x(i), cy = y(1.1);
      s += `<path class="ceil" d="M${cx - 7},${cy - 10} L${cx + 7},${cy - 10} L${cx},${cy} Z"/>`;
    }
  });
  if (pts.length > 1) s += `<polyline class="ln" points="${pts.map(p => p.join(',')).join(' ')}"/>`;
  s += `<text class="axl" x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">${tx('측정 회차 (클수록 촘촘한 변화 구별)', 'Run (higher D = finer discrimination)')}</text>`;
  return s + `</svg><p class="hint">${tx('채운 원 = 본 측정, 점선 원 = 경계·우연 참고 표시, 빈 원 = 연습 측정(평균 제외), 점선 가로선 = 본 측정 평균.', 'Filled circle = main run, dashed circle = flagged run, open circle = practice (excluded), dashed line = main mean.')}</p>`;
}

let SHOWN = null, JUST = null;
const evTo = (sess, type, detail = {}) => { sess.events.push({ t: iso(), s: null, type, ...detail }); sess.updated = iso(); };
function focusHtml(sess) {
  if (JUST !== sess) return '';
  sess.focusEndShown = true;
  return `<div class="mt"><p><b>${tx('오늘 검사할 때 집중은 잘 되셨나요?', 'How was your focus today?')}</b> <span class="opt">${tx('(선택 사항)', '(optional)')}</span></p><div class="choices three" id="focusPick" role="group" aria-label="${tx('집중도', 'Focus')}">${Object.keys(FOCUS).map(k => `<button class="choice${sess.focusEnd === k ? ' on' : ''}" type="button" data-v="${k}" aria-pressed="${sess.focusEnd === k ? 'true' : 'false'}">${esc(focusName(k))}</button>`).join('')}</div></div>`;
}
function showEnd(sess, opt = {}) {
  SHOWN = sess;
  const offers = !!(opt.offers && S && S.session === sess && S.offer);
  $('#endTitle').textContent = offers
    ? (S.offer.kind === 'extra' ? tx('2차 검사 완료! 수고하셨습니다', 'Run 2 complete! Well done') : tx('1차 검사 완료! 수고하셨습니다', 'Run 1 complete! Well done'))
    : tx('수고하셨습니다', 'All done! Thank you');
  $('#endWho').textContent = [sess.code || tx('번호 없음', 'No ID'), earName(sess.ear), pathName(sess.path), localTime(sess.start)].filter(Boolean).join(' · ');
  $('#endTable').innerHTML = endTableHtml(sess);
  $('#endChart').innerHTML = endChartHtml(sess);

  const summ = Analysis.sessionSummary(planById(sess.planId), sess.runs || []);
  const notes = [tx('숫자(밀도 D, RPO = D/5)가 클수록 더 촘촘한 소리 변화를 구별했다는 뜻입니다.', 'Higher numbers (density D, RPO = D/5) mean discriminating finer spectro-temporal changes.')];
  if (summ.nNumeric === 1) notes.push(tx('한 번만 측정한 값은 참고용입니다. 두 번 이상 측정하면 평균이 더 안정적입니다.', 'A single run is for reference only. Completing two or more runs improves reliability.'));
  if (summ.boundaryAffected) notes.push(tx('경계(1.1 또는 20.0)에 닿은 측정이 포함되어 있습니다. 해석 시 참고해 주세요.', 'One or more runs touched the 1.1 or 20.0 boundary; interpret with caution.'));
  if ((sess.runs || []).some(r => r.kind === 'gate' && r.result?.fallback)) {
    notes.push(tx('연습 확인을 통과하지 못해 가장 쉬운 소리(D = 1.1) 30회 정답률(%)로 결과를 표시했습니다. 밀도 수치로 바꾸지 않습니다.', 'Because the practice check was not passed, results are shown as percent correct over 30 trials at D = 1.1 rather than a density threshold.'));
  }
  if (sess.trainingSkipped) {
    notes.push(tx('연습 문제(예시 6회 · 확인 5회) 없이 바로 본 검사를 진행했습니다.', 'Practice trials (6 examples + 5-trial check) were skipped; the main test started directly.'));
  }
  notes.push(tx('이 결과는 의학적 진단이 아닙니다. 음성처리기 설정 변경은 반드시 청능사와 상의해 주세요.', 'These results are not a medical diagnosis. Talk to your audiologist before changing any sound processor settings.'));
  $('#endNotes').innerHTML = notes.map(t => `<p>${esc(t)}</p>`).join('') + focusHtml(sess);
  $('#againBox').hidden = !offers;
  $('#againText').innerHTML = offers ? offerText(S.offer) : '';
  if (!opt.keepState) $('#sendState').textContent = '';
  $('#shareFile').hidden = !canShareFile('STRIPES.json', 'application/json');
  $('#shareReport').hidden = !canShareFile('STRIPES_report.html', 'text/html');
  showPage('pgEnd', opt);
}
$('#endNotes').addEventListener('click', e => {
  const b = e.target.closest ? e.target.closest('.choice') : e.target;
  if (!b || !b.dataset || !b.dataset.v || !SHOWN || JUST !== SHOWN) return;
  SHOWN.focusEnd = b.dataset.v; SHOWN.focusEndAt = iso();
  $$('#focusPick .choice').forEach(x => { const on = x.dataset.v === SHOWN.focusEnd; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  if (S && S.session === SHOWN) logEv('focus-end', { v: SHOWN.focusEnd }); else evTo(SHOWN, 'focus-end', { v: SHOWN.focusEnd });
  saveStore();
});

/* ── 결과 파일 · 공유 · 요약 복사 ── */
const stamp = t => { const d = t ? new Date(t) : new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}-${z(d.getMinutes())}`; };
const asciiCode = s => String(s || '').replace(/[^0-9A-Za-z_-]/g, '') || 'anon';
function exportObj(sessions) { return { format: FORMAT, formatVersion: FORMAT_VERSION, app: APP_VERSION, exportedAt: iso(), procKey: PROC_KEY, sessions }; }
function fileNameFor(sessions, kind) {
  if (kind === 'all') return `STRIPES_all_${stamp()}.json`;
  const s = sessions[0];
  return `STRIPES_${asciiCode(s.code)}_${s.ear || 'X'}_${stamp(s.start)}.json`;
}
function reportFileNameFor(sessions, kind) {
  if (kind === 'all' || sessions.length > 1) return `STRIPES_report_all_${stamp()}.html`;
  const s = sessions[0];
  return `STRIPES_report_${asciiCode(s.code)}_${s.ear || 'X'}_${stamp(s.start)}.html`;
}
const DOWNLOAD_REVOKE_MS = 60000;
function download(name, text, type) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([text], { type }));
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch { } }, DOWNLOAD_REVOKE_MS);
}
function saveFile(sessions, kind) {
  if (!sessions.length) { alert(tx('저장할 결과가 없습니다.', 'There are no results to save.')); return; }
  const name = fileNameFor(sessions, kind);
  download(name, JSON.stringify(exportObj(sessions), null, 1), 'application/json');
  for (const s of sessions) { (s.exports ||= []).push({ at: iso(), how: kind === 'all' ? 'file-all' : 'file', name }); }
  saveStore();
  return name;
}
function canShareFile(name = 'STRIPES.json', type = 'application/json') {
  try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [new File(['{}'], name, { type })] })); } catch { return false; }
}
function summaryText(sess) {
  const lines = [tx('STRIPES 검사 결과', 'STRIPES Test Results'), [sess.code || tx('번호 없음', 'No ID'), earName(sess.ear), pathName(sess.path), localTime(sess.start)].filter(Boolean).join(' · ')];
  const adRuns = (sess.runs || []).filter(r => r.kind === 'adaptive');
  let mainNo = 0;
  for (const r of adRuns) {
    if (!r.practice) mainNo++;
    const lbl = runRoleLabel(r, mainNo);
    const thr = r.result?.thr;
    lines.push(`${lbl}: ${fin(thr) !== null ? `${fmtD(thr)} D (RPO ${fmtRpo(thr)})` : statusText(r.result?.status)}`);
  }
  const summ = Analysis.sessionSummary(planById(sess.planId), sess.runs || []);
  if (summ.nNumeric >= 2) lines.push(`${tx('평균', 'Mean')}: ${fmtD(summ.mean)} D (RPO ${fmtRpo(summ.mean)})`);
  const gt = (sess.runs || []).find(r => r.kind === 'gate');
  if (!adRuns.length && gt?.result?.fallback) {
    const fb = gt.result.fallback;
    lines.push(`${tx('기본 구별 D=1.1', 'Basic D=1.1')}: ${fb.pct !== null ? `${fb.pct.toFixed(1)}% (${fb.k}/${fb.n})` : '—'}`);
  }
  lines.push(`(${tx('앱', 'App')} ${APP_VERSION})`);
  return lines.join('\n');
}
$('#saveFile').onclick = () => { if (!SHOWN) return; const name = saveFile([SHOWN], 'one'); if (name) $('#sendState').textContent = tx(`저장했습니다: ${name} (다운로드 폴더)`, `Saved: ${name} (Downloads folder)`); };
$('#saveReport').onclick = () => {
  if (!SHOWN) return;
  const name = saveSpecialistReport([SHOWN], 'one', null, true);
  if (name) $('#sendState').textContent = tx(`저장했습니다: ${name} (브라우저에서 열어 인쇄·PDF로 저장해 전문가께 전달하실 수 있습니다)`, `Saved: ${name} (open in a browser to print or save as PDF for your audiologist or CI engineer)`);
};
$('#shareFile').onclick = async () => {
  if (!SHOWN) return;
  const name = fileNameFor([SHOWN], 'one'), file = new File([JSON.stringify(exportObj([SHOWN]), null, 1)], name, { type: 'application/json' });
  try {
    await navigator.share({ files: [file], title: tx('STRIPES 검사 결과', 'STRIPES Test Results'), text: summaryText(SHOWN) });
    (SHOWN.exports ||= []).push({ at: iso(), how: 'share', name }); saveStore();
    $('#sendState').textContent = tx('공유했습니다.', 'Shared.');
  } catch (e) { $('#sendState').textContent = e && e.name === 'AbortError' ? '' : tx('공유 기능을 사용할 수 없습니다. ‘결과 파일 저장’을 눌러 주세요.', 'Direct sharing is unavailable. Please tap “Save result file”.'); }
};
$('#shareReport').onclick = async () => {
  if (!SHOWN) return;
  const name = reportFileNameFor([SHOWN], 'one'), file = new File([specialistReportHtml([SHOWN])], name, { type: 'text/html' });
  try {
    await navigator.share({ files: [file], title: tx('STRIPES 검사 전문가 참고 보고서', 'STRIPES Test Specialist Reference Report'), text: summaryText(SHOWN) });
    (SHOWN.exports ||= []).push({ at: iso(), how: 'share-report', name }); saveStore();
    $('#sendState').textContent = tx('전문가용 보고서를 공유했습니다.', 'Specialist report shared.');
  } catch (e) { $('#sendState').textContent = e && e.name === 'AbortError' ? '' : tx('공유 기능을 사용할 수 없습니다. ‘전문가용 보고서 저장’을 눌러 주세요.', 'Direct sharing is unavailable. Please tap “Save specialist report”.'); }
};
$('#copyText').onclick = async () => {
  if (!SHOWN) return;
  const t = summaryText(SHOWN);
  let ok = false;
  try { await navigator.clipboard.writeText(t); ok = true; } catch { }
  if (!ok) {
    try { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch { }
  }
  if (ok) { (SHOWN.exports ||= []).push({ at: iso(), how: 'copy-text' }); saveStore(); }
  $('#sendState').textContent = ok ? tx('요약을 복사했습니다. 메신저나 메모장에 붙여 넣어 사용하세요. (자세한 기록은 결과 파일에만 들어 있습니다)', 'Summary copied. Paste it into a message. (Full trial data is only in the saved file.)') : tx('복사하지 못했습니다. ‘결과 파일 저장’을 눌러 주세요.', 'Copy failed. Please tap “Save result file”.');
};

/* ───────────── 받은 결과 보기 (청능사 · 연구자용) ───────────── */
const VIEW = { sessions: [], rendered: new Set() };
const sStr = (v, max = 500) => typeof v === 'string' ? v.slice(0, max) : '';
const sStrN = (v, max = 500) => typeof v === 'string' && v.length ? v.slice(0, max) : null;
const numArr = a => Array.isArray(a) ? a.map(fin).filter(x => x !== null) : [];
const strArr = (a, max = 120) => Array.isArray(a) ? a.filter(x => typeof x === 'string').map(x => x.slice(0, max)) : [];

function sanitizeTrial(t) {
  if (!t || typeof t !== 'object') return null;
  const pt = fin(t.presentedTicks); if (pt === null) return null;
  const out = {
    id: sStr(t.id, 60) || uid(),
    at: sStr(t.at, 40),
    phase: sStr(t.phase, 24),
    presentedTicks: pt,
    valid: t.valid === true,
    invalidReason: sStrN(t.invalidReason, 60),
    rngBefore: sStr(t.rngBefore, 40),
    targetPos: t.targetPos === 'A' || t.targetPos === 'B' ? t.targetPos : '',
    roves: numArr(t.roves).slice(0, 3),
    rngAfter: sStr(t.rngAfter, 40),
    assets: strArr(t.assets, 60).slice(0, 3),
    srcSha: Array.isArray(t.srcSha) ? strArr(t.srcSha, 80).slice(0, 3) : null,
    pcmSha: Array.isArray(t.pcmSha) ? strArr(t.pcmSha, 80).slice(0, 3) : null,
    rmsDb: Array.isArray(t.rmsDb) ? numArr(t.rmsDb).slice(0, 3) : null,
    peakDb: Array.isArray(t.peakDb) ? numArr(t.peakDb).slice(0, 3) : null,
    nDiff: Array.isArray(t.nDiff) ? numArr(t.nDiff).slice(0, 3) : null,
    decodeOk: t.decodeOk === true,
    exactDecodeOk: t.exactDecodeOk === true,
    response: t.response === 'A' || t.response === 'B' ? t.response : null,
    unsure: t.unsure === true,
    correct: t.valid ? t.correct === true : null,
    inp: sStrN(t.inp, 20),
    rt: fin(t.rt),
    rtFromTrialStart: fin(t.rtFromTrialStart),
    replacesTrialId: sStrN(t.replacesTrialId, 60),
    earlyInputs: Array.isArray(t.earlyInputs) ? t.earlyInputs.slice(0, 50) : [],
    sr: fin(t.sr),
    timing: t.timing && typeof t.timing === 'object' ? {
      clockRate: fin(t.timing.clockRate), driftMs: fin(t.timing.driftMs), late: t.timing.late === true,
      latMs: fin(t.timing.latMs), hid: t.timing.hid === true, limiterMinDb: fin(t.timing.limiterMinDb),
      kOkAgoMs: fin(t.timing.kOkAgoMs), kGapOpen: t.timing.kGapOpen === true,
    } : null,
    tr: t.tr && typeof t.tr === 'object' ? { ...t.tr } : null,
  };
  return out;
}
function sanitizeRun(r) {
  if (!r || typeof r !== 'object') return null;
  const kind = r.kind === 'gate' ? 'gate' : r.kind === 'adaptive' ? 'adaptive' : null;
  if (!kind) return null;
  const trials = Array.isArray(r.trials) ? r.trials.map(sanitizeTrial).filter(Boolean) : [];
  const abandoned = Array.isArray(r.abandoned) ? r.abandoned.filter(x => x && typeof x === 'object').map(x => ({
    trialId: sStr(x.trialId, 60), rngBefore: sStr(x.rngBefore, 40), targetPos: x.targetPos === 'A' || x.targetPos === 'B' ? x.targetPos : '',
    roves: numArr(x.roves).slice(0, 3), rngAfter: sStr(x.rngAfter, 40), presentedTicks: fin(x.presentedTicks), why: sStr(x.why, 40),
  })) : [];
  const out = {
    id: sStr(r.id, 60) || uid(), kind, practice: r.practice === true, extra: r.extra === true,
    order: finOr(r.order, 0), t: sStr(r.t, 40), startedAt: sStr(r.startedAt, 40),
    durS: fin(r.durS), breakBeforeS: fin(r.breakBeforeS), sinceSessionStartS: fin(r.sinceSessionStartS),
    seed: sStr(r.seed, 40), rngAlgo: sStr(r.rngAlgo, 30) || Rng.ALGO, clockOverride: r.clockOverride === true,
    state: r.state && typeof r.state === 'object' ? JSON.parse(JSON.stringify(r.state)) : null,
    trials, abandoned, endReason: sStrN(r.endReason, 60), stopVia: sStrN(r.stopVia, 40),
    result: r.result && typeof r.result === 'object' ? JSON.parse(JSON.stringify(r.result)) : null,
    audit: r.audit && typeof r.audit === 'object' ? { ok: r.audit.ok === true, issues: strArr(r.audit.issues, 200) } : null,
    app: sStr(r.app, 60),
    audio: r.audio && typeof r.audio === 'object' ? { sampleRate: fin(r.audio.sampleRate), stimRate: fin(r.audio.stimRate), outputLatencyMs: fin(r.audio.outputLatencyMs) } : null,
    keepMonitor: r.keepMonitor && typeof r.keepMonitor === 'object' ? { gaps: Array.isArray(r.keepMonitor.gaps) ? r.keepMonitor.gaps.slice(0, 200) : [], openAtEnd: r.keepMonitor.openAtEnd ? { from: sStr(r.keepMonitor.openAtEnd.from, 40) } : null } : null,
  };
  return out;
}
function sanitizeSession(raw, strict = true) {
  if (!raw || typeof raw !== 'object') { if (strict) throw new Error(tx('회기 형식이 올바르지 않음', 'Invalid session structure')); raw = {}; }
  const id = sStr(raw.id, 80) || (strict ? '' : uid());
  if (!id) throw new Error(tx('회기 ID 없음', 'Missing session ID'));
  const info0 = (raw.info && typeof raw.info === 'object') ? raw.info : {};
  const env0 = (raw.env && typeof raw.env === 'object') ? raw.env : {};
  const aud0 = (env0.audio && typeof env0.audio === 'object') ? env0.audio : {};
  const b0 = (raw.build && typeof raw.build === 'object') ? raw.build : {};
  const km0 = (raw.keepMonitor && typeof raw.keepMonitor === 'object') ? raw.keepMonitor : null;
  const ka0 = (raw.keepalive && typeof raw.keepalive === 'object') ? raw.keepalive : null;
  const oc0 = (raw.onsetCheck && typeof raw.onsetCheck === 'object') ? raw.onsetCheck : null;
  const st0 = (raw.setup && typeof raw.setup === 'object') ? raw.setup : {};
  const bk0 = (raw.bank && typeof raw.bank === 'object') ? raw.bank : {};
  const events = Array.isArray(raw.events) ? raw.events.filter(e => e && typeof e === 'object').map(e => ({
    t: sStr(e.t, 40), s: fin(e.s), type: sStr(e.type, 40), kind: sStrN(e.kind, 24), stopVia: sStrN(e.stopVia, 40),
    from: sStrN(e.from, 40), durS: fin(e.durS) ?? undefined, why: sStrN(e.why, 120),
    trials: Array.isArray(e.trials) ? e.trials.slice(0, 250) : undefined,
  })) : [];
  let onsetCheck = null;
  if (oc0) {
    const ot = Array.isArray(oc0.trials) ? oc0.trials.filter(t => t && typeof t === 'object').map(t => ({
      silenceBeforeMs: finOr(t.silenceBeforeMs, 3000), resp: finOr(t.resp, 0),
      first: ['yes', 'no', 'unsure'].includes(t.first) ? t.first : null, replays: finOr(t.replays, 0),
    })) : [];
    onsetCheck = { skipped: oc0.skipped === true, trials: ot, summary: summarizeOnset(ot) };
  }
  return {
    id, format: sStr(raw.format, 40) || FORMAT, formatVersion: finOr(raw.formatVersion, 1),
    app: sStr(raw.app, 60), start: sStr(raw.start, 40), end: sStrN(raw.end, 40), endReason: sStrN(raw.endReason, 120),
    code: sStrN(raw.code, 40), ear: sStrN(raw.ear, 10), path: sStrN(raw.path, 20), osVolume: fin(raw.osVolume),
    info: { age: sStrN(info0.age, 20), ciYears: sStrN(info0.ciYears, 20), onset: sStrN(info0.onset, 20), maker: sStrN(info0.maker, 30), note: sStrN(info0.note, 200) },
    procKey: sStr(raw.procKey, 160) || PROC_KEY,
    protocolId: sStr(raw.protocolId, 60) || PROTOCOL.protocol_id,
    configSha256: sStrN(raw.configSha256, 80),
    planId: VALID_PLANS.has(raw.planId) ? raw.planId : 'p8',
    trainingSkipped: raw.trainingSkipped === true,
    bank: { manifestSha256: sStrN(bk0.manifestSha256, 80), version: sStr(bk0.version, 60) || PROTOCOL.stimulus.version, nStripes: finOr(bk0.nStripes, 3800) },
    runs: Array.isArray(raw.runs) ? raw.runs.map(sanitizeRun).filter(Boolean) : [],
    events,
    setup: {
      noise: Array.isArray(st0.noise) ? st0.noise.filter(x => x && typeof x === 'object').map(x => ({ rmsDb: fin(x.rmsDb), density: fin(x.density) })) : [],
      demo: Array.isArray(st0.demo) ? st0.demo.filter(x => x && typeof x === 'object').map(x => ({ kind: sStr(x.kind, 16) })) : [],
    },
    keepalive: ka0 ? {
      mode: sStr(ka0.mode, 24), configMode: sStr(ka0.configMode, 24), userOff: ka0.userOff === true, warmupWaitedMs: finOr(ka0.warmupWaitedMs, 0),
      stateAtStart: ka0.stateAtStart && typeof ka0.stateAtStart === 'object' ? { wall: sStrN(ka0.stateAtStart.wall, 40) } : null,
    } : null,
    onsetCheck,
    env: {
      platform: sStr(env0.platform, 80), screen: sStr(env0.screen, 40), window: sStr(env0.window, 40),
      origin: sStr(env0.origin, 160), secure: env0.secure === true,
      audio: { sampleRate: fin(aud0.sampleRate), stimRate: fin(aud0.stimRate), baseLatencyMs: fin(aud0.baseLatencyMs), outputLatencyMs: fin(aud0.outputLatencyMs) },
    },
    build: {
      sha256: sStrN(b0.sha256, 80),
      verified: b0.verified && typeof b0.verified === 'object' ? { status: sStr(b0.verified.status, 30), differ: strArr(b0.verified.differ, 60) } : null,
      differ: strArr(b0.differ, 60),
    },
    keepMonitor: km0 ? { polls: fin(km0.polls), ok: fin(km0.ok), buffer: fin(km0.buffer), db18Min: fin(km0.db18Min), db18Max: fin(km0.db18Max) } : null,
    focusEnd: sStrN(raw.focusEnd, 20),
    updated: sStrN(raw.updated, 40),
  };
}
function sessionKeepKey(s) {
  if (!s || !s.keepalive) return 'legacy-none';
  return s.keepalive.userOff ? 'off' : (s.keepalive.mode || 'legacy-none');
}
function keepModeLabel(k) {
  const ko = { tone18all: '18 Hz 유지 신호 (연속)', silence_loop: '무음 MP3 반복 (P6 방식)', off: '유지 신호 끔 (사용자 선택)', 'legacy-none': '유지 신호 정보 없음' };
  const en = { tone18all: '18 Hz keepalive (continuous)', silence_loop: 'Silence MP3 loop (P6)', off: 'Keepalive off (user)', 'legacy-none': 'No keepalive info' };
  return (LANG === 'en' ? en[k] : ko[k]) || k;
}
function buildStatusHtml(s) {
  const vs = s.build?.verified?.status, df = s.build?.differ;
  return (vs === 'pass' || vs === 'pass-code' ? `<span class="good">${esc(verifiedText(vs))}</span>` : s.build?.sha256 ? esc(verifiedText(vs) || tx('검산 기록과 다른 코드', 'Code differs from verification record')) + (s.build.verified?.differ?.length ? ` (${esc(s.build.verified.differ.join(', '))})` : '') : tx('코드 확인 못 함(파일로 연 화면 등)', 'Code not verified (e.g. opened from file://)'))
    + (df && df.length ? ` · ${tx('화면이 받은 파일 ≠ 서버 파일', 'Loaded file ≠ server file')}: ${esc(df.join(', '))}` : '');
}
function bankCheckOfRun(run) {
  const valid = (run.trials || []).filter(t => t.valid);
  if (!valid.length) return { ok: false, none: true, n: 0, okN: 0, exactN: 0 };
  const okN = valid.filter(t => t.decodeOk && Array.isArray(t.srcSha) && t.srcSha.length === 3).length;
  const exactN = valid.filter(t => t.exactDecodeOk).length;
  return { ok: okN === valid.length, none: false, n: valid.length, okN, exactN };
}
function posBiasText(run) {
  const direct = (run.trials || []).filter(t => t.valid && !t.unsure);
  if (!direct.length) return '—';
  const aT = direct.filter(t => t.targetPos === 'A'), bT = direct.filter(t => t.targetPos === 'B');
  const aS = aT.length ? `${aT.filter(t => t.correct).length}/${aT.length}` : '-';
  const bS = bT.length ? `${bT.filter(t => t.correct).length}/${bT.length}` : '-';
  return `A:${aS} · B:${bS}`;
}

function viewSessHtml(s, src) {
  const runs = (s.runs || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const vf = buildStatusHtml(s);
  const summ = Analysis.sessionSummary(planById(s.planId), runs);
  let mainNo = 0;
  const rowsH = runs.map(r => {
    if (r.kind === 'adaptive' && !r.practice) mainNo++;
    const au = Analysis.audit(r, PROTOCOL);
    const bk = bankCheckOfRun(r);
    const res = r.result || {};
    const thrTxt = r.kind === 'gate'
      ? (res.fallback ? `${res.fallback.pct !== null ? res.fallback.pct.toFixed(1) + '%' : '—'} (${res.fallback.k}/${res.fallback.n})` : statusText(res.status))
      : (fin(res.thr) !== null ? `${fmtD(res.thr)} D` : (fin(res.thrComputed) !== null ? `(${tx('참고', 'ref')} ${fmtD(res.thrComputed)})` : '—'));
    const rpoTxt = r.kind === 'adaptive' && fin(res.thr) !== null ? fmtRpo(res.thr) : '—';
    const flags = (res.flags || []).map(flagText).join(', ');
    const valid = (r.trials || []).filter(t => t.valid);
    const nUnsure = valid.filter(t => t.unsure).length;
    const pTxt = fin(res.pVsChance) !== null ? `p=${res.pVsChance.toFixed(3)}` : '—';
    return `<tr><td>${esc(r.order)}</td><td>${esc(runRoleLabel(r, mainNo))}</td><td><b>${esc(thrTxt)}</b></td><td>${esc(rpoTxt)}</td>
      <td>${fin(res.sdLast4) !== null ? res.sdLast4.toFixed(2) : '—'}</td><td>${esc(statusText(res.status))}${flags ? `<small>${esc(flags)}</small>` : ''}</td>
      <td>${valid.length}${nUnsure ? ` (${tx('모름', 'uns')} ${nUnsure})` : ''}</td><td>${esc(pTxt)}</td><td>${fin(r.durS) !== null ? (r.durS / 60).toFixed(1) : '—'}</td>
      <td class="${au.ok ? 'good' : 'bad'}">${au.ok ? tx('일치', 'Match') : esc(au.issues[0] || tx('불일치', 'Mismatch'))}</td>
      <td class="${bk.ok ? 'good' : 'bad'}">${bk.none ? '—' : bk.ok ? tx(`통과 (${bk.exactN}/${bk.n} 정확)`, `OK (${bk.exactN}/${bk.n} exact)`) : `${bk.okN}/${bk.n}`}</td>
      <td>${esc(posBiasText(r))}</td></tr>`;
  }).join('');
  const ab = (s.events || []).filter(e => e.type === 'run-abandoned').length;
  const gaps = (s.events || []).filter(e => e.type === 'keep-gap-start').length;
  const kk = sessionKeepKey(s), oc = s.onsetCheck;
  const ocTxt = oc ? (oc.skipped ? tx('소리 점검: 건너뜀', 'Onset: skipped')
    : `${tx('소리 점검', 'Onset')}: ${esc(onsetVerdictText(oc.summary?.verdict || ''))} (${esc((oc.summary?.resp || []).join(','))})`) : '';
  const meanTxt = summ.nNumeric >= 2 ? ` · <b>${tx('본 평균', 'Main mean')} ${fmtD(summ.mean)} D (RPO ${fmtRpo(summ.mean)})</b>` : '';
  const meta = [`${esc(localTime(s.start))} – ${s.end ? esc(localTime(s.end)) : tx('끝 없음', 'no end')}`, esc(endReasonText(s.endReason || '')), `${tx('앱', 'App')} ${esc(s.app || '')}`, vf,
    s.trainingSkipped ? tx('연습 생략(바로 본 검사)', 'Practice skipped (direct)') : '',
    `${tx('유지 신호', 'Keepalive')}: ${esc(keepModeLabel(kk))}`, ocTxt,
    `${tx('표본화', 'SR')} ${esc(s.env?.audio?.sampleRate ?? '?')} Hz`, `${tx('볼륨', 'Vol')} ${esc(s.osVolume ?? tx('모름', '?'))}`,
    ab ? `${tx('중단 구간', 'Abandoned')} ${ab}` : '', gaps ? `<span class="bad">${tx('출력 끊김', 'Audio gaps')} ${gaps}</span>` : '',
    s.focusEnd ? `${tx('집중', 'Focus')} ${esc(focusName(s.focusEnd))}` : '',
    s.info && (s.info.age || s.info.ciYears || s.info.onset || s.info.maker) ? `${tx('나이', 'Age')} ${esc(ageName(s.info.age) || '-')} · ${tx('사용', 'CI')} ${esc(yearsName(s.info.ciYears) || '-')} · ${tx('시작', 'Onset')} ${esc(onsetName(s.info.onset) || '-')} · ${tx('회사', 'Brand')} ${esc(makerName(s.info.maker) || '-')}` : '',
    s.info?.note ? `${tx('메모', 'Note')}: ${esc(s.info.note)}` : '', src ? `${tx('파일', 'File')} ${esc(src)}` : ''].filter(Boolean).join(' · ');

  const adRuns = runs.filter(r => r.kind === 'adaptive');
  let fMain = 0;
  return `<div class="card vsess"><h3>${esc(s.code || tx('번호 없음', 'No ID'))} · ${esc(earName(s.ear))} · ${esc(pathName(s.path))}${meanTxt}</h3><p class="meta">${meta}</p>
    <div class="tablewrap"><table class="tbl dense"><tr><th>#</th><th>${tx('구분', 'Stage')}</th><th>${tx('역치 D', 'Thr D')}</th><th>RPO</th><th>${tx('반전 SD', 'Last4 SD')}</th><th>${tx('상태', 'Status')}</th><th>${tx('유효 시행', 'Valid')}</th><th>${tx('우연 p', 'p vs 50%')}</th><th>${tx('분', 'Min')}</th><th>${tx('기록 대조', 'Audit')}</th><th>${tx('음원 검증', 'Bank')}</th><th>${tx('A/B 맞힘 (모름 제외)', 'A/B (excl. unsure)')}</th></tr>${rowsH}</table></div>
    ${adRuns.length ? `<div class="stairs">${adRuns.map(r => { if (!r.practice) fMain++; const t = r.result?.thr; return `<figure>${stairSvg(r, true)}<figcaption>${esc(runRoleLabel(r, fMain))} · ${fin(t) !== null ? `${fmtD(t)} D (RPO ${fmtRpo(t)})` : esc(statusText(r.result?.status))}</figcaption></figure>`; }).join('')}</div>` : ''}</div>`;
}

const COMP_STYLES = [
  { sym: '●', mk: (x, y) => `<circle cx="${x}" cy="${y}" r="6" fill="currentColor" stroke="var(--panel)" stroke-width="1.5"/>` },
  { sym: '■', mk: (x, y) => `<rect x="${x - 5.2}" y="${y - 5.2}" width="10.4" height="10.4" fill="currentColor" stroke="var(--panel)" stroke-width="1.5"/>` },
  { sym: '▲', mk: (x, y) => `<path d="M${x},${y - 6.5} L${x + 6.5},${y + 5.5} L${x - 6.5},${y + 5.5} Z" fill="currentColor" stroke="var(--panel)" stroke-width="1.5"/>` },
  { sym: '◆', mk: (x, y) => `<path d="M${x},${y - 6.5} L${x + 6.5},${y} L${x},${y + 6.5} L${x - 6.5},${y} Z" fill="currentColor" stroke="var(--panel)" stroke-width="1.5"/>` },
];
function compareChartSvg(items) {
  const summaries = items.map(it => Analysis.sessionSummary(planById(it.s.planId), it.s.runs || []));
  const allVals = summaries.flatMap(sm => sm.values);
  if (!allVals.length) return '';
  const maxD = niceMaxD(Math.max(4, ...allVals) + 0.8);
  const W = 680, H = 260, L = 56, R = 20, T = 18, B = 48;
  const x = i => L + (W - L - R) * ((i + 0.5) / items.length);
  const y = d => T + (H - T - B) * (1 - d / maxD);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${tx('같은 참가 번호 회기 비교 그림', 'Session comparison chart')}">`;
  const step = maxD > 10 ? 4 : maxD > 5 ? 2 : 1;
  for (let d = 0; d <= maxD; d += step) s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(d)}" y2="${y(d)}"/><text class="tick" x="${L - 8}" y="${y(d) + 4}" text-anchor="end">${d} D</text>`;
  const meanPts = [];
  items.forEach((it, idx) => {
    const sm = summaries[idx], cx = x(idx), st = COMP_STYLES[idx % COMP_STYLES.length];
    s += `<text class="tick" x="${cx}" y="${H - B + 18}" text-anchor="middle">#${idx + 1} ${esc(earName(it.s.ear))}</text>`;
    s += `<g class="cs${idx % 4}">`;
    sm.values.forEach((v, k) => {
      const dx = (k - (sm.values.length - 1) / 2) * 12;
      s += `<circle cx="${cx + dx}" cy="${y(v)}" r="4.5" fill="var(--panel)" stroke="currentColor" stroke-width="2"/>`;
    });
    if (fin(sm.mean) !== null) {
      meanPts.push([cx, y(sm.mean)]);
      s += st.mk(cx, y(sm.mean));
      s += `<text class="tick" x="${cx}" y="${y(sm.mean) - 11}" text-anchor="middle">${sm.mean.toFixed(2)}</text>`;
    }
    s += '</g>';
  });
  if (meanPts.length > 1) s += `<polyline class="ln" points="${meanPts.map(p => p.join(',')).join(' ')}"/>`;
  s += `<text class="axl" x="${(L + W - R) / 2}" y="${H - 8}" text-anchor="middle">${tx('회기 순서 (채운 기호 = 회기 평균 D · 빈 원 = 개별 본 측정)', 'Session order (filled = session mean D · open = individual main runs)')}</text>`;
  return s + '</svg>';
}
function groupCompareHtml(code, keepKey, items) {
  const summaries = items.map(it => Analysis.sessionSummary(planById(it.s.planId), it.s.runs || []));
  const showDiff = items.length === 2 && fin(summaries[0].mean) !== null && fin(summaries[1].mean) !== null;
  const rows = items.map((it, i) => {
    const sm = summaries[i], st = COMP_STYLES[i % COMP_STYLES.length];
    const meanCell = fin(sm.mean) !== null
      ? `<b>${fmtD(sm.mean)} D</b> (RPO ${fmtRpo(sm.mean)})<small>${sm.nNumeric}${tx('회 평균', ' run(s)')}${sm.nNumeric === 1 ? tx(' · 참고값', ' · ref') : ''}</small>`
      : tx('수치 없음', 'No numeric threshold');
    return `<tr><td><span class="cs${i % 4}">${st.sym}</span> #${i + 1}</td><td>${esc(localTime(it.s.start))}</td><td>${esc(earName(it.s.ear))}</td><td>${esc(pathName(it.s.path))}</td><td>${meanCell}</td><td>${esc(sm.values.map(v => v.toFixed(2)).join(' / ') || '—')}</td></tr>`;
  }).join('');
  const diffHtml = showDiff
    ? `<p class="hint"><b>${tx('차이 (#2 − #1)', 'Diff (#2 − #1)')}:</b> ${(summaries[1].mean - summaries[0].mean) >= 0 ? '+' : ''}${(summaries[1].mean - summaries[0].mean).toFixed(2)} D (${((summaries[1].mean - summaries[0].mean) / 5) >= 0 ? '+' : ''}${((summaries[1].mean - summaries[0].mean) / 5).toFixed(2)} RPO)</p>`
    : '';
  return `<div class="card vcomp"><h3>${tx(`참가 번호 ${esc(code)} 묶어 비교 (${items.length}개 회기 · ${esc(keepModeLabel(keepKey))})`, `Participant ${esc(code)} comparison (${items.length} sessions · ${esc(keepModeLabel(keepKey))})`)}</h3>
    <p class="hint">${tx('정상 완료 본 측정(경계 영향 포함)만 평균·비교하며, 연습·절차 어긋남·미통과(고정 30회)는 제외합니다. (참고용 · 진단 아님)', 'Only completed main runs are averaged/compared; practice, deviations, and fallback runs are excluded. (Reference only, not a diagnosis.)')}</p>
    <div class="tablewrap"><table class="tbl dense"><tr><th>#</th><th>${tx('일시', 'Date')}</th><th>${tx('귀', 'Ear')}</th><th>${tx('경로', 'Path')}</th><th>${tx('대표값 (D / RPO)', 'Representative (D / RPO)')}</th><th>${tx('개별 본 측정 (D)', 'Main runs (D)')}</th></tr>${rows}</table></div>
    ${diffHtml}${compareChartSvg(items)}</div>`;
}
function renderViewerCompare() {
  const box = $('#vCompare'); if (!box) return;
  const byCode = new Map();
  for (const it of VIEW.sessions) {
    const c = String(it.s.code || '').trim();
    if (!c) continue;
    if (!byCode.has(c)) byCode.set(c, []);
    byCode.get(c).push(it);
  }
  const parts = [];
  for (const [code, all] of byCode.entries()) {
    const byMode = new Map();
    for (const it of all) {
      const mk = sessionKeepKey(it.s);
      if (!byMode.has(mk)) byMode.set(mk, []);
      byMode.get(mk).push(it);
    }
    if (byMode.size >= 2) {
      const modeNames = [...byMode.keys()].map(k => keepModeLabel(k)).join(' / ');
      parts.push(`<div class="warn" role="note">${tx(`참가 번호 ${esc(code)}에 유지 신호 방식이 다른 회기가 있어 합치지 않고 분리했습니다: ${esc(modeNames)}`,
        `Participant ${esc(code)} has sessions with different keepalive modes; they are kept separate: ${esc(modeNames)}`)}</div>`);
    }
    for (const [mk, arr] of byMode.entries()) {
      if (arr.length >= 2) parts.push(groupCompareHtml(code, mk, arr.slice().sort((a, b) => String(a.s.start).localeCompare(String(b.s.start)))));
    }
  }
  box.innerHTML = parts.join('');
}
function renderViewer(forceAll = false) {
  const list = $('#vList');
  if (forceAll) { VIEW.rendered.clear(); list.innerHTML = ''; }
  const added = VIEW.sessions.filter(x => !VIEW.rendered.has(x.s.id));
  if (added.length) {
    const htmls = added.map(x => { VIEW.rendered.add(x.s.id); return viewSessHtml(x.s, x.src); });
    if (!list.children.length) list.innerHTML = htmls.join('');
    else {
      const w = document.createElement('div');
      w.innerHTML = htmls.join('');
      while (w.children.length) list.appendChild(w.children[0]);
    }
  }
  renderViewerCompare();
  $('#vReport').disabled = $('#vCsvRuns').disabled = $('#vCsvTrials').disabled = !VIEW.sessions.length;
}
$('#vReport').onclick = () => {
  if (!VIEW.sessions.length) return;
  const name = saveSpecialistReport(VIEW.sessions.map(x => x.s), VIEW.sessions.length > 1 ? 'all' : 'one', VIEW.sessions.map(x => x.src), false);
  if (name) $('#vState').textContent = tx(`전문가용 보고서를 저장했습니다: ${name}`, `Saved specialist report: ${name}`);
};

/* ───────────── 전문가용 참고 보고서 (.html · script-src 'none' · 오프라인 인쇄/PDF) ───────────── */
function reportRunBadge(r) {
  const st = r.result?.status;
  if (st === 'complete_in_range' || st === 'passed') return `<span class="badge ok">${esc(statusText(st))}</span>`;
  if (st === 'analysis_window_boundary_affected' || st === 'training_gate_failed') return `<span class="badge warn">${esc(statusText(st))}</span>`;
  return `<span class="badge bad">${esc(statusText(st || 'insufficient_data'))}</span>`;
}
function reportSessionHtml(s, src, idx, total) {
  const runs = (s.runs || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const adRuns = runs.filter(r => r.kind === 'adaptive');
  const gateRun = runs.find(r => r.kind === 'gate');
  const summ = Analysis.sessionSummary(planById(s.planId), runs);
  const evs = s.events || [];
  const durMin = s.start && s.end ? ((Date.parse(s.end) - Date.parse(s.start)) / 60000) : null;
  const activeMin = runs.some(r => fin(r.durS) !== null) ? runs.reduce((acc, r) => acc + (fin(r.durS) ?? 0), 0) / 60 : null;
  const durTxt = (() => {
    const parts = [];
    if (durMin !== null && isFinite(durMin)) parts.push(tx(`경과 약 ${durMin.toFixed(1)}분`, `elapsed ~${durMin.toFixed(1)} min`));
    if (activeMin !== null && isFinite(activeMin)) parts.push(tx(`실제 측정 합계 약 ${activeMin.toFixed(1)}분`, `active runs ~${activeMin.toFixed(1)} min`));
    return parts.length ? ` (${parts.join(' · ')})` : '';
  })();
  const info = s.info || {};
  const vs = s.build?.verified?.status, df = s.build?.differ;
  const buildStatus = vs ? (verifiedText(vs) || vs) : (s.build?.sha256 ? tx('검산 기록과 다른 코드', 'Code differs from verification record') : tx('확인 불가(로컬 등)', 'Unavailable'));
  const pathTxt = (pathName(s.path) || tx('미입력', 'Not entered')) + (s.path === 'bt' ? tx(' (주의: 블루투스 스트리밍 특성상 자극 앞부분 잘림 가능)', ' (Note: Bluetooth streaming may clip stimulus onset)') : '');

  let mainNo = 0, auditPass = 0, bankPass = 0, bankExact = 0, bankTotal = 0;
  const auditBad = [];
  const runRows = runs.map(r => {
    if (r.kind === 'adaptive' && !r.practice) mainNo++;
    const au = Analysis.audit(r, PROTOCOL);
    if (au.ok) auditPass++; else auditBad.push(`#${r.order}: ${au.issues[0]}`);
    const bk = bankCheckOfRun(r);
    bankTotal += bk.n; bankPass += bk.okN; bankExact += bk.exactN;
    const res = r.result || {};
    const valid = (r.trials || []).filter(t => t.valid);
    const nUns = valid.filter(t => t.unsure).length;
    const rtMed = medianOf(valid.filter(t => !t.unsure).map(t => t.rt).filter(v => fin(v) !== null));
    const thrCell = r.kind === 'gate'
      ? (res.fallback ? `${res.fallback.pct !== null ? res.fallback.pct.toFixed(1) + '%' : '—'} (${res.fallback.k}/${res.fallback.n})` : statusText(res.status))
      : (fin(res.thr) !== null ? `${fmtD(res.thr)} D (RPO ${fmtRpo(res.thr)})` : (fin(res.thrComputed) !== null ? `${tx('제외', 'Excl')} (${tx('참고', 'ref')} ${fmtD(res.thrComputed)})` : '—'));
    return `<tr><td class="num">${esc(r.order)}</td><td>${esc(runRoleLabel(r, mainNo))}</td><td class="num"><b>${esc(thrCell)}</b></td>
      <td class="num">${fin(res.sdLast4) !== null ? res.sdLast4.toFixed(2) : '—'}</td><td>${reportRunBadge(r)}${(res.flags || []).length ? `<small>${esc(res.flags.map(flagText).join(', '))}</small>` : ''}</td>
      <td class="num">${valid.length}${r.state?.technicalCount ? ` (+${r.state.technicalCount} inv)` : ''}</td><td class="num">${nUns}</td>
      <td class="num">${fin(res.pVsChance) !== null ? res.pVsChance.toFixed(4) : '—'}</td><td class="num">${rtMed !== null ? Math.round(rtMed) : '—'}</td>
      <td class="num">${fin(r.durS) !== null ? (r.durS / 60).toFixed(1) : '—'}</td><td class="num">${esc(posBiasText(r))}</td></tr>`;
  }).join('');

  let figMain = 0;
  const stairFigs = adRuns.map(r => {
    if (!r.practice) figMain++;
    const revs = r.result?.reversals || [];
    const revTxt = revs.length ? revs.map((d, i) => i >= revs.length - 4 ? `<b>${d.toFixed(1)}</b>` : d.toFixed(1)).join(', ') : tx('없음', 'None');
    const t = r.result?.thr;
    const thrLbl = fin(t) !== null ? `${fmtD(t)} D (RPO ${fmtRpo(t)})` : statusText(r.result?.status);
    return `<figure>${stairSvg(r, true)}<figcaption><b>#${esc(r.order)} · ${esc(runRoleLabel(r, figMain))}</b> — ${esc(thrLbl)}${fin(r.result?.sdLast4) !== null ? ` · SD(last 4) ${r.result.sdLast4.toFixed(2)} D` : ''}<br><span class="muted">${tx(`반전(${revs.length}회, 굵은 값=평균 사용)`, `Reversals (${revs.length}, bold = averaged)`)}: ${revTxt}</span></figcaption></figure>`;
  }).join('');

  const gapStarts = evs.filter(e => e.type === 'keep-gap-start');
  const gapEnds = evs.filter(e => e.type === 'keep-gap-end');
  const abEvs = evs.filter(e => e.type === 'run-abandoned');
  const hidN = evs.filter(e => e.type === 'hidden').length;
  const gapDetail = gapStarts.length ? gapStarts.map((g, i) => `${localTime(g.from)} (${gapWhyText(g.why) || tx('원인 미상', 'unknown')}${gapEnds[i]?.durS !== undefined ? `, ${gapEnds[i].durS}s` : ''})`).join('; ') : tx('없음', 'None');

  const rawDetails = runs.map(r => {
    const tr = r.trials || [];
    const tRows = tr.map((t, i) => {
      const revMark = t.tr?.reversal ? `${t.tr.reversalNo}${t.tr.reversalNo > 4 ? tx(' (사용)', ' (used)') : ''}` : '';
      const flags = [];
      if (!t.valid) flags.push(t.invalidReason || 'invalid');
      if (t.tr?.clamped) flags.push('clamped');
      if (t.tr?.move === 'BLOCKED_ZERO_MOVE') flags.push(`blocked:${t.tr.blockedAt}`);
      if (t.timing?.hid) flags.push('hidden');
      if (t.earlyInputs?.length) flags.push(`early:${t.earlyInputs.length}`);
      if (t.timing?.kGapOpen) flags.push('audio-gap');
      return `<tr><td class="num">${i + 1}</td><td>${esc(t.phase || '')}</td><td class="num">${(t.presentedTicks / 10).toFixed(1)}</td>
        <td class="num">${esc(t.targetPos)}</td><td class="num">${esc(t.response || '—')}${t.unsure ? tx(' (난수)', ' (rand)') : ''}</td>
        <td>${!t.valid ? `<span class="bad">${tx('무효', 'Invalid')}</span>` : t.correct ? `<span class="good">${tx('맞음', 'Correct')}</span>` : `<span class="bad">${tx('틀림', 'Wrong')}</span>`}</td>
        <td class="num">${esc(t.rt ?? '—')}</td><td class="num">${t.timing?.clockRate ?? '—'}</td><td class="mono">${esc((t.assets || []).join(' | '))}</td>
        <td class="num">${esc(revMark)}</td><td>${esc(flags.join(', '))}</td></tr>`;
    }).join('');
    return `<details class="raw"><summary>#${esc(r.order)} · ${esc(r.kind)}${r.practice ? ' (practice)' : ''} — ${tx(`전체 시행 ${tr.length}건 펼쳐 보기`, `Show all ${tr.length} trials`)}</summary>
      <div class="tw"><table class="dense"><thead><tr><th>#</th><th>${tx('단계', 'Phase')}</th><th>D</th><th>${tx('표적', 'Target')}</th><th>${tx('응답', 'Resp')}</th><th>${tx('정오', 'Result')}</th><th>${tx('반응(ms)', 'RT (ms)')}</th><th>${tx('시계율', 'Clk')}</th><th>${tx('재생 파일 (A|X|B)', 'Assets (A|X|B)')}</th><th>${tx('반전', 'Rev')}</th><th>${tx('특이사항', 'Flags')}</th></tr></thead><tbody>${tRows}</tbody></table></div></details>`;
  }).join('');

  return `<article class="sess">
    ${total > 1 ? `<div class="sess-tag">${tx(`회기 ${idx + 1} / ${total}`, `Session ${idx + 1} / ${total}`)}${src ? ` · ${tx('출처', 'Source')}: ${esc(src)}` : ''}</div>` : ''}
    <section class="sec">
      <h2>${tx('1. 회기 · 대상자 · 청취 환경 정보', '1. Session, Participant & Listening Environment')}</h2>
      <div class="kv-grid">
        <table class="kv"><tbody>
          <tr><th>${tx('참가 번호', 'Participant ID')}</th><td>${esc(s.code || tx('미입력 (익명)', 'Not entered (anonymous)'))}</td></tr>
          <tr><th>${tx('검사 귀', 'Tested ear')}</th><td>${esc(earName(s.ear) || tx('미입력', 'Not entered'))}</td></tr>
          <tr><th>${tx('소리 전달 경로', 'Audio path')}</th><td>${esc(pathTxt)}</td></tr>
          <tr><th>${tx('기기 볼륨 기록값', 'Reported device volume')}</th><td>${s.osVolume !== null && s.osVolume !== undefined ? esc(String(s.osVolume)) : tx('미기록', 'Not recorded')}</td></tr>
          <tr><th>${tx('검사 일시', 'Date & time')}</th><td>${esc(localTime(s.start))} – ${s.end ? esc(localTime(s.end)) : tx('종료 미기록', 'end not recorded')}${durTxt}</td></tr>
          <tr><th>${tx('종료 사유', 'End reason')}</th><td>${esc(endReasonText(s.endReason) || tx('미기록', 'Not recorded'))}</td></tr>
          <tr><th>${tx('검사 구성', 'Test plan')}</th><td>${esc(planLabel(planById(s.planId)))} · ${esc(s.trainingSkipped ? tx('연습 생략(바로 본 검사)', 'Practice skipped (direct)') : tx('처음 연습(예시·확인) 포함', 'Practice gate included'))}</td></tr>
          <tr><th>${tx('검사 후 집중도', 'Self-reported focus')}</th><td>${s.focusEnd ? esc(focusName(s.focusEnd)) : tx('미선택', 'Not selected')}</td></tr>
        </tbody></table>
        <table class="kv"><tbody>
          <tr><th>${tx('나이대 (선택)', 'Age group (optional)')}</th><td>${esc(ageName(info.age) || tx('미입력', 'Not entered'))}</td></tr>
          <tr><th>${tx('인공와우 사용 기간', 'CI duration (this ear)')}</th><td>${esc(yearsName(info.ciYears) || tx('미입력', 'Not entered'))}</td></tr>
          <tr><th>${tx('난청 시작 시기', 'Hearing loss onset')}</th><td>${esc(onsetName(info.onset) || tx('미입력', 'Not entered'))}</td></tr>
          <tr><th>${tx('음성처리기 제조사', 'Sound processor brand')}</th><td>${esc(makerName(info.maker) || tx('미입력', 'Not entered'))}</td></tr>
          <tr><th>${tx('참가자 메모', 'Participant note')}</th><td>${esc(info.note || tx('없음', 'None'))}</td></tr>
          <tr><th>${tx('오디오 · 유지 신호', 'Audio & keepalive')}</th><td>${tx('표본화', 'SR')} ${esc(s.env?.audio?.sampleRate ?? '?')} Hz (bank ${Bank.FS} Hz) · outputLatency ${esc(s.env?.audio?.outputLatencyMs ?? '?')} ms<br>${tx('유지 신호', 'Keepalive')}: ${esc(keepModeLabel(sessionKeepKey(s)))}</td></tr>
          <tr><th>${tx('네 번 소리 점검 (온셋)', 'Four-beep onset check')}</th><td>${(() => {
            const oc = s.onsetCheck;
            if (!oc) return tx('기록 없음', 'Not recorded');
            if (oc.skipped) return tx('건너뜀', 'Skipped');
            const sum = oc.summary || summarizeOnset(oc.trials || []);
            return `<b>${esc(onsetVerdictText(sum.verdict))}</b> (${esc((sum.resp || []).join(', '))})`;
          })()}</td></tr>
          <tr><th>${tx('브라우저 · 화면', 'Browser & display')}</th><td>${esc(s.env?.platform || '')} · ${tx('화면', 'Screen')} ${esc(s.env?.screen || '')} · ${tx('창', 'Window')} ${esc(s.env?.window || '')}</td></tr>
        </tbody></table>
      </div>
    </section>

    <section class="sec">
      <h2>${tx('2. STRIPES 종합 결과', '2. STRIPES Summary Results')}</h2>
      <div class="tw">${endTableHtml(s)}</div>
      ${summ.p8 ? `<p class="cap">${tx(`P8 규칙 점검: 1·2차 차 ${summ.p8.diff12.toFixed(2)} D (기준 1.0 D · 3차 필요=${summ.p8.thirdNeeded ? '예' : '아니오'} · 3차 완료=${summ.p8.thirdDone ? '예' : '아니오'})`, `P8 rule check: |Run1−Run2| = ${summ.p8.diff12.toFixed(2)} D (>1.0 D needed=${summ.p8.thirdNeeded}, 3rd done=${summ.p8.thirdDone})`)}</p>` : ''}
      ${gateRun?.result?.blocks?.length ? `<p class="cap">${tx('훈련 통과 검사 묶음', 'Screening gate blocks')}: ${esc(gateRun.result.blocks.map((b, i) => `#${i + 1} ${b.k}/${b.n}(${b.seq})`).join(' · '))}</p>` : ''}
      ${adRuns.length ? `<div class="stairs">${stairFigs}</div>` : ''}
    </section>

    <section class="sec">
      <h2>${tx('3. 측정(Run)별 상세 표', '3. Per-Run Details')}</h2>
      ${runs.length ? `<div class="tw"><table class="dense"><thead><tr><th>#</th><th>${tx('구분', 'Stage')}</th><th>${tx('역치 D / RPO', 'Threshold D / RPO')}</th><th>SD</th><th>${tx('상태', 'Status')}</th><th>${tx('유효 시행', 'Valid')}</th><th>${tx('모르겠음', 'Unsure')}</th><th>p (vs 50%)</th><th>${tx('반응(ms)', 'RT (ms)')}</th><th>${tx('분', 'Min')}</th><th>${tx('A/B 맞힘 (모름 제외)', 'A/B (excl. unsure)')}</th></tr></thead><tbody>${runRows}</tbody></table></div>` : `<p class="muted">${tx('완료된 측정이 없습니다.', 'No completed runs.')}</p>`}
    </section>

    <section class="sec">
      <h2>${tx('4. STRIPES 자극 및 적응 계단 기술 명세', '4. STRIPES Stimulus & Adaptive Staircase Specifications')}</h2>
      <div class="kv-grid">
        <table class="kv"><tbody>
          <tr><th colspan="2" class="subh">${tx('자극 명세 (C1 Frozen Bank)', 'Stimulus (C1 Frozen Bank)')}</th></tr>
          <tr><th>${tx('과제 구조', 'Task paradigm')}</th><td>3I-2AFC (A–X–B): X = downward reference, target (upward) in A or B (chance = 0.5)</td></tr>
          <tr><th>${tx('자극 음원', 'Stimulus bank')}</th><td>C1 webSTRIPES commit 2743c07 (MIT): 3,800 MP3s (96 kb/s CBR LAME 3.99r), 250–8000 Hz, 1.0 s sweep (5 oct/s), D 1.1–20.0 (0.1 step) × 10 roves, 0.25 s bookend noise each</td></tr>
          <tr><th>${tx('밀도 · RPO 관계', 'Density & RPO')}</th><td>RPO = D / log2(8000/250) = D / 5 · δ = 1/D s</td></tr>
          <tr><th>${tx('시간 구조', 'Timing')}</th><td>Lead 1.0 s · ISI 1.0 s (single continuous 44.1 kHz buffer) · response enabled +50 ms after B · feedback 2.0 s</td></tr>
          <tr><th>${tx('재현성 (RNG)', 'Reproducibility')}</th><td>xoshiro128** (per-trial 128-bit state, target position + 3 roves without replacement)</td></tr>
          <tr><th>${tx('조건 키 (procKey)', 'Protocol key')}</th><td class="mono">${esc(s.procKey || PROC_KEY)}</td></tr>
        </tbody></table>
        <table class="kv"><tbody>
          <tr><th colspan="2" class="subh">${tx('훈련 · 적응 계단 · 채점 규칙', 'Training, Staircase & Scoring Rules')}</th></tr>
          <tr><th>${tx('훈련 절차', 'Training')}</th><td>D = 1.1 examples (6, answer highlighted) → 4/5 screening gate (max 4 blocks) → fallback 30 fixed trials at D = 1.1 (% correct only, Clopper–Pearson 95% CI)</td></tr>
          <tr><th>${tx('적응 계단', 'Staircase')}</th><td>2-up / 1-down (70.7%, Levitt 1971), start D = 1.1, bounds 1.1–20.0 (clamped, no zero-move reversals)</td></tr>
          <tr><th>${tx('보폭 전환', 'Step switch')}</th><td>0.5 D → 0.2 D on exit from 4th genuine reversal (proposed_switch_on_exit_v1, verified identical to C2 jsStaircase)</td></tr>
          <tr><th>${tx('종료 · 역치', 'Termination')}</th><td>8 genuine reversals → arithmetic mean of last 4 genuine reversals (exact tick sum / 40); max 200 valid trials; max 10 technical failures</td></tr>
          <tr><th>${tx('불확실성 · 경계', 'Uncertainty')}</th><td>Last-4 SD is reference only (never SD/√4 as SE). Boundary-affected runs are flagged; protocol deviations excluded from mean.</td></tr>
          <tr><th>${tx('‘모르겠음’ 처리', '“Not sure”')}</th><td>Unbiased 50/50 random A/B pick via Web Crypto rejection sampling; logged as unsure and excluded from A/B position-bias stats.</td></tr>
        </tbody></table>
      </div>
    </section>

    <section class="sec">
      <h2>${tx('5. 데이터 품질 · 음원 무결성 · 보안 점검', '5. Data Quality, Bank Integrity & Security Checks')}</h2>
      <table class="kv"><tbody>
        <tr><th>${tx('연결 보안 (HTTPS)', 'Transport security')}</th><td>${esc(s.env?.origin || tx('미기록', 'Not recorded'))}</td></tr>
        <tr><th>${tx('기록 사후 대조 (Analysis.audit)', 'Replay audit')}</th><td>${runs.length ? (auditPass === runs.length ? `<span class="good">${tx(`전체 ${auditPass}/${runs.length}개 일치`, `All ${auditPass}/${runs.length} runs matched`)}</span>` : `<span class="bad">${auditPass}/${runs.length}</span> — ${esc(auditBad.join('; '))}`) : tx('측정 없음', 'No runs')}</td></tr>
        <tr><th>${tx('음원 파일 SHA-256 · 디코딩', 'Audio bank verification')}</th><td>${bankTotal ? (bankPass === bankTotal ? `<span class="good">${tx(`전체 ${bankPass}/${bankTotal} 시행 원 파일 SHA-256 일치`, `All ${bankPass}/${bankTotal} trials SHA-256 verified`)}</span> (${tx(`정밀 디코딩 일치 ${bankExact}/${bankTotal}`, `exact PCM fingerprint ${bankExact}/${bankTotal}`)})` : `<span class="bad">${bankPass}/${bankTotal}</span>`) : tx('시행 없음', 'No trials')}<br><span class="mono muted">manifest SHA-256: ${esc(s.bank?.manifestSha256 || '—')}</span></td></tr>
        <tr><th>${tx('오디오 출력 · 유지 신호 감시', 'Output & keepalive monitor')}</th><td>${gapStarts.length ? `<span class="bad">${tx(`끊김/이탈 ${gapStarts.length}건`, `${gapStarts.length} gap(s)`)}</span> — ${esc(gapDetail)}` : `<span class="good">${tx('끊김 없음', 'No gaps')}</span> (${tx(`폴링 ${s.keepMonitor?.polls ?? '—'} · 정상 ${s.keepMonitor?.ok ?? '—'}`, `polls ${s.keepMonitor?.polls ?? '—'}, ok ${s.keepMonitor?.ok ?? '—'}`)})`}</td></tr>
        <tr><th>${tx('화면 가려짐 · 중단 구간', 'Hidden / abandoned')}</th><td>${tx(`화면 가려짐 ${hidN}회 · 중단 구간 ${abEvs.length}건`, `tab hidden ${hidN} · abandoned runs ${abEvs.length}`)}</td></tr>
        <tr><th>${tx('앱 판 · 코드 무결성 (build)', 'App version & build')}</th><td>${tx('앱', 'App')} ${esc(s.app || '')} · <b>${esc(buildStatus)}</b>${df && df.length ? ` · differ: ${esc(df.join(', '))}` : ''}<br><span class="mono muted">build SHA-256: ${esc(s.build?.sha256 || tx('미기록', 'not recorded'))} · config SHA-256: ${esc(s.configSha256 || '—')}</span></td></tr>
      </tbody></table>
    </section>

    <section class="sec">
      <h2>${tx('6. 측정별 전체 시행 원시 기록', '6. Full Raw Trial Logs')}</h2>
      ${runs.length ? rawDetails : `<p class="muted">${tx('시행 기록이 없습니다.', 'No trial records.')}</p>`}
    </section>
  </article>`;
}
function specialistReportHtml(sessions, srcs = null) {
  const safeSessions = (sessions || []).map(s => sanitizeSession(s, false));
  const body = safeSessions.map((s, i) => reportSessionHtml(s, srcs ? srcs[i] : null, i, safeSessions.length)).join('');
  const titleCode = safeSessions.length === 1 ? (safeSessions[0].code || tx('익명', 'Anonymous')) : tx(`${safeSessions.length}개 회기`, `${safeSessions.length} sessions`);
  return `<!doctype html>
<html lang="${LANG}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src data:; connect-src 'none'; font-src 'none'; media-src 'none'; frame-src 'none'; worker-src 'none'; manifest-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'">
<title>${tx('STRIPES 검사 전문가 참고 보고서', 'STRIPES Test Specialist Reference Report')} — ${esc(titleCode)}</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f5f7fa;color:#111827;font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,sans-serif;font-size:14px;line-height:1.55;word-break:keep-all}
.bar{position:sticky;top:0;z-index:10;background:#ffffff;border-bottom:1px solid #d9e0ea;padding:10px 20px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between}
.bar .meta{font-size:12.5px;color:#526072}
.sheet{max-width:960px;margin:20px auto 48px;background:#ffffff;border:1px solid #d9e0ea;border-radius:14px;padding:28px 32px;box-shadow:0 4px 16px rgba(15,23,42,.05)}
.head{border-bottom:2px solid #111827;padding-bottom:14px;margin-bottom:16px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:10px}
.head h1{margin:0;font-size:22px;letter-spacing:-.02em}
.head .sub{margin:4px 0 0;font-size:13px;color:#526072}
.head .stamp{font-size:12px;color:#526072;text-align:right;font-variant-numeric:tabular-nums}
.notice{background:#fff8e6;border:1px solid #e6b85c;border-left:4px solid #c97a00;border-radius:8px;padding:12px 15px;margin-bottom:20px;font-size:13px;color:#4a2e00}
.notice strong{display:block;font-size:14px;margin-bottom:4px;color:#7c4700}
.notice ul{margin:4px 0 0;padding-left:18px}
.notice li{margin:2px 0}
.sess{margin-top:22px}
.sess + .sess{border-top:3px solid #111827;padding-top:22px;page-break-before:always}
.sess-tag{display:inline-block;font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;background:#eef2f7;color:#334155;margin-bottom:10px}
.sec{margin-bottom:22px;break-inside:avoid-page}
h2{margin:0 0 10px;font-size:15.5px;letter-spacing:-.015em;padding-bottom:5px;border-bottom:1px solid #e2e8f0;color:#0f172a}
.kv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.tw{overflow-x:auto}
table{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums}
th,td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left;vertical-align:top}
thead th{background:#f8fafc;color:#334155;font-weight:700;white-space:nowrap}
table.kv th{width:34%;background:#f8fafc;color:#334155;font-weight:600}
table.kv th.subh{width:auto;background:#eef2f7;color:#0f172a;font-weight:700}
table.dense{font-size:11.5px}
table.dense th,table.dense td{padding:5px 5px;white-space:nowrap}
td.num{text-align:right;white-space:nowrap}
td small{display:block;color:#526072;font-size:11.5px;margin-top:2px}
.mono{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;word-break:break-all}
.muted{color:#64748b}
.good{color:#0e7a48;font-weight:700}
.bad{color:#c92a2a;font-weight:700}
.badge{display:inline-block;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap}
.badge.ok{background:#ecfdf3;color:#0e7a48;border:1px solid #a7f3d0}
.badge.warn{background:#fff9eb;color:#92400e;border:1px solid #fcd34d}
.badge.bad{background:#fff1f2;color:#b91c1c;border:1px solid #fecdd3}
svg.chart{width:100%;height:auto;display:block;margin-top:10px;background:#ffffff}
.chart .grid{stroke:#e2e8f0;stroke-width:1;stroke-dasharray:2 3}
.chart .bound{stroke:#cbd5e1;stroke-width:1;stroke-dasharray:4 4}
.chart .tick{fill:#475569;font-size:11.5px;font-variant-numeric:tabular-nums}
.chart .stair{fill:none;stroke:#64748b;stroke-width:1.5;stroke-linejoin:round}
.chart .c1{fill:#0e7a48}
.chart .c0{fill:#ffffff;stroke:#c92a2a;stroke-width:1.5}
.chart .rv{fill:none;stroke:#b45309;stroke-width:1.6}
.chart .rv-kept{fill:none;stroke:#1366d6;stroke-width:2}
.chart .thr{stroke:#1366d6;stroke-width:1.5;stroke-dasharray:5 4}
.cap{margin:6px 0 0;font-size:12px;color:#526072}
.stairs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}
.stairs figure{margin:0;padding:8px 10px;border:1px solid #e2e8f0;border-radius:8px;background:#fafbfd;break-inside:avoid}
.stairs svg.chart{margin-top:0;background:transparent}
.stairs figcaption{font-size:11.5px;color:#334155;margin-top:4px;line-height:1.45;font-variant-numeric:tabular-nums}
details.raw{border:1px solid #e2e8f0;border-radius:8px;padding:6px 10px;margin:8px 0;background:#fafbfd}
details.raw summary{cursor:pointer;font-weight:700;font-size:12.5px;color:#1e293b;padding:2px 0}
details.raw .tw{margin-top:8px}
.foot{margin-top:24px;padding-top:12px;border-top:1px solid #e2e8f0;font-size:11.5px;color:#64748b}
@media (max-width:740px){.sheet{margin:0;border:none;border-radius:0;padding:18px 14px}.kv-grid,.stairs{grid-template-columns:1fr}}
@media print{
  @page{size:A4;margin:12mm}
  body{background:#ffffff;font-size:11.5px}
  .bar{display:none}
  .sheet{max-width:none;margin:0;padding:0;border:none;box-shadow:none}
  .notice,.badge,.good,.bad,svg.chart{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
</style>
</head>
<body>
<div class="bar">
  <span class="meta">${tx('전문가(청능사 · 인공와우 엔지니어) 전달용 참고 보고서 · 스크립트·외부 전송 없는 정적 오프라인 문서', 'Specialist reference report (audiologist / CI engineer) · Static offline document with no scripts or external requests')}</span>
  <span class="meta">${tx('인쇄 / PDF 저장: Ctrl+P (Mac: ⌘+P)', 'Print / Save as PDF: Ctrl+P (Mac: ⌘+P)')}</span>
</div>
<main class="sheet">
  <header class="head">
    <div>
      <h1>${tx('STRIPES 검사 전문가 참고 보고서', 'STRIPES Test Specialist Reference Report')}</h1>
      <p class="sub">${tx('Spectro-Temporal Ripple for Investigating Processor EffectivenesS · 청능사 · 인공와우 엔지니어 참고용', 'Spectro-Temporal Ripple for Investigating Processor EffectivenesS · Specialist reference')}</p>
    </div>
    <div class="stamp">${tx('문서 생성', 'Generated')}: ${esc(localTime(iso()))}<br>${tx('앱 판', 'App version')}: ${esc(APP_VERSION)}</div>
  </header>
  <aside class="notice">
    <strong>${tx('참고용 고지 — 진단 도구가 아닙니다', 'Reference Notice — Not a Diagnostic Tool')}</strong>
    <ul>
      <li>${tx('<b>본 도구는 연구 및 교육 목적으로 제작되었으며, 의료기기(디지털의료기기)가 아니고 공식적인 의학적 진단 기기를 대체하지 않습니다.</b> 인공와우 맵(MAP) 변경 및 임상 결정은 반드시 자격 있는 전문가와 상의해 주세요.', '<b>For research and educational purposes only — Not a medical device.</b> Any cochlear implant MAP changes or clinical decisions must be made by a qualified clinician.')}</li>
      <li>${tx('결과는 <b>청취자 + 음성처리기(프로그램·볼륨·전처리) + 소리 전달 경로 + 재생 기기</b>가 합쳐진 값이며, 음압(dB SPL)은 미보정 자가 조절 볼륨 기준입니다.', 'Results reflect the combined system of <b>listener + sound processor + audio path + playback device</b> at an uncalibrated self-adjusted listening level.')}</li>
      <li>${tx('8반전 절차(D=1.1 시작)는 참 70.7% 지점보다 낮게 추정되는 체계적 편향이 있으므로, 같은 8반전 STRIPES 절차로 측정한 값끼리 비교해야 합니다.', 'The 8-reversal staircase starting at D=1.1 systematically underestimates the true 70.7% point; compare only with matching 8-reversal STRIPES procedures.')}</li>
    </ul>
  </aside>
  ${body}
  <footer class="foot">
    <b>${tx('참고 문헌', 'References')}</b><br>
    1. Levitt, H. (1971). Transformed up-down methods in psychoacoustics. <i>J. Acoust. Soc. Am.</i>, 49(2B), 467–477.<br>
    2. Archer-Boyd, A. W., Southwell, R. V., Deeks, J. M., Turner, R. E., &amp; Carlyon, R. P. (2018). Development and validation of a spectro-temporal processing test for cochlear-implant listeners. <i>J. Acoust. Soc. Am.</i>, 144(5), 2983–2997.<br>
    3. Archer-Boyd, A. W., Harland, A. J., Goehring, T., &amp; Carlyon, R. P. (2023). An online implementation of a measure of spectro-temporal processing by cochlear-implant listeners. <i>JASA Express Letters</i>, 3(1), 014402.<br>
    4. Bysouth-Young, D., et al. (2025). Evaluation of webSTRIPES in cochlear implant users. <i>Ear and Hearing</i>, 46, 1417.<br>
    5. Goehring, T., &amp; Carlyon, R. P. (2026). A web-based listening test system for cochlear implant research and its validation for remote testing. <i>Trends in Hearing</i>, 30, 23312165261416179.<br>
    ${tx('이 파일은 기기 내부에서 생성된 독립 HTML 문서입니다. 원시 기록 검증(RNG · 음원 SHA-256 · 계단 재현)에는 함께 저장된 .json 파일과 tools/verify_result.py 를 사용하세요.', 'Standalone offline HTML document. Use the exported .json file with tools/verify_result.py for independent offline verification.')}
  </footer>
</main>
</body>
</html>`;
}
function saveSpecialistReport(sessions, kind, srcs = null, recordExport = true) {
  if (!sessions.length) { alert(tx('저장할 결과가 없습니다.', 'There are no results to save.')); return; }
  const name = reportFileNameFor(sessions, kind);
  download(name, specialistReportHtml(sessions, srcs), 'text/html;charset=utf-8');
  if (recordExport) {
    for (const s of sessions) { (s.exports ||= []).push({ at: iso(), how: kind === 'all' ? 'report-html-all' : 'report-html', name }); }
    saveStore();
  }
  return name;
}

const viewKey = s => [String(s.updated || ''), (s.runs || []).length, (s.events || []).length];
const viewSig = s => JSON.stringify([s.end || null, (s.runs || []).map(r => [r.kind, r.order, r.result?.thr ?? null, r.result?.status ?? null, (r.trials || []).length])]);
function viewAdd(s, src) {
  const i = VIEW.sessions.findIndex(x => x.s.id === s.id);
  if (i < 0) { VIEW.sessions.push({ s, src }); return { how: 'added' }; }
  const old = VIEW.sessions[i], a = viewKey(s), b = viewKey(old.s);
  if (!a[0] || !b[0]) a[0] = b[0] = '';
  const ge = a.every((v, k) => v >= b[k]), le = a.every((v, k) => v <= b[k]);
  if (ge && le) return { how: viewSig(s) === viewSig(old.s) ? 'same' : 'unknown', kept: old.src, other: src };
  if (ge) { VIEW.sessions[i] = { s, src }; return { how: 'newer', kept: src, other: old.src }; }
  return { how: le ? 'older' : 'unknown', kept: old.src, other: src };
}
function viewAddNote(r, s) {
  const who = s.code || tx('번호 없음', 'No ID'), files = tx(`쓰는 파일 ${r.kept} · 쓰지 않는 파일 ${r.other}`, `using ${r.kept}, not using ${r.other}`);
  if (r.how === 'newer') return tx(` 같은 검사(${who}): 더 진행된 파일로 바꿨습니다 — ${files}.`, ` Same session (${who}): switched to the more complete file — ${files}.`);
  if (r.how === 'older') return tx(` 같은 검사(${who}): 이미 연 파일이 더 진행된 기록입니다 — ${files}.`, ` Same session (${who}): the file already open is more complete — ${files}.`);
  if (r.how === 'unknown') return tx(` 같은 검사(${who}): 어느 쪽이 최신인지 알 수 없어 먼저 연 파일을 씁니다 — ${files}.`, ` Same session (${who}): cannot tell which file is newer, keeping the one opened first — ${files}.`);
  return '';
}
$('#vFiles').addEventListener('change', async e => {
  const files = [...(e.target.files || [])];
  let n = 0, replaced = false; const bad = [], notes = [];
  for (const f of files) {
    try {
      const o = JSON.parse(await f.text());
      if (!o || o.format !== FORMAT || !Array.isArray(o.sessions)) throw new Error(tx('이 검사의 결과 파일이 아님', 'Not a result file from this test'));
      for (const raw of o.sessions) {
        const s = sanitizeSession(raw), r = viewAdd(s, f.name);
        if (r.how === 'added' || r.how === 'newer') n++;
        if (r.how === 'newer') replaced = true;
        notes.push(viewAddNote(r, s));
      }
    } catch (err) { bad.push(`${f.name}: ${err.message || err}`); }
  }
  e.target.value = '';
  $('#vState').textContent = tx(`검사 ${n}개를 열었습니다.`, `Opened ${n} session(s).`) + notes.join('') + (bad.length ? tx(` 열지 못한 파일: ${bad.join(' / ')}`, ` Could not open: ${bad.join(' / ')}`) : '');
  renderViewer(replaced);
});
$('#vLocal').onclick = () => {
  let n = 0, replaced = false; const notes = [];
  for (const s of DB.sessions) if ((s.runs || []).length) {
    const r = viewAdd(s, tx('이 기기', 'This device'));
    if (r.how === 'added' || r.how === 'newer') n++;
    if (r.how === 'newer') replaced = true;
    notes.push(viewAddNote(r, s));
  }
  $('#vState').textContent = tx(`이 기기의 검사 ${n}개를 열었습니다.`, `Opened ${n} session(s) from this device.`) + notes.join('');
  renderViewer(replaced);
};
$('#vHome').onclick = () => { renderHome(); showPage('pgHome'); };

const csvCell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
$('#vCsvRuns').onclick = () => {
  const head = LANG === 'en'
    ? ['file', 'code', 'ear', 'path', 'volume', 'session', 'session_start', 'app', 'build', 'verified', 'order', 'kind', 'practice', 'extra', 'status', 'flags', 'thr_D', 'rpo', 'sum_ticks', 'sd_last4', 'n_valid', 'n_correct', 'n_unsure', 'n_technical', 'p_vs_chance', 'p_bias_A', 'fallback_pct', 'dur_s', 'audit_ok', 'bank_ok', 'keepalive', 'onset_verdict', 'age', 'ci_years', 'onset', 'maker', 'focus', 'training_skipped']
    : ['파일', '번호', '귀', '듣는방법', '볼륨', '회기', '회기시작', '앱', 'build', '검산', '순서', '종류', '연습', '추가', '상태', '표시', '역치D', 'RPO', '반전합tick', '마지막4SD', '유효시행', '맞힘', '모르겠음', '기술실패', '우연p', 'A치우침p', '고정30정답률', '걸린초', '기록대조', '음원검증', '유지신호', '온셋판정', '나이', '사용기간', '난청시작', '회사', '집중', '연습건너뜀'];
  const lines = [head.join(',')];
  for (const { s, src } of VIEW.sessions) for (const r of (s.runs || [])) {
    const au = Analysis.audit(r, PROTOCOL), bk = bankCheckOfRun(r), res = r.result || {}, oc = s.onsetCheck;
    lines.push([src, s.code, earName(s.ear), pathName(s.path), s.osVolume, s.id, s.start, s.app, s.build?.sha256, s.build?.verified?.status,
      r.order, r.kind, r.practice ? 1 : 0, r.extra ? 1 : 0, res.status, (res.flags || []).join(' '), res.thr ?? '', res.rpo ?? '', res.sumTicks ?? '', res.sdLast4 !== null && res.sdLast4 !== undefined ? res.sdLast4.toFixed(4) : '',
      res.nValid ?? '', res.nCorrect ?? '', res.nUnsure ?? '', res.nTechnical ?? '', fin(res.pVsChance) !== null ? res.pVsChance.toFixed(5) : '', fin(res.pBiasA) !== null ? res.pBiasA.toFixed(5) : '',
      res.fallback?.pct !== null && res.fallback?.pct !== undefined ? res.fallback.pct.toFixed(2) : '', r.durS ?? '', au.ok ? 1 : 0, bk.ok ? 1 : 0,
      sessionKeepKey(s), oc ? onsetVerdictText(oc.skipped ? '건너뜀' : (oc.summary?.verdict || '')) : '', s.info?.age, s.info?.ciYears, s.info?.onset, s.info?.maker, s.focusEnd, s.trainingSkipped ? 1 : 0].map(csvCell).join(','));
  }
  download(`STRIPES_runs_${stamp()}.csv`, '\uFEFF' + lines.join('\n'), 'text/csv');
};
$('#vCsvTrials').onclick = () => {
  const head = LANG === 'en'
    ? ['file', 'code', 'ear', 'session', 'run_order', 'kind', 'practice', 'trial_id', 'attempt', 'valid_no', 'phase', 'at', 'density_D', 'ticks', 'valid', 'invalid_reason', 'target_pos', 'roves', 'response', 'unsure', 'correct', 'input', 'rt_ms', 'clock_rate', 'drift_ms', 'asset_A', 'asset_X', 'asset_B', 'sha_A', 'sha_X', 'sha_B', 'decode_ok', 'exact_decode_ok', 'move', 'reversal', 'rev_no', 'next_D', 'rng_before', 'rng_after', 'replaces_trial', 'sr_hz']
    : ['파일', '번호', '귀', '회기', '측정순서', '종류', '연습', '시행ID', '시도', '유효번호', '단계', '일시', '밀도D', 'ticks', '유효', '무효사유', '표적', 'roves', '응답', '모르겠음', '정오', '입력', '반응ms', '시계율', '불빛차ms', '파일A', '파일X', '파일B', 'SHA_A', 'SHA_X', 'SHA_B', '디코딩통과', '정밀디코딩', '이동', '반전', '반전번호', '다음D', 'rng_before', 'rng_after', '대체원시행', '표본화Hz'];
  const lines = [head.join(',')];
  for (const { s, src } of VIEW.sessions) for (const r of (s.runs || [])) {
    for (const t of (r.trials || [])) {
      const as = t.assets || [], sh = t.srcSha || [];
      lines.push([src, s.code, earName(s.ear), s.id, r.order, r.kind, r.practice ? 1 : 0, t.id, t.tr?.attemptNo ?? '', t.tr?.validNo ?? '', t.phase || '', t.at,
        (t.presentedTicks / 10).toFixed(1), t.presentedTicks, t.valid ? 1 : 0, t.invalidReason || '', t.targetPos, (t.roves || []).join(' '),
        t.response ?? '', t.unsure ? 1 : 0, t.valid ? (t.correct ? 1 : 0) : '', t.inp || '', t.rt ?? '', t.timing?.clockRate ?? '', t.timing?.driftMs ?? '',
        as[0] || '', as[1] || '', as[2] || '', sh[0] || '', sh[1] || '', sh[2] || '', t.decodeOk ? 1 : 0, t.exactDecodeOk ? 1 : 0,
        t.tr?.move || '', t.tr?.reversal ? 1 : 0, t.tr?.reversalNo ?? '', t.tr?.nextTicks !== undefined ? (t.tr.nextTicks / 10).toFixed(1) : '',
        t.rngBefore || '', t.rngAfter || '', t.replacesTrialId || '', t.sr ?? ''].map(csvCell).join(','));
    }
  }
  download(`STRIPES_trials_${stamp()}.csv`, '\uFEFF' + lines.join('\n'), 'text/csv');
};

/* ───────────── 검사 방법 · 문헌 근거 화면 ───────────── */
function renderMethods() {
  const el = $('#methodsBody'); if (!el) return;
  const rows = LANG === 'en' ? PROTO_ROWS_EN : PROTO_ROWS;
  const tagCls = k => /PAPER/.test(k) ? 'paper' : /CODE/.test(k) ? 'code' : 'proposed';
  const tbl = `<div class="tablewrap"><table class="tbl dense"><tr><th>${tx('항목', 'Item')}</th><th>${tx('내용', 'Specification')}</th><th>${tx('근거 구분', 'Source')}</th><th>${tx('출처', 'Reference')}</th></tr>`
    + rows.map(([a, b, c, d]) => `<tr><td class="hz">${esc(a)}</td><td class="wrapcell">${esc(b)}</td><td><span class="tag ${tagCls(c)}">${esc(c)}</span></td><td class="wrapcell">${esc(d)}</td></tr>`).join('')
    + '</table></div>';
  const lim = LANG === 'en'
    ? `<h3>Known limitations &amp; transparency</h3><ul class="list">
        <li><b>Frozen C1 audio bank provenance:</b> Uses the MIT-licensed public Cambridge webSTRIPES audio bank (commit <code>2743c07</code>, 3,800 MP3s). File duration is 1.5 + δ s (0.25 s bookend noise each + 1 + δ s core).</li>
        <li><b>No clinical calibration:</b> Runs on consumer devices without SPL calibration. Results reflect listener + sound processor + delivery path combined.</li>
        <li><b>8-reversal bias:</b> Starting at D=1.1 with 8 reversals yields estimates systematically below the true 70.7% point; compare only against matching 8-reversal STRIPES procedures.</li>
        <li><b>Non-endorsement notice:</b> The audio bank is redistributed under the MIT License; neither the MRC Cognition and Brain Sciences Unit, the University of Cambridge, nor the original authors endorse this web app.</li>
      </ul>`
    : `<h3>한계 및 투명 공개</h3><ul class="list">
        <li><b>C1 공개 음원 bank 출처:</b> MIT 라이선스의 Cambridge webSTRIPES 공개 음원 3,800개(commit <code>2743c07</code>)를 변형 없이 사용하며, 매 시행 재생 전 SHA-256 해시를 대조합니다.</li>
        <li><b>비보정 자가 측정:</b> 범용 기기에서 음압(dB SPL) 보정 없이 실행되므로 결과는 청취자 + 음성처리기 + 소리 전달 경로 전체를 반영합니다.</li>
        <li><b>8반전 절차의 성질:</b> D = 1.1에서 시작하는 8반전 계단은 참 70.7% 지점보다 낮게 나오는 특성이 있으므로, 같은 8반전 STRIPES 절차로 측정한 수치끼리 비교해야 합니다.</li>
        <li><b>비보증 고지:</b> 본 도구는 MIT 라이선스 공개 음원을 포함하고 있으나, University of Cambridge · MRC CBU 또는 원저작자의 공식 보증·제휴 도구가 아닙니다.</li>
      </ul>`;
  el.innerHTML = `<p>${tx('STRIPES(Spectro-Temporal Ripple for Investigating Processor EffectivenesS) 절차 명세와 문헌 근거입니다.', 'Technical protocol specification and literature provenance for STRIPES.')}</p>${tbl}${lim}`;
}

/* ───────────── 한/영 언어 전환 ───────────── */
const UI_TEXT = {
  ko: {
    title: 'STRIPES 검사 — 인공와우 사용자용 시·주파수 리플 듣기 검사',
    txt: {
      appTitle: 'STRIPES 검사', appSub: '인공와우 사용자를 위한 소리 듣기 검사',
      hWhat: '어떤 검사인가요?', hLearn: '이 검사를 하면 알 수 있는 것', sciSum: 'STRIPES로 알 수 있는 청각 과학 (주파수 · 시간 동시 해상도 · 말소리)',
      sciNote: '위 내용은 청각학·음향심리학에서 알려진 일반적인 과학적 사실이며, 개인의 청력이나 말소리·음악 능력을 의학적으로 진단하거나 단정하는 기준이 아닙니다.',
      hPrep: '준비할 것', hPrep1: '조용한 장소',
      homeTime: '1차 검사 약 10–15분 · 2차 포함 약 20–25분 (중간에 저장하고 나중에 이어서 할 수 있습니다)',
      hPrep3: '평소 사용하는 음성처리기 프로그램과 볼륨', hPrep4: '컴퓨터 사용을 권장합니다 (휴대폰·태블릿도 가능)',
      goSetup: '시작하기', hResume: '이어서 할 수 있는 검사', homeResumeHint: '중간에 저장해 둔 검사가 있습니다. 같은 귀와 비슷한 볼륨으로 이어서 진행할 수 있습니다.',
      hSaved: '이 기기에 저장된 검사', homeSaveAll: '모두 파일로 저장', homeClearAll: '이 기기 기록 지우기',
      goViewer: '결과 파일 열기 (청능사·연구자용)', goMethods: '검사 방법 · 근거 보기',
      qEar: '어느 쪽 귀로 검사하시나요?', earHint: '한쪽 귀만 검사할 때는 반대쪽 음성처리기(인공와우 외부기기)나 보청기를 잠시 빼 주세요.',
      qPath: '소리를 듣는 방법을 선택해 주세요.',
      btNote: '블루투스 연결은 소리 앞부분이 끊길 수 있습니다. 가능하면 유선 연결이나 스피커를 권장하지만, 그대로 진행하셔도 됩니다.',
      qCode: '참가 번호', qCodeOpt: '(안내받은 번호가 있을 때만 입력)', codeHint: '개인정보 보호를 위해 이름은 적지 마세요.',
      moreSum: '추가 정보 · 검사 구성 (선택 사항)', lblAge: '나이', lblYears: '인공와우 사용 기간 (이쪽 귀)',
      lblOnset: '청력이 떨어진 시기', lblMaker: '음성처리기 제조사', lblPlan: '검사 구성', lblNote: '메모 (짧게)',
      notePrivWarn: '전화번호·이메일·주민등록번호 같은 개인정보는 입력하지 마세요.',
      includeTrainingLbl: '처음에 연습 1회 먼저 하기 (예시 6회 · 확인 5회)',
      setupBack: '뒤로', setupNext: '다음', setupNeed: '1번과 2번 항목을 선택해 주세요.',
      hSound: '소리 크기 맞추기', snd3: '볼륨을 맞춘 뒤에는 검사가 끝날 때까지 바꾸지 말아 주세요.',
      noisePlay: '소리 재생', noiseStop: '정지', lblOsVol: '현재 기기 볼륨 수치 (알고 있다면 입력)',
      volHighWarn: '기기 볼륨이 높게 설정되어 있습니다(80% 이상). 불편하거나 너무 크다면 소리를 멈추고 볼륨을 낮춘 뒤 진행해 주세요.',
      iphoneHint: '아이폰은 측면 무음 스위치를 해제해야 소리가 납니다.',
      hDemo: '올라가는 소리 · 내려가는 소리 미리 들어보기', demoUp: '위로 올라가는 소리 (찾을 소리)', demoDown: '아래로 내려가는 소리 (기준)',
      soundBtNote: '블루투스로 연결되어 있습니다. 다음 단계의 짧은 소리 점검으로 소리 앞부분이 잘리는지 확인하실 수 있습니다.',
      hKeep: '소리 끊김 방지', keepDesc: '소리가 끊기지 않도록 거의 들리지 않는 아주 낮은 유지 신호를 계속 내보냅니다.',
      keepOptSum: '유지 신호 방식 선택 (연구자용)', lblKeepMode: '방식',
      volOkLbl: '편안한 크기로 맞췄습니다', soundBack: '뒤로', soundNext: '다음: 소리 점검',
      onsetSkip: '건너뛰고 바로 본 검사 시작', onReplay: '다시 듣기', onFirstQ: '첫 소리가 나머지보다 작거나 짧았나요?',
      onTrialNext: '다음', onKeysHint: '키보드: 숫자 0–4, 다음은 Enter', hOnRes: '소리 점검 결과',
      onsetBack: '소리 맞추기로', onsetAgain: '점검 다시 하기', onsetStartPractice: '처음에 연습 1회 먼저 하기', onsetStart: '본 검사 시작하기',
      muteNowBtn: '소리 끄기', restBtn: '잠깐 쉬기', stopBtn: '잠시 멈춤', dunno: '모르겠음', resumeAudioBtn: '소리 다시 재생',
      ivSubA: '첫 번째', ivSubX: '기준 소리', ivSubB: '세 번째',
      keysHint: '키보드: 1(첫 번째) · 3(세 번째), 모르겠음은 0 (A · B, ← · → 가능)',
      tGuide: '가운데(2번)는 늘 기준 소리(내려가는 소리)입니다. 첫 번째(1)와 세 번째(3) 중 위로 올라가거나 다르게 느껴지는 쪽을 선택해 주세요. 둘이 완전히 똑같이 들릴 때만 ‘모르겠음’을 눌러 주세요.',
      tRestGuide: '집중하느라 머리가 아프거나 피곤하면 무리하지 마세요. 위 ‘잠깐 쉬기’로 진행을 유지한 채 잠시 숨을 돌리거나, 이 단계가 끝난 뒤 쉬는 화면에서 ‘저장하고 나중에 이어하기’를 눌러 내일 이어서 하셔도 정확도는 같습니다.',
      onTitle: '소리 점검 1 / 2', bEnd: '여기까지만 하기', bSaveLater: '저장하고 나중에 이어하기', bPractice: '예시 다시 듣기', bNext: '다음', endTitle: '수고하셨습니다',
      againBtn: '한 번 더 하기', finishBtn: '여기서 마치기',
      hSend: '결과 저장 및 공유', sendDesc: '‘결과 파일 저장’은 전체 기록 파일(.json), ‘전문가용 보고서 저장’은 청능사·엔지니어께 보여드릴 참고 문서(.html, 인쇄·PDF 가능)입니다.',
      saveFile: '결과 파일 저장', saveReport: '전문가용 보고서 저장', shareFile: '파일 공유하기', shareReport: '보고서 공유하기', copyText: '요약 복사', toHome: '처음으로',
      hViewer: '결과 파일 열기', vDesc: '참가자가 보낸 결과 파일(.json)을 선택하면 이 화면에서 열립니다. 파일은 브라우저 안에서만 처리되며 외부로 전송되지 않습니다.',
      vFilesLbl: '파일 선택', vLocal: '이 기기에 저장된 검사', vReport: '전문가용 보고서 저장', vCsvRuns: '측정 CSV 저장', vCsvTrials: '시행 CSV 저장', vHome: '처음으로',
      hMethods: '검사 방법 · 문헌 근거', mHome: '처음으로',
      legalDisclaimer: '본 도구는 연구 및 교육 목적으로 제작되었으며, 의료기기(디지털의료기기)가 아니고 공식적인 의학적 진단 기기나 전문 청력검사를 대체하지 않습니다. (For research and educational purposes only — Not a medical device.)',
    },
    html: {
      hWhat1: '음높이가 변하는 소리 <b>세 개</b>를 차례로 들려드립니다. <b>가운데(2번)는 기준 소리</b>(아래로 내려가는 소리)입니다.',
      hWhat2: '<b>첫 번째(1번)</b>와 <b>세 번째(3번)</b> 중 하나만 가운데와 다르게 <b>위로 올라가는 소리</b>입니다. 그 번호를 고르시면 됩니다.',
      hWhat3: '처음에는 쉽지만, 맞힐수록 소리가 촘촘해져 점점 어려워집니다. <b>조금이라도 위로 올라가거나 다르게 느껴지는 쪽을 선택해 주세요.</b> 첫 번째와 세 번째가 완전히 똑같이 들릴 때만 ‘모르겠음’을 눌러 주세요.',
      hLearn1: '<b>소리의 높낮이·시간 변화 구별 수준</b>: 올라가는 소리와 내려가는 소리가 얼마나 촘촘히 겹칠 때까지 구별할 수 있는지(밀도 D · RPO) 그래프로 확인할 수 있습니다.',
      hLearn2: '<b>말소리·음악의 동시 변화 참고</b>: 실제 말소리의 모음 변화·억양과 음악의 선율은 주파수(음높이)와 시간(흐름)이 함께 움직이는 소리입니다.',
      hLearn3: '<b>양쪽 귀 및 설정 전후 비교</b>: 왼쪽·오른쪽 귀를 따로 해보거나, 음성처리기 설정·프로그램을 바꾸기 전과 후를 같은 조건으로 비교해 볼 수 있습니다.',
      hLearn4: '<b>상담용 보고서 저장</b>: 검사가 끝나면 <b>전문가용 보고서</b>로 저장해 청능사나 인공와우 엔지니어와 상담할 때 참고 자료로 활용할 수 있습니다.',
      sci1: '<b>STRIPES(Spectro-Temporal Ripple)란?</b>: 250–8000 Hz 범위에서 1초 동안 5옥타브를 가로지르는 상승·하강 sweep을 겹쳐 만든 자극입니다. 겹침 밀도 <b>D</b>가 커질수록 스펙트럼 간격(RPO = D/5)과 시간 간격(1/D초)이 동시에 촘촘해집니다.',
      sci2: '<b>인공와우 평가에 쓰이는 이유</b>: 정적인 스펙트럼 리플 검사에서 생길 수 있는 단일 채널 크기 단서나 가장자리 단서를 줄이도록 설계되었으며, 여러 선행 연구(Archer-Boyd 등 2023; Bysouth-Young 등 2025; Goehring &amp; Carlyon 2026)에서 인공와우 사용자의 원격·음성처리기 평가에 활용되었습니다.',
      sci3: '<b>점수(D · RPO)의 뜻</b>: 2-up/1-down 적응 절차로 정답률 약 70.7% 지점의 밀도 <b>D</b>를 찾습니다(범위 1.1–20.0). 숫자가 클수록 더 촘촘한 시·주파수 변화를 구별했다는 뜻입니다.',
      sci4: '<b>해석 시 주의점</b>: 하나의 D 값으로 순수 주파수 능력과 순수 시간 능력을 따로 분리할 수는 없으며, 결과는 청취자 + 음성처리기 + 소리 전달 경로 전체를 반영합니다.',
      hNotice1: '이 검사는 <b>의학적 진단이 아닙니다.</b> 음성처리기 설정 변경은 반드시 청능사와 상의해 주세요.',
      hNotice2: '이름이나 연락처는 묻지 않습니다. 결과는 이 기기에만 저장되며, 직접 <b>‘결과 파일 저장’</b>을 누르지 않으면 외부로 전송되지 않습니다.',
      soundSafeWarn: '<b>청력 보호 안내:</b> 처음 재생할 때는 기기 볼륨을 절반 이하로 낮춘 상태에서 시작해 주세요. 소리는 1.5초에 걸쳐 서서히 커지며, 불편하거나 너무 크면 즉시 <b>‘정지’</b>(키보드 Esc)를 눌러 주세요.',
      snd1: '<b>‘소리 재생’</b>을 누르면 약 10초 동안 검사 소리(기준 밀도 5.0)가 반복해 나옵니다.',
      snd2: '기기 볼륨을 조절해 <b>편안하게 잘 들리는 크기</b>로 맞춰 주세요. 너무 크게 올리지 마세요.',
      demoHint: '본 검사에서는 소리 세 개가 차례로 나오며, <b>가운데(2번)는 늘 아래로 내려가는 소리</b>입니다. 첫 번째(1번)와 세 번째(3번) 중 <b>위로 올라가는 소리</b>를 고르시면 됩니다.',
      onPrompt: '짧은 소리가 <b>몇 개</b> 들렸나요?',
      askText: '첫 번째(1)와 세 번째(3) 중 <b>위로 올라가는 소리</b>는 어느 쪽인가요?',
    },
    steps: ['준비', '소리 맞추기', '소리 점검', '연습 · 검사'],
    onCounts: ['0개', '1개', '2개', '3개', '4개'],
    onFirst: { yes: '예', no: '아니오', unsure: '모르겠음' },
    keepOpts: { tone18all: '18 Hz 아주 낮은 소리 계속 유지 (기본 · 끊김 자동 감시)', silence_loop: '무음 MP3 반복 (원논문 P6 · webSTRIPES 방식)' },
    ear: EAR, path: PATH, age: AGE_LBL, years: YEARS_LBL, onset: ONSET_LBL, maker: MAKER_LBL, none: '선택 안 함',
    codePh: '예: P02', ivAria: ['1번 첫 번째', '2번 가운데 기준 소리', '3번 세 번째'], progAria: '진행률', onProgAria: '점검 진행률',
    aria: { steps: '진행 순서', earPick: '듣는 귀', pathPick: '듣는 방법', codeIn: '참가 번호', onCountPick: '들린 소리 개수', onFirstPick: '첫 소리 비교', ivs: '소리 구간 선택' },
  },
  en: {
    title: 'STRIPES Test — Cochlear Implant Spectro-Temporal Ripple Test',
    txt: {
      appTitle: 'STRIPES Test', appSub: 'A listening test for cochlear implant users',
      hWhat: 'How does it work?', hLearn: 'What you can learn from this test', sciSum: 'Auditory science behind STRIPES (spectro-temporal resolution & speech)',
      sciNote: 'These are general facts from hearing science and psychoacoustics; they are not medical diagnoses and do not predict an individual person’s speech or music ability.',
      hPrep: 'Before you start', hPrep1: 'A quiet room',
      homeTime: 'About 10–15 min for 1 run · 20–25 min for 2 runs (you can save and resume later)',
      hPrep3: 'Your everyday sound processor program and volume', hPrep4: 'A computer works best. Phones and tablets also work.',
      goSetup: 'Start', hResume: 'Saved test to resume', homeResumeHint: 'You have an unfinished test saved. Continue with the same ear and a similar comfortable volume.',
      hSaved: 'Saved tests on this device', homeSaveAll: 'Save all to file', homeClearAll: 'Delete local records',
      goViewer: 'Open result files (for clinicians / researchers)', goMethods: 'Methods & references',
      qEar: 'Which ear are you testing?', earHint: 'If testing one ear, please take off the sound processor or hearing aid on the other side.',
      qPath: 'How are you listening?',
      btNote: 'Bluetooth may clip the start of sounds. Use a wired connection or speaker if you can, though Bluetooth still works.',
      qCode: 'Participant ID', qCodeOpt: '(only if you were given one)', codeHint: 'Please do not enter your name.',
      moreSum: 'Optional info & test plan (you can skip this)', lblAge: 'Age group', lblYears: 'Years using CI in this ear',
      lblOnset: 'When hearing loss started', lblMaker: 'Sound processor brand', lblPlan: 'Test plan', lblNote: 'Short note (optional)',
      notePrivWarn: 'Please do not enter personal details such as phone numbers, email addresses, or ID numbers.',
      includeTrainingLbl: 'Do practice first (6 guided examples + 5-trial check)',
      setupBack: 'Back', setupNext: 'Next', setupNeed: 'Please choose answers for 1 and 2.',
      hSound: 'Set a comfortable volume', snd3: 'Once set, please keep the volume the same until the test finishes.',
      noisePlay: 'Play sound', noiseStop: 'Stop', lblOsVol: 'Current device volume number (if known)',
      volHighWarn: 'Device volume is set high (80% or above). If it feels loud or uncomfortable, stop the sound and lower the volume before continuing.',
      iphoneHint: 'On iPhone, switch off the side silent toggle so sound can play.',
      hDemo: 'Hear upward vs. downward examples', demoUp: 'Upward sweep (target)', demoDown: 'Downward sweep (reference)',
      soundBtNote: 'You selected Bluetooth. The quick sound check on the next step can check if the start of sounds is cut off.',
      hKeep: 'Keep sound steady', keepDesc: 'To prevent the start of sounds from cutting off, this page continuously plays a very low keepalive signal.',
      keepOptSum: 'Keepalive mode (for researchers)', lblKeepMode: 'Mode',
      volOkLbl: 'Volume is comfortable', soundBack: 'Back', soundNext: 'Next: Sound check',
      onsetSkip: 'Skip & start main test', onReplay: 'Replay', onFirstQ: 'Did the first beep sound softer or shorter than the rest?',
      onTrialNext: 'Next', onKeysHint: 'Keyboard: 0–4, Enter for Next', hOnRes: 'Sound check result',
      onsetBack: 'Back to volume', onsetAgain: 'Check again', onsetStartPractice: 'Do practice first', onsetStart: 'Start main test',
      muteNowBtn: 'Mute now', restBtn: 'Short rest', stopBtn: 'Pause', dunno: 'Not sure', resumeAudioBtn: 'Resume sound',
      ivSubA: 'First (A)', ivSubX: 'Ref (X)', ivSubB: 'Third (B)',
      keysHint: 'Keyboard: 1 (First) · 3 (Third), Not sure: 0 (A / B, ← / → also work)',
      tGuide: 'The middle sound (#2) is always the downward reference. Pick #1 or #3—whichever glides upward or sounds different. Only press “Not sure” when #1 and #3 feel completely identical.',
      tRestGuide: 'If you feel tired or get a headache from concentrating, please do not push yourself. Use “Short rest” above to pause without losing progress, or tap “Save & resume later” on the break screen.',
      onTitle: 'Sound check 1 / 2', bEnd: 'Finish here', bSaveLater: 'Save & resume later', bPractice: 'Replay examples', bNext: 'Next', endTitle: 'All done! Thank you',
      againBtn: 'Do one more run', finishBtn: 'Finish here',
      hSend: 'Save & share results', sendDesc: '“Save result file” downloads the full data (.json). “Save specialist report” saves a printable/PDF reference report (.html) for your audiologist or CI engineer.',
      saveFile: 'Save result file', saveReport: 'Save specialist report', shareFile: 'Share file', shareReport: 'Share report', copyText: 'Copy summary', toHome: 'Home',
      hViewer: 'Open result files', vDesc: 'Open participant .json result files here. Everything stays in your browser and is never uploaded.',
      vFilesLbl: 'Choose files', vLocal: 'Saved on this device', vReport: 'Save specialist report', vCsvRuns: 'Export runs CSV', vCsvTrials: 'Export trials CSV', vHome: 'Home',
      hMethods: 'Methods & References', mHome: 'Home',
      legalDisclaimer: 'For research and educational purposes only. This tool is not a medical device and does not replace official medical diagnostic instruments or professional audiological evaluations.',
    },
    html: {
      hWhat1: 'You will hear <b>three</b> gliding sounds in a row. <b>The middle sound (#2) is always the reference</b> (gliding downward).',
      hWhat2: 'Either the <b>first (#1)</b> or the <b>third (#3)</b> glides <b>upward</b> (different from the middle). Pick which one.',
      hWhat3: 'It starts easy and gets denser as you get answers right. <b>If either feels even slightly upward or different, pick it.</b> Only press “Not sure” when #1 and #3 feel completely identical.',
      hLearn1: '<b>Spectro-temporal discrimination level</b>: See how dense overlapping upward/downward sweeps you can tell apart (density D &amp; RPO = D/5).',
      hLearn2: '<b>Combined frequency &amp; timing cues</b>: Everyday speech formants, intonation, and musical melodies change in both pitch and time together.',
      hLearn3: '<b>Left/right &amp; before/after comparison</b>: Repeat under the same setup to compare ears or sound processor programs.',
      hLearn4: '<b>Consultation report</b>: Save a <b>specialist report</b> at the end to share as a reference with your audiologist or CI engineer.',
      sci1: '<b>What is STRIPES?</b>: Overlapping 1-second sweeps across 250–8000 Hz (5 oct/s). As density <b>D</b> increases, spectral spacing (RPO = D/5) and temporal spacing (1/D s) both become finer.',
      sci2: '<b>Why it is used for CIs</b>: Designed to minimize static single-channel level cues and spectral edge cues; used in remote CI evaluations (Archer-Boyd et al. 2023; Bysouth-Young et al. 2025; Goehring &amp; Carlyon 2026).',
      sci3: '<b>What D &amp; RPO mean</b>: A 2-up/1-down staircase tracks ~70.7% correct (D range 1.1–20.0). Higher D means finer spectro-temporal resolution.',
      sci4: '<b>Interpretation note</b>: A single D score does not separate pure spectral from pure temporal ability, and reflects listener + processor + path combined.',
      hNotice1: 'This test is <b>not a medical diagnosis.</b> Talk to your audiologist before changing any sound processor settings.',
      hNotice2: 'We never ask for your name or contact details. Results stay only in this browser and leave <b>only when you tap “Save result file”.</b>',
      soundSafeWarn: '<b>Hearing safety notice:</b> Start with your device volume at half or lower. The sound fades in gradually over 1.5 s; if it feels loud or uncomfortable, tap <b>“Stop”</b> (or press Esc) immediately.',
      snd1: 'Tap <b>“Play sound”</b> to hear ~10 seconds of the calibration STRIPES sound (density D = 5.0).',
      snd2: 'Adjust your device volume to a <b>comfortable, clearly audible level</b>. Do not make it too loud.',
      demoHint: 'In the test, three sounds play in a row: <b>the middle (#2) is always downward</b>. Pick whether <b>#1 or #3</b> glides upward.',
      onPrompt: 'How many short beeps did you hear?',
      askText: 'Which sound glided <b>upward</b> — #1 (First) or #3 (Third)?',
    },
    steps: ['Setup', 'Volume', 'Sound check', 'Practice & test'],
    onCounts: ['0', '1', '2', '3', '4'],
    onFirst: { yes: 'Yes', no: 'No', unsure: 'Not sure' },
    keepOpts: { tone18all: '18 Hz continuous tone (default · live monitor)', silence_loop: 'Silence MP3 loop (original P6 webSTRIPES)' },
    ear: EAR_EN, path: PATH_EN, age: AGE_EN, years: YEARS_EN, onset: ONSET_EN, maker: MAKER_EN, none: 'Not selected',
    codePh: 'e.g. P02', ivAria: ['Sound 1 (First)', 'Sound 2 (Middle reference)', 'Sound 3 (Third)'], progAria: 'Progress', onProgAria: 'Sound check progress',
    aria: { steps: 'Progress steps', earPick: 'Ear to test', pathPick: 'Listening method', codeIn: 'Participant ID', onCountPick: 'Number of beeps heard', onFirstPick: 'First beep comparison', ivs: 'Choose sound interval' },
  },
};

function setSelectLabels(id, map, noneTxt) {
  const el = $('#' + id); if (!el) return;
  for (const o of el.querySelectorAll('option')) {
    const v = o.getAttribute('value');
    if (v === '') o.textContent = noneTxt;
    else if (map[v]) o.textContent = map[v];
  }
}
function applyLang(lang, rerender = true) {
  LANG = lang === 'en' ? 'en' : 'ko';
  const L = UI_TEXT[LANG];
  if (document.documentElement) document.documentElement.setAttribute('lang', LANG);
  document.title = L.title;
  const lt = $('#langToggle');
  if (lt) { lt.textContent = LANG === 'en' ? 'KO' : 'EN'; lt.setAttribute('aria-label', LANG === 'en' ? 'Switch to Korean' : 'Switch to English'); }
  for (const [id, v] of Object.entries(L.txt)) { const el = $('#' + id); if (el) el.textContent = v; }
  for (const [id, v] of Object.entries(L.html)) { const el = $('#' + id); if (el) el.innerHTML = v; }
  $$('.st-l1').forEach(el => { el.textContent = L.steps[0]; });
  $$('.st-l2').forEach(el => { el.textContent = L.steps[1]; });
  $$('.st-l3').forEach(el => { el.textContent = L.steps[2]; });
  $$('.st-l4').forEach(el => { el.textContent = L.steps[3]; });
  $$('#earPick .choice').forEach(b => { if (L.ear[b.dataset.v]) b.textContent = L.ear[b.dataset.v]; });
  $$('#pathPick .choice').forEach(b => { if (L.path[b.dataset.v]) b.textContent = L.path[b.dataset.v]; });
  $$('#onCountPick .choice').forEach(b => { const k = Number(b.dataset.v); if (L.onCounts[k]) b.textContent = L.onCounts[k]; });
  $$('#onFirstPick .choice').forEach(b => { if (L.onFirst[b.dataset.v]) b.textContent = L.onFirst[b.dataset.v]; });
  setSelectLabels('infoAge', L.age, L.none);
  setSelectLabels('infoYears', L.years, L.none);
  setSelectLabels('infoOnset', L.onset, L.none);
  setSelectLabels('infoMaker', L.maker, L.none);
  setSelectLabels('keepModeSel', L.keepOpts, '');
  const psel = $('#infoPlan');
  if (psel) for (const o of psel.querySelectorAll('option')) { const p = PLANS.find(x => x.id === o.getAttribute('value')); if (p) o.textContent = planLabel(p); }
  const ci = $('#codeIn'); if (ci) ci.setAttribute('placeholder', L.codePh);
  IV_BTNS.forEach((b, i) => b.setAttribute('aria-label', L.ivAria[i]));
  const pw = $('#progWrap'); if (pw) pw.setAttribute('aria-label', L.progAria);
  const opw = $('#onProgWrap'); if (opw) opw.setAttribute('aria-label', L.onProgAria);
  $$('.steps').forEach(el => el.setAttribute('aria-label', L.aria.steps));
  for (const [id, lbl] of Object.entries(L.aria)) { if (id === 'steps' || id === 'ivs') continue; const el = $('#' + id); if (el) el.setAttribute('aria-label', lbl); }
  const ivsEl = $('.ivs'); if (ivsEl) ivsEl.setAttribute('aria-label', L.aria.ivs);
  syncTrainingUi();
  renderKeepUi();
  if (rerender) {
    renderHome();
    syncSetup();
    if ($('#pgOnset').classList.contains('on')) {
      if (!$('#onsetResCard').hidden && PRE.onset) renderOnsetResult();
      else renderOnsetLive();
    }
    if (STARTING) syncStartLockUi();
    if ($('#pgTest').classList.contains('on') && S?.cur) renderTestLive();
    if ($('#pgBreak').classList.contains('on') && S && LAST_BREAK) renderBreakContent(LAST_BREAK.kind, LAST_BREAK.info);
    $('#sendState').textContent = '';
    if (SHOWN && $('#pgEnd').classList.contains('on')) showEnd(SHOWN, { offers: !!(S && S.session === SHOWN && S.offer), noScroll: true, noFocus: true, keepState: false });
    if ($('#pgMethods').classList.contains('on')) renderMethods();
    if (VIEW.sessions.length) {
      renderViewer(true);
      if ($('#vState').textContent) $('#vState').textContent = tx(`검사 ${VIEW.sessions.length}개를 열었습니다.`, `Opened ${VIEW.sessions.length} session(s).`);
    } else $('#vState').textContent = '';
  }
}
$('#langToggle').onclick = () => applyLang(LANG === 'en' ? 'ko' : 'en', true);

/* ───────────── 터치 기기 두 번 탭 확대 방지 (핀치 확대 유지) ───────────── */
(() => {
  if (typeof document === 'undefined' || !document.addEventListener) return;
  let lastTapAt = -1000, moved = false, sx = 0, sy = 0;
  document.addEventListener('touchstart', e => {
    if (e.touches && e.touches.length > 1) { moved = true; lastTapAt = -1000; return; }
    const t = e.touches && e.touches[0];
    moved = false;
    if (t) { sx = t.clientX; sy = t.clientY; }
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (moved) return;
    const t = e.touches && e.touches[0];
    if (!t || Math.abs(t.clientX - sx) > 10 || Math.abs(t.clientY - sy) > 10) { moved = true; lastTapAt = -1000; }
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (moved || (e.touches && e.touches.length > 0) || (e.changedTouches && e.changedTouches.length > 1)) {
      lastTapAt = -1000;
      return;
    }
    const now = Date.now();
    const dt = now - lastTapAt;
    lastTapAt = now;
    if (dt >= 0 && dt <= 350) {
      const el = e.target && e.target.closest ? e.target.closest('a, input, select, textarea, label, summary, button') : null;
      const activeInteractive = !!(el && !el.disabled);
      if (!activeInteractive && e.cancelable !== false && e.preventDefault) e.preventDefault();
    }
  }, { passive: false });
  document.addEventListener('dblclick', e => {
    const el = e.target && e.target.closest ? e.target.closest('input, textarea') : null;
    if (!el && e.cancelable !== false && e.preventDefault) e.preventDefault();
  }, { passive: false });
})();

/* ───────────── 초기화 ───────────── */
loadStore();
closeOrphans();
if (LINK.code) $('#codeIn').value = LINK.code;
if (LINK.plan && $('#infoPlan')) $('#infoPlan').value = LINK.plan;
if ($('#includeTraining')) $('#includeTraining').checked = LINK.practice;
if ($('#keepModeSel') && keepKindOf(keepMode)) $('#keepModeSel').value = keepMode;
if (LANG === 'en') applyLang('en', false); else { syncTrainingUi(); renderKeepUi(); }
renderHome();
(async () => {
  BUILD_LOAD = await computeBuild('force-cache');
  try { CONFIG_SHA = await configHash(); } catch { }
  if (location.protocol !== 'file:') {
    Bank.init().then(() => { BANK_ERR = null; renderPlanInfo(); renderEnvWarn(); }).catch(e => { BANK_ERR = String(e && e.message || e); renderPlanInfo(); renderEnvWarn(); });
  }
})();
