import React, { useMemo } from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig } from 'remotion';
import { Fonts } from './components/Fonts';
import { SafeZoneGuides } from './components/SafeZoneGuides';
import { Transitions } from './components/Transitions';
import { Hook } from './scenes/Hook';
import { Offer } from './scenes/Offer';
import { Proof } from './scenes/Proof';
import { Solution } from './scenes/Solution';
import { FONT_FAMILY, layoutFor, paletteFor } from './theme';
import { FORMATS, type FormatId, type Scene, type Storyboard } from './types';

const SCENE_COMPONENTS = {
  hook: Hook,
  solution: Solution,
  proof: Proof,
  offer: Offer,
} as const;

export interface AdVideoProps {
  storyboard: Storyboard;
  format: FormatId;
  showSafeZones?: boolean;
}

export const AdVideo: React.FC<AdVideoProps> = ({ storyboard, format, showSafeZones }) => {
  const { fps } = useVideoConfig();
  const spec = FORMATS[format];
  const layout = useMemo(() => layoutFor(spec), [spec]);
  const palette = useMemo(
    () => paletteFor(storyboard.product.accent, storyboard.product.accentDark),
    [storyboard.product.accent, storyboard.product.accentDark],
  );

  const msToFrames = (ms: number) => Math.round((ms / 1000) * fps);
  const boundaries = storyboard.scenes.slice(1).map((s) => msToFrames(s.fromMs));

  /** Sidechain-style ducking of the bed under every caption run. */
  const musicVolume = (frame: number) => {
    const ms = (frame / fps) * 1000;
    const win = storyboard.audio.duckWindows.find((d) => ms >= d.fromMs && ms <= d.toMs);
    const base = storyboard.audio.musicGain;
    if (!win) return base;
    // 150ms attack / 260ms release, so the bed breathes instead of stepping.
    const attack = Math.min(1, (ms - win.fromMs) / 150);
    const release = Math.min(1, (win.toMs - ms) / 260);
    const depth = Math.min(attack, release);
    return base * (1 - (1 - win.gain) * depth);
  };

  return (
    <AbsoluteFill style={{ backgroundColor: '#05070c', fontFamily: FONT_FAMILY }}>
      <Fonts />

      {storyboard.scenes.map((scene: Scene) => {
        const Component = SCENE_COMPONENTS[scene.id];
        return (
          <Sequence
            key={scene.id}
            from={msToFrames(scene.fromMs)}
            durationInFrames={msToFrames(scene.durationMs)}
            name={scene.id}
            layout="none"
          >
            <Component scene={scene} sb={storyboard} layout={layout} palette={palette} />
          </Sequence>
        );
      })}

      <Transitions boundaries={boundaries} palette={palette} />

      <Audio src={staticFile(storyboard.audio.music)} volume={musicVolume} />
      {storyboard.audio.voiceover ? (
        <Audio src={staticFile(storyboard.audio.voiceover)} volume={1} />
      ) : null}
      {storyboard.audio.breath ? (
        <Audio src={staticFile(storyboard.audio.breath)} volume={storyboard.audio.breathGain} />
      ) : null}

      {storyboard.scenes.map((scene) =>
        scene.sfx ? (
          <Sequence
            key={`sfx-${scene.id}`}
            from={msToFrames(scene.fromMs)}
            durationInFrames={fps}
            name={`sfx-${scene.id}`}
            layout="none"
          >
            <Audio src={staticFile(storyboard.audio.sfx[scene.sfx])} volume={0.34} />
          </Sequence>
        ) : null,
      )}

      {showSafeZones ? <SafeZoneGuides layout={layout} /> : null}
    </AbsoluteFill>
  );
};
