import { useMemo, useState } from 'react';
import { addDocument, addEvent, formatDate, linkDocumentToEvent, todayISO, type CaseEventType, type FamilyToolProps, type FactStatus } from '../../api';
import { addCommunication, familyId, openQuestions, useFamilyData } from '../familyStore';
import type { LetterKind } from '../model';
import { buildLetterDraft, guessTopic, LETTER_LABELS, letterAsText, timelineAnswer, toTrackedQuestions, type QuestionSpec } from '../templates';
import { consumeLetterIntent } from '../intent';

function copy(text: string): Promise<boolean> {
  try {
    return navigator.clipboard.writeText(text).then(
      () => true,
      () => false,
    );
  } catch {
    return Promise.resolve(false);
  }
}

function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Rebuilds the numbered question list inside the body when the family edits questions. */
function replaceQuestionsInBody(body: string, questions: QuestionSpec[]): string {
  const numbered = questions
    .filter((q) => q.text.trim())
    .map((q, i) => `${i + 1}. ${q.text.trim()}`)
    .join('\n');
  const re = /(Please answer the following questions in writing:\n\n)([\s\S]*?)(\n\n)/;
  return re.test(body) ? body.replace(re, `$1${numbered}$3`) : body;
}

export function Letters({ leadCase: c, analysis: a }: FamilyToolProps) {
  const fam = useFamilyData(c.caseId);
  const open = openQuestions(fam);
  const options: LetterKind[] = useMemo(() => {
    const suggested = a.suggestedRequests.map((r) => r.type as LetterKind);
    return open.length ? [...suggested, 'FOLLOW_UP'] : suggested;
  }, [a.suggestedRequests, open.length]);
  const all = Object.keys(LETTER_LABELS) as LetterKind[];

  const [kind, setKind] = useState<LetterKind | ''>(() => consumeLetterIntent() ?? options[0] ?? '');
  const [followIds, setFollowIds] = useState<string[]>(() => open.filter(({ q }) => !timelineAnswer(c, q.topic)).map(({ q }) => q.id));
  const [draft, setDraft] = useState<{ subject: string; body: string; questions: QuestionSpec[]; recipient: string } | null>(null);
  const [meta, setMeta] = useState<{ missing: string[]; cautions: string[]; role: string } | null>(null);
  const [sentDate, setSentDate] = useState(todayISO());
  const [sentStatus, setSentStatus] = useState<FactStatus>('claimed');
  const [msg, setMsg] = useState<string | null>(null);

  const generate = (k: LetterKind) => {
    const fq = open.filter(({ q }) => followIds.includes(q.id)).map(({ q, comm }) => ({ text: q.text, askedOn: comm.date, topic: q.topic, need: q.need }));
    const d = buildLetterDraft(c, a, k, fq);
    setDraft({ subject: d.subject, body: d.body, questions: d.questions, recipient: d.recipientName });
    setMeta({ missing: d.missingFacts, cautions: d.cautions, role: d.recipientRole });
    setMsg(null);
  };

  const setQuestions = (qs: QuestionSpec[]) => draft && setDraft({ ...draft, questions: qs, body: replaceQuestionsInBody(draft.body, qs) });

  const record = () => {
    if (!draft || !kind) return;
    const today = todayISO();
    if (sentDate && sentDate > today) {
      setMsg('The date sent cannot be in the future.');
      return;
    }
    const evType: CaseEventType = kind === 'REQUEST_VERIFICATION' ? 'REPORT_SENT_TO_DESIGNATED_PARTY' : 'COMMUNICATION_SENT';
    const date = sentDate || null;
    const ev = addEvent(c.caseId, evType, { date, status: date ? sentStatus : 'unknown', datePrecision: date ? 'exact' : 'unknown', source: 'user_reported', note: `Letter: ${draft.subject}` });
    const doc = addDocument(c.caseId, { kind: 'letter_sent', label: `Letter: ${draft.subject}`, origin: 'reported', note: 'Full text is saved in Lead Duty (Letters or Response Checker).' });
    linkDocumentToEvent(c.caseId, doc.id, ev.id);
    const cleaned = draft.questions.filter((q) => q.text.trim());
    addCommunication(c.caseId, {
      id: familyId('comm'),
      direction: 'sent',
      date,
      dateStatus: date ? sentStatus : 'unknown',
      counterpartRole: (meta?.role as never) ?? null,
      counterpartName: draft.recipient,
      subject: draft.subject,
      body: draft.body,
      letterKind: kind,
      questions: toTrackedQuestions(cleaned),
      inReplyTo: null,
      eventId: ev.id,
      documentId: doc.id,
      createdAt: new Date().toISOString(),
    });
    setMsg(`Saved. The letter was added to your timeline${date ? ` on ${formatDate(date)}` : ''} and its ${cleaned.length} question${cleaned.length === 1 ? ' is' : 's are'} now tracked under Follow-ups.`);
    setDraft(null);
  };

  const sent = fam.communications.filter((x) => x.direction === 'sent');

  return (
    <div className="stack">
      <section className="card">
        <h3 className="card-title">1. Choose a letter</h3>
        {options.length === 0 && <p className="small">Lead Duty has no suggested letters right now. You can still pick any letter below.</p>}
        <div className="field">
          <label htmlFor="letter-kind">Which letter?</label>
          <select id="letter-kind" value={kind} onChange={(e) => { setKind(e.target.value as LetterKind); setDraft(null); }}>
            <option value="" disabled>
              Choose a letter
            </option>
            {options.length > 0 && (
              <optgroup label="Suggested for this case">
                {options.map((k) => (
                  <option key={k} value={k}>
                    {LETTER_LABELS[k]}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="All letters">
              {all.filter((k) => !options.includes(k)).map((k) => (
                <option key={k} value={k}>
                  {LETTER_LABELS[k]}
                </option>
              ))}
            </optgroup>
          </select>
          {kind && a.suggestedRequests.find((r) => r.type === kind) && <p className="hint">Why: {a.suggestedRequests.find((r) => r.type === kind)!.reason}</p>}
        </div>
        {kind === 'FOLLOW_UP' && (
          <fieldset className="field">
            <legend>Which unanswered questions should the follow-up include?</legend>
            {open.length === 0 ? (
              <p className="small">There are no open questions from letters you saved.</p>
            ) : (
              open.map(({ q, comm }) => (
                <label key={q.id} className="radio">
                  <input type="checkbox" checked={followIds.includes(q.id)} onChange={(e) => setFollowIds(e.target.checked ? [...followIds, q.id] : followIds.filter((x) => x !== q.id))} />
                  <span>
                    {q.text} <span className="small">(asked {comm.date ? formatDate(comm.date) : 'on an unknown date'})</span>
                    {timelineAnswer(c, q.topic) && <span className="small block-note">{timelineAnswer(c, q.topic)} You may not need to ask again.</span>}
                  </span>
                </label>
              ))
            )}
          </fieldset>
        )}
        <button className="btn btn-primary" disabled={!kind} onClick={() => kind && generate(kind)}>
          {draft ? 'Start over from the case facts' : 'Write a draft'}
        </button>
      </section>

      {draft && meta && (
        <section className="card">
          <h3 className="card-title">2. Review and edit</h3>
          <p className="small">
            The draft uses only facts from your case. Anything in [square brackets] is missing: replace it before sending. You can change any word.
            Lead Duty does not send anything; you send the letter yourself.
          </p>
          {meta.missing.length > 0 && (
            <div className="notice notice-warn" role="status">
              <strong>Facts the draft could not fill in:</strong>
              <ul className="list">{meta.missing.map((m) => <li key={m}>{m}</li>)}</ul>
            </div>
          )}
          {meta.cautions.map((m) => (
            <div key={m} className="notice" role="status">
              {m}
            </div>
          ))}
          <div className="field">
            <label htmlFor="letter-recipient">To</label>
            <input id="letter-recipient" value={draft.recipient} onChange={(e) => setDraft({ ...draft, recipient: e.target.value, body: draft.body.replace(`Dear ${draft.recipient},`, `Dear ${e.target.value},`) })} />
          </div>
          <div className="field">
            <label htmlFor="letter-subject">Subject</label>
            <input id="letter-subject" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
          </div>
          <fieldset className="field">
            <legend>Questions to track</legend>
            <p className="hint">These are tracked so the Response Checker can look for answers. Editing them also updates the numbered list in the letter.</p>
            <ol className="q-edit">
              {draft.questions.map((q, i) => (
                <li key={i}>
                  <input
                    aria-label={`Question ${i + 1}`}
                    value={q.text}
                    onChange={(e) => setQuestions(draft.questions.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                  />
                  <button className="btn btn-small btn-danger-ghost" aria-label={`Remove question ${i + 1}`} onClick={() => setQuestions(draft.questions.filter((_, j) => j !== i))}>
                    Remove
                  </button>
                </li>
              ))}
            </ol>
            <button className="btn btn-small" onClick={() => setQuestions([...draft.questions, { text: '', topic: 'other', need: 'info' }])}>
              Add a question
            </button>
          </fieldset>
          <div className="field">
            <label htmlFor="letter-body">Letter text</label>
            <textarea
              id="letter-body"
              className="letter-body doc-paper"
              rows={18}
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              onBlur={() => setDraft({ ...draft, questions: draft.questions.map((q) => (q.topic === 'other' && q.text ? { ...q, ...guessTopic(q.text) } : q)) })}
            />
          </div>
          <div className="inline">
            <button className="btn" onClick={async () => setMsg((await copy(letterAsText(draft))) ? 'Copied to the clipboard.' : 'Could not copy automatically. Select the text and copy it.')}>
              Copy letter
            </button>
            <button className="btn" onClick={() => downloadText(`Letter ${todayISO()}.txt`, letterAsText(draft))}>
              Download as text
            </button>
          </div>

          <h3 className="card-title" style={{ marginTop: '1.25rem' }}>
            3. After you send it
          </h3>
          <p className="small">Record the letter so it appears on your timeline and its questions are tracked. Keep a copy and any mailing receipt.</p>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="letter-date">Date sent</label>
              <input id="letter-date" type="date" max={todayISO()} value={sentDate} onChange={(e) => setSentDate(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="letter-status">Can you prove the date?</label>
              <select id="letter-status" value={sentStatus} onChange={(e) => setSentStatus(e.target.value as FactStatus)}>
                <option value="confirmed">Yes (sent email, mailing receipt)</option>
                <option value="claimed">Not yet</option>
              </select>
            </div>
          </div>
          <button className="btn btn-primary" onClick={record}>
            I sent this letter: save it
          </button>
        </section>
      )}

      {msg && (
        <div className="notice notice-ok" role="status">
          {msg}
        </div>
      )}

      <section className="card">
        <h3 className="card-title">Letters you sent</h3>
        {sent.length === 0 ? (
          <p className="small">None saved yet.</p>
        ) : (
          <ul className="list">
            {sent.map((s) => (
              <li key={s.id}>
                <strong>{s.subject}</strong> <span className="small">to {s.counterpartName}, {s.date ? formatDate(s.date) : 'date unknown'} · {s.questions.length} questions</span>
                <details>
                  <summary className="small">Show text</summary>
                  <pre className="letter-pre">{s.body}</pre>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
