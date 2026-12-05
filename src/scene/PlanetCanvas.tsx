import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  getEntityDisplayName,
  TOOL_CONFIGS,
  type BotRole,
  type ClimateBlend,
  type CreatureSpecies,
  type PlanetEntity,
  type RaidState,
  type SatelliteMessage,
  type ToolId,
  type Vec3Tuple,
} from '../simulation/ecosystem';
import { getSeaLevelOffset, isOceanAt } from '../simulation/terrain';
import {
  BIOME_PALETTES,
  createAtmosphereBundle,
  createAuroraBundle,
  createBirdFlock,
  createCelestialBundle,
  createCommunityBotCursors,
  createMessageBannerSprite,
  createPlanetBundle,
  createStarfieldBundle,
  getSurfaceRadiusAt,
  PLANET_RADIUS,
  PlanetAssetLibrary,
} from './planetModels';

export interface InspectedObjectInfo {
  label: string;
  x: number;
  y: number;
}

export interface PlanetCanvasHandle {
  captureScreenshot: () => string | null;
  triggerMeteorVisual: (direction: Vec3Tuple) => void;
  triggerParticleBurst: (direction: Vec3Tuple, colorHex: string, count?: number) => void;
  triggerHeartBurst: (direction: Vec3Tuple) => void;
  dispatchBotApproach: (
    role: BotRole,
    direction: Vec3Tuple,
    onArrive: () => void
  ) => void;
  fireLaserAtBoss: (fromCommunity?: boolean) => void;
  triggerFireworks: () => void;
  triggerPlanetExplosion: () => void;
}

interface PlanetCanvasProps {
  entities: PlanetEntity[];
  satellites: SatelliteMessage[];
  biomeIndex: number;
  climateBlend: ClimateBlend;
  temperature: number;
  hasAurora: boolean;
  hasBirds: boolean;
  activeTool: ToolId | null;
  raid: RaidState | null;
  isExploded: boolean;
  onSurfaceClick: (direction: Vec3Tuple) => void;
  onBossHit: () => void;
  onInspectChange: (info: InspectedObjectInfo | null) => void;
}

interface ManagedEntity {
  id: string;
  kind: PlanetEntity['kind'];
  species?: CreatureSpecies;
  group: THREE.Group;
  targetScale: number;
  spawnTime: number;
  delaySeconds: number;
  direction: THREE.Vector3;
  yaw: number;
  wanderAxis?: THREE.Vector3;
  wanderSpeed?: number;
  nextTurnTime?: number;
  hopPhase?: number;
  nextSpoutTime?: number;
  nightGlowMeshes?: THREE.Mesh[];
  lastNightState?: boolean;
}

interface ManagedSatellite {
  id: string;
  data: SatelliteMessage;
  root: THREE.Group;
  texture: THREE.CanvasTexture;
  spriteMat: THREE.SpriteMaterial;
}

interface ActiveParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;
  initialScale: number;
  isHeart?: boolean;
}

interface ActiveMeteor {
  group: THREE.Group;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  direction: THREE.Vector3;
  age: number;
  duration: number;
  lastTrailTime: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  age: number;
  duration: number;
}

interface LaserBeam {
  mesh: THREE.Mesh;
  age: number;
  duration: number;
}

interface ExplosionShard {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  age: number;
}

const UP = new THREE.Vector3(0, 1, 0);
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpVecC = new THREE.Vector3();
const _tmpQuatA = new THREE.Quaternion();
const _tmpQuatB = new THREE.Quaternion();
const _tmpColor = new THREE.Color();
const _sunDirWorld = new THREE.Vector3(1, 0.35, 0.8).normalize();
const _rotMat = new THREE.Matrix4();

const ATMO_ARID = new THREE.Color('#f59e0b');
const ATMO_SCORCH = new THREE.Color('#ff552b');
const ATMO_FROZEN = new THREE.Color('#bae6fd');

const KEY_NORMAL = new THREE.Color('#fff5e4');
const KEY_SCORCH = new THREE.Color('#ff9d66');
const KEY_FROZEN = new THREE.Color('#e0f2fe');

const HEMI_SKY_NORMAL = new THREE.Color('#7dd3fc');
const HEMI_SKY_SCORCH = new THREE.Color('#fca5a5');
const HEMI_SKY_FROZEN = new THREE.Color('#e0f2fe');

function detectSoftwareWebGL(): boolean {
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

function easeOutElasticPop(t: number): number {
  if (t <= 0) return 0.001;
  if (t >= 1) return 1;
  const p = 0.42;
  return Math.pow(2, -9 * t) * Math.sin(((t - p / 4) * (2 * Math.PI)) / p) + 1;
}

function createHeartGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.06);
  s.bezierCurveTo(0.08, 0.0, 0.09, 0.09, 0.035, 0.1);
  s.bezierCurveTo(0.01, 0.105, 0, 0.075, 0, 0.055);
  s.bezierCurveTo(0, 0.075, -0.01, 0.105, -0.035, 0.1);
  s.bezierCurveTo(-0.09, 0.09, -0.08, 0.0, 0, -0.06);
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.025,
    bevelEnabled: false,
  });
}

export const PlanetCanvas = forwardRef<PlanetCanvasHandle, PlanetCanvasProps>(
  function PlanetCanvas(
    {
      entities,
      satellites,
      biomeIndex,
      climateBlend,
      temperature,
      hasAurora,
      hasBirds,
      activeTool,
      raid,
      isExploded,
      onSurfaceClick,
      onBossHit,
      onInspectChange,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);

    const entitiesRef = useRef(entities);
    const satellitesRef = useRef(satellites);
    const biomeIndexRef = useRef(biomeIndex);
    const climateTargetRef = useRef(climateBlend);
    const tempTargetRef = useRef(temperature);
    const hasAuroraRef = useRef(hasAurora);
    const hasBirdsRef = useRef(hasBirds);
    const activeToolRef = useRef(activeTool);
    const raidRef = useRef(raid);
    const isExplodedRef = useRef(isExploded);
    const onSurfaceClickRef = useRef(onSurfaceClick);
    const onBossHitRef = useRef(onBossHit);
    const onInspectChangeRef = useRef(onInspectChange);

    entitiesRef.current = entities;
    satellitesRef.current = satellites;
    biomeIndexRef.current = biomeIndex;
    climateTargetRef.current = climateBlend;
    tempTargetRef.current = temperature;
    hasAuroraRef.current = hasAurora;
    hasBirdsRef.current = hasBirds;
    activeToolRef.current = activeTool;
    raidRef.current = raid;
    isExplodedRef.current = isExploded;
    onSurfaceClickRef.current = onSurfaceClick;
    onBossHitRef.current = onBossHit;
    onInspectChangeRef.current = onInspectChange;

    const bridgeRef = useRef<{
      captureScreenshot: () => string | null;
      triggerMeteorVisual: (dir: Vec3Tuple) => void;
      triggerParticleBurst: (dir: Vec3Tuple, colorHex: string, count?: number) => void;
      triggerHeartBurst: (dir: Vec3Tuple) => void;
      dispatchBotApproach: (
        role: BotRole,
        direction: Vec3Tuple,
        onArrive: () => void
      ) => void;
      fireLaserAtBoss: (fromCommunity?: boolean) => void;
      triggerFireworks: () => void;
      triggerPlanetExplosion: () => void;
      syncEntities: (list: PlanetEntity[]) => void;
      syncSatellites: (list: SatelliteMessage[]) => void;
      syncRaid: (r: RaidState | null) => void;
      syncBiome: (idx: number) => void;
      syncExploded: (exploded: boolean) => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      captureScreenshot: () => bridgeRef.current?.captureScreenshot() ?? null,
      triggerMeteorVisual: (dir) => bridgeRef.current?.triggerMeteorVisual(dir),
      triggerParticleBurst: (dir, colorHex, count) =>
        bridgeRef.current?.triggerParticleBurst(dir, colorHex, count),
      triggerHeartBurst: (dir) => bridgeRef.current?.triggerHeartBurst(dir),
      dispatchBotApproach: (role, dir, onArrive) =>
        bridgeRef.current?.dispatchBotApproach(role, dir, onArrive),
      fireLaserAtBoss: (fromCommunity) =>
        bridgeRef.current?.fireLaserAtBoss(fromCommunity),
      triggerFireworks: () => bridgeRef.current?.triggerFireworks(),
      triggerPlanetExplosion: () => bridgeRef.current?.triggerPlanetExplosion(),
    }));

    useEffect(() => {
      bridgeRef.current?.syncEntities(entities);
    }, [entities]);

    useEffect(() => {
      bridgeRef.current?.syncSatellites(satellites);
    }, [satellites]);

    useEffect(() => {
      bridgeRef.current?.syncRaid(raid);
    }, [raid]);

    useEffect(() => {
      bridgeRef.current?.syncBiome(biomeIndex);
    }, [biomeIndex]);

    useEffect(() => {
      bridgeRef.current?.syncExploded(isExploded);
    }, [isExploded]);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#070b18');
      scene.fog = new THREE.FogExp2('#070b18', 0.0045);

      /**
       * With PLANET_RADIUS = 6.8 (diameter = 13.6) and fov = 40°:
       * Distance = 25.0 frames the planet at ~77% of desktop viewport height!
       * Mobile portrait frames the planet across ~88% of viewport width without side clipping.
       */
      const computeIdealDistance = (w: number, h: number) => {
        const aspect = w / Math.max(1, h);
        if (aspect < 0.85) {
          return Math.min(44.5, 22.4 / Math.max(aspect, 0.5));
        }
        return 25.0;
      };

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 320);
      const initialDist = computeIdealDistance(width, height);
      camera.position.set(0, initialDist * 0.16, initialDist);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
      );
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';
      container.appendChild(renderer.domElement);

      let envRT: THREE.WebGLRenderTarget | null = null;
      if (!isSoftwareGl) {
        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
        scene.environment = envRT.texture;
        scene.environmentIntensity = 0.34;
        pmremGenerator.dispose();
      }

      // Balanced day/night lighting rig: soft Hemisphere + orbiting Sun Key + opposite Moonlight
      const hemiLight = new THREE.HemisphereLight(
        '#7dd3fc',
        '#142038',
        isSoftwareGl ? 0.78 : 0.56
      );
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight('#fff5e4', 2.25);
      keyLight.position.set(16, 8, 16);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 52;
      keyLight.shadow.camera.left = -9.5;
      keyLight.shadow.camera.right = 9.5;
      keyLight.shadow.camera.top = 9.5;
      keyLight.shadow.camera.bottom = -9.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.03;
      scene.add(keyLight);

      const moonLight = new THREE.DirectionalLight('#60a5fa', 0.42);
      moonLight.position.set(-16, -6, -16);
      scene.add(moonLight);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enablePan = false;
      controls.enableZoom = true;
      controls.enableRotate = true;
      // Allow zooming right down to ~1.5 units from the massive planet surface!
      controls.minDistance = PLANET_RADIUS + 1.55;
      controls.maxDistance = 54.0;
      controls.minPolarAngle = 0.06;
      controls.maxPolarAngle = Math.PI - 0.06;
      controls.rotateSpeed = 0.72;
      controls.zoomSpeed = 0.95;
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.065;
      controls.target.set(0, 0, 0);

      // Planet root group (rotates gently in space)
      const planetRoot = new THREE.Group();
      scene.add(planetRoot);

      const planetBundle = createPlanetBundle();
      planetRoot.add(planetBundle.mesh);
      planetRoot.add(planetBundle.oceanMesh);
      planetRoot.add(planetBundle.collisionSphere);

      const atmosphere = createAtmosphereBundle();
      planetRoot.add(atmosphere.mesh);

      const aurora = createAuroraBundle();
      planetRoot.add(aurora.group);

      const birdFlock = createBirdFlock(8);
      planetRoot.add(birdFlock.root);

      const starfield = createStarfieldBundle();
      scene.add(starfield.points);

      const celestials = createCelestialBundle();
      scene.add(celestials.sunGroup);
      scene.add(celestials.moonGroup);

      const entitiesGroup = new THREE.Group();
      planetRoot.add(entitiesGroup);

      const fxGroup = new THREE.Group();
      planetRoot.add(fxGroup);

      // World-space orbital groups (24 community bot cursors, satellites, raid boss, lasers, debris)
      const orbitGroup = new THREE.Group();
      scene.add(orbitGroup);

      const botsBundle = createCommunityBotCursors(24);
      orbitGroup.add(botsBundle.root);

      const satellitesGroup = new THREE.Group();
      orbitGroup.add(satellitesGroup);

      const bossGroup = new THREE.Group();
      scene.add(bossGroup);

      const worldFxGroup = new THREE.Group();
      scene.add(worldFxGroup);

      const assets = new PlanetAssetLibrary();

      // Surface placement hover reticle
      const reticleGeo = new THREE.RingGeometry(0.2, 0.3, 24);
      const reticleMat = new THREE.MeshBasicMaterial({
        color: '#34d399',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const reticle = new THREE.Mesh(reticleGeo, reticleMat);
      reticle.visible = false;
      reticle.renderOrder = 3;
      planetRoot.add(reticle);

      const particleGeo = new THREE.IcosahedronGeometry(0.068, 0);
      const heartGeo = createHeartGeometry();
      const shockwaveGeo = new THREE.RingGeometry(0.16, 0.32, 24);
      const laserGeo = new THREE.CylinderGeometry(0.048, 0.048, 1, 6);
      const shardGeo = new THREE.TetrahedronGeometry(0.68, 0);

      const managedMap = new Map<string, ManagedEntity>();
      const managedSatellites = new Map<string, ManagedSatellite>();
      const particles: ActiveParticle[] = [];
      const meteors: ActiveMeteor[] = [];
      const shockwaves: ShockwaveRing[] = [];
      const lasers: LaserBeam[] = [];
      const explosionShards: ExplosionShard[] = [];

      let activeBossMesh: THREE.Group | null = null;
      let activeBossId: string | null = null;
      let activeBossKind: RaidState['kind'] | null = null;
      let bossAnchorWorld = new THREE.Vector3(0, 2.4, PLANET_RADIUS + 3.0);
      let bossHitFlash = 0;

      let shakeTrauma = 0;
      let isFirstSync = true;
      let activeBiomeIndex = biomeIndexRef.current;
      let currentTemp = tempTargetRef.current;
      let currentAuroraOpacity = hasAuroraRef.current ? 1 : 0;
      let currentBirdsScale = hasBirdsRef.current ? 1 : 0;
      let botLaserCursorIdx = 0;

      const currentClimate: ClimateBlend = {
        lush: climateTargetRef.current.lush,
        arid: climateTargetRef.current.arid,
        scorching: climateTargetRef.current.scorching,
        frozen: climateTargetRef.current.frozen,
      };
      planetBundle.updateClimateColors(currentClimate, activeBiomeIndex, currentTemp);

      const spawnParticleBurst = (
        direction: Vec3Tuple,
        colorHex: string,
        count = 10,
        verticalBoost = 1.15
      ) => {
        const dir = new THREE.Vector3(direction[0], direction[1], direction[2]).normalize();
        const radius = getSurfaceRadiusAt(dir.x, dir.y, dir.z, currentTemp);
        const origin = dir.clone().multiplyScalar(radius + 0.08);

        const ref = Math.abs(dir.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0);
        const tangent = new THREE.Vector3().crossVectors(ref, dir).normalize();
        const bitangent = new THREE.Vector3().crossVectors(dir, tangent).normalize();

        const baseColor = new THREE.Color(colorHex);
        const clampedCount = Math.min(count, 18);

        for (let i = 0; i < clampedCount; i++) {
          const mat = new THREE.MeshStandardMaterial({
            color: baseColor
              .clone()
              .offsetHSL((Math.random() - 0.5) * 0.08, 0, (Math.random() - 0.5) * 0.14),
            emissive: baseColor,
            emissiveIntensity: 0.45,
            flatShading: true,
            roughness: 0.45,
          });
          const mesh = new THREE.Mesh(particleGeo, mat);
          mesh.position.copy(origin);
          const angle = Math.random() * Math.PI * 2;
          const spread = 0.65 + Math.random() * 1.15;
          const upSpeed = verticalBoost + Math.random() * 1.3;

          const vel = new THREE.Vector3()
            .addScaledVector(dir, upSpeed)
            .addScaledVector(tangent, Math.cos(angle) * spread)
            .addScaledVector(bitangent, Math.sin(angle) * spread);

          const scale = 0.68 + Math.random() * 0.85;
          mesh.scale.setScalar(scale);
          fxGroup.add(mesh);

          particles.push({
            mesh,
            velocity: vel,
            age: 0,
            maxAge: 0.65 + Math.random() * 0.4,
            initialScale: scale,
          });
        }
      };

      const triggerHeartBurst = (direction: Vec3Tuple) => {
        const dir = new THREE.Vector3(direction[0], direction[1], direction[2]).normalize();
        const radius = getSurfaceRadiusAt(dir.x, dir.y, dir.z, currentTemp);
        const origin = dir.clone().multiplyScalar(radius + 0.25);

        const ref = Math.abs(dir.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0);
        const tangent = new THREE.Vector3().crossVectors(ref, dir).normalize();
        const bitangent = new THREE.Vector3().crossVectors(dir, tangent).normalize();

        for (let i = 0; i < 6; i++) {
          const mat = new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? '#f472b6' : '#fb7185',
            side: THREE.DoubleSide,
          });
          const mesh = new THREE.Mesh(heartGeo, mat);
          mesh.position.copy(origin);
          mesh.quaternion.setFromUnitVectors(UP, dir);
          const angle = (i / 6) * Math.PI * 2;
          const vel = new THREE.Vector3()
            .addScaledVector(dir, 1.3 + Math.random() * 0.6)
            .addScaledVector(tangent, Math.cos(angle) * 0.45)
            .addScaledVector(bitangent, Math.sin(angle) * 0.45);
          const scale = 1.4 + Math.random() * 0.5;
          mesh.scale.setScalar(scale);
          fxGroup.add(mesh);

          particles.push({
            mesh,
            velocity: vel,
            age: 0,
            maxAge: 1.35 + Math.random() * 0.35,
            initialScale: scale,
            isHeart: true,
          });
        }
      };

      const spawnWorldBurst = (origin: THREE.Vector3, colorHex: string, count = 14) => {
        const baseColor = new THREE.Color(colorHex);
        for (let i = 0; i < count; i++) {
          const mat = new THREE.MeshBasicMaterial({
            color: baseColor
              .clone()
              .offsetHSL((Math.random() - 0.5) * 0.14, 0, 0),
          });
          const mesh = new THREE.Mesh(particleGeo, mat);
          mesh.position.copy(origin);
          const vel = new THREE.Vector3(
            (Math.random() - 0.5) * 5.2,
            (Math.random() - 0.5) * 5.2,
            (Math.random() - 0.5) * 5.2
          );
          const scale = 1.05 + Math.random() * 1.05;
          mesh.scale.setScalar(scale);
          worldFxGroup.add(mesh);
          particles.push({
            mesh,
            velocity: vel,
            age: 0,
            maxAge: 0.8 + Math.random() * 0.4,
            initialScale: scale,
          });
        }
      };

      const spawnShockwave = (direction: THREE.Vector3, colorHex: string) => {
        const mat = new THREE.MeshBasicMaterial({
          color: colorHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(shockwaveGeo, mat);
        const r = getSurfaceRadiusAt(direction.x, direction.y, direction.z, currentTemp) + 0.06;
        mesh.position.copy(direction).multiplyScalar(r);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
        fxGroup.add(mesh);
        shockwaves.push({ mesh, age: 0, duration: 0.72 });
      };

      const triggerMeteorVisual = (direction: Vec3Tuple) => {
        const dir = new THREE.Vector3(direction[0], direction[1], direction[2]).normalize();
        const surfaceR = getSurfaceRadiusAt(dir.x, dir.y, dir.z, currentTemp);
        const endPos = dir.clone().multiplyScalar(surfaceR + 0.08);

        const ref = Math.abs(dir.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0);
        const tangent = new THREE.Vector3().crossVectors(ref, dir).normalize();
        const startPos = dir
          .clone()
          .multiplyScalar(PLANET_RADIUS + 10.5)
          .addScaledVector(tangent, 3.2);

        const group = assets.createMeteorProjectile();
        group.position.copy(startPos);
        fxGroup.add(group);

        meteors.push({
          group,
          startPos,
          endPos,
          direction: dir,
          age: 0,
          duration: 0.44,
          lastTrailTime: 0,
        });
      };

      /**
       * Makes a matching-role community bot cursor fly right down to the exact surface target
       * before spawning the object, so the planet feels genuinely shared by real live players!
       */
      const dispatchBotApproach = (
        role: BotRole,
        direction: Vec3Tuple,
        onArrive: () => void
      ) => {
        const candidates = botsBundle.items.filter(
          (b) => b.role === role && b.diveState === 'orbit'
        );
        const chosen =
          candidates.length > 0
            ? candidates[Math.floor(Math.random() * candidates.length)]
            : botsBundle.items.find((b) => b.diveState === 'orbit');

        if (!chosen) {
          onArrive();
          return;
        }

        let fired = false;
        const safeArrive = () => {
          if (fired) return;
          fired = true;
          onArrive();
        };

        chosen.diveState = 'diving';
        chosen.diveStartPos.copy(chosen.group.position);
        chosen.diveTargetLocalDir
          .set(direction[0], direction[1], direction[2])
          .normalize();
        chosen.diveProgress = 0;
        chosen.diveDuration = 0.58;
        chosen.onArrive = safeArrive;

        // Safety fallback if browser tab is backgrounded
        window.setTimeout(safeArrive, 1100);
      };

      const fireLaserAtBoss = (fromCommunity = false) => {
        if (!activeBossMesh) return;
        const targetPos = activeBossMesh.position.clone();
        let startPos: THREE.Vector3;
        let color = '#fef08a';

        if (fromCommunity) {
          // Shoot colorful energy laser directly from one of the swarming community bot cursors!
          const bot = botsBundle.items[botLaserCursorIdx % botsBundle.items.length];
          botLaserCursorIdx++;
          startPos = bot.group.position.clone();
          color = bot.colorHex;
        } else {
          const dirToBoss = targetPos.clone().normalize();
          const ref = Math.abs(dirToBoss.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0);
          const t1 = new THREE.Vector3().crossVectors(ref, dirToBoss).normalize();
          const t2 = new THREE.Vector3().crossVectors(dirToBoss, t1).normalize();
          startPos = dirToBoss
            .clone()
            .multiplyScalar(PLANET_RADIUS)
            .addScaledVector(t1, (Math.random() - 0.5) * 1.1)
            .addScaledVector(t2, (Math.random() - 0.5) * 1.1)
            .normalize()
            .multiplyScalar(PLANET_RADIUS);
        }

        const delta = new THREE.Vector3().subVectors(targetPos, startPos);
        const len = delta.length();
        const mid = new THREE.Vector3().addVectors(startPos, targetPos).multiplyScalar(0.5);

        const mat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const beam = new THREE.Mesh(laserGeo, mat);
        beam.position.copy(mid);
        beam.scale.set(fromCommunity ? 0.8 : 1.2, len, fromCommunity ? 0.8 : 1.2);
        beam.quaternion.setFromUnitVectors(UP, delta.normalize());
        worldFxGroup.add(beam);

        lasers.push({ mesh: beam, age: 0, duration: 0.2 });
        bossHitFlash = 1.0;
        spawnWorldBurst(targetPos, color, fromCommunity ? 5 : 9);
      };

      const triggerFireworks = () => {
        const colors = ['#f472b6', '#38bdf8', '#fde047', '#34d399', '#c084fc'];
        for (let i = 0; i < 6; i++) {
          const theta = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
          const y = (Math.random() - 0.5) * 5.6;
          const r = PLANET_RADIUS + 2.6 + Math.random() * 1.6;
          const pos = new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r);
          spawnWorldBurst(pos, colors[i % colors.length], 16);
        }
      };

      const clearExplosionShards = () => {
        for (const s of explosionShards) {
          worldFxGroup.remove(s.mesh);
          (s.mesh.material as THREE.Material).dispose();
        }
        explosionShards.length = 0;
      };

      const triggerPlanetExplosion = () => {
        clearExplosionShards();
        shakeTrauma = 1.0;
        const palette = BIOME_PALETTES[activeBiomeIndex % BIOME_PALETTES.length];
        const shardColors = [
          palette.landBalanced,
          palette.oceanLush,
          new THREE.Color('#ea580c'),
          new THREE.Color('#facc15'),
          new THREE.Color('#7f1d1d'),
        ];

        for (let i = 0; i < 42; i++) {
          const u = Math.random();
          const v = Math.random();
          const theta = 2 * Math.PI * u;
          const phi = Math.acos(2 * v - 1);
          const dir = new THREE.Vector3(
            Math.sin(phi) * Math.cos(theta),
            Math.cos(phi),
            Math.sin(phi) * Math.sin(theta)
          );
          const mat = new THREE.MeshStandardMaterial({
            color: shardColors[i % shardColors.length],
            emissive: i % 3 === 0 ? '#ea580c' : '#000000',
            emissiveIntensity: i % 3 === 0 ? 0.9 : 0,
            flatShading: true,
            roughness: 0.72,
          });
          const shard = new THREE.Mesh(shardGeo, mat);
          shard.position.copy(dir).multiplyScalar(1.8 + Math.random() * 3.8);
          shard.scale.setScalar(0.75 + Math.random() * 1.4);
          shard.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
          worldFxGroup.add(shard);

          explosionShards.push({
            mesh: shard,
            velocity: dir.multiplyScalar(3.2 + Math.random() * 5.2),
            rotSpeed: new THREE.Vector3(
              (Math.random() - 0.5) * 4,
              (Math.random() - 0.5) * 4,
              (Math.random() - 0.5) * 4
            ),
            age: 0,
          });
        }
        spawnWorldBurst(new THREE.Vector3(0, 0, 0), '#f97316', 24);
      };

      const placeEntityOnSurface = (managed: ManagedEntity, radialOffset = 0) => {
        const d = managed.direction;
        const r =
          managed.kind === 'boat_house' ||
          managed.species === 'whale' ||
          managed.species === 'jellyfish'
            ? PLANET_RADIUS + getSeaLevelOffset(currentTemp) + radialOffset
            : getSurfaceRadiusAt(d.x, d.y, d.z, currentTemp) + radialOffset;
        managed.group.position.set(d.x * r, d.y * r, d.z * r);
        _tmpQuatA.setFromUnitVectors(UP, d);
        _tmpQuatB.setFromAxisAngle(UP, managed.yaw);
        managed.group.quaternion.copy(_tmpQuatA).multiply(_tmpQuatB);
      };

      const syncEntities = (list: PlanetEntity[]) => {
        const nowSec = performance.now() / 1000;
        const activeIds = new Set<string>();

        for (const item of list) {
          activeIds.add(item.id);
          if (managedMap.has(item.id)) continue;

          let group: THREE.Group;
          const species: CreatureSpecies | undefined =
            item.kind === 'creature'
              ? item.species ?? (item.variant % 2 === 0 ? 'cat' : 'sheep')
              : undefined;

          if (item.kind === 'tree') group = assets.createTree(item.variant);
          else if (item.kind === 'ancient_tree') group = assets.createAncientTree();
          else if (item.kind === 'house') group = assets.createHouse(item.variant);
          else if (item.kind === 'boat_house') group = assets.createBoatHouse(item.variant);
          else if (item.kind === 'skyscraper') group = assets.createSkyscraper(item.variant);
          else if (item.kind === 'creature') group = assets.createCreature(species ?? 'cat');
          else if (item.kind === 'cloud') group = assets.createRainCloud();
          else if (item.kind === 'rainbow') group = assets.createRainbow();
          else group = assets.createFire();

          const entityName = getEntityDisplayName(item);
          group.userData = {
            entityId: item.id,
            entityName,
            actorName: item.actorName,
          };

          // Collect meshes with dynamic night-time glow (house windows, skyscraper bands, jellyfish)
          const nightGlowMeshes: THREE.Mesh[] = [];
          group.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh && obj.userData?.nightGlow) {
              nightGlowMeshes.push(obj as THREE.Mesh);
            }
          });

          const dirVec = new THREE.Vector3(
            item.direction[0],
            item.direction[1],
            item.direction[2]
          ).normalize();

          const delaySeconds = !isFirstSync && item.kind === 'fire' ? 0.42 : 0;
          const managed: ManagedEntity = {
            id: item.id,
            kind: item.kind,
            species,
            group,
            targetScale: item.scale,
            spawnTime: isFirstSync ? nowSec - 5 : nowSec,
            delaySeconds,
            direction: dirVec,
            yaw: item.yaw,
            nightGlowMeshes: nightGlowMeshes.length > 0 ? nightGlowMeshes : undefined,
          };

          if (item.kind === 'creature') {
            const ref = Math.abs(dirVec.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0);
            const axis = new THREE.Vector3().crossVectors(dirVec, ref).normalize();
            managed.wanderAxis = axis;
            managed.wanderSpeed =
              species === 'whale'
                ? 0.042 + Math.random() * 0.025
                : species === 'jellyfish'
                ? 0.018 + Math.random() * 0.012
                : species === 'penguin'
                ? 0.032 + Math.random() * 0.02
                : 0.048 + Math.random() * 0.035;
            managed.nextTurnTime = nowSec + 2.5 + Math.random() * 3.5;
            managed.hopPhase = Math.random() * Math.PI * 2;
            if (species === 'whale') {
              managed.nextSpoutTime = nowSec + 3.0 + Math.random() * 5.0;
            }
          }

          placeEntityOnSurface(managed);
          if (!isFirstSync) {
            group.scale.setScalar(0.001);
          } else {
            group.scale.setScalar(item.scale);
          }

          entitiesGroup.add(group);
          managedMap.set(item.id, managed);

          if (!isFirstSync && item.kind !== 'fire') {
            if (item.isBaby) {
              triggerHeartBurst(item.direction);
            } else {
              const burstColor =
                item.kind === 'tree' || item.kind === 'ancient_tree'
                  ? '#4ade80'
                  : item.kind === 'house'
                  ? '#fbbf24'
                  : item.kind === 'boat_house'
                  ? '#38bdf8'
                  : item.kind === 'skyscraper'
                  ? '#38bdf8'
                  : item.kind === 'rainbow'
                  ? '#fde047'
                  : item.kind === 'creature'
                  ? species === 'whale' || species === 'jellyfish'
                    ? '#38bdf8'
                    : '#f472b6'
                  : '#38bdf8';
              const burstCount =
                item.kind === 'skyscraper' ||
                item.kind === 'ancient_tree' ||
                item.kind === 'rainbow'
                  ? 16
                  : 10;
              spawnParticleBurst(item.direction, burstColor, burstCount);
            }
          }
        }

        for (const [id, managed] of managedMap.entries()) {
          if (!activeIds.has(id)) {
            if (managed.kind === 'fire') {
              spawnParticleBurst(
                [managed.direction.x, managed.direction.y, managed.direction.z],
                '#e0f2fe',
                7
              );
            }
            entitiesGroup.remove(managed.group);
            managedMap.delete(id);
          }
        }

        isFirstSync = false;
      };

      const syncSatellites = (list: SatelliteMessage[]) => {
        const activeIds = new Set<string>();
        for (const sat of list) {
          activeIds.add(sat.id);
          if (managedSatellites.has(sat.id)) continue;

          const root = new THREE.Group();
          const model = assets.createSatelliteModel();
          const { sprite, texture, material } = createMessageBannerSprite(
            sat.text,
            sat.author,
            sat.colorHex
          );
          sprite.position.set(0, 0.5, 0);
          root.add(model, sprite);
          satellitesGroup.add(root);

          managedSatellites.set(sat.id, {
            id: sat.id,
            data: sat,
            root,
            texture,
            spriteMat: material,
          });
        }

        for (const [id, managed] of managedSatellites.entries()) {
          if (!activeIds.has(id)) {
            satellitesGroup.remove(managed.root);
            managed.texture.dispose();
            managed.spriteMat.dispose();
            managedSatellites.delete(id);
          }
        }
      };

      const syncRaid = (r: RaidState | null) => {
        if (!r || r.status !== 'active') {
          if (activeBossMesh) {
            bossGroup.remove(activeBossMesh);
            activeBossMesh = null;
            activeBossId = null;
            activeBossKind = null;
          }
          return;
        }

        if (activeBossId === r.id && activeBossMesh) return;

        if (activeBossMesh) {
          bossGroup.remove(activeBossMesh);
        }

        activeBossId = r.id;
        activeBossKind = r.kind;
        activeBossMesh =
          r.kind === 'ufo' ? assets.createUfoBoss() : assets.createSuperMeteorBoss();

        // Position Boss right in front of the user's current camera angle
        const camDir = camera.position.clone().normalize();
        const right = new THREE.Vector3().crossVectors(UP, camDir).normalize();
        const bossDir = camDir
          .clone()
          .addScaledVector(UP, 0.22)
          .addScaledVector(right, 0.14)
          .normalize();
        bossAnchorWorld = bossDir.multiplyScalar(
          PLANET_RADIUS + (r.kind === 'ufo' ? 3.1 : 3.9)
        );

        activeBossMesh.position.copy(bossAnchorWorld);
        if (r.kind === 'ufo') {
          const outward = bossAnchorWorld.clone().normalize();
          activeBossMesh.quaternion.setFromUnitVectors(UP, outward);
        }
        bossGroup.add(activeBossMesh);
      };

      const syncBiome = (idx: number) => {
        if (idx === activeBiomeIndex) return;
        activeBiomeIndex = idx;
        isFirstSync = true;
        planetBundle.updateClimateColors(currentClimate, activeBiomeIndex, currentTemp);
        const pal = BIOME_PALETTES[activeBiomeIndex % BIOME_PALETTES.length];
        atmosphere.uniforms.uColor.value.copy(pal.atmoLush);
      };

      const syncExploded = (exploded: boolean) => {
        planetRoot.visible = !exploded;
        if (!exploded) {
          clearExplosionShards();
        }
      };

      // Initial mounts
      syncEntities(entitiesRef.current);
      syncSatellites(satellitesRef.current);
      syncRaid(raidRef.current);
      syncExploded(isExplodedRef.current);

      // Raycasting & pointer interaction
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let pointerDownX = 0;
      let pointerDownY = 0;
      let isPointerDown = false;
      let lastHoverCheck = 0;

      const setPointerFromEvent = (clientX: number, clientY: number): boolean => {
        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        return true;
      };

      const findEntityMetadataFromObject = (
        obj: THREE.Object3D | null
      ): { entityName: string; actorName: string } | null => {
        let cur: THREE.Object3D | null = obj;
        while (cur && cur !== entitiesGroup) {
          if (cur.userData && cur.userData.entityName) {
            return {
              entityName: String(cur.userData.entityName),
              actorName: String(cur.userData.actorName || 'Cộng đồng'),
            };
          }
          cur = cur.parent;
        }
        return null;
      };

      const inspectEntityAtPointer = (clientX: number, clientY: number): boolean => {
        if (isExplodedRef.current) return false;
        if (!setPointerFromEvent(clientX, clientY)) return false;
        const hits = raycaster.intersectObjects(entitiesGroup.children, true);
        if (hits.length > 0) {
          const meta = findEntityMetadataFromObject(hits[0].object);
          if (meta) {
            onInspectChangeRef.current({
              label: `${meta.entityName} của ${meta.actorName}`,
              x: clientX,
              y: clientY,
            });
            return true;
          }
        }
        return false;
      };

      const computePlanetDirection = (
        clientX: number,
        clientY: number
      ): Vec3Tuple | null => {
        if (isExplodedRef.current) return null;
        if (!setPointerFromEvent(clientX, clientY)) return null;
        const hits = raycaster.intersectObject(planetBundle.collisionSphere, false);
        if (hits.length === 0) return null;

        const localHit = planetRoot.worldToLocal(hits[0].point.clone());
        localHit.normalize();
        return [localHit.x, localHit.y, localHit.z];
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        isPointerDown = true;
        pointerDownX = e.clientX;
        pointerDownY = e.clientY;
      };

      const onPointerUp = (e: PointerEvent) => {
        if (!isPointerDown) return;
        isPointerDown = false;
        const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
        if (dist > 10) return;

        if (isExplodedRef.current) return;

        // Priority 1: Clicking active Raid Boss fires energy laser!
        if (activeBossMesh && setPointerFromEvent(e.clientX, e.clientY)) {
          const bossHits = raycaster.intersectObject(activeBossMesh, true);
          if (bossHits.length > 0) {
            fireLaserAtBoss(false);
            onBossHitRef.current();
            return;
          }
        }

        // Priority 2: Inspect mode (no tool selected)
        if (activeToolRef.current === null) {
          const found = inspectEntityAtPointer(e.clientX, e.clientY);
          if (!found) onInspectChangeRef.current(null);
          return;
        }

        // Priority 3: Place selected tool on planet surface
        const dir = computePlanetDirection(e.clientX, e.clientY);
        if (dir) {
          onSurfaceClickRef.current(dir);
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        const now = performance.now();
        if (now - lastHoverCheck < 50) return;
        lastHoverCheck = now;

        if (isExplodedRef.current) {
          reticle.visible = false;
          onInspectChangeRef.current(null);
          return;
        }

        if (activeBossMesh && setPointerFromEvent(e.clientX, e.clientY)) {
          const bossHits = raycaster.intersectObject(activeBossMesh, true);
          if (bossHits.length > 0) {
            reticle.visible = false;
            renderer.domElement.style.cursor = 'crosshair';
            onInspectChangeRef.current({
              label:
                activeBossKind === 'ufo'
                  ? '🛸 Nhấp liên tục để bắn hạ UFO!'
                  : '☄️ Nhấp liên tục để phá Siêu thiên thạch!',
              x: e.clientX,
              y: e.clientY,
            });
            return;
          }
        }

        const inspected = inspectEntityAtPointer(e.clientX, e.clientY);
        if (!inspected) onInspectChangeRef.current(null);

        if (activeToolRef.current !== null) {
          const dir = computePlanetDirection(e.clientX, e.clientY);
          if (dir) {
            const onOcean = isOceanAt(dir[0], dir[1], dir[2], currentTemp);
            const r = getSurfaceRadiusAt(dir[0], dir[1], dir[2], currentTemp) + 0.08;
            reticle.position.set(dir[0] * r, dir[1] * r, dir[2] * r);
            _tmpVecA.set(dir[0], dir[1], dir[2]);
            reticle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _tmpVecA);

            if (activeToolRef.current === 'tree' && onOcean) {
              reticleMat.color.set('#fb7185'); // Hint: cannot plant tree on ocean
            } else if (activeToolRef.current === 'house' && onOcean) {
              reticleMat.color.set('#38bdf8'); // Hint: builds Boat House on ocean!
            } else {
              reticleMat.color.set(TOOL_CONFIGS[activeToolRef.current].accentHex);
            }

            reticle.visible = true;
            renderer.domElement.style.cursor = 'pointer';
            return;
          }
        }

        reticle.visible = false;
        renderer.domElement.style.cursor = inspected ? 'help' : 'grab';
      };

      const onPointerLeave = () => {
        reticle.visible = false;
        isPointerDown = false;
        onInspectChangeRef.current(null);
      };

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const onContextRestored = () => {
        setContextLost(false);
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerleave', onPointerLeave);
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      let lastAspectPortrait = width < height;
      const handleResize = () => {
        if (!container) return;
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);

        const isPortraitNow = w < h;
        if (isPortraitNow !== lastAspectPortrait) {
          lastAspectPortrait = isPortraitNow;
          const nextDist = computeIdealDistance(w, h);
          const dir = camera.position.clone().normalize();
          camera.position.copy(dir.multiplyScalar(nextDist));
        }
      };
      window.addEventListener('resize', handleResize);

      bridgeRef.current = {
        captureScreenshot: () => {
          try {
            const prevReticle = reticle.visible;
            reticle.visible = false;
            renderer.render(scene, camera);
            const dataUrl = renderer.domElement.toDataURL('image/png');
            reticle.visible = prevReticle;
            return dataUrl;
          } catch {
            return null;
          }
        },
        triggerMeteorVisual,
        triggerParticleBurst: spawnParticleBurst,
        triggerHeartBurst,
        dispatchBotApproach,
        fireLaserAtBoss,
        triggerFireworks,
        triggerPlanetExplosion,
        syncEntities,
        syncSatellites,
        syncRaid,
        syncBiome,
        syncExploded,
      };

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      let frameId = 0;
      let disposed = false;
      let lastFrameTime = performance.now();
      let climateAccum = 0;
      const startTime = performance.now();

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            const status = sync
              ? gl.getSyncParameter(sync, gl.SYNC_STATUS)
              : gl.SIGNALED;
            if (status === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
        } else {
          frameId = window.setTimeout(cb, 90);
        }
      }

      function applyNightGlowToEntity(managed: ManagedEntity, isNight: boolean) {
        if (!managed.nightGlowMeshes || managed.lastNightState === isNight) return;
        managed.lastNightState = isNight;
        for (const m of managed.nightGlowMeshes) {
          const tag = m.userData.nightGlow as string;
          if (tag === 'house') {
            m.material = isNight ? assets.windowNightMat : assets.windowDayMat;
          } else if (tag === 'jelly') {
            m.material = isNight ? assets.jellyNightMat : assets.jellyDayMat;
          } else if (tag.startsWith('sky_')) {
            const idx = Number(tag.slice(4)) % assets.skyNightMats.length;
            m.material = isNight ? assets.skyNightMats[idx] : assets.skyDayMats[idx];
          }
        }
      }

      function tick() {
        if (disposed) return;

        const nowMs = performance.now();
        const dt = Math.min(0.1, Math.max(0.001, (nowMs - lastFrameTime) / 1000));
        lastFrameTime = nowMs;
        const elapsed = (nowMs - startTime) / 1000;
        const nowSec = nowMs / 1000;

        if (!isExplodedRef.current) {
          planetRoot.rotation.y += dt * 0.036;
        }
        starfield.update(elapsed);

        // 60-Second Day/Night Cycle: Orbiting Sun & Moon + Rotating DirectionalLight
        // Orbit radius = 11.4 (compact enough to stay gracefully in frame, never blocking camera lens!)
        const dayAngle = 0.28 + elapsed * ((Math.PI * 2) / 60);
        const orbitR = PLANET_RADIUS + 4.7;
        const sx = Math.cos(dayAngle) * orbitR;
        const sz = Math.sin(dayAngle) * (orbitR * 0.88);
        const sy = Math.sin(dayAngle * 0.7 + 0.55) * 3.8 + 2.8;

        celestials.sunGroup.position.set(sx, sy, sz);
        celestials.sunGroup.rotation.y += dt * 0.5;
        celestials.moonGroup.position.set(-sx, -sy * 0.75, -sz);
        celestials.moonGroup.rotation.y -= dt * 0.35;

        keyLight.position.set(sx * 1.6, sy * 1.6, sz * 1.6);
        moonLight.position.set(-sx * 1.5, -sy * 1.2, -sz * 1.5);
        _sunDirWorld.set(sx, sy, sz).normalize();

        // Polar Aurora ("Thiên đường xanh") smooth fade + ripple
        const targetAurora = hasAuroraRef.current && !isExplodedRef.current ? 1.0 : 0.0;
        currentAuroraOpacity +=
          (targetAurora - currentAuroraOpacity) * (1 - Math.exp(-dt * 2.2));
        aurora.uniforms.uTime.value = elapsed;
        aurora.uniforms.uOpacity.value = currentAuroraOpacity;
        aurora.group.visible = currentAuroraOpacity > 0.015;

        // Sky Bird Flock (appears automatically when forests thrive!)
        const targetBirds = hasBirdsRef.current && !isExplodedRef.current ? 1.0 : 0.0;
        currentBirdsScale += (targetBirds - currentBirdsScale) * (1 - Math.exp(-dt * 2.5));
        birdFlock.root.visible = currentBirdsScale > 0.02;
        if (birdFlock.root.visible) {
          for (const b of birdFlock.birds) {
            const a = b.phase + elapsed * b.speed;
            const r = b.orbitRadius + Math.sin(elapsed * 2.1 + b.phase) * 0.14;
            const lx = Math.cos(a) * r;
            const lz = Math.sin(a) * r;
            const ly = Math.sin(a) * Math.sin(b.inclination) * r;
            const cosN = Math.cos(b.ascNode);
            const sinN = Math.sin(b.ascNode);
            const px = lx * cosN - lz * sinN;
            const pz = lx * sinN + lz * cosN;

            // Compute next position along orbit to orient bird nose forward
            const aNext = a + 0.05;
            const nx = Math.cos(aNext) * r;
            const nz = Math.sin(aNext) * r;
            const ny = Math.sin(aNext) * Math.sin(b.inclination) * r;
            _tmpVecA.set(nx * cosN - nz * sinN, ny, nx * sinN + nz * cosN);

            b.group.position.set(px, ly, pz);
            b.group.lookAt(_tmpVecA);
            b.group.scale.setScalar(currentBirdsScale);

            const flap = Math.sin(elapsed * b.flapSpeed + b.phase) * 0.65;
            b.wingL.rotation.z = flap;
            b.wingR.rotation.z = flap;
          }
        }

        // Animate 24 Interactive Community Bot Cursors (orbit, surface-dive, or Raid swarm!)
        const raidActiveNow = activeBossMesh !== null;
        for (let i = 0; i < botsBundle.items.length; i++) {
          const bot = botsBundle.items[i];

          // Compute natural orbit point for reference
          const a = bot.phase + elapsed * bot.speed;
          const r = bot.orbitRadius + Math.sin(elapsed * 2.1 + bot.phase) * bot.bobAmp;
          const lx = Math.cos(a) * r;
          const lz = Math.sin(a) * r;
          const ly = Math.sin(a) * Math.sin(bot.inclination) * r;
          const cosN = Math.cos(bot.ascNode);
          const sinN = Math.sin(bot.ascNode);
          _tmpVecA.set(lx * cosN - lz * sinN, ly, lx * sinN + lz * cosN);

          if (bot.diveState === 'diving') {
            bot.diveProgress = Math.min(1, bot.diveProgress + dt / bot.diveDuration);
            const surfaceR =
              getSurfaceRadiusAt(
                bot.diveTargetLocalDir.x,
                bot.diveTargetLocalDir.y,
                bot.diveTargetLocalDir.z,
                currentTemp
              ) + 0.35;
            _tmpVecB.copy(bot.diveTargetLocalDir).multiplyScalar(surfaceR);
            planetRoot.localToWorld(_tmpVecB);

            const ease = 1 - Math.pow(1 - bot.diveProgress, 3);
            bot.group.position.lerpVectors(bot.diveStartPos, _tmpVecB, ease);
            bot.group.scale.setScalar(1.0 + Math.sin(bot.diveProgress * Math.PI) * 0.75);

            if (bot.diveProgress >= 1) {
              const cb = bot.onArrive;
              bot.onArrive = undefined;
              bot.diveState = 'returning';
              bot.diveProgress = 0;
              bot.diveStartPos.copy(bot.group.position);
              if (cb) cb();
            }
          } else if (bot.diveState === 'returning') {
            bot.diveProgress = Math.min(1, bot.diveProgress + dt / 0.55);
            const ease = bot.diveProgress * bot.diveProgress * (3 - 2 * bot.diveProgress);
            bot.group.position.lerpVectors(bot.diveStartPos, _tmpVecA, ease);
            bot.group.scale.setScalar(1.0);
            if (bot.diveProgress >= 1) {
              bot.diveState = 'orbit';
            }
          } else if (raidActiveNow && activeBossMesh && i < 10) {
            // 10 community bot cursors swarm near the Raid Boss to assist!
            const swarmAngle = elapsed * 2.1 + i * ((Math.PI * 2) / 10);
            _tmpVecB.set(
              activeBossMesh.position.x + Math.cos(swarmAngle) * 2.1,
              activeBossMesh.position.y + Math.sin(swarmAngle * 1.4) * 1.15,
              activeBossMesh.position.z + Math.sin(swarmAngle) * 2.1
            );
            bot.group.position.lerp(_tmpVecB, 1 - Math.exp(-dt * 4.5));
            bot.group.scale.setScalar(1.25 + Math.sin(elapsed * 9 + i) * 0.2);
          } else {
            bot.group.position.lerp(_tmpVecA, 1 - Math.exp(-dt * 6.0));
            const pulse = 0.85 + Math.sin(elapsed * 4.2 + bot.phase) * 0.18;
            bot.group.scale.setScalar(pulse);
          }
          bot.group.rotation.y += dt * 2.3;
        }

        // Animate Orbiting Message Satellites
        let satIndex = 0;
        for (const sat of managedSatellites.values()) {
          const r = PLANET_RADIUS + 2.0 + satIndex * 0.44;
          const a = sat.data.orbitPhase + elapsed * sat.data.orbitSpeed;
          const inc = sat.data.orbitInclination;
          const x = Math.cos(a) * r;
          const z = Math.sin(a) * r * Math.cos(inc);
          const y = Math.sin(a) * r * Math.sin(inc);
          sat.root.position.set(x, y, z);
          sat.root.children[0].rotation.y += dt * 0.9;
          satIndex++;
        }

        // Animate Active Raid Boss
        if (activeBossMesh && activeBossKind) {
          const bob = Math.sin(elapsed * 3.4) * 0.18;
          const outDir = _tmpVecA.copy(bossAnchorWorld).normalize();
          const recoil = bossHitFlash * 0.25;
          activeBossMesh.position
            .copy(bossAnchorWorld)
            .addScaledVector(outDir, bob + recoil);

          if (activeBossKind === 'ufo') {
            const lights = activeBossMesh.getObjectByName('ufo_lights');
            if (lights) lights.rotation.y += dt * 3.2;
            const beam = activeBossMesh.getObjectByName('ufo_beam');
            if (beam) {
              const bPulse = 0.9 + Math.sin(elapsed * 8) * 0.12;
              beam.scale.set(bPulse, 1, bPulse);
            }
          } else {
            activeBossMesh.rotation.x += dt * 1.4;
            activeBossMesh.rotation.y += dt * 1.1;
            const frags = activeBossMesh.getObjectByName('meteor_fragments');
            if (frags) frags.rotation.y -= dt * 2.6;
          }

          if (bossHitFlash > 0) {
            bossHitFlash = Math.max(0, bossHitFlash - dt * 5.5);
            activeBossMesh.scale.setScalar(1 + bossHitFlash * 0.14);
          } else {
            activeBossMesh.scale.setScalar(1);
          }
        }

        // Smooth climate, ocean sea-level & polar ice melt morphing
        const target = climateTargetRef.current;
        const targetTemp = tempTargetRef.current;
        const dampRate = 1 - Math.exp(-dt * 2.2);
        const diff =
          Math.abs(target.lush - currentClimate.lush) +
          Math.abs(target.arid - currentClimate.arid) +
          Math.abs(target.scorching - currentClimate.scorching) +
          Math.abs(target.frozen - currentClimate.frozen) +
          Math.abs(targetTemp - currentTemp) * 0.05;

        if (diff > 0.004) {
          currentClimate.lush += (target.lush - currentClimate.lush) * dampRate;
          currentClimate.arid += (target.arid - currentClimate.arid) * dampRate;
          currentClimate.scorching +=
            (target.scorching - currentClimate.scorching) * dampRate;
          currentClimate.frozen += (target.frozen - currentClimate.frozen) * dampRate;
          currentTemp += (targetTemp - currentTemp) * dampRate;

          climateAccum += dt;
          if (climateAccum >= 0.07 || diff < 0.02) {
            climateAccum = 0;
            planetBundle.updateClimateColors(currentClimate, activeBiomeIndex, currentTemp);
          }

          const pal = BIOME_PALETTES[activeBiomeIndex % BIOME_PALETTES.length];
          _tmpColor.copy(pal.atmoLush);
          if (currentClimate.arid > 0.01)
            _tmpColor.lerp(ATMO_ARID, currentClimate.arid * 0.65);
          if (currentClimate.scorching > 0.01)
            _tmpColor.lerp(ATMO_SCORCH, currentClimate.scorching * 0.9);
          if (currentClimate.frozen > 0.01)
            _tmpColor.lerp(ATMO_FROZEN, currentClimate.frozen * 0.9);
          atmosphere.uniforms.uColor.value.copy(_tmpColor);
          atmosphere.uniforms.uIntensity.value =
            0.9 + currentClimate.scorching * 0.3 + currentClimate.frozen * 0.2;

          _tmpColor.copy(KEY_NORMAL);
          if (currentClimate.scorching > 0.01)
            _tmpColor.lerp(KEY_SCORCH, currentClimate.scorching * 0.55);
          if (currentClimate.frozen > 0.01)
            _tmpColor.lerp(KEY_FROZEN, currentClimate.frozen * 0.65);
          keyLight.color.copy(_tmpColor);

          _tmpColor.copy(HEMI_SKY_NORMAL);
          if (currentClimate.scorching > 0.01)
            _tmpColor.lerp(HEMI_SKY_SCORCH, currentClimate.scorching * 0.5);
          if (currentClimate.frozen > 0.01)
            _tmpColor.lerp(HEMI_SKY_FROZEN, currentClimate.frozen * 0.55);
          hemiLight.color.copy(_tmpColor);
        }

        // Gather active fire & meteor danger directions so land animals flee them!
        const dangerDirs: THREE.Vector3[] = [];
        for (const m of managedMap.values()) {
          if (m.kind === 'fire') dangerDirs.push(m.direction);
        }
        for (const met of meteors) {
          dangerDirs.push(met.direction);
        }

        // Update surface entities (pop-in, day/night windows, animal habitats & fleeing, boats, whales)
        const planetQuat = planetRoot.quaternion;
        const seaLevelNow = getSeaLevelOffset(currentTemp);

        for (const managed of managedMap.values()) {
          const age = nowSec - managed.spawnTime - managed.delaySeconds;
          if (age < 0) {
            managed.group.scale.setScalar(0.0001);
            continue;
          }

          const popT = Math.min(1, age / 0.52);
          const popScale = managed.targetScale * easeOutElasticPop(popT);
          managed.group.scale.setScalar(Math.max(0.001, popScale));

          // Day/Night window & bioluminescent jellyfish glow check
          if (managed.nightGlowMeshes) {
            _tmpVecC.copy(managed.direction).applyQuaternion(planetQuat);
            const isNight = _tmpVecC.dot(_sunDirWorld) < 0.1;
            applyNightGlowToEntity(managed, isNight);
          }

          if (managed.kind === 'boat_house') {
            const bob = Math.sin(elapsed * 2.4 + managed.yaw) * 0.025;
            const r = PLANET_RADIUS + seaLevelNow + bob;
            managed.group.position.copy(managed.direction).multiplyScalar(r);
            _tmpQuatA.setFromUnitVectors(UP, managed.direction);
            _tmpQuatB.setFromAxisAngle(UP, managed.yaw);
            managed.group.quaternion.copy(_tmpQuatA).multiply(_tmpQuatB);
            managed.group.rotateZ(Math.sin(elapsed * 1.9 + managed.yaw) * 0.07);
          } else if (managed.kind === 'creature' && managed.wanderAxis && managed.wanderSpeed) {
            const sp = managed.species ?? 'cat';
            const isAquatic = sp === 'whale' || sp === 'jellyfish';
            let speedMult = 1.0;

            // Land animals sprint away from nearby fire or incoming meteor!
            if (!isAquatic && dangerDirs.length > 0) {
              let nearestFire: THREE.Vector3 | null = null;
              let bestDot = 0.85; // ~31 deg (~0.55 rad)
              for (const fd of dangerDirs) {
                const d = managed.direction.dot(fd);
                if (d > bestDot) {
                  bestDot = d;
                  nearestFire = fd;
                }
              }
              if (nearestFire) {
                // Flee tangent pointing away from fire
                _tmpVecB.subVectors(managed.direction, nearestFire);
                _tmpVecB.addScaledVector(
                  managed.direction,
                  -_tmpVecB.dot(managed.direction)
                );
                if (_tmpVecB.lengthSq() > 1e-6) {
                  _tmpVecB.normalize();
                  managed.wanderAxis.crossVectors(managed.direction, _tmpVecB).normalize();
                  speedMult = 2.4;
                }
              }
            }

            if (speedMult === 1.0 && managed.nextTurnTime && nowSec >= managed.nextTurnTime) {
              const turnAngle = (Math.random() - 0.5) * 1.4;
              _tmpQuatA.setFromAxisAngle(managed.direction, turnAngle);
              managed.wanderAxis.applyQuaternion(_tmpQuatA).normalize();
              managed.nextTurnTime = nowSec + 2.4 + Math.random() * 3.4;
            }

            _tmpQuatA.setFromAxisAngle(
              managed.wanderAxis,
              managed.wanderSpeed * speedMult * dt
            );
            _tmpVecA.copy(managed.direction).applyQuaternion(_tmpQuatA).normalize();

            // Keep aquatic creatures in ocean and land creatures on continents!
            const nextIsOcean = isOceanAt(_tmpVecA.x, _tmpVecA.y, _tmpVecA.z, currentTemp);
            if ((isAquatic && !nextIsOcean) || (!isAquatic && nextIsOcean)) {
              // Bounce/turn smoothly back toward home habitat
              _tmpQuatA.setFromAxisAngle(managed.direction, 2.25);
              managed.wanderAxis.applyQuaternion(_tmpQuatA).normalize();
              _tmpVecB.set(0, 0, 0);
            } else {
              _tmpVecB.subVectors(_tmpVecA, managed.direction);
              managed.direction.copy(_tmpVecA);
            }

            let radius: number;
            if (sp === 'whale') {
              const diveBob = Math.sin(elapsed * 2.2 + (managed.hopPhase ?? 0)) * 0.035;
              radius = PLANET_RADIUS + seaLevelNow - 0.02 + diveBob;
              const tail = managed.group.getObjectByName('whale_tail');
              if (tail) tail.rotation.x = Math.sin(elapsed * 5.2 + (managed.hopPhase ?? 0)) * 0.35;
              // Periodic cute whale water-spout!
              if (managed.nextSpoutTime && nowSec >= managed.nextSpoutTime) {
                managed.nextSpoutTime = nowSec + 6.5 + Math.random() * 6.5;
                spawnParticleBurst(
                  [managed.direction.x, managed.direction.y, managed.direction.z],
                  '#bae6fd',
                  6,
                  1.9
                );
              }
            } else if (sp === 'jellyfish') {
              const pulseBob = Math.sin(elapsed * 2.8 + (managed.hopPhase ?? 0)) * 0.04;
              radius = PLANET_RADIUS + seaLevelNow - 0.06 + pulseBob;
              const pulseScale = 1 + Math.sin(elapsed * 3.8 + (managed.hopPhase ?? 0)) * 0.1;
              managed.group.scale.set(
                popScale * pulseScale,
                popScale * (2 - pulseScale),
                popScale * pulseScale
              );
            } else if (sp === 'penguin') {
              const waddleHop = Math.abs(Math.sin(elapsed * 6.0 + (managed.hopPhase ?? 0))) * 0.025;
              radius =
                getSurfaceRadiusAt(
                  managed.direction.x,
                  managed.direction.y,
                  managed.direction.z,
                  currentTemp
                ) + waddleHop;
            } else {
              const hopFreq = speedMult > 1.5 ? 11.5 : 6.6;
              const hop =
                Math.abs(Math.sin(elapsed * hopFreq + (managed.hopPhase ?? 0))) * 0.055;
              radius =
                getSurfaceRadiusAt(
                  managed.direction.x,
                  managed.direction.y,
                  managed.direction.z,
                  currentTemp
                ) + hop;
            }

            managed.group.position.copy(managed.direction).multiplyScalar(radius);

            if (_tmpVecB.lengthSq() > 1e-10) {
              _tmpVecB.normalize();
              _tmpVecA.crossVectors(managed.direction, _tmpVecB).normalize();
              _tmpVecC.crossVectors(_tmpVecA, managed.direction).normalize();
              _rotMat.makeBasis(_tmpVecA, managed.direction, _tmpVecC);
              managed.group.quaternion.setFromRotationMatrix(_rotMat);
              if (sp === 'penguin') {
                managed.group.rotateZ(
                  Math.sin(elapsed * 6.0 + (managed.hopPhase ?? 0)) * 0.18
                );
              }
            }
          } else if (managed.kind === 'cloud') {
            const cloudBody = managed.group.getObjectByName('cloud_body');
            if (cloudBody) {
              cloudBody.position.y = 0.85 + Math.sin(elapsed * 2.4 + managed.yaw) * 0.04;
              cloudBody.rotation.y += dt * 0.25;
            }
            const drops = managed.group.getObjectByName('rain_drops');
            if (drops) {
              for (let i = 0; i < drops.children.length; i++) {
                const drop = drops.children[i];
                drop.position.y -= dt * 1.3;
                if (drop.position.y < 0.06) drop.position.y = 0.78;
              }
            }
          } else if (managed.kind === 'ancient_tree') {
            const fireflies = managed.group.getObjectByName('ancient_fireflies');
            if (fireflies) {
              fireflies.rotation.y += dt * 0.9;
              for (let i = 0; i < fireflies.children.length; i++) {
                const f = fireflies.children[i];
                f.position.y =
                  0.52 + Math.sin(elapsed * 3.2 + (f.userData.phase ?? 0)) * 0.2;
              }
            }
          } else if (managed.kind === 'skyscraper') {
            const beacon = managed.group.getObjectByName('sky_beacon');
            if (beacon) {
              beacon.scale.setScalar(0.56 + Math.sin(elapsed * 4.5 + managed.yaw) * 0.16);
            }
          } else if (managed.kind === 'fire') {
            const outer = managed.group.getObjectByName('flame_outer');
            const mid = managed.group.getObjectByName('flame_mid');
            const core = managed.group.getObjectByName('flame_core');
            const ember = managed.group.getObjectByName('flame_ember');
            const flicker = 0.85 + Math.sin(elapsed * 16 + managed.yaw * 5) * 0.22;
            const flicker2 = 0.85 + Math.cos(elapsed * 19 + managed.yaw * 3) * 0.24;
            if (outer) outer.scale.set(1, flicker, 1);
            if (mid) mid.scale.set(1, flicker2, 1);
            if (core) core.scale.set(1, 0.9 + flicker * 0.15, 1);
            if (ember) {
              const ePhase = (elapsed * 1.4 + managed.yaw) % 1;
              ember.position.y = 0.2 + ePhase * 0.4;
              ember.scale.setScalar(Math.max(0.05, 1 - ePhase));
              ember.rotation.x += dt * 4;
              ember.rotation.y += dt * 5;
            }
          } else if (managed.kind === 'house') {
            const puff = managed.group.getObjectByName('chimney_puff');
            if (puff) {
              const p = (elapsed * 0.55 + managed.yaw) % 1;
              puff.position.y = 0.38 + p * 0.2;
              puff.scale.setScalar(0.7 + p * 0.75);
            }
          }
        }

        // Update incoming meteors
        for (let i = meteors.length - 1; i >= 0; i--) {
          const m = meteors[i];
          m.age += dt;
          const t = Math.min(1, m.age / m.duration);
          const easeT = t * t * (0.4 + 0.6 * t);
          m.group.position.lerpVectors(m.startPos, m.endPos, easeT);
          m.group.rotation.x += dt * 9;
          m.group.rotation.z += dt * 7;

          if (m.age - m.lastTrailTime > 0.045) {
            m.lastTrailTime = m.age;
            const mat = new THREE.MeshBasicMaterial({
              color: Math.random() > 0.4 ? '#fb923c' : '#fef08a',
            });
            const trailMesh = new THREE.Mesh(particleGeo, mat);
            trailMesh.position.copy(m.group.position);
            trailMesh.scale.setScalar(1.0);
            fxGroup.add(trailMesh);
            particles.push({
              mesh: trailMesh,
              velocity: new THREE.Vector3(
                (Math.random() - 0.5) * 0.6,
                (Math.random() - 0.5) * 0.6,
                (Math.random() - 0.5) * 0.6
              ),
              age: 0,
              maxAge: 0.35,
              initialScale: 1.0,
            });
          }

          if (t >= 1) {
            fxGroup.remove(m.group);
            meteors.splice(i, 1);
            shakeTrauma = Math.min(1, shakeTrauma + 0.72);
            spawnShockwave(m.direction, '#fb7185');
            spawnParticleBurst(
              [m.direction.x, m.direction.y, m.direction.z],
              '#f97316',
              16
            );
          }
        }

        // Update laser beams
        for (let i = lasers.length - 1; i >= 0; i--) {
          const l = lasers[i];
          l.age += dt;
          if (l.age >= l.duration) {
            worldFxGroup.remove(l.mesh);
            (l.mesh.material as THREE.Material).dispose();
            lasers.splice(i, 1);
            continue;
          }
          const life = 1 - l.age / l.duration;
          (l.mesh.material as THREE.MeshBasicMaterial).opacity = life * 0.95;
        }

        // Update explosion debris shards
        for (const s of explosionShards) {
          s.age += dt;
          s.mesh.position.addScaledVector(s.velocity, dt);
          s.velocity.multiplyScalar(Math.max(0.2, 1 - dt * 0.32));
          s.mesh.rotation.x += s.rotSpeed.x * dt;
          s.mesh.rotation.y += s.rotSpeed.y * dt;
          s.mesh.rotation.z += s.rotSpeed.z * dt;
        }

        // Update particles & floating hearts
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.age += dt;
          if (p.age >= p.maxAge) {
            p.mesh.parent?.remove(p.mesh);
            (p.mesh.material as THREE.Material).dispose();
            particles.splice(i, 1);
            continue;
          }
          p.mesh.position.addScaledVector(p.velocity, dt);
          p.velocity.multiplyScalar(Math.max(0.1, 1 - dt * (p.isHeart ? 1.1 : 2.1)));
          const life = 1 - p.age / p.maxAge;
          p.mesh.scale.setScalar(Math.max(0.01, p.initialScale * life));
          if (p.isHeart) {
            p.mesh.rotation.y += dt * 3.5;
          } else {
            p.mesh.rotation.x += dt * 5;
            p.mesh.rotation.y += dt * 4;
          }
        }

        // Update shockwaves
        for (let i = shockwaves.length - 1; i >= 0; i--) {
          const s = shockwaves[i];
          s.age += dt;
          if (s.age >= s.duration) {
            fxGroup.remove(s.mesh);
            (s.mesh.material as THREE.Material).dispose();
            shockwaves.splice(i, 1);
            continue;
          }
          const t = s.age / s.duration;
          s.mesh.scale.setScalar(1 + t * 7.8);
          (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
        }

        controls.update();

        if (shakeTrauma > 0.005) {
          const shake = shakeTrauma * shakeTrauma * 0.32;
          const savedX = camera.position.x;
          const savedY = camera.position.y;
          camera.position.x += (Math.random() * 2 - 1) * shake;
          camera.position.y += (Math.random() * 2 - 1) * shake;
          shakeTrauma = Math.max(0, shakeTrauma - dt * 1.85);
          renderer.render(scene, camera);
          camera.position.x = savedX;
          camera.position.y = savedY;
        } else {
          renderer.render(scene, camera);
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      }

      tick();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        bridgeRef.current = null;

        window.removeEventListener('resize', handleResize);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

        controls.dispose();
        planetBundle.dispose();
        atmosphere.dispose();
        aurora.dispose();
        birdFlock.dispose();
        celestials.dispose();
        starfield.dispose();
        botsBundle.dispose();
        assets.dispose();
        reticleGeo.dispose();
        reticleMat.dispose();
        particleGeo.dispose();
        heartGeo.dispose();
        shockwaveGeo.dispose();
        laserGeo.dispose();
        shardGeo.dispose();
        envRT?.dispose();

        for (const sat of managedSatellites.values()) {
          sat.texture.dispose();
          sat.spriteMat.dispose();
        }
        for (const p of particles) (p.mesh.material as THREE.Material).dispose();
        for (const s of shockwaves) (s.mesh.material as THREE.Material).dispose();
        for (const l of lasers) (l.mesh.material as THREE.Material).dispose();
        clearExplosionShards();

        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    return (
      <div className="relative w-full h-full bg-[radial-gradient(circle_at_50%_46%,#0e1832_0%,#070b18_68%)]">
        <div
          ref={mountRef}
          data-testid="planet-canvas-container"
          className="w-full h-full"
        />
        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#070b18]/90 z-30 p-6 text-center">
            <div className="hud-glass rounded-2xl p-6 max-w-sm">
              <p className="font-display text-lg font-bold text-white mb-2">
                Đang khôi phục khung cảnh 3D
              </p>
              <p className="text-sm text-slate-300">
                Trình duyệt vừa tạm ngắt WebGL. Vui lòng đợi giây lát hoặc tải lại trang.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }
);
