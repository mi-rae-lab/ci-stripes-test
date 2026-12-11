# -*- coding: utf-8 -*-
"""1단계 전수 검산: STRIPES 핵심 로직 JS(Deno) ↔ 독립 Python(tools/stripes_ref.py) 대조 + 음원 bank 3,802개 SHA-256 검증.
사용: python -I -X utf8 tools/cross_check.py
"""
import json
import os
import random
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stripes_ref as ref  # noqa: E402


def find_deno():
    for c in ('deno', os.path.expanduser('~/.deno/bin/deno'), os.path.expandvars(r'%LOCALAPPDATA%\Microsoft\WinGet\Links\deno.exe')):
        try:
            subprocess.run([c, '--version'], capture_output=True, timeout=15, check=True)
            return c
        except Exception:
            continue
    return None


def main():
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    dn = find_deno()
    if not dn:
        print('판정: 실패 — deno 를 찾지 못함')
        return 1

    py_rng = random.Random(20261209)
    req = {'rng': [], 'draws': [], 'stairs': [], 'gates': [], 'stats': []}

    # 1. RNG vectors (기준값 [1,2,3,4] + 무작위 24개)
    req['rng'].append({'words': [1, 2, 3, 4], 'n': 16})
    for _ in range(24):
        w = [py_rng.getrandbits(32) for _ in range(4)]
        if not any(w):
            w[0] = 1
        req['rng'].append({'words': w, 'n': 20})

    # 2. TrialPlan draws (500 draws across 10 seeds)
    for _ in range(10):
        seed = ''.join(f'{py_rng.getrandbits(32):08x}' for _ in range(4))
        if seed == '0' * 32:
            seed = '00000001' + '0' * 24
        req['draws'].append({'seed': seed, 'n': 50, 'ticks': [py_rng.randint(11, 200) for _ in range(50)]})

    # 3. Staircases: 필수 fixture + 경계 + 중복 + 무작위 250개
    req['stairs'].append({'seq': 'CCCCWCCWCCWCCWCC'})  # §13 main fixture -> 1.7
    req['stairs'].append({'seq': 'WWCCW'})
    req['stairs'].append({'seq': 'CCCC'})
    req['stairs'].append({'seq': 'CWC'})
    req['stairs'].append({'seq': 'CXC'})
    req['stairs'].append({'seq': 'C' * 220})
    req['stairs'].append({'seq': 'W' * 220})
    req['stairs'].append({'seq': 'X' * 12})
    req['stairs'].append({'seq': 'CC', 'ids': ['dup', 'dup']})
    req['stairs'].append({'seq': 'CW', 'startOverride': {'densityTicks': 196, 'correctStreak': 1, 'lastDir': 1, 'moves': 30}})
    for _ in range(250):
        p_c = py_rng.uniform(0.45, 0.92)
        p_x = py_rng.choice([0.0, 0.0, 0.03, 0.08])
        seq = ''.join('X' if py_rng.random() < p_x else ('C' if py_rng.random() < p_c else 'W') for _ in range(140))
        req['stairs'].append({'seq': seq})

    # 4. Gates: 필수 + 무작위 100개
    req['gates'].append({'seq': 'CCCCCC' + 'CWCCC'})
    req['gates'].append({'seq': 'CCCCCC' + 'WWCCC' + 'CCCCW'})
    req['gates'].append({'seq': 'CCCCCC' + 'WWCCC' * 4 + 'CW' * 15})
    req['gates'].append({'seq': 'CCX' + 'X' * 12})
    for _ in range(100):
        p_c = py_rng.uniform(0.35, 0.95)
        p_x = py_rng.choice([0.0, 0.0, 0.04])
        seq = ''.join('X' if py_rng.random() < p_x else ('C' if py_rng.random() < p_c else 'W') for _ in range(65))
        req['gates'].append({'seq': seq})

    # 5. Binomial & Clopper–Pearson stats (120 cases)
    for n in (5, 10, 20, 30, 50, 100):
        for k in (0, 1, n // 4, n // 2, (3 * n) // 4, n - 1, n):
            for p in (0.5, 0.7):
                req['stats'].append({'k': k, 'n': n, 'p': p})

    p = subprocess.run([dn, 'run', '--allow-read', 'tools/cross_check.js'], input=json.dumps(req).encode('utf-8'), capture_output=True, cwd=ROOT, timeout=180)
    if p.returncode != 0:
        print('JS 실행 실패:', p.stderr.decode('utf-8', errors='replace'))
        print('판정: 실패')
        return 1
    got = json.loads(p.stdout.decode('utf-8'))

    bad = []
    # Check RNG
    for i, c in enumerate(req['rng']):
        r = ref.Rng(c['words'])
        vals = [r.u32() for _ in range(c['n'])]
        if vals != got['rng'][i]['vals'] or r.hex() != got['rng'][i]['hex']:
            bad.append(f'RNG #{i} 불일치')
    # Check known vector
    if got['rng'][0]['vals'][:8] != [11520, 0, 5927040, 70819200, 2031721883, 1637235492, 1287239034, 3734860849]:
        bad.append('RNG [1,2,3,4] 기준값 불일치')

    # Check TrialPlan draws
    n_draws = 0
    for i, c in enumerate(req['draws']):
        r = ref.Rng.from_hex(c['seed'])
        for j in range(c['n']):
            n_draws += 1
            d = ref.trial_plan_draw(r)
            d['assets'] = ref.trial_plan_assets(c['ticks'][j], d)
            if d != got['draws'][i][j]:
                bad.append(f'TrialPlan #{i}:{j} 불일치')

    # Check Staircases
    for i, c in enumerate(req['stairs']):
        st = ref.stair_init()
        if c.get('startOverride'):
            st.update(c['startOverride'])
        rows = []
        for j, ch in enumerate(c['seq']):
            if st['status'] != 'running':
                break
            r = ref.stair_step(st, {
                'trialId': c['ids'][j] if c.get('ids') else 't' + str(j),
                'presentedTicks': st['densityTicks'],
                'valid': ch != 'X',
                'correct': ch == 'C',
                'reason': 'tech' if ch == 'X' else None,
            })
            if r['duplicate']:
                rows.append({'duplicate': True})
            else:
                t = r['tr']
                rows.append({
                    'p': t['presentedTicks'], 'n': t['nextTicks'], 'm': t['move'],
                    'rs': t['requestedStepTicks'], 'es': t['effectiveStepTicks'],
                    'cl': t['clamped'], 'rv': t['reversal'], 'rn': t['reversalNo'],
                    'rb': t['reversalAtBound'], 'ba': t['blockedAt'], 'st': t['statusAfter'],
                })
            st = r['state']
        th = ref.stair_threshold(st)
        want = {'status': st['status'], 'ticks': st['densityTicks'], 'revs': [x['ticks'] for x in st['reversals']], 'thr': th['D'] if th else None, 'sumTicks': th['sumTicks'] if th else None, 'rows': rows}
        if want != got['stairs'][i]:
            bad.append(f'Stair #{i} 불일치')
    # Verify §13 main fixture explicitly
    if got['stairs'][0]['thr'] != 1.7 or got['stairs'][0]['sumTicks'] != 68 or got['stairs'][0]['revs'] != [21, 16, 21, 16, 18, 16, 18, 16]:
        bad.append('§13 fixture 기대값(1.7, sum 68) 불일치')

    # Check Gates
    for i, c in enumerate(req['gates']):
        st = ref.gate_init()
        rows = []
        for j, ch in enumerate(c['seq']):
            if st['status'] != 'running':
                break
            r = ref.gate_step(st, {
                'trialId': 'g' + str(j),
                'presentedTicks': 11,
                'valid': ch != 'X',
                'correct': ch == 'C',
                'reason': 'tech' if ch == 'X' else None,
            })
            t = r['tr']
            rows.append({'ph': t['phase'], 'pa': t['phaseAfter'], 'st': t['statusAfter'], 'bn': t['blockNo']})
            st = r['state']
        want = {'status': st['status'], 'phase': st['phase'], 'failed': st['failed'], 'fbN': st['fbN'], 'fbK': st['fbK'], 'blocks': st['blocks'], 'rows': rows}
        if want != got['gates'][i]:
            bad.append(f'Gate #{i} 불일치')

    # Check Binomial / Clopper–Pearson
    max_p_err = 0.0
    max_ci_err = 0.0
    for i, c in enumerate(req['stats']):
        g = got['stats'][i]
        e_ge = abs(ref.binom_ge(c['k'], c['n'], c['p']) - g['ge'])
        e_le = abs(ref.binom_le(c['k'], c['n'], c['p']) - g['le'])
        e_tw = abs(ref.binom_two_sided(c['k'], c['n'], c['p']) - g['two'])
        cp = ref.clopper_pearson(c['k'], c['n'])
        e_cp = max(abs(cp[0] - g['cp'][0]), abs(cp[1] - g['cp'][1]))
        max_p_err = max(max_p_err, e_ge, e_le, e_tw)
        max_ci_err = max(max_ci_err, e_cp)
        if max(e_ge, e_le, e_tw) > 1e-11 or e_cp > 1e-11:
            bad.append(f'Stats #{i} 오차 초과: p={max(e_ge, e_le, e_tw)}, cp={e_cp}')

    # Check all 3,802 audio files on disk against manifest.json
    bank = ref.verify_audio_bank(ROOT)
    if not bank['ok']:
        bad.append(f"음원 bank 불일치: total={bank['total']} missing={len(bank['missing'])} badSha={len(bank['badSha'])}")

    print(f"RNG {len(req['rng'])}개 · TrialPlan {n_draws}개 · 계단 {len(req['stairs'])}개 · 훈련 {len(req['gates'])}개 · 이항통계 {len(req['stats'])}개 (최대 차 p={max_p_err:.2e}, CI={max_ci_err:.2e}) · 음원 bank {bank['total']}개 SHA-256 일치")
    for b in bad[:15]:
        print('  ✗', b)
    print(f'판정: {"통과" if not bad else "실패 — " + str(len(bad)) + "건"}')
    return 0 if not bad else 1


if __name__ == '__main__':
    sys.exit(main())
