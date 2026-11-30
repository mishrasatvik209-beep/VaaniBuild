import {
  DesignLens,
  DynamicAtmosphere,
  MaterialClass,
  MentorApiResponse,
  SceneElement,
  SceneElementType,
  SceneOp,
  StudioSceneState,
  ViewportAction,
  VoicePipelineTrace,
} from '../types/studio';
import { applySceneOps, clamp, sanitizeAtmosphere } from './sceneDelta';
import { findMatchingElements } from './findElements';

export interface LocalCadTurnInput {
  transcript: string;
  currentScene: StudioSceneState;
  languageName: string;
  languageNativeName?: string;
  selectedElementId?: string | null;
}

const MATERIAL_STYLES: Record<
  MaterialClass,
  { color: string; roughness: number; metalness: number; spec: string }
> = {
  concrete: { color: '#94A3B8', roughness: 0.88, metalness: 0.04, spec: 'M25 Reinforced Concrete' },
  steel: { color: '#64748B', roughness: 0.34, metalness: 0.84, spec: 'Fe 500 Structural Steel' },
  timber: { color: '#7A4E2D', roughness: 0.65, metalness: 0.05, spec: 'Seasoned Teak Timber' },
  bamboo: { color: '#A39B5A', roughness: 0.72, metalness: 0.02, spec: 'Treated Structural Bamboo' },
  brick: { color: '#C96F4B', roughness: 0.8, metalness: 0.03, spec: 'Wire-Cut Terracotta Brick' },
  glass: { color: '#BCE3EB', roughness: 0.06, metalness: 0.1, spec: 'Toughened Solar Glass' },
  stone: { color: '#D6C4A8', roughness: 0.85, metalness: 0.02, spec: 'Hand-Dressed Sandstone' },
  water: { color: '#2B7A8C', roughness: 0.08, metalness: 0.1, spec: 'Evaporative Cooling Court' },
  soil: { color: '#8C7A65', roughness: 0.94, metalness: 0.0, spec: 'Compacted Earth Fill' },
  aluminum: { color: '#CBD5E1', roughness: 0.28, metalness: 0.88, spec: 'Anodized Aluminum Mullion' },
};

const COLOR_MAP: Array<{ pattern: RegExp; hex: string; label: string }> = [
  { pattern: /\b(terracotta|brick|gerua|rust)\b/i, hex: '#C96F4B', label: 'terracotta' },
  { pattern: /\b(sandstone|beige|sand|cream)\b/i, hex: '#D6C4A8', label: 'sandstone' },
  { pattern: /\b(white|safed|ivory)\b/i, hex: '#E2E8F0', label: 'off-white' },
  { pattern: /\b(black|charcoal|dark|kaala|kala)\b/i, hex: '#334155', label: 'charcoal slate' },
  { pattern: /\b(blue|neela|sky|teal)\b/i, hex: '#38BDF8', label: 'sky blue' },
  { pattern: /\b(red|laal|lal|crimson)\b/i, hex: '#B91C1C', label: 'crimson' },
  { pattern: /\b(green|hara|emerald|sage)\b/i, hex: '#4E7A4B', label: 'sage green' },
  { pattern: /\b(gold|amber|yellow|peela|warm)\b/i, hex: '#D97706', label: 'warm amber' },
  { pattern: /\b(brown|wood|timber|bhoora)\b/i, hex: '#7A4E2D', label: 'timber brown' },
  { pattern: /\b(grey|gray|steel|silver)\b/i, hex: '#64748B', label: 'steel grey' },
];

const ATMOSPHERE_MOODS: Array<{
  pattern: RegExp;
  atmosphere: DynamicAtmosphere;
  note: string;
}> = [
  {
    pattern: /\b(sunset|golden\s*hour|dusk|evening|shaam|sham)\b/i,
    atmosphere: {
      moodLabel: 'Golden Sunset Courtyard Glow',
      skyColor: '#D98A6C',
      fogColor: '#C97B63',
      fogDensity: 0.013,
      sunColor: '#FF9E5E',
      sunIntensity: 2.1,
      sunPosition: [-32, 6.5, 14],
      hemiSky: '#FFB88A',
      hemiGround: '#5A3D31',
      hemiIntensity: 0.68,
      rimColor: '#8FB8FF',
      rimIntensity: 0.72,
      groundColor: '#A68E7A',
      exposure: 1.02,
    },
    note: 'Shifted sun elevation down to 11° west with warm golden-hour key light and long shadows.',
  },
  {
    pattern: /\b(night|midnight|moonlight|moon|raat|rat)\b/i,
    atmosphere: {
      moodLabel: 'Cool Moonlit Studio Night',
      skyColor: '#0F172A',
      fogColor: '#172554',
      fogDensity: 0.014,
      sunColor: '#93C5FD',
      sunIntensity: 1.15,
      sunPosition: [18, 22, -16],
      hemiSky: '#334155',
      hemiGround: '#1E293B',
      hemiIntensity: 0.55,
      rimColor: '#FBBF24',
      rimIntensity: 0.85,
      groundColor: '#475569',
      exposure: 0.92,
    },
    note: 'Switched to cool lunar key light with warm interior rim bounce for evening spatial inspection.',
  },
  {
    pattern: /\b(monsoon|rain|mist|misty|cloudy|overcast|barish|baarish|barsaat)\b/i,
    atmosphere: {
      moodLabel: 'Misty Monsoon Overcast Sky',
      skyColor: '#94A3B8',
      fogColor: '#8B9BB0',
      fogDensity: 0.024,
      sunColor: '#E2E8F0',
      sunIntensity: 1.35,
      sunPosition: [-12, 20, 12],
      hemiSky: '#CBD5E1',
      hemiGround: '#475569',
      hemiIntensity: 0.95,
      rimColor: '#7DD3FC',
      rimIntensity: 0.45,
      groundColor: '#7A8278',
      exposure: 0.96,
    },
    note: 'Enabled soft diffused overcast sky dome and atmospheric monsoon mist.',
  },
  {
    pattern: /\b(noon|midday|solar|equinox|summer|bright|dopahar|sunny)\b/i,
    atmosphere: {
      moodLabel: 'High-Noon Calibrated Solar Daylight',
      skyColor: '#CFE8FA',
      fogColor: '#DCEEFB',
      fogDensity: 0.005,
      sunColor: '#FFF7E6',
      sunIntensity: 3.1,
      sunPosition: [2, 34, 8],
      hemiSky: '#E0F2FE',
      hemiGround: '#8C7B6B',
      hemiIntensity: 0.85,
      rimColor: '#BAE6FD',
      rimIntensity: 0.4,
      groundColor: '#C9B9A2',
      exposure: 1.12,
    },
    note: 'Calibrated steep solar altitude (~76°) to audit midday overhang shading and courtyard glare.',
  },
  {
    pattern: /\b(dawn|morning|sunrise|subah)\b/i,
    atmosphere: {
      moodLabel: 'Crisp Early-Morning East Light',
      skyColor: '#E6D6D8',
      fogColor: '#E2D0CE',
      fogDensity: 0.012,
      sunColor: '#FFD6A5',
      sunIntensity: 2.0,
      sunPosition: [28, 9, -10],
      hemiSky: '#FDE68A',
      hemiGround: '#64748B',
      hemiIntensity: 0.72,
      rimColor: '#93C5FD',
      rimIntensity: 0.55,
      groundColor: '#B8AB98',
      exposure: 1.04,
    },
    note: 'Positioned low eastern morning sun to highlight east-facing openings and courtyard depth.',
  },
];

function detectLanguageStyle(text: string, fallbackLangName: string): string {
  const t = text.toLowerCase();
  if (/\b(benglish|bengali|bangla|korbo|koro|bari|bhalo|dada|didi)\b/i.test(t)) return 'Benglish';
  if (/\b(tanglish|tamil|vanakkam|pannungo|veedu|pesu)\b/i.test(t)) return 'Tanglish';
  if (/\b(bhojpuri|awadhi|maithili|ka\s+haal|banawa|rauwa)\b/i.test(t)) return 'Bhojpuri';
  if (/\b(marathlish|marathi|kasa|kara|ghara)\b/i.test(t)) return 'Marathlish';
  if (
    /\b(hai|hain|mein|me|banao|karo|kardo|hatao|lagao|rakho|chajja|aangan|angan|khidki|chhat|seedhi|paani|ped|bada|chhota|uncha|upar|neeche|shaam|raat|barish|kya|kaise|kyu|bolo|samjhao|ek|naya|wala|isey|yeh)\b/i.test(
      t,
    )
  ) {
    return 'Hinglish';
  }
  return fallbackLangName || 'Indian English';
}

function extractMeters(text: string): number | null {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(?:m|meter|meters|metre|metres|feet|ft)?\b/i);
  if (!m) return null;
  const val = Number(m[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  if (/\b(feet|ft)\b/i.test(m[0])) {
    return clamp(Number((val * 0.3048).toFixed(2)), 0.2, 60);
  }
  return clamp(val, 0.2, 60);
}

function detectMaterial(text: string): MaterialClass | null {
  const t = text.toLowerCase();
  if (/\b(steel|iron|loha|ismb|metal)\b/.test(t)) return 'steel';
  if (/\b(bamboo|baans|bans)\b/.test(t)) return 'bamboo';
  if (/\b(timber|wood|wooden|teak|lakdi)\b/.test(t)) return 'timber';
  if (/\b(concrete|rcc|cement)\b/.test(t)) return 'concrete';
  if (/\b(brick|terracotta|eent)\b/.test(t)) return 'brick';
  if (/\b(glass|glazing|sheesha)\b/.test(t)) return 'glass';
  if (/\b(stone|sandstone|granite|marble|patthar)\b/.test(t)) return 'stone';
  if (/\b(aluminum|aluminium)\b/.test(t)) return 'aluminum';
  if (/\b(water|pool|pond|paani|baori|kund)\b/.test(t)) return 'water';
  return null;
}

function detectColor(text: string): string | null {
  for (const c of COLOR_MAP) {
    if (c.pattern.test(text)) return c.hex;
  }
  return null;
}

function computeSceneBounds(elements: SceneElement[]) {
  if (elements.length === 0) {
    return { minX: -6, maxX: 6, minY: 0, maxY: 4, minZ: -5, maxZ: 5, topY: 3.5 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const el of elements) {
    minX = Math.min(minX, el.position[0] - el.scale[0] / 2);
    maxX = Math.max(maxX, el.position[0] + el.scale[0] / 2);
    minY = Math.min(minY, el.position[1] - el.scale[1] / 2);
    maxY = Math.max(maxY, el.position[1] + el.scale[1] / 2);
    minZ = Math.min(minZ, el.position[2] - el.scale[2] / 2);
    maxZ = Math.max(maxZ, el.position[2] + el.scale[2] / 2);
  }
  return {
    minX,
    maxX,
    minY: Math.max(0, minY),
    maxY: Math.max(2, maxY),
    minZ,
    maxZ,
    topY: Math.max(2.5, maxY),
  };
}

interface TargetResolution {
  target: SceneElement | null;
  ambiguousCandidates: SceneElement[];
  explicitTargetRequested: boolean;
}

function resolveTargetElements(
  text: string,
  elements: SceneElement[],
  selectedElementId?: string | null,
): TargetResolution {
  if (elements.length === 0) {
    return { target: null, ambiguousCandidates: [], explicitTargetRequested: false };
  }
  const t = text.toLowerCase();

  // Check if the user tapped an element and referred to it ("this", "it", "selected", "isey", "ye")
  if (selectedElementId && /\b(this|it|selected|current|isey|ise|ye|yeh)\b/i.test(t)) {
    const selected = elements.find((e) => e.id === selectedElementId) ?? null;
    if (selected) {
      return { target: selected, ambiguousCandidates: [], explicitTargetRequested: true };
    }
  }

  // Specific directional or unique hints first
  const specificHints: Array<{ test: RegExp; match: (e: SceneElement) => boolean }> = [
    {
      test: /\b(north wall|north terracotta|back wall|piche ki diwar)\b/i,
      match: (e) => /north/i.test(e.id + e.label) && /wall/i.test(e.type + e.label),
    },
    {
      test: /\b(west wall|side wall)\b/i,
      match: (e) => /west/i.test(e.id + e.label) && /wall/i.test(e.type + e.label),
    },
    {
      test: /\b(south|front)\s+(column|pillar|truss|wall)\b/i,
      match: (e) => /south|se|sw|sc|front/i.test(e.id + e.label),
    },
    {
      test: /\b(east|right)\s+(column|pillar|deck|wall|pier)\b/i,
      match: (e) => /east|se|ne/i.test(e.id + e.label),
    },
    {
      test: /\b(roof|chhat|canopy|overhang|chajja)\b/i,
      match: (e) => e.type === 'roof_pitched' || /roof|chhat|canopy/i.test(e.label + e.id),
    },
    {
      test: /\b(pool|water|pond|paani|baori|kund)\b/i,
      match: (e) => e.type === 'water' || /pool|water/i.test(e.label),
    },
    {
      test: /\b(plinth|base|platform|slab|floor|chabutra)\b/i,
      match: (e) => /plinth|base|platform|slab|deck/i.test(e.id + e.label),
    },
    {
      test: /\b(stair|stairs|step|steps|seedhi)\b/i,
      match: (e) => e.type === 'stairs',
    },
    {
      test: /\b(arch|portal|threshold)\b/i,
      match: (e) => e.type === 'arch',
    },
    {
      test: /\b(glass|partition|screen|jaali)\b/i,
      match: (e) => Boolean(e.isGlass) || /glass|partition|screen/i.test(e.label),
    },
    {
      test: /\b(table|desk|worktable)\b/i,
      match: (e) => /table|desk/i.test(e.label + e.id),
    },
  ];

  for (const h of specificHints) {
    if (h.test.test(t)) {
      const matches = elements.filter(h.match);
      if (matches.length === 1) {
        return { target: matches[0], ambiguousCandidates: [], explicitTargetRequested: true };
      }
      if (matches.length > 1) {
        return {
          target: null,
          ambiguousCandidates: matches.slice(0, 3),
          explicitTargetRequested: true,
        };
      }
    }
  }

  // Category-level nouns that may have multiple candidates (e.g., "the wall", "the column", "the truss", "the tree")
  const categoryHints: Array<{ test: RegExp; match: (e: SceneElement) => boolean }> = [
    { test: /\b(wall|diwar)\b/i, match: (e) => e.type === 'wall_with_window' || /wall/i.test(e.label) },
    { test: /\b(column|pillar|stambh|post|stanchion|pier)\b/i, match: (e) => e.type === 'column' },
    { test: /\b(truss)\b/i, match: (e) => e.type === 'truss' },
    { test: /\b(ibeam|i-beam|beam|girder)\b/i, match: (e) => e.type === 'ibeam' || /beam|girder/i.test(e.label) },
    { test: /\b(footing|foundation|pad)\b/i, match: (e) => e.type === 'foundation_footing' },
    { test: /\b(cable|stay)\b/i, match: (e) => e.type === 'cable_stay' },
    { test: /\b(tree|ped|neem|gulmohar)\b/i, match: (e) => e.type === 'tree' },
  ];

  for (const ch of categoryHints) {
    if (ch.test.test(t)) {
      const matches = elements.filter(ch.match);
      if (matches.length === 1) {
        return { target: matches[0], ambiguousCandidates: [], explicitTargetRequested: true };
      }
      if (matches.length > 1) {
        // Check if selectedElementId disambiguates
        if (selectedElementId) {
          const sel = matches.find((m) => m.id === selectedElementId);
          if (sel) {
            return { target: sel, ambiguousCandidates: [], explicitTargetRequested: true };
          }
        }
        return {
          target: null,
          ambiguousCandidates: matches.slice(0, 3),
          explicitTargetRequested: true,
        };
      }
    }
  }

  // Token overlap against labels
  const words = t.split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  let best: SceneElement | null = null;
  let bestScore = 0;
  for (const el of elements) {
    const hay = `${el.id} ${el.label} ${el.type}`.toLowerCase();
    const score = words.reduce((acc, w) => (hay.includes(w) ? acc + 1 : acc), 0);
    if (score > bestScore) {
      bestScore = score;
      best = el;
    }
  }

  if (best && bestScore >= 2) {
    return { target: best, ambiguousCandidates: [], explicitTargetRequested: true };
  }

  return {
    target: selectedElementId ? elements.find((e) => e.id === selectedElementId) ?? null : null,
    ambiguousCandidates: [],
    explicitTargetRequested: false,
  };
}

function buildClarificationResponse(params: {
  rawText: string;
  scene: StudioSceneState;
  style: string;
  viewportAction: ViewportAction;
  nextLens: DesignLens;
  understoodIntent: string;
  interpretedPlan: string;
  uncertaintyReason: string;
  spokenReply: string;
  options: string[];
}): MentorApiResponse {
  const trace: VoicePipelineTrace = {
    understood_intent: params.understoodIntent,
    interpreted_plan: params.interpretedPlan,
    confidence: 0.42,
    stage_status: 'clarifying',
    uncertainty_reason: params.uncertaintyReason,
  };

  return {
    mode: 'conversation',
    engineMode: 'local',
    design_lens: params.nextLens,
    spoken_language_style: params.style,
    viewport_action: params.viewportAction,
    student_transcript: params.rawText,
    spoken_reply: params.spokenReply,
    why_that_happened: params.uncertaintyReason,
    emotion_detected: 'careful',
    atmosphere_adaptation: params.scene.atmosphere.moodLabel,
    scene_title: params.scene.title,
    scene_summary: params.scene.summary,
    atmosphere: params.scene.atmosphere,
    follow_up_prompts: params.options.slice(0, 3),
    sceneElements: params.scene.elements,
    sceneOps: [],
    needs_clarification: true,
    clarification_options: params.options.slice(0, 3),
    pipeline_trace: trace,
  };
}

function buildTrussBridgeTemplate(spanMeters: number): {
  title: string;
  summary: string;
  elements: SceneElement[];
  atmosphere: DynamicAtmosphere;
} {
  const span = clamp(spanMeters || 14, 8, 28);
  const halfSpan = span / 2;
  const deckY = 3.2;
  return {
    title: `${span.toFixed(0)}m Warren Steel Truss Bridge`,
    summary: `A ${span.toFixed(1)}m clear-span steel Warren truss bridge resting on M25 RCC pad footings and concrete piers.`,
    atmosphere: ATMOSPHERE_MOODS[3].atmosphere,
    elements: [
      {
        id: 'river-channel',
        label: 'Cooling River Channel',
        type: 'water',
        position: [0, 0.08, 0],
        rotation: [0, 0, 0],
        scale: [span * 0.65, 0.16, 12],
        color: '#2B7A8C',
        opacity: 0.85,
        roughness: 0.08,
        metalness: 0.1,
        materialClass: 'water',
      },
      {
        id: 'footing-west',
        label: 'West RCC Pad Footing',
        type: 'foundation_footing',
        position: [-halfSpan + 0.6, 0.35, 0],
        rotation: [0, 0, 0],
        scale: [2.4, 0.7, 4.4],
        color: '#94A3B8',
        materialClass: 'concrete',
        engineeringSpec: 'M25 Stepped RCC Footing',
      },
      {
        id: 'footing-east',
        label: 'East RCC Pad Footing',
        type: 'foundation_footing',
        position: [halfSpan - 0.6, 0.35, 0],
        rotation: [0, 0, 0],
        scale: [2.4, 0.7, 4.4],
        color: '#94A3B8',
        materialClass: 'concrete',
        engineeringSpec: 'M25 Stepped RCC Footing',
      },
      {
        id: 'pier-west-n',
        label: 'West Pier North',
        type: 'column',
        position: [-halfSpan + 0.6, 1.85, -1.5],
        rotation: [0, 0, 0],
        scale: [0.65, 2.3, 0.65],
        color: '#CBD5E1',
        materialClass: 'concrete',
      },
      {
        id: 'pier-west-s',
        label: 'West Pier South',
        type: 'column',
        position: [-halfSpan + 0.6, 1.85, 1.5],
        rotation: [0, 0, 0],
        scale: [0.65, 2.3, 0.65],
        color: '#CBD5E1',
        materialClass: 'concrete',
      },
      {
        id: 'pier-east-n',
        label: 'East Pier North',
        type: 'column',
        position: [halfSpan - 0.6, 1.85, -1.5],
        rotation: [0, 0, 0],
        scale: [0.65, 2.3, 0.65],
        color: '#CBD5E1',
        materialClass: 'concrete',
      },
      {
        id: 'pier-east-s',
        label: 'East Pier South',
        type: 'column',
        position: [halfSpan - 0.6, 1.85, 1.5],
        rotation: [0, 0, 0],
        scale: [0.65, 2.3, 0.65],
        color: '#CBD5E1',
        materialClass: 'concrete',
      },
      {
        id: 'deck-girder',
        label: 'Bridge Deck Slab',
        type: 'box',
        position: [0, deckY, 0],
        rotation: [0, 0, 0],
        scale: [span, 0.35, 3.6],
        color: '#64748B',
        materialClass: 'concrete',
        engineeringSpec: 'Composite RCC Deck Slab',
      },
      {
        id: 'truss-north',
        label: 'North Warren Steel Truss',
        type: 'truss',
        position: [0, deckY + 1.25, -1.65],
        rotation: [0, 0, 0],
        scale: [span, 2.2, 0.35],
        color: '#475569',
        roughness: 0.32,
        metalness: 0.85,
        materialClass: 'steel',
        engineeringSpec: `${span.toFixed(0)}m Steel Warren Truss`,
      },
      {
        id: 'truss-south',
        label: 'South Warren Steel Truss',
        type: 'truss',
        position: [0, deckY + 1.25, 1.65],
        rotation: [0, 0, 0],
        scale: [span, 2.2, 0.35],
        color: '#475569',
        roughness: 0.32,
        metalness: 0.85,
        materialClass: 'steel',
        engineeringSpec: `${span.toFixed(0)}m Steel Warren Truss`,
      },
      {
        id: 'stairs-west',
        label: 'West Approach Ramp Steps',
        type: 'stairs',
        position: [-halfSpan - 1.3, 1.6, 0],
        rotation: [0, Math.PI / 2, 0],
        scale: [3.2, 3.2, 2.4],
        color: '#94A3B8',
        materialClass: 'concrete',
      },
      {
        id: 'stairs-east',
        label: 'East Approach Ramp Steps',
        type: 'stairs',
        position: [halfSpan + 1.3, 1.6, 0],
        rotation: [0, -Math.PI / 2, 0],
        scale: [3.2, 3.2, 2.4],
        color: '#94A3B8',
        materialClass: 'concrete',
      },
    ],
  };
}

function buildCableStayBridgeTemplate(spanMeters: number): {
  title: string;
  summary: string;
  elements: SceneElement[];
  atmosphere: DynamicAtmosphere;
} {
  const span = clamp(spanMeters || 18, 12, 30);
  return {
    title: `${span.toFixed(0)}m Cable-Stayed Pylon Bridge`,
    summary: 'A twin-pylon cable-stayed steel deck span anchored over stepped concrete foundation footings.',
    atmosphere: ATMOSPHERE_MOODS[0].atmosphere,
    elements: [
      {
        id: 'water-basin',
        label: 'Channel Water Basin',
        type: 'water',
        position: [0, 0.08, 0],
        rotation: [0, 0, 0],
        scale: [span * 0.8, 0.16, 12],
        color: '#2B7A8C',
        opacity: 0.86,
        materialClass: 'water',
      },
      {
        id: 'pylon-footing',
        label: 'Central Pylon Pad Footing',
        type: 'foundation_footing',
        position: [0, 0.4, 0],
        rotation: [0, 0, 0],
        scale: [3.4, 0.8, 5.2],
        color: '#94A3B8',
        materialClass: 'concrete',
        engineeringSpec: 'M30 Piled Raft Footing',
      },
      {
        id: 'pylon-n',
        label: 'North Steel Pylon',
        type: 'column',
        position: [0, 5.2, -1.9],
        rotation: [0, 0, 0],
        scale: [0.55, 8.8, 0.55],
        color: '#E2E8F0',
        materialClass: 'steel',
        engineeringSpec: '8.8m Box-Section Steel Tower',
      },
      {
        id: 'pylon-s',
        label: 'South Steel Pylon',
        type: 'column',
        position: [0, 5.2, 1.9],
        rotation: [0, 0, 0],
        scale: [0.55, 8.8, 0.55],
        color: '#E2E8F0',
        materialClass: 'steel',
        engineeringSpec: '8.8m Box-Section Steel Tower',
      },
      {
        id: 'bridge-deck',
        label: 'Composite Steel Girder Deck',
        type: 'ibeam',
        position: [0, 2.8, 0],
        rotation: [0, 0, 0],
        scale: [span, 0.55, 3.8],
        color: '#475569',
        materialClass: 'steel',
        engineeringSpec: 'ISMB Twin-Girder Deck',
      },
      {
        id: 'stay-nw',
        label: 'North-West Stay Cable',
        type: 'cable_stay',
        position: [-span * 0.24, 5.8, -1.85],
        rotation: [0, 0, 0],
        scale: [span * 0.44, 5.6, 0.2],
        color: '#CBD5E1',
        materialClass: 'steel',
      },
      {
        id: 'stay-ne',
        label: 'North-East Stay Cable',
        type: 'cable_stay',
        position: [span * 0.24, 5.8, -1.85],
        rotation: [0, Math.PI, 0],
        scale: [span * 0.44, 5.6, 0.2],
        color: '#CBD5E1',
        materialClass: 'steel',
      },
      {
        id: 'stay-sw',
        label: 'South-West Stay Cable',
        type: 'cable_stay',
        position: [-span * 0.24, 5.8, 1.85],
        rotation: [0, 0, 0],
        scale: [span * 0.44, 5.6, 0.2],
        color: '#CBD5E1',
        materialClass: 'steel',
      },
      {
        id: 'stay-se',
        label: 'South-East Stay Cable',
        type: 'cable_stay',
        position: [span * 0.24, 5.8, 1.85],
        rotation: [0, Math.PI, 0],
        scale: [span * 0.44, 5.6, 0.2],
        color: '#CBD5E1',
        materialClass: 'steel',
      },
    ],
  };
}

function buildWorkshopTemplate(spanMeters: number): {
  title: string;
  summary: string;
  elements: SceneElement[];
  atmosphere: DynamicAtmosphere;
} {
  const span = clamp(spanMeters || 12, 8, 22);
  return {
    title: `${span.toFixed(0)}m Portal-Frame ITI Workshop`,
    summary:
      'A clear-span steel truss workshop shed with stepped concrete footings, daylighting clerestory windows, and shaded entry.',
    atmosphere: ATMOSPHERE_MOODS[3].atmosphere,
    elements: [
      {
        id: 'workshop-slab',
        label: 'Industrial Concrete Floor Slab',
        type: 'box',
        position: [0, 0.2, 0],
        rotation: [0, 0, 0],
        scale: [span + 1.5, 0.4, 9.5],
        color: '#94A3B8',
        materialClass: 'concrete',
      },
      {
        id: 'footing-nw',
        label: 'NW Column Footing',
        type: 'foundation_footing',
        position: [-span / 2, 0.25, -3.8],
        rotation: [0, 0, 0],
        scale: [1.3, 0.5, 1.3],
        color: '#64748B',
        materialClass: 'concrete',
      },
      {
        id: 'footing-ne',
        label: 'NE Column Footing',
        type: 'foundation_footing',
        position: [span / 2, 0.25, -3.8],
        rotation: [0, 0, 0],
        scale: [1.3, 0.5, 1.3],
        color: '#64748B',
        materialClass: 'concrete',
      },
      {
        id: 'footing-sw',
        label: 'SW Column Footing',
        type: 'foundation_footing',
        position: [-span / 2, 0.25, 3.8],
        rotation: [0, 0, 0],
        scale: [1.3, 0.5, 1.3],
        color: '#64748B',
        materialClass: 'concrete',
      },
      {
        id: 'footing-se',
        label: 'SE Column Footing',
        type: 'foundation_footing',
        position: [span / 2, 0.25, 3.8],
        rotation: [0, 0, 0],
        scale: [1.3, 0.5, 1.3],
        color: '#64748B',
        materialClass: 'concrete',
      },
      {
        id: 'col-nw',
        label: 'NW Steel Stanchion',
        type: 'column',
        position: [-span / 2, 2.65, -3.8],
        rotation: [0, 0, 0],
        scale: [0.4, 4.5, 0.4],
        color: '#475569',
        materialClass: 'steel',
      },
      {
        id: 'col-ne',
        label: 'NE Steel Stanchion',
        type: 'column',
        position: [span / 2, 2.65, -3.8],
        rotation: [0, 0, 0],
        scale: [0.4, 4.5, 0.4],
        color: '#475569',
        materialClass: 'steel',
      },
      {
        id: 'col-sw',
        label: 'SW Steel Stanchion',
        type: 'column',
        position: [-span / 2, 2.65, 3.8],
        rotation: [0, 0, 0],
        scale: [0.4, 4.5, 0.4],
        color: '#475569',
        materialClass: 'steel',
      },
      {
        id: 'col-se',
        label: 'SE Steel Stanchion',
        type: 'column',
        position: [span / 2, 2.65, 3.8],
        rotation: [0, 0, 0],
        scale: [0.4, 4.5, 0.4],
        color: '#475569',
        materialClass: 'steel',
      },
      {
        id: 'truss-front',
        label: 'South Roof Warren Truss',
        type: 'truss',
        position: [0, 5.2, 3.8],
        rotation: [0, 0, 0],
        scale: [span, 1.2, 0.3],
        color: '#334155',
        materialClass: 'steel',
      },
      {
        id: 'truss-back',
        label: 'North Roof Warren Truss',
        type: 'truss',
        position: [0, 5.2, -3.8],
        rotation: [0, 0, 0],
        scale: [span, 1.2, 0.3],
        color: '#334155',
        materialClass: 'steel',
      },
      {
        id: 'wall-north-workshop',
        label: 'North Clerestory Brick Wall',
        type: 'wall_with_window',
        position: [0, 2.4, -3.8],
        rotation: [0, 0, 0],
        scale: [span - 0.6, 4.0, 0.28],
        color: '#C96F4B',
        materialClass: 'brick',
      },
      {
        id: 'roof-shed',
        label: 'Insulated Metal Pitched Roof',
        type: 'roof_pitched',
        position: [0, 6.2, 0],
        rotation: [0, 0, 0],
        scale: [span + 2.0, 1.8, 9.2],
        color: '#64748B',
        materialClass: 'aluminum',
      },
    ],
  };
}

export function runLocalCadParserTurn(input: LocalCadTurnInput): MentorApiResponse {
  const rawText = input.transcript.trim();
  const text = rawText.toLowerCase();
  const scene = input.currentScene;
  const style = detectLanguageStyle(rawText, input.languageName);
  const isHinglish = style === 'Hinglish';

  // Detect viewport action
  let viewportAction: ViewportAction = 'none';
  if (/\b(dimension|dimensions|measure|bounds|naap|measurement)\b/i.test(text)) {
    viewportAction = 'toggle_dimensions';
  } else if (/\b(wireframe|skeleton|mesh|jaal)\b/i.test(text)) {
    viewportAction = 'toggle_wireframe';
  } else if (/\b(engineering|takeoff|take-off|audit|mass|tonnage|bearing|calculations?)\b/i.test(text)) {
    viewportAction = 'focus_engineering';
  }

  // Detect lens choice
  let nextLens: DesignLens = scene.designLens;
  if (/\b(mood|feeling|emotion|atmosphere|vibe|aesthetic|sensory)\b/i.test(text)) {
    nextLens = 'mood_driven';
  } else if (/\b(scientific|precision|exact|metric|solar|structural|engineering|ratio)\b/i.test(text)) {
    nextLens = 'scientific_precision';
  }

  // Guard against ultra-short / unintelligible fragments before trying to mutate 3D
  if (rawText.length < 3 || !/[a-zA-Z\u0900-\u0D7F]/.test(rawText)) {
    return buildClarificationResponse({
      rawText,
      scene,
      style,
      viewportAction,
      nextLens,
      understoodIntent: 'Received very short or noisy audio input',
      interpretedPlan: 'Wait for a clear architectural or engineering voice instruction',
      uncertaintyReason: 'The captured phrase was too brief to interpret safely without risking an unwanted edit.',
      spokenReply: isHinglish
        ? 'Aawaz thodi unclear aayi—kya aap apna command thoda clear bolenge, jaise "north wall 2m piche karo" ya "12m steel truss add karo"?'
        : 'I did not catch that clearly—could you repeat what part you want to design or edit so I do not make a mistake?',
      options: isHinglish
        ? ['12m steel truss add karo', 'North wall 2m north move karo', 'Golden sunset mood lagao']
        : ['Add a 12m steel truss', 'Move north wall 2m north', 'Set golden sunset mood'],
    });
  }

  const findMatch = findMatchingElements(rawText, scene.elements);

  if (findMatch.isClearFind) {
    return {
      mode: 'conversation',
      engineMode: 'local',
      design_lens: nextLens,
      spoken_language_style: style,
      viewport_action: viewportAction,
      student_transcript: rawText,
      spoken_reply: isHinglish
        ? 'Saare 3D highlights clear kar diye hain. Next kis element ko inspect ya edit karein?'
        : 'Cleared all 3D highlights. Which element would you like to inspect or edit next?',
      why_that_happened: 'Cleared active highlight overlays while keeping the 3D design intact.',
      emotion_detected: 'clear',
      atmosphere_adaptation: scene.atmosphere.moodLabel,
      scene_title: scene.title,
      scene_summary: scene.summary,
      atmosphere: scene.atmosphere,
      follow_up_prompts: isHinglish
        ? ['Columns find karo', 'North wall dikhao', 'Dimensions dikhao']
        : ['Find all columns', 'Locate north wall', 'Show 3D dimensions'],
      sceneElements: scene.elements,
      sceneOps: [],
      needs_clarification: false,
      highlighted_element_ids: [],
      highlight_query: '',
      pipeline_trace: {
        understood_intent: `Clear 3D element highlights ("${rawText}")`,
        interpreted_plan: 'Reset active highlight overlays without modifying geometry',
        confidence: 0.96,
        stage_status: 'conversation',
      },
    };
  }

  const hasEditVerb =
    /\b(create|design|build|make|add|put|place|insert|remove|delete|erase|move|shift|slide|push|pull|resize|scale|widen|wider|taller|higher|shorter|bigger|smaller|longer|rotate|turn|change|paint|color|colour|turn into|convert|switch|set|banao|lagao|hatao|badlo|rakho|kardo|karo)\b/i.test(
      text,
    ) || Boolean(ATMOSPHERE_MOODS.find((m) => m.pattern.test(text)));

  if (findMatch.isExplicitFind && !hasEditVerb) {
    const count = findMatch.matchedElements.length;
    const previewNames = findMatch.matchedElements
      .slice(0, 3)
      .map((el) => el.label)
      .join(', ');
    const spokenReply =
      count > 0
        ? isHinglish
          ? `${count} matching element${count > 1 ? 's' : ''} (${previewNames}) 3D scene mein cyan glow se highlight kar diye hain. Inmein se kisi ko edit karna hai?`
          : `Highlighted ${count} matching element${count > 1 ? 's' : ''} (${previewNames}) in the 3D scene and framed the view. Would you like to modify ${count === 1 ? 'it' : 'any of them'}?`
        : isHinglish
          ? `"${findMatch.matchLabel}" naam ya type ka koi element abhi scene mein nahi mila. Kya aap koi aur part find karna chahenge, jaise wall, column, ya roof?`
          : `I couldn't find any "${findMatch.matchLabel}" in the current 3D scene. Try finding walls, columns, trusses, stairs, or roof elements—which should I highlight?`;

    const availableTypes = Array.from(
      new Set(scene.elements.map((e) => e.type.replace(/_/g, ' '))),
    ).slice(0, 3);

    return {
      mode: 'conversation',
      engineMode: 'local',
      design_lens: nextLens,
      spoken_language_style: style,
      viewport_action: viewportAction,
      student_transcript: rawText,
      spoken_reply: spokenReply,
      why_that_happened:
        count > 0
          ? `Found ${count} matching architectural element${count > 1 ? 's' : ''}: ${findMatch.matchedElements.map((e) => `${e.label} [${e.scale[0].toFixed(1)}×${e.scale[1].toFixed(1)}×${e.scale[2].toFixed(1)}m]`).join('; ')}.`
          : `Available element types in "${scene.title}": ${availableTypes.join(', ')}.`,
      emotion_detected: 'helpful',
      atmosphere_adaptation: scene.atmosphere.moodLabel,
      scene_title: scene.title,
      scene_summary: scene.summary,
      atmosphere: scene.atmosphere,
      follow_up_prompts:
        count === 1
          ? ['Make it taller', 'Change its material', 'Clear highlight']
          : count > 1
            ? ['Clear highlight', 'Show 3D dimensions', 'Open engineering audit']
            : availableTypes.map((tp) => `Find ${tp}`),
      sceneElements: scene.elements,
      sceneOps: [],
      needs_clarification: false,
      highlighted_element_ids: findMatch.matchedIds,
      highlight_query: findMatch.matchLabel,
      pipeline_trace: {
        understood_intent: `Find architectural elements matching "${findMatch.matchLabel}"`,
        interpreted_plan:
          count > 0
            ? `Highlight ${count} matched element(s) [${findMatch.matchedIds.join(', ')}] and focus 3D camera`
            : 'Report no matching elements without altering 3D geometry',
        confidence: 0.95,
        stage_status: 'conversation',
      },
    };
  }

  const isQuestionOnly =
    (/\b(why|how|what|explain|tell me|kyu|kyun|kaise|kya|batao|samjhao|hello|hi|namaste)\b/i.test(
      text,
    ) &&
      !hasEditVerb) ||
    (viewportAction !== 'none' && !hasEditVerb);

  if (isQuestionOnly) {
    let spokenReply = isHinglish
      ? 'Main local backup CAD mode mein hoon—aap is design mein koi bhi part add, move, resize ya mood lighting change bol sakte hain. Aap kya update karna chahenge?'
      : 'I am running in local CAD mode—you can ask me to add structural spans, adjust dimensions in meters, or shift the lighting mood. What change would you like to inspect next?';
    const insight =
      'Local spatial CAD audit keeps structural bearing checks, material volumes, and dimension overlays live without modifying geometry.';

    if (viewportAction === 'toggle_dimensions') {
      spokenReply = isHinglish
        ? 'Dimension envelope toggle kar diya hai taaki aap exact meter spans dekh sakein. Koi span adjust karna hai?'
        : 'Toggled the 3D dimension envelope so you can verify the exact meter spans. Would you like to resize any member?';
    } else if (viewportAction === 'toggle_wireframe') {
      spokenReply = isHinglish
        ? 'Wireframe CAD view toggle kar diya hai. Structural framing check karke batayein kya change karein?'
        : 'Toggled wireframe inspection mode to reveal member geometry. Which element would you like to refine?';
    } else if (viewportAction === 'focus_engineering') {
      spokenReply = isHinglish
        ? 'Engineering & CAD audit panel khol diya hai with live material take-off aur structural checks. Koi member reinforce karein?'
        : 'Opened the Engineering & CAD audit tab with live material quantities and bearing checks. Should we reinforce any span?';
    } else if (nextLens !== scene.designLens && /\b(mood|scientific|precision)\b/i.test(text)) {
      spokenReply =
        nextLens === 'scientific_precision'
          ? isHinglish
            ? 'Bilkul! Hum scientific precision ke saath exact meters, trusses aur solar angles par kaam karenge. Kis dimension ya structure se shuru karein?'
            : 'Great, we will design with scientific precision using metric spans, structural trusses, and solar geometry. What shall we dimension first?'
          : isHinglish
            ? 'Awesome! Hum mood aur light ke hisaab se space shape karenge. Aapko kaisa atmosphere pasand hai—golden sunset, monsoon mist, ya night glow?'
            : 'Wonderful, we will shape the space around mood and atmosphere. Would you like golden sunset warmth, monsoon mist, or moonlit calm?';
    }

    return {
      mode: 'conversation',
      engineMode: 'local',
      design_lens: nextLens,
      spoken_language_style: style,
      viewport_action: viewportAction,
      student_transcript: rawText,
      spoken_reply: spokenReply,
      why_that_happened: insight,
      emotion_detected: 'focused',
      atmosphere_adaptation: scene.atmosphere.moodLabel,
      scene_title: scene.title,
      scene_summary: scene.summary,
      atmosphere: scene.atmosphere,
      follow_up_prompts: isHinglish
        ? ['12m steel truss add karo', 'Sunset lighting lagao', 'Dimensions dikhao']
        : ['Add a 12m steel truss', 'Set golden sunset mood', 'Show 3D dimensions'],
      sceneElements: scene.elements,
      sceneOps: [],
      needs_clarification: false,
      highlighted_element_ids: findMatch.matchedIds,
      highlight_query: findMatch.matchedIds.length > 0 ? findMatch.matchLabel : undefined,
      pipeline_trace: {
        understood_intent: `Student asked a question or requested viewport inspection: "${rawText}"`,
        interpreted_plan: 'Answer conceptually without mutating the 3D scene',
        confidence: 0.92,
        stage_status: 'conversation',
      },
    };
  }

  // Stage 1/2: Full-structure creation from scratch
  const wantsNewFromScratch = /\b(new|scratch|naya|design a|build a|create a|make a)\b/i.test(text);
  const meters = extractMeters(text);

  if (wantsNewFromScratch && /\b(cable[\s-]*stay|suspension)\b/i.test(text)) {
    const tpl = buildCableStayBridgeTemplate(meters ?? 18);
    const ops: SceneOp[] = [{ op: 'replace_all', elements: tpl.elements, atmosphere: tpl.atmosphere }];
    const applied = applySceneOps(scene, ops);
    return {
      mode: 'design_update',
      engineMode: 'local',
      design_lens: nextLens === 'undecided' ? 'scientific_precision' : nextLens,
      spoken_language_style: style,
      viewport_action: viewportAction,
      student_transcript: rawText,
      spoken_reply: isHinglish
        ? `${tpl.title} bana diya hai with central steel pylons aur tension stay cables. Span ya height adjust karni hai?`
        : `Created a ${tpl.title} with twin pylons, tension cables, and a composite deck. Would you like to adjust the span or lighting?`,
      why_that_happened:
        'Symmetric cable stays transfer deck dead and live loads diagonally into the central tower pylon and M30 piled footing.',
      emotion_detected: 'inspired',
      atmosphere_adaptation: tpl.atmosphere.moodLabel,
      scene_title: tpl.title,
      scene_summary: tpl.summary,
      atmosphere: applied.atmosphere,
      follow_up_prompts: ['Show 3D dimensions', 'Make the deck 4m wider', 'Switch to monsoon sky'],
      sceneElements: applied.elements,
      sceneOps: ops,
      needs_clarification: false,
      pipeline_trace: {
        understood_intent: `Design a new cable-stayed bridge (${meters ?? 18}m span)`,
        interpreted_plan: `Replace scene with ${tpl.elements.length}-part cable-stayed pylon bridge assembly`,
        confidence: 0.94,
        stage_status: 'executed',
      },
    };
  }

  if (wantsNewFromScratch && /\b(bridge|pul|truss bridge)\b/i.test(text)) {
    const tpl = buildTrussBridgeTemplate(meters ?? 14);
    const ops: SceneOp[] = [{ op: 'replace_all', elements: tpl.elements, atmosphere: tpl.atmosphere }];
    const applied = applySceneOps(scene, ops);
    return {
      mode: 'design_update',
      engineMode: 'local',
      design_lens: nextLens === 'undecided' ? 'scientific_precision' : nextLens,
      spoken_language_style: style,
      viewport_action: viewportAction,
      student_transcript: rawText,
      spoken_reply: isHinglish
        ? `${tpl.title} ready hai with stepped RCC footings aur Warren steel trusses. Koi member modify karna hai?`
        : `Built a ${tpl.title} anchored on stepped concrete footings and approach ramps. Should we inspect the structural audit or modify the span?`,
      why_that_happened:
        'Triangulated Warren truss web members resist bending moments across the clear span while concrete piers carry vertical reactions into pad footings.',
      emotion_detected: 'analytical',
      atmosphere_adaptation: tpl.atmosphere.moodLabel,
      scene_title: tpl.title,
      scene_summary: tpl.summary,
      atmosphere: applied.atmosphere,
      follow_up_prompts: ['Open engineering audit', 'Change trusses to timber', 'Set sunset lighting'],
      sceneElements: applied.elements,
      sceneOps: ops,
      needs_clarification: false,
      pipeline_trace: {
        understood_intent: `Design a new truss bridge (${meters ?? 14}m span)`,
        interpreted_plan: `Replace scene with ${tpl.elements.length}-part Warren steel truss bridge`,
        confidence: 0.94,
        stage_status: 'executed',
      },
    };
  }

  if (wantsNewFromScratch && /\b(workshop|shed|hangar|factory|iti|warehouse|portal)\b/i.test(text)) {
    const tpl = buildWorkshopTemplate(meters ?? 12);
    const ops: SceneOp[] = [{ op: 'replace_all', elements: tpl.elements, atmosphere: tpl.atmosphere }];
    const applied = applySceneOps(scene, ops);
    return {
      mode: 'design_update',
      engineMode: 'local',
      design_lens: nextLens === 'undecided' ? 'scientific_precision' : nextLens,
      spoken_language_style: style,
      viewport_action: viewportAction,
      student_transcript: rawText,
      spoken_reply: isHinglish
        ? `${tpl.title} ready hai with steel stanchions, roof trusses aur clerestory daylight wall. Aur kya add karein?`
        : `Constructed a ${tpl.title} with clear-span roof trusses, steel stanchions, and clerestory daylighting. What would you like to refine next?`,
      why_that_happened:
        'Clear-span steel trusses eliminate interior columns so machinery and circulation stay unobstructed across the workshop bay.',
      emotion_detected: 'focused',
      atmosphere_adaptation: tpl.atmosphere.moodLabel,
      scene_title: tpl.title,
      scene_summary: tpl.summary,
      atmosphere: applied.atmosphere,
      follow_up_prompts: ['Show 3D dimensions', 'Add glass screen on south side', 'Set monsoon mist'],
      sceneElements: applied.elements,
      sceneOps: ops,
      needs_clarification: false,
      pipeline_trace: {
        understood_intent: `Design a new portal-frame workshop (${meters ?? 12}m span)`,
        interpreted_plan: `Replace scene with ${tpl.elements.length}-part steel portal-frame workshop`,
        confidence: 0.94,
        stage_status: 'executed',
      },
    };
  }

  // Check atmosphere updates
  const ops: SceneOp[] = [];
  let moodNote = '';
  let moodLabelMatched = '';
  for (const mood of ATMOSPHERE_MOODS) {
    if (mood.pattern.test(text)) {
      ops.push({ op: 'set_atmosphere', atmosphere: sanitizeAtmosphere(mood.atmosphere, scene.atmosphere) });
      moodNote = mood.note;
      moodLabelMatched = mood.atmosphere.moodLabel;
      break;
    }
  }

  const isDelete = /\b(delete|remove|drop|erase|hide|hatao|nikalo|mita)\b/i.test(text);
  const isAdd = /\b(add|insert|create|place|put|build|lagao|banao|jodo|rakho)\b/i.test(text);
  const resolution = resolveTargetElements(text, scene.elements, input.selectedElementId);

  // Ambiguous target detection BEFORE executing delete or update
  if (!isAdd && resolution.ambiguousCandidates.length > 1) {
    const names = resolution.ambiguousCandidates.map((c) => c.label);
    const options = names.map((name) =>
      isDelete ? `Delete ${name}` : `Modify ${name}`,
    );
    return buildClarificationResponse({
      rawText,
      scene,
      style,
      viewportAction,
      nextLens,
      understoodIntent: `Student requested an edit ("${rawText}"), matching multiple elements`,
      interpretedPlan: `Clarify which element to edit (${names.join(', ')}) before applying changes`,
      uncertaintyReason: `Found ${resolution.ambiguousCandidates.length} matching parts (${names.join(', ')}). Asking before mutating to avoid changing the wrong element.`,
      spokenReply: isHinglish
        ? `Yahan multiple parts match ho rahe hain—aap ${names.slice(0, 2).join(' ya ')} mein se kisey change karna chahte hain?`
        : `Multiple parts match that description—did you mean ${names.slice(0, 2).join(' or ')}?`,
      options,
    });
  }

  // 3. Delete existing element
  if (isDelete) {
    if (!resolution.target) {
      const sampleNames = scene.elements.slice(0, 3).map((e) => e.label);
      return buildClarificationResponse({
        rawText,
        scene,
        style,
        viewportAction,
        nextLens,
        understoodIntent: `Student wants to delete an element ("${rawText}")`,
        interpretedPlan: 'Ask which specific element ID/label to remove cleanly',
        uncertaintyReason: 'No specific element was identified or tapped in 3D before requesting deletion.',
        spokenReply: isHinglish
          ? 'Kis exact part ko hatana hai? Aap 3D model par tap karke "delete this" bol sakte hain ya part ka naam batayein.'
          : 'Which part should I remove? You can tap it in 3D and say "delete this", or name the element.',
        options: sampleNames.map((n) => `Delete ${n}`),
      });
    }

    ops.push({ op: 'delete', targetId: resolution.target.id });
    const applied = applySceneOps(scene, ops);
    return {
      mode: 'design_update',
      engineMode: 'local',
      design_lens: nextLens,
      spoken_language_style: style,
      viewport_action: viewportAction,
      student_transcript: rawText,
      spoken_reply: isHinglish
        ? `"${resolution.target.label}" ko hata diya hai, baaki poora model same rakha hai. Next kya change karein?`
        : `Removed "${resolution.target.label}" cleanly without disturbing the rest of the model. What should we adjust next?`,
      why_that_happened: `Targeted removal of ${resolution.target.id} preserves surrounding structural alignment and opens sightlines.`,
      emotion_detected: 'decisive',
      atmosphere_adaptation: applied.atmosphere.moodLabel,
      scene_title: scene.title,
      scene_summary: scene.summary,
      atmosphere: applied.atmosphere,
      follow_up_prompts: ['Add a steel truss instead', 'Show 3D dimensions'],
      sceneElements: applied.elements,
      sceneOps: ops,
      needs_clarification: false,
      pipeline_trace: {
        understood_intent: `Delete "${resolution.target.label}" (${resolution.target.id})`,
        interpreted_plan: `Emit delta delete op targeting ${resolution.target.id} only`,
        confidence: 0.95,
        stage_status: 'executed',
      },
    };
  }

  // 4. Add new CAD element
  if (isAdd) {
    const bounds = computeSceneBounds(scene.elements);
    const mat = detectMaterial(text);
    const explicitColor = detectColor(text);

    let newType: SceneElementType | null = null;
    let label = 'New Architectural Element';
    let defaultMat: MaterialClass = mat || 'concrete';
    let size: [number, number, number] = [meters ?? 4, 3, 0.35];
    let pos: [number, number, number] = [0, size[1] / 2, 0];

    if (/\b(truss)\b/i.test(text)) {
      newType = 'truss';
      defaultMat = mat || 'steel';
      const span = clamp(meters ?? 10, 3, 28);
      size = [span, 1.4, 0.35];
      pos = [0, bounds.topY + 0.7, 0];
      label = `${span.toFixed(0)}m ${defaultMat === 'timber' ? 'Timber' : 'Steel'} Truss`;
    } else if (/\b(ibeam|i-beam|girder|beam)\b/i.test(text)) {
      newType = 'ibeam';
      defaultMat = mat || 'steel';
      const span = clamp(meters ?? 8, 2, 24);
      size = [span, 0.45, 0.32];
      pos = [0, Math.max(3.6, bounds.topY - 0.3), 0];
      label = `ISMB Steel Girder (${span.toFixed(1)}m)`;
    } else if (/\b(cable|stay)\b/i.test(text)) {
      newType = 'cable_stay';
      defaultMat = mat || 'steel';
      size = [clamp(meters ?? 6, 2, 18), 3.6, 0.2];
      pos = [-size[0] / 2, 3.8, 0];
      label = 'Tension Stay Cable';
    } else if (/\b(footing|foundation|pad)\b/i.test(text)) {
      newType = 'foundation_footing';
      defaultMat = mat || 'concrete';
      const w = clamp(meters ?? 1.8, 0.8, 6);
      size = [w, 0.55, w];
      pos = [0, 0.275, 4.8];
      label = 'Stepped RCC Footing';
    } else if (/\b(column|pillar|stambh|post)\b/i.test(text)) {
      newType = 'column';
      defaultMat = mat || 'timber';
      const h = clamp(meters ?? 3.5, 1.5, 12);
      size = [0.42, h, 0.42];
      pos = [2.4, h / 2 + 0.5, 3.6];
      label = `${defaultMat.charAt(0).toUpperCase() + defaultMat.slice(1)} Column`;
    } else if (/\b(stair|stairs|seedhi|steps)\b/i.test(text)) {
      newType = 'stairs';
      defaultMat = mat || 'stone';
      size = [3.2, clamp(meters ?? 1.6, 0.4, 5), 2.2];
      pos = [0, size[1] / 2, bounds.maxZ + 1.2];
      label = 'Stepped Staircase';
    } else if (/\b(pool|water|pond|paani|baori|kund)\b/i.test(text)) {
      newType = 'water';
      defaultMat = 'water';
      const w = clamp(meters ?? 5.5, 1.5, 18);
      size = [w, 0.14, w * 0.8];
      pos = [bounds.maxX + w * 0.45, 0.07, 0];
      label = 'Cooling Water Kund';
    } else if (/\b(tree|ped|neem|gulmohar)\b/i.test(text)) {
      newType = 'tree';
      defaultMat = 'timber';
      const s = clamp(meters ? meters / 4 : 1.25, 0.7, 2.5);
      size = [s, s * 1.1, s];
      pos = [bounds.maxX + 2.2, 0, bounds.maxZ + 1.5];
      label = 'Courtyard Shade Tree';
    } else if (/\b(arch|jharokha|portal)\b/i.test(text)) {
      newType = 'arch';
      defaultMat = mat || 'stone';
      size = [clamp(meters ?? 4.2, 1.8, 12), 3.4, 0.42];
      pos = [0, 2.2, bounds.maxZ + 0.4];
      label = 'Architectural Arch Portal';
    } else if (/\b(roof|chhat|chajja|overhang|canopy|pergola)\b/i.test(text)) {
      newType = /\b(chajja|overhang|canopy|pergola)\b/i.test(text) ? 'box' : 'roof_pitched';
      defaultMat = mat || 'timber';
      size = [clamp(meters ?? 8, 2, 20), newType === 'roof_pitched' ? 2.0 : 0.22, 4.5];
      pos = [0, bounds.topY + 0.4, bounds.maxZ * 0.4];
      label = newType === 'box' ? 'Shading Chajja Overhang' : 'Pitched Canopy Roof';
    } else if (/\b(wall|diwar|jaali|khidki|window)\b/i.test(text)) {
      newType = 'wall_with_window';
      defaultMat = mat || 'brick';
      size = [clamp(meters ?? 6.5, 2, 20), 3.4, 0.32];
      pos = [0, 2.2, bounds.maxZ - 0.5];
      label = /\b(jaali)\b/i.test(text) ? 'Perforated Jaali Wall' : 'Daylight Window Wall';
    } else if (/\b(dome|gumbad)\b/i.test(text)) {
      newType = 'sphere';
      defaultMat = mat || 'stone';
      const d = clamp(meters ?? 4.5, 1.5, 14);
      size = [d, d * 0.7, d];
      pos = [0, bounds.topY + 0.5, 0];
      label = 'Courtyard Dome';
    } else if (/\b(glass|partition)\b/i.test(text)) {
      newType = 'box';
      defaultMat = 'glass';
      size = [clamp(meters ?? 5, 1.5, 18), 3.2, 0.1];
      pos = [1.5, 2.1, 0];
      label = 'Solar Glass Partition';
    }

    if (!newType) {
      return buildClarificationResponse({
        rawText,
        scene,
        style,
        viewportAction,
        nextLens,
        understoodIntent: `Student asked to add something ("${rawText}"), but element type is unspecified`,
        interpretedPlan: 'Ask what architectural or structural element to insert before modifying the scene',
        uncertaintyReason: 'I heard an add/build request, but need to know which part (truss, overhang, wall, staircase, or footing) you want.',
        spokenReply: isHinglish
          ? 'Aap kya add karna chahte hain—10m steel truss, shading chajja, window wall, ya stepped footing?'
          : 'What element would you like me to add—a steel truss, shading chajja, window wall, or stepped footing?',
        options: ['Add a 10m steel truss', 'Add a shading chajja overhang', 'Add a glass partition'],
      });
    }

    const matStyle = MATERIAL_STYLES[defaultMat];
    const element: SceneElement = {
      id: `${newType}-${Date.now().toString(36).slice(-4)}`,
      label,
      type: newType,
      position: pos,
      rotation: [0, 0, 0],
      scale: size,
      color: explicitColor || matStyle.color,
      roughness: matStyle.roughness,
      metalness: matStyle.metalness,
      isGlass: defaultMat === 'glass' ? true : undefined,
      opacity: defaultMat === 'glass' ? 0.38 : defaultMat === 'water' ? 0.86 : undefined,
      materialClass: defaultMat,
      engineeringSpec: matStyle.spec,
    };

    ops.push({ op: 'add', element });
    const applied = applySceneOps(scene, ops);
    return {
      mode: 'design_update',
      engineMode: 'local',
      design_lens: nextLens,
      spoken_language_style: style,
      viewport_action: viewportAction,
      student_transcript: rawText,
      spoken_reply: isHinglish
        ? `"${label}" add kar diya hai (${size[0].toFixed(1)}×${size[1].toFixed(1)}m), aur baaki design intact hai. Position ya size adjust karna hai?`
        : `Added "${label}" (${size[0].toFixed(1)}×${size[1].toFixed(1)}×${size[2].toFixed(1)}m) while keeping your existing model intact. Would you like to shift or resize it?`,
      why_that_happened: `Inserted ${label} using ${matStyle.spec} proportions grounded cleanly relative to the existing structural envelope.`,
      emotion_detected: 'constructive',
      atmosphere_adaptation: applied.atmosphere.moodLabel,
      scene_title: scene.title,
      scene_summary: scene.summary,
      atmosphere: applied.atmosphere,
      follow_up_prompts: ['Move it 2m north', 'Show 3D dimensions', 'Open engineering audit'],
      sceneElements: applied.elements,
      sceneOps: ops,
      needs_clarification: false,
      pipeline_trace: {
        understood_intent: `Add new ${newType} ("${label}") in ${defaultMat}`,
        interpreted_plan: `Insert grounded element [${size.map((n) => n.toFixed(1)).join('×')}m] at [${pos.map((n) => n.toFixed(1)).join(', ')}]`,
        confidence: 0.91,
        stage_status: 'executed',
      },
    };
  }

  // 5. Update an existing element (move, resize, rotate, color, material)
  const explicitColor = detectColor(text);
  const explicitMat = detectMaterial(text);
  const target = resolution.target;

  if (target) {
    const pos: [number, number, number] = [...target.position];
    const scale: [number, number, number] = [...target.scale];
    const rot: [number, number, number] = [...target.rotation];
    const hasDirectionalMove =
      /\b(north|south|east|west|left|right|up|down|back|front|forward|piche|peeche|aage|upar|neeche|daye|baye)\b/i.test(
        text,
      );
    const hasMoveVerb = /\b(move|shift|slide|push|pull|khiskao|sarkao)\b/i.test(text);
    const hasResizeWord =
      /\b(taller|height|high|uncha|shorter|flatter|wider|longer|stretch|extend|chauda|lamba|bada|narrower|smaller|shrink|chhota|bigger)\b/i.test(
        text,
      );
    const hasRotateWord = /\b(rotate|turn|twist|ghuma)\b/i.test(text);

    // If user asked to move an element without specifying a direction, ask instead of guessing!
    if (hasMoveVerb && !hasDirectionalMove) {
      return buildClarificationResponse({
        rawText,
        scene,
        style,
        viewportAction,
        nextLens,
        understoodIntent: `Student wants to move "${target.label}", but direction/offset is missing`,
        interpretedPlan: `Ask for compass direction and meter offset for ${target.id}`,
        uncertaintyReason: `Direction (north/south/east/west/up/down) was not specified for moving "${target.label}".`,
        spokenReply: isHinglish
          ? `"${target.label}" ko kis direction mein aur kitne meter move karna hai—jaise 2m north ya 1.5m east?`
          : `Which direction and how many meters should I move "${target.label}"—for example, 2m north or 1.5m east?`,
        options: [
          `Move ${target.label} 2m north`,
          `Move ${target.label} 2m east`,
          `Move ${target.label} 1.5m south`,
        ],
      });
    }

    const deltaM = meters ?? 1.5;
    let mutated = false;
    const changeDescriptions: string[] = [];

    if (/\b(north|back|piche|peeche)\b/i.test(text)) {
      pos[2] -= deltaM;
      mutated = true;
      changeDescriptions.push(`shift -Z ${deltaM}m`);
    } else if (/\b(south|front|forward|aage)\b/i.test(text)) {
      pos[2] += deltaM;
      mutated = true;
      changeDescriptions.push(`shift +Z ${deltaM}m`);
    }
    if (/\b(east|right|daye)\b/i.test(text)) {
      pos[0] += deltaM;
      mutated = true;
      changeDescriptions.push(`shift +X ${deltaM}m`);
    } else if (/\b(west|left|baye)\b/i.test(text)) {
      pos[0] -= deltaM;
      mutated = true;
      changeDescriptions.push(`shift -X ${deltaM}m`);
    }
    if (/\b(up|higher|raise|upar)\b/i.test(text) && !/\b(taller|height)\b/i.test(text)) {
      pos[1] += deltaM;
      mutated = true;
      changeDescriptions.push(`raise +Y ${deltaM}m`);
    } else if (/\b(down|lower|neeche)\b/i.test(text) && !/\b(shorter|height)\b/i.test(text)) {
      pos[1] = Math.max(scale[1] / 2, pos[1] - deltaM);
      mutated = true;
      changeDescriptions.push(`lower -Y ${deltaM}m`);
    }

    if (/\b(taller|height|high|uncha)\b/i.test(text)) {
      const nextH = meters && meters > 1.2 ? meters : scale[1] * 1.25;
      const oldH = scale[1];
      scale[1] = clamp(nextH, 0.2, 30);
      if (target.type !== 'tree') {
        pos[1] += (scale[1] - oldH) / 2;
      }
      mutated = true;
      changeDescriptions.push(`height -> ${scale[1].toFixed(1)}m`);
    } else if (/\b(shorter|flatter)\b/i.test(text)) {
      const oldH = scale[1];
      scale[1] = clamp(meters ?? scale[1] * 0.78, 0.2, 30);
      if (target.type !== 'tree') {
        pos[1] = Math.max(scale[1] / 2, pos[1] + (scale[1] - oldH) / 2);
      }
      mutated = true;
      changeDescriptions.push(`height -> ${scale[1].toFixed(1)}m`);
    }

    if (/\b(wider|longer|stretch|extend|chauda|lamba|bada|bigger)\b/i.test(text)) {
      if (scale[0] >= scale[2]) {
        scale[0] = clamp(meters && meters > scale[0] ? meters : scale[0] + deltaM, 0.3, 40);
      } else {
        scale[2] = clamp(meters && meters > scale[2] ? meters : scale[2] + deltaM, 0.3, 40);
      }
      mutated = true;
      changeDescriptions.push(`span -> ${Math.max(scale[0], scale[2]).toFixed(1)}m`);
    } else if (/\b(narrower|smaller|shrink|chhota)\b/i.test(text)) {
      scale[0] = clamp(scale[0] * 0.82, 0.25, 40);
      scale[2] = clamp(scale[2] * 0.82, 0.25, 40);
      mutated = true;
      changeDescriptions.push('scale down ~18%');
    }

    if (hasRotateWord) {
      const degMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:deg|degree|degrees)?/i);
      const deg = degMatch ? Number(degMatch[1]) : 45;
      rot[1] += (deg * Math.PI) / 180;
      mutated = true;
      changeDescriptions.push(`rotate ${deg}°`);
    }

    const patch: Record<string, unknown> = {};
    if (mutated) {
      patch.position = pos;
      patch.scale = scale;
      patch.rotation = rot;
    }
    if (explicitMat) {
      const ms = MATERIAL_STYLES[explicitMat];
      patch.materialClass = explicitMat;
      patch.color = explicitColor || ms.color;
      patch.roughness = ms.roughness;
      patch.metalness = ms.metalness;
      patch.engineeringSpec = ms.spec;
      if (explicitMat === 'glass') {
        patch.isGlass = true;
        patch.opacity = 0.38;
      }
      mutated = true;
      changeDescriptions.push(`material -> ${explicitMat}`);
    } else if (explicitColor) {
      patch.color = explicitColor;
      mutated = true;
      changeDescriptions.push(`color -> ${explicitColor}`);
    }

    if (!mutated && !hasResizeWord && ops.length === 0) {
      return buildClarificationResponse({
        rawText,
        scene,
        style,
        viewportAction,
        nextLens,
        understoodIntent: `Identified "${target.label}", but specific edit parameter is unclear`,
        interpretedPlan: `Ask what property (position, size, or material) to update on ${target.id}`,
        uncertaintyReason: `You mentioned "${target.label}", but I want to verify whether to move, resize, or change its material.`,
        spokenReply: isHinglish
          ? `"${target.label}" mein exact kya change karna hai—size badhana hai, move karna hai, ya material change karna hai?`
          : `How should I modify "${target.label}"—move it, resize its dimensions, or change its material?`,
        options: [
          `Make ${target.label} 1.5m taller`,
          `Change ${target.label} to steel`,
          `Move ${target.label} 2m north`,
        ],
      });
    }

    if (mutated) {
      ops.push({ op: 'update', targetId: target.id, patch });
    }
  } else if (ops.length === 0) {
    // No target found and no atmosphere matched — ask instead of guessing!
    const topOptions =
      scene.elements.length >= 2
        ? [
            `Move ${scene.elements[0].label} 2m north`,
            `Make ${scene.elements[scene.elements.length - 1].label} taller`,
            'Set golden sunset mood',
          ]
        : ['Add a 12m steel truss', 'Set golden sunset mood'];

    return buildClarificationResponse({
      rawText,
      scene,
      style,
      viewportAction,
      nextLens,
      understoodIntent: `Parsed command "${rawText}", but target element could not be resolved safely`,
      interpretedPlan: 'Ask the student to name or tap the exact element in 3D before editing',
      uncertaintyReason:
        'No specific 3D part or selected element matched your edit phrase, so I paused before making any accidental changes.',
      spokenReply: isHinglish
        ? 'Main sure hona chahta hoon ki galti na ho—aap kis part ko change karna chahte hain? Aap 3D model par tap karke ya part ka naam bolkar bata sakte hain.'
        : 'I want to avoid changing the wrong part—which element should I update? Tap any part in 3D or name it with the exact adjustment.',
      options: topOptions,
    });
  }

  const applied = applySceneOps(scene, ops);
  const updatedTarget = target ? applied.elements.find((e) => e.id === target.id) : null;
  const reply = updatedTarget
    ? isHinglish
      ? `"${updatedTarget.label}" ko exact update kar diya hai, aur baaki design waise hi hai. Aur kuch adjust karna hai?`
      : `Updated "${updatedTarget.label}" smoothly while keeping all unrelated parts fixed. What would you like to adjust next?`
    : isHinglish
      ? `Lighting aur atmosphere update kar diya hai: ${applied.atmosphere.moodLabel}. Koi geometry edit karni hai?`
      : `Updated the studio atmosphere to ${applied.atmosphere.moodLabel}. Should we refine any geometry next?`;

  return {
    mode: 'design_update',
    engineMode: 'local',
    design_lens: nextLens,
    spoken_language_style: style,
    viewport_action: viewportAction,
    student_transcript: rawText,
    spoken_reply: reply,
    why_that_happened:
      moodNote ||
      (updatedTarget
        ? `Surgical delta patch applied to ${updatedTarget.label} (${updatedTarget.scale[0].toFixed(1)}×${updatedTarget.scale[1].toFixed(1)}×${updatedTarget.scale[2].toFixed(1)}m).`
        : 'Atmosphere lighting updated without altering geometry.'),
    emotion_detected: 'engaged',
    atmosphere_adaptation: applied.atmosphere.moodLabel,
    scene_title: scene.title,
    scene_summary: scene.summary,
    atmosphere: applied.atmosphere,
    follow_up_prompts: isHinglish
      ? ['Dimensions dikhao', 'Ek 10m steel truss add karo', 'Monsoon sky lagao']
      : ['Show 3D dimensions', 'Add a 10m steel truss', 'Try monsoon lighting'],
    sceneElements: applied.elements,
    sceneOps: ops,
    needs_clarification: false,
    highlighted_element_ids: updatedTarget ? [updatedTarget.id] : findMatch.matchedIds,
    highlight_query: updatedTarget
      ? updatedTarget.label
      : findMatch.matchedIds.length > 0
        ? findMatch.matchLabel
        : undefined,
    pipeline_trace: {
      understood_intent: updatedTarget
        ? `Modify "${updatedTarget.label}" (${updatedTarget.id})`
        : `Update lighting atmosphere to ${moodLabelMatched || applied.atmosphere.moodLabel}`,
      interpreted_plan: updatedTarget
        ? `Patch ${updatedTarget.id} via surgical sceneOps update`
        : 'Emit set_atmosphere delta without mutating geometry',
      confidence: 0.9,
      stage_status: 'executed',
    },
  };
}
