// 화면 흐름 · 보안 · 보고서 · CSV · 다국어 · 이어하기 · 고정 30회 종합 점검 (app_check.js 가 같은 범위에서 실행)
globalThis.__scope = (async () => {
  const H = globalThis.__H;
  const { ok } = H;
  const wait = ms => new Promise(r => H.realSetTimeout(r, ms));
  async function waitFor(fn, maxMs = 15000) {
    const t0 = H.realNow();
    while (H.realNow() - t0 < maxMs) {
      if (fn()) return true;
      await wait(4);
    }
    return false;
  }

  // 1. 초기 상태 & 해시 링크 (#id=P02) & build 해시 대조
  await waitFor(() => BUILD_LOAD && Bank.manifest(), 5000);
  ok('초기 화면 pgHome 활성', $('#pgHome').classList.contains('on'));
  ok('링크 #id=P02 가 참가 번호 입력칸에 자동 채워짐', $('#codeIn').value === 'P02');
  ok('audio/manifest.json 자동 로드 (3800개)', Bank.manifest()?.summary?.nStripes === 3800);
  {
    const fh = {};
    for (const f of H.appFiles) fh[f] = await H.sha256(H.fileBytes(f));
    const whole = await H.sha256(new TextEncoder().encode(Object.keys(fh).sort().map(k => `${k}:${fh[k]}\n`).join('')));
    ok('BUILD_LOAD 해시 = 실제 디스크 파일 SHA-256', BUILD_LOAD?.ok && BUILD_LOAD.buildSha256 === whole, BUILD_LOAD?.error || '');
    H.passRecord = { last: { ok: true, buildSha256: whole, files: fh, appVersion: APP_VERSION, at: iso() }, history: [{ buildSha256: whole, appVersion: APP_VERSION, at: iso() }] };
  }

  // 2. 보안/개인정보/HTTPS/인앱 브라우저 헬퍼 검증
  ok('HTTPS 업그레이드: 원격 http → https', httpsRedirectUrl({ protocol: 'http:', host: 'mi-rae-lab.github.io', hostname: 'mi-rae-lab.github.io', pathname: '/ci-stripes-test/', search: '', hash: '#id=P1' }) === 'https://mi-rae-lab.github.io/ci-stripes-test/#id=P1');
  ok('HTTPS 업그레이드: localhost 는 유지', httpsRedirectUrl({ protocol: 'http:', host: 'localhost:8822', hostname: 'localhost', pathname: '/', search: '', hash: '' }) === null);
  ok('인앱 브라우저 감지 (KakaoTalk)', !!inAppBrowser('Mozilla/5.0 KAKAOTALK 10.0'));
  ok('PII 감지 (전화번호 · 이메일 · 주민번호)', hasPiiLike('010-1234-5678') && hasPiiLike('a@b.com') && hasPiiLike('900101-1234567') && !hasPiiLike('오른쪽 맵 A'));

  // 3. 검사 방법 화면 (pgMethods)
  $('#goMethods').click();
  ok('검사 방법 화면 열림 · 절차 표 렌더', $('#pgMethods').classList.contains('on') && $('#methodsBody').innerHTML.includes('3I-2AFC'));
  $('#mHome').click();
  ok('검사 방법 → 처음 화면 복귀', $('#pgHome').classList.contains('on'));

  // 4. 준비 화면 (pgSetup) + PII 경고 + XSS 입력 준비
  $('#goSetup').click();
  ok('준비 화면 pgSetup 활성', $('#pgSetup').classList.contains('on') && $('#setupNext').disabled);
  $('#earPick').querySelector('[data-v="R"]').click();
  $('#pathPick').querySelector('[data-v="bt"]').click();
  ok('귀·경로 선택 시 다음 단추 활성 + 블루투스 안내 표시', !$('#setupNext').disabled && !$('#btNote').hidden);
  $('#infoAge').value = '40s';
  $('#infoMaker').value = 'medel';
  $('#infoNote').value = '010-9999-8888';
  $('#infoNote').dispatchEvent({ type: 'input' });
  ok('메모 PII 입력 시 경고 표시', !$('#notePrivWarn').hidden);
  $('#infoNote').value = '<script>alert("xss")</script>맵A';
  $('#infoNote').dispatchEvent({ type: 'input' });
  ok('일반 메모(XSS 시도 문자열 포함)는 PII 경고 숨김', $('#notePrivWarn').hidden);
  $('#setupNext').click();
  ok('소리 맞추기 화면 pgSound 활성', $('#pgSound').classList.contains('on'));

  // 5. 소리 맞추기 (D=5.0 STRIPES · 1.5s 소프트스타트 · 고볼륨 경고 · 데모 · 유지 신호)
  $('#osVol').value = '85';
  $('#osVol').dispatchEvent({ type: 'input' });
  ok('볼륨 80% 이상 입력 시 고볼륨 경고 표시', !$('#volHighWarn').hidden);
  $('#osVol').value = '45';
  $('#osVol').dispatchEvent({ type: 'input' });
  ok('볼륨 45% 입력 시 고볼륨 경고 숨김', $('#volHighWarn').hidden);

  const nAudio0 = H.audioLog.length;
  $('#noisePlay').click();
  await waitFor(() => H.audioLog.length > nAudio0, 4000);
  ok('D=5.0 STRIPES 크기 맞추기 재생 + 1.5 s 소프트스타트', H.audioLog.length > nAudio0 && PRE.noise.length === 1 && PRE.noise[0].density === 5.0 && PRE.noise[0].softStartS === 1.5);
  ok('18 Hz 유지 신호 자동 켜짐 + 리미터 장착', !!keep && keep.kind === 'tone18all' && !!limiter);
  H.key('Escape');
  ok('소리 맞추기 화면 Esc → 정지 기록', PRE.noise[0].stoppedAt !== undefined);

  $('#demoUp').click();
  await waitFor(() => PRE.demo.length === 1, 3000);
  $('#demoDown').click();
  await waitFor(() => PRE.demo.length === 2, 3000);
  ok('올라가는/내려가는 예시(D=1.1) 재생 기록', PRE.demo[0].kind === 'up' && PRE.demo[1].kind === 'down');

  // 유지 신호 끄기 → 다시 켜기
  $('#keepToggle').click();
  ok('유지 신호 사용자 끄기', keepUserOff && !keep);
  $('#keepToggle').click();
  ok('유지 신호 다시 켜기', !keepUserOff && !!keep);

  $('#volOk').click();
  ok('편안한 크기 확인 시 소리 점검 단추 활성', !$('#soundNext').disabled);
  $('#soundNext').click();

  // 6. 네 번 소리 점검 (2회 + Esc 일시정지 + 다시 듣기)
  ok('소리 점검 화면 pgOnset 활성', $('#pgOnset').classList.contains('on'));
  await waitFor(() => ONSET.phase === 'awaiting', 4000);
  H.key('Escape');
  ok('소리 점검 Esc → 일시정지 상태', ONSET.phase === 'suspended');
  $('#onReplay').click();
  await waitFor(() => ONSET.phase === 'awaiting', 4000);
  $('#onCountPick').querySelector('[data-v="4"]').click();
  $('#onFirstPick').querySelector('[data-v="no"]').click();
  $('#onTrialNext').click();
  await waitFor(() => ONSET.idx === 1 && ONSET.phase === 'awaiting', 4000);
  $('#onCountPick').querySelector('[data-v="4"]').click();
  $('#onFirstPick').querySelector('[data-v="no"]').click();
  $('#onTrialNext').click();
  ok('소리 점검 2회 완료 → 결과 카드 표시 (정상)', !$('#onsetResCard').hidden && PRE.onset?.summary?.verdict === '정상');

  // 7. 본 회기 1 시작: 기본은 연습 미포함(체크 해제)이지만 소리 점검 결과 화면의 ‘처음에 연습 1회 먼저 하기’ 단추로 연습 관문 진입
  ok('기본 설정: 연습 체크 해제 · 바로 본 검사 단추 + 연습 먼저 단추 표시', !$('#includeTraining').checked && $('#onsetStart').textContent === '본 검사 시작하기' && !$('#onsetStartPractice').hidden);
  $('#onsetStartPractice').click();
  await waitFor(() => S && S.cur && S.cur.kind === 'gate', 5000);
  ok('회기 시작 + 검산 통과 코드 판정 (연습 포함)', S.session.build.verified?.status === 'pass' && S.session.trainingSkipped === false);

  // 도우미: 현재 시행이 awaiting 될 때까지 기다렸다가 답하기
  async function answerTrial(wantCorrect, opt = {}) {
    const okWait = await waitFor(() => awaiting && S?.cur?.phase === 'awaiting', 6000);
    if (!okWait) throw new Error('awaiting 대기 초과 (phase=' + S?.cur?.phase + ')');
    const C = S.cur, tg = C.pend.draw.targetPos;
    if (opt.dunno) { $('#dunno').click(); return; }
    const pickPos = wantCorrect ? tg : (tg === 'A' ? 'B' : 'A');
    if (opt.key) H.key(pickPos === 'A' ? '1' : '3');
    else (pickPos === 'A' ? IV_BTNS[0] : IV_BTNS[2]).click();
  }

  // 예시 6회: 첫 시행에 초록 힌트(.hint-target) · 모르겠음 숨김 확인
  await waitFor(() => awaiting && S?.cur?.phase === 'awaiting', 6000);
  const hintBtns = IV_ANS_BTNS.filter(b => b.classList.contains('hint-target'));
  ok('예시 6회: 표적 버튼 초록 힌트 표시 · 모르겠음 숨김', hintBtns.length === 1 && $('#dunno').hidden);
  for (let i = 0; i < 6; i++) {
    await answerTrial(true);
  }
  await waitFor(() => $('#pgBreak').classList.contains('on') && LAST_BREAK?.kind === 'examples-done', 6000);
  ok('예시 6회 완료 → 쉬기 전환 화면(examples-done)', LAST_BREAK?.kind === 'examples-done');
  $('#bNext').click();

  // 통과 검사: CWCCC (연속 아닌 4/5) 로 통과 확인
  for (const c of [true, false, true, true, true]) {
    await answerTrial(c, { key: true });
  }
  await waitFor(() => $('#pgBreak').classList.contains('on') && LAST_BREAK?.kind === 'gate-passed', 6000);
  ok('통과 검사 CWCCC(4/5) 통과 → 쉬기 화면(gate-passed)', LAST_BREAK?.kind === 'gate-passed' && Analysis.gatePassed(S.session.runs[0]));
  // 본 1차: 정밀 패턴으로 역치 ~ 2.0 D 유도 + 특수 사건들(이른 키 · 잠깐 쉬기 · 소리 끄기 Esc · 화면 가려짐 · 모르겠음) 모두 검증!
  // (a) 재생 중 이른 키 입력 + 화면 가려짐 → hidden_during_playback 무효 시행 확인 (마이크로태스크 훅으로 CPU 속도 무관 100% 결정적 검증)
  let earlyOk = false, hidOk = false;
  const playInterruptDone = new Promise(res => {
    H.onAudioPlay = () => {
      H.key('1');
      earlyOk = (S.cur?.pend?.earlyInputs?.length || 0) >= 1;
      H.visibility(true);
      hidOk = !!(S.cur?.trials.some(t => !t.valid && t.invalidReason === 'hidden_during_playback') && S.cur.state.densityTicks === 11);
      res();
    };
  });
  $('#bNext').click();
  await waitFor(() => S?.cur?.kind === 'adaptive', 4000);
  await playInterruptDone;
  ok('재생 중 이른 키 → earlyInputs 기록', earlyOk);
  ok('재생 중 화면 가려짐 → hidden_during_playback 무효 시행(INVALID_NO_CHANGE)', hidOk);
  H.visibility(false);
  await waitFor(() => awaiting && S?.cur?.phase === 'awaiting', 6000);
  ok('화면 복귀 후 같은 밀도(1.1)로 대체 시행 연결', S.cur.pend.ticks === 11 && !!S.cur.pend.replacesTrialId);

  // (b) 잠깐 쉬기 (유지 신호 유지, 진행 상태 보존)
  $('#restBtn').click();
  ok('잠깐 쉬기 → suspended, 18 Hz 유지 신호 계속 유지', S.cur.phase === 'suspended' && !!keep && !$('#resumeAudioWrap').hidden);
  $('#resumeAudioBtn').click();
  await waitFor(() => awaiting && S?.cur?.phase === 'awaiting', 6000);

  // (c) 소리 끄기(Esc) → 유지 신호도 꺼짐 → 소리 다시 재생 → 복원
  H.key('Escape');
  ok('소리 끄기(Esc) → 오디오와 18 Hz 유지 신호 모두 차단', S.cur.phase === 'suspended' && !keep && keepMuted);
  $('#resumeAudioBtn').click();
  await waitFor(() => awaiting && S?.cur?.phase === 'awaiting', 6000);
  ok('소리 다시 재생 → 18 Hz 유지 신호 복원', !!keep && !keepMuted);

  // (d) 모르겠음 1회 사용 확인
  await answerTrial(true, { dunno: true });
  await waitFor(() => S.cur.trials.some(t => t.unsure), 4000);
  ok('‘모르겠음’ 클릭 → unsure=true 기록', S.cur.trials.some(t => t.valid && t.unsure));

  // (e) 본 1차 완료까지 진행 (목표 역치 약 2.0 D — D < 2.0 이면 정답, >= 2.0 이면 오답)
  async function finishAdaptiveTarget(targetD) {
    let guard = 0;
    while (S && S.cur && S.cur.kind === 'adaptive' && guard++ < 120) {
      const got = await waitFor(() => (awaiting && S?.cur?.phase === 'awaiting') || !S || !S.cur || $('#pgEnd').classList.contains('on') || $('#pgBreak').classList.contains('on'), 6000);
      if (!got || !S || !S.cur || !awaiting) break;
      const curD = S.cur.state.densityTicks / 10;
      await answerTrial(curD < targetD);
      await wait(15);
    }
    await waitFor(() => $('#pgEnd').classList.contains('on') || $('#pgBreak').classList.contains('on'), 6000);
  }
  await finishAdaptiveTarget(2.0);
  ok('본 1차 완료 → 결과 화면 · 2차 제안(againBox) 표시', $('#pgEnd').classList.contains('on') && !$('#againBox').hidden && S?.offer?.kind === 'again');
  ok('본 1차 기록 대조(Analysis.audit) 통과', S.session.runs[1].audit?.ok === true && S.session.runs[1].result?.thr !== null);

  // 끝 질문(집중도) 선택
  $('#focusPick').querySelector('[data-v="good"]').click();
  ok('끝 질문(집중도) 기록됨', SHOWN.focusEnd === 'good');

  // 8. 2차 제안 수락 → 목표 역치 ~ 4.2 D (1차와 > 1.0 D 차이 → P8 3차 제안 발동!)
  $('#againBtn').click();
  ok('2차 수락 → 쉬기 화면(round)', $('#pgBreak').classList.contains('on'));
  $('#bNext').click();
  await waitFor(() => S?.cur?.kind === 'adaptive', 4000);
  await finishAdaptiveTarget(4.2);
  ok('2차 완료 후 |D1-D2| > 1.0 D → P8 3차 추가 제안(extra) 표시', $('#pgEnd').classList.contains('on') && !$('#againBox').hidden && S?.offer?.kind === 'extra');

  // 9. 3차 수락 → 목표 역치 ~ 3.5 D → 완료
  $('#againBtn').click();
  $('#bNext').click();
  await waitFor(() => S?.cur?.kind === 'adaptive', 4000);
  await finishAdaptiveTarget(3.5);
  ok('3차 완료 → 추가 제안 없이 최종 종료', $('#pgEnd').classList.contains('on') && $('#againBox').hidden && !S);
  const sess1 = SHOWN;
  const summ1 = Analysis.sessionSummary(planById(sess1.planId), sess1.runs);
  ok('3회 본 측정 모두 audit 통과 · 평균 계산', summ1.nNumeric === 3 && summ1.mean > 2 && sess1.runs.every(r => r.audit?.ok));

  // 10. JSON 저장 · 전문가 HTML 보고서(CSP/XSS) · 요약 복사
  $('#saveFile').click();
  $('#saveReport').click();
  $('#copyText').click();
  const dl1 = await H.takeDownloads();
  ok('결과 JSON + 전문가 보고서 HTML 다운로드 생성', dl1.length === 2 && dl1[0].name.endsWith('.json') && dl1[1].name.endsWith('.html'));
  const json1 = JSON.parse(await dl1[0].blob.text());
  const rep1 = await dl1[1].blob.text();
  ok('전문가 HTML 보고서: script-src none · connect-src none · XSS 이스케이프', rep1.includes("script-src 'none'") && rep1.includes("connect-src 'none'") && !rep1.includes('<script>alert("xss")</script>') && rep1.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));
  ok('요약 복사 동작', H.clip.length >= 1 && H.clip[0].text.includes('STRIPES'));
  if (H.dump) H.dump(json1);

  // 11. 중간 저장 → 이어하기(다른 표본화율 48 kHz + silence_loop 유지 신호) + 잠시 멈춤(취소/확정)
  $('#toHome').click();
  $('#goSetup').click();
  $('#earPick').querySelector('[data-v="L"]').click();
  $('#pathPick').querySelector('[data-v="wired"]').click();
  $('#codeIn').value = 'P02';
  $('#infoPlan').value = 'p9';
  $('#includeTraining').click();
  ok('연습 체크 시 단추 문구가 연습 시작으로 전환 · 중복 단추 숨김', $('#includeTraining').checked && $('#onsetSkip').textContent === '건너뛰고 연습 시작' && $('#onsetStartPractice').hidden);
  $('#setupNext').click();
  $('#keepModeSel').value = 'silence_loop';
  $('#keepModeSel').dispatchEvent({ type: 'change' });
  $('#volOk').click();
  $('#soundNext').click();
  $('#onsetSkip').click();
  await waitFor(() => S && S.cur && S.cur.kind === 'gate', 5000);
  // 예시 6 + 통과 4/5
  for (let i = 0; i < 6; i++) await answerTrial(true);
  await waitFor(() => $('#pgBreak').classList.contains('on'), 6000);
  $('#bNext').click();
  for (let i = 0; i < 5; i++) await answerTrial(true);
  await waitFor(() => $('#pgBreak').classList.contains('on') && LAST_BREAK?.kind === 'gate-passed', 6000);
  // 저장하고 나중에 이어하기
  $('#bSaveLater').click();
  ok('중간 저장 → 홈 화면 복귀 · 이어서 하기 카드 표시', $('#pgHome').classList.contains('on') && !$('#homeResume').hidden);
  // 다른 표본화율(48 kHz) 화면에서 이어하기 흉내
  H.forceSampleRate = 48000;
  ctx = null; keep = null;
  $('#homeResumeList').querySelector('[data-resume]').click();
  await waitFor(() => $('#pgBreak').classList.contains('on') && LAST_BREAK?.kind === 'resume', 6000);
  ok('이어하기 → 저장된 silence_loop 유지 신호 복원 + 48 kHz 세션 재개', keepMode === 'silence_loop' && S?.session?.events.some(e => e.type === 'session-resume'));

  // 11a. v1.0.1 회귀: 이어하기 예시 다시 듣기(ephemeralReplay) 중 기술적 실패 10회 → 본 회기 오염/종료 없이 resume 복귀
  {
    const idxBefore = S.idx, runsBefore = S.session.runs.length;
    $('#bPractice').click();
    await waitFor(() => S?.cur?.ephemeralReplay === true && awaiting && S?.cur?.phase === 'awaiting', 6000);
    S.cur.state = { ...S.cur.state, status: 'technical_failure', technicalCount: 10 };
    finishRun();
    ok('v1.0.1 회귀: ephemeralReplay 기술적 실패 시 본 runs/idx 유지 · resume 화면 복귀',
      S && S.cur === null && S.idx === idxBefore && S.session.runs.length === runsBefore && !S.session.end && $('#pgBreak').classList.contains('on') && LAST_BREAK?.kind === 'resume');
  }

  $('#bNext').click();
  await waitFor(() => awaiting && S?.cur?.phase === 'awaiting', 6000);
  // 11b. v1.0.1 회귀: 화살표 키(ArrowLeft=A, ArrowRight=B) 응답
  H.key('ArrowLeft');
  await waitFor(() => S?.cur?.trials?.length === 1, 3000);
  const tArrowL = S.cur.trials[0];
  ok('v1.0.1 회귀: ArrowLeft 키 → A 응답 기록', tArrowL?.response === 'A' && tArrowL?.inp === 'key');
  await waitFor(() => awaiting && S?.cur?.phase === 'awaiting', 6000);
  H.key('ArrowRight');
  await waitFor(() => S?.cur?.trials?.length === 2, 3000);
  const tArrowR = S.cur.trials[1];
  ok('v1.0.1 회귀: ArrowRight 키 → B 응답 기록', tArrowR?.response === 'B' && tArrowR?.inp === 'key');
  await waitFor(() => awaiting && S?.cur?.phase === 'awaiting', 6000);
  // 잠시 멈춤 → 취소 후 확정(run-abandoned)
  H.confirmAnswer = false;
  $('#stopBtn').click();
  ok('잠시 멈춤 취소 → 측정 계속 유지', !!S?.cur);
  H.confirmAnswer = true;
  $('#stopBtn').click();
  ok('잠시 멈춤 확정 → run-abandoned 기록 · 쉬기 화면', $('#pgBreak').classList.contains('on') && S.session.events.some(e => e.type === 'run-abandoned'));
  // 11c. v1.0.1 회귀: loading 단계 중 잠깐 쉬기 · 소리 끄기 시 abandoned RNG 기록 보존 → audit 통과
  $('#bNext').click();
  const wasLoading1 = S?.cur?.phase === 'loading' && S.cur.pend && !S.cur.pend.recorded;
  $('#restBtn').click();
  const abAfterRest = S?.cur?.abandoned?.length === 1 && S.cur.abandoned[0].why === 'short-rest';
  let wasLoadingOrPlay = false, abAfterMute = false;
  const muteDone = new Promise(res => {
    H.onAudioPlay = () => {
      wasLoadingOrPlay = S?.cur?.phase === 'playing';
      $('#muteNowBtn').click();
      abAfterMute = S?.cur?.abandoned?.length === 2 && S.cur.abandoned[1].why === 'safety-mute';
      res();
    };
  });
  $('#resumeAudioBtn').click();
  await muteDone;
  ok('v1.0.1 회귀: loading 중 잠깐 쉬기 · 재생 중 소리 끄기 → abandoned RNG 2건 누락 없이 기록', wasLoading1 && abAfterRest && wasLoadingOrPlay && abAfterMute);
  $('#resumeAudioBtn').click();
  await waitFor(() => S?.cur?.kind === 'adaptive' && awaiting, 6000);
  await finishAdaptiveTarget(3.0);
  const lastResRun = S.session.runs[S.session.runs.length - 1];
  ok('v1.0.1 회귀: loading 중단 포함 본 측정 완료 → audit 통과(RNG 체인 일치)', $('#pgBreak').classList.contains('on') && lastResRun?.audit?.ok === true && lastResRun?.abandoned?.length >= 2);
  $('#bEnd').click();
  ok('여기까지만 하기 → 결과 화면', $('#pgEnd').classList.contains('on'));
  $('#saveFile').click();
  const dlRes = await H.takeDownloads();
  const jsonRes = JSON.parse(await dlRes[0].blob.text());
  if (H.dump) H.dump(jsonRes, 'resume');
  H.forceSampleRate = null; ctx = null; keep = null;

  // 12. 통과 검사 4묶음 실패 → D=1.1 고정 30회 폴백(fallback) 흐름 검증
  $('#toHome').click();
  $('#goSetup').click();
  $('#earPick').querySelector('[data-v="L"]').click();
  $('#pathPick').querySelector('[data-v="speaker"]').click();
  $('#codeIn').value = 'P03';
  $('#infoPlan').value = 'one';
  $('#includeTraining').click();
  $('#setupNext').click();
  $('#keepModeSel').value = 'tone18all';
  $('#keepModeSel').dispatchEvent({ type: 'change' });
  $('#volOk').click();
  $('#soundNext').click();
  $('#onsetSkip').click();
  await waitFor(() => S && S.cur && S.cur.kind === 'gate', 5000);
  for (let i = 0; i < 6; i++) await answerTrial(true);
  await waitFor(() => $('#pgBreak').classList.contains('on') && LAST_BREAK?.kind === 'examples-done', 6000);
  $('#bNext').click();
  // 4묶음 × 5시행 모두 2/5 실패
  for (let b = 0; b < 4; b++) {
    for (const c of [true, true, false, false, false]) await answerTrial(c);
  }
  await waitFor(() => $('#pgBreak').classList.contains('on') && LAST_BREAK?.kind === 'gate-fallback', 6000);
  ok('통과 검사 4묶음 실패 → 고정 30회 전환 화면(gate-fallback)', LAST_BREAK?.kind === 'gate-fallback');
  $('#bNext').click();
  for (let i = 0; i < 30; i++) await answerTrial(i % 2 === 0);
  await waitFor(() => $('#pgEnd').classList.contains('on'), 6000);
  const fbRun = SHOWN.runs[0];
  ok('고정 30회 완료 → 정답률 50.0% · 95% CI · 숫자 역치 없음', fbRun.result?.status === 'training_gate_failed' && fbRun.result?.fallback?.n === 30 && fbRun.result?.fallback?.k === 15 && fbRun.result?.thr === undefined && fbRun.audit?.ok);
  $('#saveFile').click();
  const dlFb = await H.takeDownloads();
  const jsonFb = JSON.parse(await dlFb[0].blob.text());
  if (H.dump) H.dump(jsonFb, 'fallback');

  // 12b. v1.0.2 기본 흐름: 연습 체크 안 함 → 연습 문제(예시·확인) 없이 바로 본 검사 1차 시작
  $('#toHome').click();
  $('#goSetup').click();
  $('#earPick').querySelector('[data-v="R"]').click();
  $('#pathPick').querySelector('[data-v="speaker"]').click();
  $('#codeIn').value = 'P04';
  $('#infoPlan').value = 'p8';
  ok('v1.0.2 기본: 연습 체크박스 기본 미선택 상태', !$('#includeTraining').checked && $('#planInfo').textContent.includes('연습 없이 바로 본 검사'));
  $('#setupNext').click();
  $('#volOk').click();
  $('#soundNext').click();
  $('#onsetSkip').click();
  await waitFor(() => S && S.cur && S.cur.kind === 'adaptive', 5000);
  ok('v1.0.2 기본: 연습 없이 바로 본 검사 1차 진입 · trainingSkipped=true', S.cur.kind === 'adaptive' && S.session.trainingSkipped === true && S.plan.length === 1 && S.plan.every(x => x.kind !== 'gate'));
  await finishAdaptiveTarget(2.5);
  ok('v1.0.2 연습 생략 1차 완료 → 2차 제안 정상 표시 · audit 통과', $('#pgEnd').classList.contains('on') && !$('#againBox').hidden && SHOWN.runs.length === 1 && SHOWN.runs[0].audit?.ok === true && $('#endNotes').innerHTML.includes('연습 문제'));
  $('#finishBtn').click();

  // 13. 받은 결과 보기 (pgViewer): 다중 열기 · 유지 신호 분리 비교 · CSV 내보내기 · 보고서
  $('#toHome').click();
  $('#goViewer').click();
  $('#vLocal').click();
  ok('뷰어: 이 기기 검사 4개 열기 (연습 생략 회기 포함)', VIEW.sessions.length === 4 && $('#vList').innerHTML.includes('연습 생략'));
  ok('뷰어: 같은 참가번호 P02 이지만 유지 신호가 달라(tone18all vs silence_loop) 분리 경고 표시', $('#vCompare').innerHTML.includes('분리'));
  $('#vCsvRuns').click();
  $('#vCsvTrials').click();
  $('#vReport').click();
  const dlV = await H.takeDownloads();
  ok('뷰어: 측정 CSV · 시행 CSV · 통합 보고서 생성', dlV.length === 3 && dlV[0].name.endsWith('.csv') && dlV[1].name.endsWith('.csv') && dlV[2].name.endsWith('.html'));
  const rRows = H.parseCsv(await dlV[0].blob.text());
  const tRows = H.parseCsv(await dlV[1].blob.text());
  const repAllTxt = await dlV[2].blob.text();
  ok('측정 CSV 행 수 · 칸 수 · 연습건너뜀 열 일관성', rRows.length >= 8 && rRows.every(r => r.length === rRows[0].length) && rRows[0][rRows[0].length - 1] === '연습건너뜀' && rRows.some(r => r[r.length - 1] === '1') && rRows.some(r => r[r.length - 1] === '0'));
  ok('전문가 통합 보고서에 연습 생략 표시 포함', repAllTxt.includes('연습 생략'));
  ok('시행 CSV 행 수 · 칸 수 일관성', tRows.length > 80 && tRows.every(r => r.length === tRows[0].length));

  // 같은 회기의 더 진행된 파일 교체(viewAdd)
  const olderClone = JSON.parse(JSON.stringify(json1.sessions[0]));
  olderClone.runs = olderClone.runs.slice(0, 1);
  olderClone.updated = '2020-01-01T00:00:00.000Z';
  const rOld = viewAdd(sanitizeSession(olderClone), 'old.json');
  ok('뷰어: 같은 회기의 오래된 파일은 기존 완료본 유지', rOld.how === 'older');

  // 14. 한/영 전환 (applyLang)
  $('#langToggle').click();
  ok('영문 전환(EN) 정상 적용', LANG === 'en' && $('#appTitle').textContent === 'STRIPES Test' && document.documentElement.getAttribute('lang') === 'en');
  $('#langToggle').click();
  ok('한국어 복귀(KO) 정상 적용', LANG === 'ko' && $('#appTitle').textContent === 'STRIPES 검사' && document.documentElement.getAttribute('lang') === 'ko');

  // 15. 이 기기 기록 지우기
  $('#vHome').click();
  H.confirmAnswer = true;
  $('#homeClearAll').click();
  ok('이 기기 기록 지우기 → DB · localStorage · 뷰어 초기화', DB.sessions.length === 0 && !H.store.has(STORE_KEY) && VIEW.sessions.length === 0);

  clearInterval(KEEPMON_TIMER);
})();
