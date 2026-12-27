import { useMemo } from 'react';

interface BarcodeSvgProps {
  value: string;
  height?: number;
  showValue?: boolean;
  className?: string;
}

const DIGIT_PATTERNS = [
  '3211', '2221', '2122', '1411', '1132',
  '1231', '1114', '1312', '1213', '3112',
];

export function BarcodeSvg({ value, height = 40, showValue = true, className = '' }: BarcodeSvgProps) {
  const { bars, totalWidth } = useMemo(() => {
    const clean = (value || '0000000000000').replace(/[^0-9A-Za-z]/g, '');
    const widths: { x: number; w: number; dark: boolean }[] = [];
    let x = 6; // quiet zone

    // Start guard
    [1, 1, 1].forEach((w, i) => {
      widths.push({ x, w: w * 1.4, dark: i % 2 === 0 });
      x += w * 1.4;
    });

    for (let i = 0; i < clean.length; i++) {
      const code = clean.charCodeAt(i) % 10;
      const pattern = DIGIT_PATTERNS[code];
      const isLeft = i < Math.ceil(clean.length / 2);

      // Middle guard
      if (i === Math.ceil(clean.length / 2)) {
        [1, 1, 1, 1, 1].forEach((w, gi) => {
          widths.push({ x, w: w * 1.3, dark: gi % 2 === 1 });
          x += w * 1.3;
        });
      }

      for (let j = 0; j < 4; j++) {
        const w = Number(pattern[j]) * 1.15;
        const dark = isLeft ? j % 2 === 1 : j % 2 === 0;
        widths.push({ x, w, dark });
        x += w;
      }
    }

    // End guard
    [1, 1, 1].forEach((w, i) => {
      widths.push({ x, w: w * 1.4, dark: i % 2 === 0 });
      x += w * 1.4;
    });

    return { bars: widths, totalWidth: x + 6 };
  }, [value]);

  const svgHeight = showValue ? height + 12 : height;

  return (
    <svg
      viewBox={`0 0 ${totalWidth} ${svgHeight}`}
      className={`block w-full max-w-full ${className}`}
      role="img"
      aria-label={`Code-barres ${value}`}
      preserveAspectRatio="xMidYMid meet"
    >
      <rect x="0" y="0" width={totalWidth} height={svgHeight} fill="#FFFFFF" />
      {bars
        .filter((b) => b.dark)
        .map((b, idx) => (
          <rect key={idx} x={b.x} y={1} width={b.w} height={height - 1} fill="#000000" />
        ))}
      {showValue && (
        <text
          x={totalWidth / 2}
          y={height + 9.5}
          textAnchor="middle"
          fontSize="8.5"
          fontFamily="IBM Plex Mono, monospace"
          fontWeight="600"
          fill="#000000"
          letterSpacing="1"
        >
          {value}
        </text>
      )}
    </svg>
  );
}
