import React from 'react';

export interface PentagonDatum {
  label: string;
  value: number; // 0 to max
  secondaryValue?: number; // optional baseline comparison
}

interface PentagonChartProps {
  data: PentagonDatum[];
  max?: number;
  primaryLabel?: string;
  secondaryLabel?: string;
  size?: number;
}

export const PentagonChart: React.FC<PentagonChartProps> = ({
  data,
  max = 5,
  primaryLabel = 'Current',
  secondaryLabel = 'Baseline',
  size = 280,
}) => {
  const cx = size / 2;
  const cy = size / 2 + 4;
  const radius = size * 0.31;
  const count = data.length;

  const getPoint = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    const r = radius * Math.max(0, Math.min(1, value / max));
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  };

  const toPath = (values: number[]) =>
    values
      .map((val, i) => {
        const pt = getPoint(i, val);
        return `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      })
      .join(' ') + ' Z';

  const rings = [0.25, 0.5, 0.75, 1];
  const hasSecondary = data.some((d) => d.secondaryValue !== undefined);

  return (
    <div className="flex flex-col items-center gap-3">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[300px] h-auto"
        role="img"
        aria-label={`Radar chart showing ${data.map((d) => `${d.label} ${d.value} of ${max}`).join(', ')}`}
      >
        {/* Grid rings */}
        {rings.map((ratio) => (
          <path
            key={ratio}
            d={toPath(data.map(() => max * ratio))}
            fill="none"
            stroke="var(--cv-border)"
            strokeWidth={ratio === 1 ? 1.5 : 1}
          />
        ))}

        {/* Radial axes */}
        {data.map((d, i) => {
          const outer = getPoint(i, max);
          return (
            <line
              key={d.label}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="var(--cv-border)"
              strokeWidth="1"
            />
          );
        })}

        {/* Optional Baseline polygon */}
        {hasSecondary && (
          <path
            d={toPath(data.map((d) => d.secondaryValue ?? 0))}
            fill="var(--cv-ink-muted)"
            fillOpacity="0.12"
            stroke="var(--cv-ink-muted)"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
        )}

        {/* Primary polygon */}
        <path
          d={toPath(data.map((d) => d.value))}
          fill="var(--cv-accent)"
          fillOpacity="0.22"
          stroke="var(--cv-accent)"
          strokeWidth="2.5"
        />

        {/* Vertex dots */}
        {data.map((d, i) => {
          const pt = getPoint(i, d.value);
          return (
            <circle
              key={`pt-${d.label}`}
              cx={pt.x}
              cy={pt.y}
              r={4}
              fill="var(--cv-accent)"
            />
          );
        })}

        {/* Labels */}
        {data.map((d, i) => {
          const angle = (Math.PI * 2 * i) / count - Math.PI / 2;
          const labelR = radius + 28;
          const lx = cx + Math.cos(angle) * labelR;
          const ly = cy + Math.sin(angle) * labelR;
          const textAnchor =
            Math.cos(angle) > 0.25 ? 'start' : Math.cos(angle) < -0.25 ? 'end' : 'middle';
          return (
            <text
              key={`lbl-${d.label}`}
              x={lx}
              y={ly}
              textAnchor={textAnchor}
              dominantBaseline="middle"
              fill="var(--cv-ink)"
              fontSize="12"
              fontWeight="600"
            >
              {d.label}
            </text>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--cv-ink-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-3 h-0.5 inline-block rounded"
            style={{ backgroundColor: 'var(--cv-accent)' }}
            aria-hidden="true"
          />
          {primaryLabel}
        </span>
        {hasSecondary && (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3 h-0.5 inline-block rounded border-b border-dashed"
              style={{ borderColor: 'var(--cv-ink-muted)' }}
              aria-hidden="true"
            />
            {secondaryLabel}
          </span>
        )}
      </div>
    </div>
  );
};
