// Role: the origin verification stance (status ledger [3.12], parameters register PR-origin-stance; inbound
//   docket IN-040, ruled 2026-12-12 Q3). What a receiver does with a grade that crosses in from another store,
//   set per source origin: accept-native admits it as-is (the default), re-verify replaces it with the
//   receiver's own recomputation, discount caps it by a per-level cap table (the shape of a sibling's ruled
//   grade maps: each row a cap met against the carried level, never an assignment), reject admits it at the
//   floor, untyped. Applied to `carried_grade` at the citeDomainClaim boundary, before the composite's fold.
// Contract: STANCES; makeStancePolicy({ default?, by_origin? }) -> policy (validated); stanceFor(policy,
//   source_store) -> { stance, caps? }; applyStance(carried, rule, { localGrade? }) -> admitted grade. Pure,
//   ESM; kernel imports only kernel.
// Invariant: NO STANCE RAISES. Every stance lowers or keeps the carried grade (capByCeiling against it), so
//   compositeGrade's min and ceiling stay untouched; a cap table row above its level is refused at
//   construction. A re-verified grade above the carried one is capped at it: the crossing carries no more
//   than the source derived, and a receiver wanting more grounds its own claim.
"use strict";
import { isPosition, capByCeiling, collapsedRank, POSITIONS } from "../schema/confidence.mjs";

export const STANCES = ["accept-native", "re-verify", "discount", "reject"];

const above = (a, b) => collapsedRank(a) > collapsedRank(b) ||
  (collapsedRank(a) === collapsedRank(b) && POSITIONS[a].mode === "empirical" && POSITIONS[b].mode === "empirical" && POSITIONS[a].empiricalRank > POSITIONS[b].empiricalRank);

function rule(raw, where) {
  const r = typeof raw === "string" ? { stance: raw } : raw || {};
  if (!STANCES.includes(r.stance)) throw new Error(`${where}: unknown stance ${JSON.stringify(r.stance)}`);
  if (r.stance !== "discount") { if (r.caps !== undefined) throw new Error(`${where}: caps belong to discount only`); return { stance: r.stance }; }
  if (!r.caps || typeof r.caps !== "object") throw new Error(`${where}: discount needs a per-level cap table`);
  const caps = {};
  for (const level of Object.keys(r.caps).sort()) {
    const cap = r.caps[level];
    if (!isPosition(level) || !isPosition(cap)) throw new Error(`${where}: cap row ${level} -> ${cap} names no lattice position`);
    if (above(cap, level)) throw new Error(`${where}: the cap for ${level} is ${cap}, which would raise it`);
    caps[level] = cap;
  }
  return { stance: "discount", caps };
}

export function makeStancePolicy(raw) {
  const r = raw || {};
  const policy = { default: rule(r.default || "accept-native", "stance default").stance, by_origin: {} };
  if (policy.default === "discount" || policy.default === "re-verify") throw new Error("stance default: a default is accept-native or reject; discount and re-verify are set per origin");
  for (const origin of Object.keys(r.by_origin || {}).sort()) policy.by_origin[origin] = rule(r.by_origin[origin], `stance for ${origin}`);
  return policy;
}

export function stanceFor(policy, source_store) {
  return (policy && policy.by_origin[source_store]) || { stance: (policy && policy.default) || "accept-native" };
}

export function applyStance(carried, r, { localGrade } = {}) {
  if (!isPosition(carried)) throw new Error(`stance: carried grade ${JSON.stringify(carried)} is no lattice position`);
  switch (r.stance) {
    case "accept-native": return carried;
    case "reject": return "ungraded";
    case "discount": return capByCeiling(carried, (r.caps && r.caps[carried]) || carried);
    case "re-verify":
      if (!isPosition(localGrade)) throw new Error("stance re-verify: the receiver's own recomputation is required");
      return capByCeiling(localGrade, carried);
    default: throw new Error(`stance: unknown ${JSON.stringify(r.stance)}`);
  }
}
