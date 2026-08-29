import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Layout, Palette } from '../theme';

/**
 * The close: pill button snaps in, breathes, and a specular sweep runs across
 * it every ~1.3s so the eye lands on it before the frame ends.
 */
export const CtaButton: React.FC<{
  label: string;
  layout: Layout;
  palette: Palette;
  delay?: number;
  dir: 'ltr' | 'rtl';
}> = ({ label, layout, palette, delay = 0, dir }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const s = spring({ frame: frame - delay, fps, config: { damping: 10, mass: 0.7 } });
  const pulse = 1 + Math.sin(Math.max(0, frame - delay) / 9) * 0.022;
  const sweep = ((Math.max(0, frame - delay) % 78) / 78) * 200 - 50;
  const arrow = dir === 'rtl' ? '←' : '→';

  return (
    <div
      style={{
        position: 'relative',
        alignSelf: 'stretch',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: layout.cta * 0.4,
        padding: `${layout.cta * 0.62}px ${layout.cta * 1.1}px`,
        borderRadius: layout.cta * 1.6,
        background: `linear-gradient(100deg, ${palette.accent}, ${palette.accentDark})`,
        boxShadow: `0 22px 60px ${palette.accent}66, inset 0 1px 0 rgba(255,255,255,0.35)`,
        overflow: 'hidden',
        opacity: s,
        transform: `translateY(${interpolate(s, [0, 1], [layout.cta * 1.2, 0])}px) scale(${(0.9 + s * 0.1) * pulse})`,
      }}
    >
      <span
        style={{
          fontSize: layout.cta,
          fontWeight: 900,
          color: '#fff',
          letterSpacing: '-0.01em',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
      <span style={{ fontSize: layout.cta, fontWeight: 900, color: '#fff' }}>{arrow}</span>
      <span
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: `${sweep}%`,
          width: '28%',
          background: 'linear-gradient(100deg, transparent, rgba(255,255,255,0.42), transparent)',
          transform: 'skewX(-18deg)',
        }}
      />
    </div>
  );
};
