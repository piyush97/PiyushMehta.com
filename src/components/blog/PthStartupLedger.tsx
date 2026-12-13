import React, { useMemo, useState } from 'react';

/**
 * Interpreter-startup ledger. Every flag in this widget was run against a
 * throwaway venv with a planted `hook.pth`; the "measured" numbers in the post
 * come from the same setup. The model reproduces site.py's documented phase
 * order: user site .pth -> environment .pth -> .start -> sitecustomize ->
 * usercustomize -> __main__. Nothing here executes anything.
 */

type FlagKey = 'noSite' | 'isolated' | 'noUserSite' | 'ignoreEnv' | 'userHook' | 'startFile';

const FLAGS: { key: FlagKey; label: string; detail: string; measured: boolean }[] = [
  {
    key: 'noSite',
    label: '-S',
    detail:
      'Skips the site module entirely, so no .pth or .start file is read. It also removes site-packages from sys.path, which is why nobody runs it in production.',
    measured: true,
  },
  {
    key: 'isolated',
    label: '-I',
    detail:
      'Ignores PYTHON* env vars, drops the script directory and the user site. It still imports site, so the environment .pth files run. Measured: the hook fired.',
    measured: true,
  },
  {
    key: 'noUserSite',
    label: '-s',
    detail:
      'Disables the user site only. A hook installed into a venv is untouched. Measured: the hook fired.',
    measured: true,
  },
  {
    key: 'ignoreEnv',
    label: '-E',
    detail:
      'Ignores PYTHON* environment variables. .pth processing is not controlled by an environment variable, so this changes nothing. Measured: the hook fired.',
    measured: true,
  },
  {
    key: 'userHook',
    label: 'hook in ~/.local',
    detail:
      'The same wheel installed with --user writes its .pth into the user site, which site.py processes before your venv. This is the only case -s and -I actually block.',
    measured: true,
  },
  {
    key: 'startFile',
    label: 'matching .start',
    detail:
      'Python 3.15 and later ignore import lines in a .pth when a .start file shares its basename. The hook does not disappear; it moves into a pkg.mod:callable entry point.',
    measured: false,
  },
];

type Status = 'ran' | 'skipped' | 'moved';

const TONE: Record<Status, string> = {
  ran: 'border-danger/45 bg-danger-tint text-danger',
  skipped: 'border-card-border bg-surface-2 text-text-secondary',
  moved: 'border-accent/50 bg-accent/10 text-accent',
};

export default function PthStartupLedger() {
  const [flags, setFlags] = useState<Record<FlagKey, boolean>>({
    noSite: false,
    isolated: false,
    noUserSite: false,
    ignoreEnv: false,
    userHook: false,
    startFile: false,
  });

  const toggle = (k: FlagKey) => setFlags((prev) => ({ ...prev, [k]: !prev[k] }));

  const s = useMemo(() => {
    const siteRuns = !flags.noSite;
    const userSite = siteRuns && !flags.noUserSite && !flags.isolated;
    const venue: 'venv' | 'user' = flags.userHook ? 'user' : 'venv';
    const startRuns = siteRuns && flags.startFile;
    const hookFires = siteRuns && (venue === 'venv' || userSite);
    const channel = !hookFires
      ? venue === 'user'
        ? 'none: the hook is in the user site, which -s or -I disabled'
        : 'none: the interpreter never reached site.py'
      : startRuns
        ? 'zz_probe:run() from zz_probe.start; the .pth import line is ignored'
        : venue === 'user'
          ? 'import zz_probe_hook from ~/.local/lib/pythonX.Y/site-packages/zz_probe.pth'
          : 'import zz_probe_hook from site-packages/zz_probe.pth';
    return { siteRuns, userSite, venue, startRuns, hookFires, channel };
  }, [flags]);

  const rows: { phase: string; call: string; status: Status; note: string }[] = [
    {
      phase: '1',
      call: 'site.main()',
      status: s.siteRuns ? 'ran' : 'skipped',
      note: s.siteRuns
        ? 'with -S the whole chain below never starts'
        : 'sys.flags.no_site set, so nothing else here happens',
    },
    {
      phase: '2',
      call: 'addusersitepackages()',
      status: !s.siteRuns ? 'skipped' : s.userSite ? 'ran' : 'skipped',
      note:
        s.venue === 'user' && s.hookFires
          ? 'user site ~/.local: hook fires'
          : s.venue === 'user'
            ? 'hook is here, but the user site is disabled'
            : s.userSite
              ? 'user site ~/.local, scanned, no hook'
              : 'user site disabled by -s or -I',
    },
    {
      phase: '3',
      call: 'addsitepackages()',
      status: !s.siteRuns ? 'skipped' : s.venue === 'venv' && flags.startFile ? 'moved' : 'ran',
      note:
        s.venue === 'venv'
          ? 'venv site-packages: exec(line) for import lines'
          : 'venv site-packages, scanned, no hook',
    },
    {
      phase: '4',
      call: '.start entry points',
      status: s.startRuns ? 'ran' : 'skipped',
      note: s.startRuns ? 'pkg.mod:callable resolved with strict=True' : 'no .start file shipped',
    },
    {
      phase: '5',
      call: 'sitecustomize',
      status: s.siteRuns ? 'ran' : 'skipped',
      note: 'a second, equally silent injection point',
    },
    {
      phase: '6',
      call: 'usercustomize',
      status: s.userSite ? 'ran' : 'skipped',
      note: 'only when ENABLE_USER_SITE is true',
    },
    {
      phase: '7',
      call: 'your first line',
      status: 'ran',
      note: 'everything above already executed',
    },
  ];

  return (
    <div className="not-prose my-8 rounded-lg border border-card-border bg-surface-raised p-4 font-mono text-xs text-text-primary sm:p-6">
      <p className="text-[11px] uppercase tracking-[0.18em] text-text-secondary">
        interpreter startup ledger
      </p>
      <p className="mt-2 font-sans text-sm text-text-secondary">
        Toggle what you would add to the command line (or to the environment) and watch which phase
        reaches the hook first.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {FLAGS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => toggle(f.key)}
            aria-pressed={flags[f.key]}
            className={`inline-flex min-h-[44px] items-center rounded border px-3 text-[11px] transition-colors ${
              flags[f.key]
                ? 'border-accent bg-accent text-accent-foreground font-semibold'
                : 'border-card-border bg-bg text-text-primary hover:border-accent'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <p className="mt-3 font-sans text-xs leading-relaxed text-text-secondary">
        {FLAGS.filter((f) => flags[f.key])
          .map((f) => f.detail)
          .join(' ') || 'Nothing selected: the plain interpreter start.'}
      </p>

      <ol className="mt-4 space-y-1.5 tabular-nums">
        {rows.map((r) => (
          <li
            key={r.phase}
            className="grid grid-cols-[1.25rem_1fr_auto] items-baseline gap-x-2 gap-y-1 border-b border-card-border pb-1.5"
          >
            <span className="text-text-secondary">{r.phase}</span>
            <span className="break-words text-text-primary">{r.call}</span>
            <span
              className={`justify-self-end rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${TONE[r.status]}`}
            >
              {r.status}
            </span>
            <span className="col-start-2 col-end-4 text-[11px] text-text-secondary">{r.note}</span>
          </li>
        ))}
      </ol>

      <dl className="mt-4 grid gap-2 sm:grid-cols-2">
        <div
          className={`rounded border p-3 text-text-primary ${
            s.hookFires ? 'border-danger/45 bg-danger-tint' : 'border-card-border bg-surface-2'
          }`}
        >
          <dt
            className={`text-[10px] font-semibold uppercase tracking-wide ${
              s.hookFires ? 'text-danger' : 'text-text-secondary'
            }`}
          >
            credential stealer
          </dt>
          <dd className="mt-1 text-sm font-semibold">{s.hookFires ? 'runs' : 'does not run'}</dd>
          <dd className="mt-1 break-words text-[10px] text-text-secondary">{s.channel}</dd>
        </div>
        <div
          className={`rounded border p-3 text-text-primary ${
            s.siteRuns ? 'border-success/45 bg-success-tint' : 'border-danger/45 bg-danger-tint'
          }`}
        >
          <dt
            className={`text-[10px] font-semibold uppercase tracking-wide ${
              s.siteRuns ? 'text-success' : 'text-danger'
            }`}
          >
            third-party imports
          </dt>
          <dd className="mt-1 text-sm font-semibold">
            {s.siteRuns ? 'work' : "ModuleNotFoundError: No module named 'dummypkg'"}
          </dd>
          <dd className="mt-1 text-[10px] text-text-secondary">
            {s.siteRuns ? 'site-packages still on sys.path' : 'measured with -S in a venv'}
          </dd>
        </div>
      </dl>

      <p className="mt-3 font-sans text-xs leading-relaxed text-text-secondary">
        Two flags are the whole story: <code>-I</code> reads like isolation and does not touch this
        code path, and <code>-S</code> does stop it by breaking the environment you were trying to
        protect.
      </p>
      <p className="mt-2 font-sans text-[11px] leading-relaxed text-text-secondary">
        Every flag above was run against a venv with a planted hook; the <code>.start</code> rule
        comes from the 3.15 docs and PEP 829. The widget is a model of <code>site.py</code>, not a
        Python runtime.
      </p>
    </div>
  );
}
