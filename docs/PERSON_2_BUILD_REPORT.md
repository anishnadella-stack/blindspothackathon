# Person 2 build report (family tools)

Built on branch `feature/family-tools`. At the team's request, this branch was written by Claude (an AI) acting as Person 2. Raj, the human Person 2, can review and change it. See the AI disclosure in the README.

## Features completed

| Feature | Where | What it does |
|---|---|---|
| A. Editable letters | `src/family/ui/Letters.tsx`, `src/family/templates.ts` | See [Letters](#letters). |
| B. Response Checker | `src/family/ui/ResponseChecker.tsx`, `src/family/responseChecker.ts` | See [Response Checker](#response-checker). |
| C. Follow-up tracker | `src/family/ui/FollowUps.tsx` | See [Follow-up tracker](#follow-up-tracker). |
| D. Evidence packet | `src/family/ui/EvidencePacket.tsx`, `src/family/packet.ts` | See [Evidence packet](#evidence-packet). |

### Letters

- Eight letter types: the seven engine request types plus a follow-up letter.
- Drafts are built only from facts in the canonical case.
- Missing facts become `[placeholders]` and are listed for the family.
- Cautions appear for unconfirmed results and for unclear or unlikely applicability.
- Subject, recipient, questions and body are all editable. Editing a question updates the numbered list in the letter.
- The family can copy the letter or download it as .txt.
- "I sent this letter" records a timeline event and a linked document, and starts tracking the letter's questions:
  - the first report is recorded as `REPORT_SENT_TO_DESIGNATED_PARTY`;
  - other letters are recorded as `COMMUNICATION_SENT`.

### Response Checker

- Input: paste a reply, type it, or load a .txt file. Saved replies (including the demo reply) can be checked directly.
- Rule-based reading, with no AI and no network. It finds:
  - dates in several formats;
  - promised actions;
  - documents (attached or to be sent);
  - things the reply asks the family to do;
  - general or ambiguous wording (e.g. "inspection", "the unit is fine", "soon", "in compliance", paint condition);
  - dates that differ from the timeline, or "completed" dates after the reply's own date.
- Each open question is rated appears answered, partly answered or not addressed.
- Every item shows the reply's words ("What the reply says") separately from "Lead Duty's reading".
- The family can change statuses, correct dates and dismiss items.
- Saving:
  - records the reply on the timeline (as an event plus a document);
  - updates question statuses;
  - adds only the timeline events the family ticks, always as "not yet confirmed".

### Follow-up tracker

- Open questions show when they were asked, how many days ago, any quote from the reply, and an editable status.
- A question repeated in a follow-up letter is shown once, with the date it was first asked.
- If a confirmed timeline event may already answer a question, a note says so.
- Personal reminders are labeled "Personal reminder, not a legal deadline".
- "Dates from the rule" are read from the core engine and shown in a separate section, with citation and state.
- A history of letters and replies links to the checker and to drafting a follow-up.

### Evidence packet

- The family chooses which sections to include: summary, timeline, rule steps, documents (plus missing records), full letters and replies, checker results, unanswered questions, reminders.
- It can be printed (or saved as PDF) or downloaded as .txt.
- It uses only stored case and family data, states that it is not a legal finding, and contains no child name or birth date.

## Interfaces consumed (all through `src/api/index.ts`)

- **Case store functions:** `addEvent`, `addDocument`, `linkDocumentToEvent`, `getCase`.
- **Engine output:** `analyzeCase` results, passed in as the `analysis` prop:
  - `suggestedRequests` (decides which letters are offered);
  - `obligations` (rule dates in Follow-ups and the packet);
  - `eligibility`, `unknowns`, `missingDocuments`.
- **Labels and helpers:** `EVENT_CATALOG`, `PATHWAYS`, `REQUEST_LABELS`, `OBLIGATION_STATE_LABELS`, `SOURCE_LABELS`, `STATUS_LABELS`, `DOC_KIND_LABELS`, `PATHWAY_LABELS`, `formatDate`, `todayISO`.
- **Registration:** `registerFamilyTool`, `openFamilyTool`, `takePendingPayload`.

There is no second deadline calculator: every rule date shown comes from `analysis.obligations`. The only date arithmetic here is "days since asked" and the reply-date checks.

## Data stored by this module

`leadduty.family.v1.<caseId>` holds letter and reply text, tracked questions, checker results and reminders (`src/family/model.ts`). This is not a second case model. Every letter and reply links to a canonical event and document, so the case timeline stays the record of what happened.

## Small core changes needed for integration (made by Person 1, same codebase)

1. `src/family/registry.ts`: added `openFamilyTool`, `peekPendingTool` and `takePendingPayload`, so the Overview's "Draft this letter" button and Follow-ups can open a specific tool. Also re-exported `FamilyToolProps` from the api.
2. `src/ui/pages/FamilyTools.tsx`: opens the requested tool and listens for tool-switch events.
3. `src/domain/caseStore.ts`: `deleteCase` and `deleteAllData` now also remove module data keyed `leadduty.*.<caseId>`, so "Delete" really deletes the letters too.
4. `src/ui/pages/Overview.tsx`: added "Draft this letter" links.
5. `src/index.css`: checkbox inputs inside `.field` were stretched to full width; this is fixed.

## Tests

- `tests/family.test.ts`: 16 unit tests, covering letters, the checker, the store and the packet.
- `tests/family-ui.test.tsx`: 2 UI flow tests.

| Required scenario | Test |
|---|---|
| Complete response | `complete response: all questions appear answered` |
| Several unanswered | `incomplete response: unanswered questions are "not addressed"…` |
| Date conflicts with timeline | `conflicting date: flags a mismatch…`; `flags a "completed" date that is after the reply itself` |
| Promised future action | `future action: recorded as a commitment…` |
| Ambiguous language | `ambiguous language: the demo reply is read as partial…`; `does not treat paint condition as evidence of lead` |
| Not enough information for a letter | `uses placeholders and lists missing facts when the case is incomplete` |
| Drafts editable | `letters: draft is editable…` (UI) |
| Statement vs. interpretation | `keeps quotes … separate from interpretations` |
| Findings linked to the case | UI journey test (statuses, check saved); the letter test adds a timeline event |
| Reminders not mislabeled | UI journey test ("Personal reminder", "not legal deadlines"); packet test |
| Packet does not invent facts | `packet uses only recorded facts…` |
| No legal conclusions | Banned-word check on letters and checker output |

Full suite: 68/68 passing. `npm run build` and `npm run lint` are clean.

## Known limitations

- The checker is keyword-based. It can miss answers that are phrased unusually, and it can match a sentence to the wrong question. That is why every status is shown as Lead Duty's reading and can be changed by the family.
- It reads only plain text. PDFs and photos of letters need the words typed or pasted (no OCR).
- Family data is not included in the core JSON export. The evidence packet is the shareable form.
- Reminders show only inside the app. There are no notifications or calendar export.
