// Role: the seed of the shared type subtree. Holds the type bundles for the kinds more than one kernel
//   pins in common (measurement, forum, declaration, comment, attribution, question) and their content-address type-hashes, so
//   a case that uses a common kind references the shared hash here rather than minting its own meaning
//   for it. This is the data a kernel reads to declare which shared types it adopts.
// Contract: exports COMMON_BUNDLES (kind -> bundle), COMMON_TYPE_HASHES (kind -> hex hash) and COMMON_ADMISSION
//   (kind -> the fields an entry of the kind must carry, which an adopting kernel copies into its kind row). Pure
//   data; imports nothing. The hashes are authored constants, verified against hashTypeBundle by
//   build/check-type-hash.mjs, so a bundle change that is not reflected here is caught.
// Invariant: a bundle is { kind, ceiling, compatibility_rule_id, atlas_refs }, the kind plus the
//   apparatus that gives it meaning. The field shape is fixed so the adoption layer builds byte-identical
//   bundles over the live case tables; changing a bundle changes its hash and must update the literal.
// The comment kind: discussion without claiming. Its ceiling is pinned at the lattice floor
//   (ungraded), so join with bottom is identity and a comment thread can be added to or removed from
//   the graph without moving any grade, checked by build/check-comment.mjs. A comment is never
//   citable as support (kernel/gate/comment-guard.mjs); the two link kinds a comment travels on,
//   comments-on and replies-to, carry no support role by construction (records.mjs's LINK_KINDS).
// The attribution kind (inbound docket IN-010, ruled 2026-12-12 Q2): "source S states P under conditions C",
//   a claim about a text, settled by reading it against a receipt, so its ceiling is checked. It is a claim
//   apart from P: it grounds P only through a supports link a holder chooses to write. An entry must carry a
//   locator and receipts (COMMON_ADMISSION, read by the gate's WF-ADMISSION). The bundle keeps the fixed
//   four-field shape, so the hash pins kind and ceiling and the admission requirement travels beside it;
//   build/check-attribution.mjs holds both.
// The question kind (inbound docket IN-011, ruled 2026-12-12 Q6): an open question, at the lattice floor like
//   comment, so it grounds nothing and earns ungraded whatever supports it. A claim that becomes, or partly
//   becomes, a question says so with a `becomes` link (records.mjs LINK_KINDS), whose optional `part` names
//   the part; no grade fold reads it (build/check-question.mjs).
"use strict";

// the common kind bundles: the kind, its ceiling, and the (here empty) rule and atlas footings that
// would further fix its meaning. compatibility_rule_id null and atlas_refs [] are the honest current
// state: these kinds are fixed by kind + ceiling alone, and any later rule or atlas tie changes the hash.
const COMMON_BUNDLES = {
  measurement: { kind: "measurement", ceiling: "checked", compatibility_rule_id: null, atlas_refs: [] },
  forum: { kind: "forum", ceiling: "corroborated", compatibility_rule_id: null, atlas_refs: [] },
  declaration: { kind: "declaration", ceiling: "constitutive", compatibility_rule_id: null, atlas_refs: [] },
  comment: { kind: "comment", ceiling: "ungraded", compatibility_rule_id: null, atlas_refs: [] },
  attribution: { kind: "attribution", ceiling: "checked", compatibility_rule_id: null, atlas_refs: [] },
  question: { kind: "question", ceiling: "ungraded", compatibility_rule_id: null, atlas_refs: [] },
};

// the type-hashes over those bundles (build/check-type-hash.mjs verifies each equals hashTypeBundle).
const COMMON_TYPE_HASHES = {
  measurement: "2ed60a0154fef12d5d630f4a3f52d06686479c75aa57a44fd3b1488d581d3621",
  forum: "04c5a97678a1228065e6c36068b0b3dcc12ca52ad1285e6727f49754030007a1",
  declaration: "354cba45e263a9788064fbf35d71d8506dd93ddf8c35b092ba606e5c2cc3b1bd",
  comment: "2a9e3db197c0eb335140a53e384059547817fe1b5f8918d64adb533581432bef",
  attribution: "ac6cb91d3ab092022be35439982decfda8c5f8a5d690c31f0581052c31c4c64f",
  question: "ade94c7f478011506c81e4ac85e31bc4ce147deceb8b96043fa44d33335eab63",
};

// the fields an entry of a common kind must carry, copied by an adopting kernel into its kind row's
// admission_requirements (kernel/schema/tables.mjs), where the gate's WF-ADMISSION reads them.
const COMMON_ADMISSION = {
  attribution: ["locator", "receipts"],
};

module.exports = { COMMON_BUNDLES, COMMON_TYPE_HASHES, COMMON_ADMISSION };
