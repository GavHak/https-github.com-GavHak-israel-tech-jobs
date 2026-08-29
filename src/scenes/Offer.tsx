import React from 'react';
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Badge } from '../components/Badge';
import { CtaButton } from '../components/CtaButton';
import { DiscountSeal } from '../components/DiscountSeal';
import { PriceTag } from '../components/PriceTag';
import { ProductStage } from '../components/ProductStage';
import { SafeArea } from '../components/SafeArea';
import { Scrim } from '../components/Scrim';
import { copyFor } from '../copy';
import { discountPercent } from '../storyboard';
import type { SceneProps } from './SceneProps';
import { textShadow } from '../theme';

/** Act 4 - the offer and the ask. Discount, price, code, shipping, CTA. */
export const Offer: React.FC<SceneProps> = ({ scene, sb, layout, palette }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { product } = sb;
  const t = copyFor(sb.lang);
  const percent = discountPercent(product);
  const headlineIn = spring({ frame: frame - 2, fps, config: { damping: 13 } });

  return (
    <AbsoluteFill>
      <ProductStage
        shot={product.images[scene.imageIndex]}
        backdrop={product.backdrops[scene.imageIndex]}
        isCutout={product.cutouts[scene.imageIndex] ?? true}
        kenBurns={scene.kenBurns}
        palette={palette}
        scale={0.5}
        offsetY={-0.2}
      />
      <Scrim from="both" strength={0.88} />

      {percent ? (
        <div
          style={{
            position: 'absolute',
            top: layout.safeTop + layout.gap,
            insetInlineEnd: layout.safeX,
          }}
        >
          <DiscountSeal percent={percent} size={210 * layout.u} palette={palette} delay={8} />
        </div>
      ) : null}

      <SafeArea layout={layout} dir={sb.dir} justify="flex-end">
        <span
          style={{
            fontSize: layout.subline * 1.05,
            fontWeight: 900,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: palette.gold,
            textShadow,
            textAlign: 'center',
            opacity: headlineIn,
          }}
        >
          {scene.headline}
        </span>

        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-end',
          }}
        >
          <PriceTag
            symbol={product.currencySymbol}
            price={product.price}
            compareAtPrice={product.compareAtPrice}
            layout={layout}
            palette={palette}
            delay={14}
            wasLabel={t.wasLabel}
            dir={sb.dir}
          />
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: layout.gap * 0.5,
            justifyContent: 'center',
          }}
        >
          {product.promoCode ? (
            <Badge
              text={`${t.promoLabel}: ${product.promoCode}`}
              size={layout.badge}
              palette={palette}
              variant="solid"
              delay={34}
            />
          ) : null}
          {product.freeShipping ? (
            <Badge text={t.freeShipping} size={layout.badge} palette={palette} delay={42} />
          ) : null}
          {/* The subline is often the free-shipping line already on screen. */}
          <Badge
            text={scene.subline && scene.subline !== t.freeShipping ? scene.subline : t.limited}
            size={layout.badge}
            palette={palette}
            delay={50}
          />
        </div>

        <CtaButton
          label={product.ctaLabel ?? t.cta}
          layout={layout}
          palette={palette}
          delay={56}
          dir={sb.dir}
        />
      </SafeArea>
    </AbsoluteFill>
  );
};
