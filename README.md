# Lead Duty

**Live app:** https://anishnadella-stack.github.io/blindspothackathon/

**Blind Spot Hackathon: "After the headlines"**

When a child under 6 in HUD-assisted housing has an elevated blood lead level, the Lead Safe Housing Rule (24 CFR part 35) requires a chain of steps. These are an environmental investigation within 15 days of notification, hazard reduction within 30 days of the report, and reporting to the health department and HUD. Audits by the HUD Inspector General in 2025–2026 found these steps are often not tracked. One example: 172 cases in New York that HUD had not known about. Families are the only party present for every step, but they have no way to see which steps should have happened, or when.

Lead Duty is a free, private, browser-only tool for those families.

- **Case and timeline:** each event is recorded with its own date and source, and marked as confirmed or not.
- **Steps & dates:**
  - shows which rule steps may apply for the family's housing program (voucher, public housing or project-based);
  - calculates a date **only** when the event that starts it is on record, and labels estimates;
  - explains every unknown.
- **Letters:** drafts editable, factual letters from the case facts, with placeholders for anything missing. It never accuses anyone.
- **Response Checker:** reads a reply from the agency or owner. It shows:
  - which questions it seems to answer;
  - the dates and promises it contains;
  - vague wording such as "an inspection was done, the unit is fine";
  - dates that don't match the timeline.
  Quotes are kept separate from the tool's interpretation, and the family can correct anything.
- **Follow-ups:** open questions, personal reminders (clearly labeled as not legal deadlines) and rule dates, each shown separately.
- **Evidence packet and case record:** a printable summary to share with legal aid or a case worker.
- **Complete case backup:** one file with everything, including uploaded files, that can be restored on this or another device. Without a backup, clearing browser data loses the case.
- **PDF replies:** the Response Checker reads a PDF's text in the browser, so nothing is uploaded, and shows it to the family to correct before checking.

It is not a lawyer, a medical provider or a government agency, and it does not decide that anyone broke the law.

## Run it

```bash
npm install
npm run dev      # local dev server
npm test         # 89 unit, scenario, backup and UI tests (Vitest, jsdom)
npm run build    # type-check + static build into dist/
npm run lint     # oxlint
```

The build is a static site (`base: './'`), so it can be hosted on GitHub Pages or any static host. There is no backend.

Pushing to `main` deploys the site to GitHub Pages (`.github/workflows/pages.yml`).

## Demo walkthrough (about 2 minutes)

The demo case, "Maria", is entirely made up: the people, agencies, documents and dates are fictional. Dates are set relative to today.

1. On the start page, choose **Explore the demo case**.
2. **Overview:** the rule likely applies; the 15-day period started at verification, not at the blood test or the family's letter.
3. **Timeline:** each event has a source and a confirmation status. The "inspection" is marked as not yet confirmed.
4. **Steps & dates:** citations, counting rules, and "date passed, no record of completion" (never "violation").
5. **Letters & replies → Response Checker:** check the agency's reply. It finds:
   - 1 question not addressed and 2 partly answered;
   - "inspection" is not necessarily an environmental investigation;
   - "the unit is fine" doesn't say what was tested;
   - a report was promised with no date.
   Then save.
6. **Follow-ups:** add a personal reminder, then **Draft a follow-up letter**. Edit it and save it as sent.
7. **Evidence packet:** print or download everything for a legal aid office.

**Demo: just starting** shows the first step: drafting the report letter that asks the agency to verify the result.

## Project docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): structure, data flow, design rules
- [docs/DATA_SCHEMA.md](docs/DATA_SCHEMA.md): canonical case schema and derived analysis
- [docs/TESTING.md](docs/TESTING.md): what is tested and how
- [docs/PERSON_2_HANDOFF.md](docs/PERSON_2_HANDOFF.md): how family tools plug in
- [docs/PERSON_1_BUILD_REPORT.md](docs/PERSON_1_BUILD_REPORT.md) and [docs/PERSON_2_BUILD_REPORT.md](docs/PERSON_2_BUILD_REPORT.md): what each part contains
- [docs/INTEGRATION_REPORT.md](docs/INTEGRATION_REPORT.md), [docs/FINAL_QA_REPORT.md](docs/FINAL_QA_REPORT.md) and [docs/FINAL_PRODUCT_AUDIT.md](docs/FINAL_PRODUCT_AUDIT.md): merge, tests, scenarios, audit, limits

## Privacy

There are no accounts, no server and no analytics. Case data is stored in `localStorage`, and uploaded files in IndexedDB, on the user's device only. The app never asks for the child's name or birth date. "Delete all data" clears both stores.

## AI tools used

Claude (Anthropic) was used for:

- regulatory research and checking (24 CFR 35 read on eCFR; HUD OIG reports);
- architecture;
- writing the code, tests and docs for both workstreams (core engine and family tools);
- integration and QA.

Product direction and decisions came from the team. Every rule citation in `src/domain/rules/lshr.ts` was checked against the eCFR text, and rules that could not be verified are marked `triggerVerified: false` and never produce a date.

## License

MIT (add a LICENSE file before submission if the team agrees).
