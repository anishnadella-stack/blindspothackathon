import { useState } from 'react';
import { hasConflict, parseBackup, restoreBackup, type CaseBackup } from '../../domain/backup';
import { createCase, listCases, setActiveCase } from '../../domain/caseStore';
import { type DemoStage } from '../../domain/demo';
import { loadDemo } from '../../domain/deletion';
import { formatDate } from '../../domain/dates';
import { Card, Disclaimer, Notice } from '../components/common';
import { navigate, useActiveCase } from '../hooks';

export function Landing() {
  useActiveCase(); // re-render when cases change
  const cases = listCases();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<CaseBackup | null>(null);
  const [fileKey, setFileKey] = useState(0);

  const start = () => {
    try {
      createCase('My case');
      navigate('case/facts');
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const demo = async (stage: DemoStage) => {
    try {
      await loadDemo(stage);
      navigate('case/overview');
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const finish = async (b: CaseBackup, mode: 'new' | 'copy' | 'replace') => {
    try {
      const r = await restoreBackup(b, mode);
      setPending(null);
      setNotice(
        `Restored “${r.title}”${r.filesRestored ? ` with ${r.filesRestored} file(s)` : ''}${r.modulesRestored.length ? ', including letters, replies and reminders' : ''}.${r.filesFailed ? ` ${r.filesFailed} file(s) could not be saved in this browser.` : ''}`,
      );
      navigate('case/overview');
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const onImport = async (file: File | undefined) => {
    setError(null);
    setNotice(null);
    setFileKey((k) => k + 1);
    if (!file) return;
    if (file.size > 300 * 1024 * 1024) {
      setError('That file is too large to be a Lead Duty backup.');
      return;
    }
    try {
      const parsed = parseBackup(await file.text());
      if (hasConflict(parsed.backup)) setPending(parsed.backup);
      else await finish(parsed.backup, 'new');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="landing">
      <section className="hero">
        <p className="eyebrow">For families in HUD-assisted housing</p>
        <h1>Your young child had a high blood lead test. Lead Duty helps you keep track of what the housing rules require, and what has actually happened.</h1>
        <p className="lede">
          When a child under 6 in HUD-assisted housing has an elevated blood lead level, federal rules (24 CFR part 35) require the housing agency or
          owner to verify the result, investigate the home, fix lead hazards and report the case, each within set time limits. Families are often the
          only people who see every step, but nothing helps them keep track. Lead Duty organizes your dates and papers, shows what is still unknown,
          drafts letters asking for answers, and checks the replies.
        </p>
        <div className="hero-actions">
          <button className="btn btn-primary btn-lg" onClick={start}>
            Start a case
          </button>
          <button className="btn btn-lg" onClick={() => demo('followup')}>
            Explore the demo
          </button>
        </div>
        <p className="small">
          The demo is a made-up family (“Maria”) with fictional agencies and documents. You can also{' '}
          <button className="link-btn" onClick={() => demo('start')}>
            try the demo from the very first step
          </button>
          .
        </p>
      </section>

      {error && <Notice tone="error">{error}</Notice>}
      {notice && <Notice tone="ok">{notice}</Notice>}
      {pending && (
        <Card title="This case is already on this device">
          <p>“{pending.case.title}” has the same id as a case you already have. What would you like to do?</p>
          <div className="inline">
            <button className="btn btn-primary" onClick={() => finish(pending, 'copy')}>
              Keep both (restore as a copy)
            </button>
            <button className="btn btn-danger-ghost" onClick={() => finish(pending, 'replace')}>
              Replace the existing case
            </button>
            <button className="btn" onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </Card>
      )}

      <section aria-labelledby="how">
        <h2 id="how" className="section-title">
          How it works
        </h2>
        <ol className="steps">
          <li>
            <strong>Record what happened.</strong> The test, the result, the letter you sent, the agency’s reply. Each date keeps its source and
            whether you can prove it.
          </li>
          <li>
            <strong>See which steps apply.</strong> Lead Duty shows a date only when the event that starts it is on record, and says plainly what is
            still unknown.
          </li>
          <li>
            <strong>Ask in writing.</strong> Draft an editable letter from your case facts. When a reply comes, the Response Checker shows which
            questions it answered and which it did not.
          </li>
          <li>
            <strong>Share a clear record.</strong> Print a case packet for a legal aid office, a health department case worker or another helper.
          </li>
        </ol>
      </section>

      <div className="grid-3">
        <Card title="What it does not do">
          <ul className="list">
            <li>It is not a lawyer, a doctor or a government agency, and it gives no legal or medical advice.</li>
            <li>It does not decide that anyone broke the law. A missing record does not prove a step was skipped.</li>
            <li>A photo of peeling paint cannot show whether lead is present.</li>
            <li>It has not been reviewed by a lawyer.</li>
          </ul>
        </Card>
        <Card title="Your privacy">
          <ul className="list">
            <li>No account. Everything stays in this browser on this device and is never sent to a server.</li>
            <li>Lead Duty never asks for your child’s name or birth date.</li>
            <li>
              <strong>Your data can be lost</strong> if you clear your browser data or switch devices. Download a complete backup from the Case record
              page.
            </li>
          </ul>
        </Card>
        <Card title="Who it is for">
          <ul className="list">
            <li>Parents and caregivers of a child under 6 with a high blood lead test, living with a housing voucher, in public housing or in a HUD-assisted building.</li>
            <li>Helpers such as legal aid staff or case workers, working alongside the family.</li>
          </ul>
        </Card>
      </div>

      {cases.length > 0 && (
        <Card title="Cases on this device">
          <ul className="case-list">
            {cases.map((c) => (
              <li key={c.caseId}>
                <button
                  className="link-btn"
                  onClick={() => {
                    setActiveCase(c.caseId);
                    navigate('case/overview');
                  }}
                >
                  {c.title}
                </button>
                <span className="small"> · updated {formatDate(c.updatedAt.slice(0, 10))}</span>
                {c.isDemo && <span className="badge badge-warn">Fictional demo</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Restore a backup">
        <p className="small">Load a complete backup (or an older basic case file) you saved from Lead Duty. It is read on this device only.</p>
        <input key={fileKey} type="file" accept="application/json,.json" aria-label="Restore a backup file" onChange={(e) => onImport(e.target.files?.[0])} />
      </Card>

      <Disclaimer />
    </div>
  );
}
