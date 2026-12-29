# AirPods and phone-in-the-bag test (Dec 29)

Branch `duet/airpods-test`, made from `duet/round-day` at 911b60e. None of this is on `duet/round-day`. Not published. Ben decides.

## Status

**The test page is ready. Whether it works is not known.** I cannot test AirPods or an iPhone here, so nothing below is reported as working.

- Page: `web/engine/airpods-test.html` (commit 3de0e67). It loads only `listen.js`, the sandbox's own speech code. It does not
  load the engine or the store, so it cannot touch a saved round, and it has no network calls of its own.
- Test: `tests/voice-engine/airpods-test-page.test.cjs` runs the page in Node with a stand-in phone. It checks the page's own
  logic (click, listen, click, stop, tones, the log, deleting recordings), not what an iPhone does.

What the page does: Start (asks for the mic once and closes it again, keeps the screen on, starts a very quiet loop, sets up the
headphone controls), Way A (the sandbox's speech recognition) and Way B (record and play back, no transcribing), on-screen
click for testing without AirPods, tones for listening, stopped and error, a dark bag screen with every button locked (hold 2
seconds to leave), a large log with times, and Copy log. The mic is on only between clicks. Recordings stay in the page and are
deleted by End test. Two settings to try if the defaults fail: Audio session (leave as is, play-and-record, playback) and Quiet loop (on or off).

## What the documentation confirms

| Question | What I found | Source |
| --- | --- | --- |
| Can a page keep the screen on? | Yes. The Screen Wake Lock API works in Safari, and in Home Screen web apps since iOS 18.4. | [WebKit bug 254545](https://bugs.webkit.org/show_bug.cgi?id=254545), [MDN](https://developer.mozilla.org/docs/Web/API/Screen_Wake_Lock_API) |
| What happens when the page is hidden? | The wake lock is released, and in the other developer's test the mic track went silent ("mute") and audio was "interrupted". WebRTC and Web Audio are reported as suspended when the screen locks; no Apple answer. | [caasi/dong3 #116](https://github.com/caasi/dong3/issues/116), [Apple forums 774239](https://developer.apple.com/forums/thread/774239) |
| Which headphone actions can a page listen for? | play, pause, stop, next and previous track, seek, togglemicrophone, hangup and others. | [MDN setActionHandler](https://developer.mozilla.org/en-US/docs/Web/API/MediaSession/setActionHandler) |
| Does the page need audio playing for those? | Developer reports say iOS sends the controls to the page that is "Now Playing", and handlers set before its audio plays are ignored. Not in Apple's documentation. So the page plays a quiet loop and sets the handlers after it starts. | [Andy Yeung's write-up](https://amsyn.org/articles/iphone-music-pwa-lock-screen-playback) |
| How does the mic change audio on iPhone? | Opening the mic moves Safari to "play-and-record"; `navigator.audioSession.type` exists from iOS 17. One developer's report, not Apple's documentation. | [Sam Eddy](https://samueleddy.com/writing/ios-safari-audio-sessions/), [MDN audioSession](https://developer.mozilla.org/docs/Web/API/Navigator/audioSession) |
| Does speech recognition need a tap to start? | A developer guide says to start it from a user gesture; not confirmed by Apple. | [technetexperts](https://www.technetexperts.com/ios-safari-speechrecognition-not-working/) |

None of these says what happens to an AirPods click once the mic is on, or whether a click counts as the tap iPhone needs before
it opens the mic. The other developer's test (#116) did not test headphone buttons or Safari at all.

## What only Ben's iPhone can answer

1. Does an AirPods click reach the page at all (the log shows "CLICK received: play" or "pause")?
2. Does the second click still arrive while the mic is on? AirPods may switch to their call mode when the mic opens, and that could change what a click sends.
3. Does a click open the mic (Way A: "speech recognition started"; Way B: "mic stream open"), or does it fail as not started by a tap?
4. Does any of it still work in the bag, with the screen locked, and after a call or music?
5. Is the quiet loop silent enough, and does it stop when the test ends?

The test sheet at the top of the page covers these in about 5 minutes. The log answers them line by line.

## If it works on his phone (later, not tonight)

Connect it to the voice engine with Ben's rules: each click-to-click recording is one memo, like Speak and Done; nothing is lost
in silence (if no words are heard, the error tone plays and the recording is kept to replay at the bag); questions wait for him at
the bag and never hold up the next shot. The "kept aside" shot on `duet/round-day` already works this way for the hole question.

## If it does not work

I'll say so plainly and write the one-page comparison Ben asked for (a small iPhone app against an Apple Watch app: what each
needs, cost, time, how much of `web/engine/` can be reused), without starting either. That page waits for his log.
