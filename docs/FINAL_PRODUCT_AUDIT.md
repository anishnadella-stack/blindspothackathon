# Final product audit

Date: 13 Dec 2026. Branch: `feature/final-polish`, merged into `main`. This audit covers the deployed site at https://anishnadella-stack.github.io/blindspothackathon/ and the repository.

## Issues found and what was done

| # | Priority | Issue | Status |
|---|---|---|---|
| 1 | P0 | Pages deploy failed: Pages was not enabled, then the `github-pages` environment allowed only `feature/core-engine` | Fixed by the repo admin (Pages source set to Actions, `main` allowed, default branch set to `main`); re-run verified green |
| 2 | P0 | Refreshing a nested tab under `/blindspothackathon/` | Verified working (hash routing, relative `base`) |
| 3 | P1 | Deleting a single case left its uploaded files in IndexedDB | Fixed: `deleteCaseEverywhere` removes the files; browser-tested 4→2 files |
| 4 | P1 | No full backup; the JSON export left out letters, replies, checker results, reminders and files | Added **Complete Case Backup** (see below) |
| 5 | P1 | Importing a case with an existing id silently overwrote it | Fixed: the family chooses "keep both" (new ids) or "replace" |
| 6 | P1 | The demo investigation event said both "Not yet confirmed" and "Confirmed in writing" | Source changed to "Reported by family", approximate date, and a note that the reply gave no date |
| 7 | P1 | A calculated date could be read as "Confirmed" next to the trigger's status badge | Due dates now carry "Calculated by Lead Duty"; trigger badges read "Event date confirmed/…"; Overview says "(calculated)" |
| 8 | P1 | The word "violation" appeared in user-facing text (HUD request reason, late-completion note, packet) | Replaced with "not a finding that anyone broke a rule" |
| 9 | P1 | The Response Checker offered "Add to my timeline" for a date already on the timeline | Hidden; the finding says "already matches your timeline" |
| 10 | P1 | "We have taken all required steps" was not flagged | Added to general-wording patterns, along with "as required", "handled appropriately", "complied", visual checks and HQS inspections |
| 11 | P1 | Checker findings had no confidence level | Every finding and question status now shows High, Medium or Low confidence, with "Please check this against the reply" |
| 12 | P1 | Relative dates ("next week", "within 30 days") were ignored | Flagged as low-confidence date findings |
| 13 | P1 | Ordinal dates ("5th of November") and semicolon-joined answers were missed | Parser extended |
| 14 | P1 | The checker could only read pasted text or .txt files | **Local PDF text extraction** (pdf.js, bundled, lazy-loaded). Text is shown and editable before checking. Scans are detected and explained (no OCR) |
| 15 | P1 | Follow-ups showed "Waiting for a reply" with no hint that a reply was unchecked | Warning banner with a "Check it now" link |
| 16 | P1 | Resident-notice timing was marked unverified | Verified against 24 CFR 35.125(a) (15 calendar days after the designated party receives the report); now calculated and cited, with both citations |
| 17 | P1 | Uploads accepted any file type | Only PDF and image types are accepted, with a clear message |
| 18 | P1 | On phones, the delete buttons sat at the very top of every case page | Moved to a "Delete data" section on Case facts |
| 19 | P1 | On phones, section tabs were cut off ("Ste…") | Tabs wrap on narrow screens |
| 20 | P1 | Keyboard users landed inside the main content on first load, skipping the skip link | Focus moves to the main content only on later navigation |
| 21 | P2 | Raw ISO dates appeared in engine text ("on 2026-11-13") | Formatted ("November 13, 2026") |
| 22 | P2 | The checker summary opened with a useless sentence count | Removed |
| 23 | P2 | The evidence packet included the blood lead value by default | Now opt-in |
| 24 | P2 | Print output showed sub-tabs and split table rows | Print CSS hides controls, avoids breaking rows and cards, and sets page margins |
| 25 | P2 | Landing page was not clear enough | Rewritten: purpose, who it's for, a four-step "how it works", two primary actions, what it does not do, privacy with a data-loss warning |
| 26 | P2 | Demo not unmistakably fictional | "Fictional demo" banner on every demo page, "Reset demo", "Fictional demo" badge in the case list |

## Complete Case Backup

- **Format:** `lead-duty-complete-backup`, version 1. It contains:
  - the case;
  - every module's data stored beside it (letters, replies, checker results with corrections, question statuses, reminders);
  - optionally, the uploaded files as base64.
- **Validation:** the format and version, a complete case, the module data, every file's base64, and that every file belongs to a document in the case. Damaged or cut-off files get a plain-language reason.
- **Restore:** a new id restores directly. An existing id asks first: **keep both** gives the case, events and documents new ids everywhere, or **replace**. Files that are not restored mark their document as "file not included".
- Old basic JSON exports are still accepted.

## Intentionally left out

- OCR for scanned letters (it would add a large, unreliable dependency).
- Spanish, helper mode, calendar export and notifications (P2; time).
- Accounts, cloud sync, automatic HUD property lookup and photo-based lead detection (privacy and accuracy).

## Legal uncertainties that remain

| Item | What the source says | What Lead Duty does |
|---|---|---|
| §35.1225(e)(2) report to HUD | 5 business days, but the starting event is not clear from the text we reviewed | Shown with citation; **no date** |
| §35.125(b) notice after hazard reduction | 15 calendar days after hazard reduction is completed; not required when clearance is not required | Explained in text; not calculated (no separate event for that notice yet) |
| "Designated party" for vouchers | Not defined in §35.1225 | Text tells the family to check with the housing agency |
| Exemptions (§35.115) | Not reviewed in detail | "Possible exemption" only adds uncertainty; it never blocks |
| Day counting | Calendar days: day after the trigger = day 1; business days skip weekends and observed federal holidays | Documented convention, not confirmed by HUD guidance |
| Legal review | None | The landing page says so |

## Privacy findings

- **No network requests** from the app, verified in Chrome by recording every request during the full journey. The only outside requests came from Chrome itself (accounts.google.com), not from the app.
- **No third-party scripts, analytics or external fonts.** pdf.js is bundled with the app and runs in a local worker; PDFs are never uploaded.
- **localStorage:** cases, the case index, the active case and family data (`leadduty.*`). **IndexedDB:** `leadduty-files`, which holds file contents only.
- **Deletion:** after "Delete all data", no `leadduty.*` keys and no IndexedDB files remain (browser-verified). Deleting one case removes only that case's files and data.
- **Personal data:** no child name or birth date fields anywhere. Every demo person and organization is marked "(fictional)" or "(synthetic)".
- **Browser logs:** the app does not log case content (no `console.log` in `src/`).

## Accessibility findings

- **axe-core (WCAG 2 A and AA rules) on all seven case tabs and three family tools: 0 violations.**
- **Keyboard:** the tab order starts with the skip link (fixed), and focus rings are visible. All controls are native buttons, links, inputs and selects, and radio groups use fieldsets with legends.
- **Layouts checked:** 390 px (phone), 820 px (tablet) and 1280 px (desktop) screenshots were reviewed.
- **Not done:** a manual screen-reader session (NVDA or VoiceOver).

## Test results

- **Automated:** `npm ci`, `npm test` (**89/89**), `npm run build` and `npm run lint` (0 warnings).
- **Manual browser (Chrome via Playwright, production build at the `/blindspothackathon/` base): 22/22 checks passed.** See TESTING.md for the list.

## Deployment

See FINAL_QA_REPORT.md "Final state" for the final commit, the Actions run and live-site verification.

## SaaS redesign (13 Dec 2026, `feature/saas-redesign`)

- **App shell:** a fixed 248 px sidebar with Lucide icons and groups (Case management, Communication, Organization). The bottom of the sidebar has Privacy & security, Settings and Delete case data. A compact top bar shows a breadcrumb, the active case and its rule status, plus a help link. On screens under 900 px the sidebar becomes a slide-in menu.
- **Each tool has its own route:** `#/case/letters`, `/checker`, `/followups`, `/packet`. The old `#/case/family` link redirects to `#/case/letters`.
- **Overview dashboard:**
  - a case status panel with quick actions;
  - four counts, all taken from case data: events, steps completed, open questions, records missing;
  - dates from the rule and recent activity;
  - suggested letters and outstanding items;
  - applicability, and an all-steps table.
- **Status labels:**

  | Label | Meaning |
  |---|---|
  | Completed | Completion recorded |
  | Date calculated | Date worked out from a confirmed starting event |
  | Estimated | Date worked out from an unconfirmed starting event |
  | Awaiting information | Starting event not recorded |
  | Cannot be calculated | No date can be supported |
  | No completion record | Date passed and nothing records the step |

- **Response Checker:** a two-column layout. The original reply stays unchanged on the left; the analysis is on the right.
- **Letters:** the letter editor is styled as a paper document.
- **Timeline:** entries are color-coded by confirmation status (solid green = confirmed, amber = not yet confirmed, dashed gray = date unknown).
- **Design system:**
  - Inter font, bundled (no font CDN);
  - #F8F9FB background, white surfaces, one blue accent, muted status colors;
  - 6–10 px radii and subtle shadows.
- **No domain logic changed.** 89/89 tests pass. In the browser QA, 23/23 checks pass, including mobile menu navigation. axe-core finds 0 WCAG A/AA violations on 11 views, after fixing low-contrast group labels.
