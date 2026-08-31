import React from 'react';
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Badge } from '../components/Badge';
import { BenefitCallouts, type Callout } from '../components/BenefitCallouts';
import { CtaButton } from '../components/CtaButton';
import { DiscountSeal } from '../components/DiscountSeal';
import { PriceTag } from '../components/PriceTag';
import { SceneBackdrop } from '../components/SceneBackdrop';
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
  const hasCallouts = product.callouts.length > 0;

  /**
   * Label anchors and their targets, as fractions of the frame: two down the
   * reading-side edge and one opposite, each pointing at a different part of
   * the product so the labels never share a leader line.
   */
  const calloutPlacements: Callout[] = product.callouts.slice(0, 3).map((text, i) =>
    [
      { text, at: [0.82, 0.12] as [number, number], to: [0.57, 0.16] as [number, number] },
      { text, at: [0.18, 0.28] as [number, number], to: [0.45, 0.29] as [number, number] },
      { text, at: [0.82, 0.36] as [number, number], to: [0.56, 0.33] as [number, number] },
    ][i],
  );
  const headlineIn = spring({ frame: frame - 2, fps, config: { damping: 13 } });

  return (
    <AbsoluteFill>
      <SceneBackdrop
        scene={scene}
        sb={sb}
        palette={palette}
        // The annotated version needs room around the product for the labels.
        scale={hasCallouts ? 0.34 : 0.5}
        offsetY={hasCallouts ? -0.26 : -0.2}
      />
      <Scrim from="both" strength={0.88} />

      {percent ? (
        <div
          style={{
            position: 'absolute',
            top: layout.safeTop + layout.gap,
            ...(hasCallouts
              ? { insetInlineStart: layout.safeX }
              : { insetInlineEnd: layout.safeX }),
          }}
        >
          <DiscountSeal
            percent={percent}
            size={(hasCallouts ? 170 : 210) * layout.u}
            palette={palette}
            delay={8}
          />
        </div>
      ) : null}

      {hasCallouts ? (
        <BenefitCallouts
          callouts={calloutPlacements}
          layout={layout}
          palette={palette}
          dir={sb.dir}
          delay={18}
        />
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
            <Badge
              text={product.shippingLine ?? t.freeShipping}
              size={layout.badge}
              palette={palette}
              delay={42}
            />
          ) : null}
          {/* The subline is often the free-shipping line already on screen. */}
          <Badge
            text={
              scene.subline && scene.subline !== (product.shippingLine ?? t.freeShipping)
                ? scene.subline
                : t.limited
            }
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
