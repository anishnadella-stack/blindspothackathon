/**
 * Eligibility assessment: does a Lead Safe Housing Rule pathway POSSIBLY apply?
 *
 * This never declares coverage. It returns a status (likely / possible / unlikely /
 * cannot_assess) plus the facts that drove it, so the family can see the reasoning.
 */
import { HUD_EBLL_THRESHOLD_UG_DL, PATHWAYS } from './rules/lshr';
import type { EligibilityAssessment, EligibilityStatus, LeadCase } from './types';

/** HUD form numbers we recognise as clues. A clue is never proof of the full legal pathway. */
export const FORM_CLUES: Record<string, { pathway: 'voucher' | 'multifamily' | 'public_housing'; description: string }> = {
  'HUD-52641': { pathway: 'voucher', description: 'Housing Assistance Payments (HAP) contract used in the Housing Choice Voucher program' },
  'HUD-52517': { pathway: 'voucher', description: 'Request for Tenancy Approval used in the Housing Choice Voucher program' },
  'HUD-50059': { pathway: 'multifamily', description: 'Tenant certification form used in HUD multifamily housing programs' },
};

export function normalizeFormNumber(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/\s+/g, '').replace(/^HUD(?!-)/, 'HUD-');
  return cleaned.startsWith('HUD-') ? cleaned : `HUD-${cleaned}`;
}

export function assessEligibility(c: LeadCase): EligibilityAssessment {
  const reasons: string[] = [];
  const uncertainties: string[] = [];
  const blockers: string[] = [];
  const clues: string[] = [];

  const pathway = c.housing.pathway;
  if (pathway === 'unknown') {
    uncertainties.push('Type of housing assistance is not known yet (voucher, public housing, or HUD-assisted building).');
  } else {
    const how = c.housing.pathwaySource === 'user_reported' ? 'you reported' : c.housing.pathwaySource === 'document' ? 'a document shows' : 'was confirmed in writing';
    reasons.push(`${PATHWAYS[pathway].label} (${how}). Rules: ${PATHWAYS[pathway].section}.`);
  }

  for (const raw of c.housing.formNumbersSeen) {
    const form = normalizeFormNumber(raw);
    const clue = FORM_CLUES[form];
    if (clue) {
      const match = pathway === 'unknown' || clue.pathway === pathway;
      clues.push(
        `${form}: ${clue.description}. This is a clue${match ? ' that supports' : ' that does not match'} the selected housing type, not proof of coverage.`,
      );
      if (!match) uncertainties.push(`Form ${form} usually relates to ${PATHWAYS[clue.pathway].label}, which differs from the selected housing type. Please double-check.`);
    } else {
      clues.push(`${form}: not a form Lead Duty recognises. It does not change the assessment.`);
    }
  }

  if (c.childUnder6 === 'yes') reasons.push('Child was under 6 (as reported).');
  else if (c.childUnder6 === 'no') blockers.push('The rule’s elevated blood lead provisions cover children under age 6. You reported the child is not under 6.');
  else uncertainties.push('Whether the child is (or was, when tested) under age 6 is not known.');

  if (c.property.builtBefore1978 === 'yes') reasons.push('Building reported as built before 1978.');
  else if (c.property.builtBefore1978 === 'no') blockers.push('The rule generally covers housing built before 1978. You reported the building is newer.');
  else uncertainties.push('Whether the building was built before 1978 is not known.');

  if (c.property.possibleExemption === 'yes')
    uncertainties.push('You reported a possible exemption (studio/zero-bedroom unit, or housing only for elderly or disabled residents). Exemptions may apply; Lead Duty did not verify their exact wording.');
  else if (c.property.possibleExemption === 'unknown')
    uncertainties.push('Whether a possible exemption applies (zero-bedroom unit, or elderly/disabled-only housing) is not known.');

  const bl = c.bloodLead;
  if (bl.unit === 'umol/L') {
    uncertainties.push('The result is in µmol/L. Lead Duty does not convert units. Ask the lab or doctor for the value in µg/dL.');
  } else if (bl.unit === 'unknown') {
    uncertainties.push('The result’s units are not known. HUD’s threshold is stated in µg/dL.');
  }
  if (bl.value === null) {
    uncertainties.push('The blood lead value has not been entered.');
  } else if (bl.unit === 'ug/dL') {
    if (bl.value < HUD_EBLL_THRESHOLD_UG_DL) {
      blockers.push(`The entered value (${bl.value} µg/dL) is below HUD’s current threshold of ${HUD_EBLL_THRESHOLD_UG_DL} µg/dL. Talk with the child’s doctor about any result.`);
    } else {
      reasons.push(`Entered value ${bl.value} µg/dL is at or above HUD’s threshold of ${HUD_EBLL_THRESHOLD_UG_DL} µg/dL.`);
    }
  }
  if (bl.confirmation === 'confirmed') reasons.push('Result reported as confirmed.');
  else if (bl.confirmation === 'screening')
    uncertainties.push('The result is a screening result. The rule refers to a confirmed level. Ask the child’s doctor whether a confirmatory test is needed.');
  else uncertainties.push('Whether the result is confirmed is not known. Ask the child’s doctor.');

  let status: EligibilityStatus;
  if (blockers.length > 0) status = 'unlikely';
  else if (pathway === 'unknown') status = 'cannot_assess';
  else if (uncertainties.length > 0) status = 'possible';
  else status = 'likely';

  return { pathway, status, reasons, uncertainties, blockers, clues };
}

export const ELIGIBILITY_LABELS: Record<EligibilityStatus, string> = {
  likely: 'Likely covered',
  possible: 'Possibly covered — some facts need confirmation',
  unlikely: 'Likely not covered by this rule',
  cannot_assess: 'Cannot assess yet',
};
