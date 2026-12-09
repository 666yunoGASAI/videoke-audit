import { useEffect, useRef, useState } from 'react';
import type { Performance } from '../lib/performance';
import { classicMessage, fairSummary, judgeNotes, ON_PITCH_CENTS } from '../lib/scorers';
import SevenSegment from './SevenSegment';

export interface Scored {
  who: string;
  performance: Performance;
  classic: number;
  fair: number;
}

function describeNote(cents: number | null, credit: number): string {
  if (cents === null) return 'not sung';
  if (Math.abs(cents) <= ON_PITCH_CENTS) return credit < 1 ? 'on pitch, but cut short' : 'on pitch';
  const semis = Math.abs(cents / 100).toFixed(1);
  return `${semis} semitones ${cents > 0 ? 'sharp' : 'flat'}`;
}

/** Same performance, two machines, side by side. */
export default function Result({ scored, onAgain }: { scored: Scored; onAgain: () => void }) {
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [shown, setShown] = useState(reduce ? scored.classic : 0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const notes = judgeNotes(scored.performance);
  const summary = fairSummary(scored.performance);

  useEffect(() => {
    headingRef.current?.focus();
    if (reduce) return;
    let value = 0;
    const id = window.setInterval(() => {
      value = Math.min(scored.classic, value + 3);
      setShown(value);
      if (value >= scored.classic) window.clearInterval(id);
    }, 30);
    return () => window.clearInterval(id);
  }, [scored.classic, reduce]);

  const counting = shown < scored.classic;

  return (
    <section className="result" aria-labelledby="result-title">
      <h2 id="result-title" ref={headingRef} tabIndex={-1}>
        {scored.who}: same singing, two machines
      </h2>
      <div className="result-cols">
        <div className="machine machine-classic">
          <h3>Classic machine</h3>
          <div className="led" role="img" aria-label={`Score ${scored.classic}`}>
            <SevenSegment value={shown} />
          </div>
          <p className="classic-score" data-testid="classic-score" data-final={scored.classic}>
            {counting ? ' ' : scored.classic}
          </p>
          <p className="classic-message">{counting ? ' ' : classicMessage(scored.classic)}</p>
        </div>
        <div className="machine machine-fair">
          <h3>Fair scorer</h3>
          <p className="fair-score" data-testid="fair-score">
            {scored.fair}
          </p>
          <p className="fair-line" data-testid="notes-on-pitch">
            {summary.onPitch} of {summary.total} notes on pitch{summary.missed ? ` · ${summary.missed} not sung` : ''}
          </p>
          <ol className="note-strip" aria-label="Every note">
            {notes.map((n, i) => (
              <li key={i} className={n.credit >= 0.99 ? 'n-good' : n.credit > 0 ? 'n-some' : 'n-none'} title={`${n.note.syllable} ${describeNote(n.cents, n.credit)}`}>
                <span className="note-syl">{n.note.syllable}</span>
                <span className="sr-only">: {describeNote(n.cents, n.credit)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div className="result-actions">
        <button type="button" className="btn btn-yellow" onClick={onAgain}>
          Sing again
        </button>
        <a href="#/audit" className="btn btn-ghost">
          Why so different? See the audit
        </a>
      </div>
    </section>
  );
}
