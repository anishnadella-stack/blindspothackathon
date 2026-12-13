# Final QA report

Date: 13 Dec 2026. Scope: the merged application on `integration/final`, then `main`.

## How it was tested

1. **Automated tests:** `npm test`, 76 tests in 7 files:
   - `dates`, `engine` and `store` (core);
   - `family` (letters, checker, store, packet);
   - `scenarios` (A–H below);
   - `ui` and `family-ui` (jsdom flows).
2. **Type-check and production build** (`npm run build`), plus **lint** (`npm run lint`, oxlint).
3. **Real browser:** the production build was served with `vite preview` and driven by Playwright in headless Chrome. Console errors and page errors were captured (none occurred). The journey covered:
   - open the app → load demo;
   - Overview → "Draft this letter" → write draft;
   - Response Checker → check reply → save;
   - Follow-ups → add a reminder → draft a follow-up → save as sent;
   - Evidence packet → Timeline → Overview.

   The same pages were captured at 1280 px and 390 px (phone) and reviewed visually.

## Synthetic scenarios (`tests/scenarios.test.ts` and others)

| Scenario | Expected | Result |
|---|---|---|
| A. Complete information | Supported dates calculated; completions shown; report not listed missing | Pass |
| B. Unknown notification date | No trigger date or deadline; "verification or notification" listed as unknown | Pass |
| C. Verification uncertain | "Cannot be calculated"; no date | Pass |
| D. Conflicting dates | Flagged as a conflict; not silently chosen | Pass (engine); reply-vs-timeline conflicts also flagged by the checker |
| E. Missing report | Listed as missing; no "never created" or violation wording | Pass |
| F. Incomplete reply | Unanswered items "not addressed"; no legal conclusions | Pass |
| G. Personal reminder | Never shown as a rule date; labeled not a legal deadline | Pass |
| H. Multiple cases | No events, documents or family data leak between cases | Pass |

## Bugs found and fixed during QA

- **Checkbox styling:** checkboxes inside form fields were stretched to full width, which broke the follow-up and reminder pickers. Fixed in `index.css`.
- **Checker summary wording:** a reply that only said "inspection" was summarized as "environmental investigation completed". It now says "an inspection (the reply does not say it was an environmental investigation)".
- **Letter wording:** a double parenthesis appeared ("…voucher (tenant-based…))").
- **Repeated questions:** after a follow-up letter, the same question appeared twice as open. Questions are now de-duplicated, with the first-asked date kept.
- **Rule dates in Follow-ups:** the list showed a passed date without its state. It now shows the state badge, e.g. "Date passed, no record of completion".
- **Follow-up letters re-asking known answers:** they asked about verification even when the timeline had a confirmed verification date. Such questions are now unticked by default, with a note.
- **Tool switching:** "Draft a follow-up letter" did nothing when the Letters & replies tab was already open. A tool-switch event fixes it.
- **Duplicate label:** the letter textarea and the letter picker were both labeled "Letter". They are now "Letter text" and "Which letter?".

## Legal, privacy and product-integrity audit

| Requirement | Status |
|---|---|
| Blood test date alone never triggers a deadline | Enforced in the engine; tested |
| Distinct events (report sent, received, verified, investigated, report received, etc.) | 20 event types; tested |
| Unknown triggers explained | `AWAITING_TRIGGER` / `CANNOT_CALCULATE`, with an explanation and next step |
| HUD form numbers are clues only | Tested; UI text says "not proof" |
| Missing documents ≠ noncompliance | Wording on the Documents page, Case record and packet |
| Paint photos ≠ lead | Notice on photo upload; the checker flags paint-condition statements |
| Family-reported vs verified facts distinguishable | Source and confirmation on every event; checker-added events are "not yet confirmed" |
| Communications editable | Subject, recipient, questions and body; UI test |
| No legal representation or medical claims | Disclaimer in the footer, Landing and About; letters say "I am not making a complaint" where relevant |
| No invented citations or obligations | Citations come only from the verified rule table; unverified rules show no date; letters cite only the pathway section |
| Child data minimized | No name or birth date fields anywhere; letters say "my child" |
| Demo uses synthetic data | All demo names end in "(fictional)" or "(synthetic)"; a banner is shown |
| Privacy | No server, analytics or network calls; deleting a case removes its family data too |

A wording search of `src/` for violation, illegal, breach, negligent, liable or noncompliance found these terms only in disclaimers and comments that say the tool does *not* make such findings.

## Remaining limitations

- **Response Checker:** keyword-based and reads plain text only; there is no OCR for PDF or photo replies. All of its readings are editable and labeled as Lead Duty's reading.
- **Rule details not verified, so no date is shown:**
  - when the deadline to report the case to HUD (§35.1225(e)(2)) starts;
  - resident-notice timing (§35.125);
  - exemption wording;
  - the voucher designated party in practice.
- **Day counting:** the convention (day after the trigger = day 1; observed federal holidays) is documented but not confirmed by HUD guidance.
- **Not tested automatically:** file upload in a real browser (IndexedDB), print output, screen readers. The markup follows accessible patterns.
- **Export:** family data is not part of the core JSON export (the packet covers sharing).
- **Review:** no lawyer has reviewed the product.

## Final state

- `main` was created from `integration/final` and pushed. The remote `refs/heads/main` was verified at **`11e3090`**: the code that passed `npm ci`, all 76 tests, build and lint locally.
- This report was then updated in a follow-up commit that changes docs only.
- **GitHub Actions** (`Deploy to GitHub Pages`, run 49129707464) passed `npm ci`, `npm test` and `npm run build` on GitHub's runner. It stopped at `configure-pages` with "Resource not accessible by integration", because Pages is not enabled for the repository yet.
- **To publish the site,** a repo admin needs to:
  1. Open **Settings → Pages** and set **Source: GitHub Actions**.
  2. Re-run the workflow (Actions tab → Deploy to GitHub Pages → Re-run).
  The site will then be at `https://anishnadella-stack.github.io/blindspothackathon/`.
- **Default branch:** it is currently `feature/core-engine`, because that branch was pushed first. A repo admin should set it to `main` (Settings → General → Default branch). This tool cannot change repository settings.
- All branches are preserved: `feature/core-engine`, `feature/family-tools`, `integration/final` and `main`. There were no force-pushes.

## Final audit deployment (13 Dec 2026)

- `feature/final-polish` was merged into `main`, together with the team's README edits on `main` (merged, not overwritten). The result is `main` at **`32686cf`**.
- `npm ci`, all 89 tests, build and lint passed locally. GitHub Actions "Deploy to GitHub Pages" succeeded for `32686cf`.
- The GitHub `github-pages` deployment record shows sha `32686cf…`, state `success`, URL https://anishnadella-stack.github.io/blindspothackathon/.
- The manual browser checks (22/22, listed in TESTING.md) ran on the production build of this code, served locally under `/blindspothackathon/`. This environment's network does not allow loading github.io in a browser, so the team should open the live site once to confirm it.
- The commit that adds this section changes docs only.
