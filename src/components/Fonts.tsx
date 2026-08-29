import React, { useEffect, useState } from 'react';
import { continueRender, delayRender, staticFile } from 'remotion';

const WEIGHTS = [400, 500, 700, 800, 900];

/**
 * Self-hosted @font-face declarations for the ad typeface.
 *
 * The faces are held with `delayRender` until they have actually loaded, so no
 * frame is ever captured with Hebrew (or the price digits) in a fallback face.
 */
export const Fonts: React.FC = () => {
  const [handle] = useState(() => delayRender('Loading Heebo'));

  useEffect(() => {
    Promise.all(WEIGHTS.map((w) => document.fonts.load(`${w} 100px Heebo`)))
      .catch(() => undefined)
      .then(() => continueRender(handle));
  }, [handle]);

  return (
    <style>
      {WEIGHTS.map(
        (w) =>
          `@font-face{font-family:'Heebo';font-style:normal;font-weight:${w};font-display:block;src:url('${staticFile(
            `fonts/heebo-${w}.ttf`,
          )}') format('truetype');}`,
      ).join('\n')}
    </style>
  );
};
