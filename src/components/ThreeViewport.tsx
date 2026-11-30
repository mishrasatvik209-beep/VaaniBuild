import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SceneElement, StudioSceneState } from '../types/studio';
import {
  applyWireframeToGroup,
  buildSceneElementObject,
  createArchitecturalGridTexture,
  disposeObject3D,
  ParsedAtmosphere,
  parseDynamicAtmosphere,
} from '../lib/threeSceneBuilder';
import { exportGroupAsGLB, exportGroupAsOBJ } from '../lib/engineeringAnalysis';

export interface ViewportCadApi {
  exportGLB: (title: string) => Promise<void>;
  exportOBJ: (title: string) => void;
  resetCamera: () => void;
  focusElements: (elementIds: string[]) => void;
}

interface ThreeViewportProps {
  sceneState: StudioSceneState;
  selectedElementId?: string | null;
  highlightedElementIds?: string[];
  showWireframe?: boolean;
  showDimensions?: boolean;
  onCanvasTap?: (elementLabel?: string, elementId?: string) => void;
  onRegisterCadApi?: (api: ViewportCadApi | null) => void;
}

interface TrackedElement {
  id: string;
  signature: string;
  obj: THREE.Object3D;
  targetPos: THREE.Vector3;
  targetRot: THREE.Euler;
  enterProgress: number;
  enterDelay: number;
}

function elementVisualSignature(el: SceneElement): string {
  return [
    el.type,
    el.color,
    el.scale.map((n) => n.toFixed(3)).join(','),
    String(Boolean(el.isGlass)),
    String(el.opacity ?? 1),
    String(el.roughness ?? 0.72),
    String(el.metalness ?? 0.05),
  ].join('|');
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function ThreeViewport({
  sceneState,
  selectedElementId,
  highlightedElementIds = [],
  showWireframe = false,
  showDimensions = false,
  onCanvasTap,
  onRegisterCadApi,
}: ThreeViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onCanvasTapRef = useRef(onCanvasTap);
  onCanvasTapRef.current = onCanvasTap;

  const onRegisterCadApiRef = useRef(onRegisterCadApi);
  onRegisterCadApiRef.current = onRegisterCadApi;

  const showWireframeRef = useRef(showWireframe);
  showWireframeRef.current = showWireframe;

  const highlightedSetRef = useRef<Set<string>>(new Set());
  highlightedSetRef.current = new Set(highlightedElementIds);

  const sceneElementsRef = useRef<SceneElement[]>(sceneState.elements);
  sceneElementsRef.current = sceneState.elements;

  const [webglError, setWebglError] = useState(false);

  const engineRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    elementsGroup: THREE.Group;
    cadOverlayGroup: THREE.Group;
    trackedMap: Map<string, TrackedElement>;
    groundMesh: THREE.Mesh;
    gridMesh: THREE.Mesh;
    sunLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    rimLight: THREE.DirectionalLight;
    targetAtmosphere: ParsedAtmosphere;
    isSoftwareGl: boolean;
    cameraFocusGoal: {
      active: boolean;
      targetLookAt: THREE.Vector3;
      targetCamPos: THREE.Vector3;
    };
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const handleContextRestored = () => {
      setWebglError(false);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const initAtm = parseDynamicAtmosphere(sceneState.atmosphere);
    scene.background = initAtm.skyColor.clone();
    scene.fog = new THREE.FogExp2(initAtm.fogColor.getHex(), initAtm.fogDensity);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.2,
      260,
    );
    camera.position.set(16.5, 11.5, 17.5);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4;
    controls.maxDistance = 68;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.target.set(0, 1.8, 0);
    controls.update();

    const hemiLight = new THREE.HemisphereLight(
      initAtm.hemiSky.getHex(),
      initAtm.hemiGround.getHex(),
      initAtm.hemiIntensity,
    );
    hemiLight.position.set(0, 40, 0);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(
      initAtm.sunColor.getHex(),
      initAtm.sunIntensity,
    );
    sunLight.position.copy(initAtm.sunPosition);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 90;
    const d = 24;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(
      initAtm.rimColor.getHex(),
      initAtm.rimIntensity,
    );
    rimLight.position.set(-18, 12, -20);
    scene.add(rimLight);

    const groundGeo = new THREE.CircleGeometry(140, 64);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: initAtm.groundColor.clone(),
      roughness: 0.94,
      metalness: 0.0,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.y = -0.01;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    const gridTexture = createArchitecturalGridTexture(renderer);
    const gridGeo = new THREE.PlaneGeometry(72, 72);
    gridGeo.rotateX(-Math.PI / 2);
    const gridMat = new THREE.MeshBasicMaterial({
      map: gridTexture,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const gridMesh = new THREE.Mesh(gridGeo, gridMat);
    gridMesh.position.y = 0.004;
    scene.add(gridMesh);

    const elementsGroup = new THREE.Group();
    elementsGroup.name = 'VaaniCAD_Model';
    scene.add(elementsGroup);

    const cadOverlayGroup = new THREE.Group();
    cadOverlayGroup.name = 'VaaniCAD_DimensionGuides';
    scene.add(cadOverlayGroup);

    const trackedMap = new Map<string, TrackedElement>();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        const delta = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;
        renderDirty = false;

        const engine = engineRef.current;
        let needsAnotherFrame = false;

        if (engine) {
          // 1. Smoothly crossfade dynamic atmosphere
          const target = engine.targetAtmosphere;
          const k = 5.5;
          const alpha = 1 - Math.exp(-k * delta);

          if (scene.background instanceof THREE.Color) {
            scene.background.lerp(target.skyColor, alpha);
            const dr = scene.background.r - target.skyColor.r;
            const dg = scene.background.g - target.skyColor.g;
            const db = scene.background.b - target.skyColor.b;
            if (dr * dr + dg * dg + db * db > 0.0002) {
              needsAnotherFrame = true;
            }
          }
          if (scene.fog instanceof THREE.FogExp2) {
            scene.fog.color.lerp(target.fogColor, alpha);
            scene.fog.density = THREE.MathUtils.damp(scene.fog.density, target.fogDensity, k, delta);
          }

          sunLight.color.lerp(target.sunColor, alpha);
          sunLight.intensity = THREE.MathUtils.damp(sunLight.intensity, target.sunIntensity, k, delta);
          sunLight.position.lerp(target.sunPosition, alpha);

          hemiLight.color.lerp(target.hemiSky, alpha);
          hemiLight.groundColor.lerp(target.hemiGround, alpha);
          hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, target.hemiIntensity, k, delta);

          rimLight.color.lerp(target.rimColor, alpha);
          rimLight.intensity = THREE.MathUtils.damp(rimLight.intensity, target.rimIntensity, k, delta);

          (groundMesh.material as THREE.MeshStandardMaterial).color.lerp(target.groundColor, alpha);
          renderer.toneMappingExposure = THREE.MathUtils.damp(
            renderer.toneMappingExposure,
            target.exposure,
            k,
            delta,
          );

          // 2. Live incremental per-element animation & transform morphing
          for (const item of engine.trackedMap.values()) {
            if (item.enterDelay > 0) {
              item.enterDelay = Math.max(0, item.enterDelay - delta);
              item.obj.scale.setScalar(0.001);
              needsAnotherFrame = true;
              continue;
            }

            if (item.enterProgress < 0.999) {
              item.enterProgress = THREE.MathUtils.damp(item.enterProgress, 1, 8.5, delta);
              const s = 0.04 + 0.96 * item.enterProgress;
              item.obj.scale.setScalar(s);
              needsAnotherFrame = true;
            } else {
              item.obj.scale.setScalar(1);
            }

            const posDistSq = item.obj.position.distanceToSquared(item.targetPos);
            if (posDistSq > 0.0001) {
              item.obj.position.x = THREE.MathUtils.damp(item.obj.position.x, item.targetPos.x, 8.5, delta);
              item.obj.position.y = THREE.MathUtils.damp(item.obj.position.y, item.targetPos.y, 8.5, delta);
              item.obj.position.z = THREE.MathUtils.damp(item.obj.position.z, item.targetPos.z, 8.5, delta);
              needsAnotherFrame = true;
            } else {
              item.obj.position.copy(item.targetPos);
            }

            const rotDelta =
              Math.abs(item.obj.rotation.x - item.targetRot.x) +
              Math.abs(item.obj.rotation.y - item.targetRot.y) +
              Math.abs(item.obj.rotation.z - item.targetRot.z);
            if (rotDelta > 0.001) {
              item.obj.rotation.x = THREE.MathUtils.damp(item.obj.rotation.x, item.targetRot.x, 8.5, delta);
              item.obj.rotation.y = THREE.MathUtils.damp(item.obj.rotation.y, item.targetRot.y, 8.5, delta);
              item.obj.rotation.z = THREE.MathUtils.damp(item.obj.rotation.z, item.targetRot.z, 8.5, delta);
              needsAnotherFrame = true;
            } else {
              item.obj.rotation.copy(item.targetRot);
            }

            // 3. Live Find highlight emissive pulse on matched architectural elements
            const isHighlighted = highlightedSetRef.current.has(item.id);
            const pulse = isHighlighted ? 0.34 + 0.18 * Math.sin(now * 0.0055) : 0;
            item.obj.traverse((child) => {
              const mesh = child as THREE.Mesh;
              if (!mesh.isMesh) return;
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const mat of mats) {
                const std = mat as THREE.MeshStandardMaterial;
                if (!std || !('emissive' in std)) continue;
                if (isHighlighted) {
                  if (std.userData.__vaaniOrigEmissive === undefined) {
                    std.userData.__vaaniOrigEmissive = std.emissive.getHex();
                    std.userData.__vaaniOrigEmissiveIntensity = std.emissiveIntensity ?? 1;
                  }
                  std.emissive.setHex(0x06b6d4);
                  std.emissiveIntensity = pulse;
                } else if (std.userData.__vaaniOrigEmissive !== undefined) {
                  std.emissive.setHex(std.userData.__vaaniOrigEmissive as number);
                  std.emissiveIntensity = (std.userData.__vaaniOrigEmissiveIntensity as number) ?? 1;
                  delete std.userData.__vaaniOrigEmissive;
                  delete std.userData.__vaaniOrigEmissiveIntensity;
                }
              }
            });
            if (isHighlighted) {
              needsAnotherFrame = true;
            }
          }

          // Smooth camera framing when Find locates elements
          if (engine.cameraFocusGoal.active) {
            const lookDist = controls.target.distanceToSquared(engine.cameraFocusGoal.targetLookAt);
            const camDist = camera.position.distanceToSquared(engine.cameraFocusGoal.targetCamPos);
            if (lookDist > 0.004 || camDist > 0.01) {
              controls.target.lerp(engine.cameraFocusGoal.targetLookAt, 1 - Math.exp(-6.5 * delta));
              camera.position.lerp(engine.cameraFocusGoal.targetCamPos, 1 - Math.exp(-6.5 * delta));
              needsAnotherFrame = true;
            } else {
              controls.target.copy(engine.cameraFocusGoal.targetLookAt);
              camera.position.copy(engine.cameraFocusGoal.targetCamPos);
              engine.cameraFocusGoal.active = false;
            }
          }
        }

        const controlsChanged = controls.update();
        if (controlsChanged) {
          needsAnotherFrame = true;
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsAnotherFrame) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    };

    const cameraFocusGoal = {
      active: false,
      targetLookAt: new THREE.Vector3(0, 1.8, 0),
      targetCamPos: new THREE.Vector3(16.5, 11.5, 17.5),
    };

    engineRef.current = {
      scene,
      camera,
      renderer,
      controls,
      elementsGroup,
      cadOverlayGroup,
      trackedMap,
      groundMesh,
      gridMesh,
      sunLight,
      hemiLight,
      rimLight,
      targetAtmosphere: initAtm,
      isSoftwareGl,
      cameraFocusGoal,
      requestRender,
    };

    onRegisterCadApiRef.current?.({
      exportGLB: (title: string) => exportGroupAsGLB(elementsGroup, title),
      exportOBJ: (title: string) => exportGroupAsOBJ(elementsGroup, title),
      resetCamera: () => {
        cameraFocusGoal.active = false;
        camera.position.set(16.5, 11.5, 17.5);
        controls.target.set(0, 1.8, 0);
        controls.update();
        requestRender();
      },
      focusElements: (elementIds: string[]) => {
        if (!elementIds || elementIds.length === 0) return;
        const matched = sceneElementsRef.current.filter((e) => elementIds.includes(e.id));
        if (matched.length === 0) return;

        const focusBox = new THREE.Box3();
        for (const el of matched) {
          const [px, py, pz] = el.position;
          const [sx, sy, sz] = el.scale;
          const minY = el.type === 'tree' ? py : py - sy / 2;
          const maxY = el.type === 'tree' ? py + sy * 3 : py + sy / 2;
          focusBox.expandByPoint(new THREE.Vector3(px - sx / 2, minY, pz - sz / 2));
          focusBox.expandByPoint(new THREE.Vector3(px + sx / 2, maxY, pz + sz / 2));
        }
        if (focusBox.isEmpty()) return;

        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        focusBox.getCenter(center);
        focusBox.getSize(size);

        const radius = Math.max(3.5, size.length() * 0.55);
        const dir = camera.position.clone().sub(controls.target);
        if (dir.lengthSq() < 0.01) {
          dir.set(1, 0.7, 1);
        }
        dir.normalize();
        const dist = THREE.MathUtils.clamp(radius * 2.25, 8.5, 36);
        const nextCam = center.clone().addScaledVector(dir, dist);
        nextCam.y = Math.max(4.5, nextCam.y);

        cameraFocusGoal.targetLookAt.copy(center);
        cameraFocusGoal.targetCamPos.copy(nextCam);
        cameraFocusGoal.active = true;
        requestRender();
      },
    });

    const handleControlsStart = () => {
      cameraFocusGoal.active = false;
    };
    const handleControlsChange = () => requestRender();
    controls.addEventListener('start', handleControlsStart);
    controls.addEventListener('change', handleControlsChange);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (dist > 6) return;

      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(elementsGroup.children, true);

      let label: string | undefined;
      let elementId: string | undefined;
      if (hits.length > 0) {
        let curr: THREE.Object3D | null = hits[0].object;
        while (curr && !curr.userData.elementId) {
          curr = curr.parent;
        }
        if (curr?.userData.elementLabel) {
          label = String(curr.userData.elementLabel);
        }
        if (curr?.userData.elementId) {
          elementId = String(curr.userData.elementId);
        }
      }
      onCanvasTapRef.current?.(label, elementId);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);

    requestRender();

    return () => {
      disposed = true;
      onRegisterCadApiRef.current?.(null);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', handleControlsStart);
      controls.removeEventListener('change', handleControlsChange);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);

      controls.dispose();
      disposeObject3D(elementsGroup);
      disposeObject3D(cadOverlayGroup);
      trackedMap.clear();
      groundGeo.dispose();
      groundMat.dispose();
      gridGeo.dispose();
      gridMat.dispose();
      gridTexture.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
      engineRef.current = null;
    };
  }, []);

  // Incremental diff & staggered live build animation when sceneState updates
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    engine.targetAtmosphere = parseDynamicAtmosphere(sceneState.atmosphere);

    const incomingIds = new Set(sceneState.elements.map((e) => e.id));

    // Remove deleted elements
    for (const [id, item] of engine.trackedMap.entries()) {
      if (!incomingIds.has(id)) {
        engine.elementsGroup.remove(item.obj);
        disposeObject3D(item.obj);
        engine.trackedMap.delete(id);
      }
    }

    let newItemIndex = 0;
    const isInitialLoad = engine.trackedMap.size === 0;

    for (const el of sceneState.elements) {
      const sig = elementVisualSignature(el);
      const existing = engine.trackedMap.get(el.id);

      if (existing && existing.signature === sig) {
        // Morph existing element smoothly to new position / rotation
        existing.obj.userData.elementLabel = el.label;
        existing.targetPos.set(el.position[0], el.position[1], el.position[2]);
        existing.targetRot.set(el.rotation[0], el.rotation[1], el.rotation[2]);
      } else {
        if (existing) {
          engine.elementsGroup.remove(existing.obj);
          disposeObject3D(existing.obj);
          engine.trackedMap.delete(el.id);
        }

        const obj = buildSceneElementObject(el, engine.isSoftwareGl);
        if (showWireframeRef.current) {
          applyWireframeToGroup(obj, true);
        }
        const targetPos = new THREE.Vector3(el.position[0], el.position[1], el.position[2]);
        const targetRot = new THREE.Euler(el.rotation[0], el.rotation[1], el.rotation[2]);

        // Start slightly below final Y & scaled down so parts rise into place live
        if (!isInitialLoad) {
          obj.position.set(el.position[0], Math.max(0, el.position[1] - 0.55), el.position[2]);
          obj.scale.setScalar(0.001);
        }

        engine.elementsGroup.add(obj);
        engine.trackedMap.set(el.id, {
          id: el.id,
          signature: sig,
          obj,
          targetPos,
          targetRot,
          enterProgress: isInitialLoad ? 1 : 0,
          enterDelay: isInitialLoad ? 0 : Math.min(0.65, newItemIndex * 0.035),
        });
        newItemIndex += 1;
      }
    }

    engine.requestRender();
  }, [sceneState]);

  // CAD Wireframe Mode Toggle
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    applyWireframeToGroup(engine.elementsGroup, showWireframe);
    engine.requestRender();
  }, [showWireframe]);

  // CAD Dimension Envelope & Selected Element Wireframe Guides
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    while (engine.cadOverlayGroup.children.length > 0) {
      const child = engine.cadOverlayGroup.children[0];
      engine.cadOverlayGroup.remove(child);
      disposeObject3D(child);
    }

    if (showDimensions && sceneState.elements.length > 0) {
      const fullBox = new THREE.Box3();
      for (const el of sceneState.elements) {
        if (el.type === 'tree') continue;
        const [px, py, pz] = el.position;
        const [sx, sy, sz] = el.scale;
        fullBox.expandByPoint(new THREE.Vector3(px - sx / 2, py - sy / 2, pz - sz / 2));
        fullBox.expandByPoint(new THREE.Vector3(px + sx / 2, py + sy / 2, pz + sz / 2));
      }
      if (!fullBox.isEmpty()) {
        const envHelper = new THREE.Box3Helper(fullBox, new THREE.Color('#38bdf8'));
        engine.cadOverlayGroup.add(envHelper);
      }
    }

    if (highlightedElementIds.length > 0) {
      const highlightSet = new Set(highlightedElementIds);
      for (const el of sceneState.elements) {
        if (!highlightSet.has(el.id)) continue;
        const [px, py, pz] = el.position;
        const [sx, sy, sz] = el.scale;
        const minY = el.type === 'tree' ? py : py - sy / 2;
        const maxY = el.type === 'tree' ? py + sy * 3 : py + sy / 2;
        const findBox = new THREE.Box3(
          new THREE.Vector3(px - sx / 2 - 0.08, minY - 0.08, pz - sz / 2 - 0.08),
          new THREE.Vector3(px + sx / 2 + 0.08, maxY + 0.08, pz + sz / 2 + 0.08),
        );
        const findHelper = new THREE.Box3Helper(findBox, new THREE.Color('#22d3ee'));
        engine.cadOverlayGroup.add(findHelper);
      }
    }

    if (selectedElementId) {
      const el = sceneState.elements.find((item) => item.id === selectedElementId);
      if (el) {
        const [px, py, pz] = el.position;
        const [sx, sy, sz] = el.scale;
        const minY = el.type === 'tree' ? py : py - sy / 2;
        const maxY = el.type === 'tree' ? py + sy * 3 : py + sy / 2;
        const selBox = new THREE.Box3(
          new THREE.Vector3(px - sx / 2 - 0.04, minY - 0.04, pz - sz / 2 - 0.04),
          new THREE.Vector3(px + sx / 2 + 0.04, maxY + 0.04, pz + sz / 2 + 0.04),
        );
        const selHelper = new THREE.Box3Helper(selBox, new THREE.Color('#fbbf24'));
        engine.cadOverlayGroup.add(selHelper);
      }
    }

    engine.requestRender();
  }, [selectedElementId, highlightedElementIds, showDimensions, sceneState]);

  if (webglError) {
    return (
      <div className="fixed inset-0 w-screen h-screen bg-slate-950 flex items-center justify-center p-8 text-center">
        <div className="max-w-md space-y-3 bg-slate-900/90 border border-white/10 rounded-2xl p-6">
          <h2 className="font-display text-xl font-semibold text-white">
            3D Viewport Paused
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            WebGL rendering is temporarily unavailable in this browser context. Reload or enable hardware graphics acceleration to inspect the 3D studio model.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-label="Interactive 3D architectural design viewport"
      className="fixed inset-0 w-screen h-screen cursor-grab active:cursor-grabbing select-none"
    />
  );
}
