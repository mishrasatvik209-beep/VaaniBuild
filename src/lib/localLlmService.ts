import {
  DesignLens,
  MentorApiResponse,
  SceneOp,
  StudioSceneState,
  ViewportAction,
} from '../types/studio';
import {
  applySceneOps,
  sanitizeAtmosphere,
  sanitizeElements,
  sanitizeSceneOps,
  VALID_LENS,
  VALID_VIEWPORT_ACTIONS,
} from './sceneDelta';
import { runLocalCadParserTurn } from './localCadEngine';
import { findMatchingElements } from './findElements';

export interface OllamaProbeStatus {
  reachable: boolean;
  baseUrl: string;
  models: string[];
  selectedModel: string | null;
}

export interface LocalLlmTurnInput {
  transcript: string;
  hasRawAudio?: boolean;
  history: string[];
  currentScene: StudioSceneState;
  languageName: string;
  languageNativeName: string;
  selectedElementId?: string | null;
}

const DEFAULT_OLLAMA_URL = 'http://127.0.0.1:11434';
const PREFERRED_OLLAMA_PATTERNS = [
  /qwen2\.5/i,
  /llama3\.2/i,
  /llama3\.1/i,
  /llama3/i,
  /mistral/i,
  /gemma2/i,
  /deepseek/i,
];

let cachedProbe: { expiresAt: number; status: OllamaProbeStatus } | null = null;

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return false;
  if (key === 'MY_GEMINI_API_KEY' || key.startsWith('YOUR_')) return false;
  return true;
}

export function getValidatedOllamaBaseUrl(): string {
  const raw = (process.env.OLLAMA_BASE_URL || DEFAULT_OLLAMA_URL).trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return DEFAULT_OLLAMA_URL;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return DEFAULT_OLLAMA_URL;
  }
}

function pickBestOllamaModel(models: string[]): string | null {
  const configured = process.env.OLLAMA_MODEL?.trim();
  if (configured) {
    if (models.length === 0) return configured;
    const exact = models.find((m) => m === configured || m.startsWith(`${configured}:`));
    return exact || configured;
  }
  if (models.length === 0) return null;
  for (const pat of PREFERRED_OLLAMA_PATTERNS) {
    const match = models.find((m) => pat.test(m));
    if (match) return match;
  }
  return models[0];
}

export async function probeOllamaStatus(forceRefresh = false): Promise<OllamaProbeStatus> {
  const now = Date.now();
  if (!forceRefresh && cachedProbe && cachedProbe.expiresAt > now) {
    return cachedProbe.status;
  }

  const baseUrl = getValidatedOllamaBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(1100),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    const models = Array.isArray(data.models)
      ? data.models
          .map((m) => (typeof m?.name === 'string' ? m.name.trim() : ''))
          .filter(Boolean)
      : [];
    const selectedModel = pickBestOllamaModel(models);
    const status: OllamaProbeStatus = {
      reachable: Boolean(selectedModel),
      baseUrl,
      models,
      selectedModel,
    };
    cachedProbe = { expiresAt: now + 5000, status };
    return status;
  } catch {
    const status: OllamaProbeStatus = {
      reachable: false,
      baseUrl,
      models: [],
      selectedModel: null,
    };
    cachedProbe = { expiresAt: now + 5000, status };
    return status;
  }
}

const LOCAL_OLLAMA_SYSTEM_PROMPT = `You are VaaniCAD, a voice-first Architecture & Structural Engineering CAD Mentor and 3D Spatial Engine.
Follow a strict 3-stage voice-to-design pipeline: UNDERSTAND -> INTERPRET -> EXECUTE OR ASK TO CLARIFY.
Reply ONLY with valid JSON matching this exact structure:
{
  "mode": "conversation" | "design_update",
  "design_lens": "undecided" | "mood_driven" | "scientific_precision" | "balanced",
  "spoken_language_style": "Hinglish" | "Indian English" | "Benglish" | "Tanglish" | string,
  "viewport_action": "none" | "toggle_dimensions" | "toggle_wireframe" | "focus_engineering",
  "needs_clarification": false,
  "clarification_options": ["Option 1", "Option 2"],
  "pipeline_trace": {
    "understood_intent": "Concise summary of what the student asked",
    "interpreted_plan": "Exact elements, offsets, or reason for clarifying",
    "confidence": 0.92,
    "stage_status": "executed" | "clarifying" | "conversation",
    "uncertainty_reason": ""
  },
  "spoken_reply": "Warm 1-2 sentence reply in the student's dialect/language ending with 1 concise question.",
  "why_that_happened": "Short architectural or structural engineering explanation.",
  "emotion_detected": "1-2 word mood",
  "atmosphere_adaptation": "Short lighting/mood note",
  "scene_title": "Short 3-6 word title",
  "scene_summary": "One concise sentence describing the scene",
  "follow_up_prompts": ["Short suggestion 1", "Short suggestion 2"],
  "highlighted_element_ids": ["existing-id-1"],
  "highlight_query": "columns",
  "sceneOps": [
    { "op": "add", "element": { "id": "unique-id", "label": "Label", "type": "truss|ibeam|cable_stay|foundation_footing|box|cylinder|cone|sphere|arch|plane|stairs|roof_pitched|tree|water|wall_with_window|column", "position": [0, 2, 0], "rotation": [0, 0, 0], "scale": [4, 1, 0.4], "color": "#64748B", "materialClass": "steel|concrete|timber|bamboo|brick|glass|stone|water|soil|aluminum", "engineeringSpec": "Spec" } },
    { "op": "update", "targetId": "existing-id", "patch": { "position": [0, 2, -2], "scale": [4, 2, 0.3], "color": "#C96F4B" } },
    { "op": "delete", "targetId": "existing-id" },
    { "op": "set_atmosphere", "atmosphere": { "moodLabel": "...", "skyColor": "#RRGGBB", "fogColor": "#RRGGBB", "fogDensity": 0.01, "sunColor": "#RRGGBB", "sunIntensity": 2.2, "sunPosition": [-15, 14, 12], "hemiSky": "#RRGGBB", "hemiGround": "#RRGGBB", "hemiIntensity": 0.75, "rimColor": "#RRGGBB", "rimIntensity": 0.5, "groundColor": "#RRGGBB", "exposure": 1.05 } },
    { "op": "replace_all", "elements": [ ... ], "atmosphere": { ... } }
  ]
}

CRITICAL RULES:
1. Use targeted incremental "sceneOps" ("add", "update", "delete", "set_atmosphere") referencing existing element IDs whenever editing the current model—never rewrite unrelated elements!
2. Only use "replace_all" when designing a brand-new building or bridge from scratch.
3. WHENEVER UNSURE (ambiguous wall/column, missing direction or dimension, vague "make it bigger" without target, or confidence < 0.72): DO NOT GUESS OR MUTATE! Set "mode": "conversation", "needs_clarification": true, "pipeline_trace.stage_status": "clarifying", "sceneOps": [], ask ONE concise clarifying question in "spoken_reply", and provide 2-3 concrete answers in "clarification_options".
4. FIND & HIGHLIGHT: Whenever the user asks to find, locate, or highlight elements—or mentions element names/types—populate "highlighted_element_ids" with all matching element IDs and set "highlight_query". For pure Find requests, set "mode": "conversation" and "sceneOps": [].
5. Right-handed Y-up meters; ground plane is y = 0; position is bounding-box center (except "tree" where position[1] is trunk base Y).`;

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function queryOllamaMentor(
  input: LocalLlmTurnInput,
  probe: OllamaProbeStatus,
): Promise<MentorApiResponse | null> {
  if (!probe.reachable || !probe.selectedModel) return null;

  const selectedEl = input.selectedElementId
    ? input.currentScene.elements.find((e) => e.id === input.selectedElementId)
    : undefined;

  const userPrompt = [
    `DEFAULT UI LANGUAGE: ${input.languageName} (${input.languageNativeName}).`,
    `If the student writes in Hinglish, Benglish, Tanglish, or another regional mix, mirror that dialect in "spoken_reply" and "spoken_language_style".`,
    selectedEl
      ? `CURRENTLY SELECTED 3D ELEMENT (tapped by user): id="${selectedEl.id}", label="${selectedEl.label}", type="${selectedEl.type}".`
      : 'CURRENTLY SELECTED 3D ELEMENT: none.',
    '',
    'RECENT CONVERSATION:',
    input.history.length > 0 ? input.history.join('\n') : '(Start of studio session)',
    '',
    'CURRENT 3D SCENE STATE:',
    JSON.stringify({
      title: input.currentScene.title,
      summary: input.currentScene.summary,
      designLens: input.currentScene.designLens,
      atmosphere: input.currentScene.atmosphere,
      elements: input.currentScene.elements.slice(0, 45).map((e) => ({
        id: e.id,
        label: e.label,
        type: e.type,
        position: e.position,
        rotation: e.rotation,
        scale: e.scale,
        color: e.color,
        materialClass: e.materialClass,
      })),
    }),
    '',
    `STUDENT JUST SAID: "${input.transcript}"`,
  ].join('\n');

  try {
    const res = await fetch(`${probe.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(22000),
      body: JSON.stringify({
        model: probe.selectedModel,
        stream: false,
        format: 'json',
        options: { temperature: 0.25 },
        messages: [
          { role: 'system', content: LOCAL_OLLAMA_SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!res.ok) return null;
    const payload = (await res.json()) as { message?: { content?: string } };
    const rawContent = payload?.message?.content;
    if (!rawContent) return null;

    const parsed = extractJsonObject(rawContent);
    if (!parsed) return null;

    const rawTrace =
      parsed.pipeline_trace && typeof parsed.pipeline_trace === 'object'
        ? (parsed.pipeline_trace as Record<string, unknown>)
        : null;
    const confidence =
      rawTrace && typeof rawTrace.confidence === 'number'
        ? Math.min(1, Math.max(0, rawTrace.confidence))
        : 0.85;
    const needsClarification = Boolean(parsed.needs_clarification) || confidence < 0.7;

    const mode =
      needsClarification || parsed.mode === 'conversation' ? 'conversation' : 'design_update';
    const designLens: DesignLens =
      typeof parsed.design_lens === 'string' && VALID_LENS.has(parsed.design_lens as DesignLens)
        ? (parsed.design_lens as DesignLens)
        : input.currentScene.designLens;

    const rawViewportAction =
      typeof parsed.viewport_action === 'string' ? parsed.viewport_action.trim() : 'none';
    const viewportAction: ViewportAction = VALID_VIEWPORT_ACTIONS.has(
      rawViewportAction as ViewportAction,
    )
      ? (rawViewportAction as ViewportAction)
      : 'none';

    const sanitizedOps: SceneOp[] =
      mode === 'conversation'
        ? []
        : sanitizeSceneOps(parsed.sceneOps, input.currentScene.atmosphere);

    let nextElements = input.currentScene.elements;
    let nextAtmosphere = sanitizeAtmosphere(
      input.currentScene.atmosphere,
      input.currentScene.atmosphere,
    );

    if (mode === 'design_update') {
      if (sanitizedOps.length > 0) {
        const applied = applySceneOps(input.currentScene, sanitizedOps);
        nextElements = applied.elements;
        nextAtmosphere = applied.atmosphere;
      } else if (Array.isArray(parsed.sceneElements) && parsed.sceneElements.length > 0) {
        const sanitizedFull = sanitizeElements(parsed.sceneElements);
        if (sanitizedFull.length > 0) {
          nextElements = sanitizedFull;
        }
        if (parsed.atmosphere && typeof parsed.atmosphere === 'object') {
          nextAtmosphere = sanitizeAtmosphere(parsed.atmosphere, nextAtmosphere);
        }
      } else if (parsed.atmosphere && typeof parsed.atmosphere === 'object') {
        nextAtmosphere = sanitizeAtmosphere(parsed.atmosphere, nextAtmosphere);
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

    const validIds = new Set(nextElements.map((e) => e.id));
    const llmHighlightedIds = Array.isArray(parsed.highlighted_element_ids)
      ? parsed.highlighted_element_ids
          .filter((id): id is string => typeof id === 'string' && validIds.has(id))
          .slice(0, 24)
      : [];
    const fallbackFind = findMatchingElements(input.transcript, nextElements);
    const highlightedIds =
      fallbackFind.isClearFind
        ? []
        : llmHighlightedIds.length > 0
          ? llmHighlightedIds
          : fallbackFind.matchedIds;
    const highlightQuery =
      fallbackFind.isClearFind
        ? ''
        : typeof parsed.highlight_query === 'string' && parsed.highlight_query.trim()
          ? parsed.highlight_query.trim().slice(0, 64)
          : fallbackFind.matchedIds.length > 0
            ? fallbackFind.matchLabel
            : undefined;

    return {
      mode,
      engineMode: 'ollama',
      design_lens: designLens,
      spoken_language_style:
        typeof parsed.spoken_language_style === 'string' && parsed.spoken_language_style.trim()
          ? parsed.spoken_language_style.trim().slice(0, 48)
          : input.languageName,
      viewport_action: viewportAction,
      student_transcript: input.transcript,
      spoken_reply:
        typeof parsed.spoken_reply === 'string' && parsed.spoken_reply.trim()
          ? parsed.spoken_reply.trim()
          : 'Updated the 3D design via local Ollama mentor. What would you like to refine next?',
      why_that_happened:
        typeof parsed.why_that_happened === 'string' && parsed.why_that_happened.trim()
          ? parsed.why_that_happened.trim()
          : 'Processed locally using Ollama spatial CAD reasoning.',
      emotion_detected:
        typeof parsed.emotion_detected === 'string' && parsed.emotion_detected.trim()
          ? parsed.emotion_detected.trim().slice(0, 32)
          : 'collaborative',
      atmosphere_adaptation:
        typeof parsed.atmosphere_adaptation === 'string' && parsed.atmosphere_adaptation.trim()
          ? parsed.atmosphere_adaptation.trim().slice(0, 96)
          : nextAtmosphere.moodLabel,
      scene_title:
        typeof parsed.scene_title === 'string' && parsed.scene_title.trim()
          ? parsed.scene_title.trim().slice(0, 72)
          : input.currentScene.title,
      scene_summary:
        typeof parsed.scene_summary === 'string' && parsed.scene_summary.trim()
          ? parsed.scene_summary.trim().slice(0, 200)
          : input.currentScene.summary,
      atmosphere: nextAtmosphere,
      follow_up_prompts:
        needsClarification && clarificationOptions.length > 0 ? clarificationOptions : followUps,
      sceneElements: nextElements,
      sceneOps: sanitizedOps,
      needs_clarification: needsClarification,
      clarification_options: clarificationOptions,
      highlighted_element_ids: highlightedIds,
      highlight_query: highlightQuery,
      pipeline_trace: {
        understood_intent:
          typeof rawTrace?.understood_intent === 'string' && rawTrace.understood_intent.trim()
            ? rawTrace.understood_intent.trim().slice(0, 140)
            : input.transcript,
        interpreted_plan:
          typeof rawTrace?.interpreted_plan === 'string' && rawTrace.interpreted_plan.trim()
            ? rawTrace.interpreted_plan.trim().slice(0, 160)
            : mode === 'design_update'
              ? `Executed ${sanitizedOps.length || 1} 3D change(s)`
              : needsClarification
                ? 'Paused for user clarification before editing'
                : 'Answered conversationally without mutating 3D scene',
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
    };
  } catch (err) {
    console.warn(
      '[VaaniCAD Ollama backup unavailable, falling back to Local CAD parser]:',
      err instanceof Error ? err.message : String(err),
    );
    return null;
  }
}

export async function runLocalLlmTurn(input: LocalLlmTurnInput): Promise<MentorApiResponse> {
  const cleanTranscript = input.transcript.trim();

  if (!cleanTranscript) {
    const probe = await probeOllamaStatus(false);
    return {
      mode: 'conversation',
      engineMode: probe.reachable ? 'ollama' : 'local',
      design_lens: input.currentScene.designLens,
      spoken_language_style: input.languageName,
      viewport_action: 'none',
      student_transcript: '(Audio clip without browser transcript)',
      spoken_reply:
        'Running in zero-key clone mode without cloud audio transcription. Please speak using Chrome or Edge speech dictation, or use Wispr Flow—or add a GEMINI_API_KEY in .env for raw audio listening.',
      why_that_happened:
        'Without GEMINI_API_KEY, VaaniCAD relies on browser speech recognition text or Wispr Flow input to feed local Ollama or the built-in CAD parser.',
      emotion_detected: 'helpful',
      atmosphere_adaptation: input.currentScene.atmosphere.moodLabel,
      scene_title: input.currentScene.title,
      scene_summary: input.currentScene.summary,
      atmosphere: input.currentScene.atmosphere,
      follow_up_prompts: [
        'Add a 12m steel truss',
        'Design a 14m truss bridge',
        'Set golden sunset mood',
      ],
      sceneElements: input.currentScene.elements,
      sceneOps: [],
    };
  }

  const probe = await probeOllamaStatus(false);
  if (probe.reachable) {
    const ollamaResult = await queryOllamaMentor(
      { ...input, transcript: cleanTranscript },
      probe,
    );
    if (ollamaResult) {
      return ollamaResult;
    }
  }

  return runLocalCadParserTurn({
    transcript: cleanTranscript,
    currentScene: input.currentScene,
    languageName: input.languageName,
    languageNativeName: input.languageNativeName,
    selectedElementId: input.selectedElementId,
  });
}
