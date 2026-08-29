import React from 'react';
import { useVideoConfig } from 'remotion';
import type { Layout } from '../theme';

/**
 * Lays content out inside Meta's placement safe zones so the CTA and captions
 * never sit under the profile row or the Stories interaction strip.
 */
export const SafeArea: React.FC<{
  layout: Layout;
  dir: 'ltr' | 'rtl';
  justify?: React.CSSProperties['justifyContent'];
  align?: React.CSSProperties['alignItems'];
  children: React.ReactNode;
}> = ({ layout, dir, justify = 'flex-end', align = 'stretch', children }) => {
  const { width, height } = useVideoConfig();
  return (
    <div
      dir={dir}
      style={{
        position: 'absolute',
        top: layout.safeTop,
        bottom: layout.safeBottom,
        left: layout.safeX,
        width: width - layout.safeX * 2,
        height: height - layout.safeTop - layout.safeBottom,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: justify,
        alignItems: align,
        gap: layout.gap,
      }}
    >
      {children}
    </div>
  );
};
