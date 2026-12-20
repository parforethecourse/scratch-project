# Handoff 003 • Scoring engine architecture

**Decision requested from Claude Code** — Review the design before implementation. Return APPROVE DESIGN, REVISE or BLOCK with reasons. Design approval has no deployment authority.

| Reference | Pinned value |
| --- | --- |
| Repository | parforethecourse/scratch-project |
| Review branch | qa/003-scoring-architecture |
| Development parent | `5eb72fa2da866f30fba1abf51e9c6302a50634b2` (Handoff 002 including A1) |
| Main and latest GitHub deployment observed | `5f2d7def8934c803210c47ba8ac561f602179884` |
| Scope | Documentation and [proposed acceptance cases](QA-003-Cases.json) only. Scoring release held. |

## 1. The architectural decision

**Only one component may turn a proposed golf event into a change to the scorecard.** Its inputs are a captured round, independently supported facts and the latest verified state. It returns a read-only answer, a clarification, a rejection or a validated change set. Storage receipts determine what the golfer hears.

Two different golfers may say “put me down for one over on three” and “change the third to bogey.” They can reach the same score on a par four. They express different authority to replace an existing score. “Five on three” is an absolute result even if the course par is wrong. Preserve those distinctions through validation, confirmation and Undo.

The design optimizes for two separately measured outcomes — no unintended changes and fewer needless questions. An unfamiliar utterance can still be useful. Gemini can prefill an exact, reviewable proposal without learning a new automatic-write rule. A new expression should produce a new test case first. Change the engine only for a general issue in evidence, targeting, arithmetic, lifecycle or storage.

## 2. What exists at the development parent

These are source observations. Script order in web/index.html matters because later scripts wrap earlier functions. Confirm reachability in a browser before removing an old path.

| Path | Existing responsibilities | Migration risk |
| --- | --- | --- |
| web/round-pipeline.js, enqueueRoundTurn and runRoundQueue | Queues typed, audio and Live entries, selects local or provider plans, checks context and completes a hole | A delayed response can arrive after a manual edit or advance. Ordering and ownership must survive adaptation |
| web/score-language.js, parse, clarifyFinish, holeReply and complete | Recognizes statements, ties prompts to recent finishes and adds navigation | Interpretation and effects are interleaved. Some local rules produce operations directly |
| web/core.js, resolveHoleReference, validateTranscriptIntent and applyPlan | Resolves numbers, validates transcript intent, applies operations to cloned state and records applied request IDs | Current provider checks and local parsing are different. An ID alone does not bind the payload. Never pass a proposed operation list straight to storage |
| supabase/functions/data-caddy/index.ts, reviewFinish and createHandler | Authenticates, claims usage, processes provider output, validates proposals | A schema-valid model reply can still be wrong. Both function directories contain generated core copies. Watch input currently enters an inbox |
| web/round-controls.js lines 10–22 and web/app.js lines 14–15 | Active manual edits check a before-image and restore the cursor. The older editor assigns holeData and calls upsert | Cover both. Editing an archived round must never silently reopen or replace the active one |
| web/experience.js, web/journal-core.js and web/round-expiry.js | Journal, Undo and timing guards | An inverse must not erase later changes. Undo cannot extend expired authority |
| web/app.js persist, web/member.js retainMemberWorkspace, web/account-save.js flushRoundCloud | Local writes, owner-specific copy, snapshot digest and expected cloud revision | Base local storage failure can be caught without throwing. A generic key and owner copy are separate writes. Successful return is insufficient evidence of persistence |
| web/round-expiry.js lines 35–47 and supabase/migrations/20261214022413_round_activity_expiry.sql | Routes timed snapshots to scratch_save_round_state and applies timing rules | Keep server timing authoritative and preserve existing revision and recovery behavior |

The 240 phrases and Handoff 002 tests are regression evidence for that parent. No hosted configuration, paid service or physical phone was exercised for this design review.

## 3. Proposed boundary and trust model

```text
Manual form    Typed / device speech    Final Live transcript    Reviewed Watch entry
     |                    |                        |                       |
     +------------- immutable capture, owned by the application -----------+
                               |
               local facts + optional Gemini proposal
                               |
             strict decode -> resolve evidence -> policy
                       /            |              \
                  read only      prompt          authorized batch
                                                    |
                                pure reducer -> local receipt -> sync receipt
```

- Capture the authenticated owner, session generation, round ID, course snapshot version, active hole, local state version, cloud revision, turn ID, input sequence and capture time before interpretation. Keep the original final transcript in the owner scope. Limit provider context to relevant data for that owner and round. Manual input carries a validated field selection instead of speech evidence.
- An adapter can suggest intent, result, roles and evidence spans. Reject extra properties including owner, session, revision, destination cursor, confirmation bypass and success messages. Never take transcript replacements from model prose. For direct audio the returned transcript itself is a model interpretation. Without independent transcription or user review, require explicit confirmation before committing its score.
- Verify offsets against the exact captured text using zero-based UTF-16 half-open ranges. Keep a mapping through normalization. Recheck meaning, negation, subject, alternatives and number roles. A matching substring alone cannot establish intent. Unknown or conflicting material prevents automatic scoring.
- The authoritative policy binds the destination and computes arithmetic. Run the same pure checks in browser and Edge adapters. Never give Gemini database write access. Browser checks protect against accidental edits. Existing snapshot authorization still needs server ownership and revision enforcement. It cannot prove the transcript was genuinely spoken.
- Use exactly one writer per turn. Legacy and proposed reducers may compare in memory on synthetic fixtures. Never dual-write or send a second provider request for comparison.

## 4. Canonical event contract, version 1

Use three separate types. The following notation specifies the design only.

```text
Capture     = trusted application envelope + final input + immutable snapshot references
Proposal    = intent + subject + candidate facts + evidence references
Decision    = Read | Ask | Reject | Commit(bound events, preconditions, undo data)

Target      = Explicit(hole) | Current(capturedHole) | Unresolved(candidates)
Result      = Strokes(n) | Relative(delta) | Counted(ordered components)
Bound event = RecordShot | AmendShot | RecordResult | CorrectResult
            | SetStats | Navigate | UndoBatch
Receipt     = LocalFailed | LocalSaved(version, batchId)
            | AccountPending | AccountConfirmed(revision, digest) | Conflict
```

A proposal may omit facts. A bound scoring event may never omit its hole. Only the policy produces Current, a correction permission, a navigation event or a commit. Every event includes its batch identity and explicit round. Never use “whichever hole is active” inside the reducer. A multi-hole batch carries individual target/result pairs and evidence per pair. Validate the complete batch before any effect.

| Input | Binding rule |
| --- | --- |
| Question, denial, hypothetical or another golfer | Read or clarify. No score, shot, navigation or completion changes. Journal metadata may record the turn |
| Clear explicit result | Bind the identified hole within the actual card. On an occupied hole, require a clear replacement instruction or confirmation. Preserve unrelated fields |
| Clear current result | Require a fully supported first-person or established shorthand report and a valid captured cursor. A missing target alone grants nothing |
| Correction, history or unresolved number | If the target is unclear, ask which hole without preselecting one. Never infer the previous hole from time. Bind every number as a hole, score, count, club, distance, time or other supported role. An unexplained number prevents automatic recording |
| AI-only interpretation | If a safe target and candidate result can be displayed but automatic evidence is insufficient, show the exact change and await confirmation. If target evidence is absent, ask for a target first. If the result is unsupported, request the result |
| Shot narrative | Count distinct strokes and penalties once. A retracted club is excluded. A subtotal stays partial. A chip already contained in a count cannot be added again. Deduplicate previously logged shots or ask. Confirm inferred totals using the number |
| Missing par or conflicting arithmetic | Keep relative intent pending when par is missing. Never assume par four. If competing totals disagree, preserve prior facts for review and do not advance |
| Manual edit or explicit correction | Match owner, selected round, hole and before-image. Never auto-advance. Closed or expired rounds retain existing lifecycle protections |
| Completed current hole | At most one automatic advance to an eligible unsaved next hole. No wrap, no skip over saved scores and no model-directed cursor movement |

Apply existing domain bounds, including hole 1 through actual card length, strokes 1–30, par 3–6 and nonnegative whole counts consistent with total. Preserve exact and relative evidence separately. Do not invent missing putt, penalty, club or distance facts. When a proposed total conflicts with recorded shots, ask instead of deleting history.

## 5. Transitions and effects

Keep turn state separate from synchronization. An offline golfer must be able to continue after a successful local save.

| State and input | Next state and allowed effect |
| --- | --- |
| Ready + final input | Captured. Reserve sequence and stable turn ID. Ignore interim speech and duplicate final callbacks |
| Captured + local analysis | Deciding or waiting for one allowed provider request. AI off, no quota or offline routes to local analysis and manual review |
| Deciding + unsupported or ambiguous facts | Awaiting clarification. Store only the proposal, evidence and preconditions in the current session |
| Awaiting clarification + answer | Revalidate a later capture bound to that prompt. Require a numbered total for inferred scores, or an explicit review button showing hole and result. Bare “yes,” pre-prompt audio and mismatched numbers cannot commit |
| Awaiting clarification + timeout, cancel or context change | Cancel pending authority. Keep the existing 90-second maximum as a compatibility choice for now. A clock never grants target authority |
| Authorized + matching preconditions | Reduce a clone, validate all invariants, persist the batch, deduplication record and inverse together. Publish the new state only after local success |
| Local failure | Keep the old card, show retry or manual recovery, and emit no success message. Never silently switch to another owner or storage key |
| Local success | Device saved, account pending. A readback uses committed facts. Sync retries reuse the same logical batch |
| Matching account acknowledgement | Account confirmed for the acknowledged snapshot only. Later local edits remain pending |
| Timeout or revision conflict | Reconcile owner, expected revision and digest. Preserve divergent copies for review. No blind overwrite, replay or background re-interpretation |
| Undo | Check batch ownership and after-image. Restore exactly that batch, including its navigation, as a new audited operation. Block overlapping later edits |

Serialize turns per owner and round. A queued shot following a completed turn may inherit a new cursor only when its immediate predecessor committed an expected advance in the same capture stream. Never rebase across a manual change, cancellation, round switch, expiry, device conflict or account change. Recheck state immediately before commit, including after every await. Drop stale replies and stop active capture on sign-out or opt-out. A sent request may still consume usage.

Keep request billing and local idempotency distinct. Bind each action ID to owner, round, normalized payload digest and sequence. Identical replay returns the previous receipt. Changed content under a reused ID is rejected. A confirmation is a new input linked to its original proposal. Account sync must never trigger model inference.

## 6. Storage, security and cost decisions

- Start with a pure engine and existing versioned snapshots. Before enabling writes, prove a single durable owner-scoped transaction for score, inverse and idempotency. Include cross-tab contention. If existing storage cannot provide it, require an IndexedDB transaction design before cutover. A sequence of localStorage writes is insufficient. Keep old data recoverable through a validated export and explicit migration. Never replace working backups.
- Scope drafts, transcripts, prompts, AI memory, pending sync, device inbox, receipts and cache keys by owner. Include round ID wherever relevant. Avoid raw transcripts in analytics or CI. Use synthetic users and fixtures only. Authentication and RLS still apply to every server path. Never embed service credentials in the browser.
- Preserve per-account opt-in and existing server usage claims, request-ID collision checks and free-tier guards. Local/manual scoring works with zero provider calls. No new hosted services, model calls for testing, background enrichment or paid fallbacks. A daily quota alone cannot guarantee zero cost. If free eligibility or remaining allowance is uncertain, disable remote inference and retain manual and local paths. Verify project billing and a global ceiling separately before expanding users.
- A1 browser-only consent, in-flight quota consumption, corrupt preference fallback, branch protection, CSP and hosted Auth policy remain separate work. No permission, billing or database changes in this handoff.

## 7. Dependency recommendations

| Package | Proposed use and decision |
| --- | --- |
| [TypeScript](https://www.typescriptlang.org/) | Adopt incrementally for the pure domain module after review. Strict mode, no broad conversion of legacy scripts. Produce deterministic browser and Edge outputs from one source |
| [Zod](https://zod.dev/) | Adopt for strict runtime decoding of versioned input and event unions. Reject unknown keys and invalid bounds. Keep semantic rules in the reducer. Verify the provider-compatible schema subset separately |
| [XState](https://stately.ai/docs/xstate) | Evaluate against a pure transition function on the same cancellation, queue and recovery traces. Begin with the pure function. Adopt XState only if it reduces duplicated transition logic without a second state owner |
| [fast-check](https://fast-check.dev/) | Adopt as a development-only dependency for generated events, hostile proposals and command sequences. Record seeds, shrink paths and minimized examples |
| [Dexie](https://dexie.org/) | Consider the local open-source library if the transaction proof requires IndexedDB. No Dexie Cloud. Keep the storage port independent of domain logic |
| Hono and official Gemini/Supabase SDKs | Defer transport changes. They do not decide scoring authority. Revisit separately with parity tests for auth, errors, quota claims and retries |

No installation in this phase. For adoption, verify license and maintenance, pin versions and integrity in the lockfile, measure browser size and Edge compatibility, and avoid paid infrastructure. The current static site needs a reproducible build and parity check before any TypeScript module becomes a runtime requirement.

## 8. Acceptance strategy

Use [the scenario matrix](QA-003-Cases.json) as independent expected behavior. It is design data, not an executable test suite. Keep all 240 parent phrases, the nine independent regressions, database and allowance checks, and existing pipeline, Live and member checks. Capture the parent results again immediately before implementing changes. Do not weaken expectations to match an implementation.

1. Generate valid synthetic 9- and 18-hole states, known and unknown pars, existing statistics, cursor positions, owners and revisions. Construct semantic events first. Render different surface forms independently of parser code. Include unfamiliar fillers, dialect, fragments, number words and speech punctuation.
2. Generate model replies independently. Change one target, subject, number role, quoted fragment, order, omitted field or operation at a time. Verify unsupported evidence cannot expand write authority. Compare actual affected fields to the expected set, including cursor, shots and pending scores.
3. Generate command sequences with delayed responses, duplicate callbacks, account swaps, manual corrections, network outages, conflicting tabs, storage failure, expiry and Undo. Model the reference state independently of the production reducer. Validate invariants after each step. Shrink failures to the shortest offending trace.
4. Check metamorphic properties. Changing only the club or yardage cannot redirect the hole. Substituting an explicit target changes only the intended target. Turning a statement into a question removes write authority. Renaming golfers cannot transfer private facts. Replaying an identical batch leaves the second state unchanged.
5. Reserve a blind corpus from Claude and other golfers using synthetic or explicitly authorized data. Measure wrong writes, missed corrections, unnecessary clarifications, successful eligible saves, duplicate effects and provider calls separately by channel. A system that always asks must fail the positive controls. Do not tune against the blind set before reporting.

**Proposed gate** — Any unauthorized mutation, cross-owner disclosure, duplicate charge caused by replay, or false save blocks cutover. Every required positive control must save correctly. Compare clarification frequency with the parent on identical cases and explain any regression. Publish seeds and scenario counts separately from suite totals. A passing simulation does not establish hosted or microphone behavior.

## 9. Incremental migration and rollback

| Stage | Deliverable | Exit condition |
| --- | --- | --- |
| 003A • this handoff | Independent review of the boundaries, cases and tradeoffs | Resolve design blockers and obtain owner approval before implementation |
| 003B • characterization | Run existing suites on a new isolated branch. Convert the matrix to executable tests. Inventory all writers including old editors, imports, course par resolution and Undo | Parent behavior recorded, known gaps explicit, no changed app behavior |
| 003C • pure engine | Introduce the event types, strict decoder, policy, reducer and generated tests. Compare on synthetic replays with writes and network disabled | Review every divergence. Both browser and Edge artifacts have matching decisions |
| 003D • durability | Add the owner-scoped transaction and receipt adapter, test reload, recovery, cross-tab conflicts and storage exhaustion | Restore and rollback demonstrated on disposable copies. No dual-write window |
| 003E • controlled integration | Switch one path at a time in development. Start with active manual edits, then legacy editor, local voice, AI, audio and Live. Route Watch through reviewed input. Keep the adapter choice fixed during a round | Every enabled path uses the same policy. Delete bypasses only after parity and independent QA |
| 003F • release review | Independent Claude recheck, phone and hosted acceptance plan, cost and isolation evidence | Explicit release approval required. No automatic merge or publication |

Use new branches for each stage. Stop on any safety failure and retain reproducible evidence. Before a storage change, disabling the new adapter for a fresh test session returns to the parent. After a schema change, first verify backward readability or restore a separately named compatible copy. Never discard pending writes or overwrite user history. The development parent is not the deployed rollback target.

## 10. Claude Code review request

Review only the design at the pinned handoff commit. Inspect the parent source paths above in an isolated checkout. Do not commit, modify application files, push, deploy, contact production or invoke paid APIs.

- Identify the smallest counterexample that would still let a model or stale turn select the wrong hole. Check whether every route, including older editors and automatic par resolution, has an enforceable boundary.
- Challenge the exact confirmation, first-hole ace, narration, duplicate, offline, cancellation, conflict and Undo policies. Find at least one way the design could over-clarify a valid report.
- Assess whether the proposed transaction, account isolation and zero-cost constraints are enforceable. Identify any missing server-side invariant. Compare the pure transition function and XState against the same failure traces.
- Return one verdict with blocking findings ranked by severity, source evidence, proposed design changes, additional blind cases and unresolved owner choices. Keep implementation suggestions separate from release authorization.
