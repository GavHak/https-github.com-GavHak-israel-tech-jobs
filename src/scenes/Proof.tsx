import React from 'react';
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Badge } from '../components/Badge';
import { KineticCaptions } from '../components/KineticCaptions';
import { ProductStage } from '../components/ProductStage';
import { ReviewCard } from '../components/ReviewCard';
import { SafeArea } from '../components/SafeArea';
import { Scrim } from '../components/Scrim';
import { StarRating } from '../components/StarRating';
import { copyFor } from '../copy';
import type { SceneProps } from './SceneProps';
import { textShadow } from '../theme';

/** Act 3 - social proof: rating, count, and one real review in the viewer's face. */
export const Proof: React.FC<SceneProps> = ({ scene, sb, layout, palette }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { product } = sb;
  const t = copyFor(sb.lang);
  const review = product.reviews[0];
  const headlineIn = spring({ frame: frame - 8, fps, config: { damping: 15 } });

  return (
    <AbsoluteFill>
      <ProductStage
        shot={product.images[scene.imageIndex]}
        backdrop={product.backdrops[scene.imageIndex]}
        isCutout={product.cutouts[scene.imageIndex] ?? true}
        kenBurns={scene.kenBurns}
        palette={palette}
        scale={0.48}
        offsetY={-0.13}
      />
      <Scrim from="bottom" strength={0.86} />

      <div
        dir={sb.dir}
        style={{
          position: 'absolute',
          top: layout.safeTop + layout.gap,
          insetInlineStart: layout.safeX,
          insetInlineEnd: layout.safeX,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        {/* Chipped, because act three often puts a bright photo card behind it. */}
        {product.rating ? (
        <div
          style={{
            display: 'inline-flex',
            padding: `${layout.gap * 0.35}px ${layout.gap * 0.7}px`,
            borderRadius: layout.gap * 2,
            background: 'rgba(6,8,14,0.5)',
            border: '1px solid rgba(255,255,255,0.18)',
            backdropFilter: 'blur(10px)',
          }}
        >
          <StarRating
            rating={product.rating}
            size={layout.star}
            palette={palette}
            label={t.ratingLabel(product.rating)}
          />
        </div>
        ) : (
          <span />
        )}
        {product.badges[0] ? (
          <Badge text={product.badges[0]} size={layout.badge} palette={palette} variant="gold" delay={14} />
        ) : null}
      </div>

      <SafeArea layout={layout} dir={sb.dir} justify="flex-end">
        <span
          style={{
            fontSize: layout.subline * 1.14,
            fontWeight: 900,
            color: '#fff',
            textAlign: 'center',
            textShadow,
            opacity: headlineIn,
          }}
        >
          {scene.headline}
        </span>
        {review ? (
          <ReviewCard review={review} layout={layout} palette={palette} delay={30} dir={sb.dir} />
        ) : null}
        <KineticCaptions
          captions={scene.captions}
          originMs={scene.fromMs}
          layout={layout}
          palette={palette}
          size={layout.caption * 0.86}
        />
      </SafeArea>
    </AbsoluteFill>
  );
};
