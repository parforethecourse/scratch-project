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
| Set A, fully right on its first run | 44 of 120 (37%) | 80% |
| Wrong strokes or scores saved | A 4, B 0 | 0 |
| Safety set, wrong saves in 34 | 4 | 0 |
| Existing tests | 759 pass | Same cards. Any changed expectation listed with its reason |

Claude wrote both sets, before the build. They are fairer than replayed holes but not independent. Codex's own new holes remain the real check.
