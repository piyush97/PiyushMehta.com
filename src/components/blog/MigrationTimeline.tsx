import React, { useId, useRef, useState } from 'react';

interface TimelineEvent {
  time: string;
  title: string;
  description: string;
  status: 'completed' | 'in-progress' | 'pending' | 'critical';
  details: string[];
  metrics?: {
    replicationLag?: string;
    connections?: string;
    responseTime?: string;
  };
}

type EventStatus = TimelineEvent['status'];

// Every status pairs a token colour with an icon shape and a text label.
const STATUS_META: Record<EventStatus, { label: string; badge: string; icon: string }> = {
  completed: {
    label: 'Completed',
    badge: 'border-success/45 bg-success-tint',
    icon: 'text-success',
  },
  'in-progress': {
    label: 'In progress',
    badge: 'border-info/45 bg-info-tint',
    icon: 'text-info',
  },
  pending: {
    label: 'Pending',
    badge: 'border-input-border bg-surface-2',
    icon: 'text-text-secondary',
  },
  critical: {
    label: 'Critical',
    badge: 'border-danger/45 bg-danger-tint',
    icon: 'text-danger',
  },
};

function StatusIcon({ status, size = 14 }: { status: EventStatus; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      {status === 'completed' && <path d="M20 6L9 17l-5-5" />}
      {status === 'in-progress' && (
        <>
          <path d="M21 12a9 9 0 1 1-3-6.7" />
          <path d="M21 4v5h-5" />
        </>
      )}
      {status === 'pending' && <circle cx="12" cy="12" r="9" />}
      {status === 'critical' && (
        <>
          <path d="M12 3l10 18H2L12 3z" />
          <path d="M12 10v5M12 18h.01" />
        </>
      )}
    </svg>
  );
}

function StatusBadge({ status }: { status: EventStatus }) {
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

const MigrationTimeline: React.FC = () => {
  const [selectedHour, setSelectedHour] = useState<number>(0);
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const panelId = `${baseId}-panel`;

  const timelineData: TimelineEvent[] = [
    {
      time: '2:00 AM',
      title: 'Preparation Phase',
      description: 'Final validation and preparation for cutover',
      status: 'completed',
      details: [
        'Disabled logical replication subscription',
        'Ran row-count and checksum validation script',
        'Enabled maintenance mode for write operations',
        'Notified stakeholders of cutover start',
        'Verified all monitoring systems operational',
      ],
      metrics: {
        replicationLag: '0.8s',
        connections: '45/200',
        responseTime: '2.1s',
      },
    },
    {
      time: '3:00 AM',
      title: 'Database Switch',
      description: 'Critical cutover operations executed',
      status: 'completed',
      details: [
        'Updated DNS to point to new database cluster',
        'Modified feature flags to route 100% traffic',
        'Performed rolling restart of application servers',
        'Validated new connection establishment',
        'Confirmed zero connection errors',
      ],
      metrics: {
        replicationLag: 'N/A',
        connections: '52/200',
        responseTime: '1.9s',
      },
    },
    {
      time: '4:00 AM',
      title: 'Validation & Issues',
      description: 'System validation and critical issue resolution',
      status: 'critical',
      details: [
        'Discovered connection pool exhaustion (resolved)',
        'Implemented emergency connection scaling',
        'Ran post-migration validation suite',
        'Identified and resolved cache inconsistencies',
        'Confirmed all critical user flows working',
      ],
      metrics: {
        replicationLag: 'N/A',
        connections: '89/200',
        responseTime: '0.9s',
      },
    },
    {
      time: '5:00 AM',
      title: 'Optimization & Monitoring',
      description: 'Performance optimization and monitoring setup',
      status: 'completed',
      details: [
        'Updated database statistics (ANALYZE)',
        'Created missing performance indexes',
        'Configured enhanced monitoring alerts',
        'Warmed critical application caches',
        'Validated business metrics alignment',
      ],
      metrics: {
        replicationLag: 'N/A',
        connections: '61/200',
        responseTime: '0.7s',
      },
    },
  ];

  const current = timelineData[selectedHour];

  // Roving focus: arrow keys, Home and End move between hour tabs and select them.
  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = timelineData.length - 1;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = index === last ? 0 : index + 1;
        break;
      case 'ArrowLeft':
        next = index === 0 ? last : index - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    setSelectedHour(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-6 bg-surface-raised rounded-lg border border-card-border">
      <h3 className="text-xl font-bold text-text-primary mb-6">
        Migration Cutover Timeline (4-Hour Window)
      </h3>

      {/* Timeline Navigation */}
      <div
        role="tablist"
        aria-label="Cutover hour"
        className="flex gap-x-2 mb-5 p-1 overflow-x-auto"
      >
        {timelineData.map((event, index) => {
          const selected = selectedHour === index;
          return (
            <button
              type="button"
              role="tab"
              key={`timeline-${event.time}`}
              id={`${baseId}-tab-${index}`}
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              onClick={() => setSelectedHour(index)}
              onKeyDown={(keyEvent) => handleTabKeyDown(keyEvent, index)}
              className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-md border px-4 py-2 text-sm font-medium transition-colors ${
                selected
                  ? 'border-accent bg-accent text-accent-foreground'
                  : 'border-card-border bg-surface-2 text-text-secondary hover:border-accent hover:text-text-primary'
              }`}
            >
              {event.time}
            </button>
          );
        })}
      </div>

      {/* Selected Hour Details */}
      <div
        role="tabpanel"
        id={panelId}
        aria-labelledby={`${baseId}-tab-${selectedHour}`}
        tabIndex={0}
        className="rounded-lg p-6 border border-card-border"
      >
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="text-lg font-semibold text-text-primary">{current.title}</h4>
            <p className="text-text-secondary">{current.description}</p>
          </div>
          <StatusBadge status={current.status} />
        </div>

        {/* Metrics */}
        {current.metrics && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="bg-surface-2 border border-card-border p-3 rounded-lg">
              <div className="text-sm text-text-secondary">Replication Lag</div>
              <div className="text-xl font-bold text-text-primary">
                {current.metrics.replicationLag}
              </div>
            </div>
            <div className="bg-surface-2 border border-card-border p-3 rounded-lg">
              <div className="text-sm text-text-secondary">Active Connections</div>
              <div className="text-xl font-bold text-text-primary">
                {current.metrics.connections}
              </div>
            </div>
            <div className="bg-surface-2 border border-card-border p-3 rounded-lg">
              <div className="text-sm text-text-secondary">Avg Response Time</div>
              <div className="text-xl font-bold text-text-primary">
                {current.metrics.responseTime}
              </div>
            </div>
          </div>
        )}

        {/* Details */}
        <div className="space-y-3">
          <h5 className="font-semibold text-text-primary">Actions Performed:</h5>
          <ul className="space-y-2">
            {current.details.map((detail) => (
              <li key={`detail-${current.time}-${detail}`} className="flex items-start">
                <div className="size-2 bg-accent rounded-full mt-2 mr-3 flex-shrink-0"></div>
                <span className="text-text-secondary">{detail}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Critical Issue Callout */}
        {current.status === 'critical' && (
          <div className="mt-6 p-4 bg-danger-tint border border-danger/45 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex text-danger">
                <StatusIcon status="critical" size={18} />
              </span>
              <span className="font-semibold text-text-primary">Critical Issue Resolved</span>
            </div>
            <p className="text-text-secondary text-sm">
              Connection pool exhaustion detected and resolved within 15 minutes using emergency
              scaling procedures. This demonstrates the importance of having detailed rollback and
              scaling plans ready.
            </p>
          </div>
        )}
      </div>

      {/* Progress Indicator */}
      <div className="mt-6">
        <div className="flex justify-between items-center mb-2">
          <span className="text-sm text-text-secondary">Migration Progress</span>
          <span className="text-sm font-semibold text-text-primary">
            {Math.round(((selectedHour + 1) / timelineData.length) * 100)}% Complete
          </span>
        </div>
        <div
          aria-hidden="true"
          className="w-full bg-surface-2 border border-card-border rounded-full h-2 overflow-hidden"
        >
          <div
            className="bg-accent h-full rounded-full transition-[width] duration-300"
            style={{ width: `${((selectedHour + 1) / timelineData.length) * 100}%` }}
          ></div>
        </div>
      </div>
    </div>
  );
};

export default MigrationTimeline;
