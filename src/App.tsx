import { useEffect, useRef, useState } from 'react';
import { setActiveCase } from './domain/caseStore';
import { deleteCaseEverywhere, deleteEverything, loadDemo } from './domain/deletion';
import { Disclaimer } from './ui/components/common';
import { navigate, useActiveCase, useCaseAnalysis, useHashRoute } from './ui/hooks';
import { About } from './ui/pages/About';
import { Deadlines } from './ui/pages/Deadlines';
import { Documents } from './ui/pages/Documents';
import { Evidence } from './ui/pages/Evidence';
import { Facts } from './ui/pages/Facts';
import { FamilyTools } from './ui/pages/FamilyTools';
import { Landing } from './ui/pages/Landing';
import { Overview } from './ui/pages/Overview';
import { Timeline } from './ui/pages/Timeline';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'facts', label: 'Case facts' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'deadlines', label: 'Steps & dates' },
  { id: 'documents', label: 'Documents' },
  { id: 'family', label: 'Letters & replies' },
  { id: 'evidence', label: 'Case record' },
] as const;

export function DeleteControls({ caseId }: { caseId: string }) {
  const [confirm, setConfirm] = useState<'case' | 'all' | null>(null);
  if (confirm) {
    return (
      <div className="confirm-box" role="group" aria-label="Confirm delete">
        <span>{confirm === 'case' ? 'Delete this case from this device?' : 'Delete every case and file from this device?'} This cannot be undone.</span>
        <button
          className="btn btn-small btn-danger"
          onClick={async () => {
            if (confirm === 'case') await deleteCaseEverywhere(caseId);
            else await deleteEverything().catch(() => undefined);
            setConfirm(null);
            navigate('');
          }}
        >
          Delete
        </button>
        <button className="btn btn-small" onClick={() => setConfirm(null)}>
          Cancel
        </button>
      </div>
    );
  }
  return (
    <div className="inline">
      <button className="btn btn-small btn-danger-ghost" onClick={() => setConfirm('case')}>
        Delete this case
      </button>
      <button className="btn btn-small btn-danger-ghost" onClick={() => setConfirm('all')}>
        Delete all data
      </button>
    </div>
  );
}

export default function App() {
  const route = useHashRoute();
  const c = useActiveCase();
  const a = useCaseAnalysis(c);
  const mainRef = useRef<HTMLElement>(null);

  const firstRender = useRef(true);
  useEffect(() => {
    // On first load keep the natural tab order (skip link first); on later navigation move focus to the new content.
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.focus();
    window.scrollTo(0, 0);
  }, [route.page, route.param]);

  const inCase = route.page === 'case';
  const tab = (route.param ?? 'overview') as (typeof TABS)[number]['id'];

  let body;
  if (route.page === 'about') body = <About />;
  else if (inCase && c && a) {
    const current = TABS.find((t) => t.id === tab) ?? TABS[0];
    body = (
      <>
        <div className="case-head">
          <div>
            <p className="eyebrow">{c.isDemo ? 'Demo case' : 'Your case'}</p>
            <h1 className="case-title">{c.title}</h1>
          </div>
        </div>
        {c.isDemo && (
          <div className="demo-banner no-print" role="note">
            <span>
              <strong>Fictional demo.</strong> Every person, agency, document and date in this case is made up.
            </span>
            <button className="btn btn-small" onClick={async () => { await loadDemo(c.title.includes('follow-up') ? 'followup' : 'start'); navigate('case/overview'); }}>
              Reset demo
            </button>
          </div>
        )}
        <nav aria-label="Case sections" className="tabs no-print">
          {TABS.map((t) => (
            <a key={t.id} href={`#/case/${t.id}`} className={`tab ${t.id === current.id ? 'active' : ''}`} aria-current={t.id === current.id ? 'page' : undefined}>
              {t.label}
            </a>
          ))}
        </nav>
        <h2 className="sr-only">{current.label}</h2>
        {current.id === 'overview' && <Overview c={c} a={a} />}
        {current.id === 'facts' && (
          <>
            <Facts key={c.caseId} c={c} />
            <section className="card danger-zone" aria-labelledby="dz">
              <h2 className="card-title" id="dz">
                Delete data
              </h2>
              <p className="small">Deleting removes this case, its letters, replies, reminders and uploaded files from this device. Download a complete backup first (Case record) if you may need it.</p>
              <DeleteControls caseId={c.caseId} />
            </section>
          </>
        )}
        {current.id === 'timeline' && <Timeline c={c} a={a} />}
        {current.id === 'deadlines' && <Deadlines c={c} a={a} />}
        {current.id === 'documents' && <Documents c={c} a={a} />}
        {current.id === 'family' && <FamilyTools c={c} a={a} />}
        {current.id === 'evidence' && <Evidence c={c} a={a} />}
      </>
    );
  } else body = <Landing />;

  return (
    <div className="app">
      <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>
        Skip to content
      </a>
      <header className="topbar no-print">
        <a
          href="#/"
          className="brand"
          onClick={() => setActiveCase(c?.caseId ?? null)}
        >
          Lead Duty
        </a>
        <nav aria-label="Site" className="topnav">
          {c && (
            <a href="#/case/overview" className={inCase ? 'active' : ''}>
              My case
            </a>
          )}
          <a href="#/about" className={route.page === 'about' ? 'active' : ''}>
            About &amp; sources
          </a>
        </nav>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1} className="main">
        {body}
      </main>
      <footer className="footer no-print">
        <Disclaimer />
      </footer>
    </div>
  );
}
