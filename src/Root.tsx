import React from 'react';
import { Composition, staticFile, type CalculateMetadataFunction } from 'remotion';
import { AdVideo } from './AdVideo';
import { BreathingScene } from './components/BreathingScene';
import { Fonts } from './components/Fonts';
import { FORMATS, type FormatId, type Storyboard } from './types';

/**
 * A type alias (not an interface) so it satisfies Remotion's
 * `Record<string, unknown>` props constraint.
 */
export type AdCompositionProps = {
  /** Injected by the CLI. In Studio it is loaded from public/storyboard.json. */
  storyboard: Storyboard | null;
  storyboardFile?: string;
  format: FormatId;
  showSafeZones?: boolean;
};

const calculateMetadata =
  (format: FormatId): CalculateMetadataFunction<AdCompositionProps> =>
  async ({ props }) => {
    const spec = FORMATS[format];
    const storyboard =
      props.storyboard ??
      ((await (await fetch(staticFile(props.storyboardFile ?? 'storyboard.json'))).json()) as Storyboard);

    return {
      width: spec.width,
      height: spec.height,
      fps: storyboard.fps,
      durationInFrames: Math.round((storyboard.durationMs / 1000) * storyboard.fps),
      props: { ...props, storyboard, format },
    };
  };

const Ad: React.FC<AdCompositionProps> = ({ storyboard, format, showSafeZones }) => {
  if (!storyboard) return null;
  return <AdVideo storyboard={storyboard} format={format} showSafeZones={showSafeZones} />;
};

/** Standalone composition for iterating on the animation on its own. */
const BreathingPreview: React.FC = () => (
  <>
    <Fonts />
    <BreathingScene originMs={0} showGuide />
  </>
);

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="Breathing"
      component={BreathingPreview}
      durationInFrames={330}
      fps={60}
      width={1080}
      height={1350}
    />
    {(Object.keys(FORMATS) as FormatId[]).map((format) => {
      const spec = FORMATS[format];
      return (
        <Composition
          key={format}
          id={`Ad-${spec.slug}`}
          component={Ad}
          durationInFrames={1440}
          fps={60}
          width={spec.width}
          height={spec.height}
          defaultProps={{ storyboard: null, format, showSafeZones: false } as AdCompositionProps}
          calculateMetadata={calculateMetadata(format)}
        />
      );
    })}
  </>
);
