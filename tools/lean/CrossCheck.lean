import STRIPES
open STRIPES

/-!
JS ↔ Lean 4 줄 단위 대조 실행기 (`crosscheck <in.txt> <out.txt>`)
지원 명령:
  RNG   s0 s1 s2 s3 n
  DRAW  s0 s1 s2 s3 ticks n
  STAIR seq
  GATE  seq
  BINOM k n
-/

def parseU32 (s : String) : UInt32 :=
  UInt32.ofNat (s.toNat!)

def handleLine (line : String) : String :=
  let toks := line.splitOn " " |>.filter (fun s => !s.isEmpty)
  match toks with
  | ["RNG", a, b, c, d, nStr] =>
    let st : RngState := { s0 := parseU32 a, s1 := parseU32 b, s2 := parseU32 c, s3 := parseU32 d }
    let (vs, st') := xoshiroMany st nStr.toNat!
    let vStr := ",".intercalate (vs.map (fun x => toString x.toNat))
    s!"RNG {st'.toHex} {vStr}"
  | ["DRAW", a, b, c, d, ticksStr, nStr] =>
    let ticks := ticksStr.toNat!
    let n := nStr.toNat!
    let rec loop (st : RngState) (k : Nat) (acc : List String) : List String :=
      match k with
      | 0 => acc.reverse
      | k' + 1 =>
        let (dr, st') := drawTrial st
        let (fa, fx, fb) := trialAssets ticks dr
        let item := s!"{dr.targetPos.str}:{dr.r0},{dr.r1},{dr.r2}:{fa.fileName}|{fx.fileName}|{fb.fileName}:{dr.rngAfter}"
        loop st' k' (item :: acc)
    let st0 : RngState := { s0 := parseU32 a, s1 := parseU32 b, s2 := parseU32 c, s3 := parseU32 d }
    s!"DRAW {";".intercalate (loop st0 n [])}"
  | ["STAIR", seq] =>
    let st := feedSeq seq.toList
    let revStr := ",".intercalate (st.reversals.map toString)
    let sumStr := match stairSumRetained st defaultStairCfg with | none => "none" | some s => toString s
    s!"STAIR {st.status.str} {st.densityTicks} {st.validCount} {st.attemptCount} [{revStr}] {sumStr}"
  | ["GATE", seq] =>
    let st := feedGate seq.toList
    s!"GATE {st.status.str} {st.phase.str} {st.blocksDone} {st.failed} {st.fbN} {st.fbK}"
  | ["BINOM", kStr, nStr] =>
    let k := kStr.toNat!
    let n := nStr.toNat!
    s!"BINOM {binomGeNumFast k n} {binomLeNumFast k n} {2 ^ n}"
  | _ => s!"UNKNOWN {line}"

def main (args : List String) : IO UInt32 := do
  match args with
  | [inPath, outPath] =>
    let content ← IO.FS.readFile inPath
    let lines := (content.replace "\r" "").splitOn "\n" |>.filter (fun s => !s.isEmpty)
    let outLines := lines.map handleLine
    IO.FS.writeFile outPath ("\n".intercalate outLines ++ "\n")
    pure 0
  | _ =>
    IO.eprintln "Usage: crosscheck <in.txt> <out.txt>"
    pure 2
