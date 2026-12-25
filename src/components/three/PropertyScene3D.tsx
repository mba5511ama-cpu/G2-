import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Compass, Layers, RotateCcw, Sun } from 'lucide-react';
import type { PropertyListing } from '../../types/b2';
import { buildPropertyModel, createBuildingMaterials } from './buildingModels';
import { createArchitecturalTextures } from './proceduralTextures';

type CameraPreset = 'hero' | 'front' | 'top';
type SunMood = 'morning' | 'noon' | 'sunset';

interface PropertyScene3DProps {
  properties: PropertyListing[];
  selectedId?: string | null;
  onSelectProperty?: (id: string) => void;
  mode: 'single' | 'district';
  heightClassName?: string;
}

const SUN_CONFIG: Record<SunMood, { color: number; pos: [number, number, number]; intensity: number; bg: number }> = {
  morning: { color: 0xffecd0, pos: [14, 14, 10], intensity: 2.15, bg: 0xd6e0ea },
  noon: { color: 0xffffff, pos: [8, 22, 8], intensity: 2.35, bg: 0xdce5ee },
  sunset: { color: 0xffb878, pos: [-16, 8, 12], intensity: 2.2, bg: 0xd8cfc7 },
};

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function PropertyScene3D({
  properties,
  selectedId = null,
  onSelectProperty,
  mode,
  heightClassName = 'h-[360px] sm:h-[420px]',
}: PropertyScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<CameraPreset>('hero');
  const [sunMood, setSunMood] = useState<SunMood>('morning');
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [dockOpen, setDockOpen] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  const onSelectRef = useRef(onSelectProperty);
  onSelectRef.current = onSelectProperty;

  const controlsApiRef = useRef<{
    setPreset: (p: CameraPreset) => void;
    setSunMood: (m: SunMood) => void;
    setExplode: (v: number) => void;
  } | null>(null);

  const propertiesKey = properties.map((p) => `${p.id}:${p.category}:${p.floors}`).join('|');

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 260);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SUN_CONFIG.morning.bg);
    scene.fog = new THREE.FogExp2(SUN_CONFIG.morning.bg, mode === 'district' ? 0.018 : 0.024);

    // Procedural RoomEnvironment reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 160);
    const initialDist = mode === 'district' ? 21 : 10.5;
    camera.position.set(initialDist * 0.78, initialDist * 0.56, initialDist * 0.85);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = mode === 'district' ? 8 : 5;
    controls.maxDistance = mode === 'district' ? 42 : 22;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.target.set(0, mode === 'district' ? 1.4 : 1.8, 0);

    // Three-point warm/cool lighting rig
    const hemi = new THREE.HemisphereLight(0xd9e8f5, 0x8d8272, 0.55);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(SUN_CONFIG.morning.color, SUN_CONFIG.morning.intensity);
    keyLight.position.set(...SUN_CONFIG.morning.pos);
    keyLight.castShadow = !isSoftwareGl;
    const shadowBound = mode === 'district' ? 22 : 10;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -shadowBound;
    keyLight.shadow.camera.right = shadowBound;
    keyLight.shadow.camera.top = shadowBound;
    keyLight.shadow.camera.bottom = -shadowBound;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 55;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xa3c4dc, 0.55);
    rimLight.position.set(-12, 8, -10);
    scene.add(rimLight);

    // Procedural materials & site plane
    const textures = createArchitecturalTextures(renderer.capabilities.getMaxAnisotropy());
    const mats = createBuildingMaterials(textures, isSoftwareGl);

    const siteRadius = mode === 'district' ? 54 : 34;
    const sitePlane = new THREE.Mesh(
      new THREE.CircleGeometry(siteRadius, 48),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.plazaGridMap,
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    sitePlane.rotation.x = -Math.PI / 2;
    sitePlane.receiveShadow = true;
    scene.add(sitePlane);

    // Build single or district properties
    const builtModels: ReturnType<typeof buildPropertyModel>[] = [];
    const hitBoxes: THREE.Object3D[] = [];

    const count = properties.length;
    const cols = mode === 'district' ? Math.ceil(Math.sqrt(Math.max(count, 1))) : 1;
    const spacingX = 7.4;
    const spacingZ = 6.8;

    properties.forEach((prop, idx) => {
      const built = buildPropertyModel(
        prop.category,
        prop.floors,
        mats,
        prop.id,
        mode === 'district' && prop.id === selectedId
      );
      if (mode === 'district') {
        const row = Math.floor(idx / cols);
        const col = idx % cols;
        const totalRows = Math.ceil(count / cols);
        built.group.position.set(
          (col - (cols - 1) / 2) * spacingX,
          0,
          (row - (totalRows - 1) / 2) * spacingZ
        );
      }
      scene.add(built.group);
      builtModels.push(built);
      hitBoxes.push(built.hitBox);
    });

    // Camera transition state
    let transitionTargetPos: THREE.Vector3 | null = null;
    let transitionTargetLook: THREE.Vector3 | null = null;
    let explodeTarget = 0;
    let explodeCurrent = 0;
    let lastTime = performance.now();

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        const dt = Math.min((now - lastTime) / 1000, 0.08);
        lastTime = now;
        renderDirty = false;

        let needsMore = false;

        if (transitionTargetPos && transitionTargetLook) {
          if (isSoftwareGl) {
            camera.position.copy(transitionTargetPos);
            controls.target.copy(transitionTargetLook);
            transitionTargetPos = null;
            transitionTargetLook = null;
          } else {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, transitionTargetPos.x, 7, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, transitionTargetPos.y, 7, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, transitionTargetPos.z, 7, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, transitionTargetLook.x, 7, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, transitionTargetLook.y, 7, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, transitionTargetLook.z, 7, dt);
            if (camera.position.distanceTo(transitionTargetPos) < 0.06) {
              transitionTargetPos = null;
              transitionTargetLook = null;
            } else {
              needsMore = true;
            }
          }
        }

        if (Math.abs(explodeCurrent - explodeTarget) > 0.005) {
          explodeCurrent = isSoftwareGl
            ? explodeTarget
            : THREE.MathUtils.damp(explodeCurrent, explodeTarget, 8, dt);
          for (const model of builtModels) {
            for (const layer of model.explodableLayers) {
              layer.object.position.y = layer.baseY + layer.level * explodeCurrent * 1.45;
            }
          }
          if (Math.abs(explodeCurrent - explodeTarget) > 0.005) needsMore = true;
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMore) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const cancelTransition = () => {
      transitionTargetPos = null;
      transitionTargetLook = null;
    };
    controls.addEventListener('start', cancelTransition);
    controls.addEventListener('change', requestRender);

    // Raycast click to select property in district view
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (mode !== 'district' || !onSelectRef.current) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitBoxes, false);
      if (hits.length > 0) {
        const propId = hits[0].object.userData?.propertyId as string | undefined;
        if (propId) onSelectRef.current(propId);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    controlsApiRef.current = {
      setPreset: (p: CameraPreset) => {
        const d = mode === 'district' ? 21 : 10.5;
        const targetY = mode === 'district' ? 1.4 : 1.8;
        if (p === 'hero') {
          transitionTargetPos = new THREE.Vector3(d * 0.78, d * 0.56, d * 0.85);
        } else if (p === 'front') {
          transitionTargetPos = new THREE.Vector3(0, d * 0.34, d * 1.12);
        } else {
          transitionTargetPos = new THREE.Vector3(0.01, d * 1.35, d * 0.25);
        }
        transitionTargetLook = new THREE.Vector3(0, targetY, 0);
        requestRender();
      },
      setSunMood: (m: SunMood) => {
        const cfg = SUN_CONFIG[m];
        keyLight.color.setHex(cfg.color);
        keyLight.intensity = cfg.intensity;
        keyLight.position.set(...cfg.pos);
        (scene.background as THREE.Color).setHex(cfg.bg);
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.setHex(cfg.bg);
        }
        requestRender();
      },
      setExplode: (v: number) => {
        explodeTarget = v;
        requestRender();
      },
    };

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 260);
      const h = Math.max(container.clientHeight, 220);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelTransition);
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      mats.dispose();
      textures.dispose();
      sitePlane.geometry.dispose();
      (sitePlane.material as THREE.Material).dispose();
      envTex.dispose();
      renderer.dispose();
      controlsApiRef.current = null;
    };
  }, [mode, propertiesKey, selectedId]);

  const handlePreset = (p: CameraPreset) => {
    setPreset(p);
    controlsApiRef.current?.setPreset(p);
  };

  const handleSun = (m: SunMood) => {
    setSunMood(m);
    controlsApiRef.current?.setSunMood(m);
  };

  const handleExplode = (v: number) => {
    setExplodeAmount(v);
    controlsApiRef.current?.setExplode(v);
  };

  return (
    <div
      className={`relative w-full ${heightClassName} rounded-2xl overflow-hidden border border-slate-200/80 bg-[#e9f0f5]`}
      data-testid="scene-3d-container"
    >
      <div ref={mountRef} className="w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100/95 text-slate-700 text-sm p-4 text-center">
          تم إيقاف العرض ثلاثي الأبعاد مؤقتاً لتحرير الذاكرة. أعد تحميل الصفحة لاستئنافه.
        </div>
      )}

      {/* Subtle top-right label using solid rgba surface (no backdrop-filter over WebGL) */}
      <div className="b2-webgl-hud absolute top-3 right-3 px-3 py-1.5 rounded-xl text-[11px] font-medium text-slate-700 flex items-center gap-2 pointer-events-none">
        <Compass className="w-3.5 h-3.5 text-b2-petrol" />
        <span>
          {mode === 'district'
            ? 'المخطط المعماري ثلاثي الأبعاد · اضغط على أي مجسم للتفاصيل'
            : 'مجسم معماري تفاعلي · اسحب للتدوير'}
        </span>
      </div>

      {/* Collapsible compact bottom control dock (solid rgba surface, no blur over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[min(94%,640px)] flex flex-col items-center z-10">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="b2-webgl-hud mb-1.5 px-3 py-1 rounded-lg text-[11px] font-medium text-slate-700 hover:text-b2-petrol inline-flex items-center gap-1.5 whitespace-nowrap"
          aria-expanded={dockOpen}
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? 'إخفاء أدوات العرض' : 'إظهار أدوات العرض'}
        </button>

        {dockOpen && (
          <div className="b2-webgl-hud w-full rounded-2xl p-2 sm:p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            {/* Camera view presets */}
            <div className="flex items-center gap-1 bg-slate-200/70 p-0.5 rounded-lg">
              {([
                ['hero', 'منظور'],
                ['front', 'واجهة'],
                ['top', 'علوي'],
              ] as [CameraPreset, string][]).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handlePreset(id)}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                    preset === id
                      ? 'bg-white text-b2-petrol shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Sun mood switcher */}
            <div className="flex items-center gap-1 bg-slate-200/70 p-0.5 rounded-lg">
              <Sun className="w-3.5 h-3.5 text-b2-bronze mx-1 shrink-0" />
              {([
                ['morning', 'صباح'],
                ['noon', 'ظهر'],
                ['sunset', 'غروب'],
              ] as [SunMood, string][]).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSun(id)}
                  className={`px-2 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                    sunMood === id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Exploded floor separation */}
            <label className="flex items-center gap-2 text-slate-700 whitespace-nowrap">
              <Layers className="w-3.5 h-3.5 text-b2-petrol shrink-0" />
              <span className="text-[11px] font-medium">تفكيك الطوابق</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={explodeAmount}
                onChange={(e) => handleExplode(Number(e.target.value))}
                className="w-16 sm:w-20 accent-[#0f4c5c]"
                aria-label="تفكيك الطوابق"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                handlePreset('hero');
                handleExplode(0);
              }}
              className="p-1.5 rounded-lg text-slate-600 hover:text-b2-petrol hover:bg-slate-200/70 transition-colors"
              aria-label="إعادة ضبط زاوية العرض"
              title="إعادة ضبط العرض"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
