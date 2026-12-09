import { useCallback, useEffect, useRef, useState } from 'react';
import Piano, { KEYS } from '../components/Piano';
import Result, { type Scored } from '../components/Result';
import Tv from '../components/Tv';
import { openMicrophone, playPerformance, playTone, type Microphone } from '../lib/audio';
import { FRAME_MS, SAMPLE_SINGERS, type Frame, type Performance, type SampleSinger } from '../lib/performance';
import { scoreClassic, scoreFair } from '../lib/scorers';
import { SONG_LENGTH } from '../lib/song';

type Phase = 'pick' | 'countdown' | 'singing' | 'scoring' | 'result';
type Source = { kind: 'keyboard' } | { kind: 'mic'; mic: Microphone } | { kind: 'sample'; singer: SampleSinger; performance: Performance };

const KEYBOARD_VOLUME = 0.5;
const TAIL_MS = 300;

export default function SingPage() {
  const [phase, setPhase] = useState<Phase>('pick');
  const [count, setCount] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [frames, setFrames] = useState<Performance>([]);
  const [scored, setScored] = useState<Scored | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const source = useRef<Source | null>(null);
  const heldRef = useRef<number | null>(null);
  const stopTone = useRef<() => void>(() => {});
  const stopVoice = useRef<() => void>(() => {});
  const timers = useRef<number[]>([]);
  const recorded = useRef<Performance>([]);

  const clearTimers = () => {
    timers.current.forEach((t) => {
      window.clearTimeout(t);
      window.clearInterval(t);
    });
    timers.current = [];
  };

  const press = useCallback((midi: number) => {
    if (heldRef.current === midi) return;
    stopTone.current();
    heldRef.current = midi;
    setHeld(midi);
    stopTone.current = playTone(midi);
  }, []);

  const release = useCallback(() => {
    stopTone.current();
    heldRef.current = null;
    setHeld(null);
  }, []);

  // Computer keys work any time (practice before you start).
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select')) return;
      const k = KEYS.find((x) => x.key === e.key.toLowerCase());
      if (k) press(k.midi);
    };
    const up = (e: KeyboardEvent) => {
      const k = KEYS.find((x) => x.key === e.key.toLowerCase());
      if (k && heldRef.current === k.midi) release();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [press, release]);

  const finish = useCallback(() => {
    clearTimers();
    const s = source.current!;
    const performance = s.kind === 'sample' ? s.performance : recorded.current;
    if (s.kind === 'mic') s.mic.close();
    stopVoice.current();
    const who = s.kind === 'sample' ? s.singer.name : 'You';
    setScored({ who, performance, classic: scoreClassic(performance), fair: scoreFair(performance) });
    setPhase('scoring');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    timers.current.push(window.setTimeout(() => setPhase('result'), reduce ? 200 : 1600));
  }, []);

  const read = (t: number): Frame => {
    const s = source.current!;
    if (s.kind === 'sample') return s.performance[Math.min(s.performance.length - 1, Math.floor(t / FRAME_MS))] ?? { t, midi: null, volume: 0 };
    if (s.kind === 'mic') return { t, ...s.mic.read() };
    return heldRef.current === null ? { t, midi: null, volume: 0 } : { t, midi: heldRef.current, volume: KEYBOARD_VOLUME };
  };

  const begin = useCallback(() => {
    const startedAt = performance.now();
    recorded.current = [];
    setFrames([]);
    setPhase('singing');
    setCount(null);
    const s = source.current!;
    if (s.kind === 'sample') stopVoice.current = playPerformance(s.performance);
    const id = window.setInterval(() => {
      const t = performance.now() - startedAt;
      if (t >= SONG_LENGTH + TAIL_MS) return finish();
      if (t < SONG_LENGTH) recorded.current.push({ ...read(Math.floor(t / FRAME_MS) * FRAME_MS), t: Math.floor(t / FRAME_MS) * FRAME_MS });
      setNow(t);
      setFrames(recorded.current.slice(-60));
    }, FRAME_MS);
    timers.current.push(id);
  }, [finish]); // eslint-disable-line react-hooks/exhaustive-deps

  async function start(next: Source['kind'], singer?: SampleSinger) {
    setError(null);
    try {
      if (next === 'mic') source.current = { kind: 'mic', mic: await openMicrophone() };
      else if (next === 'sample') source.current = { kind: 'sample', singer: singer!, performance: singer!.perform() };
      else source.current = { kind: 'keyboard' };
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    setPhase('countdown');
    setNow(null);
    [3, 2, 1].forEach((n, i) => timers.current.push(window.setTimeout(() => setCount(n), i * 1000)));
    timers.current.push(window.setTimeout(begin, 3000));
  }

  function stop() {
    clearTimers();
    stopVoice.current();
    if (source.current?.kind === 'mic') source.current.mic.close();
    setPhase('pick');
    setCount(null);
    setNow(null);
  }

  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const singing = phase === 'countdown' || phase === 'singing';
  const kind = source.current?.kind;

  return (
    <div className="sing">
      {phase !== 'result' && <Tv now={now} frames={frames} countdown={phase === 'countdown' ? count ?? 3 : null} />}

      {phase === 'pick' && (
        <section className="pick" aria-labelledby="pick-title">
          <h1 id="pick-title">Sing, then see what each machine gives you</h1>
          <p className="pick-sub">One performance goes to two scorers: a classic machine and a fair one. Sing it yourself, or let a sample singer try.</p>
          <div className="modes">
            <div className="mode-card">
              <h2>With your keyboard</h2>
              <p>Hold a key while its word is lit. A S D F G H are C D E F G A.</p>
              <button type="button" className="btn btn-yellow" onClick={() => void start('keyboard')}>
                Sing with the keyboard
              </button>
            </div>
            <div className="mode-card">
              <h2>With your voice</h2>
              <p>Real pitch detection, right in the browser. Nothing is recorded or sent anywhere.</p>
              <button type="button" className="btn btn-yellow" onClick={() => void start('mic')}>
                Sing into the microphone
              </button>
            </div>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <h2 className="singers-title">Or let someone else sing</h2>
          <ul className="singers">
            {SAMPLE_SINGERS.map((s) => (
              <li key={s.id}>
                <button type="button" className="singer" onClick={() => void start('sample', s)}>
                  <span className="singer-name">{s.name}</span>
                  <span className="singer-blurb">{s.blurb}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {singing && (
        <div className="controls">
          {kind !== 'sample' && kind !== 'mic' && <Piano active={held} onPress={press} onRelease={release} />}
          {kind === 'mic' && <p className="listening">Listening… sing along with the lit words.</p>}
          {kind === 'sample' && source.current?.kind === 'sample' && <p className="listening">{source.current.singer.name} is singing…</p>}
          <div className="control-actions">
            {kind === 'sample' && phase === 'singing' && (
              <button type="button" className="btn btn-ghost" onClick={finish}>
                Skip to the scores
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={stop}>
              Stop
            </button>
          </div>
        </div>
      )}

      {phase === 'scoring' && (
        <p className="scoring" role="status">
          <span className="drum" aria-hidden="true" />
          Scoring…
        </p>
      )}

      {phase === 'result' && scored && <Result scored={scored} onAgain={() => setPhase('pick')} />}
    </div>
  );
}
