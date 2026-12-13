import { useState } from 'react';
import { updateCase } from '../../domain/caseStore';
import { isValidISODate, todayISO } from '../../domain/dates';
import { FORM_CLUES, normalizeFormNumber } from '../../domain/eligibility';
import { HUD_EBLL_THRESHOLD_UG_DL, PATHWAYS } from '../../domain/rules/lshr';
import type { BloodLeadUnit, ConfirmationStatus, FactSource, HousingPathway, InvestigationFindings, LeadCase, PartyRole, SampleType, TriState } from '../../domain/types';
import { validateBloodLeadValue } from '../../domain/validation';
import { Card, Field, Notice } from '../components/common';
import { PATHWAY_LABELS, SOURCE_LABELS } from '../labels';

function TriRadio({ name, value, onChange, legend, hint }: { name: string; value: TriState; onChange: (v: TriState) => void; legend: string; hint?: string }) {
  return (
    <fieldset className="field">
      <legend>{legend}</legend>
      {hint && <p className="hint">{hint}</p>}
      <div className="radio-row">
        {(['yes', 'no', 'unknown'] as TriState[]).map((v) => (
          <label key={v} className="radio">
            <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} /> {v === 'unknown' ? 'Not sure' : v === 'yes' ? 'Yes' : 'No'}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const PARTY_ROLES: { role: PartyRole; label: string }[] = [
  { role: 'housing_agency', label: 'Housing agency' },
  { role: 'owner', label: 'Property owner / landlord' },
  { role: 'health_department', label: 'Health department' },
  { role: 'medical_provider', label: 'Child’s doctor or clinic' },
  { role: 'hud_field_office', label: 'HUD field office' },
];

export function Facts({ c }: { c: LeadCase }) {
  const [saved, setSaved] = useState<string | null>(null);
  const [valueRaw, setValueRaw] = useState(c.bloodLead.value === null ? '' : String(c.bloodLead.value));
  const [valueError, setValueError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [formInput, setFormInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const save = (fn: (x: LeadCase) => LeadCase, msg = 'Saved') => {
    try {
      updateCase(c.caseId, fn);
      setSaved(msg);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const today = todayISO();

  return (
    <div className="stack">
      {error && <Notice tone="error">{error}</Notice>}
      {saved && <p className="saved" aria-live="polite">{saved}</p>}

      <Card title="Case name">
        <Field label="Name this case (for you only)" htmlFor="title">
          <input id="title" value={c.title} onChange={(e) => save((x) => ({ ...x, title: e.target.value || 'My case' }))} />
        </Field>
      </Card>

      <Card title="Housing">
        <fieldset className="field">
          <legend>What kind of housing help does the family have?</legend>
          <div className="radio-col">
            {(['voucher', 'public_housing', 'multifamily', 'unknown'] as HousingPathway[]).map((p) => (
              <label key={p} className="radio">
                <input type="radio" name="pathway" checked={c.housing.pathway === p} onChange={() => save((x) => ({ ...x, housing: { ...x.housing, pathway: p } }))} />{' '}
                {p === 'unknown' ? 'Not sure' : PATHWAYS[p].label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="How do you know?" htmlFor="pathwaySource">
          <select
            id="pathwaySource"
            value={c.housing.pathwaySource}
            onChange={(e) => save((x) => ({ ...x, housing: { ...x.housing, pathwaySource: e.target.value as FactSource } }))}
          >
            {(['user_reported', 'document', 'written_confirmation'] as FactSource[]).map((s) => (
              <option key={s} value={s}>
                {SOURCE_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="HUD form numbers you see on your paperwork (optional)"
          hint="For example HUD-52641 on a voucher contract. A form number is a clue about the program, not proof that the rule applies."
          htmlFor="formNumber"
        >
          <div className="inline">
            <input id="formNumber" value={formInput} onChange={(e) => setFormInput(e.target.value)} placeholder="HUD-52641" />
            <button
              className="btn btn-small"
              onClick={() => {
                if (!formInput.trim()) return;
                const n = normalizeFormNumber(formInput);
                save((x) => ({ ...x, housing: { ...x.housing, formNumbersSeen: [...new Set([...x.housing.formNumbersSeen, n])] } }), `Added ${n}`);
                setFormInput('');
              }}
            >
              Add
            </button>
          </div>
          <ul className="chips">
            {c.housing.formNumbersSeen.map((f) => (
              <li key={f} className="chip">
                {f} {FORM_CLUES[f] ? `(${PATHWAY_LABELS[FORM_CLUES[f].pathway]} clue)` : '(not recognised)'}
                <button
                  className="chip-x"
                  aria-label={`Remove ${f}`}
                  onClick={() => save((x) => ({ ...x, housing: { ...x.housing, formNumbersSeen: x.housing.formNumbersSeen.filter((y) => y !== f) } }))}
                >
                  &times;
                </button>
              </li>
            ))}
          </ul>
        </Field>
        <TriRadio
          name="pre1978"
          legend="Was the building built before 1978?"
          hint="The rule generally covers housing built before 1978. Your housing agency or the county property records can tell you."
          value={c.property.builtBefore1978}
          onChange={(v) => save((x) => ({ ...x, property: { ...x.property, builtBefore1978: v } }))}
        />
        <TriRadio
          name="exempt"
          legend="Is the unit a studio (zero-bedroom), or housing only for elderly or disabled residents?"
          hint="These can be exemptions. Lead Duty did not verify the exact exemption wording, so it only marks this as uncertain."
          value={c.property.possibleExemption}
          onChange={(v) => save((x) => ({ ...x, property: { ...x.property, possibleExemption: v } }))}
        />
      </Card>

      <Card title="Child">
        <TriRadio
          name="under6"
          legend="Was the child under 6 when the blood was drawn?"
          hint="Lead Duty only stores yes / no / not sure. It never asks for a name or birth date."
          value={c.childUnder6}
          onChange={(v) => save((x) => ({ ...x, childUnder6: v }))}
        />
      </Card>

      <Card title="Blood lead result">
        <p className="small">
          HUD&rsquo;s current threshold is {HUD_EBLL_THRESHOLD_UG_DL} &micro;g/dL, and the rule refers to a <em>confirmed</em> level. Lead Duty does not interpret
          results medically. Ask your child&rsquo;s doctor what the result means and whether it is confirmed.
        </p>
        <div className="grid-2">
          <Field label="Result value" htmlFor="blValue" error={valueError}>
            <input
              id="blValue"
              inputMode="decimal"
              value={valueRaw}
              aria-invalid={!!valueError}
              onChange={(e) => setValueRaw(e.target.value)}
              onBlur={() => {
                const r = validateBloodLeadValue(valueRaw);
                setValueError(r.error);
                if (!r.error) save((x) => ({ ...x, bloodLead: { ...x.bloodLead, value: r.value } }));
              }}
            />
          </Field>
          <Field label="Units" htmlFor="blUnit" hint="Lead Duty never converts units.">
            <select id="blUnit" value={c.bloodLead.unit} onChange={(e) => save((x) => ({ ...x, bloodLead: { ...x.bloodLead, unit: e.target.value as BloodLeadUnit } }))}>
              <option value="ug/dL">&micro;g/dL</option>
              <option value="umol/L">&micro;mol/L</option>
              <option value="unknown">Not sure</option>
            </select>
          </Field>
          <Field label="Sample type" htmlFor="blSample" hint="Finger or heel prick = capillary. Arm draw = venous.">
            <select id="blSample" value={c.bloodLead.sampleType} onChange={(e) => save((x) => ({ ...x, bloodLead: { ...x.bloodLead, sampleType: e.target.value as SampleType } }))}>
              <option value="capillary">Capillary (finger or heel prick)</option>
              <option value="venous">Venous (blood from a vein)</option>
              <option value="unknown">Not sure</option>
            </select>
          </Field>
          <Field label="Is the result confirmed?" htmlFor="blConfirm" hint="Ask the doctor or health department.">
            <select
              id="blConfirm"
              value={c.bloodLead.confirmation}
              onChange={(e) => save((x) => ({ ...x, bloodLead: { ...x.bloodLead, confirmation: e.target.value as ConfirmationStatus } }))}
            >
              <option value="confirmed">Yes, confirmed</option>
              <option value="screening">No, a screening result</option>
              <option value="unknown">Not sure</option>
            </select>
          </Field>
          <Field label="Date the blood was drawn" htmlFor="blDate" hint="This date never starts a housing-rule deadline by itself." error={dateError}>
            <input
              id="blDate"
              type="date"
              max={today}
              value={c.bloodLead.testDate ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                if (v && (!isValidISODate(v) || v > today)) {
                  setDateError('Enter a real date that is not in the future.');
                  return;
                }
                setDateError(null);
                save((x) => ({ ...x, bloodLead: { ...x.bloodLead, testDate: v || null } }));
              }}
            />
          </Field>
          <Field label="Where does this information come from?" htmlFor="blSource">
            <select id="blSource" value={c.bloodLead.source} onChange={(e) => save((x) => ({ ...x, bloodLead: { ...x.bloodLead, source: e.target.value as FactSource } }))}>
              {(['user_reported', 'document', 'written_confirmation'] as FactSource[]).map((s) => (
                <option key={s} value={s}>
                  {SOURCE_LABELS[s]}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Card>

      <Card title="Investigation findings (if you know them)">
        <Field label="What did the environmental investigation find?" htmlFor="findings">
          <select id="findings" value={c.investigationFindings} onChange={(e) => save((x) => ({ ...x, investigationFindings: e.target.value as InvestigationFindings }))}>
            <option value="unknown">Not known yet</option>
            <option value="hazards_found">Lead hazards were found</option>
            <option value="no_hazards">No lead hazards were found (per the written report)</option>
          </select>
        </Field>
      </Card>

      <Card title="People and offices (optional)">
        <p className="small">Only needed when you prepare letters. Leave blank if you prefer.</p>
        {PARTY_ROLES.map(({ role, label }) => {
          const p = c.parties.find((x) => x.role === role) ?? { role, name: '', contact: '' };
          const set = (field: 'name' | 'contact', v: string) =>
            save((x) => {
              const others = x.parties.filter((y) => y.role !== role);
              const next = { ...p, [field]: v };
              return { ...x, parties: next.name || next.contact ? [...others, next] : others };
            });
          return (
            <div className="grid-2" key={role}>
              <Field label={`${label}: name`} htmlFor={`${role}-name`}>
                <input id={`${role}-name`} defaultValue={p.name} onBlur={(e) => set('name', e.target.value)} />
              </Field>
              <Field label={`${label}: address or email`} htmlFor={`${role}-contact`}>
                <input id={`${role}-contact`} defaultValue={p.contact} onBlur={(e) => set('contact', e.target.value)} />
              </Field>
            </div>
          );
        })}
      </Card>
    </div>
  );
}
