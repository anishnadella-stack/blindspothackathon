import { useState } from 'react';
import { addEvent, removeEvent, updateEvent } from '../../domain/caseStore';
import { formatDate, todayISO } from '../../domain/dates';
import { EVENT_CATALOG, EVENT_TYPES_IN_ORDER } from '../../domain/eventCatalog';
import type { CaseAnalysis, CaseEvent, CaseEventType, FactSource, FactStatus, LeadCase } from '../../domain/types';
import { validateEventInput } from '../../domain/validation';
import { Badge, Card, EmptyState, Field, Notice } from '../components/common';
import { SOURCE_LABELS, STATUS_LABELS } from '../labels';

type Draft = { type: CaseEventType; date: string; status: FactStatus; source: FactSource; note: string };

const blank: Draft = { type: 'REPORT_SENT_TO_DESIGNATED_PARTY', date: '', status: 'claimed', source: 'user_reported', note: '' };

function EventForm({ initial, onSave, onCancel, submitLabel }: { initial: Draft; onSave: (d: Draft) => string | null; onCancel?: () => void; submitLabel: string }) {
  const [d, setD] = useState<Draft>(initial);
  const [error, setError] = useState<string | null>(null);
  const info = EVENT_CATALOG[d.type];
  const today = todayISO();
  const idp = initial === blank ? 'new' : 'edit';
  return (
    <form
      className="event-form"
      onSubmit={(e) => {
        e.preventDefault();
        const err = onSave(d);
        setError(err);
        if (!err && initial === blank) setD(blank);
      }}
    >
      <Field label="What happened?" htmlFor={`${idp}-type`}>
        <select id={`${idp}-type`} value={d.type} onChange={(e) => setD({ ...d, type: e.target.value as CaseEventType })}>
          {EVENT_TYPES_IN_ORDER.map((t) => (
            <option key={t} value={t}>
              {EVENT_CATALOG[t].label}
            </option>
          ))}
        </select>
      </Field>
      <p className="hint">{info.help}</p>
      {info.howToFind && <p className="hint"><strong>Where to find the date:</strong> {info.howToFind}</p>}
      <div className="grid-3">
        <Field label="Date (leave blank if unknown)" htmlFor={`${idp}-date`}>
          <input
            id={`${idp}-date`}
            type="date"
            max={today}
            value={d.date}
            onChange={(e) => setD({ ...d, date: e.target.value, status: e.target.value ? (d.status === 'unknown' ? 'claimed' : d.status) : 'unknown' })}
          />
        </Field>
        <Field label="Is the date confirmed?" htmlFor={`${idp}-status`} hint="Confirmed = shown on a document or in writing.">
          <select id={`${idp}-status`} value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as FactStatus })}>
            <option value="confirmed">Confirmed</option>
            <option value="claimed">Not yet confirmed</option>
            <option value="unknown">Date unknown</option>
          </select>
        </Field>
        <Field label="Source" htmlFor={`${idp}-source`}>
          <select id={`${idp}-source`} value={d.source} onChange={(e) => setD({ ...d, source: e.target.value as FactSource })}>
            {(['user_reported', 'document', 'written_confirmation'] as FactSource[]).map((s) => (
              <option key={s} value={s}>
                {SOURCE_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Note (optional)" htmlFor={`${idp}-note`}>
        <input id={`${idp}-note`} value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="inline">
        <button type="submit" className="btn btn-primary">
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function toFields(d: Draft): Partial<CaseEvent> {
  const date = d.date || null;
  return { type: d.type, date, status: date ? d.status : 'unknown', datePrecision: date ? 'exact' : 'unknown', source: d.source, note: d.note };
}

export function Timeline({ c, a }: { c: LeadCase; a: CaseAnalysis }) {
  const [editing, setEditing] = useState<string | null>(null);
  const today = todayISO();
  const sorted = [...c.events].sort((x, y) => (x.date ?? '9999') .localeCompare(y.date ?? '9999') || x.createdAt.localeCompare(y.createdAt));
  const issuesFor = (id: string) => a.issues.filter((i) => i.relatedEventIds.includes(id));

  const save = (d: Draft, eventId?: string): string | null => {
    const fields = toFields(d);
    const v = validateEventInput({ date: fields.date ?? null, status: fields.status!, datePrecision: fields.datePrecision! }, today);
    if (!v.ok) return v.errors.join(' ');
    try {
      if (eventId) {
        updateEvent(c.caseId, eventId, fields);
        setEditing(null);
      } else addEvent(c.caseId, d.type, fields);
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };

  return (
    <div className="stack">
      <Card title="Add an event">
        <EventForm initial={blank} onSave={(d) => save(d)} submitLabel="Add event" />
      </Card>

      <Card title="Case timeline">
        {sorted.length === 0 ? (
          <EmptyState title="No events yet">
            <p className="small">Start with the date the blood was drawn and the date you received the result.</p>
          </EmptyState>
        ) : (
          <ol className="timeline">
            {sorted.map((e) => {
              const info = EVENT_CATALOG[e.type];
              const issues = issuesFor(e.id);
              return (
                <li key={e.id} className={`timeline-item st-${e.status}`}>
                  {editing === e.id ? (
                    <EventForm
                      initial={{ type: e.type, date: e.date ?? '', status: e.status, source: e.source, note: e.note }}
                      onSave={(d) => save(d, e.id)}
                      onCancel={() => setEditing(null)}
                      submitLabel="Save changes"
                    />
                  ) : (
                    <>
                      <div className="timeline-date">{e.date ? formatDate(e.date) : 'Date unknown'}</div>
                      <div className="timeline-body">
                        <p className="timeline-title">{info.label}</p>
                        <p className="small">
                          <Badge tone={e.status === 'confirmed' ? 'ok' : e.status === 'claimed' ? 'info' : 'neutral'}>{STATUS_LABELS[e.status]}</Badge>{' '}
                          {SOURCE_LABELS[e.source]}
                          {e.documentIds.length > 0 && ` · ${e.documentIds.length} linked document${e.documentIds.length > 1 ? 's' : ''}`}
                        </p>
                        {e.note && <p className="small">{e.note}</p>}
                        {issues.map((i) => (
                          <p key={i.id} className="issue-inline">
                            {i.message}
                          </p>
                        ))}
                        <div className="inline">
                          <button className="btn btn-small" onClick={() => setEditing(e.id)}>
                            Edit
                          </button>
                          <button className="btn btn-small btn-danger-ghost" onClick={() => removeEvent(c.caseId, e.id)} aria-label={`Remove ${info.label}`}>
                            Remove
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </div>
  );
}
