import STRIPES.Rng

/-!
# STRIPES.TrialPlan — Target Position, 3-of-10 Rove Sampling Without Replacement, and Asset Mapping

Matches `TrialPlan` in `js/analysis.js`.
-/
namespace STRIPES

inductive TargetPos where
  | A
  | B
  deriving Repr, BEq, DecidableEq

def TargetPos.str : TargetPos → String
  | .A => "A"
  | .B => "B"

inductive SweepDir where
  | up
  | down
  deriving Repr, BEq, DecidableEq

def SweepDir.char : SweepDir → String
  | .up => "u"
  | .down => "d"

structure AssetSpec where
  dir : SweepDir
  ticks : Nat
  rove : Nat
  deriving Repr, BEq, DecidableEq

def formatTicks (ticks : Nat) : String :=
  s!"{ticks / 10}.{ticks % 10}"

def AssetSpec.fileName (a : AssetSpec) : String :=
  s!"stripes_{a.dir.char}_{formatTicks a.ticks}_{a.rove}.mp3"

def swapAt (xs : List Nat) (i j : Nat) : List Nat :=
  let vi := xs.getD i 0
  let vj := xs.getD j 0
  (xs.set i vj).set j vi

structure TrialDraw where
  rngBefore : String
  targetPos : TargetPos
  r0 : Nat
  r1 : Nat
  r2 : Nat
  rngAfter : String
  deriving Repr, BEq, DecidableEq

def drawTrial (st : RngState) : TrialDraw × RngState :=
  let before := st.toHex
  let (tp, st1) := rngInt 2 st
  let targetPos := if tp == 0 then TargetPos.A else TargetPos.B
  let a0 := [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
  let (d0, st2) := rngInt 10 st1
  let a1 := swapAt a0 0 d0
  let (d1, st3) := rngInt 9 st2
  let a2 := swapAt a1 1 (1 + d1)
  let (d2, st4) := rngInt 8 st3
  let a3 := swapAt a2 2 (2 + d2)
  let r0 := a3.getD 0 0
  let r1 := a3.getD 1 0
  let r2 := a3.getD 2 0
  ({ rngBefore := before, targetPos, r0, r1, r2, rngAfter := st4.toHex }, st4)

def trialAssets (ticks : Nat) (d : TrialDraw) : AssetSpec × AssetSpec × AssetSpec :=
  let up : AssetSpec := { dir := .up, ticks, rove := d.r0 }
  let mid : AssetSpec := { dir := .down, ticks, rove := d.r1 }
  let other : AssetSpec := { dir := .down, ticks, rove := d.r2 }
  match d.targetPos with
  | .A => (up, mid, other)
  | .B => (other, mid, up)

/-! ### Formal Theorems -/

/-- Middle interval X is ALWAYS a downward sweep regardless of target position. -/
theorem trialAssets_middle_is_down (ticks : Nat) (d : TrialDraw) :
    (trialAssets ticks d).2.1.dir = .down := by
  cases h : d.targetPos <;> simp [trialAssets, h]

/-- Target interval A is upward iff `targetPos = A`, and B is upward iff `targetPos = B`. -/
theorem trialAssets_target_direction (ticks : Nat) (d : TrialDraw) :
    let (a, x, b) := trialAssets ticks d
    (a.dir = .up ↔ d.targetPos = .A) ∧
    (x.dir = .down) ∧
    (b.dir = .up ↔ d.targetPos = .B) := by
  cases h : d.targetPos <;> simp [trialAssets, h]

/-- All three intervals carry the exact presented density tick. -/
theorem trialAssets_ticks_match (ticks : Nat) (d : TrialDraw) :
    let (a, x, b) := trialAssets ticks d
    a.ticks = ticks ∧ x.ticks = ticks ∧ b.ticks = ticks := by
  cases h : d.targetPos <;> simp [trialAssets, h]

/-- Partial Fisher-Yates (3 steps over 0..9) produces 3 pairwise distinct roves in 0..9 for all valid draws. -/
def checkSwap3 (d0 d1 d2 : Nat) : Bool :=
  let a0 := [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
  let a1 := swapAt a0 0 d0
  let a2 := swapAt a1 1 (1 + d1)
  let a3 := swapAt a2 2 (2 + d2)
  let r0 := a3.getD 0 0
  let r1 := a3.getD 1 0
  let r2 := a3.getD 2 0
  r0 < 10 && r1 < 10 && r2 < 10 && r0 != r1 && r0 != r2 && r1 != r2

theorem swap3_all_valid :
    (List.range 10).all (fun d0 =>
      (List.range 9).all (fun d1 =>
        (List.range 8).all (fun d2 => checkSwap3 d0 d1 d2))) = true := by
  decide

theorem drawTrial_roves_valid (st : RngState) :
    let d := (drawTrial st).1
    d.r0 < 10 ∧ d.r1 < 10 ∧ d.r2 < 10 ∧ d.r0 ≠ d.r1 ∧ d.r0 ≠ d.r2 ∧ d.r1 ≠ d.r2 := by
  have hall := swap3_all_valid
  simp only [List.all_eq_true, List.mem_range] at hall
  unfold drawTrial
  dsimp only
  have h0 : (rngInt 10 (rngInt 2 st).2).1 < 10 := rngInt_lt (by decide) _
  have h1 : (rngInt 9 (rngInt 10 (rngInt 2 st).2).2).1 < 9 := rngInt_lt (by decide) _
  have h2 : (rngInt 8 (rngInt 9 (rngInt 10 (rngInt 2 st).2).2).2).1 < 8 := rngInt_lt (by decide) _
  have hc := hall _ h0 _ h1 _ h2
  simp only [checkSwap3, Bool.and_eq_true, decide_eq_true_eq, bne_iff_ne, ne_eq] at hc
  exact ⟨hc.1.1.1.1.1, hc.1.1.1.1.2, hc.1.1.1.2, hc.1.1.2, hc.1.2, hc.2⟩

end STRIPES
