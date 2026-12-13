# Testing

```bash
npm test          # vitest run: all suites
npm run build     # tsc -b (strict type-check) + vite build
npm run lint      # oxlint
```

Last verified run: **89 tests in 8 files, all passing** (including `tests/backup.test.ts` for backup, restore, corruption, duplicate ids, attachments and deletion); build and lint are clean. Family-tool tests are described in PERSON_2_BUILD_REPORT.md, and the integration scenarios A–H are in `tests/scenarios.test.ts` (see FINAL_QA_REPORT.md).

All engine tests pass an explicit `asOf` date, so results do not depend on the day they run. The demo case is built relative to that date.

## Required synthetic scenarios → tests

| Scenario (from the engineering brief) | Test(s) in `tests/engine.test.ts` |
|---|---|
| Complete case | `handles the multi-event demo follow-up case end to end`; `calculates the 15-day deadline only from a confirmed verification date`; `records completion…` |
| Unknown notification date | `cannot calculate when the trigger event has no date`; `lists the verification date as unknown when missing` |
| Missing verification | `a family report creates a verification duty but does not start the 15-day clock`; `demo start stage shows the 15-day period as awaiting verification` |
| Conflicting dates | `flags conflicting dates for the same event`; `prefers a confirmed date over an earlier claimed date`; `flags events dated before the blood sample and report received before sent` |
| Missing inspection report | `suggests results and repair records when an investigation has no report on file`; `does not list the investigation report as missing once uploaded` |
| Unclear applicability | `cannot assess without a housing pathway`; `treats a screening result as uncertain`; `does not convert umol/L`; `flags a form number that does not match…`; `treats a HUD form number as a clue, never as proof` |
| Multiple events / follow-ups | `handles the multi-event demo follow-up case end to end`; `starts the 30-day hazard reduction period only from the report-received date`; `derives HUD documentation 10 business days after…` |

## Integrity rules → tests

| Rule | Test |
|---|---|
| Blood test date never triggers a deadline | `never starts the 15-day clock from the blood test date alone` |
| Family report does not start the 15-day clock | `a family report creates a verification duty…` |
| Unverified date shown as estimate, not confirmed | `labels a deadline from a claimed date as an estimate` |
| No violation language | `reports a passed date as "no record of completion"…` (asserts no "violat" and includes "does not prove"); `records completion and notes a late completion without declaring a violation` |
| Unverified rules produce no date | `never calculates a date for rules whose trigger was not verified` |
| Below the threshold, no dates | `is unlikely below the 3.5 threshold and produces no deadlines` |

## Other suites

- `tests/dates.test.ts`:
  - strict ISO validation;
  - month and year rollover;
  - observed holidays (July 4, 2026 observed Friday July 3; Jan 1, 2028 observed Dec 31, 2027);
  - business days across Christmas and weekends.
- `tests/store.test.ts`:
  - persistence and the active case;
  - two-way event/document links, including cleanup on remove;
  - subscribe/notify;
  - export/import round trip and rejection of malformed imports;
  - event and blood lead validation.
- `tests/ui.test.tsx` (jsdom):
  - landing and disclaimers;
  - loading the demo;
  - "Waiting for starting event" in the start stage;
  - adding a confirmed verification makes "Date calculated" appear;
  - a future date is rejected;
  - registered family tools render in the Letters tab;
  - the printable record shows the missing-records checklist.

## Manual checks done

- Production build served with `vite preview` and screenshotted in headless Chrome at 1280×900 and 390×844 on all seven case tabs. No console errors.
- Layout checked: tabs scroll horizontally on phones, timeline and definition lists go to a single column, and print hides navigation.

## Not covered by automated tests

- IndexedDB file upload, open and delete. jsdom has no IndexedDB. Upload needs a manual check in a real browser.
- Print output. Checked by CSS only; needs a manual print preview.
- Screen-reader pass. Markup follows labeled-control and landmark patterns but has not been tested with NVDA or VoiceOver.


## Manual browser tests (final audit)

These were run in a real Chrome browser driven by Playwright, against the production build served under `/blindspothackathon/`. The script is `scripts/browser-qa.py`. **These are not unit tests:** they upload real files, read real IndexedDB, print real PDFs and press real keys.

| Check | Result |
|---|---|
| Demo loads; refreshing a nested tab (`#/case/deadlines`) works | Pass |
| PDF and PNG upload, categorized, linked to an event, still there after refresh (IndexedDB) | Pass |
| `.exe` rejected; a 16 MB PDF rejected | Pass |
| Response Checker reads a real PDF reply locally; finds the brush-off phrase, confidence levels and a date conflict with the timeline | Pass |
| Print to PDF of the case record (3 pages) and evidence packet (4 pages); pages rendered and reviewed | Pass |
| Complete backup downloaded with 2 files and family data | Pass |
| A second case shows none of the first case's documents | Pass |
| "Delete all data" leaves no `leadduty.*` keys and no IndexedDB files | Pass |
| Restore brings back the case, files and letters; restoring again asks before overwriting; "keep both" gives 2 cases | Pass |
| Deleting one case removes only its files (4 → 2) | Pass |
| Keyboard: first Tab goes to "Skip to content", then the header, then "Start a case" | Pass (after fix) |
| axe-core WCAG A/AA on 10 views: 0 violations | Pass |
| No requests from the app to any outside host; no console errors | Pass |

Still manual-only and **not done**: a screen-reader session, and printing from Safari and Firefox.
