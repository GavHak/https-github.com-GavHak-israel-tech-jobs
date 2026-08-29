import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Review } from '../types';
import type { Layout, Palette } from '../theme';
import { StarRating } from './StarRating';

/** Glassmorphic UGC-style review card - the social-proof anchor of act three. */
export const ReviewCard: React.FC<{
  review: Review;
  layout: Layout;
  palette: Palette;
  delay?: number;
  dir: 'ltr' | 'rtl';
}> = ({ review, layout, palette, delay = 0, dir }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - delay, fps, config: { damping: 14, mass: 0.8 } });

  return (
    <div
      style={{
        background: 'rgba(255,255,255,0.13)',
        border: '1px solid rgba(255,255,255,0.26)',
        backdropFilter: 'blur(18px)',
        borderRadius: layout.gap * 1.4,
        padding: layout.gap * 1.2,
        display: 'flex',
        flexDirection: 'column',
        gap: layout.gap * 0.55,
        boxShadow: '0 26px 60px rgba(0,0,0,0.4)',
        opacity: s,
        transform: `translateY(${interpolate(s, [0, 1], [layout.gap * 2.4, 0])}px)`,
        textAlign: dir === 'rtl' ? 'right' : 'left',
      }}
    >
      <StarRating rating={review.rating} size={layout.star * 0.62} palette={palette} delay={delay + 6} />
      <span style={{ fontSize: layout.subline, fontWeight: 700, color: '#fff', lineHeight: 1.3 }}>
        “{review.text}”
      </span>
      <span style={{ fontSize: layout.subline * 0.76, fontWeight: 600, color: 'rgba(255,255,255,0.7)' }}>
        {review.author}
      </span>
    </div>
  );
};
