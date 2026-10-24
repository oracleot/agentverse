# Implement the bounded learning-report contract and canonical identity

Local ID: LU-02. Depends on: none. Proposed initial label: needs-triage.

## Result and scope

Turn the proposed report contract into maintained schema/parser and conformance
fixtures used by TypeScript and Python. This ticket owns structural validation
and canonical bytes; LU-05 owns learning adequacy, LU-06 import publication and
LU-08 actual export. Read the full canonical contract, not only these criteria.

## Acceptance

- [ ] Use agentverse.learning-report/1 with closed records, required collections,
  versioned registries and explicit nullable values. Preserve run/config/event,
  comparison, local-check, lab and bundle relationships. Unknown fields/versions
  fail with bounded safe feedback; do not silently repair or migrate them.
- [ ] Resolve the explicit S1 bundle-to-lab association now (a nullable lab selector
  with row-specific validation, or an equally unambiguous versioned relation).
  Validate existence, same subject run/checks and multiple-lab ambiguity. Update
  schema, examples and Python/TS conformance together; do not copy profile-registry
  fields into the closed lab wire record. Proposed lab IDs remain unverified.
- [ ] Enforce UTF-8 input <=256 KiB before parse, depth <=20, no duplicate members,
  trailing data, unpaired surrogates or negative zero. Numeric fields are bounded
  safe nonnegative integers; costs are exact decimal strings (12 integer/9
  fractional digits maximum), preserving unit and spelling.
- [ ] Enforce 8 runs, 512 total/256 per-run events, 32 checks, 4 comparisons,
  2 labs and 16 bundles, plus all field/citation/tool-request bounds in the
  contract. Runs default/max at 8 calls, 16 dispatches, 4,096 bytes/result,
  32,768 total result bytes and 120,000 ms; P1 branches have one call/no tools.
  Lower limits are explicit; no provider-billing guarantee follows.
- [ ] Validate contiguous sequence, unique IDs, preceding request/result/history
  references, terminal-last, pending requests and recomputed invocation/dispatch/
  UTF-8 output counts. Unknown stops, post-stop actions, success with pending
  work and dispatch after call-cap exhaustion are invalid. A counted unanswered
  request can terminate with timeout/cancellation/error and unknown usage.
- [ ] Validate safe fixture spans and final-answer shape. Entire safe output must
  parse to the recorded answer; no substring extraction, wrapper stripping or
  paid repair. Explicit invalid-response records remain representable for feedback.
- [ ] Canonicalize validated JSON with recursively sorted ASCII object keys,
  original arrays and strings, minimal JSON escapes, UTF-8 and decimal integer
  spelling, with no Unicode normalization. Version the SHA-256 canonicalization.
  Cost strings and diagnostic text are not normalized into equivalence.
- [ ] Define bounded safe tool arguments (including any offered search/range and
  malformed-argument representation) before exposing them. Import never invokes
  tools, executes code, fetches URLs or trusts owner/pass/source claims.

## Validation and completion evidence

Maintain cross-language positive/negative vectors for duplicate keys, size/depth,
Unicode, integer spelling, cost strings, all ledger faults and exact hash results.
Retain the four synthetic reports as synthetic regression inputs; use new IDs
for released content. Their four matching prototype hashes are a starting point,
not parser conformance proof. LU-15 must consume the finished S1 association.

Sources: docs/learning/report-replay-contract.md; docs/learning/report-prototype-results.md;
docs/learning/report-examples/; docs/learning/isolation-lab.md (S1 registration).
