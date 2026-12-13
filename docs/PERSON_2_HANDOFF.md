# Person 2 handoff: family tools

You own the **family-facing tools**:

1. Letters (initial report and verification request, plus follow-up requests). Every letter must be editable.
2. Response Checker (compares a reply the family received against what the rule requires and what is on record).
3. Follow-up tracking.
4. Evidence packet export (extends the core case record).

The core app (Person 1) owns the schema, rules engine, storage, navigation and case pages.

## Branch and files

- Work on **`feature/family-tools`**, branched from `feature/core-engine`. Never commit to `main`.
- Put your code in **`src/family/<your-folder>/`** (for example `src/family/letters/`, `src/family/response-checker/`).
- The only core file you edit is **`src/family/tools.ts`**: add one import line per tool.
- Do **not** edit `src/domain/*`, `src/api/*`, `src/ui/*` or `src/App.tsx`. If you need something from core, ask; Person 1 adds it to `src/api/index.ts`.
- Do **not** build a second deadline calculator or a second data model. Read deadlines, unknowns and requests from `analysis`.

## How a tool plugs in

```tsx
// src/family/letters/index.tsx
import { registerFamilyTool, REQUEST_LABELS, formatDate, type FamilyToolRegistration } from '../../api';

function Letters({ leadCase, analysis }: { leadCase: import('../../api').LeadCase; analysis: import('../../api').CaseAnalysis }) {
  // analysis.suggestedRequests tells you which letters make sense right now
  return <div>…</div>;
}

registerFamilyTool({
  id: 'letters',
  title: 'Letters',
  description: 'Draft editable letters for the requests suggested for this case.',
  Component: Letters,
} satisfies FamilyToolRegistration);
```

```ts
// src/family/tools.ts
import './letters';
import './response-checker';
```

Tools appear under the case tab **Letters & replies**, in registration order, as sub-tabs. Each tool gets `{ leadCase, analysis }`, re-rendered on every case change.

## What you can use (`src/api/index.ts`)

| Need | Use |
|---|---|
| Which letters to offer | `analysis.suggestedRequests[]`: `type`, `recipientRole`, `reason`, `relatedRuleId`. Labels: `REQUEST_LABELS[type]`. |
| Recipient name and address | `leadCase.parties.find(p => p.role === recipientRole)`. It may be missing, so leave a blank placeholder for the family to fill in. |
| Rule facts for a letter | `analysis.obligations` (citation, responsibleParty, triggerDate, deadlineDate, deadlineIsEstimate, state); `PATHWAYS[pathway].section` |
| Result facts | `leadCase.bloodLead` (value, unit, sampleType, confirmation, testDate) |
| What is still unknown | `analysis.unknowns`, `analysis.issues`, `analysis.missingDocuments` |
| Record that a letter was sent | `addEvent(caseId, 'COMMUNICATION_SENT', { date, status, source:'user_reported', note })`. Only for the initial report: `REPORT_SENT_TO_DESIGNATED_PARTY`. Add the letter as a document with `addDocument(caseId, { kind:'letter_sent', label, origin:'reported' })` and link it with `linkDocumentToEvent`. |
| Record a reply | `addEvent(caseId, 'COMMUNICATION_RECEIVED', …)` plus a `response_received` document. If the reply states that something happened (verification, investigation, repairs), the family chooses whether to also add that event, with `status:'claimed'` unless the reply is written confirmation of the date. |
| Labels | `EVENT_CATALOG`, `SOURCE_LABELS`, `STATUS_LABELS`, `DOC_KIND_LABELS`, `OBLIGATION_STATE_LABELS`, `PATHWAY_LABELS` |
| Dates | `formatDate`, `todayISO` |
| Hooks (if needed outside props) | `useActiveCase`, `useCaseAnalysis` |

## Rules your tools must follow

- **Letters:**
  - Every letter is fully editable before copying or printing, and the family is the sender.
  - No legal threats, and no statement that anyone violated the law.
  - Ask for information and documents; quote the citation (e.g. "24 CFR 35.1225(a)") only as it appears in `obligation.citation`. Never invent regulation text, time periods or obligations.
  - Never say a letter starts a regulatory clock. The initial report asks the agency or owner to **verify** the result with the doctor or health department.
  - Show `deadlineDate` only when it exists, and say "estimated" when `deadlineIsEstimate` is true.
- **Response Checker:**
  - Wording such as "The reply does not mention X" or "No report is attached" is fine. Wording such as "The agency failed to…" is not.
  - Don't treat "inspection" as an environmental investigation, or "the unit is fine" as a finding of no lead hazards, unless the written report says so. The follow-up demo case exercises exactly this.
  - Never infer lead from photos or visual deterioration.
- **Privacy:**
  - Don't add the child's name or birth date fields; letters can say "my child".
  - No network calls, analytics or external fonts.

## Test data

From the landing page, use **Demo: just starting** (no verification yet; the suggested request is reporting and asking for verification). Use **Explore the demo case** for the follow-up stage: the reply says an "inspection" was done and "the unit is fine", with no report attached.

## Done means

- `npm test`, `npm run build` and `npm run lint` all pass.
- Add tests in `tests/family-*.test.ts(x)`.
- Tell Person 1 the branch is ready. Person 1 merges `feature/family-tools` into `feature/core-engine`, runs QA, then merges to `main`.
