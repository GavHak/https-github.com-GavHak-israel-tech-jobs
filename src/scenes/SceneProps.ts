import type { Layout, Palette } from '../theme';
import type { Scene, Storyboard } from '../types';

export interface SceneProps {
  scene: Scene;
  sb: Storyboard;
  layout: Layout;
  palette: Palette;
}
