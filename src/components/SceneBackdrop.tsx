import React from 'react';
import type { Scene, Storyboard } from '../types';
import type { Palette } from '../theme';
import { BreathingScene } from './BreathingScene';
import { ProductStage } from './ProductStage';

/**
 * Whatever fills the frame behind a scene's copy: the product shot, or the
 * animated demonstration. Kept in one place so every act makes the choice the
 * same way and the breathing cycle stays continuous across cuts.
 */
export const SceneBackdrop: React.FC<{
  scene: Scene;
  sb: Storyboard;
  palette: Palette;
  scale?: number;
  offsetY?: number;
  /** Breathing only: draw the expanding guide ring and inhale/exhale word. */
  showGuide?: boolean;
  /** Breathing only: 0 wide, 1 pushed in. */
  push?: number;
  /** Breathing only: raise the figure clear of the copy. */
  lift?: number;
}> = ({ scene, sb, palette, scale, offsetY, showGuide, push, lift = 130 }) => {
  if (scene.visual === 'breathing') {
    return (
      <BreathingScene
        // Absolute origin, so the breath does not restart at every cut.
        originMs={scene.fromMs}
        showGuide={showGuide}
        push={push}
        lift={lift}
        timing={sb.audio.breathTiming}
      />
    );
  }

  const { product } = sb;
  return (
    <ProductStage
      shot={product.images[scene.imageIndex]}
      backdrop={product.backdrops[scene.imageIndex]}
      isCutout={product.cutouts[scene.imageIndex] ?? true}
      kenBurns={scene.kenBurns}
      palette={palette}
      scale={scale}
      offsetY={offsetY}
    />
  );
};
