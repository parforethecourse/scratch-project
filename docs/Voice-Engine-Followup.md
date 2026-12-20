# Voice engine · Claude follow-up to Codex's review

Branch `claude/voice-engine`, built on Codex's review commit `68f37d5` (`qa/003-voice-review`) by fast-forward.
Standalone engine only: no app file changed, nothing wired in, nothing deployed, no paid or hosted service used.

## Status (Ben's format)

| Approved to move forward | Still blocked | Deferred (backlog) |
| --- | --- | --- |
| Codex's review changes, all kept (speaker attribution, late questions, period totals, impossible totals, unresolved targets, reply roles, quote-role checks) | Any change to write authority in the app: needs the in-app shadow run, a blind set from real golfers, Claude recheck and Ben's approval | "Par save from the bunker" asks instead of saving (P3: spoken clarification handles it) |
| The fixes below for every open item in Codex's review | Multi-user AI on Gemini's free tier (owner decision: paid, limited or off) | Spoken distances like "one fifty" (P3) |
| Offline shadow comparison and the app-state adapter (`web/engine/shadow.js`) | Phone, real microphone, hosted Supabase and Gemini testing | GPS cross-check of the current hole (P3, read-back covers it for now) |
| Next step: in-app silent shadow hook behind a default-off flag (first app-file change, still no writes) | | Server RPC is a reviewed proposal in `docs/`, not applied |

## What I agreed with, and what I changed in Codex's work

All seven of Codex's risk rows reproduce on `8f9b96c` and are fixed on `68f37d5`. I kept them.

**One root-cause problem in the review change, fixed generally.** Codex made every word the engine does not
know into a hedge, anywhere in the utterance. Measured on 15 ordinary reports with a remark ("I made a bogey.
Windy out here", "...Nice weather", "...The greens are slow today"), 12 became a read-back. That restarts the
vocabulary cycle Ben wants to stop: the only cure would be an ever-growing word list (`DESCRIPTORS` had
already started). The fix scopes caution to meaning: an unfamiliar word **in the same clause as a fact or
hole** still earns a read-back; a **separate remark with no number, hole or result** is commentary and cannot
change what is saved. Correction words in a later remark with no fact ("I made a bogey. Should be fun") are
likewise ignored. Result: 13 of 13 such reports save; "I made a bogey with a weird kick", "I made a bogey,
I am unsure" and "Wait, maybe par" still do not write. 17 new labelled rows guard this.

## Codex's open items, each fixed at the root with a regression test (`tests/voice-engine/followup.test.cjs`)

| Item | Root cause | Fix |
| --- | --- | --- |
| H003-23 account acknowledgement | `reconcile` cleared pending sync on digest alone | Requires a committed revision, the exact local version, matching digest, owner and round. Missing, older, repeated or unrelated acknowledgements are refused |
| H003-19 duplicate capture | Dedupe happened only at the reducer, after re-parsing (and possibly a model call) | `engine.handle` answers a repeated capture ID once, before parsing or any provider call. The stored batch ID makes it survive a restart |
| H003-14 delayed transcript | "This hole" was resolved when the transcript arrived | Captures may carry `cursorAtCapture`. If the hole changed while the golfer was speaking, the engine asks "Hole 5 or hole 6?" and saves nothing until answered |
| H003-21/22 session change during a delay | Owner and round were checked only at the start | Optional `isCurrent()` hook checked after every await: after the model reply, before the write, inside the store transaction. A stale turn writes and says nothing |
| Hands-free reply window | The question became answerable when created, not when it finished playing; the demo needed two clicks | `engine.armPrompt(id)` opens the reply window when playback ends; with `requireArmedPrompt`, speech (or echo) during playback is rejected. The sandbox now has a Hands-free mode: one tap, then it speaks, listens, and listens again |

The hands-free loop was checked in headless Chrome with recognition and speech stubbed: one tap, then
"I think I made par" → "Par, 4 on hole 1?" → "yes" → saved; "I made a bogey. Windy out here" → saved;
"Earlier I made a double" → "Which hole...?" → "three" → saved. No console errors. Not tested on a phone.

## Shadow comparison (offline, `tests/voice-engine/shadow.test.cjs`)

The existing local pipeline (`score-language.js` parse + `core.js` applyPlan, no AI) and the engine see the
same synthetic app state for all 525 labelled utterances. The engine runs on a detached copy made by
`shadow.fromAppState()`, and the test proves app state is byte-identical afterwards.

| Category | Count | Meaning |
| --- | ---: | --- |
| same | 203 | Same holes, totals and advance |
| both no write | 197 | 152 of these get a spoken question from the engine |
| engine saves, old local path did not | 105 | Every one is labelled "should save" (old path needed the AI or asked) |
| old path saves, engine reads back | 6 | All replace an already-scored hole 3 (H003-25, intended) |
| old path saves, engine asks | 1 | "I made bogey on 2 and 3": the old path wrote bogey to **both** holes |
| different hole or total | 0 | |

Full list: `docs/voice-engine/shadow-report.json`. This is synthetic data, so it shows direction, not
on-course accuracy.

## Checks at this commit

```text
node --test tests/voice-engine/*.test.cjs      64 pass, 0 fail
FC_SEED=5 / 77319 / 31337, FC_RUNS=10000       properties pass
node tests/voice-engine/report.cjs             0 wrong saves, 0 wrong writes (311 should-save, 193 must-not)
npm test                                       existing app suite 204 pass
```

## Next step proposed (needs no owner decision; still no writes)

In-app silent shadow hook: one default-off flag; before the existing pipeline handles a final capture,
`shadow.fromAppState()` copies state, `shadowDecide()` runs, and `compare()` counts categories in memory
(no transcript, quote or ID kept; cleared on sign-out, round switch, expiry). Prove identical app state,
request counts and speech with the flag on and off. This is the first change to an app file, so it goes on
its own branch for Codex to review.
