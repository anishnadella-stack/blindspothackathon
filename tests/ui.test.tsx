import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../src/App';
import { getActiveCase } from '../src/domain/caseStore';
import { registerFamilyTool, getFamilyTools } from '../src/family/registry';

beforeEach(() => {
  window.location.hash = '#/';
});

function go(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

describe('app shell', () => {
  it('shows the landing page with disclaimers', async () => {
    render(<App />);
    expect(screen.getByRole('button', { name: /^start a case$/i })).toBeInTheDocument();
    expect(screen.getAllByText(/not a lawyer/i).length).toBeGreaterThan(0);
  });

  it('loads the demo case and shows the overview', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^explore the demo$/i }));
    await waitFor(() => expect(getActiveCase()?.isDemo).toBe(true));
    go('#/case/overview');
    expect(screen.getByText(/Every person, agency, document and date in this case is made up/i)).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /case sections/i })).toBeInTheDocument();
    expect(getActiveCase()?.isDemo).toBe(true);
  });

  it('demo start stage shows no 15-day date and explains why', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /very first step/i }));
    await waitFor(() => expect(getActiveCase()?.isDemo).toBe(true));
    go('#/case/deadlines');
    const card = screen.getByRole('article', { name: 'Environmental investigation' });
    expect(within(card).getByText(/waiting for starting event/i)).toBeInTheDocument();
    expect(within(card).getByText(/not calculated/i)).toBeInTheDocument();
  });

  it('adds a confirmed verification event and the 15-day date appears', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /very first step/i }));
    await waitFor(() => expect(getActiveCase()?.isDemo).toBe(true));
    go('#/case/timeline');
    fireEvent.change(screen.getByLabelText(/what happened/i), { target: { value: 'VERIFICATION_OCCURRED' } });
    const d = new Date();
    d.setDate(d.getDate() - 2);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: iso } });
    fireEvent.change(screen.getByLabelText(/is the date confirmed/i), { target: { value: 'confirmed' } });
    fireEvent.click(screen.getByRole('button', { name: /add event/i }));
    expect(getActiveCase()!.events.some((e) => e.type === 'VERIFICATION_OCCURRED' && e.date === iso)).toBe(true);
    go('#/case/deadlines');
    const card = screen.getByRole('article', { name: 'Environmental investigation' });
    expect(within(card).getByText(/date calculated/i)).toBeInTheDocument();
  });

  it('rejects a future date on the timeline', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^start a case$/i }));
    go('#/case/timeline');
    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: '2099-01-01' } });
    // The browser's own max-date check would also block this; submit directly to test our validation.
    fireEvent.submit(screen.getByRole('button', { name: /add event/i }).closest('form')!);
    expect(screen.getByText(/cannot be in the future/i)).toBeInTheDocument();
    expect(getActiveCase()!.events).toHaveLength(0);
  });

  it('renders registered family tools in the Letters tab', async () => {
    if (!getFamilyTools().some((t) => t.id === 'test-tool')) {
      registerFamilyTool({ id: 'test-tool', title: 'Test tool', description: 'desc', Component: ({ leadCase }) => <p>Tool sees {leadCase.title}</p> });
    }
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^start a case$/i }));
    go('#/case/family');
    expect(screen.getByText(/tool sees my case/i)).toBeInTheDocument();
  });

  it('shows the printable case record with the missing-records checklist', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^explore the demo$/i }));
    await waitFor(() => expect(getActiveCase()?.isDemo).toBe(true));
    go('#/case/evidence');
    expect(screen.getByRole('article', { name: /case record/i })).toBeInTheDocument();
    expect(screen.getByText(/records still missing/i)).toBeInTheDocument();
  });
});
