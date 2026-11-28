import {
  DesignLens,
  DynamicAtmosphere,
  MaterialClass,
  SceneElement,
  SceneElementPatch,
  SceneElementType,
  SceneOp,
  StudioSceneState,
  ViewportAction,
} from '../types/studio';

export const VALID_TYPES = new Set<SceneElementType>([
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

export const VALID_MATERIALS = new Set<MaterialClass>([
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

export const VALID_VIEWPORT_ACTIONS = new Set<ViewportAction>([
  'none',
  'toggle_dimensions',
  'toggle_wireframe',
  'focus_engineering',
]);

export const VALID_LENS = new Set<DesignLens>([
  'undecided',
  'mood_driven',
  'scientific_precision',
  'balanced',
]);

export function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function sanitizeVec3(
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

export function sanitizeHexColor(raw: unknown, fallback = '#CBD5E1'): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

export function sanitizeAtmosphere(
  raw: unknown,
  fallback?: Partial<DynamicAtmosphere> | Record<string, unknown>,
): DynamicAtmosphere {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const fb = (fallback && typeof fallback === 'object' ? fallback : {}) as Record<string, unknown>;
  return {
    moodLabel:
      typeof a.moodLabel === 'string' && a.moodLabel.trim()
        ? a.moodLabel.trim().slice(0, 72)
        : typeof fb.moodLabel === 'string' && fb.moodLabel.trim()
          ? fb.moodLabel.trim().slice(0, 72)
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

export function sanitizeElement(raw: unknown, idx = 0): SceneElement {
  const el = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawType = typeof el.type === 'string' ? el.type.trim() : 'box';
  const type: SceneElementType = VALID_TYPES.has(rawType as SceneElementType)
    ? (rawType as SceneElementType)
    : 'box';
  const scale = sanitizeVec3(el.scale, [2, 2, 2], 0.05, 80);
  const position = sanitizeVec3(el.position, [0, scale[1] / 2, 0], -60, 60);
  const rotation = sanitizeVec3(el.rotation, [0, 0, 0], -Math.PI * 2, Math.PI * 2);

  const rawMaterial =
    typeof el.materialClass === 'string' ? el.materialClass.trim().toLowerCase() : '';
  const materialClass = VALID_MATERIALS.has(rawMaterial as MaterialClass)
    ? (rawMaterial as MaterialClass)
    : undefined;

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
}

export function sanitizeElements(elements: unknown): SceneElement[] {
  if (!Array.isArray(elements)) return [];
  return elements.slice(0, 45).map((item, idx) => sanitizeElement(item, idx));
}

function sanitizePatch(raw: unknown): SceneElementPatch {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const patch: SceneElementPatch = {};

  if (typeof p.label === 'string' && p.label.trim()) {
    patch.label = p.label.trim().slice(0, 64);
  }
  if (typeof p.type === 'string' && VALID_TYPES.has(p.type.trim() as SceneElementType)) {
    patch.type = p.type.trim() as SceneElementType;
  }
  if (Array.isArray(p.position) && p.position.length >= 3) {
    patch.position = sanitizeVec3(p.position, [0, 1, 0], -60, 60);
  }
  if (Array.isArray(p.rotation) && p.rotation.length >= 3) {
    patch.rotation = sanitizeVec3(p.rotation, [0, 0, 0], -Math.PI * 2, Math.PI * 2);
  }
  if (Array.isArray(p.scale) && p.scale.length >= 3) {
    patch.scale = sanitizeVec3(p.scale, [2, 2, 2], 0.05, 80);
  }
  if (typeof p.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.color.trim())) {
    patch.color = p.color.trim();
  }
  if (typeof p.opacity === 'number' && Number.isFinite(p.opacity)) {
    patch.opacity = clamp(p.opacity, 0.12, 1);
  }
  if (typeof p.isGlass === 'boolean') {
    patch.isGlass = p.isGlass;
  }
  if (typeof p.roughness === 'number' && Number.isFinite(p.roughness)) {
    patch.roughness = clamp(p.roughness, 0.04, 1);
  }
  if (typeof p.metalness === 'number' && Number.isFinite(p.metalness)) {
    patch.metalness = clamp(p.metalness, 0, 1);
  }
  if (
    typeof p.materialClass === 'string' &&
    VALID_MATERIALS.has(p.materialClass.trim().toLowerCase() as MaterialClass)
  ) {
    patch.materialClass = p.materialClass.trim().toLowerCase() as MaterialClass;
  }
  if (typeof p.engineeringSpec === 'string' && p.engineeringSpec.trim()) {
    patch.engineeringSpec = p.engineeringSpec.trim().slice(0, 72);
  }

  return patch;
}

export function sanitizeSceneOps(rawOps: unknown, fallbackAtmosphere?: DynamicAtmosphere): SceneOp[] {
  if (!Array.isArray(rawOps)) return [];
  const ops: SceneOp[] = [];

  for (const item of rawOps.slice(0, 24)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const opName = typeof obj.op === 'string' ? obj.op.trim().toLowerCase() : '';

    if (opName === 'add' && obj.element && typeof obj.element === 'object') {
      ops.push({
        op: 'add',
        element: sanitizeElement(obj.element, ops.length),
      });
    } else if (
      opName === 'update' &&
      typeof obj.targetId === 'string' &&
      obj.targetId.trim() &&
      obj.patch &&
      typeof obj.patch === 'object'
    ) {
      const patch = sanitizePatch(obj.patch);
      if (Object.keys(patch).length > 0) {
        ops.push({
          op: 'update',
          targetId: obj.targetId.trim().slice(0, 64),
          patch,
        });
      }
    } else if (opName === 'delete' && typeof obj.targetId === 'string' && obj.targetId.trim()) {
      ops.push({
        op: 'delete',
        targetId: obj.targetId.trim().slice(0, 64),
      });
    } else if (opName === 'set_atmosphere' && obj.atmosphere && typeof obj.atmosphere === 'object') {
      ops.push({
        op: 'set_atmosphere',
        atmosphere: sanitizeAtmosphere(obj.atmosphere, fallbackAtmosphere),
      });
    } else if (opName === 'replace_all' && Array.isArray(obj.elements)) {
      const els = sanitizeElements(obj.elements);
      if (els.length > 0) {
        ops.push({
          op: 'replace_all',
          elements: els,
          atmosphere:
            obj.atmosphere && typeof obj.atmosphere === 'object'
              ? sanitizeAtmosphere(obj.atmosphere, fallbackAtmosphere)
              : undefined,
        });
      }
    }
  }

  return ops;
}

function findElementIndex(elements: SceneElement[], targetId: string): number {
  const needle = targetId.trim().toLowerCase();
  if (!needle) return -1;

  // 1. Exact ID
  let idx = elements.findIndex((el) => el.id === targetId);
  if (idx !== -1) return idx;

  // 2. Case-insensitive ID
  idx = elements.findIndex((el) => el.id.toLowerCase() === needle);
  if (idx !== -1) return idx;

  // 3. Label exact or substring match
  idx = elements.findIndex((el) => el.label.toLowerCase() === needle);
  if (idx !== -1) return idx;

  idx = elements.findIndex(
    (el) => el.label.toLowerCase().includes(needle) || el.id.toLowerCase().includes(needle),
  );
  if (idx !== -1) return idx;

  // 4. Token overlap on label/type
  const tokens = needle.split(/[\s_-]+/).filter((t) => t.length > 2);
  if (tokens.length > 0) {
    let bestScore = 0;
    let bestIdx = -1;
    elements.forEach((el, i) => {
      const hay = `${el.id} ${el.label} ${el.type}`.toLowerCase();
      const score = tokens.reduce((acc, tok) => (hay.includes(tok) ? acc + 1 : acc), 0);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    });
    if (bestScore > 0) return bestIdx;
  }

  return -1;
}

export function applySceneOps(
  currentScene: StudioSceneState,
  ops: SceneOp[],
): { elements: SceneElement[]; atmosphere: DynamicAtmosphere; changedCount: number } {
  let elements = currentScene.elements.map((el) => ({
    ...el,
    position: [...el.position] as [number, number, number],
    rotation: [...el.rotation] as [number, number, number],
    scale: [...el.scale] as [number, number, number],
  }));
  let atmosphere = sanitizeAtmosphere(currentScene.atmosphere, currentScene.atmosphere);
  let changedCount = 0;

  for (const op of ops) {
    if (op.op === 'replace_all') {
      elements = sanitizeElements(op.elements);
      if (op.atmosphere) {
        atmosphere = sanitizeAtmosphere(op.atmosphere, atmosphere);
      }
      changedCount += elements.length;
    } else if (op.op === 'set_atmosphere') {
      atmosphere = sanitizeAtmosphere(op.atmosphere, atmosphere);
      changedCount += 1;
    } else if (op.op === 'add') {
      if (elements.length >= 45) continue;
      const sanitized = sanitizeElement(op.element, elements.length);
      let uniqueId = sanitized.id;
      let suffix = 2;
      while (elements.some((e) => e.id === uniqueId)) {
        uniqueId = `${sanitized.id}-${suffix}`;
        suffix += 1;
      }
      elements.push({ ...sanitized, id: uniqueId });
      changedCount += 1;
    } else if (op.op === 'update') {
      const idx = findElementIndex(elements, op.targetId);
      if (idx !== -1) {
        const existing = elements[idx];
        const merged = sanitizeElement({ ...existing, ...op.patch, id: existing.id }, idx);
        elements[idx] = merged;
        changedCount += 1;
      }
    } else if (op.op === 'delete') {
      const idx = findElementIndex(elements, op.targetId);
      if (idx !== -1) {
        elements.splice(idx, 1);
        changedCount += 1;
      }
    }
  }

  return { elements, atmosphere, changedCount };
}
