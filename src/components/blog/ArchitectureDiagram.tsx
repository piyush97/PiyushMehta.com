import React, { useEffect, useId, useRef, useState } from 'react';

type ComponentType =
  | 'application'
  | 'application-updated'
  | 'load-balancer'
  | 'database-old'
  | 'database-new'
  | 'database-replica'
  | 'database-replica-new'
  | 'replication'
  | 'feature-flags'
  | 'monitoring'
  | 'backup';

type ConnectionType = 'replication' | 'conditional' | 'monitoring' | 'backup';

interface DiagramComponent {
  id: string;
  label: string;
  type: ComponentType;
  x: number;
  y: number;
}

interface DiagramConnection {
  from: string;
  to: string;
  type?: ConnectionType;
}

interface Phase {
  title: string;
  description: string;
  components: DiagramComponent[];
  connections: DiagramConnection[];
}

// Schematic grid. Nodes are laid out on a 4-column by 4-row grid so every phase keeps
// the same landmarks (apps on top, load balancer or flags in the middle, databases below).
// The SVG renders at 1:1 (no viewBox scaling), so the 12px node labels stay 12px.
const NODE_W = 120;
const NODE_H = 76;
const COL_PITCH = 148;
const ROW_PITCH = 116;
const CANVAS_PAD = 8;
const CANVAS_W = CANVAS_PAD * 2 + COL_PITCH * 3 + NODE_W;
const CANVAS_H = CANVAS_PAD * 2 + ROW_PITCH * 3 + NODE_H;
const ARROW_GAP = 4;

const at = (col: number, row: number) => ({
  x: CANVAS_PAD + col * COL_PITCH,
  y: CANVAS_PAD + row * ROW_PITCH,
});

const phases: Phase[] = [
  {
    title: 'Phase 1: Current Architecture',
    description: 'Existing PostgreSQL 12 setup with performance limitations',
    components: [
      { id: 'app1', label: 'App Server 1', type: 'application', ...at(0, 0) },
      { id: 'app2', label: 'App Server 2', type: 'application', ...at(1, 0) },
      { id: 'app3', label: 'App Server 3', type: 'application', ...at(2, 0) },
      { id: 'lb1', label: 'Load Balancer', type: 'load-balancer', ...at(1, 1) },
      { id: 'db1', label: 'PostgreSQL 12\nPrimary', type: 'database-old', ...at(1, 2) },
      { id: 'db2', label: 'Read Replica 1', type: 'database-replica', ...at(0, 3) },
      { id: 'db3', label: 'Read Replica 2', type: 'database-replica', ...at(2, 3) },
    ],
    connections: [
      { from: 'app1', to: 'lb1' },
      { from: 'app2', to: 'lb1' },
      { from: 'app3', to: 'lb1' },
      { from: 'lb1', to: 'db1' },
      { from: 'db1', to: 'db2' },
      { from: 'db1', to: 'db3' },
    ],
  },
  {
    title: 'Phase 2: Replication Setup',
    description: 'Logical replication established between old and new systems',
    components: [
      { id: 'app1', label: 'App Server 1', type: 'application', ...at(0, 0) },
      { id: 'app2', label: 'App Server 2', type: 'application', ...at(1, 0) },
      { id: 'app3', label: 'App Server 3', type: 'application', ...at(2, 0) },
      { id: 'lb1', label: 'Load Balancer', type: 'load-balancer', ...at(1, 1) },
      { id: 'db1', label: 'PostgreSQL 12\nPrimary', type: 'database-old', ...at(1, 2) },
      { id: 'db2', label: 'Read Replica 1', type: 'database-replica', ...at(0, 3) },
      { id: 'repl', label: 'Logical\nReplication', type: 'replication', ...at(2, 2) },
      {
        id: 'aurora1',
        label: 'Aurora PostgreSQL 14\nPrimary',
        type: 'database-new',
        ...at(3, 2),
      },
      {
        id: 'aurora2',
        label: 'Aurora\nRead Replica',
        type: 'database-replica-new',
        ...at(3, 3),
      },
    ],
    connections: [
      { from: 'app1', to: 'lb1' },
      { from: 'app2', to: 'lb1' },
      { from: 'app3', to: 'lb1' },
      { from: 'lb1', to: 'db1' },
      { from: 'db1', to: 'db2' },
      { from: 'db1', to: 'repl', type: 'replication' },
      { from: 'repl', to: 'aurora1', type: 'replication' },
      { from: 'aurora1', to: 'aurora2' },
    ],
  },
  {
    title: 'Phase 3: Dual Database Mode',
    description: 'Applications updated to support both databases with feature flags',
    components: [
      {
        id: 'app1',
        label: 'App Server 1\n(Updated)',
        type: 'application-updated',
        ...at(0, 0),
      },
      {
        id: 'app2',
        label: 'App Server 2\n(Updated)',
        type: 'application-updated',
        ...at(1, 0),
      },
      {
        id: 'app3',
        label: 'App Server 3\n(Updated)',
        type: 'application-updated',
        ...at(2, 0),
      },
      { id: 'ff', label: 'Feature Flags\n(Redis)', type: 'feature-flags', ...at(1, 1) },
      { id: 'db1', label: 'PostgreSQL 12\nPrimary', type: 'database-old', ...at(0, 2) },
      {
        id: 'aurora1',
        label: 'Aurora PostgreSQL 14\nPrimary',
        type: 'database-new',
        ...at(2, 2),
      },
      {
        id: 'aurora2',
        label: 'Aurora\nRead Replica',
        type: 'database-replica-new',
        ...at(2, 3),
      },
      { id: 'monitor', label: 'Monitoring\n(Grafana)', type: 'monitoring', ...at(3, 1) },
    ],
    connections: [
      { from: 'app1', to: 'ff' },
      { from: 'app2', to: 'ff' },
      { from: 'app3', to: 'ff' },
      { from: 'ff', to: 'db1', type: 'conditional' },
      { from: 'ff', to: 'aurora1', type: 'conditional' },
      { from: 'aurora1', to: 'aurora2' },
      { from: 'app1', to: 'monitor', type: 'monitoring' },
      { from: 'aurora1', to: 'monitor', type: 'monitoring' },
    ],
  },
  {
    title: 'Phase 4: Full Migration',
    description: 'Complete cutover to Aurora PostgreSQL 14 with enhanced monitoring',
    components: [
      { id: 'app1', label: 'App Server 1', type: 'application', ...at(0, 0) },
      { id: 'app2', label: 'App Server 2', type: 'application', ...at(1, 0) },
      { id: 'app3', label: 'App Server 3', type: 'application', ...at(2, 0) },
      { id: 'lb1', label: 'Load Balancer\n(Updated)', type: 'load-balancer', ...at(1, 1) },
      {
        id: 'aurora1',
        label: 'Aurora PostgreSQL 14\nPrimary',
        type: 'database-new',
        ...at(1, 2),
      },
      {
        id: 'aurora2',
        label: 'Aurora\nRead Replica 1',
        type: 'database-replica-new',
        ...at(0, 3),
      },
      {
        id: 'aurora3',
        label: 'Aurora\nRead Replica 2',
        type: 'database-replica-new',
        ...at(2, 3),
      },
      { id: 'monitor', label: 'Enhanced\nMonitoring', type: 'monitoring', ...at(3, 1) },
      { id: 'backup', label: 'Aurora\nBackups', type: 'backup', ...at(3, 2) },
    ],
    connections: [
      { from: 'app1', to: 'lb1' },
      { from: 'app2', to: 'lb1' },
      { from: 'app3', to: 'lb1' },
      { from: 'lb1', to: 'aurora1' },
      { from: 'aurora1', to: 'aurora2' },
      { from: 'aurora1', to: 'aurora3' },
      { from: 'aurora1', to: 'monitor', type: 'monitoring' },
      { from: 'aurora1', to: 'backup', type: 'backup' },
    ],
  },
];

const componentDetails: Record<string, { title: string; description: string; specs: string[] }> = {
  application: {
    title: 'Application Server',
    description: 'Node.js application servers running the main application logic',
    specs: ['8 vCPUs', '16GB RAM', 'Auto-scaling enabled'],
  },
  'application-updated': {
    title: 'Updated Application Server',
    description: 'Application servers with dual database support and feature flag integration',
    specs: ['Database abstraction layer', 'Feature flag client', 'Enhanced monitoring'],
  },
  'load-balancer': {
    title: 'Load Balancer',
    description: 'AWS Application Load Balancer distributing traffic across instances',
    specs: ['Health checks enabled', 'SSL termination', 'Auto-scaling target'],
  },
  'database-old': {
    title: 'PostgreSQL 12 (Legacy)',
    description: 'Current production database showing performance limitations',
    specs: ['db.r5.8xlarge', '50TB storage', '100K QPS capacity'],
  },
  'database-new': {
    title: 'Aurora PostgreSQL 14',
    description: 'New high-performance database with improved architecture',
    specs: ['Serverless v2', 'Auto-scaling', '300K+ QPS capacity'],
  },
  'database-replica': {
    title: 'Read Replica (Legacy)',
    description: 'Read-only replica with 2-3 second lag',
    specs: ['db.r5.4xlarge', 'Cross-AZ', 'Read-only queries'],
  },
  'database-replica-new': {
    title: 'Aurora Read Replica',
    description: 'High-performance read replica with minimal lag',
    specs: ['Auto-scaling', '<150ms lag', 'Global read distribution'],
  },
  replication: {
    title: 'Logical Replication',
    description: 'PostgreSQL logical replication for zero-downtime migration',
    specs: ['Real-time sync', 'Data validation', 'Configurable lag alerts'],
  },
  'feature-flags': {
    title: 'Feature Flags (Redis)',
    description: 'Redis-based feature flag system for gradual migration',
    specs: ['Real-time updates', 'User-based routing', 'Rollback capability'],
  },
  monitoring: {
    title: 'Monitoring System',
    description: 'Prometheus, Grafana, and Sentry monitoring and alerting',
    specs: ['Prometheus metrics', 'Grafana dashboards', 'Sentry error tracking'],
  },
  backup: {
    title: 'Aurora Backups',
    description: 'Automated backup system with point-in-time recovery',
    specs: ['Continuous backups', '35-day retention', 'Cross-region replication'],
  },
};

// Node kinds are told apart by three things at once: an icon, the label text, and the
// border (solid for primaries, dashed for read replicas). Colour only reinforces them.
function getComponentStyle(type: string) {
  const baseStyle =
    'flex flex-col items-center justify-center gap-1 rounded-lg border px-2 py-1 text-center text-xs font-semibold leading-tight text-text-primary cursor-pointer transition-colors hover:border-accent';
  switch (type) {
    case 'application-updated':
      return `${baseStyle} bg-info-tint border-info/45`;
    case 'database-old':
      return `${baseStyle} bg-danger-tint border-danger/45`;
    case 'database-replica':
      return `${baseStyle} bg-danger-tint border-danger/45 border-dashed`;
    case 'database-new':
      return `${baseStyle} bg-success-tint border-success/45`;
    case 'database-replica-new':
      return `${baseStyle} bg-success-tint border-success/45 border-dashed`;
    case 'replication':
      return `${baseStyle} bg-info-tint border-info/45`;
    case 'feature-flags':
      return `${baseStyle} bg-surface-2 border-accent/60`;
    case 'backup':
      return `${baseStyle} bg-surface-sunken border-input-border`;
    default:
      return `${baseStyle} bg-surface-2 border-input-border`;
  }
}

function getIconColor(type: string) {
  switch (type) {
    case 'application-updated':
    case 'replication':
      return 'text-info';
    case 'database-old':
    case 'database-replica':
      return 'text-danger';
    case 'database-new':
    case 'database-replica-new':
      return 'text-success';
    case 'feature-flags':
      return 'text-accent';
    default:
      return 'text-text-secondary';
  }
}

type LineStyleKey = 'default' | ConnectionType;

// Lines differ by dash pattern as well as colour, so the legend still works without colour.
const connectionStyles: Record<
  LineStyleKey,
  { stroke: string; width: number; dash?: string; round?: boolean; label: string }
> = {
  default: { stroke: 'var(--color-input-border)', width: 2, label: 'Standard Connection' },
  replication: {
    stroke: 'var(--color-info)',
    width: 2,
    dash: '6 4',
    label: 'Replication Stream',
  },
  conditional: {
    stroke: 'var(--color-accent)',
    width: 2,
    dash: '14 4 3 4',
    label: 'Conditional Routing',
  },
  monitoring: {
    stroke: 'var(--color-text-secondary)',
    width: 2,
    dash: '0.5 5',
    round: true,
    label: 'Monitoring',
  },
  backup: {
    stroke: 'var(--color-text-secondary)',
    width: 2,
    dash: '16 6',
    label: 'Backup Stream',
  },
};

const lineStyleKeys = Object.keys(connectionStyles) as LineStyleKey[];

const iconPaths: Record<string, React.ReactNode> = {
  server: (
    <>
      <rect x="3" y="4" width="18" height="6" rx="1" />
      <rect x="3" y="14" width="18" height="6" rx="1" />
      <path d="M7 7h.01M7 17h.01" />
    </>
  ),
  balancer: (
    <>
      <path d="M12 3v6" />
      <path d="M12 9L5 15v6" />
      <path d="M12 9l7 6v6" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="5" rx="8" ry="3" />
      <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5" />
      <path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
    </>
  ),
  replication: (
    <>
      <path d="M4 8h14l-3-3" />
      <path d="M20 16H6l3 3" />
    </>
  ),
  flag: (
    <>
      <path d="M5 21V4" />
      <path d="M5 4h12l-2 4 2 4H5" />
    </>
  ),
  activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  archive: (
    <>
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
      <path d="M10 12h4" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
};

function iconNameFor(type: string) {
  switch (type) {
    case 'application':
    case 'application-updated':
      return 'server';
    case 'load-balancer':
      return 'balancer';
    case 'database-old':
    case 'database-new':
    case 'database-replica':
    case 'database-replica-new':
      return 'database';
    case 'replication':
      return 'replication';
    case 'feature-flags':
      return 'flag';
    case 'monitoring':
      return 'activity';
    case 'backup':
      return 'archive';
    default:
      return 'server';
  }
}

function Icon({ name, className }: { name: string; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className ?? ''}`}
    >
      {iconPaths[name]}
    </svg>
  );
}

// Clip a centre-to-centre line to the node outlines so arrowheads sit on the edge of a
// node instead of hiding underneath it.
function getEdgeEndpoints(from: DiagramComponent, to: DiagramComponent) {
  const fx = from.x + NODE_W / 2;
  const fy = from.y + NODE_H / 2;
  const tx = to.x + NODE_W / 2;
  const ty = to.y + NODE_H / 2;
  const dx = tx - fx;
  const dy = ty - fy;
  const halfW = NODE_W / 2 + ARROW_GAP;
  const halfH = NODE_H / 2 + ARROW_GAP;
  const scale = Math.min(
    dx === 0 ? Number.POSITIVE_INFINITY : halfW / Math.abs(dx),
    dy === 0 ? Number.POSITIVE_INFINITY : halfH / Math.abs(dy),
  );
  return {
    x1: fx + dx * scale,
    y1: fy + dy * scale,
    x2: tx - dx * scale,
    y2: ty - dy * scale,
  };
}

function plainLabel(label: string) {
  return label.replace(/\n/g, ' ');
}

function LegendLine({ styleKey }: { styleKey: LineStyleKey }) {
  const style = connectionStyles[styleKey];
  return (
    <svg aria-hidden="true" focusable="false" width="40" height="8" className="shrink-0">
      <line
        x1="2"
        y1="4"
        x2="38"
        y2="4"
        stroke={style.stroke}
        strokeWidth={style.width}
        strokeDasharray={style.dash}
        strokeLinecap={style.round ? 'round' : 'butt'}
      />
    </svg>
  );
}

const legendSwatches: { id: string; className: string; label: string; detail?: string }[] = [
  {
    id: 'neutral',
    className: 'bg-surface-2 border-input-border',
    label: 'Application Servers',
    detail: 'also load balancer and monitoring',
  },
  {
    id: 'updated',
    className: 'bg-info-tint border-info/45',
    label: 'Replication',
    detail: 'and updated application servers',
  },
  {
    id: 'legacy',
    className: 'bg-danger-tint border-danger/45',
    label: 'Legacy Database',
    detail: 'PostgreSQL 12',
  },
  {
    id: 'aurora',
    className: 'bg-success-tint border-success/45',
    label: 'New Aurora Database',
    detail: 'PostgreSQL 14',
  },
  {
    id: 'flags',
    className: 'bg-surface-2 border-accent/60',
    label: 'Feature Flags',
    detail: 'routing between databases',
  },
  {
    id: 'replica',
    className: 'bg-surface-2 border-input-border border-dashed',
    label: 'Dashed outline',
    detail: 'read replica',
  },
];

type HeadingLevel = 2 | 3 | 4;

interface ArchitectureDiagramProps {
  /** Heading level for the island title (default 3). Inner headings sit one level below. */
  headingLevel?: HeadingLevel;
}

const ArchitectureDiagram: React.FC<ArchitectureDiagramProps> = ({ headingLevel = 3 }) => {
  const [selectedPhase, setSelectedPhase] = useState<number>(0);
  const [showDetails, setShowDetails] = useState<string | null>(null);

  const baseId = useId();
  const safeId = baseId.replace(/:/g, '');
  const panelId = `${safeId}-panel`;
  const dialogTitleId = `${safeId}-dialog-title`;
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const Heading = `h${headingLevel}` as 'h3';
  const SubHeading = `h${headingLevel + 1}` as 'h4';

  const currentPhase = phases[selectedPhase];

  // Native <dialog> gives focus trapping, Escape-to-close, an inert background and
  // focus return to the node that opened it.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (showDetails && !dialog.open) {
      dialog.showModal();
    } else if (!showDetails && dialog.open) {
      dialog.close();
    }
  }, [showDetails]);

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = (index + 1) % phases.length;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = (index - 1 + phases.length) % phases.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = phases.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setSelectedPhase(next);
    tabRefs.current[next]?.focus();
  };

  const selectedComponent = showDetails
    ? currentPhase.components.find((c) => c.id === showDetails)
    : undefined;
  const selectedDetails = selectedComponent
    ? (componentDetails[selectedComponent.type] ?? {
        title: 'Component',
        description: 'System component',
        specs: [],
      })
    : null;

  return (
    <div className="not-prose w-full max-w-6xl mx-auto p-4 sm:p-6 bg-surface-raised rounded-lg border border-card-border">
      <Heading className="text-xl font-bold text-text-primary mb-6">
        Migration Architecture Evolution
      </Heading>

      {/* Phase Navigation */}
      <div role="tablist" aria-label="Migration phases" className="flex flex-wrap gap-2 mb-6">
        {phases.map((phase, index) => {
          const selected = selectedPhase === index;
          return (
            <button
              type="button"
              role="tab"
              id={`${safeId}-tab-${index}`}
              key={`phase-${phase.title.replace(/\s+/g, '-')}`}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              onClick={() => setSelectedPhase(index)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              className={`min-h-11 px-4 py-2 rounded-lg border text-sm transition-colors ${
                selected
                  ? 'border-accent bg-accent text-accent-foreground font-semibold'
                  : 'border-input-border bg-surface-2 text-text-secondary hover:border-accent hover:text-text-primary'
              }`}
            >
              {phase.title}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={panelId} aria-labelledby={`${safeId}-tab-${selectedPhase}`}>
        {/* Phase Description */}
        <div className="mb-6 p-4 bg-surface-2 rounded-lg border border-card-border">
          <SubHeading className="font-semibold text-text-primary mb-2">
            {currentPhase.title}
          </SubHeading>
          <p className="text-text-secondary">{currentPhase.description}</p>
        </div>

        {/* Architecture Diagram: fixed 1:1 scale so labels never drop below 12px; scrolls on narrow screens */}
        <div
          role="region"
          aria-label={`Diagram for ${currentPhase.title}. Scrolls horizontally on narrow screens.`}
          tabIndex={0}
          className="relative bg-surface-raised rounded-lg border border-card-border p-2 mb-2 overflow-x-auto"
        >
          <svg
            role="group"
            aria-label={`${currentPhase.title} architecture`}
            width={CANVAS_W}
            height={CANVAS_H}
            viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
            className="mx-auto block"
            style={{ maxWidth: 'none', width: CANVAS_W, height: CANVAS_H }}
          >
            <defs>
              {lineStyleKeys.map((key) => (
                <marker
                  key={key}
                  id={`${safeId}-arrow-${key}`}
                  markerUnits="userSpaceOnUse"
                  markerWidth="10"
                  markerHeight="8"
                  refX="9"
                  refY="4"
                  orient="auto"
                >
                  <polygon points="0 0, 10 4, 0 8" fill={connectionStyles[key].stroke} />
                </marker>
              ))}
            </defs>

            {/* Render Connections */}
            {currentPhase.connections.map((connection) => {
              const fromComponent = currentPhase.components.find((c) => c.id === connection.from);
              const toComponent = currentPhase.components.find((c) => c.id === connection.to);
              if (!fromComponent || !toComponent) return null;
              const { x1, y1, x2, y2 } = getEdgeEndpoints(fromComponent, toComponent);
              const styleKey: LineStyleKey = connection.type ?? 'default';
              const style = connectionStyles[styleKey];
              return (
                <line
                  key={`connection-${connection.from}-${connection.to}`}
                  aria-hidden="true"
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={style.stroke}
                  strokeWidth={style.width}
                  strokeDasharray={style.dash}
                  strokeLinecap={style.round ? 'round' : 'butt'}
                  markerEnd={`url(#${safeId}-arrow-${styleKey})`}
                />
              );
            })}

            {/* Render Components */}
            {currentPhase.components.map((component) => (
              <foreignObject
                key={component.id}
                x={component.x}
                y={component.y}
                width={NODE_W}
                height={NODE_H}
                style={{ overflow: 'visible' }}
              >
                <button
                  type="button"
                  className={getComponentStyle(component.type)}
                  aria-haspopup="dialog"
                  onClick={() => setShowDetails(component.id)}
                  style={{ width: NODE_W, height: NODE_H }}
                >
                  <Icon
                    name={iconNameFor(component.type)}
                    className={getIconColor(component.type)}
                  />
                  <span className="whitespace-pre-line">{component.label}</span>
                </button>
              </foreignObject>
            ))}
          </svg>
        </div>

        {/* Text equivalent of the connections, for screen readers */}
        <ul className="sr-only" aria-label="Connections in this phase">
          {currentPhase.connections.map((connection) => {
            const fromComponent = currentPhase.components.find((c) => c.id === connection.from);
            const toComponent = currentPhase.components.find((c) => c.id === connection.to);
            if (!fromComponent || !toComponent) return null;
            const kind = connectionStyles[connection.type ?? 'default'].label;
            return (
              <li key={`connection-text-${connection.from}-${connection.to}`}>
                {plainLabel(fromComponent.label)} to {plainLabel(toComponent.label)}: {kind}
              </li>
            );
          })}
        </ul>

        <p className="mb-6 text-center text-sm text-text-secondary">
          Schematic diagram: layout is illustrative, not to scale. Click a component to view its
          specifications.
        </p>
      </div>

      {/* Component Details Dialog */}
      <dialog
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        onClose={() => setShowDetails(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setShowDetails(null);
        }}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto rounded-lg border border-card-border bg-surface-raised p-0 text-text-primary backdrop:bg-[rgb(0_0_0/0.5)]"
      >
        {selectedComponent && selectedDetails && (
          <div className="p-6">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <SubHeading id={dialogTitleId} className="text-lg font-bold text-text-primary">
                  {selectedDetails.title}
                </SubHeading>
                <p className="text-text-secondary mt-1">{selectedDetails.description}</p>
              </div>
              <button
                type="button"
                aria-label="Close component details"
                onClick={() => setShowDetails(null)}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-input-border bg-surface-2 text-text-secondary transition-colors hover:border-accent hover:text-text-primary"
              >
                <Icon name="close" />
              </button>
            </div>
            <div className="space-y-2">
              <p className="font-semibold text-text-primary">Specifications:</p>
              <ul className="space-y-1">
                {selectedDetails.specs.map((spec) => (
                  <li key={`spec-${spec}`} className="flex items-start">
                    <div className="size-2 bg-accent rounded-full mt-2 mr-3 flex-shrink-0"></div>
                    <span className="text-text-secondary text-sm">{spec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </dialog>

      {/* Legend */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 bg-surface-2 rounded-lg border border-card-border">
          <SubHeading className="font-semibold text-text-primary mb-3">Component Types:</SubHeading>
          <ul className="space-y-2 text-sm text-text-secondary">
            {legendSwatches.map((swatch) => (
              <li key={swatch.id} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`size-4 shrink-0 rounded border ${swatch.className}`}
                ></span>
                <span>
                  {swatch.label}
                  {swatch.detail ? ` (${swatch.detail})` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="p-4 bg-surface-2 rounded-lg border border-card-border">
          <SubHeading className="font-semibold text-text-primary mb-3">
            Connection Types:
          </SubHeading>
          <ul className="space-y-2 text-sm text-text-secondary">
            {lineStyleKeys.map((key) => (
              <li key={key} className="flex items-center gap-2">
                <LegendLine styleKey={key} />
                <span>{connectionStyles[key].label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default ArchitectureDiagram;
