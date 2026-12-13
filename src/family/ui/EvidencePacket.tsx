import { useState } from 'react';
import { todayISO, type FamilyToolProps } from '../../api';
import { useFamilyData } from '../familyStore';
import { packetText, SECTIONS, type Section } from '../packet';

export function EvidencePacket({ leadCase: c, analysis: a }: FamilyToolProps) {
  const fam = useFamilyData(c.caseId);
  const [include, setInclude] = useState<Set<Section>>(new Set(SECTIONS.map((s) => s.id).filter((id) => id !== 'result')));
  const toggle = (id: Section) => {
    const n = new Set(include);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setInclude(n);
  };
  const text = packetText(c, a, fam, include);
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const el = document.createElement('a');
    el.href = url;
    el.download = `Lead Duty packet ${todayISO()}.txt`;
    document.body.appendChild(el);
    el.click();
    el.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <div className="stack">
      <section className="card no-print">
        <h3 className="card-title">Build a packet</h3>
        <p className="small">
          For a legal aid office, a health department case worker or another helper. It contains only what is in your case, with the source of each
          fact. It never includes your child’s name or birth date (Lead Duty does not collect them), and it leaves out the blood lead number unless you tick it. Letters you sent may still mention it. Uploaded files are not inside the packet; attach
          copies separately.
        </p>
        <fieldset className="field">
          <legend>Include</legend>
          <div className="radio-col">
            {SECTIONS.map((s) => (
              <label key={s.id} className="radio">
                <input type="checkbox" checked={include.has(s.id)} onChange={() => toggle(s.id)} /> {s.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="inline">
          <button className="btn btn-primary" onClick={() => window.print()}>
            Print or save as PDF
          </button>
          <button className="btn" onClick={download}>
            Download as text
          </button>
        </div>
      </section>
      <article className="record packet" aria-label="Case packet preview">
        <pre className="packet-pre">{text}</pre>
      </article>
    </div>
  );
}
