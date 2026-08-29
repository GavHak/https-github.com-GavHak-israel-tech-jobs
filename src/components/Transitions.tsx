import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import type { Palette } from '../theme';

/**
 * Hard cuts read as mistakes at 60fps; a 6-frame accent flash on each act
 * boundary makes the change of scene feel deliberate.
 */
export const Transitions: React.FC<{ boundaries: number[]; palette: Palette }> = ({
  boundaries,
  palette,
}) => {
  const frame = useCurrentFrame();
  const nearest = boundaries.find((b) => frame >= b - 3 && frame <= b + 6);
  if (nearest === undefined) return null;

  const opacity = interpolate(frame, [nearest - 3, nearest, nearest + 6], [0, 0.55, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(120deg, #ffffff 0%, ${palette.accent} 55%, #ffffff 100%)`,
        opacity,
        mixBlendMode: 'screen',
      }}
    />
  );
};
