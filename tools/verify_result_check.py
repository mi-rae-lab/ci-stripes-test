# -*- coding: utf-8 -*-
"""결과 파일 검산기(tools/verify_result.py) 자체 점검 — 정상 파일 3종 + 일부러 변조한 파일 7종으로 판정이 정확한지 확인."""
import copy
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))


def run_verify(path, *opts):
    p = subprocess.run([sys.executable, '-I', '-X', 'utf8', os.path.join(HERE, 'verify_result.py'), path, *opts], capture_output=True, timeout=180)
    out = (p.stdout.decode('utf-8', errors='replace') + p.stderr.decode('utf-8', errors='replace')).strip()
    v = [l.strip() for l in out.splitlines() if l.strip().startswith('판정:')]
    return p.returncode, (v[-1] if v else ''), out


def main():
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args:
        print('사용: python -I -X utf8 tools/verify_result_check.py <기본.json>')
        return 2
    base_p = args[0]
    res_p = re.sub(r'(\.json)?$', '.resume.json', base_p, count=1)
    fb_p = re.sub(r'(\.json)?$', '.fallback.json', base_p, count=1)
    for p in (base_p, res_p, fb_p):
        if not os.path.exists(p):
            print(f'판정: 실패 — 파일 없음: {os.path.basename(p)}')
            return 1
    base = json.load(open(base_p, encoding='utf-8'))
    tmp = tempfile.mkdtemp(prefix='stripes_vcheck_')
    cases = []
    no = [0]

    def case(name, obj, want, *opts, src=None):
        no[0] += 1
        path = src
        if path is None:
            path = os.path.join(tmp, f'case{no[0]}.json')
            with open(path, 'w', encoding='utf-8') as f:
                json.dump(obj, f, ensure_ascii=False)
        code, v, out = run_verify(path, *opts)
        got = '통과' if v.startswith('판정: 통과') else '검증할 수 없음' if v.startswith('판정: 검증할 수 없음') else '실패' if v.startswith('판정: 실패') else '중단'
        ok = got == want and (code == 0) == (want == '통과')
        cases.append(ok)
        print(f"  {'통과' if ok else '✗ 실패'} {no[0]} {name} — 기대 ‘{want}’ · 실제 ‘{got}’")
        if not ok:
            print('      ' + '\n      '.join(out.splitlines()[-5:]))

    case('기본 파일 (3회 본 측정 + P8 추가)', None, '통과', src=base_p)
    case('이어하기 파일 (48 kHz + silence_loop)', None, '통과', src=res_p)
    case('고정 30회 폴백 파일', None, '통과', src=fb_p)

    # 4. 원 파일 SHA-256 변조
    o = copy.deepcopy(base)
    ad = next(r for r in o['sessions'][0]['runs'] if r['kind'] == 'adaptive')
    vt = next(t for t in ad['trials'] if t['valid'])
    vt['srcSha'][0] = '0' * 64
    case('음원 SHA-256 변조 탐지', o, '실패')

    # 5. 응답 정오 변조
    o = copy.deepcopy(base)
    ad = next(r for r in o['sessions'][0]['runs'] if r['kind'] == 'adaptive')
    vt = next(t for t in ad['trials'] if t['valid'])
    vt['correct'] = not vt['correct']
    case('응답 정오 변조 탐지', o, '실패')

    # 6. 역치 수치 변조
    o = copy.deepcopy(base)
    ad = next(r for r in o['sessions'][0]['runs'] if r['kind'] == 'adaptive')
    ad['result']['thr'] = round(ad['result']['thr'] + 0.1, 2)
    case('역치 수치 변조 탐지', o, '실패')

    # 7. RNG 체인 단절
    o = copy.deepcopy(base)
    ad = next(r for r in o['sessions'][0]['runs'] if r['kind'] == 'adaptive')
    ad['trials'][0]['rngBefore'] = '00000001000000020000000300000004'
    case('RNG 체인 단절 탐지', o, '실패')

    # 8. SHA-256 기록 삭제 → 검증할 수 없음
    o = copy.deepcopy(base)
    for r in o['sessions'][0]['runs']:
        for t in r['trials']:
            t.pop('srcSha', None)
    case('음원 SHA-256 누락 → 검증할 수 없음', o, '검증할 수 없음')

    # 9. 위 파일을 --quick 으로 → 통과
    case('음원 SHA-256 누락 파일 + --quick → 통과', o, '통과', '--quick')

    shutil.rmtree(tmp, ignore_errors=True)
    ok = all(cases)
    print(f'판정: {"통과" if ok else "실패 — " + str(cases.count(False)) + "건"} (검산기 자체 점검 {len(cases)}개)')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
