export type AnimationMode = 'seated' | 'lionFloat' | 'turntable';

export type StageTheme = 'obsidian' | 'midnight' | 'alabaster' | 'transparent';

export type CameraPreset = 'front' | 'quarter' | 'lion' | 'side';

export interface SceneState {
  mode: AnimationMode;
  stage: StageTheme;
  isPlaying: boolean;
  glintsEnabled: boolean;
  maneMotion: boolean;
  cameraPreset: CameraPreset;
}

export const DEFAULT_SCENE_STATE: SceneState = {
  mode: 'seated',
  stage: 'transparent',
  isPlaying: true,
  glintsEnabled: true,
  maneMotion: true,
  cameraPreset: 'front',
};
