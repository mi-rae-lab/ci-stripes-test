/-!
# STRIPES.Gate — Pure Training Gate (Examples 6 → 4/5 Screening up to 4 blocks → 30-trial Fallback)

Matches `Gate` in `js/staircase.js` and `tools/stripes_ref.py` exactly.
-/
namespace STRIPES

inductive GatePhase where
  | examples
  | screen
  | passed
  | fallback
  | fallback_done
  | failed
  deriving Repr, BEq, DecidableEq

def GatePhase.str : GatePhase → String
  | .examples => "examples"
  | .screen => "screen"
  | .passed => "passed"
  | .fallback => "fallback"
  | .fallback_done => "fallback_done"
  | .failed => "failed"

inductive GateStatus where
  | running
  | passed
  | training_gate_failed
  | technical_failure
  deriving Repr, BEq, DecidableEq

def GateStatus.str : GateStatus → String
  | .running => "running"
  | .passed => "passed"
  | .training_gate_failed => "training_gate_failed"
  | .technical_failure => "technical_failure"

structure GateCfg where
  examples : Nat := 6
  block : Nat := 5
  minCorrect : Nat := 4
  maxFailed : Nat := 4
  fallback : Nat := 30
  ticks : Nat := 11
  maxTechnical : Nat := 10
  deriving Repr, BEq, DecidableEq

def defaultGateCfg : GateCfg := {}

structure GateState where
  phase : GatePhase
  exDone : Nat
  cur : List Bool
  blocksDone : Nat
  failed : Nat
  fbN : Nat
  fbK : Nat
  attemptCount : Nat
  validCount : Nat
  technicalCount : Nat
  processed : List String
  status : GateStatus
  deriving Repr, BEq, DecidableEq

def gateInit (cfg : GateCfg := defaultGateCfg) : GateState :=
  { phase := if cfg.examples > 0 then .examples else .screen
    exDone := 0
    cur := []
    blocksDone := 0
    failed := 0
    fbN := 0
    fbK := 0
    attemptCount := 0
    validCount := 0
    technicalCount := 0
    processed := []
    status := .running }

def gateStep (st : GateState) (cfg : GateCfg) (trialId : String) (valid correct : Bool) : Bool × GateState :=
  if st.processed.contains trialId then
    (true, st)
  else if st.status != .running then
    (false, st)
  else
    let att := st.attemptCount + 1
    let proc := st.processed ++ [trialId]
    if !valid then
      let tech := st.technicalCount + 1
      let status' := if tech ≥ cfg.maxTechnical then GateStatus.technical_failure else .running
      (false, { st with attemptCount := att, technicalCount := tech, processed := proc, status := status' })
    else
      let vc := st.validCount + 1
      match st.phase with
      | .examples =>
        let ex' := st.exDone + 1
        let ph' := if ex' ≥ cfg.examples then GatePhase.screen else .examples
        (false, { st with attemptCount := att, validCount := vc, processed := proc, exDone := ex', phase := ph' })
      | .screen =>
        let cur' := st.cur ++ [correct]
        if cur'.length ≥ cfg.block then
          let k := cur'.countP id
          let pass := k ≥ cfg.minCorrect
          let bd' := st.blocksDone + 1
          if pass then
            (false, { st with attemptCount := att, validCount := vc, processed := proc, cur := [], blocksDone := bd', phase := .passed, status := .passed })
          else
            let fl' := st.failed + 1
            let ph' := if fl' ≥ cfg.maxFailed then (if cfg.fallback > 0 then GatePhase.fallback else .failed) else .screen
            let status' := if ph' == .failed then GateStatus.training_gate_failed else .running
            (false, { st with attemptCount := att, validCount := vc, processed := proc, cur := [], blocksDone := bd', failed := fl', phase := ph', status := status' })
        else
          (false, { st with attemptCount := att, validCount := vc, processed := proc, cur := cur' })
      | .fallback =>
        let n' := st.fbN + 1
        let k' := st.fbK + (if correct then 1 else 0)
        if n' ≥ cfg.fallback then
          (false, { st with attemptCount := att, validCount := vc, processed := proc, fbN := n', fbK := k', phase := .fallback_done, status := .training_gate_failed })
        else
          (false, { st with attemptCount := att, validCount := vc, processed := proc, fbN := n', fbK := k' })
      | _ =>
        (false, { st with attemptCount := att, validCount := vc, processed := proc })

def feedGate (seq : List Char) (st0 : GateState := gateInit defaultGateCfg) (idx : Nat := 0) : GateState :=
  match seq with
  | [] => st0
  | ch :: rest =>
    if st0.status != .running then st0
    else
      let (_, st1) := gateStep st0 defaultGateCfg s!"g{idx}" (ch != 'X') (ch == 'C')
      feedGate rest st1 (idx + 1)

/-! ### Formal Theorems -/

theorem gate_invalid_preserves_progress (st : GateState) (cfg : GateCfg) (tid : String)
    (hnew : tid ∉ st.processed)
    (hrun : st.status = .running) :
    let st' := (gateStep st cfg tid false false).2
    st'.phase = st.phase ∧ st'.exDone = st.exDone ∧ st'.cur = st.cur ∧
    st'.failed = st.failed ∧ st'.fbN = st.fbN ∧ st'.fbK = st.fbK := by
  have hne : (GateStatus.running != GateStatus.running) = false := rfl
  simp [gateStep, hnew, hrun, hne]

theorem gate_cwccc_passes :
    let st := feedGate ("CCCCCC" ++ "CWCCC").toList
    st.status = .passed ∧ st.phase = .passed ∧ st.blocksDone = 1 ∧ st.failed = 0 := by
  decide

theorem gate_four_fails_to_fallback_done :
    let fails := "WWCCC" ++ "WWCCC" ++ "WWCCC" ++ "WWCCC"
    let fb := String.ofList (List.replicate 15 'C' ++ List.replicate 15 'W')
    let st := feedGate ("CCCCCC" ++ fails ++ fb).toList
    st.status = .training_gate_failed ∧ st.phase = .fallback_done ∧
    st.failed = 4 ∧ st.fbN = 30 ∧ st.fbK = 15 := by
  decide

end STRIPES
