import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { Layout } from '../theme';

/** QA overlay: renders the Meta placement safe zones for a visual check. */
export const SafeZoneGuides: React.FC<{ layout: Layout }> = ({ layout }) => (
  <AbsoluteFill style={{ pointerEvents: 'none' }}>
    <div style={{ position: 'absolute', inset: 0, top: 0, height: layout.safeTop, background: 'rgba(255,0,80,0.22)' }} />
    <div style={{ position: 'absolute', insetInline: 0, bottom: 0, height: layout.safeBottom, background: 'rgba(255,0,80,0.22)' }} />
    <div style={{ position: 'absolute', insetBlock: 0, left: 0, width: layout.safeX, background: 'rgba(255,0,80,0.14)' }} />
    <div style={{ position: 'absolute', insetBlock: 0, right: 0, width: layout.safeX, background: 'rgba(255,0,80,0.14)' }} />
  </AbsoluteFill>
);
