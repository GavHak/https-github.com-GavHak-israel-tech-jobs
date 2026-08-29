import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Palette } from '../theme';

/** Rotating discount seal - the classic "-40%" starburst, animated in. */
export const DiscountSeal: React.FC<{
  percent: number;
  size: number;
  palette: Palette;
  delay?: number;
}> = ({ percent, size, palette, delay = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - delay, fps, config: { damping: 9, mass: 0.6 } });
  const spin = Math.sin((frame - delay) / 40) * 6;

  const points = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 2 === 0 ? 50 : 44;
    return `${50 + Math.cos(a) * r},${50 + Math.sin(a) * r}`;
  }).join(' ');

  return (
    <div
      style={{
        width: size,
        height: size,
        position: 'relative',
        opacity: s,
        transform: `scale(${0.4 + s * 0.6}) rotate(${-10 + spin}deg)`,
      }}
    >
      <svg viewBox="0 0 100 100" width={size} height={size} style={{ position: 'absolute', inset: 0 }}>
        <polygon points={points} fill={palette.danger} />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          fontWeight: 900,
          lineHeight: 0.9,
        }}
      >
        <span style={{ fontSize: size * 0.34 }}>-{percent}%</span>
      </div>
    </div>
  );
};
