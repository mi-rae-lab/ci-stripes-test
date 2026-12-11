/-!
# STRIPES.Rng — Exact xoshiro128** (Blackman & Vigna) PRNG and Unbiased Rejection Sampling

Matches `js/rng.js` bit-for-bit on 32-bit unsigned arithmetic (`UInt32`).
-/
namespace STRIPES

def rotl32 (x : UInt32) (k : UInt32) : UInt32 :=
  (x <<< k) ||| (x >>> (32 - k))

structure RngState where
  s0 : UInt32
  s1 : UInt32
  s2 : UInt32
  s3 : UInt32
  deriving Repr, BEq, DecidableEq

def xoshiroStep (st : RngState) : UInt32 × RngState :=
  let r := rotl32 (st.s1 * 5) 7 * 9
  let t := st.s1 <<< 9
  let s2' := st.s2 ^^^ st.s0
  let s3' := st.s3 ^^^ st.s1
  let s1' := st.s1 ^^^ s2'
  let s0' := st.s0 ^^^ s3'
  let s2'' := s2' ^^^ t
  let s3'' := rotl32 s3' 11
  (r, { s0 := s0', s1 := s1', s2 := s2'', s3 := s3'' })

def xoshiroMany (st : RngState) : Nat → List UInt32 × RngState
  | 0 => ([], st)
  | n + 1 =>
    let (v, st1) := xoshiroStep st
    let (vs, st2) := xoshiroMany st1 n
    (v :: vs, st2)

def hexDigit (n : Nat) : Char :=
  if n < 10 then Char.ofNat (48 + n) else Char.ofNat (87 + n)

def u32ToHex (x : UInt32) : String :=
  let v := x.toNat
  let ds := [28, 24, 20, 16, 12, 8, 4, 0].map (fun sh => hexDigit ((v >>> sh) % 16))
  String.ofList ds

def RngState.toHex (st : RngState) : String :=
  u32ToHex st.s0 ++ u32ToHex st.s1 ++ u32ToHex st.s2 ++ u32ToHex st.s3

/-- 2^32 as a Nat. -/
def TWO32 : Nat := 4294967296

/-- Rejection threshold `floor(2^32 / n) * n` eliminating modulo bias. -/
def rejectLimit (n : Nat) : Nat :=
  (TWO32 / n) * n

/-- Fuel-bounded rejection sampling matching `Rng.int(n)` in `js/rng.js`. -/
def rngIntAux (n : Nat) (st : RngState) : Nat → Nat × RngState
  | 0 => (0, st)
  | fuel + 1 =>
    let (x, st1) := xoshiroStep st
    if x.toNat < rejectLimit n then
      (x.toNat % n, st1)
    else
      rngIntAux n st1 fuel

def rngInt (n : Nat) (st : RngState) : Nat × RngState :=
  rngIntAux n st 64

/-! ### Formal Theorems -/

theorem rejectLimit_dvd (n : Nat) : n ∣ rejectLimit n := by
  unfold rejectLimit
  exact Nat.dvd_mul_left n (TWO32 / n)

theorem rejectLimit_le (n : Nat) : rejectLimit n ≤ TWO32 := by
  unfold rejectLimit
  exact Nat.div_mul_le_self TWO32 n

theorem rejectLimit_pos {n : Nat} (h1 : 0 < n) (h2 : n ≤ TWO32) : 0 < rejectLimit n := by
  unfold rejectLimit
  have hd : 0 < TWO32 / n := Nat.div_pos h2 h1
  exact Nat.mul_pos hd h1

theorem rngIntAux_lt {n : Nat} (hn : 0 < n) (st : RngState) (fuel : Nat) :
    (rngIntAux n st fuel).1 < n := by
  induction fuel generalizing st with
  | zero => simpa [rngIntAux] using hn
  | succ f ih =>
    simp only [rngIntAux]
    split
    · exact Nat.mod_lt _ hn
    · exact ih _

theorem rngInt_lt {n : Nat} (hn : 0 < n) (st : RngState) :
    (rngInt n st).1 < n :=
  rngIntAux_lt hn st 64

/-- Machine-checked verification of the reference vector `[1, 2, 3, 4]` against Python & JS. -/
theorem xoshiro_ref_vector :
    let res := xoshiroMany { s0 := 1, s1 := 2, s2 := 3, s3 := 4 } 8
    res.1.map UInt32.toNat =
      [11520, 0, 5927040, 70819200, 2031721883, 1637235492, 1287239034, 3734860849] ∧
    res.2.toHex = "3320a290ebdc5e1d90c43618e4b42f08" := by
  decide

end STRIPES
