import { useState } from 'react';
import { getFamilyTools } from '../../family/registry';
import type { CaseAnalysis, LeadCase } from '../../domain/types';
import { Card, EmptyState } from '../components/common';

export function FamilyTools({ c, a }: { c: LeadCase; a: CaseAnalysis }) {
  const tools = getFamilyTools();
  const [active, setActive] = useState<string | null>(tools[0]?.id ?? null);
  if (tools.length === 0) {
    return (
      <Card title="Family tools">
        <EmptyState title="Letters and the response checker are not installed in this build yet.">
          <p className="small">They are being built on a separate branch and plug in here through the family-tools registry.</p>
        </EmptyState>
      </Card>
    );
  }
  const tool = tools.find((t) => t.id === active) ?? tools[0];
  const Tool = tool.Component;
  return (
    <div className="stack">
      <div role="tablist" aria-label="Family tools" className="subtabs">
        {tools.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === tool.id} className={`subtab ${t.id === tool.id ? 'active' : ''}`} onClick={() => setActive(t.id)}>
            {t.title}
          </button>
        ))}
      </div>
      <p className="small">{tool.description}</p>
      <div role="tabpanel">
        <Tool leadCase={c} analysis={a} />
      </div>
    </div>
  );
}
