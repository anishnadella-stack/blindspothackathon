import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../src/App';
import { getActiveCase } from '../src/domain/caseStore';
import '../src/family/tools';
import { getFamilyData } from '../src/family/familyStore';

function go(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

describe('family tools in the app', () => {
  it('demo journey: check the reply, save, see open questions, add a personal reminder', async () => {
    window.location.hash = '#/';
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^explore the demo$/i }));
    await waitFor(() => expect(getActiveCase()?.isDemo).toBe(true));
    go('#/case/family');
    expect(screen.getByRole('tab', { name: 'Letters' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Response Checker' }));
    fireEvent.click(screen.getByRole('button', { name: /check this reply/i }));
    expect(screen.getByText(/0 appear answered, 2 partly answered, 1 not addressed/)).toBeInTheDocument();
    expect(screen.getAllByText('What the reply says').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Lead Duty’s reading').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /save results/i }));

    const fam = getFamilyData(getActiveCase()!.caseId);
    expect(fam.checks.filter((k) => k.reviewed)).toHaveLength(1);
    expect(fam.communications[0].questions.map((q) => q.status)).toEqual(['not_addressed', 'partly_answered', 'partly_answered']);

    fireEvent.click(screen.getByRole('tab', { name: 'Follow-ups' }));
    fireEvent.change(screen.getByLabelText('Reminder'), { target: { value: 'Call the agency' } });
    fireEvent.change(screen.getByLabelText(/my target date/i), { target: { value: '2026-12-20' } });
    fireEvent.click(screen.getByRole('button', { name: /add reminder/i }));
    expect(screen.getAllByText('Personal reminder').length).toBe(1);
    expect(screen.getByText(/not legal deadlines/i)).toBeInTheDocument();
    // The rule-date list is a separate section from reminders.
    expect(screen.getByRole('heading', { name: 'Dates from the rule' })).toBeInTheDocument();
  });

  it('letters: draft is editable and saving adds a timeline event and tracked questions', async () => {
    window.location.hash = '#/';
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /very first step/i }));
    await waitFor(() => expect(getActiveCase()?.isDemo).toBe(true));
    go('#/case/family');
    fireEvent.click(screen.getByRole('button', { name: /write a draft/i }));
    const body = screen.getByLabelText('Letter text') as HTMLTextAreaElement;
    fireEvent.change(body, { target: { value: body.value.replace('[Your name]', 'A. Parent') } });
    expect((screen.getByLabelText('Letter text') as HTMLTextAreaElement).value).toContain('A. Parent');
    const before = getActiveCase()!.events.length;
    fireEvent.click(screen.getByRole('button', { name: /i sent this letter/i }));
    const c = getActiveCase()!;
    expect(c.events.length).toBe(before + 1);
    const fam = getFamilyData(c.caseId);
    const last = fam.communications[fam.communications.length - 1];
    expect(last.body).toContain('A. Parent');
    expect(last.questions.length).toBeGreaterThan(0);
  });
});
