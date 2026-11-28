export type SceneElementType =
  | 'box'
  | 'cylinder'
  | 'cone'
  | 'sphere'
  | 'arch'
  | 'plane'
  | 'stairs'
  | 'roof_pitched'
  | 'tree'
  | 'water'
  | 'wall_with_window'
  | 'column'
  | 'truss'
  | 'ibeam'
  | 'cable_stay'
  | 'foundation_footing';

export type MaterialClass =
  | 'concrete'
  | 'steel'
  | 'timber'
  | 'bamboo'
  | 'brick'
  | 'glass'
  | 'stone'
  | 'water'
  | 'soil'
  | 'aluminum';

export type DesignLens = 'undecided' | 'mood_driven' | 'scientific_precision' | 'balanced';

export type ViewportAction =
  | 'none'
  | 'toggle_dimensions'
  | 'toggle_wireframe'
  | 'focus_engineering';

export interface DynamicAtmosphere {
  moodLabel: string;
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  groundColor: string;
  exposure: number;
}

export interface SceneElement {
  id: string;
  label: string;
  type: SceneElementType;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
  opacity?: number;
  isGlass?: boolean;
  roughness?: number;
  metalness?: number;
  materialClass?: MaterialClass;
  engineeringSpec?: string;
}

export interface StudioSceneState {
  title: string;
  summary: string;
  designLens: DesignLens;
  atmosphere: DynamicAtmosphere;
  elements: SceneElement[];
}

export interface DialogueTurn {
  id: string;
  role: 'student' | 'mentor';
  text: string;
  timestamp: number;
  architecturalInsight?: string;
  emotionDetected?: string;
  atmosphereNote?: string;
  designLens?: DesignLens;
  spokenLanguageStyle?: string;
  sceneSnapshot?: StudioSceneState;
}

export interface MentorApiResponse {
  mode: 'conversation' | 'design_update';
  design_lens: DesignLens;
  spoken_language_style?: string;
  viewport_action?: ViewportAction;
  student_transcript: string;
  spoken_reply: string;
  why_that_happened: string;
  emotion_detected: string;
  atmosphere_adaptation: string;
  scene_title: string;
  scene_summary: string;
  atmosphere: DynamicAtmosphere;
  follow_up_prompts: string[];
  sceneElements: SceneElement[];
}

export type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking';
