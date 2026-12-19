# The Scratch Project

Follow the [ACM/IEEE-CS Software Engineering Code of Ethics and Professional Practice, version 5.2](https://www.acm.org/code-of-ethics/software-engineering-code). Apply all eight principles to project decisions. Protect the public and users, serve the client responsibly, maintain product quality, exercise independent judgment, manage risk, communicate honestly, support colleagues and keep learning.

## Authorization and releases

- **Ask the project owner for explicit approval before each deployment.** State the target environment, exact revision, changes, test results, remaining risks, cost and rollback plan. Wait for a clear yes covering that release. A request to build, review, test or prepare for release does not authorize deployment.
- Work on a separate review branch. In this repository pushes and merges to `main` publish GitHub Pages. A manual Pages workflow can also deploy. Treat those actions, preview or staging publication, and Supabase function releases as deployments. Do not enable automatic merging to work around approval.
- Verify a rollback point before changing production. Record the previous revision. A Git backup covers source code only. For data changes, separately verify a recoverable backup and a restoration plan. Obtain explicit approval before destructive operations or production schema changes.
- Keep the zero-cost operating target. Explain the tradeoffs and obtain approval before adding costs, paid APIs, billing, or new financial commitments.
- After an authorized release, verify the deployed revision and affected workflows. Report failures promptly. Ask before deploying a rollback unless the owner already approved that recovery action.

## Data and testing

- Use synthetic accounts and disposable local data for tests. Keep account boundaries, row-level security, revision checks, undo and historical records intact. Keep secrets and private transcripts, photos, location data and exports out of source control, diagnostics and test fixtures.
- Keep round scoring, stroke interpretation and practice logging deterministic. Unknown phrases need clarification. AI may assist with summaries and caddie recommendations. Never apply a model-generated score or infer an unstated result. Keep distance estimates, GPS totals, reported totals and measured carry distinct.
- Shot GPS is experimental, optional and off by default. Keep coordinates in memory only, respect permission denial and preserve logging without location. Do not present a simulated test as proof of outdoor accuracy.
- Review the actual diff, exercise the changed workflow and run regression tests. Start with `npm test` and the relevant browser and database suites. Test normal use, error recovery, account isolation and mobile layout. Verify that tests reflect the agreed behavior. Investigate failures and explain test changes. Never suppress a failure to qualify a build.
- Maintain release notes, architecture decisions, known limitations, and reproducible validation steps. Distinguish local, simulated, physical-device and live-service evidence. Identify defects and uncertainty candidly, challenge risky proposals with reasons, and propose practical alternatives. A passing suite alone does not establish release readiness.
