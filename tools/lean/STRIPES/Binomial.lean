/-!
# STRIPES.Binomial — Exact Binomial Coefficients and Chance-Level Tail Probabilities (p = 1/2)

Exact integer arithmetic verification of binomial tails for STRIPES 3I-2AFC (`chance = 1/2`).
-/
namespace STRIPES

def choose : Nat → Nat → Nat
  | _, 0 => 1
  | 0, _ + 1 => 0
  | n + 1, k + 1 => choose n k + choose n (k + 1)

def binomRangeSum (n : Nat) : Nat → Nat → Nat
  | _, 0 => 0
  | k, cnt + 1 => choose n k + binomRangeSum n (k + 1) cnt

/-- Exact integer numerator of `P(X ≥ k | n, 1/2) = binomGeNum k n / 2^n`. -/
def binomGeNum (k n : Nat) : Nat :=
  if k > n then 0 else binomRangeSum n k (n + 1 - k)

/-- Exact integer numerator of `P(X ≤ k | n, 1/2) = binomLeNum k n / 2^n`. -/
def binomLeNum (k n : Nat) : Nat :=
  binomRangeSum n 0 (Nat.min k n + 1)

/-! ### Formal Theorems -/

theorem choose_gt {n k : Nat} (h : n < k) : choose n k = 0 := by
  induction n generalizing k with
  | zero =>
    cases k with
    | zero => omega
    | succ k' => simp [choose]
  | succ n' ih =>
    cases k with
    | zero => omega
    | succ k' =>
      simp only [choose]
      have h1 : choose n' k' = 0 := ih (by omega)
      have h2 : choose n' (k' + 1) = 0 := ih (by omega)
      omega

theorem binomRangeSum_add (n k a b : Nat) :
    binomRangeSum n k (a + b) = binomRangeSum n k a + binomRangeSum n (k + a) b := by
  induction a generalizing k with
  | zero => simp [binomRangeSum]
  | succ a' ih =>
    have h1 : a' + 1 + b = (a' + b) + 1 := by omega
    rw [h1]
    simp only [binomRangeSum]
    rw [ih (k + 1)]
    have h2 : k + 1 + a' = k + (a' + 1) := by omega
    rw [h2]
    omega

theorem binom_sum_all (n : Nat) : binomRangeSum n 0 (n + 1) = 2 ^ n := by
  induction n with
  | zero => decide
  | succ n' ih =>
    have hstep : ∀ k m, binomRangeSum (n' + 1) (k + 1) m =
        binomRangeSum n' k m + binomRangeSum n' (k + 1) m := by
      intro k m
      induction m generalizing k with
      | zero => simp [binomRangeSum]
      | succ m' ihm =>
        simp only [binomRangeSum, choose]
        rw [ihm (k + 1)]
        omega
    have h0 : binomRangeSum (n' + 1) 0 (n' + 2) =
        1 + binomRangeSum (n' + 1) 1 (n' + 1) := by
      simp [binomRangeSum, choose]
    rw [h0, hstep 0 (n' + 1)]
    have htail : binomRangeSum n' 1 (n' + 1) = binomRangeSum n' 1 n' := by
      have hsplit := binomRangeSum_add n' 1 n' 1
      rw [hsplit]
      have hz : choose n' (1 + n') = 0 := choose_gt (by omega)
      simp [binomRangeSum, hz]
    have hfull : binomRangeSum n' 0 (n' + 1) = 1 + binomRangeSum n' 1 n' := by
      simp [binomRangeSum, choose]
    rw [htail]
    have hpow : 2 ^ (n' + 1) = 2 ^ n' + 2 ^ n' := by
      rw [Nat.pow_succ]
      omega
    omega

theorem binomGeNum_le_pow2 (k n : Nat) : binomGeNum k n ≤ 2 ^ n := by
  unfold binomGeNum
  split
  · exact Nat.zero_le _
  · have hsplit := binomRangeSum_add n 0 k (n + 1 - k)
    have hsum : k + (n + 1 - k) = n + 1 := by omega
    rw [hsum, binom_sum_all] at hsplit
    simp only [Nat.zero_add] at hsplit
    omega

/-- Exact chance pass probability for one 5-trial gate block (≥ 4/5 at p = 0.5) is 6/32. -/
theorem gate_chance_pass_exact : binomGeNum 4 5 = 6 ∧ 2 ^ 5 = 32 := by
  decide

/-! ### Fast O(n²) Pascal-Row Evaluator Proven Equivalent to `choose` -/

def nextRowGo : Nat → List Nat → List Nat
  | prev, [] => [prev]
  | prev, x :: xs => (prev + x) :: nextRowGo x xs

def pascalRow : Nat → List Nat
  | 0 => [1]
  | n + 1 => nextRowGo 0 (pascalRow n)

def rowRangeSum (row : List Nat) : Nat → Nat → Nat
  | _, 0 => 0
  | k, cnt + 1 => row.getD k 0 + rowRangeSum row (k + 1) cnt

def binomGeNumFast (k n : Nat) : Nat :=
  if k > n then 0 else rowRangeSum (pascalRow n) k (n + 1 - k)

def binomLeNumFast (k n : Nat) : Nat :=
  rowRangeSum (pascalRow n) 0 (Nat.min k n + 1)

theorem nextRowGo_getD (prev : Nat) (row : List Nat) (k : Nat) :
    (nextRowGo prev row).getD k 0 =
    (if k = 0 then prev else row.getD (k - 1) 0) + row.getD k 0 := by
  induction row generalizing prev k with
  | nil =>
    cases k with
    | zero => simp [nextRowGo]
    | succ k' => simp [nextRowGo]
  | cons x xs ih =>
    cases k with
    | zero => simp [nextRowGo]
    | succ k' =>
      simp only [nextRowGo, List.getD_cons_succ, Nat.succ_ne_zero, ↓reduceIte, Nat.add_sub_cancel]
      rw [ih x k']
      cases k' with
      | zero => simp
      | succ k'' => simp

theorem pascalRow_getD (n k : Nat) : (pascalRow n).getD k 0 = choose n k := by
  induction n generalizing k with
  | zero =>
    cases k with
    | zero => simp [pascalRow, choose]
    | succ k' => simp [pascalRow, choose]
  | succ n' ih =>
    simp only [pascalRow]
    rw [nextRowGo_getD]
    cases k with
    | zero =>
      simp only [↓reduceIte, Nat.zero_add, ih 0, choose]
    | succ k' =>
      simp only [Nat.succ_ne_zero, ↓reduceIte, Nat.add_sub_cancel, ih k', ih (k' + 1), choose]

theorem rowRangeSum_pascal (n k cnt : Nat) :
    rowRangeSum (pascalRow n) k cnt = binomRangeSum n k cnt := by
  induction cnt generalizing k with
  | zero => simp [rowRangeSum, binomRangeSum]
  | succ c ih =>
    simp only [rowRangeSum, binomRangeSum, pascalRow_getD, ih (k + 1)]

theorem binomGeNumFast_eq (k n : Nat) : binomGeNumFast k n = binomGeNum k n := by
  unfold binomGeNumFast binomGeNum
  split
  · rfl
  · exact rowRangeSum_pascal n k (n + 1 - k)

theorem binomLeNumFast_eq (k n : Nat) : binomLeNumFast k n = binomLeNum k n := by
  unfold binomLeNumFast binomLeNum
  exact rowRangeSum_pascal n 0 (Nat.min k n + 1)

end STRIPES
