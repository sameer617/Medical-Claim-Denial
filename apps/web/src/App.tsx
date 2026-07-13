import { useMemo, useState } from 'react';
import { activityFeed, denialCases, evidenceItems } from './data';
import type { ActivityItem, DenialCase, EvidenceItem } from './types';

const primaryMetrics = [
  { label: 'Appeals drafted', value: '128' },
  { label: 'Win rate', value: '71%' },
  { label: 'Avg. turnaround', value: '12 min' },
];

function scoreGradient(score: number) {
  const clamped = Math.max(0, Math.min(100, score));
  return `conic-gradient(from 210deg, #8be0c3 0%, #8be0c3 ${clamped}%, rgba(255,255,255,0.12) ${clamped}% 100%)`;
}

function formatMoney(amount: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(dateString: string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(dateString));
}

function StatusPill({ status }: { status: DenialCase['status'] }) {
  const labelMap = {
    new: 'New',
    drafted: 'Drafted',
    filed: 'Filed',
    resolved: 'Resolved',
  } as const;

  return <span className={`status-pill status-${status}`}>{labelMap[status]}</span>;
}

function EvidenceCard({ item }: { item: EvidenceItem }) {
  return (
    <article className="evidence-card">
      <div className="evidence-meta">
        <span className="evidence-tag">{item.tag}</span>
        <span className="evidence-score">{Math.round(item.score * 100)}%</span>
      </div>
      <h3>{item.title}</h3>
      <p className="muted">{item.source}</p>
      <p>{item.snippet}</p>
    </article>
  );
}

function ActivityRow({ item }: { item: ActivityItem }) {
  return (
    <div className={`activity-row tone-${item.tone}`}>
      <div className="activity-dot" />
      <div>
        <strong>{item.label}</strong>
        <p>{item.detail}</p>
      </div>
    </div>
  );
}

export default function App() {
  const [activeId, setActiveId] = useState(denialCases[0].id);

  const activeCase = useMemo(
    () => denialCases.find((item) => item.id === activeId) ?? denialCases[0],
    [activeId],
  );

  return (
    <div className="shell">
      <div className="ambient ambient-a" />
      <div className="ambient ambient-b" />
      <div className="texture" />

      <header className="topbar">
        <div>
          <div className="brand-mark">DL</div>
          <div>
            <p className="eyebrow">Denial Loop</p>
            <h1>Appeal denials with evidence, speed, and a sharper visual command center.</h1>
          </div>
        </div>
        <button className="ghost-button">Open queue</button>
      </header>

      <main className="content">
        <section className="hero-card">
          <div className="hero-copy">
            <span className="live-chip">Live intake · 3 denials awaiting review</span>
            <h2>Turn denial letters into credible appeal drafts in one guided flow.</h2>
            <p>
              The interface is designed to feel like a high-trust operations desk: a compact queue,
              an immediate appealability signal, and evidence surfaced with clear provenance.
            </p>
            <div className="hero-actions">
              <button className="primary-button">Start review</button>
              <button className="secondary-button">See evidence trail</button>
            </div>
            <div className="metric-strip">
              {primaryMetrics.map((metric) => (
                <div key={metric.label} className="metric-card">
                  <span>{metric.label}</span>
                  <strong>{metric.value}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="hero-visual">
            <div className="score-ring" style={{ background: scoreGradient(activeCase.appealabilityScore) }}>
              <div className="score-ring-inner">
                <span>Appealability</span>
                <strong>{activeCase.appealabilityScore}</strong>
                <small>{activeCase.likelihood}</small>
              </div>
            </div>
            <div className="signal-card">
              <p>Recommendation</p>
              <strong>Fight this claim</strong>
              <span>Policy language, precedent, and chart notes all support a cited appeal.</span>
            </div>
          </div>
        </section>

        <section className="workspace-grid">
          <div className="panel panel-queue">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Queue</p>
                <h2>Choose a denial</h2>
              </div>
              <span className="panel-note">Updated just now</span>
            </div>
            <div className="queue-list">
              {denialCases.map((item) => (
                <button
                  key={item.id}
                  className={`queue-item ${item.id === activeId ? 'active' : ''}`}
                  onClick={() => setActiveId(item.id)}
                >
                  <div className="queue-topline">
                    <strong>{item.payer}</strong>
                    <StatusPill status={item.status} />
                  </div>
                  <div className="queue-main">
                    <span>{item.claimNumber}</span>
                    <strong>{formatMoney(item.billedAmount)}</strong>
                  </div>
                  <p>{item.denialReason}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="panel panel-detail">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Selected denial</p>
                <h2>{activeCase.payer}</h2>
              </div>
              <StatusPill status={activeCase.status} />
            </div>

            <div className="detail-grid">
              <div className="detail-card accent">
                <span>Claim number</span>
                <strong>{activeCase.claimNumber}</strong>
              </div>
              <div className="detail-card">
                <span>Patient ref</span>
                <strong>{activeCase.patientRef}</strong>
              </div>
              <div className="detail-card">
                <span>Service date</span>
                <strong>{formatDate(activeCase.serviceDate)}</strong>
              </div>
              <div className="detail-card">
                <span>Billed amount</span>
                <strong>{formatMoney(activeCase.billedAmount)}</strong>
              </div>
            </div>

            <div className="detail-block">
              <div>
                <span className="eyebrow">Denial reason</span>
                <p>{activeCase.denialReason}</p>
              </div>
              <div>
                <span className="eyebrow">Loop summary</span>
                <p>{activeCase.summary}</p>
              </div>
            </div>

            <div className="chip-row">
              {activeCase.cptCodes.map((code) => (
                <span key={code} className="code-chip">
                  CPT {code}
                </span>
              ))}
              <span className="code-chip code-chip-muted">CARC {activeCase.denialCode}</span>
            </div>
          </div>

          <div className="panel panel-evidence">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Evidence</p>
                <h2>Grounded support</h2>
              </div>
              <span className="panel-note">4 sources</span>
            </div>
            <div className="evidence-stack">
              {evidenceItems.map((item) => (
                <EvidenceCard key={item.id} item={item} />
              ))}
            </div>
          </div>

          <div className="panel panel-activity">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Workflow</p>
                <h2>What the system already did</h2>
              </div>
              <span className="panel-note">Automatic</span>
            </div>
            <div className="activity-feed">
              {activityFeed.map((item) => (
                <ActivityRow key={item.label} item={item} />
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
