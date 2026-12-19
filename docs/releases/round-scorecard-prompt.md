# Scorecards before a round

Review branch, December 18, 2026

## Starting a round

Select the course and tees, then tap **Start round**. When the account has no matching card or photo, the app offers **Take photo**, **Upload photo**, **Enter numbers manually**, or **Start without a scorecard**. Back to setup restores the course, tees, date, round length and starting hole. The new round and its activity clock begin only when the golfer proceeds. Saving a plan and resuming an existing round bypass this prompt.

Use a blank printed card. Crop out names and handwritten scores. The selected image stays on the device until the golfer chooses an action that sends it.

- **Save photo only & start** saves a compressed JPEG in the existing private scorecards bucket. The course record stores the photo ID and tee name. Use **View scorecard photo** in Round Caddie or Course Library to reopen the image. Retrieval requires a connection.
- **Read printed numbers** is optional when AI is enabled. This action sends the photo to Google for extraction using the existing AI allowance. Verify the tee row, units, pars and yardages, correct any mistakes, and confirm before saving. The app copies verified course data into a blank playing scorecard. Player scores are never filled from this photo.
- **Enter numbers manually** works without AI. A saved photo can also be completed later with **Complete tee card**. Only saved printed numbers support par-based calculations and remaining-yardage estimates.
- **Start without a scorecard** creates no placeholder card. The next new round will offer setup again if the card is still missing.

Matching reviewed cards and photos bypass the prompt on subsequent starts. A different tee can reuse a stored photo, and extracted rows need separate confirmation. A unique typed course name can match after case and whitespace normalization. Select a saved course explicitly if more than one matches.

## Verification

The clean local run passed 420 checks and setup steps across 22 runs, including 148 unit and endpoint tests, 229 browser checks and 43 database checks. Browser testing used headless Chromium with simulated device input. No live accounts or services were used.

Run `npm run test:round-card` with Chrome and the development dependencies installed. The 11 browser cases use synthetic accounts and mocked storage and extraction. They cover cancellation, planned rounds, file input, optional extraction, private storage paths, retained course data after reload, different tees, manual entry, upload failure and retry, late responses and account changes. Shared browser setup explicitly skips the prompt when a test needs a blank round. The course recovery and setup tests also exercise the new wording and decision.

Before releasing, obtain approval for an HTTPS test build. On an iPhone, test camera permission, camera cancellation, library selection, and rotation. Use a synthetic printed card. Check that a second signed-in device can display the private image and course data, and a different account cannot access either. If live extraction is approved, check the readout against the printed values, including a second tee row. A simulated file selection does not establish camera or live-service behavior.

## Release and recovery

No schema, server, permission or billing changes are required. Photo uploads consume existing private storage. Optional extraction consumes the existing AI allowance. Upload and account sync are separate operations. Check account save status before leaving the device. A disrupted sync can leave an uploaded image without its reference on another device.

The previous review revision is `557ddb7`. The production source backup is `backup/pre-local-scoring-2026-12-18` at `efb3752`. With separate approval, the previous site can be restored without clearing stored cards or private images. The older site cannot display the new course photo references. Verify a data backup before any restoration of account data.
