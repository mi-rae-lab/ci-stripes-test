# -*- coding: utf-8 -*-
"""STRIPES 독립 기준 구현 (Python 3 표준 라이브러리만 — JS 코드를 쓰지 않고 명세대로 따로 작성).
대조 대상:
  - js/rng.js        : xoshiro128** (32비트 부호 없는 정수, 기각 표집 int(n))
  - js/staircase.js  : Stair (proposed_switch_on_exit_v1) · Gate (예시 6 → 4/5 최대 4묶음 → 고정 30)
  - js/analysis.js   : TrialPlan (표적 A/B · rove 3개 비복원 · 파일 이름) · Stats (이항 확률 · Clopper–Pearson) · Analysis
  - audio/manifest.json : 3,802개 음원 파일 원 파일 SHA-256
"""
import hashlib
import json
import math
import os

MASK32 = 0xFFFFFFFF


def rotl32(x, k):
    x &= MASK32
    return ((x << k) | (x >> (32 - k))) & MASK32


class Rng:
    """xoshiro128** (Blackman & Vigna)."""

    def __init__(self, words):
        self.s = [int(w) & MASK32 for w in words]
        if len(self.s) != 4 or not (self.s[0] | self.s[1] | self.s[2] | self.s[3]):
            raise ValueError('RNG 상태가 잘못됨')

    @classmethod
    def from_hex(cls, h):
        if not isinstance(h, str) or len(h) != 32:
            raise ValueError(f'RNG 상태 형식 오류: {h}')
        return cls([int(h[i * 8:(i + 1) * 8], 16) for i in range(4)])

    def hex(self):
        return ''.join(f'{w:08x}' for w in self.s)

    def u32(self):
        s = self.s
        r = (rotl32((s[1] * 5) & MASK32, 7) * 9) & MASK32
        t = (s[1] << 9) & MASK32
        s[2] ^= s[0]
        s[3] ^= s[1]
        s[1] ^= s[2]
        s[0] ^= s[3]
        s[2] ^= t
        s[3] = rotl32(s[3], 11)
        return r

    def next_int(self, n):
        if not isinstance(n, int) or n < 1 or n > 0x100000000:
            raise ValueError(f'int(n) 범위 오류: {n}')
        lim = (0x100000000 // n) * n
        while True:
            x = self.u32()
            if x < lim:
                return x % n


def trial_plan_draw(rng):
    rng_before = rng.hex()
    target_pos = 'A' if rng.next_int(2) == 0 else 'B'
    a = list(range(10))
    for i in range(3):
        j = i + rng.next_int(10 - i)
        a[i], a[j] = a[j], a[i]
    return {
        'rngBefore': rng_before,
        'targetPos': target_pos,
        'roves': a[:3],
        'rngAfter': rng.hex(),
    }


def trial_plan_assets(ticks, draw):
    D = f'{ticks / 10:.1f}'
    up = f'stripes_u_{D}_{draw["roves"][0]}.mp3'
    x = f'stripes_d_{D}_{draw["roves"][1]}.mp3'
    other = f'stripes_d_{D}_{draw["roves"][2]}.mp3'
    return [up, x, other] if draw['targetPos'] == 'A' else [other, x, up]


DEFAULT_STAIR_CFG = {
    'startTicks': 11,
    'lowerTicks': 11,
    'upperTicks': 200,
    'nHarder': 2,
    'nEasier': 1,
    'coarseTicks': 5,
    'fineTicks': 2,
    'switchFrom': 4,
    'totalReversals': 8,
    'retained': 4,
    'maxValid': 200,
    'maxTechnical': 10,
}

DEFAULT_GATE_CFG = {
    'examples': 6,
    'block': 5,
    'minCorrect': 4,
    'maxFailed': 4,
    'fallback': 30,
    'ticks': 11,
    'maxTechnical': 10,
}


def stair_init(cfg=None):
    cfg = cfg or DEFAULT_STAIR_CFG
    return {
        'densityTicks': cfg['startTicks'],
        'correctStreak': 0,
        'lastDir': None,
        'reversals': [],
        'attemptCount': 0,
        'validCount': 0,
        'technicalCount': 0,
        'moves': 0,
        'processed': [],
        'status': 'running',
    }


def stair_step(state, outcome, cfg=None):
    cfg = cfg or DEFAULT_STAIR_CFG
    tid = outcome['trialId']
    if tid in state['processed']:
        return {'duplicate': True, 'state': state, 'tr': None}
    if state['status'] != 'running':
        raise ValueError('이미 끝난 계단: ' + state['status'])
    if outcome['presentedTicks'] != state['densityTicks']:
        raise ValueError(f"제시 밀도 {outcome['presentedTicks']} != 상태 {state['densityTicks']}")
    nxt = {
        **state,
        'reversals': [dict(r) for r in state['reversals']],
        'processed': list(state['processed']) + [tid],
        'attemptCount': state['attemptCount'] + 1,
    }
    valid = bool(outcome['valid'])
    correct = bool(outcome['correct']) if valid else None
    tr = {
        'trialId': tid,
        'attemptNo': nxt['attemptCount'],
        'validNo': None,
        'presentedTicks': state['densityTicks'],
        'valid': valid,
        'correct': correct,
        'reason': None if valid else (outcome.get('reason') or 'invalid'),
        'preStreak': state['correctStreak'],
        'postStreak': state['correctStreak'],
        'requestedDir': 0,
        'requestedStepTicks': 0,
        'effectiveStepTicks': 0,
        'move': 'NONE',
        'clamped': False,
        'reversal': False,
        'reversalNo': None,
        'reversalAtBound': None,
        'blockedAt': None,
        'nextTicks': state['densityTicks'],
        'nextPresented': None,
        'statusAfter': None,
    }
    if not valid:
        nxt['technicalCount'] += 1
        tr['move'] = 'INVALID_NO_CHANGE'
        if nxt['technicalCount'] >= cfg['maxTechnical']:
            nxt['status'] = 'technical_failure'
    else:
        nxt['validCount'] += 1
        tr['validNo'] = nxt['validCount']
        direction = 0
        if correct:
            nxt['correctStreak'] += 1
            if nxt['correctStreak'] >= cfg['nHarder']:
                nxt['correctStreak'] = 0
                direction = +1
        else:
            nxt['correctStreak'] = 0
            direction = -1
        tr['requestedDir'] = direction
        tr['postStreak'] = nxt['correctStreak']
        if direction == 0:
            tr['move'] = 'STAY'
        else:
            at_low = state['densityTicks'] <= cfg['lowerTicks']
            at_high = state['densityTicks'] >= cfg['upperTicks']
            blocked = (direction < 0 and at_low) or (direction > 0 and at_high)
            reversal = (not blocked) and (state['lastDir'] is not None) and (direction != state['lastDir'])
            next_count = len(state['reversals']) + (1 if reversal else 0)
            step_ticks = cfg['coarseTicks'] if next_count < cfg['switchFrom'] else cfg['fineTicks']
            tr['requestedStepTicks'] = step_ticks
            if blocked:
                tr['move'] = 'BLOCKED_ZERO_MOVE'
                tr['blockedAt'] = 'lower' if direction < 0 else 'upper'
            else:
                want = state['densityTicks'] + direction * step_ticks
                got = min(cfg['upperTicks'], max(cfg['lowerTicks'], want))
                if got == state['densityTicks']:
                    raise ValueError('실제 이동인데 D가 그대로')
                nxt['densityTicks'] = got
                tr['effectiveStepTicks'] = abs(got - state['densityTicks'])
                tr['clamped'] = got != want
                tr['move'] = 'MOVE'
                if reversal:
                    b = 'lower' if state['densityTicks'] == cfg['lowerTicks'] else ('upper' if state['densityTicks'] == cfg['upperTicks'] else None)
                    nxt['reversals'].append({
                        'ticks': state['densityTicks'],
                        'validNo': tr['validNo'],
                        'attemptNo': tr['attemptNo'],
                        'trialId': tid,
                        'dirAfter': direction,
                        'atBound': b,
                    })
                    tr['reversal'] = True
                    tr['reversalNo'] = len(nxt['reversals'])
                    tr['reversalAtBound'] = b
                nxt['lastDir'] = direction
                nxt['moves'] += 1
        if len(nxt['reversals']) >= cfg['totalReversals']:
            nxt['status'] = 'reversal_target_reached'
        elif nxt['validCount'] >= cfg['maxValid']:
            nxt['status'] = 'trial_cap_before_reversal_target'
    tr['nextTicks'] = nxt['densityTicks']
    tr['nextPresented'] = nxt['status'] == 'running'
    tr['statusAfter'] = nxt['status']
    return {'duplicate': False, 'state': nxt, 'tr': tr}


def stair_threshold(state, cfg=None):
    cfg = cfg or DEFAULT_STAIR_CFG
    revs = state['reversals']
    if len(revs) < cfg['totalReversals']:
        return None
    kept = revs[len(revs) - cfg['retained']:]
    sum_ticks = sum(r['ticks'] for r in kept)
    D = sum_ticks / (10 * len(kept))
    return {
        'D': D,
        'rpo': D / 5.0,
        'sumTicks': sum_ticks,
        'count': len(kept),
        'retainedTicks': [r['ticks'] for r in kept],
        'allTicks': [r['ticks'] for r in revs],
    }


def gate_init(cfg=None):
    cfg = cfg or DEFAULT_GATE_CFG
    return {
        'phase': 'examples' if cfg['examples'] > 0 else 'screen',
        'exDone': 0,
        'cur': [],
        'blocks': [],
        'failed': 0,
        'fbN': 0,
        'fbK': 0,
        'attemptCount': 0,
        'validCount': 0,
        'technicalCount': 0,
        'processed': [],
        'status': 'running',
    }


def gate_step(state, outcome, cfg=None):
    cfg = cfg or DEFAULT_GATE_CFG
    tid = outcome['trialId']
    if tid in state['processed']:
        return {'duplicate': True, 'state': state, 'tr': None}
    if state['status'] != 'running':
        raise ValueError('이미 끝난 훈련: ' + state['status'])
    if outcome['presentedTicks'] != cfg['ticks']:
        raise ValueError(f"훈련 밀도 {outcome['presentedTicks']} != {cfg['ticks']}")
    nxt = {
        **state,
        'cur': list(state['cur']),
        'blocks': [dict(b) for b in state['blocks']],
        'processed': list(state['processed']) + [tid],
        'attemptCount': state['attemptCount'] + 1,
    }
    valid = bool(outcome['valid'])
    correct = bool(outcome['correct']) if valid else None
    tr = {
        'trialId': tid,
        'attemptNo': nxt['attemptCount'],
        'phase': state['phase'],
        'valid': valid,
        'correct': correct,
        'reason': None if valid else (outcome.get('reason') or 'invalid'),
        'blockNo': None,
        'posInBlock': None,
        'blockDone': None,
        'phaseAfter': None,
        'statusAfter': None,
    }
    if not valid:
        nxt['technicalCount'] += 1
        if nxt['technicalCount'] >= cfg['maxTechnical']:
            nxt['status'] = 'technical_failure'
    else:
        nxt['validCount'] += 1
        if state['phase'] == 'examples':
            nxt['exDone'] += 1
            if nxt['exDone'] >= cfg['examples']:
                nxt['phase'] = 'screen'
        elif state['phase'] == 'screen':
            nxt['cur'].append(correct)
            tr['blockNo'] = len(nxt['blocks']) + 1
            tr['posInBlock'] = len(nxt['cur'])
            if len(nxt['cur']) >= cfg['block']:
                k = sum(1 for c in nxt['cur'] if c)
                passed = k >= cfg['minCorrect']
                nxt['blocks'].append({'n': len(nxt['cur']), 'k': k, 'pass': passed, 'seq': ''.join('C' if c else 'W' for c in nxt['cur'])})
                tr['blockDone'] = {'k': k, 'n': len(nxt['cur']), 'pass': passed}
                nxt['cur'] = []
                if passed:
                    nxt['phase'] = 'passed'
                    nxt['status'] = 'passed'
                else:
                    nxt['failed'] += 1
                    if nxt['failed'] >= cfg['maxFailed']:
                        nxt['phase'] = 'fallback' if cfg['fallback'] > 0 else 'failed'
                    if nxt['phase'] == 'failed':
                        nxt['status'] = 'training_gate_failed'
        elif state['phase'] == 'fallback':
            nxt['fbN'] += 1
            if correct:
                nxt['fbK'] += 1
            if nxt['fbN'] >= cfg['fallback']:
                nxt['phase'] = 'fallback_done'
                nxt['status'] = 'training_gate_failed'
    tr['phaseAfter'] = nxt['phase']
    tr['statusAfter'] = nxt['status']
    return {'duplicate': False, 'state': nxt, 'tr': tr}


def binom_pmfs(n, p):
    out = []
    for k in range(n + 1):
        c = math.comb(n, k)
        term = c * (p ** k) * ((1.0 - p) ** (n - k))
        out.append(term)
    return out


def binom_ge(k, n, p):
    return min(1.0, sum(binom_pmfs(n, p)[k:]))


def binom_le(k, n, p):
    return min(1.0, sum(binom_pmfs(n, p)[:k + 1]))


def binom_two_sided(k, n, p=0.5):
    return min(1.0, 2.0 * min(binom_le(k, n, p), binom_ge(k, n, p))) if n else None


def clopper_pearson(k, n, alpha=0.05):
    if not n:
        return None
    def bis(fn):
        lo, hi = 0.0, 1.0
        for _ in range(60):
            m = (lo + hi) / 2.0
            if fn(m):
                hi = m
            else:
                lo = m
        return (lo + hi) / 2.0
    lower = 0.0 if k == 0 else bis(lambda p: binom_ge(k, n, p) >= alpha / 2.0)
    upper = 1.0 if k == n else bis(lambda p: binom_le(k, n, p) <= alpha / 2.0)
    return [lower, upper]


def verify_audio_bank(root):
    """audio/manifest.json 의 모든 파일(3,802개)의 존재와 SHA-256 해시를 디스크에서 검증."""
    audio_dir = os.path.join(root, 'audio')
    man_path = os.path.join(audio_dir, 'manifest.json')
    with open(man_path, encoding='utf-8') as f:
        man = json.load(f)
    files = man.get('files') or {}
    missing = []
    bad_sha = []
    for name, info in files.items():
        p = os.path.join(audio_dir, name)
        if not os.path.isfile(p):
            missing.append(name)
            continue
        h = hashlib.sha256(open(p, 'rb').read()).hexdigest()
        if h != info.get('sha256'):
            bad_sha.append(name)
    return {
        'total': len(files),
        'missing': missing,
        'badSha': bad_sha,
        'ok': len(files) >= 3802 and not missing and not bad_sha,
    }
