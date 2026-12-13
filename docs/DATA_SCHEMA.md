# Data schema

The source of truth is `src/domain/types.ts`. This page explains it. **Stored** data is `LeadCase` only. Everything in `CaseAnalysis` is **derived** on every render by `analyzeCase()` and never saved.

## Stored: `LeadCase` (schemaVersion 1)

| Field | Type | Notes |
|---|---|---|
| `schemaVersion` | `1` | Bump and migrate if the shape changes. |
| `caseId`, `title`, `isDemo`, `createdAt`, `updatedAt` | | `title` is user-chosen, for their own use. |
| `childUnder6` | `'yes'\|'no'\|'unknown'` | No name or birth date is ever collected. |
| `housing` | `{ pathway, pathwaySource, formNumbersSeen[] }` | `pathway`: `voucher`, `public_housing`, `multifamily` or `unknown`. Form numbers are clues only. |
| `property` | `{ builtBefore1978, possibleExemption, source }` | Tri-state. Exemption wording is unverified, so it only adds uncertainty. |
| `bloodLead` | `{ value, unit, sampleType, confirmation, testDate, source, documentIds }` | `unit` is never converted. `testDate` is never a trigger. |
| `investigationFindings` | `'hazards_found'\|'no_hazards'\|'unknown'` | `no_hazards` makes hazard reduction "likely not applicable". |
| `parties` | `Party[]` (`role`, `name`, `contact`) | Optional; used for letters. |
| `events` | `CaseEvent[]` | See below. |
| `documents` | `CaseDocument[]` | Metadata only; file bytes are in IndexedDB keyed by document id. |
| `disclaimersAcknowledged` | boolean | |

### `CaseEvent`

| Field | Notes |
|---|---|
| `id`, `type` | `type` is one of the 20 `CaseEventType` values (labels and help in `eventCatalog.ts`). |
| `date` | `YYYY-MM-DD` or `null` (unknown). Never in the future (validated in the UI). |
| `datePrecision` | `exact`, `approximate` or `unknown`. |
| `status` | `confirmed` (on a document or in writing), `claimed` (family's recollection) or `unknown` (no date). A confirmed event must have a date. |
| `source` | `user_reported`, `document`, `written_confirmation` or `system_derived`. |
| `documentIds` | Two-way link with `CaseDocument.linkedEventIds` (kept in sync by `caseStore`). |
| `note`, `createdAt`, `meta?` | |

Trigger events used by the engine:

| Event type | Starts |
|---|---|
| `REPORT_RECEIVED_BY_DESIGNATED_PARTY` | Duty to verify "immediately" (no date) |
| `VERIFICATION_OCCURRED` or `NOTIFICATION_BY_PROVIDER_OR_HEALTH_DEPT` | 15-day environmental investigation |
| `INVESTIGATION_REPORT_RECEIVED_BY_OWNER` | 30-day hazard reduction |
| `OWNER_NOTIFIED_BY_MEDICAL_PROFESSIONAL` | 5-business-day report to the health department |

Completion events:

| Event type | Completes |
|---|---|
| `VERIFICATION_OCCURRED` / `VERIFICATION_DENIED` | Verification |
| `INVESTIGATION_COMPLETED` | Investigation |
| `HAZARD_REDUCTION_COMPLETED` | Hazard reduction |
| `REPORTED_TO_HEALTH_DEPT` | Report to the health department |
| `REPORTED_TO_HUD` | Report to HUD |
| `DOCUMENTATION_SENT_TO_HUD` | HUD documentation |
| `RESULTS_PROVIDED_TO_FAMILY` | Resident notice |

### `CaseDocument`

| Field | Notes |
|---|---|
| `id`, `kind`, `label`, `addedAt`, `note` | `kind`: `lab_report`, `housing_document`, `letter_sent`, `response_received`, `investigation_report`, `clearance_report`, `photo` or `other`. |
| `origin` | `uploaded` (a file is stored on this device) or `reported` (paper copy, recorded only). |
| `fileName`, `mimeType`, `sizeBytes` | Null when `reported`. Max 15 MB. |
| `linkedEventIds` | |
| `extracted` | `Record<field, { value, confirmed }>`. Reserved for user-confirmed values; nothing is auto-extracted. |

## Derived: `CaseAnalysis`

| Field | Contents |
|---|---|
| `asOf` | The date used for "passed" checks. |
| `eligibility` | `{ pathway, status: likely\|possible\|unlikely\|cannot_assess, reasons, uncertainties, blockers, clues }` |
| `obligations` | `Obligation[]`: one per core rule, plus `DOCUMENTATION_<rule>` entries for each rule with a calculated date. |
| `issues` | Conflicting dates, impossible orderings, future dates, screening or claimed cautions. |
| `unknowns` | Plain-language list of missing key facts. |
| `suggestedRequests` | `{ type, recipientRole, reason, relatedRuleId }`. These are the inputs for letters. |
| `missingDocuments` | `{ id, label, why, relatedEventType }`. |
| `qualifyingNotification` | `{ date, status, source, eventId }` for the event that starts the 15-day period. |

### `Obligation`

Each obligation carries:

- `ruleId`, `title`, `responsibleParty`, `citation`, `sourceUrl`, `ruleVerified`;
- trigger fields: `triggerDescription`, `triggerEventType`, `triggerDate`, `triggerSource`, `triggerStatus`;
- deadline fields: `deadlineKind`, `deadlineDays`, `deadlineDate`, `deadlineIsEstimate`;
- completion fields: `completionEventId`, `completionDate`;
- `state`, `explanation`, `nextStep`, `countingNote`.

`state` is one of:

| State | Meaning |
|---|---|
| `NOT_ESTABLISHED` | The rule's application isn't established (eligibility unlikely or cannot be assessed). |
| `NOT_APPLICABLE_LIKELY` | E.g. no hazards were found. |
| `AWAITING_TRIGGER` | No trigger event recorded. |
| `TRIGGER_CLAIMED` | Date is an estimate. |
| `DEADLINE_CALCULATED` | |
| `CANNOT_CALCULATE` | Undated trigger, "immediately", or an unverified rule. |
| `COMPLETION_REPORTED` | |
| `DEADLINE_PASSED_NO_RECORD` | Never phrased as a violation. |

## Storage keys

| Store | Key | Holds |
|---|---|---|
| `localStorage` | `leadduty.cases.v1` | Index of cases |
| `localStorage` | `leadduty.case.v1.<caseId>` | One case |
| `localStorage` | `leadduty.activeCase.v1` | Active case id |
| IndexedDB | database `leadduty-files`, store `files` | File blobs, keyed by document id |

Export and import use the case JSON only (no file bytes). `parseImportedCase` checks the structure before accepting a file.

## Family-tools data (`leadduty.family.v1.<caseId>`)

`src/family/model.ts` defines `FamilyData` with these fields:

- `communications`: letters sent and replies received, with their tracked questions;
- `checks`: Response Checker results, including findings with `confidence` and `matchesTimeline`;
- `reminders`: personal reminders.

Every communication links to a canonical `CaseEvent` and `CaseDocument`.

## Complete backup (`lead-duty-complete-backup`, version 1)

`{ format, version, createdAt, case: LeadCase, moduleData: { "family.v1": FamilyData, ... }, files: [{ documentId, name, type, size, base64 }], missingFiles }`

The format is validated by `parseBackup` and restored by `restoreBackup(backup, 'new' | 'copy' | 'replace')` in `src/domain/backup.ts`.
