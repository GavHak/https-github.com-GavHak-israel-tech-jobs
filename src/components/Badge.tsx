import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Palette } from '../theme';

/** Floating overlay pill ("Best seller", "Free shipping") with a slow drift. */
export const Badge: React.FC<{
  text: string;
  size: number;
  palette: Palette;
  delay?: number;
  variant?: 'solid' | 'glass' | 'gold';
  style?: React.CSSProperties;
}> = ({ text, size, palette, delay = 0, variant = 'glass', style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - delay, fps, config: { damping: 13, mass: 0.6 } });
  const float = Math.sin((frame - delay) / 26) * size * 0.12;

  const skin =
    variant === 'solid'
      ? { background: palette.accent, color: '#fff', border: 'none' }
      : variant === 'gold'
        ? { background: palette.gold, color: '#1a1206', border: 'none' }
        : {
            background: 'rgba(255,255,255,0.14)',
            color: '#fff',
            border: '1px solid rgba(255,255,255,0.3)',
            backdropFilter: 'blur(14px)',
          };

  return (
    <span
      style={{
        ...skin,
        display: 'inline-flex',
        alignItems: 'center',
        gap: size * 0.4,
        padding: `${size * 0.46}px ${size * 0.95}px`,
        borderRadius: size * 2,
        fontSize: size,
        fontWeight: 800,
        letterSpacing: '-0.01em',
        whiteSpace: 'nowrap',
        boxShadow: '0 14px 34px rgba(0,0,0,0.35)',
        opacity: s,
        transform: `translateY(${interpolate(s, [0, 1], [size * 1.4, 0]) + float}px) scale(${0.85 + s * 0.15})`,
        ...style,
      }}
    >
      {text}
    </span>
  );
};
