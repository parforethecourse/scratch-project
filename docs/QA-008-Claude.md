# QA-008 cross-check: four-layer engine (Claude, second reviewer)

**Verdict: blocked.** Not ready for the sandbox page or the three tester rounds. This agrees with Codex's QA-008
(`docs/QA-008.md` on `qa/008-four-layer` @ c2ee314). Reviewed `claude/four-layer` @ 116cc73. Docs and test scripts only:
no engine change, merge, deploy, database or paid call. A Claude thread also built this engine, so every number below was
rerun, and the new sequences and their results were finished before Codex's report was opened.

This report confirms Codex's findings, notes one disagreement, and lists what it missed (N1-N12).

## Numbers

| Check | Result |
|---|---|
| Engine tests / app tests | 146/146, 204/204 |
| `report.cjs -v` | 0 wrong saves, 0 forbidden writes |
| Paraphrase sweep | 85/88 direct, 0 wrong |
| Every QA-007 sequence, taken from Codex's report text | 42 of 44 pass (two failures below) |
| Ben's phone log | 0 questions in 15 turns, 0 wrong saves, 0 questions on chatter |
| Random sessions (`fuzz.cjs`) | 90,000 turns, 33,970 saves: no unprompted, unnamed write to a closed hole or finished round; plain Undo exact; gross minus net always equals mulligans |

New sequences: 369, 641 turns, card compared after every turn. Each failed sequence is counted once, by its first error.

| Group | Sequences | Turns | Wrong save | Silently lost | Asked instead of saving | Extra question only |
|---|---:|---:|---:|---:|---:|---:|
| 1 Authority and which hole | 46 | 152 | 17 | 4 | 1 | 1 |
| 2 Other people, past, plans, wishes, equipment | 104 | 104 | 27 | 0 | 0 | 17 |
| 3 Sound-alikes and double meanings | 65 | 65 | 12 | 0 | 0 | 15 |
| 4 History, corrections, Undo | 44 | 155 | 7 | 13 | 2 | 0 |
| 5 Real reports mixed with chatter | 105 | 105 | 0 | 33 | 12 | 0 |
| 6 Ordinary rounds | 5 | 60 | 0 | 2 | 1 | 0 |
| **Total** | **369** | **641** | **63** | **52** | **16** | **33** |

**How to read this.**
- These are challenge sentences, not an on-course failure rate.
- First-pass expectations were written before running. A few ambiguous rows were then removed. A second pass added
  variants of the failures to test whether each was a class, which raises the failure counts.
- Only 4 of the 164 failed sequences need unusual wording or timing. The rest are things a golfer would plausibly say.
- In the five ordinary rounds the app asked on 6 of 60 turns. Three were unnecessary.
- The rebuild is a net gain: the previous engine (`claude/design-brief`) made 72 wrong saves on the same set, against 63 now.

## QA-007 sequences that still fail

1. Driver, driver, "right", bogey. Expected hole 1 = 5 with two drivers. Actual: hole 1 = 5 with one, and a driver on hole 2.
   Test 10c gained an extra "no" before the score, which hides this. The other changed expectations are justified.
2. "I chipped with my sand wedge" twice, then "no". Expected two chips. Actual: two sand wedges, one chip. This row was
   never turned into a test. The held shot carries its club but not its chip.

## Codex's findings

`codex-check.cjs` reruns 17 of Codex's sequences (A4, A12-A15, C17, C30, C33, S16, S19, S22, H12, H13, H15-H17, H19) and
all four reducer checks. All give the card Codex reported. The rest of its 183 were not rerun.

- **Agree, highest priority:** held shots move to another hole or vanish. "Seven iron, seven iron, bogey" is enough: the
  second seven iron lands on hole 2. Ignoring the mulligan question is normal, so this will come up in Ben's own rounds.
- **Agree:** the reducer accepts invented prompt IDs, "one putt" as proof of hole 1, and free navigation.
- **Agree:** a club mention counts as a swing unless a word list stops it. It is wider than Codex's examples: "Thinking
  seven iron", "Hand me the seven iron", "My Uber driver was late" and "I had chips" all save a stroke.
- **Disagree in part, A4 / B8 / A23.** After "Birdie on hole 1?", "no, I made a six" saves 6 on hole 1. Codex calls this an
  unauthorised overwrite. It can also be read as the golfer correcting that same hole, and an existing test for an open
  hole expects that. Suggested rule for a closed hole: one read-back ("6 on hole 1?"). Ben's call.

## Findings Codex's report does not list

Cards are written `hole:score clubs`. "Own play" means Ben would plausibly hit it alone or with one partner.

| ID | Sev | Turns | Expected | Actual | Layer, category | Own play |
|---|---|---|---|---|---|---|
| N1 | P1 | "You made par" / "You had a five" / "You two putted" / "You hit driver right" | nothing | Saved as Ben's: 4 / 5 / 2 putts / Driver | L1 actor, missing vocabulary class | Yes, with a partner |
| N2 | P1 | Par, "We're skipping hole two", driver, par | 1:4; 3:4 D | 1:4; 2:4 D | L2, context-rule gap | Yes |
| N2 | P1 | "We're starting on hole five", driver | 5:D | 1:D | same | Yes |
| N2 | P1 | Par, "On hole four now, hit driver", seven iron, bogey | 1:4; 4:5 D,7I | 1:4; 2:5 7I (driver lost) | same | Yes |
| N3 | P1 | Driver, seven iron, "No it was an eight iron" (also "I mean", "Actually", "Sorry", "Make that", "Change that to") | D,8I | D,7I,8I (6 of 6). "Not seven iron, six iron" asks about a mulligan | L2/L4, context-rule gap | Yes |
| N4 | P1 | Driver, seven iron, "Undo that" (also "Undo", "Scratch that", "Cancel that", "Take that off", "Delete that last shot") | D | D,7I with no reply (6 of 6). Undo works only as a button | L1, missing vocabulary class | Yes |
| N5 | P1 | Driver, bogey, "Two putts", driver | putts on 1, or one question; never on 2 | 2 putts on hole 2, then "Are you on hole 3?" Also "And a penalty", "I chipped in" (6 of 7 wordings) | L2, context-rule gap | Yes, very common |
| N6 | P1 | "That's par for the course" / "Time for a birdie" | nothing | 4 saved / 3 saved, hole closed | L2, context-rule gap | Yes |
| N7 | P1 | "Hit my new seven iron" / "Lost my seven iron right" / "I left my seven iron short" | 7I | Silently dropped. **New in this rebuild** | L2, context-rule gap | Yes |
| N8 | P1 | "Chipped it close" / "I chipped twice" / "Putted from the fringe" / "Tapped it in" | chip / 2 chips / putt / putt | Silently dropped, or kept as a note | L1, missing vocabulary class | Yes |
| N9 | P1 | "Driver, nine iron, two putts", then "Par" to the read-back | 1:4 D,9I p2 | 1:4, clubs and putts lost | L2/L4, context-rule gap | Yes |
| N10 | P1 | "Dave hit driver, I hit seven iron" / "Dave made bogey and I made par" | 7I / par | Lost / asks "What did you make?" Works with "he" or "my partner", fails with a name | L1/L2, missing vocabulary class | Yes, with a partner |
| N11 | P2 | "Par again" / "Bogey again" / "Five" / "Back to back pars" / "Can you put me down for a five" | saved | Asks which hole (first two) / silently ignored | L1/L2, context-rule gap | Yes |
| N12 | P3 | "Pick up" after the app offers it; "the last one" when asked "hole 1 or hole 2?"; "Change hole one to a two" with two clubs and two putts logged | handled / hole 1 / question | ignored / correction dropped / impossible 2 saved | L2, missing vocabulary class | Sometimes |

Eight real reports that the previous engine saved or asked about are now dropped: the N7 set, "Can you put me down for a
five", "Can you mark me down for bogey", "I love this seven iron, hit it great", "Hit my old nine iron" and "Supposed to be a
nine iron but I hit eight iron".

## Which layer's design is wrong

**Layer 2.** It removes facts that match a deny list and keeps the rest. That causes both kinds of failure: unlisted talk is
saved, and listed words ("new", "lost", "always") delete real shots. The same class survived QA-004, QA-005 and QA-007, so
longer lists will not fix it. Category fixes:

1. **Require evidence instead of listing exceptions (N1, N6, N7, N10).** Accept a club or score only when the golfer did it
   and it is complete: a swing or scoring verb with "I" or no subject, or a terse report made only of shot-detail words
   ("seven iron into the bunker"). "You" and names are other people. Judge each fact alone, never the whole clause. A swing
   verb outranks "new", "lost" or "left". This rule is proposed, not tested.
2. **Make correction, Undo and moving holes real facts (N2, N3, N4).** The brief already lists correction and undo. A
   correction replaces the last shot. "Skipping", "starting on" and "now on" a named hole move the open hole.
3. **Use shot order for details too (N5).** Putts, chips or a penalty straight after a score, before any full shot, belong to
   the hole just closed. This bends "closed holes change only when named", so Ben decides: add them there, or ask once.
4. **Keep held shots as stored events (N9 and Codex's held-shot group).** A question or its answer never deletes or moves one.
5. **Chip and putt verbs count as strokes (N8),** like swing verbs do for clubs.

## Status

- **Approved:** the regression numbers above, plain Undo, gross and net arithmetic, no unprompted unnamed write to closed holes.
- **Blocked:** sandbox publication, the three tester rounds and live scoring, until Codex's P1s and N1-N10 pass.
- **Deferred:** N12, bag matching, wider AI fallback, server-side rules, microphone behaviour (not tested).

## Rerun

```
node docs/qa-008-four-layer/run.cjs            # failures only; -v for every turn (saved in results.txt)
node docs/qa-008-four-layer/qa007-original.cjs
node docs/qa-008-four-layer/codex-check.cjs
node docs/qa-008-four-layer/fuzz.cjs
```
Set `ENGINE=/path/to/web/engine` to run the same sequences on another build.
