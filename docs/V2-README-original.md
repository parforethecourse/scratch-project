# The Scratch Project — V1

Measure. Practice. Improve. | The Data Caddy

## 1. Try it before setting up an account
Open `index.html` in a browser. For the most reliable local storage, serve it from a stable HTTPS site (or locally with `python -m http.server 8000`). Some file previews do not run JavaScript or preserve local storage. No libraries or subscriptions are required. The dashboard starts empty. Add a completed round, or start one with no score and open its individual holes. Practice Lab stores one group per club; the My Bag averages are weighted by shot count. Keep separate backups using Settings > Export JSON. No official handicap is calculated.

## 2. Publish for free using GitHub Pages
1. Create a free GitHub account and a new **public** repository named `scratch-project` (free GitHub Pages normally requires a public repository).
2. Upload `index.html` to its root. The SQL and guide are optional; never upload personal backups, passwords, watch tokens, or service-role/secret API keys. The website code is public, but your cloud data is protected by login and row-level security.
3. In repository Settings > Pages, select Deploy from a branch, `main` and `/ (root)`, then Save.
4. Open the URL shown in Pages, typically `https://YOUR-USERNAME.github.io/scratch-project/`. On iPhone, use Safari > Share > Add to Home Screen. Local data from the file preview will not automatically migrate; export and restore if needed.
Official instructions: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

## 3. Optional cloud connection (Supabase)
1. Create a free Supabase account and project. Keep the database password private. Free projects may pause after about a week of low activity, so check the project before a round if it hasn't been used recently.
2. Open SQL Editor, create a new query, paste the entire `setup.sql` file, and run it. The schema uses owner-only reads, revision-checked snapshots and a separate write-only watch token. This SQL has not been run against a live Supabase project; test with disposable data first.
3. In Authentication > Users, add your own email and password and confirm the user. For a private app, disable public sign-ups in Authentication settings. Do not paste the password into chat or source code.
4. Copy the project's HTTPS URL and its **publishable** (or legacy `anon`) API key. Do not use `service_role`, `sb_secret_`, or a database password. Paste the URL and public key into website Settings and save. Sign in with the user from step 3.
5. Click Push local backup to create the first cloud snapshot. On a second device, configure/sign in and Pull cloud backup. Sync is deliberately manual. Push refuses to overwrite a newer cloud revision. Export a local backup before pulling if there are unsaved local changes. The app currently does not merge simultaneous edits automatically. Do not use the same browser for different users without clearing/exporting its local data first. Signing out of the cloud does not clear local data. Session expires or resets on reload; sign in again.
Supabase API key guidance: https://supabase.com/docs/guides/getting-started/api-keys
Free project pausing: https://supabase.com/docs/guides/platform/free-project-pausing

## 4. Apple Watch shortcut (after cloud setup)
In Settings, sign in and choose Generate / rotate watch token. Keep this private; it is a write-only credential and rotating it invalidates the previous one. The site displays the endpoint, publishable key and token. Do not use your Supabase password or service role key.

On your iPhone in Shortcuts, create a shortcut named **Log Golf**. Add these actions (labels may differ by OS):
- Dictate Text (stop listening after pause).
- URL: paste the displayed endpoint ending `/rest/v1/rpc/scratch_submit_note`.
- Get Contents of URL: POST. Headers: `apikey` = your publishable/anon key; `Content-Type` = `application/json`. Request Body: JSON. Add `p_token` (Text) = private token; `p_note` (Text) = Dictated Text magic variable.
- Show Result (optional: display the returned entry ID to confirm successful receipt). Do not announce success if the request fails.
- In the shortcut details, enable Show on Apple Watch if available. Test on iPhone first and then on the watch. Siri can run the shortcut by name, or add it as a watch complication where supported. Internet connection is required. Watch compatibility and this endpoint haven't been live-tested.

Say “Log Golf,” then something like “Round, hole 4, par 4, driver 255, missed right, wedge 115, green hit, two putts.” Or “Range, seven iron, 10 shots, average carry 155, working on tempo.” On the site, sign in and fetch watch notes in The Data Caddy. The notes are stored as text, not automatically scored. Review and enter structured stats; notes can be marked reviewed. The inbox loads the newest 1,000 items per fetch; fetch regularly. No automatic GPS or offline watch retry queue in V1.
Apple guidance: https://support.apple.com/guide/shortcuts/run-shortcuts-with-siri-apd07c25bb38/ios

## 5. SC4 Pro and AI
For now, enter SC4 Pro group averages manually, one record per club, with actual sample size for the supplied averages. Keep carry and total distance distinct. The device's data export/API has not been verified; no direct connection is implemented. If screenshots are available, ChatGPT can help extract visible values. The Data Caddy has a voice-note inbox and local stats; export JSON and attach to ChatGPT with the copied analysis prompt. Automatic free-form parsing, direct ChatGPT plugin connection, structured individual shot distances, multi-club session grouping, and automatic synchronization are future improvements. No paid API or plugin is required to run V1.

## Version 2: voice and practice

Open `index.html`. Voice Log is directly in navigation and on the dashboard. Use your keyboard dictation microphone or the Dictate button where browser speech recognition is supported. Entries are interpreted by a limited local phrase parser, not an AI service. Original words are retained; review flagged entries and use Rounds to correct details. Explicitly say which hole you are on; round shot/club distances may remain raw notes. The round defaults to 18 holes unless you specify 9. Practice club counts replace previous totals unless you say more/additional; each short-game drill is an added set. Say one drill per entry for reliable attribution.

Examples:
- I'm playing Charwood Golf Course from the green tees. I'm on hole one.
- Hole 1, par 4, fairway hit, 2 putts, score 5.
- Starting a range session. I hit 90 balls, 10 drives, 15 nine irons.
- Hit 25 putts from six feet, made 17.
- Chipped 30 balls from 15 yards, 18 within six feet.
- Hit 10 bunker shots, got eight out.
- Finished practicing.

Practice Lab → Import SC4 Pro CSV: choose a CSV, map columns, verify units (yards/mph/rpm/degrees), and attach the file to the matching practice session. The included `sample-launch-monitor.csv` is synthetic test data, NOT an actual Voice Caddie export. Do not import it into your real history. Exact mapped-export duplicates are blocked; overlapping rows within a session are deduplicated by matching measured values and occurrence count, which can also match genuinely identical shots. Do not mix group averages and individual shot rows in one session. Range reps are estimated from the maximum of stated total, club breakdown and imported shot count rather than adding all three. Verify any discrepancy. Direct SC4 Pro sync is not implemented.

Rounds → Scorecard photo: attach a JPEG/PNG image to an existing round; expand it and review manual hole entries. Images are compressed and retained with the local backup. No automatic OCR; browser storage capacity is limited, so export JSON backups regularly. Apple Watch raw dictation requires the existing cloud setup; fetch notes and apply them to the active session in chronological order. Watch integration is not device-tested. Cloud backup remains manual. No paid AI API is required for local features.
