import { useState } from 'react';
import { formatDate, OBLIGATION_STATE_LABELS, openFamilyTool, todayISO, type FamilyToolProps } from '../../api';
import { addReminder, allQuestions, familyId, openQuestions, removeReminder, updateQuestion, updateReminder, useFamilyData } from '../familyStore';
import type { QuestionStatus } from '../model';
import { timelineAnswer } from '../templates';

const Q_LABELS: Record<QuestionStatus, string> = {
  awaiting: 'Waiting for a reply',
  appears_answered: 'Appears answered',
  partly_answered: 'Partly answered',
  not_addressed: 'Not addressed in the reply',
  resolved_by_family: 'Resolved (marked by you)',
};
const Q_TONE: Record<QuestionStatus, string> = { awaiting: 'neutral', appears_answered: 'ok', partly_answered: 'info', not_addressed: 'warn', resolved_by_family: 'ok' };

function daysSince(d: string | null): number | null {
  if (!d) return null;
  const ms = Date.parse(`${todayISO()}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

export function FollowUps({ leadCase: c, analysis: a }: FamilyToolProps) {
  const fam = useFamilyData(c.caseId);
  const qs = allQuestions(fam);
  const open = openQuestions(fam);
  const [label, setLabel] = useState('');
  const [target, setTarget] = useState('');
  const [link, setLink] = useState<string[]>([]);
  const ruleDates = a.obligations.filter((o) => o.deadlineDate && o.state !== 'COMPLETION_REPORTED' && o.state !== 'NOT_ESTABLISHED');
  const history = [...fam.communications].sort((x, y) => (x.date ?? '9999').localeCompare(y.date ?? '9999'));
  const reminders = [...fam.reminders].sort((x, y) => Number(x.done) - Number(y.done) || (x.targetDate ?? '9999').localeCompare(y.targetDate ?? '9999'));

  const unchecked = fam.communications.filter((m) => m.direction === 'received' && !fam.checks.some((k) => k.commId === m.id && k.reviewed));
  return (
    <div className="stack">
      {unchecked.length > 0 && (
        <div className="notice notice-warn" role="status">
          You have {unchecked.length} repl{unchecked.length === 1 ? 'y' : 'ies'} that {unchecked.length === 1 ? 'has' : 'have'} not been checked, so the
          question statuses below may be out of date.{' '}
          <button className="link-btn" onClick={() => openFamilyTool('checker')}>
            Check {unchecked.length === 1 ? 'it' : 'them'} now
          </button>
        </div>
      )}
      <section className="card">
        <h3 className="card-title">Questions still open ({open.length})</h3>
        {qs.length === 0 ? (
          <p className="small">When you save a letter you sent, its questions appear here.</p>
        ) : (
          <ul className="fu-list">
            {qs.map(({ q, comm, firstAsked }) => {
              const age = daysSince(firstAsked ?? comm.date);
              return (
                <li key={q.id} className="fu-item">
                  <div>
                    <p className="fu-q">{q.text}</p>
                    <p className="small">
                      {firstAsked && firstAsked !== comm.date ? `First asked ${formatDate(firstAsked)}; asked again ` : 'Asked '}
                      {comm.date ? formatDate(comm.date) : 'on an unknown date'} in “{comm.subject}”
                      {age !== null && q.status !== 'appears_answered' && q.status !== 'resolved_by_family' ? ` · ${age} day${age === 1 ? '' : 's'} ago` : ''}
                    </p>
                    {q.answerQuote && <blockquote className="reply-quote">“{q.answerQuote}”</blockquote>}
                    {q.status !== 'appears_answered' && q.status !== 'resolved_by_family' && timelineAnswer(c, q.topic) && (
                      <p className="small block-note">{timelineAnswer(c, q.topic)} If that answers it, mark it resolved.</p>
                    )}
                  </div>
                  <div className="fu-side">
                    <span className={`badge badge-${Q_TONE[q.status]}`}>{Q_LABELS[q.status]}</span>
                    <label className="sr-only" htmlFor={`fu-${q.id}`}>
                      Change status
                    </label>
                    <select id={`fu-${q.id}`} value={q.status} onChange={(e) => updateQuestion(c.caseId, q.id, { status: e.target.value as QuestionStatus })}>
                      {(Object.keys(Q_LABELS) as QuestionStatus[]).map((s) => (
                        <option key={s} value={s}>
                          {Q_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {open.length > 0 && (
          <button className="btn" onClick={() => openFamilyTool('letters', 'FOLLOW_UP')}>
            Draft a follow-up letter
          </button>
        )}
      </section>

      <section className="card">
        <h3 className="card-title">Your reminders</h3>
        <p className="small">
          These are dates <strong>you</strong> choose, for example to check whether a reply arrived. They are personal reminders, not legal deadlines.
          Lead Duty does not send notifications; check this page.
        </p>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="rem-label">Reminder</label>
            <input id="rem-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Call the housing agency if no reply" />
          </div>
          <div className="field">
            <label htmlFor="rem-date">My target date (optional)</label>
            <input id="rem-date" type="date" value={target} onChange={(e) => setTarget(e.target.value)} />
          </div>
        </div>
        {open.length > 0 && (
          <fieldset className="field">
            <legend>Related questions (optional)</legend>
            {open.map(({ q }) => (
              <label key={q.id} className="radio">
                <input type="checkbox" checked={link.includes(q.id)} onChange={(e) => setLink(e.target.checked ? [...link, q.id] : link.filter((x) => x !== q.id))} /> {q.text}
              </label>
            ))}
          </fieldset>
        )}
        <button
          className="btn btn-primary"
          disabled={!label.trim()}
          onClick={() => {
            addReminder(c.caseId, { id: familyId('rem'), label: label.trim(), targetDate: target || null, done: false, relatedQuestionIds: link, createdAt: new Date().toISOString() });
            setLabel('');
            setTarget('');
            setLink([]);
          }}
        >
          Add reminder
        </button>
        {reminders.length > 0 && (
          <ul className="fu-list" aria-label="Reminders">
            {reminders.map((r) => (
              <li key={r.id} className={`fu-item ${r.done ? 'fu-done' : ''}`}>
                <label className="radio">
                  <input type="checkbox" checked={r.done} onChange={(e) => updateReminder(c.caseId, r.id, { done: e.target.checked })} />
                  <span>
                    {r.label}
                    <span className="small">
                      {' '}
                      · {r.targetDate ? `my target: ${formatDate(r.targetDate)}` : 'no date'}
                      {r.targetDate && !r.done && r.targetDate < todayISO() ? ' (target date has passed)' : ''}
                    </span>
                  </span>
                </label>
                <span className="badge badge-muted">Personal reminder</span>
                <button className="btn btn-small btn-danger-ghost" onClick={() => removeReminder(c.caseId, r.id)} aria-label={`Remove reminder ${r.label}`}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h3 className="card-title">Dates from the rule</h3>
        <p className="small">
          Calculated by Lead Duty’s rules engine from events on your timeline, with the source citation. They are separate from your reminders. A
          passed date does not prove a step was skipped.
        </p>
        {ruleDates.length === 0 ? (
          <p className="small">No rule dates can be calculated from your timeline yet. See Steps &amp; dates for why.</p>
        ) : (
          <ul className="list">
            {ruleDates.map((o) => (
              <li key={o.ruleId}>
                <strong>{o.title}</strong>: {formatDate(o.deadlineDate)}
                {o.deadlineIsEstimate ? ' (estimate)' : ''} <span className={`badge badge-${OBLIGATION_STATE_LABELS[o.state].tone}`}>{OBLIGATION_STATE_LABELS[o.state].label}</span>{' '}
                <span className="small">· {o.citation}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h3 className="card-title">Letters and replies</h3>
        {history.length === 0 ? (
          <p className="small">Nothing recorded yet.</p>
        ) : (
          <ol className="list">
            {history.map((h) => {
              const check = fam.checks.find((k) => k.commId === h.id && k.reviewed);
              return (
                <li key={h.id}>
                  <strong>{h.direction === 'sent' ? 'Sent' : 'Received'}</strong> {h.date ? formatDate(h.date) : '(date unknown)'}: {h.subject}{' '}
                  <span className="small">
                    {h.direction === 'sent' ? `to ${h.counterpartName}` : `from ${h.counterpartName}`}
                    {h.direction === 'received' ? (check ? ' · checked' : ' · not checked yet') : ''}
                  </span>
                  {h.direction === 'received' && !check && (
                    <>
                      {' '}
                      <button className="link-btn small" onClick={() => openFamilyTool('checker')}>
                        Check this reply
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
