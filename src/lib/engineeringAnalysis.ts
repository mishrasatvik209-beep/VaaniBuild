import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { MaterialClass, SceneElement, StudioSceneState } from '../types/studio';

export interface StructuralCheckItem {
  elementId: string;
  label: string;
  status: 'grounded' | 'supported' | 'cantilever' | 'warning';
  detail: string;
}

export interface MaterialTakeoffRow {
  material: MaterialClass;
  count: number;
  volumeCuM: number;
  estimatedTonnes: number;
}

export interface EngineeringReport {
  envelope: {
    widthM: number;
    depthM: number;
    heightM: number;
    footprintSqM: number;
    builtVolumeCuM: number;
  };
  solar: {
    altitudeDeg: number;
    azimuthDeg: number;
    compassLabel: string;
  };
  structuralSummary: {
    groundedCount: number;
    supportedCount: number;
    warningCount: number;
    checks: StructuralCheckItem[];
  };
  materials: MaterialTakeoffRow[];
  totalMassTonnes: number;
}

const MATERIAL_DENSITY_TON_PER_M3: Record<MaterialClass, number> = {
  concrete: 2.4,
  steel: 7.85,
  aluminum: 2.7,
  timber: 0.65,
  bamboo: 0.6,
  brick: 1.92,
  stone: 2.35,
  glass: 2.5,
  water: 1.0,
  soil: 1.6,
};

const MATERIAL_VOLUME_FACTOR: Record<string, number> = {
  truss: 0.14,
  ibeam: 0.28,
  cable_stay: 0.1,
  wall_with_window: 0.72,
  arch: 0.66,
  stairs: 0.55,
  roof_pitched: 0.35,
  column: 0.78,
  cylinder: 0.785,
  cone: 0.26,
  sphere: 0.52,
  foundation_footing: 0.85,
  box: 1.0,
  plane: 1.0,
  water: 1.0,
  tree: 0.15,
};

export function inferMaterialClass(el: SceneElement): MaterialClass {
  if (el.materialClass) return el.materialClass;
  if (el.type === 'water') return 'water';
  if (el.type === 'tree') return 'timber';
  if (el.isGlass) return 'glass';
  if (el.type === 'truss' || el.type === 'ibeam' || el.type === 'cable_stay') return 'steel';
  if (el.type === 'foundation_footing') return 'concrete';

  const txt = `${el.label} ${el.engineeringSpec || ''}`.toLowerCase();
  if (/steel|metal|iron|girder|truss|cable|rod/.test(txt)) return 'steel';
  if (/aluminum|aluminium/.test(txt)) return 'aluminum';
  if (/bamboo/.test(txt)) return 'bamboo';
  if (/timber|wood|teak|sal|deck/.test(txt)) return 'timber';
  if (/brick|terracotta|jaali/.test(txt)) return 'brick';
  if (/stone|sandstone|granite|marble|plinth|slate/.test(txt)) return 'stone';
  if (/soil|earth|turf|lawn|sand/.test(txt)) return 'soil';
  if ((el.metalness ?? 0) > 0.45) return 'steel';
  return 'concrete';
}

function getBounds(el: SceneElement) {
  const [px, py, pz] = el.position;
  const [sx, sy, sz] = el.scale;
  const minY = el.type === 'tree' ? py : py - sy / 2;
  const maxY = el.type === 'tree' ? py + sy * 3.1 : py + sy / 2;
  return {
    minX: px - sx / 2,
    maxX: px + sx / 2,
    minY,
    maxY,
    minZ: pz - sz / 2,
    maxZ: pz + sz / 2,
  };
}

function compassFromAzimuth(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(norm / 45) % 8];
}

export function analyzeEngineeringScene(scene: StudioSceneState): EngineeringReport {
  const els = scene.elements || [];
  if (els.length === 0) {
    return {
      envelope: { widthM: 0, depthM: 0, heightM: 0, footprintSqM: 0, builtVolumeCuM: 0 },
      solar: { altitudeDeg: 45, azimuthDeg: 180, compassLabel: 'S' },
      structuralSummary: { groundedCount: 0, supportedCount: 0, warningCount: 0, checks: [] },
      materials: [],
      totalMassTonnes: 0,
    };
  }

  let gMinX = Infinity;
  let gMaxX = -Infinity;
  let gMinZ = Infinity;
  let gMaxZ = -Infinity;
  let gMaxY = 0;
  let builtVolumeCuM = 0;

  const matMap = new Map<MaterialClass, { count: number; volume: number }>();

  const boundsList = els.map((el) => {
    const b = getBounds(el);
    if (el.type !== 'tree') {
      gMinX = Math.min(gMinX, b.minX);
      gMaxX = Math.max(gMaxX, b.maxX);
      gMinZ = Math.min(gMinZ, b.minZ);
      gMaxZ = Math.max(gMaxZ, b.maxZ);
      gMaxY = Math.max(gMaxY, b.maxY);
    }

    const rawVol = Math.max(0.01, el.scale[0] * el.scale[1] * el.scale[2]);
    const factor = MATERIAL_VOLUME_FACTOR[el.type] ?? 1.0;
    const effectiveVol = rawVol * factor;

    if (el.type !== 'tree' && el.type !== 'water') {
      builtVolumeCuM += effectiveVol;
    }

    const mat = inferMaterialClass(el);
    const prev = matMap.get(mat) || { count: 0, volume: 0 };
    prev.count += 1;
    prev.volume += effectiveVol;
    matMap.set(mat, prev);

    return { el, b };
  });

  const widthM = Number.isFinite(gMinX) ? Math.max(0, gMaxX - gMinX) : 0;
  const depthM = Number.isFinite(gMinZ) ? Math.max(0, gMaxZ - gMinZ) : 0;
  const heightM = Math.max(0, gMaxY);
  const footprintSqM = widthM * depthM;

  // Solar altitude and azimuth from sunPosition
  const [sunX, sunY, sunZ] = scene.atmosphere?.sunPosition ?? [12, 18, 10];
  const horizDist = Math.max(0.001, Math.hypot(sunX, sunZ));
  const altitudeDeg = Math.round((Math.atan2(sunY, horizDist) * 180) / Math.PI);
  const azimuthDeg = Math.round((((Math.atan2(sunX, -sunZ) * 180) / Math.PI) + 360) % 360);

  // Structural contact & cantilever audit
  const checks: StructuralCheckItem[] = [];
  let groundedCount = 0;
  let supportedCount = 0;
  let warningCount = 0;

  for (const { el, b } of boundsList) {
    if (el.type === 'tree' || el.type === 'water') continue;

    if (b.minY <= 0.16) {
      groundedCount += 1;
      checks.push({
        elementId: el.id,
        label: el.label,
        status: 'grounded',
        detail: `Bearing at y=${b.minY.toFixed(2)}m (${el.scale[0].toFixed(1)}×${el.scale[2].toFixed(1)}m)`,
      });
      continue;
    }

    // Find elements underneath that overlap in XZ and touch within 0.35m vertically
    const supports = boundsList.filter((other) => {
      if (other.el.id === el.id || other.el.type === 'tree' || other.el.type === 'water') {
        return false;
      }
      const verticalGap = b.minY - other.b.maxY;
      if (verticalGap > 0.38 || verticalGap < -0.55) return false;
      const overlapX = Math.min(b.maxX, other.b.maxX) - Math.max(b.minX, other.b.minX);
      const overlapZ = Math.min(b.maxZ, other.b.maxZ) - Math.max(b.minZ, other.b.minZ);
      return overlapX > -0.25 && overlapZ > -0.25;
    });

    if (supports.length === 0) {
      warningCount += 1;
      checks.push({
        elementId: el.id,
        label: el.label,
        status: 'warning',
        detail: `Floating at y=${b.minY.toFixed(2)}m — add column, truss, or wall bearing below`,
      });
      continue;
    }

    // Check max cantilever projection beyond nearest support edge
    let supMinX = Infinity;
    let supMaxX = -Infinity;
    let supMinZ = Infinity;
    let supMaxZ = -Infinity;
    for (const s of supports) {
      supMinX = Math.min(supMinX, s.b.minX);
      supMaxX = Math.max(supMaxX, s.b.maxX);
      supMinZ = Math.min(supMinZ, s.b.minZ);
      supMaxZ = Math.max(supMaxZ, s.b.maxZ);
    }

    const overhang = Math.max(
      0,
      supMinX - b.minX,
      b.maxX - supMaxX,
      supMinZ - b.minZ,
      b.maxZ - supMaxZ,
    );

    const isStructuralFrame =
      el.type === 'truss' || el.type === 'ibeam' || el.type === 'cable_stay';

    if (overhang > 3.6 && !isStructuralFrame) {
      warningCount += 1;
      checks.push({
        elementId: el.id,
        label: el.label,
        status: 'warning',
        detail: `${overhang.toFixed(1)}m unbraced overhang — consider I-beam, truss, or stay cable`,
      });
    } else if (overhang > 1.2) {
      supportedCount += 1;
      checks.push({
        elementId: el.id,
        label: el.label,
        status: 'cantilever',
        detail: `Anchored cantilever (${overhang.toFixed(1)}m projection on ${supports.length} support${supports.length > 1 ? 's' : ''})`,
      });
    } else {
      supportedCount += 1;
      checks.push({
        elementId: el.id,
        label: el.label,
        status: 'supported',
        detail: `Supported on ${supports.length} lower member${supports.length > 1 ? 's' : ''}`,
      });
    }
  }

  const materials: MaterialTakeoffRow[] = Array.from(matMap.entries())
    .map(([material, stats]) => ({
      material,
      count: stats.count,
      volumeCuM: stats.volume,
      estimatedTonnes: stats.volume * (MATERIAL_DENSITY_TON_PER_M3[material] ?? 2.0),
    }))
    .sort((a, b) => b.estimatedTonnes - a.estimatedTonnes);

  const totalMassTonnes = materials.reduce((sum, row) => {
    if (row.material === 'water' || row.material === 'soil') return sum;
    return sum + row.estimatedTonnes;
  }, 0);

  return {
    envelope: { widthM, depthM, heightM, footprintSqM, builtVolumeCuM },
    solar: {
      altitudeDeg,
      azimuthDeg,
      compassLabel: compassFromAzimuth(azimuthDeg),
    },
    structuralSummary: {
      groundedCount,
      supportedCount,
      warningCount,
      checks,
    },
    materials,
    totalMassTonnes,
  };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportGroupAsGLB(group: THREE.Object3D, title: string): Promise<void> {
  const exporter = new GLTFExporter();
  const safeName =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'vaanicad-model';

  const result = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      group,
      (output) => {
        if (output instanceof ArrayBuffer) {
          resolve(output);
        } else {
          const json = JSON.stringify(output, null, 2);
          resolve(new TextEncoder().encode(json).buffer);
        }
      },
      (err) => reject(err instanceof Error ? err : new Error('GLTF export failed')),
      { binary: true },
    );
  });

  triggerDownload(new Blob([result], { type: 'model/gltf-binary' }), `${safeName}.glb`);
}

export function exportGroupAsOBJ(group: THREE.Object3D, title: string): void {
  const exporter = new OBJExporter();
  const safeName =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'vaanicad-model';
  const objText = exporter.parse(group);
  triggerDownload(new Blob([objText], { type: 'text/plain;charset=utf-8' }), `${safeName}.obj`);
}
