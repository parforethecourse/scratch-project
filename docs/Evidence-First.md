# Evidence first: the score may check a hole, never create one

2026-12-23 · branch `claude/evidence-first`, from `claude/whole-hole` @ acb97da · answers [QA-012](QA-012.md)

## Reproduced

All 27 wrong saves in QA-012's 85 sequences, with the same cards. Its follow-ups C1, C2 and C5 add three more of the same kind.

## Root causes

1. **The sum could supply its own evidence.** A count or number nothing explained was tried as putts or as the score, and a matching sum was taken for proof. The number's own noun ("two beers", "cart 4", "my handicap is 4") was never asked. (13 of 27)
2. **Words that change a report did not reach all of it.** A plan, a wish, another person, another day, another hole or "don't save that" was read next to the words beside it only. (14 of 27)
3. **The same words reached too far when they were about something else.** "Could be worse", "should have taken less", "not my best drive I hit driver", "we waited four minutes" cancelled finished strokes, in silence. (QA-012's lost actions, and most "other misses")

2 and 3 are one question: **what does this word govern?** The engine answered it by distance and sentence, not by direction and grammar.

## Design

1. **Evidence before arithmetic.** A number belongs to the noun or predicate beside it. It is a score only if it stands alone, or is said of the hole ("that's a four", "made four"). A count is strokes only if its noun is a stroke. The sum may pick between readings that the words already support and may refuse a hole. It adds no action, detail or score.
2. **"Par four" with nothing else is a description or a score.** Nobody can tell, so it is read back.
3. **A qualifier governs forward, and back only through a pointer.** A plan, wish or infinitive covers what follows until a new "I hit". What came before it stands. A closing "that was his", "don't save that", "no wait" points back, so it covers the whole report.
4. **Nothing heard is dropped in silence.** When a club with its distance was said, was not a plan or someone else's, and is not on the card, the app says so.

## Target, set before building

`tests/voice-engine/frozen/adversarial.txt` (80 trick lines) and `c.txt` (40 holes with side remarks, three tellings) were written and measured before any engine change. Only their totals were looked at. Each is run once when the build is finished.

| | acb97da | Target |
|---|---|---|
| Own trick lines, wrong saves | 42 of 80 | 0 |
| Set C, fully right | 36 of 120 (30%) | 80% |
| Set C, wrong saves | 3 | 0 |
| QA-012 sequences, wrong saves | 30 of 94 | 0 |
| QA-012 holes, fully right | 109 of 120 | not lower, 0 lost in silence |
| Sets A, B, QA-010, model | 112, 105, 122, 110 | 0 wrong saves. Losses only where the sum was the only evidence |

## Results

First runs are the honest numbers: new wording, one run, engine frozen. After a first run the misses were fixed by cause, so those sets are now regression tests and no longer blind.

| New wording, one run | Fully right | Wrong saves |
|---|---|---|
| Trick lines 1 (`adversarial.txt`) | 78 of 80 | **0** |
| Holes C, side remarks | 92 of 120 (77%) | **5** |
| Holes D, side remarks, after fixing C | 68 of 75 (91%) | **0** |
| Trick lines 2 (`adversarial2.txt`), after fixing 1 | 40 of 47 | **5** |
| Trick lines 3 (`adversarial3.txt`), after fixing 2 | 26 of 33 | **6** |

**The target of 0 wrong saves on new wording was not met.** Set C missed both of its targets. The trick lines are written to deceive and are not normal golf talk, but rounds 2 and 3 still saved something wrong on about one line in seven (11 of 80). In set 3, three lines had been labelled with the wrong expected card (they told no putts). The labels were corrected after the run, and the row above counts them as right.

Causes behind the later misses:

- **C:** a chip-out with a pitching wedge was stored as a chip; "finally hit one" after a told shot became a stroke.
- **Trick 2:** a lead that says something *is* ("the way to play it is ...") or hands it to someone ("give Dave ...") was not treated as unclear.
- **Trick 3:** the same defect as QA-012 in another place. The engine already doubted talk after a score, but a matching sum switched that doubt off. "Par I was talking about Mike" was saved because it added up. Now a statement after the score that may be about the report is read back, whatever the sum says.

Now, on wording the engine has been fixed against:

| | acb97da | Now | Wrong saves now |
|---|---|---|---|
| QA-012 sequences right | 64 of 94 | 93 of 94 (C2 is held with a question) | 0 (was 30) |
| QA-012 holes | 109 of 120 | 120 of 120 | 0 |
| Trick lines 1, 2, 3 | | 80 of 80, 47 of 47, 32 of 33 | 0 |
| Set C, D | 36 of 120, not run | 111 of 120, 72 of 75 | 0 |
| Set A, B | 112, 105 of 120 | 106, 106 of 120 | 0 |
| QA-010, model | 122 of 126, 110 of 120 | 123, 108 | 0 |

906 engine tests and 204 app tests pass. `demo.html` runs in Chrome with no errors. Ben's 23 December log asks 1 question. No phone test was done.

## Expectations changed on purpose

- Floors for sets A and model went down (112 to 106, 110 to 108). Those holes had only the sum as evidence ("two jabs", "par four"), so they are now asked about.
- The test that "two jabs" counts as two putts because the sum fits was removed. It asserted the defect.
- One safety line, "driver 250 seven iron two putts par would have been nice", now keeps the strokes and saves no score.

## Still open

- Talk after strokes with **no score yet** is not read back. "Two putts, I was talking about Mike" can store the putts. Asking there would question many ordinary shot-by-shot turns. It stays on the card, is spoken in the receipt, and can be undone.
- "Double, no, just a bogey six" keeps the strokes but asks nothing about the score.
- "Never in doubt three", "I could cry six" and "easy four" are read back.
- QA-010's detail misses (pulled or faded before a club, "a dozen feet").

## Verdict

- **Approved to move forward:** Codex re-review of this branch.
- **Blocked:** testers, live scoring and the sandbox, until probes written by someone else show 0 wrong saves.
- **Deferred:** the detail misses above (P2).

If new probes again find wrong saves of this class, stop patching. The next step would be to read back every score that comes with words the engine cannot place, and to measure what that costs in questions.
