import * as THREE from 'three';
import { DynamicAtmosphere, SceneElement } from '../types/studio';

export interface ParsedAtmosphere {
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPosition: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  groundColor: THREE.Color;
  exposure: number;
}

function safeColor(hex: string | undefined, fallback: string): THREE.Color {
  try {
    if (hex && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
      return new THREE.Color(hex.trim());
    }
  } catch {
    // ignore
  }
  return new THREE.Color(fallback);
}

export function parseDynamicAtmosphere(atm: DynamicAtmosphere): ParsedAtmosphere {
  const pos = Array.isArray(atm.sunPosition) && atm.sunPosition.length >= 3
    ? atm.sunPosition
    : [-20, 13, 16];

  return {
    skyColor: safeColor(atm.skyColor, '#EBD3B8'),
    fogColor: safeColor(atm.fogColor, '#E6CBB0'),
    fogDensity: Math.min(0.04, Math.max(0.001, Number(atm.fogDensity) || 0.011)),
    sunColor: safeColor(atm.sunColor, '#FFC98B'),
    sunIntensity: Math.min(4.0, Math.max(0.2, Number(atm.sunIntensity) || 2.2)),
    sunPosition: new THREE.Vector3(
      Number(pos[0]) || -20,
      Math.max(1.5, Number(pos[1]) || 13),
      Number(pos[2]) || 16,
    ),
    hemiSky: safeColor(atm.hemiSky, '#FFE0BD'),
    hemiGround: safeColor(atm.hemiGround, '#6B5445'),
    hemiIntensity: Math.min(2.0, Math.max(0.15, Number(atm.hemiIntensity) || 0.78)),
    rimColor: safeColor(atm.rimColor, '#9CC4F5'),
    rimIntensity: Math.min(1.6, Math.max(0.05, Number(atm.rimIntensity) || 0.55)),
    groundColor: safeColor(atm.groundColor, '#C4B198'),
    exposure: Math.min(1.5, Math.max(0.65, Number(atm.exposure) || 1.06)),
  };
}

export function createArchitecturalGridTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  const step = 64;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 512, 512);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(36, 36);
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

function createMaterial(
  el: SceneElement,
  isSoftwareGl: boolean,
  overrides?: Partial<THREE.MeshPhysicalMaterialParameters>,
): THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial {
  const color = new THREE.Color(el.color || '#CBD5E1');
  const roughness = el.roughness ?? (el.isGlass ? 0.06 : 0.72);
  const metalness = el.metalness ?? (el.isGlass ? 0.05 : 0.05);
  const opacity = el.opacity ?? (el.isGlass ? 0.38 : 1);
  const isTranslucent = Boolean(el.isGlass) || opacity < 0.99;

  if (el.isGlass || el.type === 'water') {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: el.type === 'water' ? 0.08 : roughness,
      metalness: el.type === 'water' ? 0.12 : metalness,
      transparent: true,
      opacity: isSoftwareGl ? Math.min(opacity, 0.55) : opacity,
      transmission: isSoftwareGl ? 0 : el.isGlass ? 0.72 : 0.35,
      ior: el.type === 'water' ? 1.33 : 1.5,
      thickness: el.type === 'water' ? 0.4 : 0.25,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      depthWrite: el.type === 'water',
      ...overrides,
    });
  }

  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    transparent: isTranslucent,
    opacity,
    ...overrides,
  });
}

function applyShadowFlags(obj: THREE.Object3D, cast: boolean, receive: boolean) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function buildArchGroup(el: SceneElement, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  const [sx, sy, sz] = el.scale;
  const mat = createMaterial(el, isSoftwareGl);
  const accentColor = new THREE.Color(el.color).multiplyScalar(0.84);
  const accentMat = createMaterial(el, isSoftwareGl, {
    color: accentColor,
    roughness: Math.min(1, (el.roughness ?? 0.72) + 0.15),
  });

  const w = sx;
  const h = sy;
  const d = sz;
  const innerRadius = Math.max(0.15, w * 0.32);
  const archSpringY = h * 0.52 - h / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(-innerRadius, -h / 2);
  shape.lineTo(-innerRadius, archSpringY);
  shape.absarc(0, archSpringY, innerRadius, Math.PI, 0, true);
  shape.lineTo(innerRadius, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: Math.min(0.04, d * 0.08),
    bevelThickness: Math.min(0.04, d * 0.08),
  });
  extrudeGeo.translate(0, 0, -d / 2);
  const archMesh = new THREE.Mesh(extrudeGeo, mat);
  group.add(archMesh);

  const legWidth = (w / 2 - innerRadius) * 1.08;
  const baseGeo = new THREE.BoxGeometry(legWidth, Math.min(0.22, h * 0.12), d * 1.14);
  const leftBase = new THREE.Mesh(baseGeo, accentMat);
  leftBase.position.set(-w / 2 + legWidth / 2, -h / 2 + Math.min(0.11, h * 0.06), 0);
  const rightBase = new THREE.Mesh(baseGeo, accentMat);
  rightBase.position.set(w / 2 - legWidth / 2, -h / 2 + Math.min(0.11, h * 0.06), 0);
  group.add(leftBase, rightBase);

  return group;
}

function buildPitchedRoofGroup(el: SceneElement, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  const [sx, sy, sz] = el.scale;
  const mat = createMaterial(el, isSoftwareGl);
  const trimMat = createMaterial(el, isSoftwareGl, {
    color: new THREE.Color(el.color).multiplyScalar(0.72),
    roughness: Math.min(1, (el.roughness ?? 0.75) + 0.12),
  });

  const shape = new THREE.Shape();
  shape.moveTo(-sz / 2, -sy / 2);
  shape.lineTo(sz / 2, -sy / 2);
  shape.lineTo(0, sy / 2);
  shape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(shape, {
    depth: sx,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.04,
    bevelThickness: 0.04,
  });
  roofGeo.translate(0, 0, -sx / 2);
  roofGeo.rotateY(Math.PI / 2);
  const roofMesh = new THREE.Mesh(roofGeo, mat);
  group.add(roofMesh);

  const ridgeGeo = new THREE.BoxGeometry(sx * 1.02, Math.max(0.1, sy * 0.08), Math.max(0.18, sz * 0.04));
  const ridge = new THREE.Mesh(ridgeGeo, trimMat);
  ridge.position.set(0, sy / 2, 0);
  group.add(ridge);

  const soffitGeo = new THREE.BoxGeometry(sx * 0.99, Math.max(0.08, sy * 0.05), sz * 0.99);
  const soffit = new THREE.Mesh(soffitGeo, trimMat);
  soffit.position.set(0, -sy / 2 + 0.03, 0);
  group.add(soffit);

  return group;
}

function buildStairsGroup(el: SceneElement, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  const [sx, sy, sz] = el.scale;
  const mat = createMaterial(el, isSoftwareGl);
  const treadAccentMat = createMaterial(el, isSoftwareGl, {
    color: new THREE.Color(el.color).multiplyScalar(0.86),
    roughness: Math.min(1, (el.roughness ?? 0.8) + 0.1),
  });

  const stepCount = Math.max(4, Math.min(14, Math.round(sy * 3.5)));
  const stepHeight = sy / stepCount;
  const stepDepth = sz / stepCount;

  for (let i = 0; i < stepCount; i += 1) {
    const currH = stepHeight * (i + 1);
    const geo = new THREE.BoxGeometry(sx, currH, stepDepth + 0.02);
    const stepMesh = new THREE.Mesh(geo, i % 2 === 0 ? mat : treadAccentMat);
    const zPos = sz / 2 - stepDepth * (i + 0.5);
    const yPos = -sy / 2 + currH / 2;
    stepMesh.position.set(0, yPos, zPos);
    group.add(stepMesh);
  }

  return group;
}

function buildColumnGroup(el: SceneElement, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  const [sx, sy, sz] = el.scale;
  const radius = Math.max(0.08, Math.min(sx, sz) / 2);
  const mat = createMaterial(el, isSoftwareGl);
  const capMat = createMaterial(el, isSoftwareGl, {
    color: new THREE.Color(el.color).multiplyScalar(0.82),
    roughness: Math.max(0.15, (el.roughness ?? 0.65) - 0.15),
  });

  const baseH = Math.min(0.24, sy * 0.1);
  const capH = Math.min(0.22, sy * 0.09);
  const shaftH = Math.max(0.2, sy - baseH - capH);

  const baseMesh = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 2.5, baseH, radius * 2.5),
    capMat,
  );
  baseMesh.position.y = -sy / 2 + baseH / 2;

  const shaftMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.88, radius, shaftH, 20),
    mat,
  );
  shaftMesh.position.y = -sy / 2 + baseH + shaftH / 2;

  const capMesh = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 2.6, capH, radius * 2.6),
    capMat,
  );
  capMesh.position.y = sy / 2 - capH / 2;

  group.add(baseMesh, shaftMesh, capMesh);
  return group;
}

function buildWallWithWindowGroup(el: SceneElement, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  const [sx, sy, sz] = el.scale;
  const wallMat = createMaterial(el, isSoftwareGl);
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x3b2f26,
    roughness: 0.45,
    metalness: 0.25,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbfe4f2,
    roughness: 0.06,
    metalness: 0.08,
    transparent: true,
    opacity: isSoftwareGl ? 0.42 : 0.36,
    transmission: isSoftwareGl ? 0 : 0.78,
    ior: 1.5,
    depthWrite: false,
  });

  const winW = sx * 0.56;
  const winH = sy * 0.52;
  const sillH = sy * 0.24;
  const headerH = sy - sillH - winH;
  const sideW = (sx - winW) / 2;

  const bottom = new THREE.Mesh(new THREE.BoxGeometry(sx, sillH, sz), wallMat);
  bottom.position.set(0, -sy / 2 + sillH / 2, 0);

  const top = new THREE.Mesh(new THREE.BoxGeometry(sx, headerH, sz), wallMat);
  top.position.set(0, sy / 2 - headerH / 2, 0);

  const left = new THREE.Mesh(new THREE.BoxGeometry(sideW, winH, sz), wallMat);
  left.position.set(-sx / 2 + sideW / 2, -sy / 2 + sillH + winH / 2, 0);

  const right = new THREE.Mesh(new THREE.BoxGeometry(sideW, winH, sz), wallMat);
  right.position.set(sx / 2 - sideW / 2, -sy / 2 + sillH + winH / 2, 0);

  const centerY = -sy / 2 + sillH + winH / 2;
  const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.07, winH, sz * 0.65), frameMat);
  mullion.position.set(0, centerY, 0);

  const transom = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.07, sz * 0.65), frameMat);
  transom.position.set(0, centerY + winH * 0.14, 0);

  const sillLip = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.18, 0.08, sz * 1.25), frameMat);
  sillLip.position.set(0, -sy / 2 + sillH, 0);

  const glassPane = new THREE.Mesh(
    new THREE.BoxGeometry(winW - 0.04, winH - 0.04, Math.max(0.04, sz * 0.2)),
    glassMat,
  );
  glassPane.position.set(0, centerY, 0);
  glassPane.renderOrder = 2;

  group.add(bottom, top, left, right, mullion, transom, sillLip, glassPane);
  return group;
}

function buildTreeGroup(el: SceneElement, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  const [sx, sy, sz] = el.scale;
  const baseColor = new THREE.Color(el.color || '#4E7A4B');

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x6a4932,
    roughness: 0.9,
    metalness: 0.0,
  });

  const canopyMat1 = createMaterial(el, isSoftwareGl, {
    color: baseColor,
    roughness: 0.86,
    metalness: 0,
  });
  const canopyMat2 = createMaterial(el, isSoftwareGl, {
    color: baseColor.clone().offsetHSL(0.02, 0.04, 0.07),
    roughness: 0.82,
    metalness: 0,
  });
  const canopyMat3 = createMaterial(el, isSoftwareGl, {
    color: baseColor.clone().offsetHSL(-0.02, 0.02, -0.06),
    roughness: 0.88,
    metalness: 0,
  });

  const trunkH = 2.1 * sy;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12 * sx, 0.22 * sx, trunkH, 10),
    trunkMat,
  );
  trunk.position.y = trunkH / 2;

  const branch1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06 * sx, 0.1 * sx, 1.1 * sy, 8),
    trunkMat,
  );
  branch1.position.set(0.35 * sx, trunkH * 0.82, 0.15 * sz);
  branch1.rotation.z = -0.55;

  const branch2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06 * sx, 0.1 * sx, 1.0 * sy, 8),
    trunkMat,
  );
  branch2.position.set(-0.32 * sx, trunkH * 0.78, -0.18 * sz);
  branch2.rotation.z = 0.52;

  const crownMain = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), canopyMat1);
  crownMain.scale.set(sx * 1.1, sy * 0.85, sz * 1.1);
  crownMain.position.set(0, trunkH + 0.55 * sy, 0);

  const crownEast = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 1), canopyMat2);
  crownEast.scale.set(sx, sy * 0.78, sz);
  crownEast.position.set(0.75 * sx, trunkH + 0.15 * sy, 0.35 * sz);

  const crownWest = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 1), canopyMat3);
  crownWest.scale.set(sx, sy * 0.75, sz);
  crownWest.position.set(-0.7 * sx, trunkH + 0.2 * sy, -0.35 * sz);

  group.add(trunk, branch1, branch2, crownMain, crownEast, crownWest);
  return group;
}

function buildWaterGroup(el: SceneElement, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  const [sx, sy, sz] = el.scale;
  const mat = createMaterial(el, isSoftwareGl);

  const waterMesh = new THREE.Mesh(new THREE.BoxGeometry(sx, Math.max(0.04, sy), sz), mat);
  waterMesh.userData.isWaterSurface = true;
  group.add(waterMesh);

  return group;
}

function buildTrussGroup(el: SceneElement, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  const [sx, sy, sz] = el.scale;
  const mat = createMaterial(el, isSoftwareGl, {
    roughness: el.roughness ?? 0.32,
    metalness: el.metalness ?? 0.78,
  });
  const gussetMat = createMaterial(el, isSoftwareGl, {
    color: new THREE.Color(el.color).multiplyScalar(0.75),
    roughness: 0.42,
    metalness: 0.85,
  });

  const chordThick = Math.max(0.06, Math.min(sy * 0.14, 0.22));
  const webThick = chordThick * 0.72;
  const bays = Math.max(4, Math.min(14, Math.round(sx / Math.max(0.7, sy * 1.1))));
  const bayLen = sx / bays;
  const zOffsets = sz > 0.35 ? [-sz / 2 + chordThick / 2, sz / 2 - chordThick / 2] : [0];

  for (const zOff of zOffsets) {
    const topChord = new THREE.Mesh(new THREE.BoxGeometry(sx, chordThick, chordThick), mat);
    topChord.position.set(0, sy / 2 - chordThick / 2, zOff);
    const botChord = new THREE.Mesh(new THREE.BoxGeometry(sx, chordThick, chordThick), mat);
    botChord.position.set(0, -sy / 2 + chordThick / 2, zOff);
    group.add(topChord, botChord);

    const innerH = Math.max(0.1, sy - chordThick);
    const diagLen = Math.hypot(bayLen, innerH);
    const diagAngle = Math.atan2(innerH, bayLen);

    for (let i = 0; i < bays; i += 1) {
      const xCenter = -sx / 2 + bayLen * (i + 0.5);
      const diag = new THREE.Mesh(
        new THREE.BoxGeometry(diagLen, webThick, webThick),
        mat,
      );
      diag.position.set(xCenter, 0, zOff);
      diag.rotation.z = i % 2 === 0 ? diagAngle : -diagAngle;
      group.add(diag);
    }

    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(chordThick, sy, chordThick), gussetMat);
    leftPost.position.set(-sx / 2 + chordThick / 2, 0, zOff);
    const rightPost = new THREE.Mesh(new THREE.BoxGeometry(chordThick, sy, chordThick), gussetMat);
    rightPost.position.set(sx / 2 - chordThick / 2, 0, zOff);
    group.add(leftPost, rightPost);
  }

  // Cross-bracing struts between front and back truss planes if wide
  if (zOffsets.length === 2) {
    for (let i = 0; i <= bays; i += 2) {
      const xPos = -sx / 2 + bayLen * i;
      const topStrut = new THREE.Mesh(
        new THREE.BoxGeometry(webThick, webThick, sz),
        gussetMat,
      );
      topStrut.position.set(xPos, sy / 2 - chordThick / 2, 0);
      group.add(topStrut);
    }
  }

  return group;
}

function buildIBeamGroup(el: SceneElement, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  const [sx, sy, sz] = el.scale;
  const mat = createMaterial(el, isSoftwareGl, {
    roughness: el.roughness ?? 0.28,
    metalness: el.metalness ?? 0.84,
  });
  const plateMat = createMaterial(el, isSoftwareGl, {
    color: new THREE.Color(el.color).multiplyScalar(0.78),
    roughness: 0.4,
    metalness: 0.88,
  });

  const flangeThick = Math.max(0.03, sy * 0.14);
  const webThick = Math.max(0.03, sz * 0.22);
  const webH = Math.max(0.05, sy - flangeThick * 2);

  const topFlange = new THREE.Mesh(new THREE.BoxGeometry(sx, flangeThick, sz), mat);
  topFlange.position.set(0, sy / 2 - flangeThick / 2, 0);

  const botFlange = new THREE.Mesh(new THREE.BoxGeometry(sx, flangeThick, sz), mat);
  botFlange.position.set(0, -sy / 2 + flangeThick / 2, 0);

  const web = new THREE.Mesh(new THREE.BoxGeometry(sx, webH, webThick), mat);

  group.add(topFlange, botFlange, web);

  // End bearing stiffeners & mid-span web stiffeners
  const stiffenerCount = Math.max(2, Math.min(6, Math.round(sx / 2.2) + 1));
  for (let i = 0; i < stiffenerCount; i += 1) {
    const t = stiffenerCount === 1 ? 0.5 : i / (stiffenerCount - 1);
    const xPos = -sx / 2 + 0.04 + t * Math.max(0.1, sx - 0.08);
    const stiff = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.03, flangeThick * 0.7), webH, sz * 0.92),
      plateMat,
    );
    stiff.position.set(xPos, 0, 0);
    group.add(stiff);
  }

  return group;
}

function buildCableStayGroup(el: SceneElement, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  const [sx, sy, sz] = el.scale;
  const cableMat = createMaterial(el, isSoftwareGl, {
    roughness: el.roughness ?? 0.2,
    metalness: el.metalness ?? 0.9,
  });
  const anchorMat = createMaterial(el, isSoftwareGl, {
    color: new THREE.Color(el.color).multiplyScalar(0.68),
    roughness: 0.42,
    metalness: 0.82,
  });

  const radius = Math.max(0.03, Math.min(0.12, Math.min(sx, sy, sz) * 0.14));
  const start = new THREE.Vector3(-sx / 2, -sy / 2, 0);
  const end = new THREE.Vector3(sx / 2, sy / 2, 0);
  const spanVec = new THREE.Vector3().subVectors(end, start);
  const len = Math.max(0.2, spanVec.length());

  const cable = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 12), cableMat);
  cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), spanVec.normalize());

  const clevisGeo = new THREE.BoxGeometry(radius * 3.4, radius * 3.4, radius * 3.4);
  const anchorA = new THREE.Mesh(clevisGeo, anchorMat);
  anchorA.position.copy(start);
  const anchorB = new THREE.Mesh(clevisGeo, anchorMat);
  anchorB.position.copy(end);

  group.add(cable, anchorA, anchorB);
  return group;
}

function buildFoundationFootingGroup(el: SceneElement, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  const [sx, sy, sz] = el.scale;
  const baseMat = createMaterial(el, isSoftwareGl, {
    roughness: el.roughness ?? 0.88,
    metalness: el.metalness ?? 0.04,
  });
  const capMat = createMaterial(el, isSoftwareGl, {
    color: new THREE.Color(el.color).multiplyScalar(0.88),
    roughness: 0.82,
    metalness: 0.05,
  });

  const padH = sy * 0.55;
  const pedH = sy * 0.45;

  const pad = new THREE.Mesh(new THREE.BoxGeometry(sx, padH, sz), baseMat);
  pad.position.y = -sy / 2 + padH / 2;

  const pedestal = new THREE.Mesh(
    new THREE.BoxGeometry(sx * 0.54, pedH, sz * 0.54),
    capMat,
  );
  pedestal.position.y = -sy / 2 + padH + pedH / 2;

  group.add(pad, pedestal);
  return group;
}

export function buildSceneElementObject(
  el: SceneElement,
  isSoftwareGl: boolean,
): THREE.Object3D {
  const [sx, sy, sz] = el.scale;
  let obj: THREE.Object3D;

  switch (el.type) {
    case 'arch':
      obj = buildArchGroup(el, isSoftwareGl);
      break;
    case 'roof_pitched':
      obj = buildPitchedRoofGroup(el, isSoftwareGl);
      break;
    case 'stairs':
      obj = buildStairsGroup(el, isSoftwareGl);
      break;
    case 'column':
      obj = buildColumnGroup(el, isSoftwareGl);
      break;
    case 'wall_with_window':
      obj = buildWallWithWindowGroup(el, isSoftwareGl);
      break;
    case 'tree':
      obj = buildTreeGroup(el, isSoftwareGl);
      break;
    case 'water':
      obj = buildWaterGroup(el, isSoftwareGl);
      break;
    case 'truss':
      obj = buildTrussGroup(el, isSoftwareGl);
      break;
    case 'ibeam':
      obj = buildIBeamGroup(el, isSoftwareGl);
      break;
    case 'cable_stay':
      obj = buildCableStayGroup(el, isSoftwareGl);
      break;
    case 'foundation_footing':
      obj = buildFoundationFootingGroup(el, isSoftwareGl);
      break;
    case 'cylinder': {
      const mat = createMaterial(el, isSoftwareGl);
      const r = Math.max(0.08, Math.min(sx, sz) / 2);
      const group = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, sy, 28), mat);
      group.add(body);
      obj = group;
      break;
    }
    case 'cone': {
      const mat = createMaterial(el, isSoftwareGl);
      const r = Math.max(0.1, Math.max(sx, sz) / 2);
      const group = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, sy, 28), mat);
      group.add(cone);
      obj = group;
      break;
    }
    case 'sphere': {
      const mat = createMaterial(el, isSoftwareGl);
      const group = new THREE.Group();
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 20), mat);
      sphere.scale.set(sx, sy, sz);
      group.add(sphere);
      obj = group;
      break;
    }
    case 'plane': {
      const mat = createMaterial(el, isSoftwareGl);
      const group = new THREE.Group();
      const deck = new THREE.Mesh(new THREE.BoxGeometry(sx, Math.max(0.06, sy), sz), mat);
      group.add(deck);
      obj = group;
      break;
    }
    case 'box':
    default: {
      const mat = createMaterial(el, isSoftwareGl);
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      if (el.isGlass) {
        mesh.renderOrder = 2;
      }
      group.add(mesh);
      obj = group;
      break;
    }
  }

  obj.position.set(el.position[0], el.position[1], el.position[2]);
  obj.rotation.set(el.rotation[0], el.rotation[1], el.rotation[2]);
  obj.userData.elementId = el.id;
  obj.userData.elementLabel = el.label;

  const isTranslucent = Boolean(el.isGlass) || el.type === 'water' || (el.opacity ?? 1) < 0.7;
  applyShadowFlags(obj, !isTranslucent, true);

  return obj;
}

export function applyWireframeToGroup(root: THREE.Object3D, wireframe: boolean) {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if ('wireframe' in m) {
          (m as THREE.MeshStandardMaterial).wireframe = wireframe;
        }
      });
    }
  });
}

export function disposeObject3D(root: THREE.Object3D) {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else if (mesh.material) {
        mesh.material.dispose();
      }
    } else if ((child as THREE.LineSegments).isLineSegments) {
      const line = child as THREE.LineSegments;
      line.geometry?.dispose();
      if (Array.isArray(line.material)) {
        line.material.forEach((m) => m.dispose());
      } else if (line.material) {
        line.material.dispose();
      }
    }
  });
}
