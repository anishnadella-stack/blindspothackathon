# Person 1 build report (core engine and app)

Status as of 13 Dec 2026. This lists only what was actually run and checked.

## Repository status

| Item | Status |
|---|---|
| Local git repo, branch `feature/core-engine` | Done. All work is committed there; nothing is on `main`. |
| Remote `lead-duty-blind-spot-hackathon` on GitHub | **Not pushed.** This build environment has no linked GitHub account: `gh` returned "HTTP 403: No linked GitHub account", and the repo connector reported no linked account. A browser tab being open does not authenticate terminal Git. The team needs to push from a machine with access (see below). |
| `feature/family-tools` (Person 2) | Not available here, so it is **not integrated**. The integration slot (registry, `src/api`, Letters & replies tab) is built and tested with a stub tool. |
| Hosting (GitHub Pages) | Not deployed. The build is static, with `base: './'`. |

### To publish (from a machine with GitHub access)

```bash
git remote add origin https://github.com/<owner>/lead-duty-blind-spot-hackathon.git
git push -u origin feature/core-engine
```

Then open a PR into `main`. Don't force-push. Note for the hackathon's "started after the phrase dropped" rule: all commits here were made after kickoff. The repo history is the evidence, so keep it intact.

## What was built

- **Canonical schema** (`src/domain/types.ts`): case facts, sourced and status-tagged events, documents, and derived analysis types.
- **Rule table** (`src/domain/rules/lshr.ts`): voucher §35.1225, public housing §35.1130 and project-based §35.730. Each rule has a citation, an eCFR link and a `triggerVerified` flag.
- **Eligibility check**: blockers, uncertainties and document clues. Three outcomes, plus "cannot assess".
- **Event-based duty engine** (`analyzeCase`):
  - 6 core obligations plus derived HUD documentation steps;
  - 8 explicit states;
  - conflict, ordering and future-date issues;
  - unknowns, suggested requests and a missing-document checklist.
- **Dates**: calendar and business days with algorithmic observed federal holidays.
- **Storage**: localStorage (cases) and IndexedDB (files); export/import JSON; delete case or all data.
- **Synthetic demo case** in two stages (start and follow-up).
- **UI**:
  - landing page (start, demo, import, privacy);
  - case tabs: Overview, Case facts, Timeline (add, edit, remove events with source and confirmation), Steps & dates (citations, counting notes), Documents (upload or record, categorize, link to events, missing checklist), Letters & replies (Person 2 slot), Case record (print/PDF, JSON export);
  - About & sources page;
  - accessible, responsive and print styles.
- **Integration surface** for Person 2: `src/api/index.ts`, `src/family/registry.ts` and `src/family/tools.ts`.
- **Docs**: README, ARCHITECTURE, DATA_SCHEMA, TESTING, PERSON_2_HANDOFF, and this report.

## Verified

- `npm test`: 50/50 passing (dates, engine, store/validation, UI).
- `npm run build`: strict type-check plus production build succeed.
- `npm run lint` (oxlint): clean.
- The production preview renders all pages at desktop and phone width with no console errors (headless Chrome screenshots).

## Known limits and open questions

These are deliberate; don't claim otherwise in the demo.

- **Unverified rule details, so no dates are calculated:**
  - what starts the 5-business-day HUD report in §35.1225(e)(2);
  - resident-notice timing under §35.125;
  - exemption wording (§35.110/§35.115);
  - who the designated party is for vouchers in practice (PIH 2017-13).
- **Counting convention** (day after the trigger = day 1; observed federal holidays) is a documented assumption, not confirmed HUD guidance.
- **"Confirmed" blood lead level** is undefined in §35.110, so the app asks the family and treats screening or unknown as uncertain.
- **Other-units obligations** (§35.1225(f)) are explained but not calculated.
- **Untested in automation:** file upload in a real browser (IndexedDB), print output and screen-reader use. These need a manual pass before the demo.
- **Not built (by plan):** OCR, a hazard photo classifier, automatic HUD property lookup, calendar export, Spanish and helper mode.
- Not reviewed by a lawyer. State unauthorized-practice-of-law limits were not researched; the product stays informational and the family writes and sends everything.

## Next steps

1. Push `feature/core-engine` (above), and Person 2 branches from it.
2. Do a manual browser pass: upload a PDF and a photo, open them, delete them, and print the record.
3. When `feature/family-tools` is pushed: merge into `feature/core-engine`, run test, build and lint, run QA through the demo flows, then merge to `main` and deploy to Pages.
4. Record the 2-minute video on the demo case, naming others working on the problem (HUD OIG, local health departments, legal aid).
