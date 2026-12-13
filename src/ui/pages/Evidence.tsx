import { exportCaseJSON } from '../../domain/caseStore';
import { formatDate } from '../../domain/dates';
import { ELIGIBILITY_LABELS } from '../../domain/eligibility';
import { EVENT_CATALOG } from '../../domain/eventCatalog';
import { PATHWAYS, RULE_SET_VERSION } from '../../domain/rules/lshr';
import type { CaseAnalysis, LeadCase } from '../../domain/types';
import { BackupPanel } from '../components/BackupPanel';
import { DOC_KIND_LABELS, OBLIGATION_STATE_LABELS, PATHWAY_LABELS, SOURCE_LABELS, STATUS_LABELS } from '../labels';

function download(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function Evidence({ c, a }: { c: LeadCase; a: CaseAnalysis }) {
  const events = [...c.events].sort((x, y) => (x.date ?? '9999').localeCompare(y.date ?? '9999'));
  const docName = (id: string) => c.documents.find((d) => d.id === id)?.label ?? 'document';
  const safeTitle = c.title.replace(/[^\p{L}\p{N} _.-]/gu, '').trim() || 'case';

  return (
    <div className="stack">
      <div className="no-print inline">
        <button className="btn btn-primary" onClick={() => window.print()}>
          Print or save as PDF
        </button>
        <button className="btn" onClick={() => download(`Lead Duty ${safeTitle} ${a.asOf}.json`, exportCaseJSON(c.caseId))}>
          Export case file (JSON)
        </button>
      </div>
      <p className="small no-print">
        The basic case file (JSON) holds the case facts, timeline and document names only. For everything, including letters, replies, reminders and
        uploaded files, use the complete backup below.
      </p>
      <div className="no-print">
        <BackupPanel c={c} />
      </div>

      <article className="record" aria-label="Case record">
        <header>
          <h2>Case record: {c.title}</h2>
          <p className="small">
            Prepared {formatDate(a.asOf)} with Lead Duty. Rules: {RULE_SET_VERSION}. {c.isDemo && 'DEMO: all information is made up.'}
          </p>
          <p className="small">
            This record was organized by the family using a self-help tool. It lists events, their sources and whether each date is confirmed. It is
            not a legal finding.
          </p>
        </header>

        <section>
          <h3>Key facts</h3>
          <table className="table">
            <tbody>
              <tr>
                <th scope="row">Housing assistance</th>
                <td>
                  {PATHWAY_LABELS[c.housing.pathway]} ({SOURCE_LABELS[c.housing.pathwaySource]})
                  {c.housing.pathway !== 'unknown' && ` · ${PATHWAYS[c.housing.pathway].section}`}
                </td>
              </tr>
              <tr>
                <th scope="row">Child under 6 at time of test</th>
                <td>{c.childUnder6}</td>
              </tr>
              <tr>
                <th scope="row">Built before 1978</th>
                <td>{c.property.builtBefore1978}</td>
              </tr>
              <tr>
                <th scope="row">Blood lead result</th>
                <td>
                  {c.bloodLead.value ?? 'not entered'} {c.bloodLead.unit === 'ug/dL' ? 'µg/dL' : c.bloodLead.unit === 'umol/L' ? 'µmol/L' : ''} &middot;{' '}
                  {c.bloodLead.sampleType} &middot; {c.bloodLead.confirmation} &middot; drawn {formatDate(c.bloodLead.testDate)} ({SOURCE_LABELS[c.bloodLead.source]})
                </td>
              </tr>
              <tr>
                <th scope="row">Does the rule possibly apply?</th>
                <td>{ELIGIBILITY_LABELS[a.eligibility.status]}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section>
          <h3>Timeline of events</h3>
          {events.length === 0 ? (
            <p className="small">No events recorded.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Event</th>
                  <th scope="col">Status</th>
                  <th scope="col">Source</th>
                  <th scope="col">Supporting documents</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id}>
                    <td>{e.date ? formatDate(e.date) : 'Unknown'}</td>
                    <td>
                      {EVENT_CATALOG[e.type].label}
                      {e.note && <div className="small">{e.note}</div>}
                    </td>
                    <td>{STATUS_LABELS[e.status]}</td>
                    <td>{SOURCE_LABELS[e.source]}</td>
                    <td>{e.documentIds.length ? e.documentIds.map(docName).join('; ') : 'None on file'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section>
          <h3>Steps under the Lead Safe Housing Rule</h3>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Step</th>
                <th scope="col">Citation</th>
                <th scope="col">Status</th>
                <th scope="col">Date</th>
              </tr>
            </thead>
            <tbody>
              {a.obligations.map((o) => (
                <tr key={o.ruleId}>
                  <td>{o.title}</td>
                  <td>{o.citation}</td>
                  <td>{OBLIGATION_STATE_LABELS[o.state].label}</td>
                  <td>{o.deadlineDate ? `${formatDate(o.deadlineDate)}${o.deadlineIsEstimate ? ' (estimate)' : ''}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small">
            &ldquo;Date passed, no record of completion&rdquo; means the family has no record of the step. It does not prove the step did not happen.
          </p>
        </section>

        <section>
          <h3>Documents on file</h3>
          {c.documents.length === 0 ? (
            <p className="small">None.</p>
          ) : (
            <ul className="list">
              {c.documents.map((d) => (
                <li key={d.id}>
                  {d.label} ({DOC_KIND_LABELS[d.kind]}){d.origin === 'reported' ? ', paper copy or not uploaded' : ''}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3>Records still missing</h3>
          {a.missingDocuments.length === 0 ? (
            <p className="small">None identified.</p>
          ) : (
            <ul className="checklist">
              {a.missingDocuments.map((m) => (
                <li key={m.id}>
                  <span aria-hidden="true">&#9744;</span> {m.label}: <span className="small">{m.why}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {(a.issues.length > 0 || a.unknowns.length > 0) && (
          <section>
            <h3>Open questions</h3>
            <ul className="list">
              {a.issues.map((i) => (
                <li key={i.id}>{i.message}</li>
              ))}
              {a.unknowns.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>
          </section>
        )}
      </article>
    </div>
  );
}
