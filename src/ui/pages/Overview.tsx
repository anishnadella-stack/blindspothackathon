import { ELIGIBILITY_LABELS } from '../../domain/eligibility';
import { formatDate } from '../../domain/dates';
import type { CaseAnalysis, LeadCase } from '../../domain/types';
import { Badge, Card, Notice } from '../components/common';
import { navigate } from '../hooks';
import { OBLIGATION_STATE_LABELS, SOURCE_LABELS, STATUS_LABELS } from '../labels';

const REQUEST_LABELS: Record<string, string> = {
  REQUEST_VERIFICATION: 'Report the result and ask for verification',
  REQUEST_VERIFICATION_DATE: 'Ask for the date verification occurred',
  REQUEST_INVESTIGATION_STATUS: 'Ask whether the environmental investigation happened',
  REQUEST_INVESTIGATION_RESULTS: 'Ask for the investigation results and report',
  REQUEST_HAZARD_REDUCTION_RECORDS: 'Ask for proof of repairs and the clearance report',
  REQUEST_REPORTING_CONFIRMATION: 'Ask for confirmation of reports to the health department and HUD',
  REQUEST_ASSISTANCE_HUD: 'Ask the HUD field office for help getting information',
};
export { REQUEST_LABELS };

export function Overview({ c, a }: { c: LeadCase; a: CaseAnalysis }) {
  const elig = a.eligibility;
  const tone = elig.status === 'likely' ? 'ok' : elig.status === 'unlikely' ? 'muted' : 'neutral';
  const key = a.obligations.filter((o) => !o.ruleId.startsWith('DOCUMENTATION_'));
  const qn = a.qualifyingNotification;

  return (
    <div className="stack">
      {c.isDemo && <Notice>This is a demo case with made-up information. Feel free to change anything.</Notice>}

      <Card title="Does the housing rule possibly apply?" actions={<button className="btn btn-small" onClick={() => navigate('case/facts')}>Edit facts</button>}>
        <p>
          <Badge tone={tone}>{ELIGIBILITY_LABELS[elig.status]}</Badge>
        </p>
        {elig.reasons.length > 0 && (
          <>
            <h3 className="h3">What supports it</h3>
            <ul className="list">{elig.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          </>
        )}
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
      </Card>

      <Card title="The event that starts the 15-day investigation period">
        {qn.date ? (
          <p>
            <strong>{formatDate(qn.date)}</strong> <Badge tone={qn.status === 'confirmed' ? 'ok' : 'info'}>{qn.status ? STATUS_LABELS[qn.status] : ''}</Badge>{' '}
            <span className="small">{qn.source ? SOURCE_LABELS[qn.source] : ''}</span>
          </p>
        ) : (
          <p>
            <Badge>Not established</Badge> No verification or direct notification date is recorded. The 15-day period starts only when a doctor or health
            department notifies the housing agency/owner, or verifies a report you sent. Sending a report does not start it.
          </p>
        )}
      </Card>

      <Card title="Suggested next steps">
        {a.suggestedRequests.length === 0 ? (
          <p className="small">No requests suggested right now.</p>
        ) : (
          <ul className="list">
            {a.suggestedRequests.map((r) => (
              <li key={r.type}>
                <strong>{REQUEST_LABELS[r.type]}</strong>
                <br />
                <span className="small">{r.reason}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="small">
          Letters for these requests are prepared in <button className="link-btn" onClick={() => navigate('case/family')}>Family tools</button>.
        </p>
      </Card>

      <Card title="Steps at a glance" actions={<button className="btn btn-small" onClick={() => navigate('case/deadlines')}>See details</button>}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Step</th>
              <th scope="col">Status</th>
              <th scope="col">Date</th>
            </tr>
          </thead>
          <tbody>
            {key.map((o) => (
              <tr key={o.ruleId}>
                <td>{o.title}</td>
                <td>
                  <Badge tone={OBLIGATION_STATE_LABELS[o.state].tone}>{OBLIGATION_STATE_LABELS[o.state].label}</Badge>
                </td>
                <td>{o.deadlineDate ? `${formatDate(o.deadlineDate)}${o.deadlineIsEstimate ? ' (estimate)' : ''}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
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

      <Card title="Missing information">
        {a.unknowns.length === 0 ? <p className="small">Nothing important is missing.</p> : <ul className="list">{a.unknowns.map((u) => <li key={u}>{u}</li>)}</ul>}
      </Card>
    </div>
  );
}
