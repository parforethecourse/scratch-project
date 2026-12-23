# Reading the hole as a whole: root cause and design

2026-12-23 · branch `claude/whole-hole`, from `claude/phone-log` @ d94f53d · asked for by Ben: "find the root not just the specific phrase or issue"

## Diagnosis, before any engine change

133 misses: 47 of Codex's 126 QA-010 tellings and 86 of the 120 model-test tellings. Each was traced to the point where the meaning was lost. (Ben's two logs replay with the right cards on d94f53d, so they add no open misses.)

| Where the meaning was lost | Misses | Share |
|---|---|---|
| Every stroke was heard. The score words were not taken as the score ("four thank you", "so four on that one", "par five") | 38 | 29% |
| Every stroke **and** the score were heard. Another word then blocked the hole ("walked off", "back there", "needed") | 23 | 17% |
| A stroke was heard and thrown away, or its words were not taken as a stroke | 27 | 20% |
| One stroke was counted twice ("eight iron 133 **hit** the green") | 24 | 18% |
| Strokes and score right, a detail wrong | 15 | 11% |
| All right, but a planned question was asked | 6 | 5% |

**In 61 of 133 misses (46%) the engine had already understood the hole and then refused it.**

## Root causes

1. **Every word must be explained, or the whole telling is in doubt.** The engine works from lists of allowed words. One word off the list can stop a hole that is otherwise complete. English has no end of such words, so each round of new wording finds more. This is why adding words never converges.
2. **The best evidence is used only to refuse.** The strokes and the score check each other. The engine uses that sum to reject a hole, never to understand one.
3. **A stroke starts at a word, not at an event.** Any swing verb opens a stroke, so one event told with two verbs becomes two. A verb several words back can also cancel a club that has its own distance.
4. **"If", "let's" and "could" cover only their own few words.** The frozen safety set shows it: "let's hit driver then wedge then two putts for a par" saves a par today. Loosening causes 1 to 3 without fixing this would be unsafe.

## The phone-log fixes, checked against this

| Fix on `claude/phone-log` | Kind |
|---|---|
| Keep what was clear when one word is not, and say what was missed | Understanding (part of cause 1) |
| Doubt belongs to its own statement | Understanding |
| "It was my 3 wood", "225": complete the last shot | Understanding |
| Where the last shot finished, told with the next one | Understanding |
| Mulligan wording | **Added words** |
| "sandwich", "too", "free", "put" | **Added words.** Placed by position, but still a list of slips |
| "The next putt", "15 foot for a putt", "made my birdie putt" | **Special cases** |

On the new frozen sets, which that work never saw, it moved set A from 28% to 37% and set B from 56% to 60%. Real, but not enough: it left causes 1 to 3 in place.

## Design

1. **A hole that adds up is believed.** When the strokes told, with those on the card, come to exactly the score told, and the ball is in the hole, that is the hole. Unknown words, asides and vague pointers do not stop it. If no score word was recognised but one number is left over and it equals the strokes, that number is the score.
2. **Only words that change meaning can stop it.** That is a small closed class: not, someone else, another day, another hole by name, a wish or plan, a question. Everything else is neutral.
3. **One event, one stroke.** A new stroke needs its own evidence: "I", "then", another club, or a break. Otherwise the words are more about the same stroke. A club with its own distance is a stroke, whatever verb came earlier.
4. **A wish or plan covers what hangs off it,** up to a new "I did".
5. **No question while the golfer is still talking.** After a holed putt told on its own, say the count and wait for the score.

## Target, set before building

Measured on the **first** run of frozen set B, which stays unread until the build is finished. Set A gets one first run too, and is then used to find mistakes in the build.

| | Start (d94f53d) | Target |
|---|---|---|
| Set B, fully right | 72 of 120 (60%) | 80% |
| Set A, fully right | 44 of 120 (37%) | 80% |
| Wrong strokes or scores saved | A 4, B 0 | 0 |
| Safety set, wrong saves in 34 | 4 | 0 |
| Existing tests | 759 pass | Same cards. Any changed expectation listed with its reason |

Claude wrote both sets, before the build. They are fairer than replayed holes but not independent. Codex's own new holes remain the real check.

## Results

Engine at ff35246. "Fully right" means every stroke, detail and score right, nothing waiting, nothing asked.

| | d94f53d | First run of the build | Now |
|---|---|---|---|
| **Set B** (unread until the build was finished, one run) | 72 (60%) | **105 of 120 (88%)** | same |
| Set A | 44 (37%) | 80 of 120 (67%), 4 wrong | 112 (93%), after using its misses |
| QA-010 tellings (seen) | 79 of 126 (63%) | | 122 (97%) |
| Model-test tellings (seen) | 34 of 120 (28%) | | 110 (92%) |
| Wrong strokes or scores saved, set B | 0 | **0** | 0 |
| Wrong strokes or scores saved, A + QA-010 + model | 23 | | 0 |
| Safety set, wrong saves in 34 | 4 | 0 | 0 |

The target (set B at 80%, 0 wrong) is met. How far to trust it:

- Set A's **first** run was 67% with 4 wrong saves, below target. It was the harder set from the start (37% against 60%).
- The two honest first runs are different builds: A was run before the last round of fixes, B after it. New wording is likely to land somewhere between the two, not at the 93 to 97% of the sets that were worked on.
- Claude wrote both sets. Codex's own new holes and Ben's next round are the real check.

Suites: 770 engine tests, 204 app tests. Ben's two logs give the right cards; the 23 December log now asks 1 question in 20 turns, was 2.
The three older unseen sets are at 41, 39 and 41 of 44. Four of those holes are flagged as wrong, the same four as on d94f53d:

- Two late corrections ("wait no that was a double", "hang on that should be a bogey") where the engine asks which hole, and the script of the test ends there. The old score stands until the question is answered.
- One hole where a bare 6 was read back ("Double bogey, 6 on hole 1?"), not answered, and the next drive went on the old hole.
- "A 52 degree" stored as 52 Degree Wedge where the test expects Gap Wedge. A naming difference.

## What set A showed about the build

Four mistakes, each a rule and not a phrase:

1. An unknown word before a verb was taken for a person ("absolutely piped driver", "settled for par"). Words built like an adverb or a finished action are no longer names.
2. A verb that places the ball ("and stuck it on the green") opened a second stroke. This was the cause of a wrong save.
3. "Almost", "tried" and "are you kidding me" stopped the whole hole and not just their own few words.
4. A count golf has no word for ("two jabs") was thrown away even when the sum says they were putts.

## Changed expectations

| Test | Was | Now | Why |
|---|---|---|---|
| QA-009 V4, V5, V12, T1, Z1 | Holed putt told alone asks for the total | Says "That's 4." and waits | Design 5: no question while the golfer is still talking |
| QA-009 Z1, "yes 3" after "That's 4." | Silent | "I count 4 strokes, but heard 3" | A number right after the count is the score |
| Ben's 23 December log | 2 questions | 1 | Same change |
| Uncertainty property | "by the lake" / "back there" always stops a save | Does not stop a finished hole on the open hole whose strokes equal its score | Design 1 |

## Still wrong, by cause

Set B's 15 misses were **not** worked on, so its number stays a first run.

- **Strokes heard and then dropped, sometimes without a word** (T2, T12, T21, R21, M21). "Four hybrid 199 to six feet on the green can you believe it" is taken for chatter and nothing is said. This is the most important one left: shot by shot has no score yet, so there is no sum to lean on.
- Putts told by their fate ("first putt was way short, second putt I made") (R9, M9).
- "Chip putt five" with nothing between the words (R31, M31).
- A question where none was needed (T5, T11, T32): the hole was saved right.
- "Nine iron from 130" is kept as where it was played from, not how far it went (R26, T26, M26).

## Status

- **Approved to move forward:** Codex review of `claude/whole-hole`, with Codex's own new holes.
- **Blocked:** testers and live scoring, until that review and a clean phone round by Ben. Publishing to the sandbox needs Ben's go.
- **Deferred:** the list above, as one round together with Codex's findings.
