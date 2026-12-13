import { useState } from 'react';
import { addDocument, linkDocumentToEvent, removeDocument, unlinkDocumentFromEvent, updateDocument } from '../../domain/caseStore';
import { formatDate } from '../../domain/dates';
import { EVENT_CATALOG } from '../../domain/eventCatalog';
import { deleteFile, getFile, MAX_FILE_BYTES, saveFile } from '../../domain/fileStore';
import type { CaseAnalysis, CaseDocument, DocumentKind, LeadCase } from '../../domain/types';
import { Badge, Card, EmptyState, Field, Notice } from '../components/common';
import { DOC_KIND_LABELS } from '../labels';

const KINDS = Object.keys(DOC_KIND_LABELS) as DocumentKind[];

function fmtSize(n: number | null) {
  if (n === null) return '';
  return n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function DocRow({ c, d }: { c: LeadCase; d: CaseDocument }) {
  const [linkTo, setLinkTo] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const linkable = c.events.filter((e) => !d.linkedEventIds.includes(e.id));
  const open = async () => {
    const blob = await getFile(d.id).catch(() => undefined);
    if (!blob) {
      setMsg('The file is not stored on this device (it may have been recorded without uploading, or imported from another device).');
      return;
    }
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  return (
    <li className="doc-row">
      <div className="doc-main">
        <p className="doc-title">{d.label}</p>
        <p className="small">
          <Badge tone={d.origin === 'uploaded' ? 'ok' : 'neutral'}>{d.origin === 'uploaded' ? 'File on this device' : 'Recorded, no file'}</Badge> {DOC_KIND_LABELS[d.kind]}
          {d.fileName && ` · ${d.fileName} ${fmtSize(d.sizeBytes)}`} &middot; added {formatDate(d.addedAt.slice(0, 10))}
        </p>
        {d.note && <p className="small">{d.note}</p>}
        <div className="grid-2">
          <Field label="Type of document" htmlFor={`kind-${d.id}`}>
            <select id={`kind-${d.id}`} value={d.kind} onChange={(e) => updateDocument(c.caseId, d.id, { kind: e.target.value as DocumentKind })}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {DOC_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Link to a timeline event" htmlFor={`link-${d.id}`}>
            <div className="inline">
              <select id={`link-${d.id}`} value={linkTo} onChange={(e) => setLinkTo(e.target.value)}>
                <option value="">Choose an event</option>
                {linkable.map((e) => (
                  <option key={e.id} value={e.id}>
                    {EVENT_CATALOG[e.type].label} {e.date ? `(${formatDate(e.date)})` : '(date unknown)'}
                  </option>
                ))}
              </select>
              <button
                className="btn btn-small"
                disabled={!linkTo}
                onClick={() => {
                  linkDocumentToEvent(c.caseId, d.id, linkTo);
                  setLinkTo('');
                }}
              >
                Link
              </button>
            </div>
          </Field>
        </div>
        {d.linkedEventIds.length > 0 && (
          <ul className="chips" aria-label="Linked events">
            {d.linkedEventIds.map((id) => {
              const e = c.events.find((x) => x.id === id);
              if (!e) return null;
              return (
                <li className="chip" key={id}>
                  {EVENT_CATALOG[e.type].label}
                  <button className="chip-x" aria-label={`Unlink ${EVENT_CATALOG[e.type].label}`} onClick={() => unlinkDocumentFromEvent(c.caseId, d.id, id)}>
                    &times;
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {msg && <Notice tone="warn">{msg}</Notice>}
      </div>
      <div className="doc-actions">
        {d.origin === 'uploaded' && (
          <button className="btn btn-small" onClick={open}>
            Open
          </button>
        )}
        <button
          className="btn btn-small btn-danger-ghost"
          onClick={() => {
            removeDocument(c.caseId, d.id);
            deleteFile(d.id).catch(() => undefined);
          }}
        >
          Remove
        </button>
      </div>
    </li>
  );
}

export function Documents({ c, a }: { c: LeadCase; a: CaseAnalysis }) {
  const [kind, setKind] = useState<DocumentKind>('lab_report');
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fileKey, setFileKey] = useState(0);

  const submit = async () => {
    setError(null);
    if (file && !(file.type === 'application/pdf' || file.type.startsWith('image/') || /\.(pdf|png|jpe?g|gif|webp|heic)$/i.test(file.name))) {
      setError('Only PDFs and photos (PNG, JPG, GIF, WebP, HEIC) can be stored. You can still record the document without a file.');
      return;
    }
    if (file && file.size > MAX_FILE_BYTES) {
      setError('That file is larger than 15 MB. Try a smaller photo or scan.');
      return;
    }
    const name = label.trim() || file?.name || DOC_KIND_LABELS[kind];
    setBusy(true);
    try {
      const doc = addDocument(c.caseId, {
        kind,
        label: name,
        note,
        origin: file ? 'uploaded' : 'reported',
        fileName: file?.name ?? null,
        mimeType: file?.type || null,
        sizeBytes: file?.size ?? null,
      });
      if (file) {
        try {
          await saveFile(doc.id, file);
        } catch {
          updateDocument(c.caseId, doc.id, { origin: 'reported', note: `${note} (file could not be stored on this device)`.trim() });
          setError('The document was recorded, but the file could not be stored in this browser.');
        }
      }
      setLabel('');
      setNote('');
      setFile(null);
      setFileKey((k) => k + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <Card title="Add a document">
        <p className="small">
          Files are stored only in this browser. You can also record a document you have on paper without uploading it. Lead Duty does not read the
          file for you; enter the important dates yourself on the Timeline and link the document as proof.
        </p>
        <div className="grid-2">
          <Field label="Type of document" htmlFor="doc-kind">
            <select id="doc-kind" value={kind} onChange={(e) => setKind(e.target.value as DocumentKind)}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {DOC_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Short name" htmlFor="doc-label" hint="For example: Lab report from clinic">
            <input id="doc-label" value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <Field label="File (optional)" htmlFor="doc-file" hint="PDF or photo, up to 15 MB.">
            <input key={fileKey} id="doc-file" type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Field>
          <Field label="Note (optional)" htmlFor="doc-note">
            <input id="doc-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        {kind === 'photo' && (
          <Notice tone="warn">A photo can show the condition of paint or surfaces, but it cannot show whether lead is present. Only testing can.</Notice>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        <button className="btn btn-primary" onClick={submit} disabled={busy}>
          {busy ? 'Saving…' : file ? 'Upload document' : 'Record document'}
        </button>
      </Card>

      <Card title="Your documents">
        {c.documents.length === 0 ? (
          <EmptyState title="No documents yet" />
        ) : (
          <ul className="doc-list">
            {c.documents.map((d) => (
              <DocRow key={d.id} c={c} d={d} />
            ))}
          </ul>
        )}
      </Card>

      <Card title="Documents that would help">
        {a.missingDocuments.length === 0 ? (
          <p className="small">Nothing obvious is missing.</p>
        ) : (
          <ul className="list">
            {a.missingDocuments.map((m) => (
              <li key={m.id}>
                <strong>{m.label}</strong>
                <br />
                <span className="small">{m.why}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="small">A missing document does not mean the event did not happen. It only means the record is not in your file yet.</p>
      </Card>
    </div>
  );
}
