import React from 'react';
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Badge } from '../components/Badge';
import { KineticCaptions } from '../components/KineticCaptions';
import { ProductStage } from '../components/ProductStage';
import { SafeArea } from '../components/SafeArea';
import { Scrim } from '../components/Scrim';
import type { SceneProps } from './SceneProps';
import { textShadow } from '../theme';

/** Act 2 - the product is the answer. Name it, then stack the benefit pills. */
export const Solution: React.FC<SceneProps> = ({ scene, sb, layout, palette }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { product } = sb;
  const kicker = spring({ frame: frame - 4, fps, config: { damping: 15 } });

  return (
    <AbsoluteFill>
      <ProductStage
        shot={product.images[scene.imageIndex]}
        backdrop={product.backdrops[scene.imageIndex]}
        isCutout={product.cutouts[scene.imageIndex] ?? true}
        kenBurns={scene.kenBurns}
        palette={palette}
        scale={0.66}
        offsetY={-0.09}
      />
      <Scrim from="bottom" strength={0.82} />

      {/*
        Benefit pills ladder up the side while the product holds the frame.
        Suppressed when the source imagery already carries its own copy - a
        knocked-out background is no guarantee of a clean shot, so this is a
        judgement the caller makes, not something detected here.
      */}
      {product.showFeaturePills && product.features.length ? (
      <div
        dir={sb.dir}
        style={{
          position: 'absolute',
          top: layout.safeTop + layout.gap * 2,
          insetInlineStart: layout.safeX,
          display: 'flex',
          flexDirection: 'column',
          alignItems: sb.dir === 'rtl' ? 'flex-end' : 'flex-start',
          gap: layout.gap * 0.6,
        }}
      >
        {product.features.slice(0, 3).map((f, i) => (
          <Badge key={f} text={f} size={layout.badge} palette={palette} delay={26 + i * 12} />
        ))}
      </div>
      ) : null}

      <SafeArea layout={layout} dir={sb.dir} justify="flex-end">
        <span
          style={{
            fontSize: layout.subline,
            fontWeight: 800,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: palette.gold,
            textShadow,
            opacity: kicker,
            textAlign: 'center',
          }}
        >
          {scene.headline}
        </span>
        <KineticCaptions
          captions={scene.captions}
          originMs={scene.fromMs}
          layout={layout}
          palette={palette}
        />
      </SafeArea>
    </AbsoluteFill>
  );
};
