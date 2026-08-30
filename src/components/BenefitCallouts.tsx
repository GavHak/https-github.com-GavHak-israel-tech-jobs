import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Layout, Palette } from '../theme';

export interface Callout {
  text: string;
  /** Label anchor, as a fraction of the frame. */
  at: [number, number];
  /** What it points at, as a fraction of the frame. */
  to: [number, number];
}

/**
 * Annotated product diagram: a label, a curved leader line and a dot on the
 * part it describes. Each callout draws itself on in turn - line first, then
 * the label - so the eye is led to the product rather than to the text.
 */
export const BenefitCallouts: React.FC<{
  callouts: Callout[];
  layout: Layout;
  palette: Palette;
  dir: 'ltr' | 'rtl';
  delay?: number;
}> = ({ callouts, layout, palette, dir, delay = 0 }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  return (
    <AbsoluteFill>
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        {callouts.map((c, i) => {
          const start = delay + i * 14;
          const draw = interpolate(frame, [start, start + 20], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          const ax = c.at[0] * width;
          const ay = c.at[1] * height;
          const tx = c.to[0] * width;
          const ty = c.to[1] * height;
          // Bow the leader outward so it never runs straight through the label.
          const cx = (ax + tx) / 2;
          const cy = Math.min(ay, ty) - Math.abs(ax - tx) * 0.12;
          const px = ax + (cx - ax) * draw;
          const py = ay + (cy - ay) * draw;
          const ex = draw < 0.5 ? px : cx + (tx - cx) * (draw * 2 - 1);
          const ey = draw < 0.5 ? py : cy + (ty - cy) * (draw * 2 - 1);

          return (
            <g key={c.text}>
              <path
                d={`M ${ax} ${ay} Q ${cx} ${cy} ${ex} ${ey}`}
                fill="none"
                stroke={palette.gold}
                strokeWidth={Math.max(2, 3 * layout.u)}
                strokeLinecap="round"
                opacity={0.85 * draw}
              />
              <circle cx={ex} cy={ey} r={9 * layout.u} fill={palette.gold} opacity={draw} />
              <circle cx={ex} cy={ey} r={20 * layout.u} fill={palette.gold} opacity={0.22 * draw} />
            </g>
          );
        })}
      </svg>

      {callouts.map((c, i) => {
        const start = delay + i * 14 + 12;
        const s = spring({ frame: frame - start, fps, config: { damping: 14, mass: 0.6 } });
        const onLeft = c.at[0] < 0.5;
        return (
          <div
            key={c.text}
            dir={dir}
            style={{
              position: 'absolute',
              left: c.at[0] * width,
              top: c.at[1] * height,
              transform: `translate(-50%, -50%) scale(${0.86 + s * 0.14})`,
              maxWidth: width * 0.28,
              padding: `${layout.badge * 0.42}px ${layout.badge * 0.72}px`,
              borderRadius: layout.badge * 1.2,
              background: 'rgba(10,12,26,0.72)',
              border: `1px solid ${palette.gold}66`,
              backdropFilter: 'blur(10px)',
              color: '#fff',
              fontSize: layout.badge * 0.96,
              fontWeight: 800,
              lineHeight: 1.22,
              textAlign: onLeft ? 'start' : 'end',
              opacity: s,
              boxShadow: '0 12px 30px rgba(0,0,0,0.45)',
            }}
          >
            {c.text}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
