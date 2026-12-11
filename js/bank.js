// 음원 bank — C1 공개 webSTRIPES MP3 3,800개 + silence_30s.mp3 + calibration_sound.wav 를 정적 동일 출처에서 읽어
// 44.1 kHz OfflineAudioContext 로 디코딩하고 audio/manifest.json 과 대조.
//  · 원 파일 SHA-256 (srcOk): 모든 브라우저에서 반드시 일치해야 함 (변조 · 손상 차단)
//  · 디코딩 대조: 표본 수(nOk) · 채널(chOk) · 표본화율(fsOk) · RMS(rmsOk ±0.01 dB) · LCG ±1 지문(fpOk z < 0.01) · PCM SHA-256
//  · Safari/Firefox 등 MP3 디코더의 encoder padding 미세 차이(≤ 4096 표본, RMS ±0.25 dB)는 srcOk 통과 시 재생 허용하되 exactDecodeOk · nDiff 를 투명 기록
'use strict';

const Bank = (() => {
  const FS = 44100;
  const MAX_CACHE = 200;
  const FETCH_TIMEOUT_MS = 15000;
  let man = null, manSha = null, dec = null, initPromise = null;
  const cache = new Map();

  function fetchWithTimeout(url, ms = FETCH_TIMEOUT_MS) {
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    let tid = null;
    const tP = new Promise((_, rej) => {
      tid = setTimeout(() => { try { if (ac) ac.abort(); } catch { } rej(new Error('timeout')); }, ms);
    });
    const opt = ac
      ? { credentials: 'omit', referrerPolicy: 'no-referrer', signal: ac.signal }
      : { credentials: 'omit', referrerPolicy: 'no-referrer' };
    const work = fetch(url, opt);
    work.catch(() => { });
    return Promise.race([work, tP]).finally(() => { if (tid) clearTimeout(tid); });
  }

  async function init() {
    if (man) return man;
    if (initPromise) return initPromise;
    initPromise = (async () => {
      const r = await fetchWithTimeout('audio/manifest.json', FETCH_TIMEOUT_MS);
      if (!r.ok) throw new Error('audio/manifest.json 을 읽지 못함 (' + r.status + ')');
      const bytes = await r.arrayBuffer();
      manSha = await sha256Hex(bytes);
      man = JSON.parse(new TextDecoder().decode(bytes));
      return man;
    })();
    try {
      return await initPromise;
    } catch (e) {
      initPromise = null;
      throw e;
    }
  }

  function decoder() {
    if (!dec) {
      const O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!O) throw new Error('OfflineAudioContext 없음');
      dec = new O(1, 1, FS);
    }
    return dec;
  }

  // LCG ±1 지문 내적: s0 = k·0x9E3779B9, s ← 1664525·s + 1013904223 (mod 2^32)
  function fpDot(x, seed) {
    let s = Math.imul(seed, 0x9E3779B9) >>> 0, acc = 0;
    for (let i = 0; i < x.length; i++) {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      acc += (s >>> 31) ? x[i] : -x[i];
    }
    return acc / x.length;
  }

  async function load(name) {
    if (!man) await init();
    const m = man && man.files && man.files[name];
    if (!m) throw new Error('manifest 에 없는 파일: ' + name);
    const r = await fetchWithTimeout('audio/' + encodeURIComponent(name), FETCH_TIMEOUT_MS);
    if (!r.ok) throw new Error(`${name} 을 읽지 못함 (${r.status})`);
    const bytes = await r.arrayBuffer();
    const srcSha = await sha256Hex(bytes);
    const buf = await decoder().decodeAudioData(bytes.slice(0));
    const data = buf.getChannelData(0).slice();
    const N = data.length;
    let s2 = 0, pk = 0, badSample = false;
    for (let i = 0; i < N; i++) {
      const v = data[i];
      if (!Number.isFinite(v)) { badSample = true; continue; }
      s2 += v * v;
      const a = Math.abs(v);
      if (a > pk) pk = a;
    }
    const rms = Math.sqrt(s2 / Math.max(1, N));
    const rmsDb = 20 * Math.log10(Math.max(rms, 1e-12));
    const peakDb = 20 * Math.log10(Math.max(pk, 1e-12));
    const fp = [fpDot(data, 1), fpDot(data, 2)];
    const pcmSha = await sha256Hex(data.buffer);
    const scale = Math.pow(10, m.rmsDb / 20) / Math.sqrt(m.n);
    const z = N === m.n ? Math.max(...fp.map((v, k) => Math.abs(v - m.fp[k]) / scale)) : null;

    const srcOk = srcSha === m.sha256;
    const fsOk = buf.sampleRate === m.fs;
    const chOk = buf.numberOfChannels === m.ch;
    const nOk = N === m.n;
    const nCompatOk = N > 0 && Math.abs(N - m.n) <= 4096;
    const rmsOk = Math.abs(rmsDb - m.rmsDb) <= 0.01;
    const rmsCompatOk = Math.abs(rmsDb - m.rmsDb) <= 0.25;
    const fpOk = z !== null && z < 0.01;
    const pcmExact = pcmSha === m.pcmSha256;
    const exactDecodeOk = !badSample && srcOk && fsOk && chOk && nOk && rmsOk && fpOk;
    // 원 파일 SHA-256 일치 + 44.1 kHz 모노 + 정상 표본 필수; 비-Chromium 디코더의 미세 MP3 패딩 차이는 호환 허용하되 exactDecodeOk · nDiff 기록
    const decodeOk = !badSample && srcOk && fsOk && chOk && (exactDecodeOk || (nCompatOk && rmsCompatOk));

    return {
      name,
      data,
      n: N,
      nDiff: N - m.n,
      fs: buf.sampleRate,
      ch: buf.numberOfChannels,
      rmsDb: +rmsDb.toFixed(4),
      peakDb: +peakDb.toFixed(4),
      srcSha,
      pcmSha,
      z: z === null ? null : +z.toExponential(2),
      srcOk,
      fsOk,
      chOk,
      nOk,
      rmsOk,
      fpOk,
      pcmExact,
      exactDecodeOk,
      decodeOk,
      man: m,
    };
  }

  function get(name) {
    if (cache.has(name)) {
      const p = cache.get(name);
      cache.delete(name);
      cache.set(name, p);
      return p;
    }
    const p = load(name);
    cache.set(name, p);
    p.catch(() => { if (cache.get(name) === p) cache.delete(name); });
    while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
    return p;
  }

  function prefetch(ticksList) {
    if (!man) return;
    for (const t of ticksList) {
      if (t < 11 || t > 200) continue;
      const D = (t / 10).toFixed(1);
      for (let r = 0; r < 10; r++) {
        get(`stripes_u_${D}_${r}.mp3`).catch(() => { });
        get(`stripes_d_${D}_${r}.mp3`).catch(() => { });
      }
    }
  }

  function preloadBasics() {
    init().then(() => {
      get('silence_30s.mp3').catch(() => { });
      get('stripes_u_5.0_0.mp3').catch(() => { });
      get('stripes_d_5.0_0.mp3').catch(() => { });
      get('stripes_u_1.1_0.mp3').catch(() => { });
      get('stripes_d_1.1_0.mp3').catch(() => { });
    }).catch(() => { });
  }

  function resetCache() {
    cache.clear();
  }

  return {
    FS,
    init,
    get,
    prefetch,
    preloadBasics,
    resetCache,
    fpDot,
    manifest: () => man,
    manifestSha: () => manSha,
    cacheSize: () => cache.size,
  };
})();

if (typeof module !== 'undefined') module.exports = Bank;
