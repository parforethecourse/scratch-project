# Apple Watch / Siri setup

## Recommended: one Round Caddie shortcut

Use one Shortcut named **Round Caddie** for both questions and logging; do not create separate advice/logging shortcuts. The same endpoint recognizes the intent. Assign it to a Watch complication or supported Watch action button, and optionally an iPhone shortcut button. Tap once, dictate, and pause to submit. A later tap starts the next interaction.

1. Dictate Text.
2. Generate one UUID per utterance; reuse it on a retry.
3. Optional: Get Current Location if the device provides permission, real accuracy in meters and capture time in Unix milliseconds. Never insert placeholder coordinates or accuracy.
4. POST to https://fotkvsygsikspergigix.supabase.co/functions/v1/watch-caddy with headers Content-Type: application/json and x-device-token: your private Watch token from website Settings.
5. JSON fields: requestId = UUID, transcript = Dictated Text, context = dictionary with hole/courseId/competition and optional location.
6. On a successful HTTP response, extract message and Speak Text / Show Result. On failure, report the failure and keep the same UUID for retry.
7. Enable Show on Apple Watch and test the assigned complication on your hardware.

Examples: “What club for 145 yards?” and then, on the next tap, “Hole one, score five, two putts.” The endpoint reads your last pushed website backup for active course/hole, bag and measured trends. Explicit context supplied by the Shortcut overrides the snapshot hole. Watch logging stores the original utterance for website review; it does not yet apply scores or update active-round context automatically. Review/import chronologically on the website and push the new snapshot before relying on it for subsequent Watch context.

Personalized comparisons require configured bag equipment and at least 20 recent measured full shots per club across 3 dates within 180 days, with carry SD no more than 25% of mean. This is a cautious product gate, not an accuracy guarantee. Missing geometry, stale GPS and insufficient club data produce an unavailable answer. Competition defaults to distances/logging only.

Phone: use Voice Log → Round Caddie. Tap to talk submits after a pause where browser speech recognition is supported; another tap stops capture. Unsupported browsers use keyboard dictation and Log entry. Questions and score/shot drafts appear on the same screen. Review record changes before saving. No continuous background listening or wake word is implemented.

The older setup descriptions below are retained for compatibility with existing shortcuts.


Status: server code and mocked endpoint tests prepared. No signed `.shortcut` artifact is supplied, and no physical watch test has occurred. Apple supports Watch-compatible Shortcuts, but actions, GPS source, authentication, phone dependence and speech must be checked on the actual device.

## Initial reliable logging

After migrations and website sign-in, Settings → Generate / rotate watch token displays the public API key, private scoped token and retry-safe RPC endpoint. The token is write-only at the RPC, stored hashed on the server, expires after 90 days and can be revoked. Never use a Gemini secret, database password, service-role key or user password in a Shortcut.

Create a Shortcut named **Log Golf** on the iPhone:

1. Dictate Text (pause to finish).
2. Generate a UUID once for this entry. Keep the same UUID if retrying this same entry; generating a new UUID on retry defeats duplicate prevention.
3. POST to the displayed endpoint ending `/rest/v1/rpc/scratch_submit_note_v2`.
4. Headers: `apikey` = publishable/anon key; `Content-Type` = `application/json`.
5. JSON: `p_token` = private Watch token; `p_note` = Dictated Text; `p_request_id` = UUID; `p_context` = optional dictionary of course/hole/location metadata.
6. Inspect success/error. Speak/display the returned **message** only after a successful response. Failure means no success is confirmed. Keep the same request ID for retry.
7. Enable Show on Apple Watch if supported; test on iPhone and watch, then assign a Siri name/complication.

This saves original dictation into the inbox. Fetch notes in the website, apply them in chronological order to the intended active session, review the draft, then save. It does not automatically score the round. Context metadata is retained, but automatic context reconciliation is still pending.

## Caddie questions with spoken distances

After deploying **watch-caddy**, the same Round Caddie shortcut can POST to:

`https://PROJECT.supabase.co/functions/v1/watch-caddy`

Headers: `Content-Type: application/json`; `x-device-token: PRIVATE_WATCH_TOKEN`. No service-role credential is ever used by the device.

JSON body:

```json
{
  "requestId": "ONE-UUID-PER-ENTRY-REUSED-ON-RETRY",
  "transcript": "How far to the bunker?",
  "context": {
    "courseId": "YOUR-REVIEWED-COURSE-ID",
    "hole": 5,
    "competition": true,
    "location": {
      "longitude": 0,
      "latitude": 0,
      "accuracy": 5,
      "timestamp": 0
    }
  }
}
```

The coordinates/timestamp above are placeholders, not Charwood or usable GPS input. Populate longitude/latitude from an actual permitted location action; timestamp must be Unix **milliseconds** at capture, accuracy in **meters**. If the Watch action does not expose trustworthy accuracy/timestamp, report that limitation rather than inserting a constant. A location older than 60 seconds or worse than 30 m is rejected for yardages. Missing mapped geometry returns an explicit unavailable message.

Read and speak the returned `message`. Do not speak the whole JSON object or announce success on HTTP/network failure. The endpoint reads only this token owner's most recently pushed cloud snapshot and returns a narrow answer, not the private snapshot. Push reviewed courses and updated club data before a round. Questions also enter the inbox with retry-safe response storage.

The handler calculates green and hazard distances locally from coordinates. Hazard edges are along the line to the mapped green center, not a claimed safe path. Club carry comparisons require an explicit `competition:false` and the shared 20-shot / 3-date readiness baseline; competition defaults to true. Tree clearance and detailed dogleg strategy remain unverified/unimplemented. This is not a certified competition-compliance tool.

## Hardware acceptance

Test dictation, Siri activation, complication launch, permission denial, GPS age/accuracy, phone-independent connectivity, spoken reply, expired/revoked token, repeated request ID and intermittent network. Offline queue persistence has not been built; don't promise automatic offline delivery. A user or developer must test these on the actual watch before marking integration complete.

Reference: https://support.apple.com/en-ca/guide/shortcuts/apd5888b0858/ios
