import React from 'react';

interface SparklineProps {
  values: number[];
  positive: boolean;
  redUp: boolean;
  width?: number;
  height?: number;
}

export const Sparkline: React.FC<SparklineProps> = ({
  values,
  positive,
  redUp,
  width = 88,
  height = 28,
}) => {
  if (!values || values.length < 2) {
    return <div style={{ width, height }} className="bg-slate-800/40 rounded" />;
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const pad = 2;

  const points = values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (width - pad * 2);
      const y = height - pad - ((v - min) / range) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const strokeColor = positive
    ? redUp
      ? '#fb7185'
      : '#34d399'
    : redUp
      ? '#34d399'
      : '#fb7185';

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
};
