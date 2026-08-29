import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { KineticCaptions } from '../components/KineticCaptions';
import { ProductStage } from '../components/ProductStage';
import { SafeArea } from '../components/SafeArea';
import { Scrim } from '../components/Scrim';
import type { SceneProps } from './SceneProps';
import { textShadow } from '../theme';

/**
 * Act 1 - stop the scroll. Hard punch-in on the product, an accent wipe, and
 * the pain-point line landing before the second second is over.
 */
export const Hook: React.FC<SceneProps> = ({ scene, sb, layout, palette }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const { product } = sb;

  const wipe = spring({ frame, fps, config: { damping: 200, mass: 0.4 } });

  return (
    <AbsoluteFill>
      <ProductStage
        shot={product.images[scene.imageIndex]}
        backdrop={product.backdrops[scene.imageIndex]}
        isCutout={product.cutouts[scene.imageIndex] ?? true}
        kenBurns={scene.kenBurns}
        palette={palette}
        scale={0.66}
        offsetY={-0.14}
      />
      <Scrim from="bottom" strength={0.88} />

      {/* Accent wipe across the frame on the very first frames. */}
      <AbsoluteFill
        style={{
          background: `linear-gradient(100deg, ${palette.accent}, transparent 70%)`,
          opacity: interpolate(wipe, [0, 0.35, 1], [0.85, 0.35, 0]),
          transform: `translateX(${interpolate(wipe, [0, 1], [-width, width * 0.15])}px)`,
        }}
      />

      <SafeArea layout={layout} dir={sb.dir} justify="flex-end" align="stretch">
        <KineticCaptions
          captions={scene.captions}
          originMs={scene.fromMs}
          layout={layout}
          palette={palette}
          size={layout.headline}
        />
        <div
          style={{
            alignSelf: 'center',
            height: Math.max(4, layout.u * 6),
            width: interpolate(wipe, [0, 1], [0, 42 * layout.u * 4]),
            maxWidth: '62%',
            borderRadius: 99,
            background: palette.gold,
            boxShadow: `0 0 ${24 * layout.u}px ${palette.gold}aa`,
          }}
        />
      </SafeArea>

      {product.brand ? (
        <div
          dir={sb.dir}
          style={{
            position: 'absolute',
            top: layout.safeTop,
            insetInlineStart: layout.safeX,
            fontSize: layout.badge,
            fontWeight: 800,
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.86)',
            textShadow,
            opacity: spring({ frame: frame - 6, fps, config: { damping: 16 } }),
          }}
        >
          {product.brand}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
