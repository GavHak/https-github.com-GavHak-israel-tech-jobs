import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Layout, Palette } from '../theme';

const money = (symbol: string, value: number) =>
  `${symbol}${value % 1 === 0 ? value.toFixed(0) : value.toFixed(2)}`;

/**
 * Was/now price block. The old price is struck through by a line that draws
 * across it, then the new price snaps in - the standard discount beat.
 */
export const PriceTag: React.FC<{
  symbol: string;
  price: number;
  compareAtPrice?: number;
  layout: Layout;
  palette: Palette;
  delay?: number;
  wasLabel?: string;
  dir: 'ltr' | 'rtl';
}> = ({ symbol, price, compareAtPrice, layout, palette, delay = 0, wasLabel, dir }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const oldIn = spring({ frame: frame - delay, fps, config: { damping: 14 } });
  const strike = interpolate(frame - delay, [10, 24], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const newIn = spring({ frame: frame - delay - 18, fps, config: { damping: 11, mass: 0.55 } });

  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: layout.gap * 0.9, flexWrap: 'wrap' }}>
      {compareAtPrice && compareAtPrice > price ? (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'baseline',
            gap: layout.compare * 0.3,
            fontSize: layout.compare,
            fontWeight: 600,
            color: 'rgba(255,255,255,0.72)',
            opacity: oldIn,
            paddingBottom: layout.compare * 0.18,
          }}
        >
          {wasLabel ? <span style={{ opacity: 0.7 }}>{wasLabel}</span> : null}
          <span style={{ position: 'relative' }}>
            {money(symbol, compareAtPrice)}
            <span
              style={{
                position: 'absolute',
                insetInline: 0,
                top: '48%',
                height: Math.max(3, layout.compare * 0.08),
                background: palette.danger,
                borderRadius: 99,
                boxShadow: `0 0 ${layout.compare * 0.4}px ${palette.danger}`,
                // Draws across the number from the reading-start edge.
                transform: `scaleX(${strike})`,
                transformOrigin: dir === 'rtl' ? 'right' : 'left',
              }}
            />
          </span>
        </span>
      ) : null}

      <span
        style={{
          fontSize: layout.price,
          fontWeight: 900,
          lineHeight: 0.92,
          color: '#fff',
          letterSpacing: '-0.03em',
          textShadow: '0 6px 30px rgba(0,0,0,0.5)',
          opacity: newIn,
          transform: `scale(${0.7 + newIn * 0.3})`,
          transformOrigin: 'bottom',
        }}
      >
        {money(symbol, price)}
      </span>
    </div>
  );
};
