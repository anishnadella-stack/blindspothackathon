import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { getActiveCase, getActiveCaseId, subscribe } from '../domain/caseStore';
import { todayISO } from '../domain/dates';
import { analyzeCase } from '../domain/engine';
import type { CaseAnalysis, LeadCase } from '../domain/types';

let version = 0;
subscribe(() => {
  version += 1;
});

function subscribeStore(cb: () => void) {
  return subscribe(() => cb());
}

/** The active case, re-rendering whenever the store changes. */
export function useActiveCase(): LeadCase | null {
  const v = useSyncExternalStore(subscribeStore, () => `${getActiveCaseId()}:${version}`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => getActiveCase(), [v]);
}

export function useCaseAnalysis(c: LeadCase | null): CaseAnalysis | null {
  const today = todayISO();
  return useMemo(() => (c ? analyzeCase(c, today) : null), [c, today]);
}

export type Route = { page: string; param?: string };

function parseHash(): Route {
  const h = (typeof window !== 'undefined' ? window.location.hash : '').replace(/^#\/?/, '');
  const [page = '', param] = h.split('/');
  return { page, param };
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(parseHash);
  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function navigate(path: string) {
  window.location.hash = `#/${path}`;
}
