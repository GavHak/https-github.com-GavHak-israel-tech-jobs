import React from 'react';
import { Composition, staticFile, type CalculateMetadataFunction } from 'remotion';
import { AdVideo } from './AdVideo';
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

export const RemotionRoot: React.FC = () => (
  <>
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
