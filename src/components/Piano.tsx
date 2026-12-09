import { noteName } from '../lib/song';

/** Computer keys for singing with the keyboard: the white keys from middle C up. */
export const KEYS: { key: string; midi: number }[] = [
  { key: 'a', midi: 60 },
  { key: 's', midi: 62 },
  { key: 'd', midi: 64 },
  { key: 'f', midi: 65 },
  { key: 'g', midi: 67 },
  { key: 'h', midi: 69 },
  { key: 'j', midi: 71 },
  { key: 'k', midi: 72 },
];

/** On-screen keys for mouse and touch. Hold a key while the word is lit. */
export default function Piano({ active, onPress, onRelease }: { active: number | null; onPress: (midi: number) => void; onRelease: () => void }) {
  return (
    <div className="piano" role="group" aria-label="Piano: hold a key while the word is lit">
      {KEYS.map((k) => (
        <button
          key={k.key}
          type="button"
          className={`piano-key ${active === k.midi ? 'piano-key-down' : ''}`}
          aria-pressed={active === k.midi}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            onPress(k.midi);
          }}
          onPointerUp={onRelease}
          onPointerCancel={onRelease}
        >
          <span className="piano-note">{noteName(k.midi)}</span>
          <kbd>{k.key.toUpperCase()}</kbd>
        </button>
      ))}
    </div>
  );
}
