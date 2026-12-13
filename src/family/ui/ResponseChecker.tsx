import { useState } from 'react';
import {
  addDocument,
  addEvent,
  EVENT_CATALOG,
  formatDate,
  linkDocumentToEvent,
  takePendingPayload,
  todayISO,
  type CaseEventType,
  type FamilyToolProps,
} from '../../api';
import { addCommunication, familyId, openQuestions, saveCheck, updateQuestion, useFamilyData } from '../familyStore';
import type { Communication, Finding, QuestionResult, ResponseCheck } from '../model';
import { checkResponse } from '../responseChecker';
import { extractPdfText } from '../pdfText';

const KIND_LABELS: Record<Finding['kind'], string> = {
  date: 'Dates mentioned',
  commitment: 'Promised actions',
  document: 'Documents mentioned',
  next_step: 'Things the reply asks you to do',
  ambiguity: 'General wording to clarify',
  inconsistency: 'Does not match your records',
};
const CONF = { high: 'High', medium: 'Medium', low: 'Low' } as const;
const KIND_ORDER: Finding['kind'][] = ['inconsistency', 'commitment', 'date', 'document', 'next_step', 'ambiguity'];

const STATUS_LABELS: Record<QuestionResult['status'], string> = {
  appears_answered: 'Appears answered',
  partly_answered: 'Partly answered',
  not_addressed: 'Not addressed',
};
const STATUS_TONE: Record<QuestionResult['status'], string> = { appears_answered: 'ok', partly_answered: 'info', not_addressed: 'warn' };

/** Events a family may choose to add to the timeline from a reply's statements. */
const ADDABLE: CaseEventType[] = ['VERIFICATION_OCCURRED', 'INVESTIGATION_COMPLETED', 'HAZARD_REDUCTION_COMPLETED', 'REPORTED_TO_HEALTH_DEPT', 'REPORTED_TO_HUD', 'REPORT_RECEIVED_BY_DESIGNATED_PARTY'];

export function ResponseChecker({ leadCase: c }: FamilyToolProps) {
  useState(() => takePendingPayload('checker'));
  const fam = useFamilyData(c.caseId);
  const received = fam.communications.filter((x) => x.direction === 'received');
  const sent = fam.communications.filter((x) => x.direction === 'sent');
  const unchecked = received.filter((r) => !fam.checks.some((k) => k.commId === r.id && k.reviewed));

  const [source, setSource] = useState<string>(unchecked[0]?.id ?? 'new');
  const [text, setText] = useState('');
  const [from, setFrom] = useState(c.parties.find((p) => p.role === 'housing_agency')?.name ?? '');
  const [date, setDate] = useState(todayISO());
  const [inReplyTo, setInReplyTo] = useState<string>(sent[sent.length - 1]?.id ?? '');
  const [result, setResult] = useState<{ check: ResponseCheck; commId: string | null } | null>(null);
  const [toAdd, setToAdd] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const existing = received.find((r) => r.id === source);
  const replyText = existing ? existing.body : text;
  const replyDate = existing ? existing.date ?? todayISO() : date;

  const run = () => {
    setMsg(null);
    setError(null);
    if (!replyText.trim()) {
      setError('Paste or type the reply first.');
      return;
    }
    if (!existing && date > todayISO()) {
      setError('The date received cannot be in the future.');
      return;
    }
    const replyTo = existing ? existing.inReplyTo : inReplyTo || null;
    const questions = openQuestions(fam)
      .filter(({ comm }) => !replyTo || comm.id === replyTo)
      .map(({ q, comm }) => ({ q, commId: comm.id }));
    const out = checkResponse({ text: replyText, responseDate: replyDate, questions, leadCase: c });
    setResult({ check: { id: familyId('chk'), commId: existing?.id ?? '', checkedAt: new Date().toISOString(), ...out, reviewed: false }, commId: existing?.id ?? null });
    setToAdd({});
  };

  const [reading, setReading] = useState(false);
  const loadFile = async (f: File | undefined) => {
    setError(null);
    setMsg(null);
    if (!f) return;
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
      if (f.size > 15 * 1024 * 1024) {
        setError('That PDF is larger than 15 MB.');
        return;
      }
      setReading(true);
      try {
        const r = await extractPdfText(f);
        setText(r.text);
        setMsg(
          r.looksScanned
            ? 'This PDF has little or no readable text. It is probably a scan or photo, which Lead Duty cannot read. Please type the words of the reply into the box.'
            : `Read the text of ${r.pages} page(s) on this device. Check it in the box below and fix anything that came out wrong before checking.`,
        );
      } catch {
        setError('Lead Duty could not read this PDF. Please type or paste the words of the reply.');
      } finally {
        setReading(false);
      }
      return;
    }
    if (!/text|plain/.test(f.type) && !/\.txt$/i.test(f.name)) {
      setError('Only PDF and plain text (.txt) files can be read here. For a photo of a letter, type the words of the reply, and add the photo under Documents.');
      return;
    }
    setText(await f.text());
  };

  const setFinding = (id: string, fields: Partial<Finding>) =>
    result && setResult({ ...result, check: { ...result.check, findings: result.check.findings.map((f) => (f.id === id ? { ...f, ...fields } : f)) } });
  const setQR = (id: string, status: QuestionResult['status']) =>
    result && setResult({ ...result, check: { ...result.check, questionResults: result.check.questionResults.map((r) => (r.questionId === id ? { ...r, status } : r)) } });

  const save = () => {
    if (!result) return;
    try {
      let commId = result.commId;
      let comm: Communication | undefined = existing;
      if (!commId) {
        const ev = addEvent(c.caseId, 'COMMUNICATION_RECEIVED', { date, status: 'confirmed', datePrecision: 'exact', source: 'document', note: `Reply from ${from || 'unknown sender'}` });
        const doc = addDocument(c.caseId, { kind: 'response_received', label: `Reply from ${from || 'unknown sender'} (${formatDate(date)})`, origin: 'reported', note: 'Full text is saved in Lead Duty (Letters or Response Checker).' });
        linkDocumentToEvent(c.caseId, doc.id, ev.id);
        comm = {
          id: familyId('comm'),
          direction: 'received',
          date,
          dateStatus: 'confirmed',
          counterpartRole: null,
          counterpartName: from || 'Unknown sender',
          subject: `Reply from ${from || 'unknown sender'}`,
          body: text,
          letterKind: null,
          questions: [],
          inReplyTo: inReplyTo || null,
          eventId: ev.id,
          documentId: doc.id,
          createdAt: new Date().toISOString(),
        };
        addCommunication(c.caseId, comm);
        commId = comm.id;
      }
      for (const r of result.check.questionResults) {
        updateQuestion(c.caseId, r.questionId, { status: r.status, answeredByCommId: commId, answerQuote: r.quote });
      }
      const added: string[] = [];
      for (const f of result.check.findings) {
        if (!toAdd[f.id] || !f.relatedEventType || f.dismissed) continue;
        const ev = addEvent(c.caseId, f.relatedEventType as CaseEventType, {
          date: f.date,
          status: f.date ? 'claimed' : 'unknown',
          datePrecision: f.date ? 'exact' : 'unknown',
          source: 'document',
          note: `From a reply: “${f.quote}”`,
          documentIds: comm?.documentId ? [comm.documentId] : [],
        });
        if (comm?.documentId) linkDocumentToEvent(c.caseId, comm.documentId, ev.id);
        added.push(EVENT_CATALOG[f.relatedEventType as CaseEventType].label);
      }
      saveCheck(c.caseId, { ...result.check, commId: commId!, reviewed: true });
      setMsg(`Saved. Question statuses were updated${added.length ? ` and ${added.length} event${added.length > 1 ? 's were' : ' was'} added to your timeline as not yet confirmed (${added.join(', ')})` : ''}. See Follow-ups for what is still open.`);
      setResult(null);
      setText('');
      setSource('new');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const findings = result?.check.findings ?? [];

  return (
    <div className="stack">
      {!result && (
      <section className="card">
        <h3 className="card-title">1. The reply</h3>
        <div className="field">
          <label htmlFor="rc-source">Which reply?</label>
          <select id="rc-source" value={source} onChange={(e) => { setSource(e.target.value); setResult(null); }}>
            {received.map((r) => (
              <option key={r.id} value={r.id}>
                {r.subject} ({r.date ? formatDate(r.date) : 'date unknown'}){fam.checks.some((k) => k.commId === r.id && k.reviewed) ? ', checked' : ''}
              </option>
            ))}
            <option value="new">A new reply (paste it)</option>
          </select>
        </div>
        {existing ? (
          <blockquote className="reply-quote">{existing.body}</blockquote>
        ) : (
          <>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="rc-from">From</label>
                <input id="rc-from" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="Housing agency, owner, property manager" />
              </div>
              <div className="field">
                <label htmlFor="rc-date">Date on the reply (or date received)</label>
                <input id="rc-date" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            </div>
            {sent.length > 0 && (
              <div className="field">
                <label htmlFor="rc-reply-to">It answers which of your letters?</label>
                <select id="rc-reply-to" value={inReplyTo} onChange={(e) => setInReplyTo(e.target.value)}>
                  <option value="">Not sure (check against all open questions)</option>
                  {sent.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.subject} ({s.date ? formatDate(s.date) : 'date unknown'})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="field">
              <label htmlFor="rc-text">Text of the reply</label>
              <p className="hint">Paste an email or type the words of a letter. You can also load a PDF or .txt file; its text is read on this device and shown here so you can correct it first.</p>
              <textarea id="rc-text" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
            </div>
            <input type="file" accept=".txt,text/plain,.pdf,application/pdf" aria-label="Load the reply from a PDF or text file" onChange={(e) => loadFile(e.target.files?.[0])} />
            {reading && <p className="small" role="status">Reading the PDF on this device…</p>}
          </>
        )}
        {error && (
          <div className="notice notice-error" role="alert">
            {error}
          </div>
        )}
        <div style={{ marginTop: '0.75rem' }}>
          <button className="btn btn-primary" onClick={run}>
            Check this reply
          </button>
        </div>
        {sent.length === 0 && <p className="small">Tip: save the letters you send under Letters. Then the checker can see which of your questions a reply answers.</p>}
      </section>
      )}

      {result && (
        <div className="rc-grid">
          <aside className="card rc-source" aria-labelledby="rc-orig">
            <div className="card-head">
              <h3 className="card-title" id="rc-orig">Original reply</h3>
              <button className="btn btn-small" onClick={() => setResult(null)}>
                Change reply
              </button>
            </div>
            <p className="small">{existing ? `${existing.counterpartName}, ${existing.date ? formatDate(existing.date) : 'date unknown'}` : `${from || 'Unknown sender'}, ${formatDate(date)}`} · kept unchanged</p>
            <div className="doc-paper rc-text">{replyText}</div>
          </aside>
          <div className="stack rc-results">
          <section className="card">
            <h3 className="card-title">Summary</h3>
            <p className="small">Written by Lead Duty from the reply, which is kept unchanged. It is an aid to reading, not a judgment about whether the reply is adequate. Lead Duty reads replies by looking for words and dates; it can miss or misread things, so check each point.</p>
            <ul className="list">{result.check.summary.map((s) => <li key={s}>{s}</li>)}</ul>
          </section>

          {result.check.questionResults.length > 0 && (
            <section className="card">
              <h3 className="card-title">Your questions</h3>
              <p className="small">Change any status if you read the reply differently. You know the situation best.</p>
              <ul className="qr-list">
                {result.check.questionResults.map((r) => (
                  <li key={r.questionId} className="qr">
                    <p className="qr-q">{r.questionText}</p>
                    <div className="two-col">
                      <div>
                        <p className="label-quote">What the reply says</p>
                        {r.quote ? <blockquote className="reply-quote">“{r.quote}”</blockquote> : <p className="small">Nothing found on this point.</p>}
                      </div>
                      <div>
                        <p className="label-interp">Lead Duty’s reading</p>
                        <p className="small">{r.interpretation}</p>
                        <p className="conf">
                          Confidence: <strong>{CONF[r.confidence ?? 'medium']}</strong> · You can change the status.
                        </p>
                        <label className="small" htmlFor={`qs-${r.questionId}`}>
                          Status
                        </label>
                        <select id={`qs-${r.questionId}`} value={r.status} onChange={(e) => setQR(r.questionId, e.target.value as QuestionResult['status'])} className={`status-${STATUS_TONE[r.status]}`}>
                          {(Object.keys(STATUS_LABELS) as QuestionResult['status'][]).map((s) => (
                            <option key={s} value={s}>
                              {STATUS_LABELS[s]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card">
            <h3 className="card-title">Dates, promises and wording to clarify</h3>
            {findings.length === 0 && <p className="small">No dates, promises, documents or unclear wording were found.</p>}
            {KIND_ORDER.filter((k) => findings.some((f) => f.kind === k)).map((k) => (
              <div key={k} className="finding-group">
                <h4 className="h3">{KIND_LABELS[k]}</h4>
                <ul className="finding-list">
                  {findings
                    .filter((f) => f.kind === k)
                    .map((f) => (
                      <li key={f.id} className={`finding ${f.dismissed ? 'finding-dismissed' : ''} finding-${f.kind}`}>
                        <p className="label-quote">The reply says</p>
                        <blockquote className="reply-quote">“{f.quote}”</blockquote>
                        <p className="label-interp">Lead Duty’s reading</p>
                        <p className="small">{f.interpretation}</p>
                        <p className="conf">
                          Confidence: <strong>{CONF[f.confidence ?? 'medium']}</strong> · Please check this against the reply.
                          {f.matchesTimeline && ' This date already matches your timeline.'}
                        </p>
                        {f.dateNote && <p className="small">{f.dateNote}</p>}
                        <div className="inline">
                          {(f.kind === 'date' || f.kind === 'commitment' || f.kind === 'inconsistency') && (
                            <label className="small">
                              Date{' '}
                              <input type="date" value={f.date ?? ''} onChange={(e) => setFinding(f.id, { date: e.target.value || null })} aria-label="Correct the date" />
                            </label>
                          )}
                          {f.kind === 'date' && f.date && !f.matchesTimeline && f.relatedEventType && ADDABLE.includes(f.relatedEventType as CaseEventType) && !f.relatedEventType.startsWith('COMM') && (
                            <label className="radio small">
                              <input type="checkbox" checked={!!toAdd[f.id]} onChange={(e) => setToAdd({ ...toAdd, [f.id]: e.target.checked })} />
                              Add “{EVENT_CATALOG[f.relatedEventType as CaseEventType].label}” to my timeline (not yet confirmed)
                            </label>
                          )}
                          <button className="btn btn-small btn-ghost" onClick={() => setFinding(f.id, { dismissed: !f.dismissed })}>
                            {f.dismissed ? 'Restore' : 'Not relevant'}
                          </button>
                        </div>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </section>

          <section className="card">
            <h3 className="card-title">Save to your case</h3>
            <p className="small">
              Saving records the reply on your timeline (if it is new), updates your question statuses and adds only the events you ticked. Nothing
              is sent to anyone.
            </p>
            <button className="btn btn-primary" onClick={save}>
              Save results
            </button>
          </section>
          </div>
        </div>
      )}

      {msg && (
        <div className="notice notice-ok" role="status">
          {msg}
        </div>
      )}
    </div>
  );
}
