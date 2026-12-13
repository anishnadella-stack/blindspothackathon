# Architecture

## Stack

- **Build:** Vite 8, React 19, TypeScript 7 (strict, `erasableSyntaxOnly`, so no enums).
- **Tests:** Vitest 5, Testing Library and jsdom.
- **Storage:** case JSON in `localStorage`; uploaded files in IndexedDB.
- **Routing:** hash router (`#/case/<tab>`), so the static build works on GitHub Pages without rewrites.
- **Backend:** none. No network calls are made by the app.

## Layout

```
src/
  domain/              pure logic, no React; unit-tested
    types.ts           canonical schema (LeadCase) + derived types (CaseAnalysis)
    dates.ts           ISO dates, calendar/business-day math, observed federal holidays
    eventCatalog.ts    plain-language label/help/where-to-find for every event type
    rules/lshr.ts      rule table: pathways, CORE_RULES, citations, verification flags
    eligibility.ts     does the rule possibly apply? (blockers / uncertainties / clues)
    engine.ts          analyzeCase(): obligations, issues, unknowns, requests, missing docs
    caseFactory.ts     ids, empty case, event/document constructors
    validation.ts      input validation, import parsing
    caseStore.ts       localStorage persistence + subscribe/notify
    fileStore.ts       IndexedDB file blobs
    demo.ts            synthetic demo case (two stages)
  api/index.ts         the ONLY import surface for family tools (Person 2)
  family/registry.ts   registerFamilyTool / getFamilyTools
  family/tools.ts      Person 2 adds one import line per tool here
  ui/                  React: hooks, labels, shared components, pages
  App.tsx              shell, nav, delete controls
tests/                 domain, store and UI tests
```

## Data flow

1. UI writes facts and events through `caseStore` (`updateCase`, `addEvent`, ...). Every write saves to localStorage and notifies subscribers.
2. `useActiveCase()` re-reads the case on each notification.
3. `useCaseAnalysis(case)` calls `analyzeCase(case, today)`. This is a pure function, and the output is never stored, so it always matches the current rules and current date.
4. Pages render the case plus analysis. Family tools receive the same `{ leadCase, analysis }`.

## Engine design rules (enforced by tests)

- **Event-based.** Every deadline is computed from a recorded trigger *event* with a date. The blood test date is never a trigger.
- **A family report does not start the 15-day clock.** It creates a duty to verify ("immediately"; no day count, so no date). The 15-day period starts at `VERIFICATION_OCCURRED` or `NOTIFICATION_BY_PROVIDER_OR_HEALTH_DEPT`.
- **Trigger resolution:**
  - If several events of the trigger type exist, use the earliest confirmed date, then the earliest claimed date, then an undated event.
  - Conflicting dates are flagged as an issue.
- **Confirmation status:**
  - A claimed (unconfirmed) trigger date gives a date labeled *estimate*.
  - An undated trigger gives `CANNOT_CALCULATE`.
  - Rules whose trigger was not verified in the rule text (`REPORT_TO_HUD`, `RESIDENT_NOTICE`) never produce a date.
- **No violation findings.** A passed date with no completion event is `DEADLINE_PASSED_NO_RECORD` and says a missing record does not prove the step did not happen. A late completion is described neutrally.
- **Eligibility gates everything.** If the rule is `unlikely` or `cannot_assess`, obligations are `NOT_ESTABLISHED` with no dates.
- **Counting:**
  - Calendar days: day after the trigger = day 1.
  - Business days skip weekends and observed federal holidays (computed, not hard-coded).
  - Both conventions are shown to the user.
- **Units:** µmol/L is never converted; it makes eligibility uncertain instead.
- **HUD form numbers** are clues only and never set the pathway.

## Accessibility and responsiveness

- Labeled form controls, fieldsets for radio groups, `aria-current` on tabs, a skip link, focus moved to `<main>` on navigation and visible focus rings.
- 44 px touch targets on primary controls.
- Single-column layout under 640 px; print stylesheet for the case record.

## Not built (by decision)

These are out of scope: OCR, a hazard photo classifier, automatic HUD property lookup, calendar export, Spanish and multi-user mode. See the build report.

## Added in the final audit

- `src/domain/backup.ts`: complete backup and restore, with collision-safe id remapping.
- `src/domain/deletion.ts`: deletes a case and its IndexedDB files; also handles demo reset.
- `src/family/pdfText.ts`: pdf.js text extraction. It is lazy-loaded, so the main bundle is unaffected, and runs in a local worker with no network.
- **Resident notice:** `RESIDENT_NOTICE` is now a verified rule, 15 calendar days after the investigation report is received, per 24 CFR 35.125(a). Rules can carry a `timingSource` citation.
