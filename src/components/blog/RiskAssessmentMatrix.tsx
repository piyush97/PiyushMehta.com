import React, { useId, useState } from 'react';
import NativeModal, { NativeModalClose } from './NativeModal';

interface Risk {
  id: string;
  title: string;
  description: string;
  probability: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high';
  category: 'technical' | 'business' | 'operational';
  mitigation: string[];
  contingency: string;
  owner: string;
  status: 'identified' | 'mitigated' | 'occurred' | 'avoided';
}

const risks: Risk[] = [
  {
    id: 'R001',
    title: 'Replication Lag Spike',
    description: 'Logical replication lag exceeds acceptable threshold during high traffic',
    probability: 'medium',
    impact: 'high',
    category: 'technical',
    mitigation: [
      'Monitor replication lag continuously with alerts',
      'Implement automatic scaling of read replicas',
      'Pre-warm target database with recent data',
      'Schedule migration during low-traffic window',
    ],
    contingency: 'Pause migration and wait for lag to decrease below 2 seconds',
    owner: 'Database Team',
    status: 'avoided',
  },
  {
    id: 'R002',
    title: 'Application Connection Failure',
    description: 'Application fails to establish connections to new database',
    probability: 'medium',
    impact: 'high',
    category: 'technical',
    mitigation: [
      'Implement connection pooling with retry logic',
      'Test connection strings in staging environment',
      'Deploy database abstraction layer with fallback',
      'Prepare emergency DNS rollback procedure',
    ],
    contingency: 'Immediate rollback to original database within 5 minutes',
    owner: 'Platform Team',
    status: 'mitigated',
  },
  {
    id: 'R003',
    title: 'Data Inconsistency',
    description: 'Data corruption or inconsistency during migration process',
    probability: 'low',
    impact: 'high',
    category: 'technical',
    mitigation: [
      'Implement row-count and checksum validation scripts',
      'Perform checksums on critical tables',
      'Run parallel consistency checks during replication',
      'Maintain detailed audit logs of all changes',
    ],
    contingency: 'Stop migration and perform full data reconciliation',
    owner: 'Data Engineering',
    status: 'avoided',
  },
  {
    id: 'R004',
    title: 'Weekend Sales Impact',
    description: 'Migration affects critical weekend sales period',
    probability: 'low',
    impact: 'high',
    category: 'business',
    mitigation: [
      'Schedule migration for early Saturday morning',
      'Complete all operations before peak hours',
      'Coordinate with marketing team on timing',
      'Prepare communication for customer support',
    ],
    contingency: 'Delay migration to following weekend if issues arise',
    owner: 'Business Operations',
    status: 'avoided',
  },
  {
    id: 'R005',
    title: 'Performance Degradation',
    description: 'New database performs worse than expected',
    probability: 'medium',
    impact: 'medium',
    category: 'technical',
    mitigation: [
      'Conduct extensive load testing before migration',
      'Optimize queries and indexes proactively',
      'Prepare performance tuning scripts',
      'Monitor key performance metrics in real-time',
    ],
    contingency: 'Apply emergency performance optimizations or rollback',
    owner: 'Database Team',
    status: 'mitigated',
  },
  {
    id: 'R006',
    title: 'Team Coordination Issues',
    description: 'Poor communication leading to execution errors',
    probability: 'medium',
    impact: 'medium',
    category: 'operational',
    mitigation: [
      'Establish dedicated Slack channel for migration',
      'Conduct pre-migration dry run with all teams',
      'Create detailed runbook with clear responsibilities',
      'Assign primary and backup owners for each task',
    ],
    contingency: 'Escalation to incident commander for decision making',
    owner: 'Engineering Management',
    status: 'mitigated',
  },
  {
    id: 'R007',
    title: 'Monitoring System Failure',
    description: 'Critical monitoring systems fail during migration',
    probability: 'low',
    impact: 'medium',
    category: 'operational',
    mitigation: [
      'Deploy redundant monitoring systems',
      'Create backup alerting through multiple channels',
      'Prepare manual monitoring scripts',
      'Test all monitoring systems before migration',
    ],
    contingency: 'Switch to manual monitoring and extend validation time',
    owner: 'DevOps Team',
    status: 'avoided',
  },
  {
    id: 'R008',
    title: 'Rollback Complexity',
    description: 'Rollback process takes longer than expected',
    probability: 'medium',
    impact: 'high',
    category: 'operational',
    mitigation: [
      'Practice rollback procedures multiple times',
      'Automate rollback steps where possible',
      'Maintain parallel write capabilities during transition',
      'Document step-by-step rollback procedures',
    ],
    contingency: 'Accept extended downtime for safe rollback completion',
    owner: 'Platform Team',
    status: 'mitigated',
  },
  {
    id: 'R009',
    title: 'Third-party Service Integration',
    description: 'External services fail to connect to new database',
    probability: 'low',
    impact: 'low',
    category: 'technical',
    mitigation: [
      'Update all external service configurations',
      'Test integrations in staging environment',
      'Coordinate with third-party vendors',
      'Prepare backup integration methods',
    ],
    contingency: 'Temporarily disable non-critical integrations',
    owner: 'Integration Team',
    status: 'avoided',
  },
];

function getRiskLevel(probability: string, impact: string): string {
  const score = { low: 1, medium: 2, high: 3 };
  const totalScore = score[probability as keyof typeof score] + score[impact as keyof typeof score];
  if (totalScore >= 5) return 'critical';
  if (totalScore >= 4) return 'high';
  if (totalScore >= 3) return 'medium';
  return 'low';
}

function getRiskColor(level: string): string {
  switch (level) {
    case 'critical':
      return 'bg-surface-2 border-danger/45 text-text-primary ring-1 ring-inset ring-danger';
    case 'high':
      return 'bg-surface-2 border-card-border text-text-primary ring-1 ring-inset ring-accent';
    case 'medium':
      return 'bg-surface-2 border-card-border text-text-primary ring-1 ring-inset ring-input-border';
    case 'low':
      return 'bg-surface-2 border-card-border text-text-secondary';
    default:
      return 'bg-surface-2 border-card-border text-text-secondary';
  }
}

// Each status gets its own token colour, an icon shape and a text label, so no status
// relies on colour alone. The label stays in ink for contrast on the tinted surface.
const STATUS_META: Record<Risk['status'], { label: string; badge: string; icon: string }> = {
  avoided: {
    label: 'Avoided',
    badge: 'border-success/45 bg-success-tint',
    icon: 'text-success',
  },
  mitigated: {
    label: 'Mitigated',
    badge: 'border-info/45 bg-info-tint',
    icon: 'text-info',
  },
  occurred: {
    label: 'Occurred',
    badge: 'border-danger/45 bg-danger-tint',
    icon: 'text-danger',
  },
  identified: {
    label: 'Identified',
    badge: 'border-input-border bg-surface-2',
    icon: 'text-text-secondary',
  },
};

function StatusIcon({ status }: { status: Risk['status'] }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      {status === 'avoided' && <path d="M20 6L9 17l-5-5" />}
      {status === 'mitigated' && <path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3z" />}
      {status === 'occurred' && (
        <>
          <path d="M12 3l10 18H2L12 3z" />
          <path d="M12 10v5M12 18h.01" />
        </>
      )}
      {status === 'identified' && (
        <>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}

function StatusBadge({ status }: { status: Risk['status'] }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold text-text-primary ${meta.badge}`}
    >
      <span className={`inline-flex ${meta.icon}`}>
        <StatusIcon status={status} />
      </span>
      {meta.label}
    </span>
  );
}

const RiskAssessmentMatrix: React.FC = () => {
  const [selectedRisk, setSelectedRisk] = useState<Risk | null>(null);
  const titleId = useId();
  const [filterCategory, setFilterCategory] = useState<
    'all' | 'technical' | 'business' | 'operational'
  >('all');

  const filteredRisks =
    filterCategory === 'all' ? risks : risks.filter((risk) => risk.category === filterCategory);

  const riskStats = {
    total: risks.length,
    critical: risks.filter((r) => getRiskLevel(r.probability, r.impact) === 'critical').length,
    avoided: risks.filter((r) => r.status === 'avoided').length,
    mitigated: risks.filter((r) => r.status === 'mitigated').length,
  };

  return (
    <div className="w-full max-w-6xl mx-auto p-6 bg-surface-raised rounded-lg border border-card-border">
      <h3 className="text-xl font-bold text-text-primary mb-6">Migration Risk Assessment Matrix</h3>

      {/* Risk Statistics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-surface-2 p-4 rounded-lg border border-card-border text-center">
          <div className="text-2xl font-bold text-text-primary">{riskStats.total}</div>
          <div className="text-sm text-text-secondary">Total Risks</div>
        </div>
        <div className="bg-surface-2 p-4 rounded-lg border border-card-border text-center">
          <div className="text-2xl font-bold text-text-primary">{riskStats.critical}</div>
          <div className="text-sm text-text-secondary">Critical Risks</div>
        </div>
        <div className="bg-surface-2 p-4 rounded-lg border border-card-border text-center">
          <div className="text-2xl font-bold text-success">{riskStats.avoided}</div>
          <div className="text-sm text-text-secondary">Risks Avoided</div>
        </div>
        <div className="bg-surface-2 p-4 rounded-lg border border-card-border text-center">
          <div className="text-2xl font-bold text-text-primary">{riskStats.mitigated}</div>
          <div className="text-sm text-text-secondary">Risks Mitigated</div>
        </div>
      </div>

      {/* Category Filter */}
      <div role="group" aria-label="Filter risks by category" className="flex flex-wrap gap-2 mb-6">
        {(['all', 'technical', 'business', 'operational'] as const).map((category) => (
          <button
            type="button"
            key={category}
            onClick={() => setFilterCategory(category)}
            aria-pressed={filterCategory === category}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm capitalize transition-colors ${
              filterCategory === category
                ? 'border-accent bg-accent/10 text-accent'
                : 'border-card-border bg-surface-2 text-text-secondary hover:border-accent hover:text-text-primary'
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      {/* Risk Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        {filteredRisks.map((risk) => {
          const riskLevel = getRiskLevel(risk.probability, risk.impact);
          return (
            <button
              key={risk.id}
              type="button"
              onClick={() => setSelectedRisk(risk)}
              className={`w-full text-left p-4 rounded-lg border-2 cursor-pointer transition-colors hover:border-accent ${getRiskColor(riskLevel)}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm text-text-secondary">{risk.id}</span>
                  <StatusBadge status={risk.status} />
                </div>
                <span className="text-xs px-2 py-1 bg-surface-raised border border-card-border rounded capitalize text-text-secondary">
                  {risk.category}
                </span>
              </div>

              <h4 className="font-semibold text-text-primary mb-2">{risk.title}</h4>

              <div className="flex flex-wrap justify-between gap-x-4 text-sm mb-2">
                <span>
                  Probability: <strong className="capitalize">{risk.probability}</strong>
                </span>
                <span>
                  Impact: <strong className="capitalize">{risk.impact}</strong>
                </span>
                <span>
                  Level: <strong className="capitalize">{riskLevel}</strong>
                </span>
              </div>

              <div className="text-sm text-text-secondary mb-2">Owner: {risk.owner}</div>

              <div className="text-xs text-text-secondary">
                Click for detailed mitigation strategies
              </div>
            </button>
          );
        })}
      </div>

      {/* Risk Detail Modal */}
      {selectedRisk && (
        <NativeModal
          labelledBy={titleId}
          onClose={() => setSelectedRisk(null)}
          className="max-w-2xl"
        >
          <div>
            <div className="p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h4 id={titleId} className="text-xl font-bold text-text-primary">
                    {selectedRisk.title}
                  </h4>
                  <p className="text-text-secondary mt-1">{selectedRisk.description}</p>
                </div>
                <NativeModalClose label="Close risk details" />
              </div>

              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="bg-surface-2 border border-card-border p-3 rounded-lg">
                  <div className="text-sm text-text-secondary">Probability</div>
                  <div className="font-semibold capitalize text-text-primary">
                    {selectedRisk.probability}
                  </div>
                </div>
                <div className="bg-surface-2 border border-card-border p-3 rounded-lg">
                  <div className="text-sm text-text-secondary">Impact</div>
                  <div className="font-semibold capitalize text-text-primary">
                    {selectedRisk.impact}
                  </div>
                </div>
                <div className="bg-surface-2 border border-card-border p-3 rounded-lg">
                  <div className="text-sm text-text-secondary">Category</div>
                  <div className="font-semibold capitalize text-text-primary">
                    {selectedRisk.category}
                  </div>
                </div>
                <div className="bg-surface-2 border border-card-border p-3 rounded-lg">
                  <div className="text-sm text-text-secondary">Status</div>
                  <div className="mt-1">
                    <StatusBadge status={selectedRisk.status} />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <h5 className="font-semibold text-text-primary mb-2">Mitigation Strategies:</h5>
                  <ul className="space-y-2">
                    {selectedRisk.mitigation.map((strategy) => (
                      <li key={`strategy-${strategy}`} className="flex items-start">
                        <div className="size-2 bg-accent rounded-full mt-2 mr-3 flex-shrink-0"></div>
                        <span className="text-text-secondary">{strategy}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h5 className="font-semibold text-text-primary mb-2">Contingency Plan:</h5>
                  <p style={{ textAlign: 'left' }} className="text-text-secondary">
                    {selectedRisk.contingency}
                  </p>
                </div>

                <div>
                  <h5 className="font-semibold text-text-primary mb-2">Owner:</h5>
                  <p style={{ textAlign: 'left' }} className="text-text-secondary">
                    {selectedRisk.owner}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </NativeModal>
      )}

      {/* Legend */}
      <div className="mt-6 p-4 bg-surface-2 rounded-lg border border-card-border">
        <h5 className="font-semibold text-text-primary mb-3">Risk Status Legend:</h5>
        <div className="flex flex-wrap gap-3">
          {(['avoided', 'mitigated', 'occurred', 'identified'] as const).map((status) => (
            <StatusBadge key={status} status={status} />
          ))}
        </div>
      </div>
    </div>
  );
};

export default RiskAssessmentMatrix;
