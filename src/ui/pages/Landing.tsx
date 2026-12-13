import { useRef, useState } from 'react';
import { createCase, importCaseJSON, listCases, putCase, setActiveCase, StorageError } from '../../domain/caseStore';
import { buildDemoCase, type DemoStage } from '../../domain/demo';
import { formatDate } from '../../domain/dates';
import { Card, Disclaimer, Notice } from '../components/common';
import { navigate, useActiveCase } from '../hooks';

export function Landing() {
  useActiveCase(); // re-render when cases change
  const cases = listCases();
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const start = () => {
    try {
      createCase('My case');
      navigate('case/facts');
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const demo = (stage: DemoStage) => {
    try {
      putCase(buildDemoCase(stage));
      navigate('case/overview');
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const onImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      importCaseJSON(await file.text());
      navigate('case/overview');
    } catch (e) {
      setError(e instanceof StorageError ? e.message : 'Could not import that file.');
    }
  };

  return (
    <div className="landing">
      <section className="hero">
        <p className="eyebrow">For families in HUD-assisted housing</p>
        <h1>Your child had a high blood lead test. Lead Duty helps you follow what the housing rules require, step by step.</h1>
        <p className="lede">
          When a young child in HUD-assisted housing has an elevated blood lead level, federal rules (24 CFR part 35) require an environmental
          investigation, repairs and reporting. Lead Duty organizes your case, shows which steps may apply, calculates a date only when the event that
          starts it is known, and points out what information is still missing.
        </p>
        <div className="hero-actions">
          <button className="btn btn-primary" onClick={start}>
            Start a new case
          </button>
          <button className="btn" onClick={() => demo('followup')}>
            Explore the demo case
          </button>
          <button className="btn btn-ghost" onClick={() => demo('start')}>
            Demo: just starting
          </button>
        </div>
        <p className="small">The demo uses made-up people and documents. No real information is needed to try it.</p>
      </section>

      {error && <Notice tone="error">{error}</Notice>}

      <div className="grid-3">
        <Card title="What Lead Duty does">
          <ul className="list">
            <li>Keeps each event (test, report, verification, investigation, repair) with its own date and source.</li>
            <li>Shows a deadline only when the starting event is recorded, and labels estimates.</li>
            <li>Lists what is missing and drafts editable letters asking for it.</li>
            <li>Reads the replies you get and shows which questions are still unanswered.</li>
          </ul>
        </Card>
        <Card title="What it does not do">
          <ul className="list">
            <li>It does not give legal or medical advice or diagnose anything.</li>
            <li>It does not decide that a landlord or agency broke the law.</li>
            <li>A photo of peeling paint does not show whether lead is present.</li>
          </ul>
        </Card>
        <Card title="Your privacy">
          <ul className="list">
            <li>Everything stays in this browser on this device. There are no accounts.</li>
            <li>Lead Duty does not ask for your child&rsquo;s name or birth date.</li>
            <li>You can export or delete your data at any time.</li>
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
                <span className="small"> &middot; updated {formatDate(c.updatedAt.slice(0, 10))}</span>
                {c.isDemo && <span className="badge badge-muted">Demo</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Import a saved case">
        <p className="small">If you exported a case from Lead Duty before, you can load it here. The file stays on this device.</p>
        <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Import case file" onChange={(e) => onImport(e.target.files?.[0])} />
      </Card>

      <Disclaimer />
    </div>
  );
}
