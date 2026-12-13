import { useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileSearch,
  FileText,
  FolderOpen,
  HelpCircle,
  LayoutDashboard,
  ListChecks,
  Menu,
  PenLine,
  Settings,
  ShieldCheck,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { ELIGIBILITY_LABELS } from './domain/eligibility';
import { deleteCaseEverywhere, deleteEverything, loadDemo } from './domain/deletion';
import { getFamilyTools } from './family/registry';
import { Disclaimer } from './ui/components/common';
import { navigate, useActiveCase, useCaseAnalysis, useHashRoute } from './ui/hooks';
import { About } from './ui/pages/About';
import { Deadlines } from './ui/pages/Deadlines';
import { Documents } from './ui/pages/Documents';
import { Evidence } from './ui/pages/Evidence';
import { Facts } from './ui/pages/Facts';
import { Landing } from './ui/pages/Landing';
import { Overview } from './ui/pages/Overview';
import { Timeline } from './ui/pages/Timeline';

type NavItem = { id: string; label: string; icon: LucideIcon; description: string };
const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Case management',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard, description: 'Where your case stands, what is due and what is missing.' },
      { id: 'facts', label: 'Case facts', icon: ClipboardList, description: 'Housing, child, blood lead result and contacts.' },
      { id: 'timeline', label: 'Timeline', icon: CalendarClock, description: 'Every event, with its date, source and confirmation status.' },
      { id: 'deadlines', label: 'Steps & dates', icon: ListChecks, description: 'The steps in the Lead Safe Housing Rule and the dates Lead Duty can support.' },
      { id: 'documents', label: 'Documents', icon: FolderOpen, description: 'Lab reports, letters, replies and photos, linked to events.' },
    ],
  },
  {
    group: 'Communication',
    items: [
      { id: 'letters', label: 'Letters', icon: PenLine, description: 'Draft an editable letter from the facts in your case. You review it and send it yourself.' },
      { id: 'checker', label: 'Response Checker', icon: FileSearch, description: 'Check a reply against the questions you asked and the dates you have recorded.' },
    ],
  },
  {
    group: 'Organization',
    items: [
      { id: 'followups', label: 'Follow-ups', icon: ClipboardCheck, description: 'Open questions, your own reminders and rule dates, kept separate.' },
      { id: 'packet', label: 'Evidence packet', icon: FileText, description: 'Put your case together for a legal aid office or other helper.' },
      { id: 'evidence', label: 'Case record & backup', icon: ShieldCheck, description: 'A printable record of the case, and a complete backup file.' },
    ],
  },
];
const ALL_ITEMS = NAV.flatMap((g) => g.items);
const FAMILY_ROUTES = new Set(['letters', 'checker', 'followups', 'packet']);

function DeleteControls({ caseId }: { caseId: string }) {
  const [confirm, setConfirm] = useState<'case' | 'all' | null>(null);
  if (confirm) {
    return (
      <div className="confirm-box" role="alertdialog" aria-label="Confirm delete">
        <span>{confirm === 'case' ? 'Delete this case from this device?' : 'Delete every case and file from this device?'} This cannot be undone.</span>
        <div className="inline">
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

function Logo() {
  return (
    <span className="logo" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22">
        <rect width="24" height="24" rx="6" fill="var(--accent)" />
        <path d="M7 6v12h10" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M11 13l2 2 4-5" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export default function App() {
  const route = useHashRoute();
  const c = useActiveCase();
  const a = useCaseAnalysis(c);
  const mainRef = useRef<HTMLElement>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [mountKey, setMountKey] = useState(0);

  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.focus();
    window.scrollTo(0, 0);
  }, [route.page, route.param]);

  useEffect(() => {
    const on = () => setMountKey((k) => k + 1);
    window.addEventListener('leadduty:open-tool', on);
    return () => window.removeEventListener('leadduty:open-tool', on);
  }, []);

  const inCase = route.page === 'case' && c && a;
  const param = route.param === 'family' ? 'letters' : (route.param ?? 'overview');
  const current = ALL_ITEMS.find((i) => i.id === param) ?? ALL_ITEMS[0];

  if (!inCase) {
    return (
      <div className="site">
        <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>
          Skip to content
        </a>
        <header className="site-header no-print">
          <a href="#/" className="brand">
            <Logo /> Lead Duty
          </a>
          <nav aria-label="Site" className="topnav">
            {c && <a href="#/case/overview">Open my case</a>}
            <a href="#/about" className={route.page === 'about' ? 'active' : ''}>
              Privacy &amp; sources
            </a>
          </nav>
        </header>
        <main id="main" ref={mainRef} tabIndex={-1} className="site-main">
          {route.page === 'about' ? <About /> : <Landing />}
        </main>
        <footer className="footer no-print">
          <Disclaimer />
        </footer>
      </div>
    );
  }

  let body;
  if (FAMILY_ROUTES.has(current.id)) {
    const tool = getFamilyTools().find((t) => t.id === current.id);
    body = tool ? <tool.Component key={`${tool.id}-${mountKey}`} leadCase={c} analysis={a} /> : <p className="small">This tool is not installed in this build.</p>;
  } else if (current.id === 'overview') body = <Overview c={c} a={a} />;
  else if (current.id === 'facts')
    body = (
      <>
        <Facts key={c.caseId} c={c} />
        <section className="card danger-zone" aria-labelledby="dz" id="delete-data">
          <h2 className="card-title" id="dz">
            Delete case data
          </h2>
          <p className="small">
            Deleting removes this case, its letters, replies, reminders and uploaded files from this device. Download a complete backup first (Case
            record &amp; backup) if you may need it.
          </p>
          <DeleteControls caseId={c.caseId} />
        </section>
      </>
    );
  else if (current.id === 'timeline') body = <Timeline c={c} a={a} />;
  else if (current.id === 'deadlines') body = <Deadlines c={c} a={a} />;
  else if (current.id === 'documents') body = <Documents c={c} a={a} />;
  else body = <Evidence c={c} a={a} />;

  const status = a.eligibility.status;
  const statusTone = status === 'likely' ? 'ok' : status === 'unlikely' ? 'muted' : 'neutral';

  return (
    <div className={`shell ${navOpen ? 'nav-open' : ''}`}>
      <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>
        Skip to content
      </a>
      <aside className="sidebar no-print" aria-label="Case navigation" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setNavOpen(false); }}>
        <div className="sidebar-top">
          <a href="#/" className="brand">
            <Logo /> Lead Duty
          </a>
          <button className="icon-btn sidebar-close" aria-label="Close menu" onClick={() => setNavOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <a href="#/" className="workspace" title="Switch case">
          <span className="workspace-label">Case</span>
          <span className="workspace-name">{c.title}</span>
          {c.isDemo && <span className="workspace-tag">Fictional demo</span>}
        </a>
        <nav aria-label="Case sections" className="side-nav">
          {NAV.map((g) => (
            <div key={g.group} className="side-group">
              <p className="side-group-label">{g.group}</p>
              {g.items.map((i) => (
                <a key={i.id} href={`#/case/${i.id}`} className={`side-link ${i.id === current.id ? 'active' : ''}`} aria-current={i.id === current.id ? 'page' : undefined}>
                  <i.icon size={16} strokeWidth={1.8} aria-hidden="true" />
                  {i.label}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-bottom">
          <a href="#/about" className="side-link">
            <ShieldCheck size={16} strokeWidth={1.8} aria-hidden="true" /> Privacy &amp; security
          </a>
          <a href="#/case/facts" className="side-link">
            <Settings size={16} strokeWidth={1.8} aria-hidden="true" /> Settings
          </a>
          <a
            href="#/case/facts"
            className="side-link side-danger"
            onClick={() => setTimeout(() => document.getElementById('delete-data')?.scrollIntoView({ block: 'center' }), 80)}
          >
            <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" /> Delete case data
          </a>
        </div>
      </aside>
      {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} aria-hidden="true" />}

      <div className="workspace-main">
        <header className="topbar no-print">
          <button className="icon-btn menu-btn" aria-label="Open menu" onClick={() => setNavOpen(true)}>
            <Menu size={18} />
          </button>
          <nav aria-label="Breadcrumb" className="crumbs">
            <a href="#/case/overview">{c.title}</a>
            <ChevronRight size={14} aria-hidden="true" />
            <span aria-current="page">{current.label}</span>
          </nav>
          <div className="topbar-right">
            <span className={`badge badge-${statusTone}`} title="Does the Lead Safe Housing Rule possibly apply?">
              Rule: {ELIGIBILITY_LABELS[status]}
            </span>
            <a href="#/about" className="icon-btn" aria-label="Help, privacy and sources">
              <HelpCircle size={18} />
            </a>
          </div>
        </header>

        <main id="main" ref={mainRef} tabIndex={-1} className="main">
          {c.isDemo && (
            <div className="demo-banner no-print" role="note">
              <span>
                <strong>Fictional demo.</strong> Every person, agency, document and date in this case is made up.
              </span>
              <button
                className="btn btn-small"
                onClick={async () => {
                  await loadDemo(c.title.includes('follow-up') ? 'followup' : 'start');
                  navigate('case/overview');
                }}
              >
                Reset demo
              </button>
            </div>
          )}
          <div className="page-header">
            <h1 className="page-title">{current.label}</h1>
            <p className="page-desc">{current.description}</p>
          </div>
          {body}
        </main>
        <footer className="footer no-print">
          <Disclaimer />
        </footer>
      </div>
    </div>
  );
}
