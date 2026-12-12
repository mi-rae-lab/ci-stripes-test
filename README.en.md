# STRIPES (Spectro-Temporal Ripple for Investigating Processor EffectivenesS) Test — for Cochlear Implant Users

[한국어](README.md) · **English**

A listening test where you find the **upward-gliding sound (box 1 or box 3)** that moves opposite to the **downward reference sound in the middle (box 2)**.
It adaptively increases the spectro-temporal ripple density (`D = 1.1–20.0`, `RPO = D / 5`) to measure how fine a frequency-and-time pattern you can discriminate.
In hearing research, this test is called **STRIPES** (Spectro-Temporal Ripple for Investigating Processor EffectivenesS).

This test is designed for cochlear implant users listening acoustically through their everyday sound processor. It uses the frozen MIT-licensed **webSTRIPES** audio bank from the Cambridge Hearing Group (Archer-Boyd et al., 2023; Bysouth-Young et al., 2025; Goehring & Carlyon, 2026) together with a fully verified static webview.

## Try it now

**https://mi-rae-lab.github.io/ci-stripes-test/#lang=en**

No installation is needed. Open the link above in Chrome, Edge, or Safari.
The page opens in Korean by default; switch with the `EN` / `KO` button at the top right, or append `#lang=en`.
To test locally from the repository folder:

```bash
python3 -m http.server 8822
```

Then open `http://localhost:8822/#lang=en`.

## What you can learn from this test

- **Spectro-temporal resolution (`D` and `RPO`)**: See on a chart how dense an upward-vs-downward spectro-temporal pattern you can distinguish.
- **Speech and music cues**: Vowel formant transitions, consonant-vowel boundaries, speech intonation, and melodic movement all rely on combined frequency-and-time changes.
- **Left/right and before/after comparison**: Test each ear separately, or compare results before and after changing a sound processor setting or program under the same conditions.
- **Report for consultations**: Save a **specialist report (`.html`)** to review with your audiologist or cochlear implant engineer.

### Auditory science behind STRIPES (speech, music, and everyday sound)

STRIPES presents concurrent frequency glides sweeping at 5 octaves/second across 250–8,000 Hz, varying density `D` to probe how cleanly the auditory system resolves simultaneous spectral and temporal structure:

| Density range (`D` / `RPO`) | Acoustic cues reflected | Relevance to speech, music, and everyday sound |
|---|---|---|
| **Low density (`D` ~1.1–3.0, `RPO` 0.22–0.60)** | Broad spectral separation and slow glide direction contrast | Large vowel changes, wide pitch/intonation sweeps, coarse timbre differences |
| **Mid density (`D` ~3.1–7.0, `RPO` 0.62–1.40)** | Spectro-temporal contrast across neighboring frequency channels | Consonant-vowel formant transitions, talker timbre cues, separating speech in noise |
| **High density (`D` ≥ 7.1, `RPO` ≥ 1.42)** | Fine-grained frequency-time grid discrimination | Detailed harmonic structure and subtle pitch or timbre shifts |

- **Group-level research context:** Prior cochlear implant studies (Archer-Boyd et al., 2018, 2023; Bysouth-Young et al., 2025; Goehring & Carlyon, 2026) have reported group-level associations between STRIPES thresholds, electrode channel interaction, and speech recognition.
- *Note: These are general facts from hearing science and psychoacoustics; they are not medical diagnoses and cannot determine an individual's speech or music ability.*

## What you need

- A quiet place
- About 10–15 minutes for training + one adaptive run (you can save partway through and resume later)
- Your everyday sound processor program and volume
- A computer is recommended (phones and tablets also work)
  - On iPhone, switch off the side silent switch so sound can play.

## How it works

1. Tap **Start**, then choose the ear, listening method, and test plan (default `p8`: Run 1, then offers Run 2, and offers Run 3 if `|Run 1 − Run 2| > 1.0 D`).
   - When testing one ear, take off the sound processor or hearing aid on the other side.
   - By default, the test starts **directly with the main test (no practice trials)**. Check **“Do practice first (6 guided examples + 5-trial check)”** on the Setup screen (or tap **Do practice first** on the Sound check result screen) whenever you want the guided warm-up first.
2. Tap **Play sound** and adjust your device volume to a comfortable, clearly audible level using the `D = 5.0` STRIPES calibration sound.
   - Start at half device volume or lower; the calibration sound fades in gradually over 1.5 seconds.
   - A nearly inaudible 18 Hz keep-alive tone turns on automatically (or choose the original silence MP3 loop or turn keep-alive off).
   - Keep the volume fixed once set.
3. Do the **sound check** twice (3 s silence, then 4 short beeps) to check for onset clipping (skippable).
4. *(Optional)* If you checked **Do practice first**, complete **Training (6 guided examples + screening gate)**:
   - During the 6 examples (`D = 1.1`), the upward target box is highlighted in green.
   - Next, pass the screening gate (`≥ 4/5` at `D = 1.1`, up to 4 blocks) to enter the adaptive staircase. If all 4 blocks are missed, the test switches to 30 fixed trials at `D = 1.1` and reports % correct + 95% exact Clopper–Pearson CI.
5. Complete the **main test**. Boxes 1 · 2 · 3 light up as each sound plays.
   - **Box 2 (middle) is always the downward reference.** Choose **1** or **3** for the **upward-gliding sound** (keyboard `1`/`3`, `A`/`B`, or `←`/`→`).
   - Tap **Not sure** (keyboard `0`) only when all three sounds feel completely identical.
   - Tap **Mute now** (or `Esc`) at any time to cut audio immediately without losing progress; tap **Short rest** or **Save & resume later** whenever you need a break.
6. When finished, tap **Save result file** (JSON) and/or **Save specialist report** (`.html`, printable to PDF).

## Disclaimer and Legal Notice (Medical Device Disclaimer)

> **For research and educational purposes only. This software is not a medical device and does not replace official medical diagnostic instruments or professional clinical care.**

- **Not a medical device:** This tool is not approved, cleared, or certified as a medical device (SaMD) under Korean, US FDA, or EU MDR regulations, and must not be used for diagnosing, treating, or directly programming a cochlear implant MAP.
- **Uncalibrated sound levels:** Because it runs in general browsers, sound pressure levels (dB SPL) are uncalibrated. Always listen at a comfortable volume.
- **Legal compliance for human research:** Academic human-subjects use requires IRB approval and informed consent in accordance with applicable regulations.
- **No warranty:** Provided “AS IS” under the MIT License without warranty of any kind.
- **Third-party audio bank & non-endorsement notice:** The frozen STRIPES MP3 stimuli originate from the Cambridge Hearing Group's public **webSTRIPES** repository (commit `2743c07`, MIT License, [`audio/LICENSE-webstripes.md`](audio/LICENSE-webstripes.md)). This application is an independent open-source implementation and is not affiliated with, endorsed by, or sponsored by the University of Cambridge, MRC CBU, or the original authors.

## Hearing safety safeguards

- **Digital headroom & `-1 dBFS` output limiter:** All frozen STRIPES MP3s average ~`-20.6 dBFS` (max peak `-5.76 dBFS`, zero clipping) and pass through a `-1 dBFS` `DynamicsCompressorNode` brickwall limiter plus a buffer sanitizer rejecting `NaN`/`Infinity`/`> 0.99` samples.
- **1.5-second soft-start calibration:** The `D = 5.0` calibration sound fades in gently over 1.5 s.
- **One-tap `Mute now` & `Esc` emergency stop:** Immediately cuts all audio (including keep-alive) without a confirmation dialog and resumes safely without losing progress.
- **High-volume alert:** Warns immediately when `80%` or higher is entered in the device volume field.

## Privacy and security

- **Strict in-browser processing:** Zero backend servers, databases, cookies, analytics, or external CDNs/fonts/scripts. Network reads are strictly limited to the 8 same-origin static files, `검증_통과.json`, and the same-origin `audio/` bank (`GET`, `credentials: 'omit'`, `no-referrer`).
- **Strict CSP & HTTPS:** Enforces `default-src 'none'`, `script-src 'self'`, `style-src 'self'`, `connect-src 'self'`, `media-src 'none'`, `frame-src 'none'`, `worker-src 'none'`, `form-action 'none'`, `object-src 'none'`, and `no-referrer`.
- **Local-only storage & instant wipe:** Results live exclusively in `localStorage` (`ciStripes.v1`), export only on explicit user action, and can be wiped immediately via **Delete local records** on the home screen.
- **Server-free hash links (`#id=`):** Pass `#id=P02&plan=p8&lang=en` via the URL hash so parameters never appear in server request logs.

---

## For clinicians and researchers

- **URL hash parameters:** `#id=P02`, `#plan=p8|p8prac|p9|one`, `#practice=1` (pre-check “Do practice first”; unchecked by default), `#lang=en|ko`.
- **Clinician / Researcher Viewer:** Open one or more JSON files from the bottom of the home screen to inspect summary tables, `D` / `RPO` comparison charts (automatically separating sessions with different keep-alive modes), staircase plots, full RNG/file/staircase self-audits, A/B position bias (excluding “Not sure”), specialist HTML reports, and Runs/Trials CSVs.
- **Independent Python replay verifier (stdlib only, no third-party dependencies):**

  ```bash
  python3 -I -X utf8 tools/verify_result.py received_file.json
  ```

## Test method (summary)

Full technical documentation is in [Methods](방법.en.md).

| | |
|---|---|
| Task | 3I-2AFC (`A–X–B`): middle `X` is always downward (reference); choose `1` (`A`) or `3` (`B`) as the upward target |
| Audio bank | Frozen C1 `webstripes` bank: 3,800 MP3s (`D = 1.1–20.0`, 0.1 steps × up/down × 10 roves, 44.1 kHz, 250–8,000 Hz, 5 oct/s) |
| Timing | 1.0 s lead-in · 1.0 s ISI · response unlocked 50 ms after B · 2.0 s feedback |
| Training gate | 6 guided examples (`D = 1.1`, target highlighted green) → `≥ 4/5` screening (up to 4 blocks) → 30-trial fixed fallback (`D = 1.1`, % correct + 95% Clopper–Pearson CI) |
| Staircase | 2-up / 1-down (`proposed_switch_on_exit_v1`, 70.7% point), start `1.1 D`, bounds `1.1–20.0 D`, step `0.5` → `0.2` exiting 4th reversal, mean of last 4 of 8 reversals (`RPO = D / 5`) |
| Repetition | Default `p8`: Training + Run 1 → offer Run 2 → offer Run 3 if `|Run 1 − Run 2| > 1.0 D` (Bysouth-Young et al., 2025) |

## Verification

- **Lean 4**: `leanprover/lean4:v4.36.0` ([`tools/lean/lean-toolchain`](tools/lean/lean-toolchain), standalone core Lean 4 with zero external dependencies)
- **Latest 6-step full verification (`2026-12-12`, app `1.0.2`, `build 11a8de248820`, total `21.9 s` — ALL PASS)**:

| Step | Check | Status | Time | Summary |
|---:|---|---|---:|---|
| 1 | JS vs. Python + Audio Bank SHA-256 (`cross_check.py`) | PASS | 0.6 s | 25 RNG seeds · 500 TrialPlan draws · 260 staircases · 104 gates · 84 binomial CIs (max diff `6.55e-15`) · **3,802/3,802 MP3/WAV SHA-256 match** |
| 2 | UI, security & i18n check (`app_check.js`) | PASS | 15.5 s | **91 / 91 pass** (direct no-practice default, optional practice gate, 30-trial fallback, adaptive runs, save/resume, `loading` RNG preservation, `ephemeralReplay` guard, arrow keys, `Esc` mute, CSP/XSS, KO/EN, viewer, CSV/HTML) |
| 3 | Independent JSON replay (`verify_result.py` · `verify_result_check.py`) | PASS | 0.5 s | 3 sessions · 7/7 runs · all played audio SHA-256 verified · **9 / 9 tamper/edge self-checks pass** |
| 4 | Lean 4 clean rebuild (`lake build`) | PASS | 4.0 s | `24 jobs` succeeded · 0 warnings / errors / `sorry` |
| 5 | Lean axiom audit (`MyAudit.lean`) | PASS | 1.0 s | `consts=752` · `theorems=219` · `axiomDecls=0` · `UNION {Classical.choice, Quot.sound, propext}` · **`NONSTANDARD 0`** |
| 6 | JS ↔ Lean line-by-line cross-check | PASS | 0.1 s | `RNG 50/50` · `DRAW 60/60` · `STAIR 188/188` · `GATE 84/84` · `BINOM 46/46` (`3.55e-15`) · **5 / 5 tamper detection** |

- Detailed Lean report: [tools/lean/검증_결과.md](tools/lean/검증_결과.md) · Machine-readable pass record: [검증_통과.json](검증_통과.json)

```bash
python3 -I -X utf8 tools/run_checks.py
```

## Related tools

- **webSTRIPES** (Archer-Boyd et al., 2023): Original Cambridge MRC CBU online STRIPES implementation and audio bank. https://doi.org/10.1121/10.0016838
- **AUDITO** (Goehring & Carlyon, 2026): Web-based listening test system for cochlear implant research. https://doi.org/10.1177/23312165261416179
- **PART** (Lelo de Larrea-Mancera et al., 2020): Free auditory test battery app. https://doi.org/10.1121/10.0002108
- **TMTF Test for Cochlear Implant Users** (`ci-tmtf-test`): Companion temporal modulation detection test sharing the same webview, hearing safeguards, and verification architecture. https://github.com/mi-rae-lab/ci-tmtf-test

## How to cite

> mi-rae-lab. (2026). *STRIPES Test for Cochlear Implant Users: a browser-based Spectro-Temporal Ripple test* (Version 1.0.2) [Computer software]. https://github.com/mi-rae-lab/ci-stripes-test

## References

1. Levitt, H. (1971). Transformed up-down methods in psychoacoustics. *The Journal of the Acoustical Society of America*, 49(2B), 467–477. https://doi.org/10.1121/1.1912375
2. Archer-Boyd, A. W., Southwell, R. V., Deeks, J. M., Turner, R. E., & Carlyon, R. P. (2018). Development and validation of a spectro-temporal processing test for cochlear-implant listeners. *The Journal of the Acoustical Society of America*, 144(5), 2983–2997. https://doi.org/10.1121/1.5079636
3. Archer-Boyd, A. W., Harland, A. J., Goehring, T., & Carlyon, R. P. (2023). An online implementation of a measure of spectro-temporal processing by cochlear-implant listeners. *JASA Express Letters*, 3(1), 014402. https://doi.org/10.1121/10.0016838
4. Bysouth-Young, D., et al. (2025). Remote evaluation of spectro-temporal processing with webSTRIPES in cochlear implant listeners. *PMC12533785*. https://pmc.ncbi.nlm.nih.gov/articles/PMC12533785/
5. Goehring, T., & Carlyon, R. P. (2026). A web-based listening test system for cochlear implant research and its validation for remote testing. *Trends in Hearing*, 30, 23312165261416179. https://doi.org/10.1177/23312165261416179

## About the author and conflicts of interest

I am a cochlear implant user myself. I built this test because I wanted to know objectively what I hear.

I have no conflicts of interest related to this tool: I have received no research funding, I have no relationship with cochlear implant manufacturers or any other company, and the tool has no commercial purpose.

## License

MIT — [LICENSE](LICENSE) · Frozen STRIPES audio bank: MIT ([`audio/LICENSE-webstripes.md`](audio/LICENSE-webstripes.md))
