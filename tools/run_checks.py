# -*- coding: utf-8 -*-
"""전수 검산 (인공와우 사용자용 STRIPES 검사 — ci-tmtf-test 6단계 검산 파이프라인 적용)
앱 파일을 고친 뒤 한 번 돌려 통과 기록(검증_통과.json)을 남김. 화면은 회기를 시작할 때 자기 파일의 build 해시를 이 기록과 맞대어 회기에 적음.

사용 (저장소 폴더에서):  python3 -I -X utf8 tools/run_checks.py
필요: Python 3 · deno · Lean 4 (~/.elan 또는 %USERPROFILE%\\.elan, 버전은 tools/lean/lean-toolchain)
단계 (앞 단계가 실패하면 뒤 단계는 건너뜀):
  1 계단 · 훈련 · 난수 · 음원 JS = 파이썬  tools/cross_check.py — js/rng.js · protocol.js · staircase.js · analysis.js + 3,802개 음원 SHA-256
  2 화면 코드 점검                         deno run tools/app_check.js — 가짜 화면 · 가짜 AudioContext · 실제 디스크 MP3 해시 검증
  3 결과 파일 다시 만들기                  tools/verify_result.py + tools/verify_result_check.py (변조 · 이어하기 · 30시행 고정 검사)
  4 Lean 4 빌드                            tools/lean 처음부터 (.lake/build 지움) — warning · error · sorry 0건
  5 Lean 공리 감사                         lake env lean MyAudit.lean — axiomDecls=0 · UNION ⊆ {propext, Classical.choice, Quot.sound} · NONSTANDARD 0
  6 JS ↔ Lean 대조                         tools/lean/cross_check.js → crosscheck → 줄 단위 비교 (+ 종류별 변조 감지 5/5)
모두 통과 + 시작 · 끝 build 해시가 같을 때만 검증_통과.json 에 씀 (last + history). 로그는 tools/검산기록/ (git 에 안 올림)
"""
import datetime
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PASS = os.path.join(ROOT, '검증_통과.json')
LOGDIR = os.path.join(ROOT, 'tools', '검산기록')
PY = sys.executable
HOME = os.path.expanduser('~')


def now_iso():
    return datetime.datetime.now().astimezone().isoformat(timespec='seconds')


def app_files():
    """js/app.js 의 APP_FILES 그대로 — 화면이 해시하는 목록과 같게"""
    with open(os.path.join(ROOT, 'js', 'app.js'), encoding='utf-8') as f:
        m = re.search(r"const APP_FILES = \[([^\]]*)\]", f.read())
    return re.findall(r"'([^']+)'", m.group(1))


def build():
    h = {}
    for n in app_files():
        with open(os.path.join(ROOT, *n.split('/')), 'rb') as f:
            h[n] = hashlib.sha256(f.read()).hexdigest()
    whole = hashlib.sha256(''.join(f'{k}:{v}\n' for k, v in sorted(h.items())).encode()).hexdigest()
    return {'buildSha256': whole, 'files': h}


def tool_hashes():
    h = {}
    for n in sorted(os.listdir(os.path.join(ROOT, 'tools'))):
        p = os.path.join(ROOT, 'tools', n)
        if os.path.isfile(p) and n.endswith(('.py', '.js', '.sh', '.bat')):
            with open(p, 'rb') as f:
                h['tools/' + n] = hashlib.sha256(f.read()).hexdigest()
    lean = os.path.join(ROOT, 'tools', 'lean')
    for dp, dns, fns in os.walk(lean):
        dns[:] = [d for d in dns if d != '.lake']
        for n in sorted(fns):
            if n.endswith(('.lean', '.js', '.toml', '.txt', '.json')) or n == 'lean-toolchain':
                p = os.path.join(dp, n)
                with open(p, 'rb') as f:
                    h[os.path.relpath(p, ROOT).replace(os.sep, '/')] = hashlib.sha256(f.read()).hexdigest()
    return h


def scrub(s):
    """기록에 이 컴퓨터의 경로(사용자 이름)가 남지 않게"""
    for a, b in (
        (ROOT, '<저장소>'),
        (ROOT.replace('\\', '/'), '<저장소>'),
        (HOME, '<HOME>'),
        (HOME.replace('\\', '/'), '<HOME>'),
    ):
        if a:
            s = s.replace(a, b)
    s = re.sub(r'[A-Za-z]:[\\/]Users[\\/][^\\/\s]+', '<HOME>', s)
    s = re.sub(r'/home/[^/\s]+', '<HOME>', s)
    s = re.sub(r'/Users/[^/\s]+', '<HOME>', s)
    return s


def find_deno():
    cands = [
        'deno',
        os.path.join(HOME, '.deno', 'bin', 'deno.exe' if os.name == 'nt' else 'deno'),
        os.path.expandvars(r'%LOCALAPPDATA%\Microsoft\WinGet\Links\deno.exe'),
    ]
    for c in cands:
        try:
            subprocess.run([c, '--version'], capture_output=True, timeout=30)
            return c
        except Exception:
            continue
    return None


def find_lake():
    cands = [
        os.path.join(HOME, '.elan', 'bin', 'lake.exe' if os.name == 'nt' else 'lake'),
        'lake',
    ]
    for c in cands:
        if os.path.exists(c):
            return c
        try:
            subprocess.run([c, '--version'], capture_output=True, timeout=30)
            return c
        except Exception:
            continue
    return None


def run(cmd, timeout=900, cwd=None):
    t0 = time.perf_counter()
    env = {**os.environ, 'PYTHONIOENCODING': 'utf-8', 'NO_COLOR': '1'}
    extra_paths = [
        os.path.join(HOME, '.deno', 'bin'),
        os.path.join(HOME, '.elan', 'bin'),
    ]
    env['PATH'] = os.pathsep.join(extra_paths + [env.get('PATH', '')])
    p = subprocess.run(cmd, capture_output=True, timeout=timeout, cwd=cwd or ROOT, env=env)
    out = (p.stdout.decode('utf-8', errors='replace') + p.stderr.decode('utf-8', errors='replace')).strip()
    return p.returncode, out, round(time.perf_counter() - t0, 1)


def verdict(out):
    v = [l.strip() for l in out.splitlines() if l.strip().startswith('판정:')]
    return v[-1] if v else ''


def main():
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    os.makedirs(LOGDIR, exist_ok=True)
    t_all = time.perf_counter()
    b0 = build()
    dn = find_deno()
    lk = find_lake()
    steps = []
    tmp = tempfile.mkdtemp(prefix='stripes_check_')
    print(f'전수 검산 시작 {now_iso()} · build {b0["buildSha256"][:12]} · 앱 파일 {len(b0["files"])}개')

    def step(no, name, fn):
        if steps and not all(s['ok'] for s in steps):
            steps.append({'no': no, 'name': name, 'ok': False, 'skipped': True, 'seconds': 0, 'detail': '앞 단계 실패로 건너뜀'})
            print(f'  {no} {name}: 건너뜀')
            return
        try:
            ok, detail, sec = fn()
        except Exception as e:
            ok, detail, sec = False, f'오류: {e}', 0
        detail = scrub(detail)
        steps.append({'no': no, 'name': name, 'ok': bool(ok), 'seconds': sec, 'detail': detail[-3000:]})
        tail = detail.splitlines()[-1][:160] if detail else ''
        print(f'  {no} {name}: {"통과" if ok else "실패"} ({sec} s) — {tail}{"" if ok else chr(10) + detail[-1500:]}')

    def s1():
        c, out, sec = run([PY, '-I', '-X', 'utf8', 'tools/cross_check.py'], timeout=900)
        return c == 0 and verdict(out).startswith('판정: 통과'), out, sec

    dump = os.path.join(tmp, 'result.json')

    def s2():
        if not dn:
            return False, 'deno 를 찾지 못함', 0
        c, out, sec = run([dn, 'run', '--allow-read', f'--allow-write={tmp}', 'tools/app_check.js', '--dump', dump], timeout=900)
        bad = [l for l in out.splitlines() if l.startswith('✗')]
        v = verdict(out)
        return c == 0 and v.startswith('판정: 통과') and not bad and os.path.exists(dump), ' · '.join(bad[:6] + [v]), sec

    def s3():
        c, out, sec = run([PY, '-I', '-X', 'utf8', 'tools/verify_result.py', dump], timeout=900)
        if not (c == 0 and verdict(out).startswith('판정: 통과')):
            return False, out, sec
        c2, out2, sec2 = run([PY, '-I', '-X', 'utf8', 'tools/verify_result_check.py', dump], timeout=900)
        return c2 == 0 and verdict(out2).startswith('판정: 통과'), out + '\n' + out2, round(sec + sec2, 1)

    LEAN = os.path.join(ROOT, 'tools', 'lean')
    STD_AX = {'propext', 'Classical.choice', 'Quot.sound'}

    def s4():
        if not lk:
            return False, 'Lean (lake) 를 찾지 못함', 0
        shutil.rmtree(os.path.join(LEAN, '.lake', 'build'), ignore_errors=True)
        c, out, sec = run([lk, 'build'], timeout=1800, cwd=LEAN)
        lines = [l for l in out.splitlines() if not l.startswith('trace:')]
        bad = [l for l in lines if l.lstrip().startswith(('warning', 'error')) or 'sorry' in l]
        ok = c == 0 and any('Build completed successfully' in l for l in lines) and not bad
        return ok, (' | '.join(bad[:20]) + ' — ' if bad else '') + (lines[-1] if lines else ''), sec

    def s5():
        if not lk:
            return False, 'Lean (lake) 를 찾지 못함', 0
        c, out, sec = run([lk, 'env', 'lean', 'MyAudit.lean'], timeout=1800, cwd=LEAN)
        ls = out.splitlines()
        summ = next((l for l in ls if l.startswith('SUMMARY')), '')
        union = next((l for l in ls if l.startswith('UNION')), '')
        nonstd = next((l for l in ls if l.startswith('NONSTANDARD')), '')
        ax = set(union.split(' ', 1)[1].split(',')) - {''} if ' ' in union else set()
        ok = (
            c == 0
            and bool(summ)
            and ' axiomDecls=0 ' in summ + ' '
            and ax <= STD_AX
            and nonstd.strip() == 'NONSTANDARD 0'
            and 'sorryAx' not in out
        )
        return ok, f'{summ} · {union} · {nonstd}', sec

    def s6():
        if not dn:
            return False, 'deno 를 찾지 못함', 0
        exe = os.path.join(LEAN, '.lake', 'build', 'bin', 'crosscheck.exe' if os.name == 'nt' else 'crosscheck')
        if not os.path.exists(exe):
            return False, '대조 실행 파일이 없음 (4단계 빌드)', 0
        pin, pjs, plean = (os.path.join(tmp, n) for n in ('cross_in.txt', 'cross_js.txt', 'cross_lean.txt'))
        c1, o1, t1 = run([dn, 'run', '--allow-read', f'--allow-write={tmp}', 'tools/lean/cross_check.js', 'input', pin, pjs], timeout=1800)
        if c1 != 0:
            return False, o1, t1
        c2, o2, t2 = run([exe, pin, plean], timeout=1800, cwd=LEAN)
        if c2 != 0:
            return False, o2, round(t1 + t2, 1)
        c3, o3, t3 = run([dn, 'run', '--allow-read', 'tools/lean/cross_check.js', 'check', pjs, plean], timeout=1800)
        tl = [l.strip() for l in o3.splitlines() if l.strip()]
        ok = c3 == 0 and '판정: 통과' in tl
        summary = tl if len(tl) <= 15 else (tl[:14] + tl[-1:])
        return ok, ' · '.join(summary), round(t1 + t2 + t3, 1)

    step(1, '계단 · 훈련 · 난수 · 음원 JS = 파이썬 (tools/cross_check.py)', s1)
    step(2, '화면 코드 점검 (tools/app_check.js)', s2)
    step(3, '결과 파일 다시 만들기 (tools/verify_result.py)', s3)
    step(4, 'Lean 4 빌드 (tools/lean, 처음부터)', s4)
    step(5, 'Lean 공리 감사 (MyAudit.lean)', s5)
    step(6, 'JS ↔ Lean 대조 (cross_check.js · crosscheck)', s6)
    shutil.rmtree(tmp, ignore_errors=True)

    b1 = build()
    same_build = b0['buildSha256'] == b1['buildSha256']
    ok = all(s['ok'] for s in steps) and same_build
    secs = round(time.perf_counter() - t_all, 1)
    with open(os.path.join(ROOT, 'js', 'app.js'), encoding='utf-8') as f:
        ver = next((l.split("'")[1] for l in f if l.startswith('const APP_VERSION')), None)
    rec = {
        'at': now_iso(),
        'ok': ok,
        'seconds': secs,
        'buildSha256': b0['buildSha256'],
        'buildSame': same_build,
        'files': b0['files'],
        'tools': tool_hashes(),
        'steps': steps,
        'appVersion': ver,
    }
    stamp = datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
    with open(os.path.join(LOGDIR, f'{stamp}_{"통과" if ok else "실패"}.json'), 'w', encoding='utf-8') as f:
        json.dump(rec, f, ensure_ascii=False, indent=1)
    if ok:
        old = {}
        if os.path.exists(PASS):
            try:
                with open(PASS, encoding='utf-8') as f:
                    old = json.load(f)
            except Exception:
                old = {}
        hist = (old.get('history') or []) + [{k: rec[k] for k in ('at', 'buildSha256', 'appVersion', 'seconds')}]
        with open(PASS, 'w', encoding='utf-8', newline='\n') as f:
            json.dump({'last': rec, 'history': hist}, f, ensure_ascii=False, indent=1)
            f.write('\n')
    if not same_build:
        print('  ✗ 검산하는 동안 앱 파일이 바뀜 — 통과 기록을 쓰지 않음')
    print(f'판정: {"통과" if ok else "실패"} ({secs} s){" → 검증_통과.json" if ok else ""}')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
