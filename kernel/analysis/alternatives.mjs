// Role: the "alternatives assumed" reading (inbound docket IN-030). A support with no support_group is its own
//   singleton group, so ungrouped supports combine strongest-of (thm.ungrouped-singleton): each is read as an
//   alternative way to the claim. A claim with two or more ungrouped supports and a declared grade above
//   asserted is reported, so an author who meant the supports as jointly necessary sees that the rule read
//   them as alternatives and can put them in one group.
// Contract: alternativesAssumed(graph) -> [{ identity, statement, declared_grade, ungrouped }], graph = { entries,
//   links }; `ungrouped` is the sorted identities of the ungrouped supports links into the claim. Pure,
//   deterministic (sorted by identity); ESM, kernel imports only kernel.
// Invariant: a reading, never a grade. It computes nothing the earned-grade rule reads and mutates nothing;
//   the semantics it reports stay as pinned.
"use strict";
import { collapsedRank } from "../schema/confidence.mjs";

export function alternativesAssumed(graph) {
  const ungroupedInto = new Map();
  for (const l of (graph && graph.links) || []) {
    if (l.link_kind !== "supports" || (l.support_group !== undefined && l.support_group !== null)) continue;
    if (!ungroupedInto.has(l.to_identity)) ungroupedInto.set(l.to_identity, []);
    ungroupedInto.get(l.to_identity).push(l.identity);
  }
  const out = [];
  for (const e of (graph && graph.entries) || []) {
    const u = ungroupedInto.get(e.identity) || [];
    if (u.length < 2 || collapsedRank(e.declared_grade) <= collapsedRank("asserted")) continue;
    out.push({ identity: e.identity, statement: e.statement, declared_grade: e.declared_grade, ungrouped: u.slice().sort() });
  }
  return out.sort((a, b) => (a.identity < b.identity ? -1 : a.identity > b.identity ? 1 : 0));
}
