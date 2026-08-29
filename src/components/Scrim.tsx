import React from 'react';
import { AbsoluteFill } from 'remotion';

/** Contrast guarantee for text laid over product imagery. */
export const Scrim: React.FC<{ from?: 'bottom' | 'top' | 'both'; strength?: number }> = ({
  from = 'bottom',
  strength = 0.78,
}) => {
  const bottom = `linear-gradient(to top, rgba(4,6,12,${strength}) 0%, rgba(4,6,12,${strength * 0.72}) 26%, rgba(4,6,12,0) 58%)`;
  const top = `linear-gradient(to bottom, rgba(4,6,12,${strength * 0.8}) 0%, rgba(4,6,12,0) 40%)`;
  return (
    <AbsoluteFill
      style={{ background: from === 'both' ? `${top}, ${bottom}` : from === 'top' ? top : bottom }}
    />
  );
};
