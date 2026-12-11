# -*- coding: utf-8 -*-
"""3단계 전수 검산: 결과 파일(.json)만으로 STRIPES 기록 전체를 독립 Python(tools/stripes_ref.py)과 audio/manifest.json 으로 재현 검증.
사용: python -I -X utf8 tools/verify_result.py <결과.json> [<결과.json> ...] [--quick]
판정(마지막 줄): 통과(0) · 실패(1) · 검증할 수 없음(1)
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stripes_ref as ref  # noqa: E402


def verify_run(run, man_files, quick=False):
    issues = []
    unver = []
    is_ad = run.get('kind') == 'adaptive'
    cfg = ref.DEFAULT_STAIR_CFG if is_ad else ref.DEFAULT_GATE_CFG
    st = ref.stair_init(cfg) if is_ad else ref.gate_init(cfg)
    prev_after = run.get('seed')
    abandoned = run.get('abandoned') or []
    seen = set()
    n_checked_assets = 0
    n_expected_assets = 0

    for i, t in enumerate(run.get('trials') or []):
        where = f'시행 {i + 1}'
        tid = t.get('id')
        if tid in seen:
            issues.append(f'{where}: 중복 trial ID ({tid})')
        seen.add(tid)

        # RNG 체인 (abandoned 노출 거쳐 연결)
        guard = 0
        while prev_after and t.get('rngBefore') != prev_after and guard < 20:
            guard += 1
            ab = next((a for a in abandoned if a.get('rngBefore') == prev_after), None)
            if not ab:
                break
            d_ab = ref.trial_plan_draw(ref.Rng.from_hex(ab['rngBefore']))
            if d_ab['targetPos'] != ab.get('targetPos') or d_ab['roves'] != ab.get('roves') or d_ab['rngAfter'] != ab.get('rngAfter'):
                issues.append(f"끊긴 노출 {ab.get('trialId')}: RNG 불일치")
            prev_after = ab.get('rngAfter')

        if not t.get('rngBefore') or not t.get('rngAfter'):
            unver.append(f'{where}: RNG 상태 기록 없음')
        else:
            if prev_after and t['rngBefore'] != prev_after:
                issues.append(f'{where}: RNG 상태 단절')
            try:
                d = ref.trial_plan_draw(ref.Rng.from_hex(t['rngBefore']))
                if d['targetPos'] != t.get('targetPos') or d['roves'] != t.get('roves') or d['rngAfter'] != t.get('rngAfter'):
                    issues.append(f'{where}: RNG 표적·rove·다음 상태 불일치')
                want_assets = ref.trial_plan_assets(t['presentedTicks'], d)
                if t.get('assets') != want_assets:
                    issues.append(f'{where}: 음원 파일 이름 불일치')
            except Exception as e:
                issues.append(f'{where}: RNG 오류 {e}')
            prev_after = t['rngAfter']

        # 원 파일 SHA-256 대조 (audio/manifest.json)
        if not quick and t.get('valid'):
            n_expected_assets += 3
            assets = t.get('assets') or []
            shas = t.get('srcSha') or []
            if len(assets) != 3 or len(shas) != 3:
                unver.append(f'{where}: 음원 또는 SHA-256 기록 누락')
            else:
                for k in range(3):
                    m = man_files.get(assets[k])
                    if not m:
                        issues.append(f'{where}: manifest 에 없는 음원 {assets[k]}')
                    elif shas[k] != m.get('sha256'):
                        issues.append(f'{where}: {assets[k]} SHA-256 불일치')
                    else:
                        n_checked_assets += 1

        # 정오 확인
        if t.get('valid'):
            if (t.get('response') == t.get('targetPos')) != bool(t.get('correct')):
                issues.append(f'{where}: 응답·표적과 정오 불일치')

        # 상태 전이 독립 재계산
        try:
            step_fn = ref.stair_step if is_ad else ref.gate_step
            r = step_fn(st, {
                'trialId': tid,
                'presentedTicks': t['presentedTicks'],
                'valid': bool(t.get('valid')),
                'correct': bool(t.get('correct')) if t.get('valid') else None,
                'reason': t.get('invalidReason'),
            }, cfg)
            a, b = r['tr'], t.get('tr') or {}
            keys = ['nextTicks', 'reversal', 'reversalNo', 'move', 'requestedStepTicks', 'effectiveStepTicks', 'statusAfter'] if is_ad else ['phaseAfter', 'statusAfter', 'blockNo']
            for k in keys:
                if a.get(k) != b.get(k):
                    issues.append(f'{where}: {k} 다시={a.get(k)} 기록={b.get(k)}')
            st = r['state']
        except Exception as e:
            issues.append(f'{where}: 계단 재계산 오류 {e}')

    # 최종 상태 · 역치 확인
    rec_st = run.get('state') or {}
    if is_ad:
        if st['densityTicks'] != rec_st.get('densityTicks') or st['status'] != rec_st.get('status') or [x['ticks'] for x in st['reversals']] != [x['ticks'] for x in (rec_st.get('reversals') or [])]:
            issues.append('적응 마지막 상태 불일치')
        th = ref.stair_threshold(st, cfg)
        res = run.get('result') or {}
        rec_d = th['D'] if th else None
        stored = res.get('thrComputed') if res.get('status') == 'protocol_deviation' and 'thrComputed' in res else res.get('thr')
        if (rec_d is None) != (stored is None) or (rec_d is not None and abs(rec_d - stored) > 1e-12):
            issues.append(f'역치 다시={rec_d} 기록={stored}')
        if th and res.get('sumTicks') != th['sumTicks']:
            issues.append(f'반전 합 다시={th["sumTicks"]} 기록={res.get("sumTicks")}')
    else:
        if st['phase'] != rec_st.get('phase') or st['status'] != rec_st.get('status') or st['validCount'] != rec_st.get('validCount'):
            issues.append('훈련 마지막 상태 불일치')

    return issues, unver, n_checked_assets, n_expected_assets


def main():
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    quick = '--quick' in sys.argv
    if not args:
        print('사용: python -I -X utf8 tools/verify_result.py <결과.json> ...')
        return 2
    with open(os.path.join(ROOT, 'audio', 'manifest.json'), encoding='utf-8') as f:
        man_files = json.load(f).get('files') or {}

    bad = []
    unver = []
    n_sess = n_run = n_ok = n_chk = n_exp = 0
    for path in args:
        name = os.path.basename(path)
        with open(path, encoding='utf-8') as f:
            o = json.load(f)
        if o.get('format') != 'ci-stripes-public' or not isinstance(o.get('sessions'), list):
            bad.append(f'{name}: 이 검사의 결과 파일이 아님')
            continue
        for se in o['sessions']:
            n_sess += 1
            for r in se.get('runs') or []:
                n_run += 1
                iss, uv, chk, exp = verify_run(r, man_files, quick=quick)
                n_chk += chk
                n_exp += exp
                if iss:
                    bad.append(f"{name} 측정 #{r.get('order')}({r.get('kind')}): " + ' · '.join(iss[:4]))
                else:
                    n_ok += 1
                for u in uv:
                    unver.append(f"{name} 측정 #{r.get('order')}: {u}")

    print(f'회기 {n_sess}개 · 측정 {n_run}개 중 {n_ok}개 일치' + (f' · 음원 SHA-256 {n_chk}/{n_exp}개 일치' if not quick else ' (음원 생략)'))
    for b in bad[:15]:
        print('  ✗', b)
    for u in unver[:5]:
        print('  !', u)
    if bad or n_run == 0:
        print(f'판정: 실패 — {len(bad)}건')
        return 1
    if not quick and (unver or n_chk != n_exp):
        print(f'판정: 검증할 수 없음 — 기록 누락 {len(unver)}건 (음원 {n_chk}/{n_exp})')
        return 1
    print(f'판정: 통과{" (음원 생략)" if quick else ""} (파일 {len(args)}개)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
