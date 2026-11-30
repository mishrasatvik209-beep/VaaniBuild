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

export interface VoicePipelineTrace {
  understood_intent: string;
  interpreted_plan: string;
  confidence: number;
  stage_status: 'executed' | 'clarifying' | 'conversation';
  uncertainty_reason?: string;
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
  pipelineTrace?: VoicePipelineTrace;
  needsClarification?: boolean;
  clarificationOptions?: string[];
  highlightedElementIds?: string[];
  highlightQuery?: string;
}

export type StudioEngineMode = 'gemini' | 'ollama' | 'local';

export type SceneElementPatch = Partial<Omit<SceneElement, 'id'>>;

export type SceneOp =
  | { op: 'add'; element: SceneElement }
  | { op: 'update'; targetId: string; patch: SceneElementPatch }
  | { op: 'delete'; targetId: string }
  | { op: 'set_atmosphere'; atmosphere: DynamicAtmosphere }
  | { op: 'replace_all'; elements: SceneElement[]; atmosphere?: DynamicAtmosphere };

export interface MentorApiResponse {
  mode: 'conversation' | 'design_update';
  engineMode?: StudioEngineMode;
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
  sceneOps?: SceneOp[];
  needs_clarification?: boolean;
  clarification_options?: string[];
  pipeline_trace?: VoicePipelineTrace;
  highlighted_element_ids?: string[];
  highlight_query?: string;
}

export type DemoCategory =
  | 'Courtyard & Vernacular'
  | 'Structural Engineering'
  | 'Modern Pavilions'
  | 'Climate & Lighting';

export type DemoInteractionKind =
  | 'speak_and_build'
  | 'cross_question'
  | 'reply_and_execute';

export interface DemoStep {
  id: string;
  title: string;
  interactionKind: DemoInteractionKind;
  speakerLabel?: string;
  voiceCommand: string;
  mentorNarration: string;
  architecturalInsight: string;
  pipelineTrace: VoicePipelineTrace;
  clarificationOptions?: string[];
  ops: SceneOp[];
  sceneTitle?: string;
  sceneSummary?: string;
  designLens?: DesignLens;
  viewportAction?: ViewportAction;
}

export interface ArchitectureDemo {
  id: string;
  number: string;
  title: string;
  category: DemoCategory;
  guidanceSummary: string;
  steps: DemoStep[];
}

export type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking';
