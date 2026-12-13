import { HUD_EBLL_THRESHOLD_UG_DL, PATHWAYS, RULE_SET_VERSION } from '../../domain/rules/lshr';
import { Card } from '../components/common';

export function About() {
  return (
    <div className="stack">
      <Card title="What Lead Duty is">
        <p>
          A free, self-help organizer for families whose young child had an elevated blood lead test while living in HUD-assisted housing. It helps
          you keep a dated, sourced record and see which steps of the Lead Safe Housing Rule (24 CFR part 35) may apply.
        </p>
        <p>
          It is <strong>not</strong> a lawyer, a medical provider or a government agency. It does not give legal or medical advice, does not decide
          whether anyone broke the law, and cannot tell from a photo whether lead is present.
        </p>
      </Card>

      <Card title="How dates are calculated">
        <ul className="list">
          <li>A date is shown only when the event that starts the period is on record. If that event&rsquo;s date is not confirmed, the result is labeled an estimate.</li>
          <li>The blood test date never starts a housing-rule deadline by itself.</li>
          <li>
            A report from the family starts a duty to <em>verify</em> it with the doctor or health department. The 15-day investigation period starts
            when verification happens, or when a doctor or health department notifies the agency or owner directly.
          </li>
          <li>Calendar days: the day after the starting event is day 1. Business days skip weekends and observed federal holidays. Local practice may differ.</li>
          <li>Steps whose starting point Lead Duty could not verify in the rule text are listed without a date.</li>
          <li>HUD&rsquo;s current threshold for an elevated level is {HUD_EBLL_THRESHOLD_UG_DL} &micro;g/dL (Federal Register, 90 FR 5975, January 17, 2025).</li>
        </ul>
      </Card>

      <Card title="Sources">
        <ul className="list">
          {Object.values(PATHWAYS).map((p) => (
            <li key={p.pathway}>
              {p.label}:{' '}
              <a href={p.sectionUrl} target="_blank" rel="noreferrer">
                {p.section}
              </a>
            </li>
          ))}
          <li>
            <a href="https://www.ecfr.gov/current/title-24/subtitle-A/part-35/subpart-B/section-35.110" target="_blank" rel="noreferrer">
              24 CFR 35.110 (definitions)
            </a>
          </li>
        </ul>
        <p className="small">Rule table version {RULE_SET_VERSION}, checked against eCFR on December 12, 2026.</p>
      </Card>

      <Card title="Where to get help">
        <ul className="list">
          <li>Your child&rsquo;s doctor or local health department, for anything about your child&rsquo;s health or the meaning of a test result.</li>
          <li>A local legal aid organization, for questions about your rights.</li>
          <li>Your HUD field office, if a housing agency or owner will not provide information.</li>
        </ul>
      </Card>

      <Card title="Privacy">
        <p>
          Lead Duty has no server, no accounts and no analytics. Your entries are stored in this browser&rsquo;s local storage and uploaded files in
          its IndexedDB. Clearing your browser data, or using &ldquo;Delete all data&rdquo;, removes them. Anyone with access to this device and
          browser profile can see them.
        </p>
      </Card>
    </div>
  );
}
