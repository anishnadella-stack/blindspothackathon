import { formatDate } from '../../domain/dates';
import { OTHER_UNITS_NOTE, PATHWAYS, RULE_SET_VERSION } from '../../domain/rules/lshr';
import type { CaseAnalysis, LeadCase, Obligation } from '../../domain/types';
import { Badge, Card, Notice } from '../components/common';
import { OBLIGATION_STATE_LABELS, SOURCE_LABELS, STATUS_LABELS } from '../labels';

function ObligationCard({ o }: { o: Obligation }) {
  const st = OBLIGATION_STATE_LABELS[o.state];
  return (
    <article className={`obligation obligation-${st.tone}`} aria-labelledby={`ob-${o.ruleId}`}>
      <header className="obligation-head">
        <h3 id={`ob-${o.ruleId}`}>{o.title}</h3>
        <Badge tone={st.tone}>{st.label}</Badge>
      </header>
      <dl className="dl">
        <dt>Who is responsible</dt>
        <dd>{o.responsibleParty}</dd>
        <dt>What starts it</dt>
        <dd>{o.triggerDescription}</dd>
        <dt>Starting event on record</dt>
        <dd>
          {o.triggerDate ? (
            <>
              {formatDate(o.triggerDate)} {o.triggerStatus && <Badge tone={o.triggerStatus === 'confirmed' ? 'ok' : 'info'}>{`Event date ${STATUS_LABELS[o.triggerStatus].toLowerCase()}`}</Badge>}{' '}
              {o.triggerSource && <span className="small">{SOURCE_LABELS[o.triggerSource]}</span>}
            </>
          ) : (
            'None recorded'
          )}
        </dd>
        <dt>Date the step is due</dt>
        <dd>
          {o.deadlineDate ? (
            <>
              <strong>
                {formatDate(o.deadlineDate)}
                {o.deadlineIsEstimate && ' (estimate, based on an unconfirmed date)'}
              </strong>{' '}
              <Badge tone="info">Calculated by Lead Duty</Badge>
            </>
          ) : o.deadlineKind === 'immediately' ? (
            'The rule says "immediately"; no number of days is given.'
          ) : (
            'Not calculated'
          )}
        </dd>
        {o.completionDate && (
          <>
            <dt>Completion recorded</dt>
            <dd>{formatDate(o.completionDate)}</dd>
          </>
        )}
      </dl>
      <p>{o.explanation}</p>
      {o.nextStep && (
        <p className="next-step">
          <strong>Possible next step:</strong> {o.nextStep}
        </p>
      )}
      <p className="small">
        Source:{' '}
        <a href={o.sourceUrl} target="_blank" rel="noreferrer">
          {o.citation}
        </a>
        {!o.ruleVerified && ' · Lead Duty has not verified when this period starts, so it does not calculate a date.'}
        {o.countingNote && ` · ${o.countingNote}`}
      </p>
    </article>
  );
}

export function Deadlines({ c, a }: { c: LeadCase; a: CaseAnalysis }) {
  const main = a.obligations.filter((o) => !o.ruleId.startsWith('DOCUMENTATION_'));
  const docs = a.obligations.filter((o) => o.ruleId.startsWith('DOCUMENTATION_'));
  const pw = c.housing.pathway !== 'unknown' ? PATHWAYS[c.housing.pathway] : null;
  return (
    <div className="stack">
      <Notice>
        These are the steps the Lead Safe Housing Rule describes. A date appears only when the event that starts the period is on record. A passed date
        with no record of completion does not prove the step was skipped, and Lead Duty does not decide whether anyone broke the law.
      </Notice>
      {pw ? (
        <p className="small">
          Rules shown for: <strong>{pw.label}</strong> (
          <a href={pw.sectionUrl} target="_blank" rel="noreferrer">
            {pw.section}
          </a>
          ). Rules: {RULE_SET_VERSION}.
        </p>
      ) : (
        <Notice tone="warn">Choose the type of housing help under Case facts to see which section applies.</Notice>
      )}
      {main.map((o) => (
        <ObligationCard key={o.ruleId} o={o} />
      ))}
      {docs.length > 0 && (
        <Card title="Documentation sent to HUD">
          <p className="small">The rule also requires documentation to HUD after each step. These dates follow from the dates above.</p>
          {docs.map((o) => (
            <ObligationCard key={o.ruleId} o={o} />
          ))}
        </Card>
      )}
      <Card title="Other units in the building">
        <p className="small">{OTHER_UNITS_NOTE}</p>
      </Card>
    </div>
  );
}
