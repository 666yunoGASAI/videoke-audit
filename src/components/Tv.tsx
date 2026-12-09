import type { Performance } from '../lib/performance';
import { SONG, SONG_LENGTH } from '../lib/song';

const LANE_W = 600;
const LANE_H = 120;
const BEFORE = 1000;
const WINDOW = 4000;
const LOW = 57;
const HIGH = 72;

const x = (time: number, now: number) => ((time - (now - BEFORE)) / WINDOW) * LANE_W;
const y = (midi: number) => LANE_H - 10 - ((midi - LOW) / (HIGH - LOW)) * (LANE_H - 20);

/** Folds any octave into the song's range, so a low voice still draws on the lane. */
function intoRange(midi: number): number {
  let m = midi;
  while (m < LOW) m += 12;
  while (m > HIGH) m -= 12;
  return m;
}

/** The videoke screen: song number, lyrics with the colour wipe, and a pitch lane. */
export default function Tv({ now, frames, countdown }: { now: number | null; frames: Performance; countdown: number | null }) {
  const t = now ?? -1;
  const current = SONG.notes.find((n) => t >= n.start && t < n.start + n.duration);
  const line = current?.line ?? (t >= SONG_LENGTH ? 1 : 0);
  const recent = frames.filter((f) => f.midi !== null && f.t > t - BEFORE && f.t <= t);

  return (
    <div className="tv" data-testid="tv">
      <div className="tv-screen">
        <div className="tv-top" aria-hidden="true">
          <span className="tv-number">{SONG.number}</span>
          <span className="tv-title">{SONG.title}</span>
        </div>
        {countdown !== null ? (
          <p className="tv-countdown" aria-live="assertive" data-testid="countdown">
            {countdown}
          </p>
        ) : (
          <svg className="lane" viewBox={`0 0 ${LANE_W} ${LANE_H}`} aria-hidden="true">
            <line x1={x(t, t)} x2={x(t, t)} y1="0" y2={LANE_H} className="lane-now" />
            {SONG.notes.map((n, i) => (
              <rect key={i} x={x(n.start, t)} y={y(n.midi) - 5} width={(n.duration / WINDOW) * LANE_W - 4} height="10" rx="5" className={n === current ? 'lane-note lane-note-now' : 'lane-note'} />
            ))}
            {recent.map((f) => (
              <circle key={f.t} cx={x(f.t, t)} cy={y(intoRange(f.midi!))} r="3.5" className="lane-voice" />
            ))}
          </svg>
        )}
        <div className="lyrics" aria-hidden="true">
          {[0, 1].map((l) => (
            <p key={l} className={`lyric-line ${l === line ? 'lyric-active' : ''}`}>
              {SONG.notes
                .filter((n) => n.line === l)
                .map((n, i) => {
                  const pct = Math.max(0, Math.min(100, ((t - n.start) / n.duration) * 100));
                  return (
                    <span key={i} className={`syllable ${n.joinsNext ? 'syllable-joined' : ''}`} style={{ ['--p' as string]: `${pct}%` }}>
                      {n.syllable}
                    </span>
                  );
                })}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}
