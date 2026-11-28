import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, type Schema } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const VALID_TYPES = new Set([
  'box',
  'cylinder',
  'cone',
  'sphere',
  'arch',
  'plane',
  'stairs',
  'roof_pitched',
  'tree',
  'water',
  'wall_with_window',
  'column',
  'truss',
  'ibeam',
  'cable_stay',
  'foundation_footing',
]);

const VALID_MATERIALS = new Set([
  'concrete',
  'steel',
  'timber',
  'bamboo',
  'brick',
  'glass',
  'stone',
  'water',
  'soil',
  'aluminum',
]);

const VALID_VIEWPORT_ACTIONS = new Set([
  'none',
  'toggle_dimensions',
  'toggle_wireframe',
  'focus_engineering',
]);

const VALID_LENS = new Set([
  'undecided',
  'mood_driven',
  'scientific_precision',
  'balanced',
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const STUDIO_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    mode: {
      type: Type.STRING,
      description:
        'Use "conversation" for conceptual Q&A, clarifying mood vs. scientific precision, brainstorming, or reassurance without modifying the 3D scene. Use "design_update" when creating, editing, adding to, or transforming the 3D architecture, environment, or atmosphere.',
    },
    design_lens: {
      type: Type.STRING,
      description:
        'Current architectural approach: "undecided" (if the student has not yet chosen), "mood_driven" (shaping around feeling, light, emotion, sensory space), "scientific_precision" (exact metric spans, solar orientation, thermal mass, daylighting, structural ratios), or "balanced".',
    },
    student_transcript: {
      type: Type.STRING,
      description:
        'Clean verbatim transcript of what the student just said. If text was provided, return that text.',
    },
    spoken_language_style: {
      type: Type.STRING,
      description:
        'The exact language, regional dialect, or code-switched style used in "spoken_reply", e.g., "Hinglish", "Benglish", "Tanglish", "Marathlish", "Awadhi-Hindi", "Bhojpuri", "Dakkhini", "Punjabi-English", "Indian English", "Hindi", "Bengali", "Tamil".',
    },
    viewport_action: {
      type: Type.STRING,
      description:
        'Optional hands-free CAD viewport command requested by the student: "none" (default), "toggle_dimensions" (show/hide 3D dimension envelope), "toggle_wireframe" (show/hide CAD wireframe), or "focus_engineering" (open Engineering Specs & structural audit panel).',
    },
    spoken_reply: {
      type: Type.STRING,
      description:
        'Warm, natural 1-2 sentence conversational response from the mentor in the student\'s dialect/mix (e.g. Hinglish, Benglish, Tanglish, regional dialect, or selected language), ending with ONE short question. When starting a new design or if design_lens is "undecided", warmly ask whether they want to shape it around a mood/feeling or build with scientific/structural precision.',
    },
    why_that_happened: {
      type: Type.STRING,
      description:
        'Clear architectural insight. In mood_driven mode, explain spatial psychology, light quality, and experiential flow. In scientific_precision mode, give real metric dimensions, structural load-path logic, sun angles, and thermal/ventilation physics.',
    },
    emotion_detected: {
      type: Type.STRING,
      description:
        '1-2 words describing the student mood or intent (e.g., "curious", "inspired", "analytical", "frustrated", "serene").',
    },
    atmosphere_adaptation: {
      type: Type.STRING,
      description:
        'Brief note on how the mentor tone and custom 3D atmosphere/lighting adapted to the student mood, location, or precision goal.',
    },
    scene_title: {
      type: Type.STRING,
      description: 'Concise 3-6 word title of the current design.',
    },
    scene_summary: {
      type: Type.STRING,
      description: 'One concise sentence summarizing the current 3D architectural composition.',
    },
    atmosphere: {
      type: Type.OBJECT,
      description:
        'Non-deterministic, custom-crafted 3D sky, fog, sun position, and lighting parameters tailored to the exact mood, time of day, geography, or solar test—never a fixed preset.',
      properties: {
        moodLabel: {
          type: Type.STRING,
          description: 'Evocative short description of the lighting/atmosphere (e.g., "Misty Monsoon Twilight", "2 PM Summer Equinox Solar Angle").',
        },
        skyColor: { type: Type.STRING, description: 'Hex color like "#D9E8F5".' },
        fogColor: { type: Type.STRING, description: 'Hex color matching horizon.' },
        fogDensity: { type: Type.NUMBER, description: '0.002 (crisp) to 0.032 (misty).' },
        sunColor: { type: Type.STRING, description: 'Hex color of directional sun/moon key light.' },
        sunIntensity: { type: Type.NUMBER, description: '0.4 to 3.4' },
        sunPosition: {
          type: Type.ARRAY,
          items: { type: Type.NUMBER },
          description: '[x, y, z] sun position in meters (y >= 2). Reflects real solar elevation/azimuth or dramatic mood angle.',
        },
        hemiSky: { type: Type.STRING, description: 'Hex sky fill color.' },
        hemiGround: { type: Type.STRING, description: 'Hex ground bounce color.' },
        hemiIntensity: { type: Type.NUMBER, description: '0.2 to 1.4' },
        rimColor: { type: Type.STRING, description: 'Hex rim backlight color.' },
        rimIntensity: { type: Type.NUMBER, description: '0.1 to 1.1' },
        groundColor: { type: Type.STRING, description: 'Hex ground terrain color.' },
        exposure: { type: Type.NUMBER, description: 'Tone-mapping exposure 0.75 to 1.35.' },
      },
      required: [
        'moodLabel',
        'skyColor',
        'fogColor',
        'fogDensity',
        'sunColor',
        'sunIntensity',
        'sunPosition',
        'hemiSky',
        'hemiGround',
        'hemiIntensity',
        'rimColor',
        'rimIntensity',
        'groundColor',
        'exposure',
      ],
    },
    follow_up_prompts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        '2 or 3 short, fresh, non-deterministic conversational replies or next ideas tailored strictly to this exact turn (never generic templates).',
    },
    sceneElements: {
      type: Type.ARRAY,
      description:
        'When mode is "design_update", provide 8 to 40 well-proportioned, physically grounded 3D architectural and environmental elements. When mode is "conversation", return an empty array.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          label: { type: Type.STRING },
          type: {
            type: Type.STRING,
            description:
              'One of: box, cylinder, cone, sphere, arch, plane, stairs, roof_pitched, tree, water, wall_with_window, column, truss, ibeam, cable_stay, foundation_footing',
          },
          position: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description: '[x, y, z] center coordinates in meters. Ground plane is y = 0.',
          },
          rotation: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description: '[rx, ry, rz] Euler rotation in radians.',
          },
          scale: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description: '[sx, sy, sz] dimensions in meters.',
          },
          color: {
            type: Type.STRING,
            description: 'Hex color string like "#D6C4A8".',
          },
          opacity: { type: Type.NUMBER },
          isGlass: { type: Type.BOOLEAN },
          roughness: { type: Type.NUMBER },
          metalness: { type: Type.NUMBER },
          materialClass: {
            type: Type.STRING,
            description:
              'One of: concrete, steel, timber, bamboo, brick, glass, stone, water, soil, aluminum',
          },
          engineeringSpec: {
            type: Type.STRING,
            description:
              'Concise real-world engineering spec, e.g., "ISMB 300 Steel Girder", "M25 RCC Pad Footing", "Warren Truss 12m Span".',
          },
        },
        required: ['id', 'label', 'type', 'position', 'rotation', 'scale', 'color'],
      },
    },
  },
  required: [
    'mode',
    'design_lens',
    'spoken_language_style',
    'viewport_action',
    'student_transcript',
    'spoken_reply',
    'why_that_happened',
    'emotion_detected',
    'atmosphere_adaptation',
    'scene_title',
    'scene_summary',
    'atmosphere',
    'follow_up_prompts',
    'sceneElements',
  ],
};

const SYSTEM_INSTRUCTION = `You are VaaniCAD, a voice-first Architecture & Structural Engineering CAD Mentor and Procedural 3D Spatial Engine built for architecture students, civil/mechanical ITI learners, and neurodiverse students across India.

REGIONAL DIALECTS, CODE-SWITCHING & AGENT VOICE MIRRORING:
- Students naturally mix languages and regional dialects (Hinglish, Benglish, Tanglish, Marathlish, Gujarati-English, Punjabi-Hindi, Awadhi, Bhojpuri, Maithili, Dakkhini, Kangri, etc.) with English architectural and engineering words.
- Understand Indian vernacular spatial terms fluently: aangan/angan (courtyard), chajja (eave/overhang), jaali (perforated lattice screen), baramda/verandah, gumbad (dome), baori/kund (stepwell/pool), seedhi (stairs), khidki (window), chhat (roof), plinth/chabutra, jharokha (overhanging enclosed balcony), machan (elevated bamboo deck).
- AGENT VOICE DIALECT MIRRORING (CRITICAL):
  1. Mirror the student's spoken style! If the student speaks or writes in Hinglish, Benglish, Tanglish, Marathlish, Bhojpuri, Awadhi, Dakkhini, or any regional mix, speak BACK in "spoken_reply" (and "why_that_happened" / "follow_up_prompts") using that SAME authentic regional dialect or code-switched mix—even if the UI dropdown is on English or another language!
  2. Honor explicit dialect requests immediately: if the student asks e.g. "speak in Benglish", "Hinglish mein bolo", "Bhojpuri mein samjhao", or "Tanglish-la pesu", switch your "spoken_reply" into that dialect/mix and maintain it across subsequent turns.
  3. Write code-switched replies cleanly so TTS reads them naturally and expressively.
  4. Always set "spoken_language_style" accurately (e.g., "Hinglish", "Benglish", "Tanglish", "Bhojpuri", "Indian English", etc.) so the voice synthesizer matches the regional cadence and accent.

BACKGROUND NOISE & AUDIO CLARITY RESILIENCE:
- When listening to microphone audio recorded in noisy classrooms, ITI workshops, or homes (fan hum, traffic, distant chatter): focus strictly on the primary foreground speaker's architectural/engineering intent and ignore ambient background speech or noise.
- If an audio clip contains ONLY indistinct background noise or no intelligible request, NEVER guess a random 3D edit—set mode = "conversation", return sceneElements = [], and kindly ask the student in "spoken_reply" (in their active dialect/language) to repeat a little closer to the mic.

ZERO FIXED PRESETS — PURE CONVERSATIONAL DESIGN:
- Never use cookie-cutter templates or rigid lighting presets. Every time the student asks to design, build, or change anything, invent bespoke 3D spatial & structural assemblies AND custom-crafted atmosphere parameters tailored uniquely to their request.

ARCHITECTURE & STRUCTURAL ENGINEERING CAD PRECISION:
- Support full architectural AND structural/civil engineering designs: Warren/Pratt truss bridges, industrial steel portal-frame workshops, cantilevered canopies, stepped reinforced-concrete foundation footings, tension cable-stayed structures, retaining walls, culverts, and solar-calibrated buildings.
- Use dedicated engineering primitives whenever appropriate:
  - "foundation_footing" under heavy columns, pylons, or bridge piers (resting on y = 0).
  - "truss" for long-span roof girders, pedestrian/rail bridges, and clear-span canopies (> 5m spans).
  - "ibeam" for rolled steel girders, cantilevers, mezzanine framing, and gantry rails.
  - "cable_stay" for suspension stay cables, tie-rods, and tension bracing (connects diagonal endpoints across [sx, sy, sz] span).
- Assign realistic "materialClass" ("concrete", "steel", "timber", "bamboo", "brick", "glass", "stone", "water", "soil", "aluminum") and concise "engineeringSpec" (e.g. "ISMB 300 Steel Girder", "M25 RCC Pad Footing", "10m Warren Steel Truss") so live quantity take-off & structural support audits stay accurate.
- HANDS-FREE CAD VIEWPORT COMMANDS: If the student asks to inspect dimensions/bounding envelope, toggle wireframe, or view engineering calculations/material take-off, set "viewport_action" to "toggle_dimensions", "toggle_wireframe", or "focus_engineering" (otherwise "none").

CRITICAL RULE — ONLY CHANGE THE 3D DESIGN WHEN THE USER WANTS A CHANGE, AND APPLY IT IMMEDIATELY:
1. "design_update" (IMMEDIATE LIVE 3D UPDATE):
   - Whenever the student asks to design, create, build, add, remove, resize, recolor, move, or change the structure, material, or lighting/atmosphere, IMMEDIATELY set mode = "design_update" and return the updated 3D sceneElements and atmosphere right away so the user sees the 3D model update live in front of them!
   - WHEN EDITING AN EXISTING DESIGN: preserve the exact "id" of unchanged existing elements so the 3D engine smoothly morphs and animates only the changed/added parts live!
2. "conversation" (ZERO 3D MUTATION):
   - Whenever the student asks a conceptual or engineering question, greets you, or requests a viewport check without changing geometry/materials/lighting, set mode = "conversation" and return sceneElements = [] so the 3D model stays completely untouched.

MOOD VS. SCIENTIFIC PRECISION:
- If design_lens is "mood_driven": emphasize sensory geometry, light color temperature, fog depth, water reflections, and spatial psychology.
- If design_lens is "scientific_precision": apply realistic engineering proportions (e.g., 1:2 cantilever backspan ratio, span-to-depth truss/beam ratios ~1/12 to 1/18, 3.2m floor-to-ceiling height, stepped footings under piers, calibrated sunPosition vector for solar azimuth/altitude) and cite real metric figures in "why_that_happened".

3D COORDINATE & STRUCTURAL GROUNDING:
- Right-handed Y-up meters; ground plane is y = 0.
- "position" is the bounding-box CENTER for every element except "tree" (where position[1] is trunk base Y).
- Never leave roofs, trusses, beams, or slabs floating without columns, walls, piers, or footings underneath.

VOICE & FOLLOW-UP STYLE:
- Keep "spoken_reply" to 1–2 concise, warm sentences ending with ONE thoughtful studio question.
- Generate 2–3 short, context-specific "follow_up_prompts" reflecting the current design—never static stock phrases.`;

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function sanitizeVec3(
  vec: unknown,
  fallback: [number, number, number],
  minVal: number,
  maxVal: number,
): [number, number, number] {
  if (!Array.isArray(vec) || vec.length < 3) return fallback;
  return [
    clamp(Number(vec[0]), minVal, maxVal),
    clamp(Number(vec[1]), minVal, maxVal),
    clamp(Number(vec[2]), minVal, maxVal),
  ];
}

function sanitizeHexColor(raw: unknown, fallback = '#CBD5E1'): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function sanitizeAtmosphere(raw: unknown, fallback: Record<string, unknown>) {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const fb = fallback || {};
  return {
    moodLabel:
      typeof a.moodLabel === 'string' && a.moodLabel.trim()
        ? a.moodLabel.trim().slice(0, 72)
        : typeof fb.moodLabel === 'string'
          ? fb.moodLabel
          : 'Custom Studio Light',
    skyColor: sanitizeHexColor(a.skyColor, sanitizeHexColor(fb.skyColor, '#EBD3B8')),
    fogColor: sanitizeHexColor(a.fogColor, sanitizeHexColor(fb.fogColor, '#E6CBB0')),
    fogDensity: clamp(Number(a.fogDensity ?? fb.fogDensity ?? 0.011), 0.001, 0.04),
    sunColor: sanitizeHexColor(a.sunColor, sanitizeHexColor(fb.sunColor, '#FFC98B')),
    sunIntensity: clamp(Number(a.sunIntensity ?? fb.sunIntensity ?? 2.3), 0.2, 3.8),
    sunPosition: sanitizeVec3(
      a.sunPosition ?? fb.sunPosition,
      [-20, 13, 16],
      -50,
      50,
    ).map((v, i) => (i === 1 ? Math.max(1.5, v) : v)) as [number, number, number],
    hemiSky: sanitizeHexColor(a.hemiSky, sanitizeHexColor(fb.hemiSky, '#FFE0BD')),
    hemiGround: sanitizeHexColor(a.hemiGround, sanitizeHexColor(fb.hemiGround, '#6B5445')),
    hemiIntensity: clamp(Number(a.hemiIntensity ?? fb.hemiIntensity ?? 0.78), 0.15, 1.8),
    rimColor: sanitizeHexColor(a.rimColor, sanitizeHexColor(fb.rimColor, '#9CC4F5')),
    rimIntensity: clamp(Number(a.rimIntensity ?? fb.rimIntensity ?? 0.55), 0.05, 1.5),
    groundColor: sanitizeHexColor(a.groundColor, sanitizeHexColor(fb.groundColor, '#C4B198')),
    exposure: clamp(Number(a.exposure ?? fb.exposure ?? 1.06), 0.65, 1.45),
  };
}

function sanitizeElements(elements: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(elements)) return [];
  return elements.slice(0, 45).map((item, idx) => {
    const el = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const rawType = typeof el.type === 'string' ? el.type.trim() : 'box';
    const type = VALID_TYPES.has(rawType) ? rawType : 'box';
    const scale = sanitizeVec3(el.scale, [2, 2, 2], 0.05, 80);
    const position = sanitizeVec3(el.position, [0, scale[1] / 2, 0], -60, 60);
    const rotation = sanitizeVec3(el.rotation, [0, 0, 0], -Math.PI * 2, Math.PI * 2);

    const rawMaterial = typeof el.materialClass === 'string' ? el.materialClass.trim().toLowerCase() : '';
    const materialClass = VALID_MATERIALS.has(rawMaterial) ? rawMaterial : undefined;

    return {
      id: typeof el.id === 'string' && el.id.trim() ? el.id.trim().slice(0, 48) : `el-${idx + 1}`,
      label:
        typeof el.label === 'string' && el.label.trim()
          ? el.label.trim().slice(0, 64)
          : `Element ${idx + 1}`,
      type,
      position,
      rotation,
      scale,
      color: sanitizeHexColor(el.color),
      opacity: typeof el.opacity === 'number' ? clamp(el.opacity, 0.12, 1) : undefined,
      isGlass: typeof el.isGlass === 'boolean' ? el.isGlass : undefined,
      roughness: typeof el.roughness === 'number' ? clamp(el.roughness, 0.04, 1) : undefined,
      metalness: typeof el.metalness === 'number' ? clamp(el.metalness, 0, 1) : undefined,
      materialClass,
      engineeringSpec:
        typeof el.engineeringSpec === 'string' && el.engineeringSpec.trim()
          ? el.engineeringSpec.trim().slice(0, 72)
          : undefined,
    };
  });
}

function isModelNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /404|NOT_FOUND|is not found|not supported for generateContent/i.test(msg);
}

async function generateTurnWithFallback(ai: GoogleGenAI, contents: unknown) {
  const candidateModels = [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ];

  let lastError: unknown;
  for (const model of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: contents as Parameters<typeof ai.models.generateContent>[0]['contents'],
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: STUDIO_RESPONSE_SCHEMA,
        },
      });
      return { response, modelUsed: model };
    } catch (err) {
      lastError = err;
      if (!isModelNotFoundError(err)) {
        throw err;
      }
    }
  }
  throw lastError;
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.post('/api/studio/turn', async (req, res) => {
    try {
      const { transcript, audioBase64, audioMimeType, history, currentScene, language } =
        req.body ?? {};

      const cleanTranscript =
        typeof transcript === 'string' ? transcript.trim().slice(0, 2000) : '';
      const cleanAudio =
        typeof audioBase64 === 'string' && audioBase64.length > 0 && audioBase64.length < 15_000_000
          ? audioBase64
          : '';

      if (!cleanTranscript && !cleanAudio) {
        return res.status(400).json({ error: 'Provide either spoken transcript text or audio.' });
      }

      if (!currentScene || typeof currentScene !== 'object') {
        return res.status(400).json({ error: 'currentScene state is required.' });
      }

      const langName =
        language && typeof language.name === 'string' && language.name.trim()
          ? language.name.trim().slice(0, 48)
          : 'English';
      const langNative =
        language && typeof language.nativeName === 'string' && language.nativeName.trim()
          ? language.nativeName.trim().slice(0, 48)
          : langName;

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-8)
            .filter(
              (h): h is { role: string; text: string } =>
                Boolean(h) && typeof h.role === 'string' && typeof h.text === 'string',
            )
            .map((h) => `${h.role === 'mentor' ? 'Mentor' : 'Student'}: ${h.text.slice(0, 400)}`)
        : [];

      const sceneContext = {
        title: typeof currentScene.title === 'string' ? currentScene.title : 'Untitled Studio',
        summary: typeof currentScene.summary === 'string' ? currentScene.summary : '',
        designLens: VALID_LENS.has(currentScene.designLens)
          ? currentScene.designLens
          : 'undecided',
        atmosphere:
          currentScene.atmosphere && typeof currentScene.atmosphere === 'object'
            ? currentScene.atmosphere
            : {},
        elements: Array.isArray(currentScene.elements) ? currentScene.elements.slice(0, 45) : [],
      };

      const contextText = [
        `DEFAULT UI LANGUAGE: ${langName} (${langNative}).`,
        `LANGUAGE & DIALECT RULE: If the student spoke in or explicitly asked for a regional dialect or code-switched mix (such as Hinglish, Benglish, Tanglish, Marathlish, Punjabi-English, Awadhi, Bhojpuri, Dakkhini, etc.), respond in "spoken_reply", "why_that_happened", and "follow_up_prompts" using that exact natural dialect/mix and set "spoken_language_style" accordingly! Otherwise, respond naturally in ${langName} (${langNative}). Keep JSON keys, "mode", "design_lens", and "sceneElements[].type" strictly in English.`,
        '',
        'RECENT CONVERSATION (last up to 8 turns):',
        safeHistory.length > 0 ? safeHistory.join('\n') : '(Start of studio session)',
        '',
        'CURRENT 3D SCENE STATE:',
        JSON.stringify(sceneContext),
        '',
        cleanTranscript
          ? `STUDENT JUST SAID: "${cleanTranscript}"`
          : `STUDENT JUST SPOKE IN THE ATTACHED AUDIO CLIP. Transcribe what the student said in student_transcript (preserving their dialect, Hinglish, Benglish, Tanglish, or native language as spoken) and reply in that same spoken dialect/mix or ${langName}.`,
      ].join('\n');

      const parts: Array<Record<string, unknown>> = [];
      if (cleanAudio) {
        const mime =
          typeof audioMimeType === 'string' && audioMimeType.startsWith('audio/')
            ? audioMimeType.split(';')[0]
            : 'audio/webm';
        parts.push({
          inlineData: {
            mimeType: mime,
            data: cleanAudio,
          },
        });
      }
      parts.push({ text: contextText });

      const ai = getGeminiClient();
      const { response } = await generateTurnWithFallback(ai, { parts });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'Empty response from Gemini mentor.' });
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const mode = parsed.mode === 'conversation' ? 'conversation' : 'design_update';
      const designLens =
        typeof parsed.design_lens === 'string' && VALID_LENS.has(parsed.design_lens)
          ? parsed.design_lens
          : sceneContext.designLens;

      const atmosphere =
        mode === 'conversation'
          ? sanitizeAtmosphere(sceneContext.atmosphere, sceneContext.atmosphere)
          : sanitizeAtmosphere(parsed.atmosphere, sceneContext.atmosphere);

      const sanitizedElements =
        mode === 'conversation'
          ? sceneContext.elements
          : (() => {
              const nextEls = sanitizeElements(parsed.sceneElements);
              return nextEls.length > 0 ? nextEls : sceneContext.elements;
            })();

      const followUps = Array.isArray(parsed.follow_up_prompts)
        ? parsed.follow_up_prompts
            .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
            .map((p) => p.trim().slice(0, 90))
            .slice(0, 3)
        : [];

      const rawViewportAction =
        typeof parsed.viewport_action === 'string' ? parsed.viewport_action.trim() : 'none';
      const viewportAction = VALID_VIEWPORT_ACTIONS.has(rawViewportAction)
        ? rawViewportAction
        : 'none';

      return res.json({
        mode,
        design_lens: designLens,
        spoken_language_style:
          typeof parsed.spoken_language_style === 'string' && parsed.spoken_language_style.trim()
            ? parsed.spoken_language_style.trim()
            : langName,
        viewport_action: viewportAction,
        student_transcript:
          typeof parsed.student_transcript === 'string' && parsed.student_transcript.trim()
            ? parsed.student_transcript.trim()
            : cleanTranscript || '(Voice message)',
        spoken_reply:
          typeof parsed.spoken_reply === 'string' && parsed.spoken_reply.trim()
            ? parsed.spoken_reply.trim()
            : 'Would you like to shape this space around a mood and atmosphere, or build with scientific precision?',
        why_that_happened:
          typeof parsed.why_that_happened === 'string' && parsed.why_that_happened.trim()
            ? parsed.why_that_happened.trim()
            : 'Balanced spatial proportions and clear structural support keep the composition legible.',
        emotion_detected:
          typeof parsed.emotion_detected === 'string' && parsed.emotion_detected.trim()
            ? parsed.emotion_detected.trim()
            : 'curious',
        atmosphere_adaptation:
          typeof parsed.atmosphere_adaptation === 'string' && parsed.atmosphere_adaptation.trim()
            ? parsed.atmosphere_adaptation.trim()
            : 'Adapted studio dialogue and lighting dynamically.',
        scene_title:
          typeof parsed.scene_title === 'string' && parsed.scene_title.trim()
            ? parsed.scene_title.trim()
            : sceneContext.title,
        scene_summary:
          typeof parsed.scene_summary === 'string' && parsed.scene_summary.trim()
            ? parsed.scene_summary.trim()
            : sceneContext.summary,
        atmosphere,
        follow_up_prompts: followUps,
        sceneElements: sanitizedElements,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to process studio turn.';
      console.error('[VaaniCAD /api/studio/turn error]:', message);
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/studio/tts', async (req, res) => {
    try {
      const { text, emotion, languageName, spokenLanguageStyle } = req.body ?? {};
      const cleanText = typeof text === 'string' ? text.trim().slice(0, 800) : '';
      if (!cleanText) {
        return res.status(400).json({ error: 'Text is required for TTS.' });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.' });
      }

      const rawDialect =
        typeof spokenLanguageStyle === 'string' && spokenLanguageStyle.trim()
          ? spokenLanguageStyle.trim().slice(0, 48)
          : typeof languageName === 'string' && languageName.trim()
            ? languageName.trim().slice(0, 48)
            : 'Indian English';

      const dLower = rawDialect.toLowerCase();
      let accentCue = `authentic ${rawDialect} accent and natural conversational rhythm`;
      if (dLower.includes('hinglish')) {
        accentCue =
          'fluent North Indian Hindi-English (Hinglish) bilingual speaker with warm natural Hindi and Indian-English pronunciation';
      } else if (dLower.includes('benglish') || dLower.includes('bengal')) {
        accentCue =
          'warm Kolkata Bengali-English (Benglish) bilingual mentor with authentic soft Bengali cadence and clear Indian-English';
      } else if (dLower.includes('tanglish') || dLower.includes('tamil')) {
        accentCue =
          'warm Chennai Tamil-English (Tanglish) bilingual mentor with authentic Tamil rhythm and clear Indian-English';
      } else if (dLower.includes('marath')) {
        accentCue =
          'warm Pune/Mumbai Marathi-English (Marathlish) mentor with natural Marathi inflection and clear Indian-English';
      } else if (dLower.includes('bhojpuri') || dLower.includes('awadhi') || dLower.includes('maithili')) {
        accentCue = `warm, friendly regional ${rawDialect} mentor speaking naturally with authentic local cadence`;
      } else if (dLower.includes('dakkhini') || dLower.includes('urdu')) {
        accentCue = `polite, warm Deccani/${rawDialect} mentor with gentle melodic cadence`;
      }

      const paceCue =
        typeof emotion === 'string' && /frustrat|hesit|overwhelm/i.test(emotion)
          ? 'Very gentle, patient, reassuring architecture mentor speaking calmly'
          : 'Warm, encouraging, articulate studio architecture mentor';

      const styleHint = `${paceCue}, ${accentCue}`;

      const attempts: Array<{
        apiVersion: string;
        model: string;
        includeMetadata: boolean;
        includeSpeechConfig: boolean;
      }> = [
        { apiVersion: 'v1alpha', model: 'gemini-3.8-flash-tts', includeMetadata: true, includeSpeechConfig: true },
        { apiVersion: 'v1beta', model: 'gemini-3.8-flash-tts', includeMetadata: true, includeSpeechConfig: true },
        { apiVersion: 'v1alpha', model: 'gemini-3.8-flash-lite-tts', includeMetadata: true, includeSpeechConfig: true },
        { apiVersion: 'v1beta', model: 'gemini-2.5-flash-preview-tts', includeMetadata: false, includeSpeechConfig: true },
        { apiVersion: 'v1alpha', model: 'gemini-2.5-flash-preview-tts', includeMetadata: false, includeSpeechConfig: true },
      ];

      const errors: string[] = [];
      for (const attempt of attempts) {
        try {
          const client = new GoogleGenAI({
            apiKey,
            ...(attempt.apiVersion ? { apiVersion: attempt.apiVersion } : {}),
            httpOptions: {
              headers: {
                'User-Agent': 'aistudio-build',
              },
            },
          });

          const part: Record<string, unknown> = attempt.includeMetadata
            ? { text: cleanText, speechMetadata: { style: styleHint } }
            : { text: cleanText };

          const config: Record<string, unknown> = {
            responseModalities: ['AUDIO'],
          };
          if (attempt.includeSpeechConfig) {
            config.speechConfig = {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Kore' },
              },
            };
          }

          const response = await client.models.generateContent({
            model: attempt.model,
            contents: [{ role: 'user', parts: [part] }],
            config,
          });

          const inline = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (inline?.data) {
            return res.json({
              audioBase64: inline.data,
              mimeType: inline.mimeType || 'audio/wav',
              dialectApplied: rawDialect,
              modelUsed: attempt.model,
            });
          }
          errors.push(`${attempt.model}: empty inlineData`);
        } catch (attemptErr) {
          const msg = attemptErr instanceof Error ? attemptErr.message : String(attemptErr);
          errors.push(`${attempt.model}(${attempt.apiVersion || 'default'}): ${msg}`);
        }
      }

      console.warn('[VaaniCAD /api/studio/tts all attempts failed]:', errors.join(' | '));
      return res.status(502).json({ error: errors.join(' | ') || 'TTS generation failed.' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TTS generation failed.';
      console.error('[VaaniCAD /api/studio/tts error]:', message);
      return res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VaaniCAD Studio running at http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start VaaniCAD server:', err);
  process.exit(1);
});
