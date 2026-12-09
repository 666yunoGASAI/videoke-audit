import { useEffect, useState } from 'react';
import { CHECKS, runAudit, type AuditReport } from '../lib/audit';
import { scoreClassic, scoreFair } from '../lib/scorers';

const VERDICTS = { fair: 'Fair', rigged: 'Rigged', questionable: 'Questionable' } as const;

/** Runs every check against both machines and shows the evidence. */
export default function AuditPage() {
  const [reports, setReports] = useState<{ classic: AuditReport; fair: AuditReport } | null>(null);
  const [shown, setShown] = useState(0);
  const [running, setRunning] = useState(false);

  function run() {
    setRunning(true);
    setShown(0);
    // Let the button repaint as "Running…" before the work starts.
    window.setTimeout(() => {
      setReports({ classic: runAudit((p) => scoreClassic(p)), fair: runAudit(scoreFair) });
      setRunning(false);
    }, 30);
  }

  // Reveal the rows one by one, unless motion is reduced.
  useEffect(() => {
    if (!reports) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setShown(CHECKS.length);
    if (shown >= CHECKS.length) return;
    const id = window.setTimeout(() => setShown((n) => n + 1), 140);
    return () => window.clearTimeout(id);
  }, [reports, shown]);

  const done = reports !== null && shown >= CHECKS.length;

  return (
    <div className="audit">
      <section className="audit-intro" aria-labelledby="audit-title">
        <h1 id="audit-title">The audit</h1>
        <p>
          A score has no single right answer to check against, so the audit checks relations instead: things any honest scorer must do, like giving the same score to the same
          singing, or not rewarding shouting. Each check runs on dozens of generated performances, and the last one on 300.
        </p>
        <button type="button" className="btn btn-yellow" onClick={run} disabled={running}>
          {running ? 'Running…' : reports ? 'Run it again' : 'Run the audit'}
        </button>
      </section>

      {reports && (
        <section className="report" aria-labelledby="report-title">
          <h2 id="report-title" className="sr-only">
            Results
          </h2>
          <div className="verdicts" aria-live="polite">
            {(['classic', 'fair'] as const).map((m) => (
              <div key={m} className={`verdict verdict-${m}`}>
                <h3>{m === 'classic' ? 'Classic machine' : 'Fair scorer'}</h3>
                {done ? (
                  <>
                    <p className={`stamp stamp-${reports[m].verdict}`} data-testid={`verdict-${m}`}>
                      {VERDICTS[reports[m].verdict]}
                    </p>
                    <p className="verdict-count" data-testid={`passed-${m}`}>
                      Passed {reports[m].passed} of {CHECKS.length} checks
                    </p>
                  </>
                ) : (
                  <p className="verdict-count">Checking…</p>
                )}
              </div>
            ))}
          </div>

          <table className="checks">
            <caption className="sr-only">Each check, and how each machine did</caption>
            <thead>
              <tr>
                <th scope="col">Check</th>
                <th scope="col">Classic machine</th>
                <th scope="col">Fair scorer</th>
              </tr>
            </thead>
            <tbody>
              {CHECKS.slice(0, shown).map((c, i) => (
                <tr key={c.id} data-testid="check-row" data-check={c.id}>
                  <th scope="row">
                    <span className="check-title">{c.title}</span>
                    <span className="check-question">{c.question}</span>
                  </th>
                  {(['classic', 'fair'] as const).map((m) => {
                    const r = reports[m].results[i];
                    return (
                      <td key={m} data-testid={`${m}-result`} data-passed={r.passed}>
                        <span className={`mark ${r.passed ? 'mark-pass' : 'mark-fail'}`}>{r.passed ? 'Pass' : 'Fail'}</span>
                        <span className="evidence">{r.evidence}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
