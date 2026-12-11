import STRIPES
import Lean
open Lean

/-!
환경 전체 공리 감사 (ci-tmtf-test MyAudit.lean 과 같은 기준)
`STRIPES.*` 의 모든 상수를 훑어:
  SUMMARY axiomDecls=0 · UNION ⊆ {propext, Classical.choice, Quot.sound} · NONSTANDARD 0 · sorryAx 없음
-/

def stdAxioms : List Name := [``propext, ``Classical.choice, ``Quot.sound]

def audit : CoreM Unit := do
  let env ← getEnv
  let consts : Array (Name × ConstantInfo) :=
    env.constants.fold (fun acc n ci => if n.getRoot == `STRIPES then acc.push (n, ci) else acc) #[]
  let mut thms : Array Name := #[]
  let mut axDecls : Array Name := #[]
  let mut nOther := 0
  for (n, ci) in consts do
    match ci with
    | .thmInfo _ => thms := thms.push n
    | .axiomInfo _ => axDecls := axDecls.push n
    | _ => nOther := nOther + 1
  IO.println s!"SUMMARY consts={consts.size} theorems={thms.size} axiomDecls={axDecls.size} others={nOther}"
  for a in axDecls do IO.println s!"AXIOMDECL {a}"
  let mut bad : Array Name := #[]
  let mut union : Array Name := #[]
  for n in thms.qsort (fun a b => a.toString < b.toString) do
    let axs ← collectAxioms n
    let sorted := axs.qsort (fun a b => a.toString < b.toString)
    IO.println s!"THM {n} {",".intercalate (sorted.toList.map toString)} internal={n.isInternal}"
    for a in axs do
      unless union.contains a do union := union.push a
      unless stdAxioms.contains a do
        unless bad.contains n do bad := bad.push n
  for (n, ci) in consts do
    match ci with
    | .thmInfo _ => pure ()
    | _ =>
      let axs ← collectAxioms n
      for a in axs do
        unless union.contains a do union := union.push a
        unless stdAxioms.contains a do
          unless bad.contains n do bad := bad.push n
  IO.println s!"UNION {",".intercalate ((union.qsort (fun a b => a.toString < b.toString)).toList.map toString)}"
  IO.println s!"NONSTANDARD {bad.size}"
  for b in bad do IO.println s!"BAD {b}"

#eval audit
