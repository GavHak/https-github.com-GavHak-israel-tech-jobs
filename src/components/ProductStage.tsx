import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { KenBurns } from '../types';
import type { Palette } from '../theme';

/**
 * Full-bleed product stage: blurred backdrop plate, brand gradient wash, then
 * the (usually knocked-out) product shot under a continuous Ken Burns move.
 */
export const ProductStage: React.FC<{
  shot: string;
  backdrop?: string;
  kenBurns: KenBurns;
  palette: Palette;
  /** Fraction of the frame height the product may occupy. */
  scale?: number;
  /** Vertical bias: negative lifts the product towards the top of frame. */
  offsetY?: number;
  /**
   * False when the shot still carries its original background. Those are
   * framed as a photo card rather than floated, so an un-knocked studio white
   * does not read as a rendering mistake.
   */
  isCutout?: boolean;
}> = ({ shot, backdrop, kenBurns, palette, scale = 0.62, offsetY = -0.06, isCutout = true }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, width, height } = useVideoConfig();

  const p = interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [0, 1], {
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.33, 0, 0.2, 1),
  });

  const s = kenBurns.fromScale + (kenBurns.toScale - kenBurns.fromScale) * p;
  const x = (kenBurns.fromX + (kenBurns.toX - kenBurns.fromX) * p) * (width / 100);
  const y = (kenBurns.fromY + (kenBurns.toY - kenBurns.fromY) * p) * (height / 100);

  // Entrance: the first frames must already be moving, per the 2-second rule.
  const entry = interpolate(frame, [0, 14], [0, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });

  return (
    <AbsoluteFill style={{ backgroundColor: palette.accentDark, overflow: 'hidden' }}>
      {backdrop ? (
        <Img
          src={staticFile(backdrop)}
          style={{
            position: 'absolute',
            width: '116%',
            height: '116%',
            left: '-8%',
            top: '-8%',
            objectFit: 'cover',
            transform: `scale(${1 + p * 0.06}) translate(${-x * 0.25}px, ${-y * 0.25}px)`,
            opacity: 0.9,
          }}
        />
      ) : null}

      {/* Brand wash keeps every scene on-palette regardless of the photo. */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(120% 80% at 50% 35%, ${palette.accent}22 0%, ${palette.accentDark}cc 62%, #05070c 100%)`,
        }}
      />

      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div
          style={{
            width: `${scale * 100}%`,
            height: `${scale * 100}%`,
            transform: `translate(${x}px, ${y + height * offsetY}px) scale(${s * (0.94 + entry * 0.06)})`,
            opacity: entry,
            ...(isCutout
              ? { filter: 'drop-shadow(0 40px 70px rgba(0,0,0,0.55))' }
              : {
                  borderRadius: width * 0.045,
                  overflow: 'hidden',
                  border: '2px solid rgba(255,255,255,0.22)',
                  boxShadow: '0 40px 80px rgba(0,0,0,0.55)',
                }),
          }}
        >
          <Img
            src={staticFile(shot)}
            style={{
              width: '100%',
              height: '100%',
              objectFit: isCutout ? 'contain' : 'cover',
              display: 'block',
            }}
          />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
