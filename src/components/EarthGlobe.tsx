import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CountryFeatureRecord, GlobeThemeMode } from '../types';
import {
  buildBorderLineGeometry,
  findCountryAtLatLon,
  latLonToVector3,
  paintEarthColorCanvas,
  paintEarthRoughnessCanvas,
  WORLD_COUNTRIES,
} from '../utils/globeGeometry';

interface EarthGlobeProps {
  theme: GlobeThemeMode;
  autoRotate: boolean;
  showGraticule: boolean;
  selectedCountry: CountryFeatureRecord | null;
  zoomCommand: { type: 'in' | 'out' | 'reset'; seq: number } | null;
  onSelectCountry: (country: CountryFeatureRecord) => void;
}

interface HoverTooltip {
  country: CountryFeatureRecord;
  x: number;
  y: number;
}

const EARTH_RADIUS = 2;
const _upVec = new THREE.Vector3(0, 1, 0);
const _normalVec = new THREE.Vector3();
const _targetCamVec = new THREE.Vector3();
const _currentDir = new THREE.Vector3();
const _targetDir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _scaleVec = new THREE.Vector3(1, 1, 1);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function EarthGlobe({
  theme,
  autoRotate,
  showGraticule,
  selectedCountry,
  zoomCommand,
  onSelectCountry,
}: EarthGlobeProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [tooltip, setTooltip] = useState<HoverTooltip | null>(null);

  const themeRef = useRef(theme);
  const autoRotateRef = useRef(autoRotate);
  const showGraticuleRef = useRef(showGraticule);
  const selectedIdRef = useRef<string | null>(selectedCountry?.id ?? null);
  const hoveredIdRef = useRef<string | null>(null);
  const onSelectRef = useRef(onSelectCountry);

  const repaintTextureRef = useRef<(() => void) | null>(null);
  const syncThemeRef = useRef<(() => void) | null>(null);
  const flyToCountryRef = useRef<((country: CountryFeatureRecord) => void) | null>(null);
  const applyZoomRef = useRef<((type: 'in' | 'out' | 'reset') => void) | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelectCountry;
  }, [onSelectCountry]);

  useEffect(() => {
    themeRef.current = theme;
    syncThemeRef.current?.();
    repaintTextureRef.current?.();
  }, [theme]);

  useEffect(() => {
    showGraticuleRef.current = showGraticule;
    repaintTextureRef.current?.();
  }, [showGraticule]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    selectedIdRef.current = selectedCountry?.id ?? null;
    repaintTextureRef.current?.();
    if (selectedCountry) {
      flyToCountryRef.current?.(selectedCountry);
    }
  }, [selectedCountry]);

  useEffect(() => {
    if (!zoomCommand) return;
    applyZoomRef.current?.(zoomCommand.type);
  }, [zoomCommand]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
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
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      120
    );
    // Start centered nicely around Europe / Africa / Atlantic
    latLonToVector3(18, 8, 5.6, camera.position);
    camera.lookAt(0, 0, 0);

    // Studio Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Balanced 3-point warm/cool lighting
    const hemiLight = new THREE.HemisphereLight(0xcbe4ff, 0x0f172a, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e6, 2.2);
    keyLight.position.set(6, 4, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rimLight.position.set(-6, -2, -5);
    scene.add(rimLight);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.rotateSpeed = 0.65;
    controls.zoomSpeed = 0.85;
    controls.minDistance = 2.75;
    controls.maxDistance = 8.5;
    controls.autoRotateSpeed = 0.45;

    // Globe Group
    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    // Procedural Color & Roughness CanvasTextures
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = 2048;
    colorCanvas.height = 1024;
    paintEarthColorCanvas(
      colorCanvas,
      themeRef.current,
      selectedIdRef.current,
      hoveredIdRef.current,
      showGraticuleRef.current
    );

    const colorTexture = new THREE.CanvasTexture(colorCanvas);
    colorTexture.colorSpace = THREE.SRGBColorSpace;
    colorTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    colorTexture.needsUpdate = true;

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = 1024;
    roughCanvas.height = 512;
    paintEarthRoughnessCanvas(roughCanvas);
    const roughTexture = new THREE.CanvasTexture(roughCanvas);
    roughTexture.needsUpdate = true;

    const earthGeometry = new THREE.SphereGeometry(EARTH_RADIUS, 96, 64);
    const earthMaterial = new THREE.MeshStandardMaterial({
      map: colorTexture,
      roughnessMap: roughTexture,
      roughness: 0.9,
      metalness: 0.06,
      envMapIntensity: 0.55,
    });
    const earthMesh = new THREE.Mesh(earthGeometry, earthMaterial);
    globeGroup.add(earthMesh);

    // Crisp Vector Borders Overlay
    const borderGeometry = buildBorderLineGeometry(EARTH_RADIUS + 0.004);
    const borderMaterial = new THREE.LineBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.45,
    });
    const borderLines = new THREE.LineSegments(borderGeometry, borderMaterial);
    globeGroup.add(borderLines);

    // Soft Atmospheric Fresnel Shell
    const atmosGeometry = new THREE.SphereGeometry(EARTH_RADIUS * 1.045, 64, 48);
    const atmosMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0x38bdf8) },
        uIntensity: { value: 0.65 },
      },
      vertexShader: `
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        uniform vec3 uColor;
        uniform float uIntensity;
        void main() {
          float rim = pow(0.66 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.0);
          gl_FragColor = vec4(uColor, clamp(rim * uIntensity, 0.0, 0.65));
        }
      `,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    const atmosMesh = new THREE.Mesh(atmosGeometry, atmosMaterial);
    globeGroup.add(atmosMesh);

    // Instanced Country Centroid Nodes
    const dotGeometry = new THREE.SphereGeometry(0.013, 10, 10);
    const dotMaterial = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.35,
      metalness: 0.1,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.25,
    });
    const countryDots = new THREE.InstancedMesh(
      dotGeometry,
      dotMaterial,
      WORLD_COUNTRIES.length
    );
    WORLD_COUNTRIES.forEach((c, idx) => {
      latLonToVector3(c.centroid.lat, c.centroid.lon, EARTH_RADIUS + 0.008, _normalVec);
      _mat4.compose(_normalVec, _quat.identity(), _scaleVec);
      countryDots.setMatrixAt(idx, _mat4);
    });
    countryDots.instanceMatrix.needsUpdate = true;
    countryDots.computeBoundingSphere();
    globeGroup.add(countryDots);

    // Composite 4-part Selected Country Beacon Group
    const beaconGroup = new THREE.Group();
    beaconGroup.visible = false;

    const beaconBaseMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.25,
      metalness: 0.85,
    });
    const beaconHeadMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.2,
    });

    const baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.042, 0.01, 24),
      beaconBaseMat
    );
    baseDisc.position.y = 0.005;

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.056, 0.005, 10, 32),
      beaconBaseMat
    );
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 0.008;

    const needleStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.009, 0.13, 12),
      beaconBaseMat
    );
    needleStem.position.y = 0.07;

    const beaconOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 16, 16),
      beaconHeadMat
    );
    beaconOrb.position.y = 0.145;

    beaconGroup.add(baseDisc, outerRing, needleStem, beaconOrb);
    globeGroup.add(beaconGroup);

    // Procedural Starfield
    const starCount = 900;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 24 + Math.random() * 24;
      const theta = Math.acos(2 * Math.random() - 1);
      const phi = Math.random() * Math.PI * 2;
      starPositions[i * 3] = r * Math.sin(theta) * Math.cos(phi);
      starPositions[i * 3 + 1] = r * Math.cos(theta);
      starPositions[i * 3 + 2] = r * Math.sin(theta) * Math.sin(phi);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 0.11,
      transparent: true,
      opacity: 0.65,
      sizeAttenuation: true,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // Fly-to animation state
    let flyActive = false;
    let flyDistance = 4.4;
    const flyTargetDir = new THREE.Vector3();

    const updateBeaconPosition = (country: CountryFeatureRecord | null) => {
      if (!country) {
        beaconGroup.visible = false;
        return;
      }
      latLonToVector3(
        country.centroid.lat,
        country.centroid.lon,
        EARTH_RADIUS + 0.004,
        _normalVec
      );
      beaconGroup.position.copy(_normalVec);
      _normalVec.normalize();
      beaconGroup.quaternion.setFromUnitVectors(_upVec, _normalVec);
      beaconGroup.visible = true;
    };

    updateBeaconPosition(selectedCountry);

    const syncThemeVisuals = () => {
      const t = themeRef.current;
      if (t === 'carto') {
        scene.background = new THREE.Color(0xeef3f7);
        starField.visible = false;
        atmosMaterial.uniforms.uColor.value.setHex(0x60a5fa);
        atmosMaterial.uniforms.uIntensity.value = 0.25;
        borderMaterial.color.setHex(0x475569);
        borderMaterial.opacity = 0.42;
        dotMaterial.color.setHex(0x1e293b);
        dotMaterial.emissive.setHex(0x0284c7);
      } else if (t === 'nocturne') {
        scene.background = new THREE.Color(0x020617);
        starField.visible = true;
        atmosMaterial.uniforms.uColor.value.setHex(0x0ea5e9);
        atmosMaterial.uniforms.uIntensity.value = 0.8;
        borderMaterial.color.setHex(0x38bdf8);
        borderMaterial.opacity = 0.42;
        dotMaterial.color.setHex(0xe0f2fe);
        dotMaterial.emissive.setHex(0x0ea5e9);
      } else {
        scene.background = new THREE.Color(0x040b18);
        starField.visible = true;
        atmosMaterial.uniforms.uColor.value.setHex(0x38bdf8);
        atmosMaterial.uniforms.uIntensity.value = 0.58;
        borderMaterial.color.setHex(0x0f172a);
        borderMaterial.opacity = 0.45;
        dotMaterial.color.setHex(0xf8fafc);
        dotMaterial.emissive.setHex(0xf59e0b);
      }
    };
    syncThemeVisuals();

    // Need-render scheduling (active during interactions, autoRotate, or flyTo)
    let frameId = 0;
    let isDisposed = false;
    let renderScheduled = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const scheduleFrame = () => {
      if (isDisposed || renderScheduled) return;
      renderScheduled = true;
      frameId = requestAnimationFrame(tick);
    };

    const tick = (now: number) => {
      renderScheduled = false;
      if (isDisposed) return;

      const delta = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      let needsNext = false;

      if (flyActive) {
        _currentDir.copy(camera.position).normalize();
        _targetDir.copy(flyTargetDir).normalize();
        const factor = 1 - Math.exp(-5.5 * delta);
        _currentDir.lerp(_targetDir, factor).normalize();

        const currDist = camera.position.length();
        const nextDist = THREE.MathUtils.damp(currDist, flyDistance, 5.5, delta);
        _targetCamVec.copy(_currentDir).multiplyScalar(nextDist);
        camera.position.copy(_targetCamVec);

        if (_currentDir.angleTo(_targetDir) < 0.008 && Math.abs(nextDist - flyDistance) < 0.02) {
          flyActive = false;
        } else {
          needsNext = true;
        }
      }

      controls.autoRotate = !flyActive && autoRotateRef.current && !isSoftwareGl;
      const controlsUpdated = controls.update();
      if (controlsUpdated || controls.autoRotate) {
        needsNext = true;
      }

      renderer.render(scene, camera);

      if (needsNext) {
        if (isSoftwareGl) {
          afterDraw(() => scheduleFrame());
        } else {
          scheduleFrame();
        }
      }
    };

    repaintTextureRef.current = () => {
      paintEarthColorCanvas(
        colorCanvas,
        themeRef.current,
        selectedIdRef.current,
        hoveredIdRef.current,
        showGraticuleRef.current
      );
      colorTexture.needsUpdate = true;
      updateBeaconPosition(
        WORLD_COUNTRIES.find((c) => c.id === selectedIdRef.current) ?? null
      );
      scheduleFrame();
    };

    syncThemeRef.current = () => {
      syncThemeVisuals();
      scheduleFrame();
    };

    flyToCountryRef.current = (country: CountryFeatureRecord) => {
      latLonToVector3(country.centroid.lat, country.centroid.lon, 1, flyTargetDir);
      flyTargetDir.normalize();
      const currentDist = camera.position.length();
      flyDistance = THREE.MathUtils.clamp(currentDist, 3.45, 4.45);
      flyActive = true;
      updateBeaconPosition(country);
      scheduleFrame();
    };

    applyZoomRef.current = (type: 'in' | 'out' | 'reset') => {
      flyActive = false;
      if (type === 'reset') {
        latLonToVector3(18, 8, 1, flyTargetDir);
        flyTargetDir.normalize();
        flyDistance = 5.6;
        flyActive = true;
        scheduleFrame();
        return;
      }
      const currDist = camera.position.length();
      const targetDist =
        type === 'in'
          ? Math.max(controls.minDistance, currDist * 0.82)
          : Math.min(controls.maxDistance, currDist * 1.22);
      camera.position.setLength(targetDist);
      controls.update();
      scheduleFrame();
    };

    controls.addEventListener('start', () => {
      flyActive = false;
    });
    controls.addEventListener('change', () => {
      scheduleFrame();
    });

    // Raycasting for country hover & click
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverTime = 0;

    const getLatLonFromPointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(earthMesh, false);
      if (!hits.length || !hits[0].uv) return null;

      const uv = hits[0].uv;
      const lon = uv.x * 360 - 180;
      const lat = uv.y * 180 - 90;
      return { lat, lon };
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTime < 35) return;
      lastHoverTime = now;

      const coords = getLatLonFromPointer(e.clientX, e.clientY);
      if (!coords) {
        if (hoveredIdRef.current !== null) {
          hoveredIdRef.current = null;
          repaintTextureRef.current?.();
        }
        renderer.domElement.style.cursor = 'grab';
        setTooltip(null);
        return;
      }

      const country = findCountryAtLatLon(coords.lat, coords.lon);
      if (country) {
        renderer.domElement.style.cursor = 'pointer';
        if (hoveredIdRef.current !== country.id) {
          hoveredIdRef.current = country.id;
          repaintTextureRef.current?.();
        }
        setTooltip({ country, x: e.clientX, y: e.clientY });
      } else {
        renderer.domElement.style.cursor = 'grab';
        if (hoveredIdRef.current !== null) {
          hoveredIdRef.current = null;
          repaintTextureRef.current?.();
        }
        setTooltip(null);
      }
    };

    const handlePointerLeave = () => {
      if (hoveredIdRef.current !== null) {
        hoveredIdRef.current = null;
        repaintTextureRef.current?.();
      }
      setTooltip(null);
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return;

      const coords = getLatLonFromPointer(e.clientX, e.clientY);
      if (!coords) return;
      const country = findCountryAtLatLon(coords.lat, coords.lon);
      if (country) {
        onSelectRef.current(country);
      }
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', handlePointerDown);
    domEl.addEventListener('pointermove', handlePointerMove);
    domEl.addEventListener('pointerleave', handlePointerLeave);
    domEl.addEventListener('pointerup', handlePointerUp);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      setWebglError(true);
    };
    const handleContextRestored = () => {
      setWebglError(false);
      scheduleFrame();
    };
    domEl.addEventListener('webglcontextlost', handleContextLost);
    domEl.addEventListener('webglcontextrestored', handleContextRestored);

    const handleResize = () => {
      if (!container || isDisposed) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      scheduleFrame();
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    scheduleFrame();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      domEl.removeEventListener('pointerdown', handlePointerDown);
      domEl.removeEventListener('pointermove', handlePointerMove);
      domEl.removeEventListener('pointerleave', handlePointerLeave);
      domEl.removeEventListener('pointerup', handlePointerUp);
      domEl.removeEventListener('webglcontextlost', handleContextLost);
      domEl.removeEventListener('webglcontextrestored', handleContextRestored);

      controls.dispose();
      earthGeometry.dispose();
      earthMaterial.dispose();
      colorTexture.dispose();
      roughTexture.dispose();
      borderGeometry.dispose();
      borderMaterial.dispose();
      atmosGeometry.dispose();
      atmosMaterial.dispose();
      dotGeometry.dispose();
      dotMaterial.dispose();
      beaconGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
        }
      });
      beaconBaseMat.dispose();
      beaconHeadMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-slate-950 text-slate-100">
        <h2 className="font-display text-xl font-semibold">
          Rendu 3D WebGL indisponible
        </h2>
        <p className="text-sm text-slate-400 mt-2 max-w-md">
          Votre navigateur n’a pas pu initialiser le contexte WebGL. Utilisez l’annuaire mondial ci-dessus pour parcourir l’ensemble des {WORLD_COUNTRIES.length} pays.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" />

      {tooltip && (
        <div
          className="fixed z-20 pointer-events-none px-3 py-1.5 rounded-lg border border-slate-700/80 bg-slate-950/90 text-slate-100 text-xs shadow-lg"
          style={{
            left: Math.min(window.innerWidth - 220, tooltip.x + 14),
            top: Math.max(72, tooltip.y - 42),
          }}
        >
          <p className="font-semibold text-white">{tooltip.country.meta.nameFr}</p>
          <p className="text-slate-400">
            {tooltip.country.meta.continent} · {tooltip.country.meta.capital}
          </p>
        </div>
      )}
    </div>
  );
}
