/-!
# STRIPES.Staircase — Pure Adaptive Staircase (`proposed_switch_on_exit_v1`)

Matches `Stair` in `js/staircase.js` and `tools/stripes_ref.py` exactly on integer density ticks (`0.1 D`).
-/
namespace STRIPES

inductive StairDir where
  | up
  | down
  deriving Repr, BEq, DecidableEq

inductive StairStatus where
  | running
  | reversal_target_reached
  | trial_cap_before_reversal_target
  | technical_failure
  deriving Repr, BEq, DecidableEq

def StairStatus.str : StairStatus → String
  | .running => "running"
  | .reversal_target_reached => "reversal_target_reached"
  | .trial_cap_before_reversal_target => "trial_cap_before_reversal_target"
  | .technical_failure => "technical_failure"

inductive MoveKind where
  | NONE
  | STAY
  | MOVE
  | BLOCKED_ZERO_MOVE
  | INVALID_NO_CHANGE
  deriving Repr, BEq, DecidableEq

def MoveKind.str : MoveKind → String
  | .NONE => "NONE"
  | .STAY => "STAY"
  | .MOVE => "MOVE"
  | .BLOCKED_ZERO_MOVE => "BLOCKED_ZERO_MOVE"
  | .INVALID_NO_CHANGE => "INVALID_NO_CHANGE"

structure StairCfg where
  startTicks : Nat := 11
  lowerTicks : Nat := 11
  upperTicks : Nat := 200
  nHarder : Nat := 2
  coarseTicks : Nat := 5
  fineTicks : Nat := 2
  switchFrom : Nat := 4
  totalReversals : Nat := 8
  retained : Nat := 4
  maxValid : Nat := 200
  maxTechnical : Nat := 10
  deriving Repr, BEq, DecidableEq

def defaultStairCfg : StairCfg := {}

structure StairState where
  densityTicks : Nat
  correctStreak : Nat
  lastDir : Option StairDir
  reversals : List Nat
  attemptCount : Nat
  validCount : Nat
  technicalCount : Nat
  moves : Nat
  processed : List String
  status : StairStatus
  deriving Repr, BEq, DecidableEq

structure StairOutcome where
  trialId : String
  valid : Bool
  correct : Bool
  deriving Repr, BEq, DecidableEq

structure StairTr where
  presentedTicks : Nat
  nextTicks : Nat
  move : MoveKind
  requestedStepTicks : Nat
  effectiveStepTicks : Nat
  clamped : Bool
  reversal : Bool
  reversalNo : Option Nat
  statusAfter : StairStatus
  deriving Repr, BEq, DecidableEq

def stairInit (cfg : StairCfg := defaultStairCfg) : StairState :=
  { densityTicks := cfg.startTicks
    correctStreak := 0
    lastDir := none
    reversals := []
    attemptCount := 0
    validCount := 0
    technicalCount := 0
    moves := 0
    processed := []
    status := .running }

def clampNat (lo hi x : Nat) : Nat :=
  Nat.min hi (Nat.max lo x)

def applyMove (cur lo hi step : Nat) (dir : StairDir) : Nat × Bool :=
  match dir with
  | .up =>
    let want := cur + step
    let got := Nat.min hi (Nat.max lo want)
    (got, got != want)
  | .down =>
    if cur ≤ step then
      (lo, true)
    else
      let want := cur - step
      let got := Nat.min hi (Nat.max lo want)
      (got, got != want)

def stairStep (st : StairState) (cfg : StairCfg) (out : StairOutcome) : Bool × StairState × Option StairTr :=
  if st.processed.contains out.trialId then
    (true, st, none)
  else if st.status != .running then
    (false, st, none)
  else
    let att := st.attemptCount + 1
    let proc := st.processed ++ [out.trialId]
    if !out.valid then
      let tech := st.technicalCount + 1
      let stAfter := if tech ≥ cfg.maxTechnical then StairStatus.technical_failure else .running
      let nxt : StairState := { st with attemptCount := att, technicalCount := tech, processed := proc, status := stAfter }
      let tr : StairTr := {
        presentedTicks := st.densityTicks, nextTicks := st.densityTicks, move := .INVALID_NO_CHANGE,
        requestedStepTicks := 0, effectiveStepTicks := 0, clamped := false,
        reversal := false, reversalNo := none, statusAfter := stAfter
      }
      (false, nxt, some tr)
    else
      let vc := st.validCount + 1
      let (streak', reqDir) :=
        if out.correct then
          let s1 := st.correctStreak + 1
          if s1 ≥ cfg.nHarder then (0, some StairDir.up) else (s1, none)
        else
          (0, some StairDir.down)
      match reqDir with
      | none =>
        let stAfter := if st.reversals.length ≥ cfg.totalReversals then StairStatus.reversal_target_reached
                       else if vc ≥ cfg.maxValid then .trial_cap_before_reversal_target
                       else .running
        let nxt : StairState := { st with attemptCount := att, validCount := vc, correctStreak := streak', processed := proc, status := stAfter }
        let tr : StairTr := {
          presentedTicks := st.densityTicks, nextTicks := st.densityTicks, move := .STAY,
          requestedStepTicks := 0, effectiveStepTicks := 0, clamped := false,
          reversal := false, reversalNo := none, statusAfter := stAfter
        }
        (false, nxt, some tr)
      | some dir =>
        let atLow := st.densityTicks ≤ cfg.lowerTicks
        let atHigh := st.densityTicks ≥ cfg.upperTicks
        let blocked := (dir == .down && atLow) || (dir == .up && atHigh)
        let isRev := !blocked && match st.lastDir with | none => false | some ld => ld != dir
        let nextRevCount := st.reversals.length + (if isRev then 1 else 0)
        let stepTicks := if nextRevCount < cfg.switchFrom then cfg.coarseTicks else cfg.fineTicks
        if blocked then
          let stAfter := if st.reversals.length ≥ cfg.totalReversals then StairStatus.reversal_target_reached
                         else if vc ≥ cfg.maxValid then .trial_cap_before_reversal_target
                         else .running
          let nxt : StairState := { st with attemptCount := att, validCount := vc, correctStreak := streak', processed := proc, status := stAfter }
          let tr : StairTr := {
            presentedTicks := st.densityTicks, nextTicks := st.densityTicks, move := .BLOCKED_ZERO_MOVE,
            requestedStepTicks := stepTicks, effectiveStepTicks := 0, clamped := false,
            reversal := false, reversalNo := none, statusAfter := stAfter
          }
          (false, nxt, some tr)
        else
          let (got, cl) := applyMove st.densityTicks cfg.lowerTicks cfg.upperTicks stepTicks dir
          let eff := if got ≥ st.densityTicks then got - st.densityTicks else st.densityTicks - got
          let revs' := if isRev then st.reversals ++ [st.densityTicks] else st.reversals
          let revNo := if isRev then some revs'.length else none
          let stAfter := if revs'.length ≥ cfg.totalReversals then StairStatus.reversal_target_reached
                         else if vc ≥ cfg.maxValid then .trial_cap_before_reversal_target
                         else .running
          let nxt : StairState := {
            st with
            densityTicks := got, correctStreak := streak', lastDir := some dir,
            reversals := revs', attemptCount := att, validCount := vc,
            moves := st.moves + 1, processed := proc, status := stAfter
          }
          let tr : StairTr := {
            presentedTicks := st.densityTicks, nextTicks := got, move := .MOVE,
            requestedStepTicks := stepTicks, effectiveStepTicks := eff, clamped := cl,
            reversal := isRev, reversalNo := revNo, statusAfter := stAfter
          }
          (false, nxt, some tr)

def stairSumRetained (st : StairState) (cfg : StairCfg := defaultStairCfg) : Option Nat :=
  if st.reversals.length < cfg.totalReversals then none
  else
    let kept := st.reversals.drop (st.reversals.length - cfg.retained)
    some (kept.foldl (· + ·) 0)

def feedSeq (seq : List Char) (st0 : StairState := stairInit defaultStairCfg) (idx : Nat := 0) : StairState :=
  match seq with
  | [] => st0
  | ch :: rest =>
    if st0.status != .running then st0
    else
      let out : StairOutcome := { trialId := s!"t{idx}", valid := ch != 'X', correct := ch == 'C' }
      let (_, st1, _) := stairStep st0 defaultStairCfg out
      feedSeq rest st1 (idx + 1)

/-! ### Formal Theorems -/

theorem stairInit_bounds :
    defaultStairCfg.lowerTicks ≤ (stairInit defaultStairCfg).densityTicks ∧
    (stairInit defaultStairCfg).densityTicks ≤ defaultStairCfg.upperTicks := by
  decide

theorem applyMove_bounds {cur lo hi step : Nat} (hle : lo ≤ hi) (dir : StairDir) :
    lo ≤ (applyMove cur lo hi step dir).1 ∧ (applyMove cur lo hi step dir).1 ≤ hi := by
  cases dir with
  | up =>
    simp only [applyMove]
    exact ⟨Nat.le_min.mpr ⟨hle, Nat.le_max_left lo _⟩, Nat.min_le_left hi _⟩
  | down =>
    simp only [applyMove]
    split
    · exact ⟨Nat.le_refl lo, hle⟩
    · exact ⟨Nat.le_min.mpr ⟨hle, Nat.le_max_left lo _⟩, Nat.min_le_left hi _⟩

theorem stairStep_preserves_bounds (st : StairState) (cfg : StairCfg) (out : StairOutcome)
    (hcfg : cfg.lowerTicks ≤ cfg.upperTicks)
    (hb : cfg.lowerTicks ≤ st.densityTicks ∧ st.densityTicks ≤ cfg.upperTicks) :
    let st' := (stairStep st cfg out).2.1
    cfg.lowerTicks ≤ st'.densityTicks ∧ st'.densityTicks ≤ cfg.upperTicks := by
  unfold stairStep
  split
  · exact hb
  · split
    · exact hb
    · split
      · exact hb
      · dsimp only
        split
        · exact hb
        · split
          · exact hb
          · exact applyMove_bounds hcfg _

theorem stairStep_duplicate_noop (st : StairState) (cfg : StairCfg) (out : StairOutcome)
    (hdup : out.trialId ∈ st.processed) :
    stairStep st cfg out = (true, st, none) := by
  simp [stairStep, hdup]

theorem stairStep_invalid_preserves_stair (st : StairState) (cfg : StairCfg) (out : StairOutcome)
    (hnew : out.trialId ∉ st.processed)
    (hrun : st.status = .running)
    (hinv : out.valid = false) :
    let st' := (stairStep st cfg out).2.1
    st'.densityTicks = st.densityTicks ∧
    st'.correctStreak = st.correctStreak ∧
    st'.lastDir = st.lastDir ∧
    st'.reversals = st.reversals := by
  have hne : (StairStatus.running != StairStatus.running) = false := rfl
  simp [stairStep, hnew, hrun, hne, hinv]

/-- §13 Main Fixture: `CCCCWCCWCCWCCWCC` finishes on trial 16 with reversals [21,16,21,16,18,16,18,16] and sumTicks = 68 (D = 1.7). -/
theorem stair_fixture_main :
    let st := feedSeq "CCCCWCCWCCWCCWCC".toList
    st.status = .reversal_target_reached ∧
    st.validCount = 16 ∧
    st.densityTicks = 18 ∧
    st.reversals = [21, 16, 21, 16, 18, 16, 18, 16] ∧
    stairSumRetained st defaultStairCfg = some 68 := by
  decide

/-- Lower bound blocking (`WWCCW`): zero reversals while blocked at 1.1, first reversal at 1.6. -/
theorem stair_fixture_lower_bound :
    let st1 := feedSeq "WWCC".toList
    let st2 := feedSeq "WWCCW".toList
    st1.reversals = [] ∧ st1.densityTicks = 16 ∧
    st2.reversals = [16] ∧ st2.densityTicks = 11 := by
  decide

/-- Upper clamp (`19.6 + 0.5 -> 20.0`, effective 4 ticks, then `W` reverses at 20.0). -/
theorem stair_fixture_upper_clamp :
    let st0 : StairState := { stairInit defaultStairCfg with densityTicks := 196, correctStreak := 1, lastDir := some .up, moves := 30 }
    let (_, st1, tr1) := stairStep st0 defaultStairCfg { trialId := "c1", valid := true, correct := true }
    let (_, st2, tr2) := stairStep st1 defaultStairCfg { trialId := "c2", valid := true, correct := false }
    st1.densityTicks = 200 ∧
    (tr1.map (fun t => (t.requestedStepTicks, t.effectiveStepTicks, t.clamped))) = some (5, 4, true) ∧
    st2.densityTicks = 195 ∧
    (tr2.map (fun t => t.reversal)) = some true ∧
    st2.reversals = [200] := by
  decide

/-- 10 technical failures trigger `technical_failure` without altering density or reversals. -/
theorem stair_fixture_tech_cap :
    let st := feedSeq (List.replicate 12 'X')
    st.status = .technical_failure ∧
    st.attemptCount = 10 ∧
    st.validCount = 0 ∧
    st.densityTicks = 11 ∧
    st.reversals = [] := by
  decide

end STRIPES
