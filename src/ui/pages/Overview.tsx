import { CalendarPlus, FileSearch, PenLine } from 'lucide-react';
import { ELIGIBILITY_LABELS } from '../../domain/eligibility';
import { formatDate } from '../../domain/dates';
import { EVENT_CATALOG } from '../../domain/eventCatalog';
import type { CaseAnalysis, LeadCase } from '../../domain/types';
import { openFamilyTool } from '../../family/registry';
import { getFamilyData, openQuestions } from '../../family/familyStore';
import { Badge, Card } from '../components/common';
import { navigate } from '../hooks';
import { OBLIGATION_STATE_LABELS, PATHWAY_LABELS, REQUEST_LABELS, SOURCE_LABELS, STATUS_LABELS } from '../labels';

function Stat({ label, value, hint, onClick }: { label: string; value: number; hint: string; onClick?: () => void }) {
  return (
    <button className="stat" onClick={onClick} type="button">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      <span className="stat-hint">{hint}</span>
    </button>
  );
}

export function Overview({ c, a }: { c: LeadCase; a: CaseAnalysis }) {
  const elig = a.eligibility;
  const tone = elig.status === 'likely' ? 'ok' : elig.status === 'unlikely' ? 'muted' : 'neutral';
  const key = a.obligations.filter((o) => !o.ruleId.startsWith('DOCUMENTATION_') || o.deadlineDate !== null);
  const qn = a.qualifyingNotification;
  const fam = getFamilyData(c.caseId);
  const open = openQuestions(fam);
  const dated = a.obligations
    .filter((o) => o.deadlineDate && o.state !== 'COMPLETION_REPORTED' && o.state !== 'NOT_ESTABLISHED')
    .sort((x, y) => x.deadlineDate!.localeCompare(y.deadlineDate!));
  const recent = [...c.events].filter((e) => e.date).sort((x, y) => y.date!.localeCompare(x.date!)).slice(0, 5);
  const completed = a.obligations.filter((o) => o.state === 'COMPLETION_REPORTED').length;

  return (
    <div className="stack">
      <section className="hero-card" aria-labelledby="status-h">
        <div className="hero-card-main">
          <p className="eyebrow">Case status</p>
          <h2 id="status-h" className="hero-card-title">
            {elig.status === 'likely'
              ? 'The Lead Safe Housing Rule likely applies to this case.'
              : elig.status === 'possible'
                ? 'The rule may apply, but some facts are uncertain.'
                : elig.status === 'unlikely'
                  ? 'Some facts suggest the rule may not apply.'
                  : 'Lead Duty cannot tell yet whether the rule applies.'}
          </h2>
          <p className="small">
            {c.housing.pathway !== 'unknown' ? PATHWAY_LABELS[c.housing.pathway] : 'Housing program not chosen'} ·{' '}
            {qn.date
              ? `15-day investigation period started ${formatDate(qn.date)} (${qn.status ? STATUS_LABELS[qn.status].toLowerCase() : ''})`
              : 'The 15-day investigation period has not started on record. Sending a report does not start it.'}
          </p>
        </div>
        <div className="quick-actions">
          <button className="btn" onClick={() => navigate('case/timeline')}>
            <CalendarPlus size={16} aria-hidden="true" /> Add an event
          </button>
          <button className="btn" onClick={() => openFamilyTool('letters')}>
            <PenLine size={16} aria-hidden="true" /> Draft a letter
          </button>
          <button className="btn btn-primary" onClick={() => openFamilyTool('checker')}>
            <FileSearch size={16} aria-hidden="true" /> Review a response
          </button>
        </div>
      </section>

      <div className="stats" aria-label="Case counts">
        <Stat label="Events recorded" value={c.events.length} hint="On your timeline" onClick={() => navigate('case/timeline')} />
        <Stat label="Steps completed" value={completed} hint={`of ${a.obligations.length} tracked steps`} onClick={() => navigate('case/deadlines')} />
        <Stat label="Open questions" value={open.length} hint="Without a full answer" onClick={() => openFamilyTool('followups')} />
        <Stat label="Records missing" value={a.missingDocuments.length} hint="Documents to ask for" onClick={() => navigate('case/documents')} />
      </div>

      <div className="grid-dash">
        <Card title="Dates from the rule" actions={<button className="btn btn-small" onClick={() => navigate('case/deadlines')}>All steps</button>}>
          {dated.length === 0 ? (
            <p className="small">No date can be calculated yet. A date appears only when the event that starts a step is on your timeline.</p>
          ) : (
            <ul className="date-list">
              {dated.map((o) => (
                <li key={o.ruleId}>
                  <span className="date-chip">{formatDate(o.deadlineDate)}</span>
                  <span className="date-title">{o.title}</span>
                  <Badge tone={OBLIGATION_STATE_LABELS[o.state].tone}>{OBLIGATION_STATE_LABELS[o.state].label}</Badge>
                </li>
              ))}
            </ul>
          )}
          <p className="small muted-note">Calculated by Lead Duty from your timeline. A passed date does not prove a step was skipped.</p>
        </Card>

        <Card title="Recent activity" actions={<button className="btn btn-small" onClick={() => navigate('case/timeline')}>Timeline</button>}>
          {recent.length === 0 ? (
            <p className="small">No dated events yet.</p>
          ) : (
            <ul className="activity">
              {recent.map((e) => (
                <li key={e.id}>
                  <span className={`dot dot-${e.status}`} aria-hidden="true" />
                  <span className="activity-main">
                    <span className="activity-title">{EVENT_CATALOG[e.type].label}</span>
                    <span className="small">
                      {formatDate(e.date)} · {STATUS_LABELS[e.status]} · {SOURCE_LABELS[e.source]}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid-dash">
        <Card title="Suggested next steps">
          {a.suggestedRequests.length === 0 ? (
            <p className="small">No requests suggested right now.</p>
          ) : (
            <ul className="task-list">
              {a.suggestedRequests.map((r) => (
                <li key={r.type}>
                  <div>
                    <p className="task-title">{REQUEST_LABELS[r.type]}</p>
                    <p className="small">{r.reason}</p>
                  </div>
                  <button className="btn btn-small" onClick={() => openFamilyTool('letters', r.type)}>
                    Draft this letter
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Outstanding">
          {open.length === 0 && a.missingDocuments.length === 0 && a.unknowns.length === 0 ? (
            <p className="small">Nothing outstanding.</p>
          ) : (
            <>
              {open.length > 0 && (
                <>
                  <h3 className="h3">Questions without a full answer</h3>
                  <ul className="list">{open.slice(0, 4).map(({ q }) => <li key={q.id}>{q.text}</li>)}</ul>
                </>
              )}
              {a.missingDocuments.length > 0 && (
                <>
                  <h3 className="h3">Records you do not have yet</h3>
                  <ul className="list">{a.missingDocuments.map((m) => <li key={m.id}>{m.label}</li>)}</ul>
                </>
              )}
              {a.unknowns.length > 0 && (
                <>
                  <h3 className="h3">Facts still unknown</h3>
                  <ul className="list">{a.unknowns.map((u) => <li key={u}>{u}</li>)}</ul>
                </>
              )}
            </>
          )}
        </Card>
      </div>

      <Card title="Does the housing rule possibly apply?" actions={<button className="btn btn-small" onClick={() => navigate('case/facts')}>Edit facts</button>}>
        <p>
          <Badge tone={tone}>{ELIGIBILITY_LABELS[elig.status]}</Badge>
        </p>
        <div className="grid-dash tight">
          {elig.reasons.length > 0 && (
            <div>
              <h3 className="h3">What supports it</h3>
              <ul className="list">{elig.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            </div>
          )}
          {(elig.blockers.length > 0 || elig.uncertainties.length > 0 || elig.clues.length > 0) && (
            <div>
              {elig.blockers.length > 0 && (
                <>
                  <h3 className="h3">Why it may not apply</h3>
                  <ul className="list">{elig.blockers.map((r) => <li key={r}>{r}</li>)}</ul>
                </>
              )}
              {elig.uncertainties.length > 0 && (
                <>
                  <h3 className="h3">Still uncertain</h3>
                  <ul className="list">{elig.uncertainties.map((r) => <li key={r}>{r}</li>)}</ul>
                </>
              )}
              {elig.clues.length > 0 && (
                <>
                  <h3 className="h3">Clues from documents</h3>
                  <ul className="list">{elig.clues.map((r) => <li key={r}>{r}</li>)}</ul>
                </>
              )}
            </div>
          )}
        </div>
      </Card>

      <Card title="All steps at a glance">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Step</th>
                <th scope="col">Status</th>
                <th scope="col">Due date</th>
              </tr>
            </thead>
            <tbody>
              {key.map((o) => (
                <tr key={o.ruleId}>
                  <td>{o.title}</td>
                  <td>
                    <Badge tone={OBLIGATION_STATE_LABELS[o.state].tone}>{OBLIGATION_STATE_LABELS[o.state].label}</Badge>
                  </td>
                  <td>{o.deadlineDate ? `${formatDate(o.deadlineDate)} (calculated${o.deadlineIsEstimate ? ', estimate' : ''})` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {a.issues.length > 0 && (
        <Card title="Things to double-check">
          <ul className="list">
            {a.issues.map((i) => (
              <li key={i.id}>
                <Badge tone={i.severity === 'warning' ? 'warn' : 'neutral'}>{i.kind === 'conflict' ? 'Check dates' : 'Note'}</Badge> {i.message}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
