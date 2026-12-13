import { useState } from 'react';
import { createBackup } from '../../domain/backup';
import { todayISO } from '../../domain/dates';
import type { LeadCase } from '../../domain/types';
import { Card, Notice } from './common';

function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function BackupPanel({ c }: { c: LeadCase }) {
  const [withFiles, setWithFiles] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error' | 'warn'; text: string } | null>(null);
  const uploaded = c.documents.filter((d) => d.origin === 'uploaded').length;
  const run = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const b = await createBackup(c.caseId, withFiles);
      const safe = c.title.replace(/[^\p{L}\p{N} _.-]/gu, '').trim() || 'case';
      downloadBlob(`Lead Duty backup ${safe} ${todayISO()}.json`, new Blob([JSON.stringify(b)], { type: 'application/json' }));
      setMsg(
        b.missingFiles.length
          ? { tone: 'warn', text: `Backup downloaded, but ${b.missingFiles.length} file(s) could not be read from this browser and were left out: ${b.missingFiles.join(', ')}.` }
          : { tone: 'ok', text: `Backup downloaded${withFiles ? ` with ${b.files.length} file(s)` : ''}. Keep it somewhere private.` },
      );
    } catch (e) {
      setMsg({ tone: 'error', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Complete case backup">
      <p className="small">
        One file with everything for this case: facts, timeline, document details, letters you drafted and sent, replies, Response Checker results
        and your corrections, question statuses and reminders. Restore it from the start page on this or another device. The file is created on this
        device and is not sent anywhere. It contains health information, so store it privately.
      </p>
      <label className="radio">
        <input type="checkbox" checked={withFiles} onChange={(e) => setWithFiles(e.target.checked)} /> Include uploaded files ({uploaded} on this device; makes the backup larger)
      </label>
      <div style={{ marginTop: '0.6rem' }}>
        <button className="btn btn-primary" onClick={run} disabled={busy}>
          {busy ? 'Preparing…' : 'Download complete backup'}
        </button>
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </Card>
  );
}
