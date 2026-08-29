import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Palette } from '../theme';

const Star: React.FC<{ size: number; fill: string; opacity: number; scale: number }> = ({
  size,
  fill,
  opacity,
  scale,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ opacity, transform: `scale(${scale})` }}>
    <path
      fill={fill}
      d="M12 2.2l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.23l-5.88 3.08 1.12-6.55L2.48 9.12l6.58-.96z"
    />
  </svg>
);

/** Stars pop in one by one, then the numeric rating counts up beside them. */
export const StarRating: React.FC<{
  rating: number;
  size: number;
  palette: Palette;
  label?: string;
  delay?: number;
}> = ({ rating, size, palette, label, delay = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: size * 0.22 }}>
      <div style={{ display: 'flex', gap: size * 0.1 }}>
        {[0, 1, 2, 3, 4].map((i) => {
          const s = spring({ frame: frame - delay - i * 4, fps, config: { damping: 12, mass: 0.5 } });
          const filled = i + 1 <= Math.round(rating);
          return (
            <Star
              key={i}
              size={size}
              fill={filled ? palette.gold : 'rgba(255,255,255,0.3)'}
              opacity={s}
              scale={0.6 + s * 0.4}
            />
          );
        })}
      </div>
      {label ? (
        <span
          style={{
            fontSize: size * 0.78,
            fontWeight: 800,
            color: '#fff',
            opacity: spring({ frame: frame - delay - 16, fps, config: { damping: 14 } }),
          }}
        >
          {label}
        </span>
      ) : null}
    </div>
  );
};
