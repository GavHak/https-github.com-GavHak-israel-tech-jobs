import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Caption } from '../types';
import type { Layout, Palette } from '../theme';
import { textShadow } from '../theme';

/**
 * Word-by-word kinetic subtitles. Meta feed autoplays muted, so these carry the
 * whole message on their own; one chunk is on screen at a time, high contrast,
 * with the emphasised chunks picking up the brand accent.
 */
export const KineticCaptions: React.FC<{
  captions: Caption[];
  /** Absolute ms at which the enclosing sequence starts. */
  originMs: number;
  layout: Layout;
  palette: Palette;
  size?: number;
  align?: React.CSSProperties['textAlign'];
}> = ({ captions, originMs, layout, palette, size, align = 'center' }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const nowMs = originMs + (frame / fps) * 1000;

  const index = captions.findIndex((c) => nowMs >= c.fromMs && nowMs < c.toMs);
  const active = index >= 0 ? captions[index] : null;
  if (!active) return null;

  const localFrame = frame - ((active.fromMs - originMs) / 1000) * fps;
  const s = spring({ frame: localFrame, fps, config: { damping: 12, mass: 0.5 } });
  const out = interpolate(nowMs, [active.toMs - 90, active.toMs], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const fontSize = size ?? layout.caption;

  return (
    <div style={{ textAlign: align, opacity: out }}>
      <span
        style={{
          display: 'inline-block',
          fontSize,
          fontWeight: 900,
          lineHeight: 1.1,
          letterSpacing: '-0.02em',
          color: active.emphasis ? palette.gold : '#fff',
          textShadow,
          transform: `translateY(${interpolate(s, [0, 1], [fontSize * 0.5, 0])}px) scale(${0.82 + s * 0.18})`,
          opacity: s,
        }}
      >
        {active.text}
      </span>
    </div>
  );
};
