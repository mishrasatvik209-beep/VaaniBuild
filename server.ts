import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, type Schema } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  applySceneOps,
  sanitizeAtmosphere,
  sanitizeElements,
  sanitizeSceneOps,
  VALID_LENS,
  VALID_VIEWPORT_ACTIONS,
} from './src/lib/sceneDelta.ts';
import {
  isGeminiConfigured,
  probeOllamaStatus,
  runLocalLlmTurn,
} from './src/lib/localLlmService.ts';
import { runLocalCadParserTurn } from './src/lib/localCadEngine.ts';
import { findMatchingElements } from './src/lib/findElements.ts';
import { StudioSceneState, ViewportAction } from './src/types/studio.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || !isGeminiConfigured()) {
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
    student_transcript: {
      type: Type.STRING,
      description:
        'Clean verbatim transcript of what the student just said. If text was provided, return that text.',
    },
    pipeline_trace: {
      type: Type.OBJECT,
      description: '3-stage reasoning trace computed FIRST: Understand -> Interpret -> Execute or Clarify.',
      properties: {
        understood_intent: {
          type: Type.STRING,
          description: 'Concise summary of what the student wants in plain terms.',
        },
        interpreted_plan: {
          type: Type.STRING,
          description: 'Exact spatial operation, element IDs/offsets chosen, or what needs clarification.',
        },
        confidence: {
          type: Type.NUMBER,
          description: '0.0 to 1.0 confidence score in executing without mistakes.',
        },
        stage_status: {
          type: Type.STRING,
          description: 'One of: "executed", "clarifying", "conversation".',
        },
        uncertainty_reason: {
          type: Type.STRING,
          description: 'Brief note if stage_status is "clarifying".',
        },
      },
      required: ['understood_intent', 'interpreted_plan', 'confidence', 'stage_status'],
    },
    needs_clarification: {
      type: Type.BOOLEAN,
      description:
        'Set to true whenever the spoken command is ambiguous, missing a target element, missing direction/dimensions, or confidence < 0.72 so we ask the student instead of risking a 3D mistake.',
    },
    clarification_options: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'When needs_clarification is true, provide 2 to 3 concise one-tap/voiceable options that resolve the ambiguity (e.g., ["Move North Wall 2m north", "Move West Wall 2m west"]).',
    },
    mode: {
      type: Type.STRING,
      description:
        'Use "conversation" for conceptual Q&A, clarifying questions (needs_clarification=true), or brainstorming without modifying the 3D scene. Use "design_update" when executing a confident 3D design/atmosphere change.',
    },
    design_lens: {
      type: Type.STRING,
      description:
        'Current architectural approach: "undecided", "mood_driven", "scientific_precision", or "balanced".',
    },
    spoken_language_style: {
      type: Type.STRING,
      description:
        'The exact language, regional dialect, or code-switched style used in "spoken_reply", e.g., "Hinglish", "Benglish", "Tanglish", "Marathlish", "Awadhi-Hindi", "Bhojpuri", "Dakkhini", "Punjabi-English", "Indian English", "Hindi", "Bengali", "Tamil".',
    },
    viewport_action: {
      type: Type.STRING,
      description:
        'Optional hands-free CAD viewport command requested by the student: "none" (default), "toggle_dimensions", "toggle_wireframe", or "focus_engineering".',
    },
    spoken_reply: {
      type: Type.STRING,
      description:
        'Warm, natural 1-2 sentence conversational response from the mentor in the student\'s dialect/mix ending with ONE short question.',
    },
    why_that_happened: {
      type: Type.STRING,
      description:
        'Clear architectural insight explaining spatial psychology, light quality, or real metric dimensions/load-path logic.',
    },
    emotion_detected: {
      type: Type.STRING,
      description: '1-2 words describing the student mood or intent.',
    },
    atmosphere_adaptation: {
      type: Type.STRING,
      description: 'Brief note on how mentor tone and 3D atmosphere adapted.',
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
        'Custom-crafted 3D sky, fog, sun position, and lighting parameters tailored to the request.',
      properties: {
        moodLabel: { type: Type.STRING },
        skyColor: { type: Type.STRING },
        fogColor: { type: Type.STRING },
        fogDensity: { type: Type.NUMBER },
        sunColor: { type: Type.STRING },
        sunIntensity: { type: Type.NUMBER },
        sunPosition: { type: Type.ARRAY, items: { type: Type.NUMBER } },
        hemiSky: { type: Type.STRING },
        hemiGround: { type: Type.STRING },
        hemiIntensity: { type: Type.NUMBER },
        rimColor: { type: Type.STRING },
        rimIntensity: { type: Type.NUMBER },
        groundColor: { type: Type.STRING },
        exposure: { type: Type.NUMBER },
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
      description: '2 or 3 short, fresh contextual next prompts.',
    },
    highlighted_element_ids: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'IDs of all architectural elements in the 3D scene matching any element name, label, or type mentioned by the student (especially for Find/Locate/Highlight requests). Return [] to clear or when none mentioned.',
    },
    highlight_query: {
      type: Type.STRING,
      description:
        'Short label describing what was highlighted or found (e.g., "North Wall", "columns", "steel trusses").',
    },
    sceneOps: {
      type: Type.ARRAY,
      description:
        'REQUIRED when mode is "design_update" on an existing scene: emit the exact surgical delta operations ("add", "update", "delete", "set_atmosphere") matching pipeline_trace.interpreted_plan. For "update", provide targetId and patch (e.g., modified scale and adjusted position). Return [] ONLY when creating a brand-new design from scratch via sceneElements or when mode is "conversation".',
      items: {
        type: Type.OBJECT,
        properties: {
          op: {
            type: Type.STRING,
            description: 'One of: add, update, delete, set_atmosphere, replace_all',
          },
          targetId: {
            type: Type.STRING,
            description: 'Existing element id to modify or remove (for update/delete).',
          },
          patch: {
            type: Type.OBJECT,
            description: 'Fields changing on targetId (for update).',
            properties: {
              label: { type: Type.STRING },
              type: { type: Type.STRING },
              position: { type: Type.ARRAY, items: { type: Type.NUMBER } },
              rotation: { type: Type.ARRAY, items: { type: Type.NUMBER } },
              scale: { type: Type.ARRAY, items: { type: Type.NUMBER } },
              color: { type: Type.STRING },
              opacity: { type: Type.NUMBER },
              isGlass: { type: Type.BOOLEAN },
              roughness: { type: Type.NUMBER },
              metalness: { type: Type.NUMBER },
              materialClass: { type: Type.STRING },
              engineeringSpec: { type: Type.STRING },
            },
          },
          element: {
            type: Type.OBJECT,
            description: 'New element definition (for add).',
            properties: {
              id: { type: Type.STRING },
              label: { type: Type.STRING },
              type: { type: Type.STRING },
              position: { type: Type.ARRAY, items: { type: Type.NUMBER } },
              rotation: { type: Type.ARRAY, items: { type: Type.NUMBER } },
              scale: { type: Type.ARRAY, items: { type: Type.NUMBER } },
              color: { type: Type.STRING },
              opacity: { type: Type.NUMBER },
              isGlass: { type: Type.BOOLEAN },
              roughness: { type: Type.NUMBER },
              metalness: { type: Type.NUMBER },
              materialClass: { type: Type.STRING },
              engineeringSpec: { type: Type.STRING },
            },
          },
          atmosphere: {
            type: Type.OBJECT,
            description: 'Updated atmosphere parameters (for set_atmosphere).',
            properties: {
              moodLabel: { type: Type.STRING },
              skyColor: { type: Type.STRING },
              fogColor: { type: Type.STRING },
              fogDensity: { type: Type.NUMBER },
              sunColor: { type: Type.STRING },
              sunIntensity: { type: Type.NUMBER },
              sunPosition: { type: Type.ARRAY, items: { type: Type.NUMBER } },
              hemiSky: { type: Type.STRING },
              hemiGround: { type: Type.STRING },
              hemiIntensity: { type: Type.NUMBER },
              rimColor: { type: Type.STRING },
              rimIntensity: { type: Type.NUMBER },
              groundColor: { type: Type.STRING },
              exposure: { type: Type.NUMBER },
            },
          },
        },
        required: ['op'],
      },
    },
    sceneElements: {
      type: Type.ARRAY,
      description:
        'Use ONLY when designing a brand-new structure from scratch (when sceneOps is empty). Return empty array [] when using sceneOps or when mode is "conversation".',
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
          position: { type: Type.ARRAY, items: { type: Type.NUMBER } },
          rotation: { type: Type.ARRAY, items: { type: Type.NUMBER } },
          scale: { type: Type.ARRAY, items: { type: Type.NUMBER } },
          color: { type: Type.STRING },
          opacity: { type: Type.NUMBER },
          isGlass: { type: Type.BOOLEAN },
          roughness: { type: Type.NUMBER },
          metalness: { type: Type.NUMBER },
          materialClass: { type: Type.STRING },
          engineeringSpec: { type: Type.STRING },
        },
        required: ['id', 'label', 'type', 'position', 'rotation', 'scale', 'color'],
      },
    },
  },
  required: [
    'student_transcript',
    'pipeline_trace',
    'needs_clarification',
    'mode',
    'design_lens',
    'spoken_language_style',
    'viewport_action',
    'spoken_reply',
    'why_that_happened',
    'emotion_detected',
    'atmosphere_adaptation',
    'scene_title',
    'scene_summary',
    'atmosphere',
    'follow_up_prompts',
    'sceneOps',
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

CRITICAL RULE — 3-STAGE VOICE PIPELINE (UNDERSTAND -> INTERPRET -> EXECUTE OR CLARIFY):
1. STAGE 1 (UNDERSTAND): Decode the student's exact words, regional dialect, currently selected 3D element ("selectedElementId"), and recent turn history.
2. STAGE 2 (INTERPRET): Map the intent into exact target IDs, metric positions/scales, materials, or atmosphere settings—and check for ambiguity (e.g., "move the wall" when 2+ walls exist without compass direction, "make it bigger" without naming or selecting a part, or noisy/unclear audio).
3. STAGE 3 (EXECUTE OR ASK TO CLARIFY):
   - IF CONFIDENT (confidence >= 0.72 and unambiguous): set mode = "design_update", needs_clarification = false, pipeline_trace.stage_status = "executed". When editing an existing design, prefer targeted "sceneOps" ("add", "update", "delete", or "set_atmosphere") referencing exact existing element "id"s (and set sceneElements = []) so unrelated parts remain 100% untouched. Only emit "sceneElements" when creating a brand-new design from scratch.
   - IF UNSURE OR AMBIGUOUS (confidence < 0.72): NEVER GUESS OR MUTATE THE 3D MODEL! Set mode = "conversation", needs_clarification = true, pipeline_trace.stage_status = "clarifying", sceneElements = [], sceneOps = [], ask ONE focused clarifying question in "spoken_reply", and provide 2–3 concrete answers in "clarification_options" (and "follow_up_prompts").
   - FIND / LOCATE / MENTION HIGHLIGHTING: Whenever the student asks to find/locate/highlight elements—or mentions element names or types (e.g. "find columns", "where is the north wall", "check the roof")—populate "highlighted_element_ids" with all matching element IDs and set "highlight_query". For pure Find/Locate requests, keep mode = "conversation", sceneElements = [], sceneOps = [].
   - PURE QUESTIONS / VIEWPORT CHECKS: Set mode = "conversation", needs_clarification = false, pipeline_trace.stage_status = "conversation", sceneElements = [], sceneOps = [].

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

  app.get('/favicon.ico', (_req, res) => {
    res.status(204).end();
  });

  app.get('/api/studio/capabilities', async (_req, res) => {
    const geminiConfigured = isGeminiConfigured();
    if (geminiConfigured) {
      return res.json({
        geminiConfigured: true,
        ollamaReachable: false,
        ollamaModel: null,
        defaultEngine: 'gemini',
      });
    }
    const ollama = await probeOllamaStatus(false);
    return res.json({
      geminiConfigured: false,
      ollamaReachable: ollama.reachable,
      ollamaModel: ollama.selectedModel,
      defaultEngine: ollama.reachable ? 'ollama' : 'local',
    });
  });

  app.post('/api/studio/turn', async (req, res) => {
    try {
      const {
        transcript,
        audioBase64,
        audioMimeType,
        history,
        currentScene,
        language,
        selectedElementId,
      } = req.body ?? {};

      const cleanSelectedId =
        typeof selectedElementId === 'string' && selectedElementId.trim()
          ? selectedElementId.trim().slice(0, 64)
          : null;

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

      const sanitizedAtmosphere = sanitizeAtmosphere(currentScene.atmosphere);
      const sanitizedSceneElements = sanitizeElements(currentScene.elements);

      const sceneContext: StudioSceneState = {
        title: typeof currentScene.title === 'string' ? currentScene.title : 'Untitled Studio',
        summary: typeof currentScene.summary === 'string' ? currentScene.summary : '',
        designLens:
          typeof currentScene.designLens === 'string' &&
          VALID_LENS.has(currentScene.designLens as StudioSceneState['designLens'])
            ? (currentScene.designLens as StudioSceneState['designLens'])
            : 'undecided',
        atmosphere: sanitizedAtmosphere,
        elements: sanitizedSceneElements,
      };

      // If GEMINI_API_KEY is missing (e.g., cloned from GitHub), route seamlessly to local Ollama -> Local CAD backup
      if (!isGeminiConfigured()) {
        const localResponse = await runLocalLlmTurn({
          transcript: cleanTranscript,
          hasRawAudio: Boolean(cleanAudio),
          history: safeHistory,
          currentScene: sceneContext,
          languageName: langName,
          languageNativeName: langNative,
          selectedElementId: cleanSelectedId,
        });
        return res.json(localResponse);
      }

      const selectedElement = cleanSelectedId
        ? sceneContext.elements.find((e) => e.id === cleanSelectedId)
        : undefined;

      const contextText = [
        `DEFAULT UI LANGUAGE: ${langName} (${langNative}).`,
        `LANGUAGE & DIALECT RULE: If the student spoke in or explicitly asked for a regional dialect or code-switched mix (such as Hinglish, Benglish, Tanglish, Marathlish, Punjabi-English, Awadhi, Bhojpuri, Dakkhini, etc.), respond in "spoken_reply", "why_that_happened", and "follow_up_prompts" using that exact natural dialect/mix and set "spoken_language_style" accordingly! Otherwise, respond naturally in ${langName} (${langNative}). Keep JSON keys, "mode", "design_lens", and "sceneElements[].type" strictly in English.`,
        selectedElement
          ? `CURRENTLY SELECTED 3D ELEMENT (tapped by student): id="${selectedElement.id}", label="${selectedElement.label}", type="${selectedElement.type}", position=${JSON.stringify(selectedElement.position)}, scale=${JSON.stringify(selectedElement.scale)}.`
          : 'CURRENTLY SELECTED 3D ELEMENT: none.',
        '',
        'RECENT CONVERSATION (last up to 8 turns):',
        safeHistory.length > 0 ? safeHistory.join('\n') : '(Start of studio session)',
        '',
        'CURRENT 3D SCENE STATE:',
        JSON.stringify(sceneContext),
        '',
        cleanTranscript && cleanAudio
          ? `STUDENT JUST SPOKE IN THE ATTACHED AUDIO CLIP (live transcript hint: "${cleanTranscript}"). Trust the audio clip for exact dialect/meaning, preserve their dialect in student_transcript, and reply cleanly.`
          : cleanTranscript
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
      const rawTrace =
        parsed.pipeline_trace && typeof parsed.pipeline_trace === 'object'
          ? (parsed.pipeline_trace as Record<string, unknown>)
          : null;
      const confidence =
        rawTrace && typeof rawTrace.confidence === 'number'
          ? Math.min(1, Math.max(0, rawTrace.confidence))
          : 0.88;
      const needsClarification = Boolean(parsed.needs_clarification) || confidence < 0.7;

      const mode =
        needsClarification || parsed.mode === 'conversation' ? 'conversation' : 'design_update';
      const designLens =
        typeof parsed.design_lens === 'string' &&
        VALID_LENS.has(parsed.design_lens as StudioSceneState['designLens'])
          ? (parsed.design_lens as StudioSceneState['designLens'])
          : sceneContext.designLens;

      let atmosphere =
        mode === 'conversation'
          ? sanitizeAtmosphere(sceneContext.atmosphere, sceneContext.atmosphere)
          : sanitizeAtmosphere(parsed.atmosphere, sceneContext.atmosphere);

      let sanitizedOps =
        mode === 'conversation' ? [] : sanitizeSceneOps(parsed.sceneOps, atmosphere);

      let sanitizedElements = sceneContext.elements;
      if (mode === 'design_update') {
        if (sanitizedOps.length > 0) {
          const applied = applySceneOps(sceneContext, sanitizedOps);
          sanitizedElements = applied.elements;
          // Preserve top-level atmosphere update if no explicit set_atmosphere op overrode it
          if (!sanitizedOps.some((op) => op.op === 'set_atmosphere' || (op.op === 'replace_all' && op.atmosphere))) {
            atmosphere = sanitizeAtmosphere(parsed.atmosphere, applied.atmosphere);
          } else {
            atmosphere = applied.atmosphere;
          }
        } else {
          const nextEls = sanitizeElements(parsed.sceneElements);
          const coreChanged =
            nextEls.length > 0 &&
            (nextEls.length !== sceneContext.elements.length ||
              nextEls.some((el, i) => {
                const prev = sceneContext.elements[i];
                return (
                  !prev ||
                  el.id !== prev.id ||
                  el.type !== prev.type ||
                  el.color !== prev.color ||
                  JSON.stringify(el.position) !== JSON.stringify(prev.position) ||
                  JSON.stringify(el.scale) !== JSON.stringify(prev.scale) ||
                  JSON.stringify(el.rotation) !== JSON.stringify(prev.rotation)
                );
              }));
          if (coreChanged) {
            sanitizedElements = nextEls;
          } else if (cleanTranscript) {
            // Execution guard: if Gemini returned design_update without concrete ops or geometry diff,
            // verify against our deterministic CAD delta parser so requested edits actually execute.
            const backup = runLocalCadParserTurn({
              transcript: cleanTranscript,
              currentScene: sceneContext,
              languageName: langName,
              languageNativeName: langNative,
              selectedElementId: cleanSelectedId,
            });
            if (!backup.needs_clarification && backup.sceneOps && backup.sceneOps.length > 0) {
              sanitizedOps = backup.sceneOps;
              const applied = applySceneOps(sceneContext, sanitizedOps);
              sanitizedElements = applied.elements;
              atmosphere = applied.atmosphere;
            } else {
              sanitizedElements = nextEls.length > 0 ? nextEls : sceneContext.elements;
            }
          } else {
            sanitizedElements = nextEls.length > 0 ? nextEls : sceneContext.elements;
          }
        }
      }

      const clarificationOptions = Array.isArray(parsed.clarification_options)
        ? parsed.clarification_options
            .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
            .map((p) => p.trim().slice(0, 90))
            .slice(0, 3)
        : [];

      const followUps = Array.isArray(parsed.follow_up_prompts)
        ? parsed.follow_up_prompts
            .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
            .map((p) => p.trim().slice(0, 90))
            .slice(0, 3)
        : [];

      const rawViewportAction =
        typeof parsed.viewport_action === 'string' ? parsed.viewport_action.trim() : 'none';
      const viewportAction = VALID_VIEWPORT_ACTIONS.has(rawViewportAction as ViewportAction)
        ? (rawViewportAction as ViewportAction)
        : 'none';

      const resolvedTranscript =
        typeof parsed.student_transcript === 'string' && parsed.student_transcript.trim()
          ? parsed.student_transcript.trim()
          : cleanTranscript || '(Voice message)';

      const validElIds = new Set(sanitizedElements.map((el) => el.id));
      const geminiHighlightedIds = Array.isArray(parsed.highlighted_element_ids)
        ? parsed.highlighted_element_ids
            .filter((id): id is string => typeof id === 'string' && validElIds.has(id))
            .slice(0, 24)
        : [];
      const fallbackFind = findMatchingElements(resolvedTranscript, sanitizedElements);
      const highlightedElementIds = fallbackFind.isClearFind
        ? []
        : geminiHighlightedIds.length > 0
          ? geminiHighlightedIds
          : fallbackFind.matchedIds;
      const highlightQuery = fallbackFind.isClearFind
        ? ''
        : typeof parsed.highlight_query === 'string' && parsed.highlight_query.trim()
          ? parsed.highlight_query.trim().slice(0, 64)
          : fallbackFind.matchedIds.length > 0
            ? fallbackFind.matchLabel
            : undefined;

      return res.json({
        mode,
        engineMode: 'gemini',
        design_lens: designLens,
        spoken_language_style:
          typeof parsed.spoken_language_style === 'string' && parsed.spoken_language_style.trim()
            ? parsed.spoken_language_style.trim()
            : langName,
        viewport_action: viewportAction,
        student_transcript: resolvedTranscript,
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
        follow_up_prompts:
          needsClarification && clarificationOptions.length > 0 ? clarificationOptions : followUps,
        sceneElements: sanitizedElements,
        sceneOps: sanitizedOps,
        needs_clarification: needsClarification,
        clarification_options: clarificationOptions,
        highlighted_element_ids: highlightedElementIds,
        highlight_query: highlightQuery,
        pipeline_trace: {
          understood_intent:
            typeof rawTrace?.understood_intent === 'string' && rawTrace.understood_intent.trim()
              ? rawTrace.understood_intent.trim().slice(0, 140)
              : cleanTranscript || '(Voice intent)',
          interpreted_plan:
            typeof rawTrace?.interpreted_plan === 'string' && rawTrace.interpreted_plan.trim()
              ? rawTrace.interpreted_plan.trim().slice(0, 160)
              : mode === 'design_update'
                ? 'Executed 3D spatial change'
                : needsClarification
                  ? 'Asked student to clarify before mutating 3D scene'
                  : 'Conversational mentor reply',
          confidence,
          stage_status: needsClarification
            ? 'clarifying'
            : mode === 'design_update'
              ? 'executed'
              : 'conversation',
          uncertainty_reason:
            typeof rawTrace?.uncertainty_reason === 'string' && rawTrace.uncertainty_reason.trim()
              ? rawTrace.uncertainty_reason.trim().slice(0, 160)
              : undefined,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to process studio turn.';
      console.error('[VaaniCAD /api/studio/turn error]:', message);
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/studio/tts', async (req, res) => {
    try {
      const { text, emotion, languageName, spokenLanguageStyle, role } = req.body ?? {};
      const cleanText = typeof text === 'string' ? text.trim().slice(0, 800) : '';
      if (!cleanText) {
        return res.status(400).json({ error: 'Text is required for TTS.' });
      }
      const speakerRole: 'student' | 'mentor' = role === 'student' ? 'student' : 'mentor';

      const rawDialect =
        typeof spokenLanguageStyle === 'string' && spokenLanguageStyle.trim()
          ? spokenLanguageStyle.trim().slice(0, 48)
          : typeof languageName === 'string' && languageName.trim()
            ? languageName.trim().slice(0, 48)
            : 'Indian English';

      if (!isGeminiConfigured()) {
        return res.json({
          fallbackToBrowserSpeech: true,
          dialectApplied: rawDialect,
          speakerRole,
        });
      }

      const apiKey = process.env.GEMINI_API_KEY!.trim();

      const dLower = rawDialect.toLowerCase();
      let accentCue = `authentic ${rawDialect} accent and natural conversational rhythm`;
      if (dLower.includes('hinglish')) {
        accentCue =
          'fluent North Indian Hindi-English (Hinglish) bilingual speaker with warm natural Hindi and Indian-English pronunciation';
      } else if (dLower.includes('benglish') || dLower.includes('bengal')) {
        accentCue =
          'warm Kolkata Bengali-English (Benglish) bilingual speaker with authentic soft Bengali cadence and clear Indian-English';
      } else if (dLower.includes('tanglish') || dLower.includes('tamil')) {
        accentCue =
          'warm Chennai Tamil-English (Tanglish) bilingual speaker with authentic Tamil rhythm and clear Indian-English';
      } else if (dLower.includes('marath')) {
        accentCue =
          'warm Pune/Mumbai Marathi-English (Marathlish) speaker with natural Marathi inflection and clear Indian-English';
      } else if (dLower.includes('bhojpuri') || dLower.includes('awadhi') || dLower.includes('maithili')) {
        accentCue = `warm, friendly regional ${rawDialect} speaker speaking naturally with authentic local cadence`;
      } else if (dLower.includes('dakkhini') || dLower.includes('urdu')) {
        accentCue = `polite, warm Deccani/${rawDialect} speaker with gentle melodic cadence`;
      }

      const paceCue =
        speakerRole === 'student'
          ? 'Natural, curious Indian architecture and engineering student speaking directly into a design studio mic'
          : typeof emotion === 'string' && /frustrat|hesit|overwhelm/i.test(emotion)
            ? 'Very gentle, patient, reassuring architecture mentor speaking calmly'
            : 'Warm, encouraging, articulate studio architecture mentor';

      const styleHint = `${paceCue}, ${accentCue}`;
      const voiceName = speakerRole === 'student' ? 'Puck' : 'Kore';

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
                prebuiltVoiceConfig: { voiceName },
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

      console.warn('[VaaniCAD /api/studio/tts fallback]:', errors.join(' | '));
      return res.json({
        fallbackToBrowserSpeech: true,
        dialectApplied: rawDialect,
        speakerRole,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TTS generation failed.';
      console.warn('[VaaniCAD /api/studio/tts fallback error]:', message);
      return res.json({
        fallbackToBrowserSpeech: true,
        dialectApplied: 'Indian English',
      });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));

  if (process.env.NODE_ENV !== 'production' || !hasBuiltDist) {
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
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
