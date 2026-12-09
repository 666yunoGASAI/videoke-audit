/** LED digits, the way a videoke machine shows its score. */
const SEGMENTS: Record<string, string> = {
  a: '6,2 34,2 30,8 10,8',
  b: '36,4 36,30 32,27 32,10',
  c: '36,34 36,60 32,54 32,37',
  d: '6,62 34,62 30,56 10,56',
  e: '4,34 8,37 8,54 4,60',
  f: '4,4 8,10 8,27 4,30',
  g: '7,32 11,29 29,29 33,32 29,35 11,35',
};
const DIGITS: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abged',
  '3': 'abgcd',
  '4': 'fgbc',
  '5': 'afgcd',
  '6': 'afgedc',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
};

export default function SevenSegment({ value, digits = 3 }: { value: number; digits?: number }) {
  const text = String(value).padStart(digits, ' ');
  return (
    <svg className="seven" viewBox={`0 0 ${digits * 44} 64`} aria-hidden="true">
      {[...text].map((ch, i) => (
        <g key={i} transform={`translate(${i * 44} 0)`}>
          {Object.entries(SEGMENTS).map(([seg, points]) => (
            <polygon key={seg} points={points} className={DIGITS[ch]?.includes(seg) ? 'seg-on' : 'seg-off'} />
          ))}
        </g>
      ))}
    </svg>
  );
}
