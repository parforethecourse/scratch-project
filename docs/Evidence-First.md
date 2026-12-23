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
