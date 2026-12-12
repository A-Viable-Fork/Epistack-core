// Role: the federation read on the membrane (status ledger [3.3], inbound docket IN-042): the per-member
//   grounding profile across a running federation, so a client or a pack reads where each member stands
//   (empirical floor, constitutive floor, forum) without touching the kernel.
// Contract: readFederationProfile(members) -> [member profile], members an array or a map of stores
//   { store_id, state, tables }. ESM; api imports kernel only.
// Invariant: a read. It delegates to kernel/composition/profiles.mjs and computes no grade of its own.
"use strict";
import { federationProfile } from "../kernel/composition/profiles.mjs";

export function readFederationProfile(members) {
  return federationProfile(members);
}
