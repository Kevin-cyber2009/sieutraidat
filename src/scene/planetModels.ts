import * as THREE from 'three';
import type { BotRole, ClimateBlend, CreatureSpecies } from '../simulation/ecosystem';
import {
  getLandElevation,
  getSeaLevelOffset,
  getSurfaceRadiusAt,
  PLANET_RADIUS,
  POLAR_LATITUDE,
} from '../simulation/terrain';

export { getSurfaceRadiusAt, PLANET_RADIUS };

export interface PlanetBiomePalette {
  oceanLush: THREE.Color;
  seabed: THREE.Color;
  sand: THREE.Color;
  landBalanced: THREE.Color;
  landLush: THREE.Color;
  landHighLush: THREE.Color;
  atmoLush: THREE.Color;
}

export const BIOME_PALETTES: PlanetBiomePalette[] = [
  // 0: Ngọc Lục Bảo (Classic Emerald)
  {
    oceanLush: new THREE.Color('#0ea5e9'),
    seabed: new THREE.Color('#0c4a6e'),
    sand: new THREE.Color('#f3d59b'),
    landBalanced: new THREE.Color('#5ec472'),
    landLush: new THREE.Color('#2ed16e'),
    landHighLush: new THREE.Color('#86e86b'),
    atmoLush: new THREE.Color('#4de1e8'),
  },
  // 1: Đảo San Hô & Hoàng Hôn (Coral Meadow)
  {
    oceanLush: new THREE.Color('#2563eb'),
    seabed: new THREE.Color('#1e3a8a'),
    sand: new THREE.Color('#fde68a'),
    landBalanced: new THREE.Color('#84cc6c'),
    landLush: new THREE.Color('#4ade80'),
    landHighLush: new THREE.Color('#facc15'),
    atmoLush: new THREE.Color('#60a5fa'),
  },
  // 2: Rừng Bạc Hà (Mint Lagoon)
  {
    oceanLush: new THREE.Color('#06b6d4'),
    seabed: new THREE.Color('#155e75'),
    sand: new THREE.Color('#fef3c7'),
    landBalanced: new THREE.Color('#4fd1c5'),
    landLush: new THREE.Color('#2dd4bf'),
    landHighLush: new THREE.Color('#a7f3d0'),
    atmoLush: new THREE.Color('#5eead4'),
  },
  // 3: Thảo Nguyên Oải Hương (Lavender Blossom)
  {
    oceanLush: new THREE.Color('#3b82f6'),
    seabed: new THREE.Color('#1e3a8a'),
    sand: new THREE.Color('#fce7f3'),
    landBalanced: new THREE.Color('#86c99a'),
    landLush: new THREE.Color('#6ee7b7'),
    landHighLush: new THREE.Color('#c4b5fd'),
    atmoLush: new THREE.Color('#a78bfa'),
  },
];

export interface PlanetMeshBundle {
  mesh: THREE.Mesh;
  oceanMesh: THREE.Mesh;
  collisionSphere: THREE.Mesh;
  updateClimateColors: (
    blend: ClimateBlend,
    biomeIndex: number,
    temperatureC: number
  ) => void;
  dispose: () => void;
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();
const _cTarget = new THREE.Color();

const OCEAN_ARID = new THREE.Color('#0284c7');
const OCEAN_SCORCH = new THREE.Color('#b45309');
const OCEAN_FROZEN = new THREE.Color('#e0f4ff');

const LAND_ARID = new THREE.Color('#e2a856');
const LAND_SCORCH = new THREE.Color('#c94a29');
const LAND_FROZEN = new THREE.Color('#ebf6ff');
const LAND_PEAK_FROZEN = new THREE.Color('#d2ebff');
const POLAR_ICE = new THREE.Color('#f0f9ff');

export function createPlanetBundle(): PlanetMeshBundle {
  // Low-poly solid terrain with raised continents & sunken ocean basins
  const baseGeo = new THREE.IcosahedronGeometry(PLANET_RADIUS, 4);
  const geo = baseGeo.index ? baseGeo.toNonIndexed() : baseGeo;
  if (geo !== baseGeo) baseGeo.dispose();

  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const vertexCount = posAttr.count;
  const colors = new Float32Array(vertexCount * 3);
  const baseElevations = new Float32Array(vertexCount);
  const baseMaxElevations = new Float32Array(vertexCount);
  const baseLatitudes = new Float32Array(vertexCount);
  const baseVariations = new Float32Array(vertexCount);

  const v = new THREE.Vector3();
  const faceCenter = new THREE.Vector3();

  for (let i = 0; i < vertexCount; i += 3) {
    faceCenter.set(0, 0, 0);
    let maxVertElev = -999;
    for (let k = 0; k < 3; k++) {
      v.fromBufferAttribute(posAttr, i + k).normalize();
      const elev = getLandElevation(v.x, v.y, v.z);
      if (elev > maxVertElev) maxVertElev = elev;
      const r = PLANET_RADIUS + elev;
      posAttr.setXYZ(i + k, v.x * r, v.y * r, v.z * r);
      faceCenter.add(v);
    }
    faceCenter.divideScalar(3).normalize();
    const faceElev = getLandElevation(faceCenter.x, faceCenter.y, faceCenter.z);
    const absLat = Math.abs(faceCenter.y);
    const variation =
      (Math.sin(faceCenter.x * 17.3 + faceCenter.y * 11.7 + faceCenter.z * 23.1) * 0.5 +
        0.5) *
        0.08 -
      0.04;

    for (let k = 0; k < 3; k++) {
      baseElevations[i + k] = faceElev;
      baseMaxElevations[i + k] = maxVertElev;
      baseLatitudes[i + k] = absLat;
      baseVariations[i + k] = variation;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.78,
    metalness: 0.04,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'lowpoly_planet_continents';

  // Separate glossy translucent dynamic Ocean Sphere (fast Standard PBR for instant first-paint)
  const oceanGeo = new THREE.IcosahedronGeometry(PLANET_RADIUS, 4);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: '#0ea5e9',
    emissive: '#075985',
    emissiveIntensity: 0.16,
    roughness: 0.14,
    metalness: 0.16,
    flatShading: true,
    transparent: true,
    opacity: 0.76,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.receiveShadow = true;
  oceanMesh.renderOrder = 1;
  oceanMesh.name = 'dynamic_ocean_sphere';

  // Raycast collider at average planet surface
  const collisionGeo = new THREE.SphereGeometry(PLANET_RADIUS + 0.12, 42, 42);
  const collisionMat = new THREE.MeshBasicMaterial({ visible: false });
  const collisionSphere = new THREE.Mesh(collisionGeo, collisionMat);
  collisionSphere.name = 'planet_raycast_collider';

  const updateClimateColors = (
    blend: ClimateBlend,
    biomeIndex = 0,
    temperatureC = 22
  ) => {
    const palette = BIOME_PALETTES[biomeIndex % BIOME_PALETTES.length];
    const colorAttr = geo.attributes.color as THREE.BufferAttribute;
    const arr = colorAttr.array as Float32Array;

    // Polar ice melts cleanly when temperature rises above 55°C
    const iceMeltFactor = Math.max(0, Math.min(1, (temperatureC - 55) / 30));
    const polarCapThreshold = POLAR_LATITUDE + iceMeltFactor * 0.28;
    const seaLevel = getSeaLevelOffset(temperatureC);

    for (let i = 0; i < vertexCount; i += 3) {
      const elev = baseElevations[i];
      const maxVertElev = baseMaxElevations[i];
      const absLat = baseLatitudes[i];
      const shade = baseVariations[i];
      const isDeepSeabed = maxVertElev <= seaLevel + 0.008;
      const isCoastalSlope = elev <= seaLevel + 0.09 && maxVertElev > seaLevel + 0.008;

      if (isDeepSeabed) {
        _cTarget.copy(palette.seabed);
        if (blend.scorching > 0.01) _cTarget.lerp(OCEAN_SCORCH, blend.scorching * 0.5);
        if (blend.frozen > 0.01) _cTarget.lerp(OCEAN_FROZEN, blend.frozen * 0.65);
      } else if (absLat >= polarCapThreshold && iceMeltFactor < 0.95) {
        // Icy white polar landmass
        _cTarget.copy(POLAR_ICE);
      } else if (isCoastalSlope && blend.frozen < 0.5 && blend.scorching < 0.6) {
        // Warm low-poly sandy coastline & bright turquoise shallows
        _cTarget.copy(palette.sand);
        if (blend.arid > 0.01) _cTarget.lerp(LAND_ARID, blend.arid * 0.45);
      } else {
        const highFactor = Math.max(0, Math.min(1, (elev - 0.1) / 0.34));
        _cA.copy(palette.landBalanced).lerp(palette.landLush, blend.lush);
        _cB.copy(palette.landHighLush);
        _cTarget.copy(_cA).lerp(_cB, highFactor * (0.45 + blend.lush * 0.42));

        if (blend.arid > 0.01) _cTarget.lerp(LAND_ARID, blend.arid * 0.8);
        if (blend.scorching > 0.01) _cTarget.lerp(LAND_SCORCH, blend.scorching * 0.88);
        if (blend.frozen > 0.01) {
          _cA.copy(LAND_FROZEN).lerp(LAND_PEAK_FROZEN, highFactor);
          _cTarget.lerp(_cA, blend.frozen * 0.94);
        }
      }

      const r = Math.max(0, Math.min(1, _cTarget.r + shade));
      const g = Math.max(0, Math.min(1, _cTarget.g + shade));
      const b = Math.max(0, Math.min(1, _cTarget.b + shade));

      for (let k = 0; k < 3; k++) {
        const idx = (i + k) * 3;
        arr[idx] = r;
        arr[idx + 1] = g;
        arr[idx + 2] = b;
      }
    }
    colorAttr.needsUpdate = true;

    // Update Ocean Sphere appearance & sea-level expansion / glacial freeze
    const freezeFactor =
      temperatureC < 0 ? Math.min(1, Math.abs(temperatureC) / 10) : blend.frozen * 0.35;

    _cTarget.copy(palette.oceanLush);
    if (blend.arid > 0.01) _cTarget.lerp(OCEAN_ARID, blend.arid * 0.5);
    if (blend.scorching > 0.01) _cTarget.lerp(OCEAN_SCORCH, blend.scorching * 0.55);
    if (freezeFactor > 0.01) _cTarget.lerp(OCEAN_FROZEN, freezeFactor);
    oceanMat.color.copy(_cTarget);

    oceanMat.opacity = 0.77 + freezeFactor * 0.21;
    oceanMat.roughness = 0.14 + freezeFactor * 0.24;
    oceanMat.emissiveIntensity = 0.14 * (1 - freezeFactor * 0.6);

    const targetScale = (PLANET_RADIUS + seaLevel) / PLANET_RADIUS;
    oceanMesh.scale.setScalar(targetScale);
  };

  updateClimateColors({ lush: 0.7, arid: 0, scorching: 0, frozen: 0 }, 0, 22);

  return {
    mesh,
    oceanMesh,
    collisionSphere,
    updateClimateColors,
    dispose: () => {
      geo.dispose();
      material.dispose();
      oceanGeo.dispose();
      oceanMat.dispose();
      collisionGeo.dispose();
      collisionMat.dispose();
    },
  };
}

/** Orbiting Low-Poly Sun & Moon for the 60-second Day/Night Cycle */
export interface CelestialBundle {
  sunGroup: THREE.Group;
  moonGroup: THREE.Group;
  dispose: () => void;
}

export function createCelestialBundle(): CelestialBundle {
  const sunGroup = new THREE.Group();
  const sunGeo = new THREE.IcosahedronGeometry(0.62, 1);
  const sunMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
  const sunCore = new THREE.Mesh(sunGeo, sunMat);

  const sunHaloGeo = new THREE.IcosahedronGeometry(0.95, 1);
  const sunHaloMat = new THREE.MeshBasicMaterial({
    color: '#fb923c',
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sunHalo = new THREE.Mesh(sunHaloGeo, sunHaloMat);
  sunGroup.add(sunCore, sunHalo);

  const moonGroup = new THREE.Group();
  const moonGeo = new THREE.IcosahedronGeometry(0.42, 1);
  const moonMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    emissive: '#93c5fd',
    emissiveIntensity: 0.45,
    flatShading: true,
    roughness: 0.72,
  });
  const moonCore = new THREE.Mesh(moonGeo, moonMat);

  const moonHaloGeo = new THREE.SphereGeometry(0.68, 12, 12);
  const moonHaloMat = new THREE.MeshBasicMaterial({
    color: '#93c5fd',
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const moonHalo = new THREE.Mesh(moonHaloGeo, moonHaloMat);
  moonGroup.add(moonCore, moonHalo);

  return {
    sunGroup,
    moonGroup,
    dispose: () => {
      sunGeo.dispose();
      sunMat.dispose();
      sunHaloGeo.dispose();
      sunHaloMat.dispose();
      moonGeo.dispose();
      moonMat.dispose();
      moonHaloGeo.dispose();
      moonHaloMat.dispose();
    },
  };
}

/** Shimmering Polar Aurora Borealis & Australis ribbons when planet is "Thiên đường xanh" */
export interface AuroraBundle {
  group: THREE.Group;
  uniforms: {
    uTime: { value: number };
    uOpacity: { value: number };
  };
  dispose: () => void;
}

export function createAuroraBundle(): AuroraBundle {
  const group = new THREE.Group();
  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
  };

  const geo = new THREE.CylinderGeometry(2.55, 3.05, 1.35, 48, 8, true);
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float angle = atan(pos.z, pos.x);
        float ripple = sin(angle * 4.0 + uTime * 1.45) * 0.24
                     + cos(angle * 7.0 - uTime * 1.1) * 0.14;
        pos.x += cos(angle) * ripple;
        pos.z += sin(angle) * ripple;
        pos.y += sin(angle * 3.0 + uTime * 0.9) * 0.12;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float verticalFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
        float curtain = 0.55 + 0.45 * sin(vUv.x * 37.699 + uTime * 2.1 + vUv.y * 4.0);
        vec3 green = vec3(0.18, 0.95, 0.68);
        vec3 cyan = vec3(0.22, 0.82, 0.98);
        vec3 violet = vec3(0.68, 0.38, 0.98);
        vec3 col = mix(green, cyan, smoothstep(0.15, 0.55, vUv.y));
        col = mix(col, violet, smoothstep(0.55, 0.95, vUv.y));
        float alpha = verticalFade * curtain * 0.62 * uOpacity;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const north = new THREE.Mesh(geo, mat);
  north.position.y = PLANET_RADIUS + 0.55;
  north.renderOrder = 4;

  const south = new THREE.Mesh(geo, mat);
  south.position.y = -(PLANET_RADIUS + 0.55);
  south.rotation.x = Math.PI;
  south.renderOrder = 4;

  group.add(north, south);

  return {
    group,
    uniforms,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** Automatic Flapping 3D Bird Flock circling the sky when forests thrive */
export interface BirdFlockBundle {
  root: THREE.Group;
  birds: Array<{
    group: THREE.Group;
    wingL: THREE.Mesh;
    wingR: THREE.Mesh;
    orbitRadius: number;
    inclination: number;
    ascNode: number;
    phase: number;
    speed: number;
    flapSpeed: number;
  }>;
  dispose: () => void;
}

export function createBirdFlock(count = 8): BirdFlockBundle {
  const root = new THREE.Group();
  const bodyGeo = new THREE.ConeGeometry(0.055, 0.18, 4);
  bodyGeo.rotateX(Math.PI / 2);
  const wingGeo = new THREE.BoxGeometry(0.16, 0.018, 0.075);
  wingGeo.translate(0.08, 0, 0);

  const colors = ['#f8fafc', '#fef08a', '#bae6fd', '#fbcfe8'];
  const mats = colors.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 0.22,
        flatShading: true,
        roughness: 0.55,
      })
  );

  const birds: BirdFlockBundle['birds'] = [];

  for (let i = 0; i < count; i++) {
    const mat = mats[i % mats.length];
    const g = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, mat);
    const wingL = new THREE.Mesh(wingGeo, mat);
    wingL.rotation.y = Math.PI;
    const wingR = new THREE.Mesh(wingGeo, mat);
    g.add(body, wingL, wingR);
    root.add(g);

    birds.push({
      group: g,
      wingL,
      wingR,
      orbitRadius: PLANET_RADIUS + 1.1 + (i % 3) * 0.25,
      inclination: ((i % 4) - 1.5) * 0.38,
      ascNode: (i / count) * Math.PI * 2,
      phase: (i * 0.85) % (Math.PI * 2),
      speed: 0.34 + (i % 3) * 0.04,
      flapSpeed: 9.5 + (i % 3) * 1.4,
    });
  }

  return {
    root,
    birds,
    dispose: () => {
      bodyGeo.dispose();
      wingGeo.dispose();
      mats.forEach((m) => m.dispose());
    },
  };
}

export interface AtmosphereBundle {
  mesh: THREE.Mesh;
  uniforms: {
    uColor: { value: THREE.Color };
    uIntensity: { value: number };
  };
  dispose: () => void;
}

export function createAtmosphereBundle(): AtmosphereBundle {
  const geo = new THREE.SphereGeometry(PLANET_RADIUS * 1.18, 44, 44);
  const uniforms = {
    uColor: { value: new THREE.Color('#5ce1e6') },
    uIntensity: { value: 0.92 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        float inward = clamp(dot(-vNormalWorld, vViewDir), 0.0, 1.0);
        float glow = pow(inward, 3.8) * uIntensity;
        gl_FragColor = vec4(uColor, glow);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  mesh.name = 'planet_atmosphere';

  return {
    mesh,
    uniforms,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

export interface StarfieldBundle {
  points: THREE.Points;
  update: (elapsed: number) => void;
  dispose: () => void;
}

export function createStarfieldBundle(): StarfieldBundle {
  const count = 1100;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const sizes = new Float32Array(count);

  const palette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#dbeafe'),
    new THREE.Color('#fef3c7'),
    new THREE.Color('#e0e7ff'),
    new THREE.Color('#fbcfe8'),
  ];

  for (let i = 0; i < count; i++) {
    const r = 52 + Math.random() * 82;
    const u = Math.random();
    const v = Math.random();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const col = palette[i % palette.length];
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;

    phases[i] = Math.random() * Math.PI * 2;
    sizes[i] = 2.6 + Math.random() * 4.4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const uniforms = {
    uTime: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute float aPhase;
      attribute float aSize;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uTime;
      void main() {
        vColor = color;
        vTwinkle = 0.45 + 0.55 * sin(uTime * 2.4 + aPhase);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * (95.0 / -mvPosition.z) * (0.8 + 0.35 * vTwinkle), 1.6, 9.5);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float dist = length(gl_PointCoord - vec2(0.5));
        if (dist > 0.5) discard;
        float alpha = smoothstep(0.5, 0.08, dist) * vTwinkle;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  return {
    points,
    update: (elapsed: number) => {
      uniforms.uTime.value = elapsed;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

export interface CommunityBotCursor {
  group: THREE.Group;
  role: BotRole;
  colorHex: string;
  orbitRadius: number;
  inclination: number;
  ascNode: number;
  phase: number;
  speed: number;
  bobAmp: number;
  // Active dive-to-target animation state
  diveState: 'orbit' | 'diving' | 'returning';
  diveStartPos: THREE.Vector3;
  diveTargetLocalDir: THREE.Vector3;
  diveProgress: number;
  diveDuration: number;
  onArrive?: () => void;
}

export const BOT_ROLE_COLORS: Record<BotRole, string> = {
  forest: '#34d399', // 🌿 Thần Rừng
  architect: '#fbbf24', // 🏗️ Kiến Trúc Sư
  animal_lover: '#f472b6', // 🐾 Người Yêu Động Vật
  destroyer: '#fb7185', // ☄️ Kẻ Phá Đám
};

export function createCommunityBotCursors(count = 24): {
  root: THREE.Group;
  items: CommunityBotCursor[];
  dispose: () => void;
} {
  const root = new THREE.Group();
  const coreGeo = new THREE.OctahedronGeometry(0.095, 0);
  const haloGeo = new THREE.SphereGeometry(0.2, 10, 10);

  // 8 forest (33%), 6 architect (25%), 6 animal_lover (25%), 4 destroyer (17%)
  const roleDistribution: BotRole[] = [
    'forest', 'forest', 'forest', 'forest', 'forest', 'forest', 'forest', 'forest',
    'architect', 'architect', 'architect', 'architect', 'architect', 'architect',
    'animal_lover', 'animal_lover', 'animal_lover', 'animal_lover', 'animal_lover', 'animal_lover',
    'destroyer', 'destroyer', 'destroyer', 'destroyer',
  ];

  const materialsToDispose: THREE.Material[] = [];
  const roleMats: Record<BotRole, { core: THREE.MeshBasicMaterial; halo: THREE.MeshBasicMaterial }> =
    {} as Record<BotRole, { core: THREE.MeshBasicMaterial; halo: THREE.MeshBasicMaterial }>;

  (['forest', 'architect', 'animal_lover', 'destroyer'] as BotRole[]).forEach((role) => {
    const color = BOT_ROLE_COLORS[role];
    const core = new THREE.MeshBasicMaterial({ color });
    const halo = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    materialsToDispose.push(core, halo);
    roleMats[role] = { core, halo };
  });

  const items: CommunityBotCursor[] = [];

  for (let i = 0; i < count; i++) {
    const role = roleDistribution[i % roleDistribution.length];
    const mats = roleMats[role];

    const g = new THREE.Group();
    const core = new THREE.Mesh(coreGeo, mats.core);
    const halo = new THREE.Mesh(haloGeo, mats.halo);
    g.add(core, halo);
    root.add(g);

    items.push({
      group: g,
      role,
      colorHex: BOT_ROLE_COLORS[role],
      orbitRadius: PLANET_RADIUS + 1.15 + (i % 5) * 0.32,
      inclination: ((i * 0.53) % 2.4) - 1.2,
      ascNode: (i / count) * Math.PI * 2,
      phase: (i * 1.47) % (Math.PI * 2),
      speed: 0.18 + (i % 4) * 0.055,
      bobAmp: 0.1 + (i % 2) * 0.06,
      diveState: 'orbit',
      diveStartPos: new THREE.Vector3(),
      diveTargetLocalDir: new THREE.Vector3(0, 1, 0),
      diveProgress: 0,
      diveDuration: 0.62,
    });
  }

  return {
    root,
    items,
    dispose: () => {
      coreGeo.dispose();
      haloGeo.dispose();
      materialsToDispose.forEach((m) => m.dispose());
    },
  };
}

/** Creates a crisp procedural CanvasTexture Sprite banner for an orbiting satellite message */
export function createMessageBannerSprite(
  text: string,
  author: string,
  accentHex: string
): { sprite: THREE.Sprite; texture: THREE.CanvasTexture; material: THREE.SpriteMaterial } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const pad = 10;
  const r = 24;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;
  ctx.beginPath();
  ctx.roundRect(pad, pad, w, h, r);
  ctx.fillStyle = 'rgba(13, 21, 44, 0.9)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.font = '600 20px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillStyle = accentHex;
  ctx.textBaseline = 'top';
  ctx.fillText(`🛰️ ${author}`, pad + 20, pad + 12);

  ctx.font = '700 25px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillStyle = '#f8fafc';
  const display = text.length > 34 ? `${text.slice(0, 33)}…` : text;
  ctx.fillText(display, pad + 20, pad + 44);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(2.55, 0.56, 1);

  return { sprite, texture, material };
}

/** Shared low-poly geometry & material library (compact proportions for massive 6.8 planet) */
export class PlanetAssetLibrary {
  // Compact Trees
  private trunkGeo = new THREE.CylinderGeometry(0.036, 0.06, 0.24, 6);
  private rootGeo = new THREE.CylinderGeometry(0.058, 0.082, 0.04, 6);
  private pineBottomGeo = new THREE.ConeGeometry(0.175, 0.26, 6);
  private pineMidGeo = new THREE.ConeGeometry(0.135, 0.22, 6);
  private pineTopGeo = new THREE.ConeGeometry(0.092, 0.18, 6);
  private canopyGeo = new THREE.IcosahedronGeometry(0.13, 0);

  // Compact Land House
  private foundationGeo = new THREE.BoxGeometry(0.27, 0.04, 0.23);
  private houseWallGeo = new THREE.BoxGeometry(0.23, 0.175, 0.19);
  private houseRoofGeo = new THREE.ConeGeometry(0.21, 0.155, 4);
  private chimneyGeo = new THREE.BoxGeometry(0.044, 0.1, 0.044);
  private doorGeo = new THREE.BoxGeometry(0.054, 0.092, 0.018);
  private windowGeo = new THREE.BoxGeometry(0.048, 0.048, 0.016);
  private smokePuffGeo = new THREE.IcosahedronGeometry(0.028, 0);

  // Floating Ocean Boat House
  private boatHullGeo = new THREE.BoxGeometry(0.24, 0.075, 0.42);
  private boatBowGeo = new THREE.ConeGeometry(0.145, 0.16, 4);
  private boatCabinGeo = new THREE.BoxGeometry(0.19, 0.13, 0.21);
  private boatRoofGeo = new THREE.BoxGeometry(0.22, 0.028, 0.24);
  private boatMastGeo = new THREE.CylinderGeometry(0.012, 0.015, 0.34, 5);
  private boatSailGeo = new THREE.BoxGeometry(0.016, 0.21, 0.17);

  // Evolved Skyscraper (impressive silhouette yet crisp on 6.8 world)
  private skyPodiumGeo = new THREE.BoxGeometry(0.38, 0.1, 0.38);
  private skyLowerGeo = new THREE.BoxGeometry(0.3, 0.48, 0.3);
  private skyMidGeo = new THREE.BoxGeometry(0.23, 0.36, 0.23);
  private skyTopGeo = new THREE.BoxGeometry(0.16, 0.2, 0.16);
  private skySpireGeo = new THREE.CylinderGeometry(0.01, 0.026, 0.22, 6);
  private skyBandGeo = new THREE.BoxGeometry(0.315, 0.032, 0.315);
  private skyBandMidGeo = new THREE.BoxGeometry(0.245, 0.03, 0.245);

  // Evolved Ancient Giant Tree
  private ancientTrunkGeo = new THREE.CylinderGeometry(0.1, 0.18, 0.52, 7);
  private ancientButtressGeo = new THREE.ConeGeometry(0.12, 0.26, 5);
  private ancientCanopyGeo = new THREE.IcosahedronGeometry(0.26, 1);
  private fireflyDotGeo = new THREE.OctahedronGeometry(0.032, 0);

  // 3D Rainbow half-torus bands
  private rainbowBandGeos = [
    new THREE.TorusGeometry(0.84, 0.032, 6, 26, Math.PI),
    new THREE.TorusGeometry(0.77, 0.032, 6, 26, Math.PI),
    new THREE.TorusGeometry(0.7, 0.032, 6, 26, Math.PI),
    new THREE.TorusGeometry(0.63, 0.032, 6, 26, Math.PI),
    new THREE.TorusGeometry(0.56, 0.032, 6, 26, Math.PI),
  ];

  // Creatures (Cat, Sheep, Deer, Whale, Jellyfish, Penguin)
  private unitBox = new THREE.BoxGeometry(1, 1, 1);
  private earCone = new THREE.ConeGeometry(0.024, 0.052, 4);
  private woolPuff = new THREE.IcosahedronGeometry(0.072, 0);
  private whaleBodyGeo = new THREE.DodecahedronGeometry(0.145, 0);
  private jellyBellGeo = new THREE.SphereGeometry(
    0.095,
    10,
    8,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.62
  );
  private jellyTentacleGeo = new THREE.CylinderGeometry(0.008, 0.005, 0.14, 4);
  private penguinBodyGeo = new THREE.CylinderGeometry(0.052, 0.068, 0.16, 6);
  private beakGeo = new THREE.ConeGeometry(0.02, 0.048, 4);

  // Cloud & Rain
  private cloudPuff = new THREE.IcosahedronGeometry(0.18, 1);
  private raindropGeo = new THREE.CylinderGeometry(0.009, 0.012, 0.13, 4);

  // Fire & Meteor
  private scorchGeo = new THREE.CircleGeometry(0.2, 8);
  private flameOuterGeo = new THREE.ConeGeometry(0.13, 0.38, 5);
  private flameMidGeo = new THREE.ConeGeometry(0.088, 0.28, 5);
  private flameCoreGeo = new THREE.ConeGeometry(0.05, 0.18, 5);
  private emberGeo = new THREE.BoxGeometry(0.036, 0.036, 0.036);

  private meteorRockGeo = new THREE.DodecahedronGeometry(0.24, 0);
  private meteorGlowGeo = new THREE.IcosahedronGeometry(0.3, 0);

  // Raid Bosses (UFO & Super Meteor — grand scale for 6.8 planet!)
  private ufoDiskGeo = new THREE.CylinderGeometry(0.68, 1.25, 0.34, 12);
  private ufoUnderGeo = new THREE.CylinderGeometry(0.92, 0.42, 0.22, 12);
  private ufoDomeGeo = new THREE.SphereGeometry(0.6, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
  private ufoBeamGeo = new THREE.CylinderGeometry(0.32, 1.05, 3.0, 12, 1, true);
  private ufoRimLightGeo = new THREE.SphereGeometry(0.085, 6, 6);

  private superMeteorGeo = new THREE.DodecahedronGeometry(1.18, 1);
  private superMeteorAuraGeo = new THREE.IcosahedronGeometry(1.44, 1);
  private miniRockGeo = new THREE.DodecahedronGeometry(0.22, 0);

  // Satellite
  private satBodyGeo = new THREE.OctahedronGeometry(0.16, 0);
  private satWingGeo = new THREE.BoxGeometry(0.38, 0.022, 0.14);
  private satDishGeo = new THREE.ConeGeometry(0.09, 0.08, 6);

  // Shared Materials
  private woodMat = new THREE.MeshStandardMaterial({ color: '#8b5a3c', flatShading: true, roughness: 0.9, metalness: 0.02 });
  private boatWoodMat = new THREE.MeshStandardMaterial({ color: '#a16207', flatShading: true, roughness: 0.78 });
  private ancientBarkMat = new THREE.MeshStandardMaterial({ color: '#6d442b', flatShading: true, roughness: 0.92 });
  private pineMatA = new THREE.MeshStandardMaterial({ color: '#22c55e', flatShading: true, roughness: 0.68 });
  private pineMatB = new THREE.MeshStandardMaterial({ color: '#16a34a', flatShading: true, roughness: 0.65 });
  private oakMat = new THREE.MeshStandardMaterial({ color: '#4ade80', flatShading: true, roughness: 0.64 });
  private ancientCanopyMat = new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#065f46', emissiveIntensity: 0.32, flatShading: true, roughness: 0.55 });
  private ancientHighlightMat = new THREE.MeshStandardMaterial({ color: '#34d399', emissive: '#059669', emissiveIntensity: 0.42, flatShading: true, roughness: 0.52 });
  private fireflyGlowMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
  private blossomMat = new THREE.MeshStandardMaterial({ color: '#f9a8d4', flatShading: true, roughness: 0.58 });

  private stoneMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', flatShading: true, roughness: 0.88, metalness: 0.06 });
  private skyBodyMat = new THREE.MeshStandardMaterial({ color: '#1e293b', flatShading: true, roughness: 0.3, metalness: 0.68 });

  // Day vs Night window materials (swapped dynamically by terminator!)
  public readonly windowDayMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#38bdf8',
    emissiveIntensity: 0.14,
    roughness: 0.2,
    metalness: 0.35,
  });
  public readonly windowNightMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#fbbf24',
    emissiveIntensity: 2.35,
    roughness: 0.15,
    metalness: 0.08,
  });

  public readonly skyDayMats = [
    new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.25, roughness: 0.22, metalness: 0.45 }),
    new THREE.MeshStandardMaterial({ color: '#f472b6', emissive: '#db2777', emissiveIntensity: 0.25, roughness: 0.22, metalness: 0.45 }),
    new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#d97706', emissiveIntensity: 0.25, roughness: 0.22, metalness: 0.45 }),
  ];
  public readonly skyNightMats = [
    new THREE.MeshStandardMaterial({ color: '#7dd3fc', emissive: '#0ea5e9', emissiveIntensity: 2.4, roughness: 0.15 }),
    new THREE.MeshStandardMaterial({ color: '#f9a8d4', emissive: '#ec4899', emissiveIntensity: 2.4, roughness: 0.15 }),
    new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 2.35, roughness: 0.15 }),
  ];

  // Bioluminescent jellyfish day vs night glow
  public readonly jellyDayMat = new THREE.MeshStandardMaterial({
    color: '#67e8f9',
    emissive: '#22d3ee',
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.78,
    roughness: 0.2,
  });
  public readonly jellyNightMat = new THREE.MeshStandardMaterial({
    color: '#e879f9',
    emissive: '#c026d3',
    emissiveIntensity: 2.2,
    transparent: true,
    opacity: 0.92,
    roughness: 0.15,
  });

  private rainbowMats = [
    new THREE.MeshStandardMaterial({ color: '#f87171', emissive: '#ef4444', emissiveIntensity: 0.65, transparent: true, opacity: 0.88, roughness: 0.3 }),
    new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#f97316', emissiveIntensity: 0.65, transparent: true, opacity: 0.88, roughness: 0.3 }),
    new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#eab308', emissiveIntensity: 0.65, transparent: true, opacity: 0.88, roughness: 0.3 }),
    new THREE.MeshStandardMaterial({ color: '#4ade80', emissive: '#22c55e', emissiveIntensity: 0.65, transparent: true, opacity: 0.88, roughness: 0.3 }),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.65, transparent: true, opacity: 0.88, roughness: 0.3 }),
  ];

  private houseWalls = [
    new THREE.MeshStandardMaterial({ color: '#fff7ed', flatShading: true, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: '#fef3c7', flatShading: true, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: '#e0f2fe', flatShading: true, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: '#fce7f3', flatShading: true, roughness: 0.78 }),
  ];
  private houseRoofs = [
    new THREE.MeshStandardMaterial({ color: '#ef6c57', flatShading: true, roughness: 0.52, metalness: 0.08 }),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', flatShading: true, roughness: 0.48, metalness: 0.1 }),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', flatShading: true, roughness: 0.5, metalness: 0.08 }),
    new THREE.MeshStandardMaterial({ color: '#a855f7', flatShading: true, roughness: 0.48, metalness: 0.1 }),
  ];
  private sailMats = [
    new THREE.MeshStandardMaterial({ color: '#fef08a', flatShading: true, roughness: 0.65 }),
    new THREE.MeshStandardMaterial({ color: '#f9a8d4', flatShading: true, roughness: 0.65 }),
    new THREE.MeshStandardMaterial({ color: '#bae6fd', flatShading: true, roughness: 0.65 }),
  ];

  private doorMat = new THREE.MeshStandardMaterial({ color: '#7c4a2d', flatShading: true, roughness: 0.85 });
  private smokeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', flatShading: true, transparent: true, opacity: 0.7, roughness: 0.9 });

  // Creature Materials
  private catFurMat = new THREE.MeshStandardMaterial({ color: '#fb923c', flatShading: true, roughness: 0.72 });
  private catBellyMat = new THREE.MeshStandardMaterial({ color: '#ffedd5', flatShading: true, roughness: 0.76 });
  private sheepWoolMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', flatShading: true, roughness: 0.88 });
  private sheepFaceMat = new THREE.MeshStandardMaterial({ color: '#334155', flatShading: true, roughness: 0.65 });
  private deerCoatMat = new THREE.MeshStandardMaterial({ color: '#c27849', flatShading: true, roughness: 0.74 });
  private deerAntlerMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', flatShading: true, roughness: 0.7 });
  private whaleBodyMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', flatShading: true, roughness: 0.34, metalness: 0.1 });
  private whaleBellyMat = new THREE.MeshStandardMaterial({ color: '#dbeafe', flatShading: true, roughness: 0.42 });
  private penguinDarkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', flatShading: true, roughness: 0.58 });
  private penguinOrangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', flatShading: true, roughness: 0.52 });
  private eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.2 });
  private pinkNoseMat = new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.45 });

  private cloudMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', emissive: '#bae6fd', emissiveIntensity: 0.18, flatShading: true, roughness: 0.82 });
  private raindropMat = new THREE.MeshStandardMaterial({ color: '#7dd3fc', emissive: '#38bdf8', emissiveIntensity: 0.6, transparent: true, opacity: 0.85, roughness: 0.15 });
  private scorchMat = new THREE.MeshStandardMaterial({ color: '#1e1b18', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  private flameOuterMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 1.15, flatShading: true, roughness: 0.4 });
  private flameMidMat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 1.35, flatShading: true, roughness: 0.35 });
  private flameCoreMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#facc15', emissiveIntensity: 1.6, flatShading: true, roughness: 0.2 });
  private meteorRockMat = new THREE.MeshStandardMaterial({ color: '#451a03', emissive: '#ea580c', emissiveIntensity: 0.9, flatShading: true, roughness: 0.82 });
  private meteorGlowMat = new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false });

  private ufoHullMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', flatShading: true, roughness: 0.25, metalness: 0.82 });
  private ufoDomeMat = new THREE.MeshStandardMaterial({ color: '#67e8f9', emissive: '#06b6d4', emissiveIntensity: 0.75, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.85 });
  private ufoLightMat = new THREE.MeshBasicMaterial({ color: '#4ade80' });
  private ufoBeamMat = new THREE.MeshBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.24, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });

  private satGoldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', flatShading: true, roughness: 0.3, metalness: 0.8 });
  private satPanelMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', emissive: '#1e40af', emissiveIntensity: 0.35, flatShading: true, roughness: 0.25, metalness: 0.55 });

  createTree(variant: number): THREE.Group {
    const group = new THREE.Group();
    const root = new THREE.Mesh(this.rootGeo, this.woodMat);
    root.position.y = 0.02;
    group.add(root);

    const trunk = new THREE.Mesh(this.trunkGeo, this.woodMat);
    trunk.position.y = 0.12;
    trunk.castShadow = true;
    group.add(trunk);

    if (variant === 0) {
      const c1 = new THREE.Mesh(this.pineBottomGeo, this.pineMatB);
      c1.position.y = 0.28;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(this.pineMidGeo, this.pineMatA);
      c2.position.y = 0.42;
      c2.rotation.y = 0.5;
      c2.castShadow = true;
      const c3 = new THREE.Mesh(this.pineTopGeo, this.oakMat);
      c3.position.y = 0.54;
      c3.rotation.y = 1.0;
      group.add(c1, c2, c3);
    } else if (variant === 1) {
      const offsets: [number, number, number, number][] = [
        [0, 0.34, 0, 1.1],
        [0.09, 0.28, 0.05, 0.78],
        [-0.08, 0.29, -0.05, 0.8],
        [0.02, 0.42, -0.04, 0.72],
      ];
      offsets.forEach(([x, y, z, s], idx) => {
        const crown = new THREE.Mesh(
          this.canopyGeo,
          idx % 2 === 0 ? this.oakMat : this.pineMatA
        );
        crown.position.set(x, y, z);
        crown.scale.setScalar(s);
        crown.rotation.set(idx * 0.6, idx * 1.1, 0);
        crown.castShadow = true;
        group.add(crown);
      });
    } else {
      const offsets: [number, number, number, number][] = [
        [0, 0.33, 0, 1.08],
        [0.08, 0.29, -0.04, 0.76],
        [-0.08, 0.3, 0.05, 0.78],
        [0, 0.41, 0.03, 0.68],
      ];
      offsets.forEach(([x, y, z, s], idx) => {
        const crown = new THREE.Mesh(this.canopyGeo, this.blossomMat);
        crown.position.set(x, y, z);
        crown.scale.setScalar(s);
        crown.rotation.set(idx * 0.5, idx * 0.9, 0);
        crown.castShadow = true;
        group.add(crown);
      });
    }
    return group;
  }

  createAncientTree(): THREE.Group {
    const group = new THREE.Group();

    const trunk = new THREE.Mesh(this.ancientTrunkGeo, this.ancientBarkMat);
    trunk.position.y = 0.25;
    trunk.castShadow = true;
    group.add(trunk);

    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2;
      const root = new THREE.Mesh(this.ancientButtressGeo, this.ancientBarkMat);
      root.position.set(Math.cos(angle) * 0.13, 0.1, Math.sin(angle) * 0.13);
      root.rotation.z = -Math.cos(angle) * 0.38;
      root.rotation.x = Math.sin(angle) * 0.38;
      group.add(root);
    }

    const crowns: [number, number, number, number][] = [
      [0, 0.66, 0, 1.25],
      [0.27, 0.56, 0.1, 0.92],
      [-0.26, 0.58, -0.11, 0.95],
      [0.06, 0.6, -0.26, 0.88],
      [-0.08, 0.8, 0.07, 0.8],
    ];
    crowns.forEach(([x, y, z, s], idx) => {
      const c = new THREE.Mesh(
        this.ancientCanopyGeo,
        idx % 2 === 0 ? this.ancientCanopyMat : this.ancientHighlightMat
      );
      c.position.set(x, y, z);
      c.scale.setScalar(s);
      c.rotation.set(idx * 0.7, idx * 1.1, 0);
      c.castShadow = true;
      group.add(c);
    });

    const fireflies = new THREE.Group();
    fireflies.name = 'ancient_fireflies';
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Mesh(this.fireflyDotGeo, this.fireflyGlowMat);
      const a = (i / 6) * Math.PI * 2;
      f.position.set(Math.cos(a) * 0.52, 0.45 + (i % 3) * 0.18, Math.sin(a) * 0.52);
      f.userData.phase = i * 1.1;
      fireflies.add(f);
    }
    group.add(fireflies);

    return group;
  }

  createHouse(variant: number): THREE.Group {
    const group = new THREE.Group();
    const wallMat = this.houseWalls[variant % this.houseWalls.length];
    const roofMat = this.houseRoofs[variant % this.houseRoofs.length];

    const foundation = new THREE.Mesh(this.foundationGeo, this.stoneMat);
    foundation.position.y = 0.02;
    group.add(foundation);

    const walls = new THREE.Mesh(this.houseWallGeo, wallMat);
    walls.position.y = 0.128;
    walls.castShadow = true;
    walls.receiveShadow = true;
    group.add(walls);

    const roof = new THREE.Mesh(this.houseRoofGeo, roofMat);
    roof.position.y = 0.29;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.12, 1, 0.98);
    roof.castShadow = true;
    group.add(roof);

    const chimney = new THREE.Mesh(this.chimneyGeo, this.stoneMat);
    chimney.position.set(0.068, 0.315, -0.04);
    group.add(chimney);

    const puff = new THREE.Mesh(this.smokePuffGeo, this.smokeMat);
    puff.position.set(0.068, 0.39, -0.04);
    puff.name = 'chimney_puff';
    group.add(puff);

    const door = new THREE.Mesh(this.doorGeo, this.doorMat);
    door.position.set(0, 0.088, 0.098);
    group.add(door);

    const winFront = new THREE.Mesh(this.windowGeo, this.windowNightMat);
    winFront.position.set(0.066, 0.14, 0.098);
    winFront.userData.nightGlow = 'house';
    group.add(winFront);

    const winLeft = new THREE.Mesh(this.windowGeo, this.windowNightMat);
    winLeft.position.set(-0.118, 0.136, 0);
    winLeft.rotation.y = Math.PI / 2;
    winLeft.userData.nightGlow = 'house';
    group.add(winLeft);

    const winRight = new THREE.Mesh(this.windowGeo, this.windowNightMat);
    winRight.position.set(0.118, 0.136, 0);
    winRight.rotation.y = Math.PI / 2;
    winRight.userData.nightGlow = 'house';
    group.add(winRight);

    return group;
  }

  /** Cute Floating Boat-House (built automatically when clicking Ocean with House tool!) */
  createBoatHouse(variant: number): THREE.Group {
    const group = new THREE.Group();
    const sailMat = this.sailMats[variant % this.sailMats.length];
    const roofMat = this.houseRoofs[(variant + 1) % this.houseRoofs.length];

    const hull = new THREE.Mesh(this.boatHullGeo, this.boatWoodMat);
    hull.position.y = 0.032;
    hull.castShadow = true;
    group.add(hull);

    const bow = new THREE.Mesh(this.boatBowGeo, this.boatWoodMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.z = Math.PI / 4;
    bow.position.set(0, 0.032, 0.27);
    group.add(bow);

    const cabin = new THREE.Mesh(this.boatCabinGeo, this.houseWalls[variant % this.houseWalls.length]);
    cabin.position.set(0, 0.13, -0.05);
    cabin.castShadow = true;
    group.add(cabin);

    const cabinRoof = new THREE.Mesh(this.boatRoofGeo, roofMat);
    cabinRoof.position.set(0, 0.205, -0.05);
    group.add(cabinRoof);

    // Glowing cabin windows (auto bright at night!)
    const winL = new THREE.Mesh(this.windowGeo, this.windowNightMat);
    winL.position.set(-0.098, 0.135, -0.05);
    winL.rotation.y = Math.PI / 2;
    winL.userData.nightGlow = 'house';
    const winR = new THREE.Mesh(this.windowGeo, this.windowNightMat);
    winR.position.set(0.098, 0.135, -0.05);
    winR.rotation.y = Math.PI / 2;
    winR.userData.nightGlow = 'house';
    group.add(winL, winR);

    const mast = new THREE.Mesh(this.boatMastGeo, this.woodMat);
    mast.position.set(0, 0.22, 0.14);
    group.add(mast);

    const sail = new THREE.Mesh(this.boatSailGeo, sailMat);
    sail.position.set(0.01, 0.26, 0.16);
    sail.rotation.y = 0.35;
    group.add(sail);

    return group;
  }

  createSkyscraper(variant: number): THREE.Group {
    const group = new THREE.Group();
    const vIdx = variant % this.skyNightMats.length;
    const neonMat = this.skyNightMats[vIdx];
    const glowTag = `sky_${vIdx}`;

    const podium = new THREE.Mesh(this.skyPodiumGeo, this.stoneMat);
    podium.position.y = 0.05;
    group.add(podium);

    const lower = new THREE.Mesh(this.skyLowerGeo, this.skyBodyMat);
    lower.position.y = 0.34;
    lower.castShadow = true;
    group.add(lower);

    [0.2, 0.34, 0.48].forEach((y) => {
      const band = new THREE.Mesh(this.skyBandGeo, neonMat);
      band.position.y = y;
      band.userData.nightGlow = glowTag;
      group.add(band);
    });

    const mid = new THREE.Mesh(this.skyMidGeo, this.skyBodyMat);
    mid.position.y = 0.76;
    mid.castShadow = true;
    group.add(mid);

    [0.68, 0.82].forEach((y) => {
      const band = new THREE.Mesh(this.skyBandMidGeo, neonMat);
      band.position.y = y;
      band.userData.nightGlow = glowTag;
      group.add(band);
    });

    const top = new THREE.Mesh(this.skyTopGeo, this.skyBodyMat);
    top.position.y = 1.04;
    group.add(top);

    const spire = new THREE.Mesh(this.skySpireGeo, this.stoneMat);
    spire.position.y = 1.24;
    group.add(spire);

    const beacon = new THREE.Mesh(this.ufoRimLightGeo, neonMat);
    beacon.scale.setScalar(0.56);
    beacon.position.y = 1.37;
    beacon.name = 'sky_beacon';
    beacon.userData.nightGlow = glowTag;
    group.add(beacon);

    return group;
  }

  createRainbow(): THREE.Group {
    const group = new THREE.Group();
    this.rainbowBandGeos.forEach((geo, idx) => {
      const band = new THREE.Mesh(geo, this.rainbowMats[idx]);
      band.position.y = 0.06;
      group.add(band);
    });

    const leftCloud = new THREE.Mesh(this.cloudPuff, this.cloudMat);
    leftCloud.position.set(-0.7, 0.12, 0);
    leftCloud.scale.set(1.1, 0.7, 0.9);

    const rightCloud = new THREE.Mesh(this.cloudPuff, this.cloudMat);
    rightCloud.position.set(0.7, 0.12, 0);
    rightCloud.scale.set(1.1, 0.7, 0.9);

    group.add(leftCloud, rightCloud);
    return group;
  }

  /** Smart Biodiversity Low-Poly Creature Factory: Cat, Sheep, Deer, Whale, Jellyfish, Penguin */
  createCreature(species: CreatureSpecies): THREE.Group {
    const group = new THREE.Group();
    const s = 1.0;

    if (species === 'cat') {
      const body = new THREE.Mesh(this.unitBox, this.catFurMat);
      body.scale.set(0.105 * s, 0.08 * s, 0.15 * s);
      body.position.set(0, 0.08 * s, 0);
      body.castShadow = true;
      group.add(body);

      const belly = new THREE.Mesh(this.unitBox, this.catBellyMat);
      belly.scale.set(0.08 * s, 0.048 * s, 0.115 * s);
      belly.position.set(0, 0.056 * s, 0.01 * s);
      group.add(belly);

      const head = new THREE.Mesh(this.unitBox, this.catFurMat);
      head.scale.set(0.095 * s, 0.085 * s, 0.09 * s);
      head.position.set(0, 0.138 * s, 0.08 * s);
      head.castShadow = true;
      group.add(head);

      const earL = new THREE.Mesh(this.earCone, this.catFurMat);
      earL.position.set(-0.03 * s, 0.195 * s, 0.08 * s);
      const earR = new THREE.Mesh(this.earCone, this.catFurMat);
      earR.position.set(0.03 * s, 0.195 * s, 0.08 * s);
      group.add(earL, earR);

      const eyeL = new THREE.Mesh(this.unitBox, this.eyeMat);
      eyeL.scale.set(0.015, 0.017, 0.01);
      eyeL.position.set(-0.022, 0.148, 0.127);
      const eyeR = new THREE.Mesh(this.unitBox, this.eyeMat);
      eyeR.scale.set(0.015, 0.017, 0.01);
      eyeR.position.set(0.022, 0.148, 0.127);
      const nose = new THREE.Mesh(this.unitBox, this.pinkNoseMat);
      nose.scale.set(0.016, 0.011, 0.011);
      nose.position.set(0, 0.128, 0.129);
      group.add(eyeL, eyeR, nose);

      const legs: [number, number][] = [[-0.032, 0.05], [0.032, 0.05], [-0.032, -0.05], [0.032, -0.05]];
      legs.forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(this.unitBox, this.catBellyMat);
        leg.scale.set(0.026, 0.048, 0.026);
        leg.position.set(lx, 0.024, lz);
        group.add(leg);
      });

      const tail = new THREE.Mesh(this.unitBox, this.catFurMat);
      tail.scale.set(0.022, 0.1, 0.022);
      tail.position.set(0, 0.132, -0.084);
      tail.rotation.x = -0.35;
      group.add(tail);
    } else if (species === 'sheep') {
      const woolMain = new THREE.Mesh(this.woolPuff, this.sheepWoolMat);
      woolMain.scale.set(1.25, 1.05, 1.5);
      woolMain.position.set(0, 0.115, 0);
      woolMain.castShadow = true;
      group.add(woolMain);

      const woolBack = new THREE.Mesh(this.woolPuff, this.sheepWoolMat);
      woolBack.scale.set(0.92, 0.88, 0.92);
      woolBack.position.set(0, 0.12, -0.082);
      group.add(woolBack);

      const head = new THREE.Mesh(this.unitBox, this.sheepFaceMat);
      head.scale.set(0.084, 0.08, 0.09);
      head.position.set(0, 0.122, 0.105);
      group.add(head);

      const woolCap = new THREE.Mesh(this.woolPuff, this.sheepWoolMat);
      woolCap.scale.set(0.62, 0.42, 0.62);
      woolCap.position.set(0, 0.18, 0.11);
      group.add(woolCap);

      const eyeL = new THREE.Mesh(this.unitBox, this.sheepWoolMat);
      eyeL.scale.set(0.015, 0.015, 0.01);
      eyeL.position.set(-0.021, 0.134, 0.151);
      const eyeR = new THREE.Mesh(this.unitBox, this.sheepWoolMat);
      eyeR.scale.set(0.015, 0.015, 0.01);
      eyeR.position.set(0.021, 0.134, 0.151);
      group.add(eyeL, eyeR);

      const legs: [number, number][] = [[-0.036, 0.05], [0.036, 0.05], [-0.036, -0.05], [0.036, -0.05]];
      legs.forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(this.unitBox, this.sheepFaceMat);
        leg.scale.set(0.026, 0.052, 0.026);
        leg.position.set(lx, 0.026, lz);
        group.add(leg);
      });
    } else if (species === 'deer') {
      // Cute Low-Poly Spotted Deer with Antlers!
      const body = new THREE.Mesh(this.unitBox, this.deerCoatMat);
      body.scale.set(0.092, 0.082, 0.175);
      body.position.set(0, 0.125, 0);
      body.castShadow = true;
      group.add(body);

      // White fawn spots on back
      const spot1 = new THREE.Mesh(this.unitBox, this.sheepWoolMat);
      spot1.scale.set(0.098, 0.022, 0.028);
      spot1.position.set(0, 0.15, -0.02);
      const spot2 = new THREE.Mesh(this.unitBox, this.sheepWoolMat);
      spot2.scale.set(0.098, 0.02, 0.024);
      spot2.position.set(0, 0.145, 0.035);
      group.add(spot1, spot2);

      const neck = new THREE.Mesh(this.unitBox, this.deerCoatMat);
      neck.scale.set(0.048, 0.095, 0.052);
      neck.position.set(0, 0.185, 0.072);
      neck.rotation.x = 0.25;
      group.add(neck);

      const head = new THREE.Mesh(this.unitBox, this.deerCoatMat);
      head.scale.set(0.068, 0.064, 0.095);
      head.position.set(0, 0.235, 0.105);
      group.add(head);

      // Antlers
      [-1, 1].forEach((side) => {
        const mainAntler = new THREE.Mesh(this.unitBox, this.deerAntlerMat);
        mainAntler.scale.set(0.014, 0.075, 0.014);
        mainAntler.position.set(side * 0.03, 0.295, 0.088);
        mainAntler.rotation.z = -side * 0.32;
        const tine = new THREE.Mesh(this.unitBox, this.deerAntlerMat);
        tine.scale.set(0.012, 0.042, 0.012);
        tine.position.set(side * 0.046, 0.305, 0.102);
        tine.rotation.x = 0.45;
        group.add(mainAntler, tine);
      });

      const legs: [number, number][] = [[-0.032, 0.062], [0.032, 0.062], [-0.032, -0.062], [0.032, -0.062]];
      legs.forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(this.unitBox, this.deerCoatMat);
        leg.scale.set(0.02, 0.088, 0.02);
        leg.position.set(lx, 0.044, lz);
        group.add(leg);
      });
    } else if (species === 'whale') {
      // Adorable Low-Poly Ocean Whale!
      const body = new THREE.Mesh(this.whaleBodyGeo, this.whaleBodyMat);
      body.scale.set(1.05, 0.85, 1.85);
      body.position.set(0, 0.06, 0.02);
      body.castShadow = true;
      group.add(body);

      const belly = new THREE.Mesh(this.whaleBodyGeo, this.whaleBellyMat);
      belly.scale.set(0.88, 0.55, 1.45);
      belly.position.set(0, 0.02, 0.05);
      group.add(belly);

      const finL = new THREE.Mesh(this.unitBox, this.whaleBodyMat);
      finL.scale.set(0.15, 0.024, 0.08);
      finL.position.set(-0.16, 0.04, 0.04);
      finL.rotation.z = -0.25;
      finL.rotation.y = -0.3;
      const finR = new THREE.Mesh(this.unitBox, this.whaleBodyMat);
      finR.scale.set(0.15, 0.024, 0.08);
      finR.position.set(0.16, 0.04, 0.04);
      finR.rotation.z = 0.25;
      finR.rotation.y = 0.3;
      group.add(finL, finR);

      // Animated tail fluke
      const tailGroup = new THREE.Group();
      tailGroup.position.set(0, 0.06, -0.24);
      tailGroup.name = 'whale_tail';
      const tailStem = new THREE.Mesh(this.unitBox, this.whaleBodyMat);
      tailStem.scale.set(0.06, 0.05, 0.14);
      tailStem.position.set(0, 0, -0.05);
      const fluke = new THREE.Mesh(this.unitBox, this.whaleBodyMat);
      fluke.scale.set(0.24, 0.022, 0.09);
      fluke.position.set(0, 0.01, -0.12);
      tailGroup.add(tailStem, fluke);
      group.add(tailGroup);

      const eyeL = new THREE.Mesh(this.unitBox, this.eyeMat);
      eyeL.scale.set(0.018, 0.022, 0.022);
      eyeL.position.set(-0.12, 0.08, 0.18);
      const eyeR = new THREE.Mesh(this.unitBox, this.eyeMat);
      eyeR.scale.set(0.018, 0.022, 0.022);
      eyeR.position.set(0.12, 0.08, 0.18);
      group.add(eyeL, eyeR);
    } else if (species === 'jellyfish') {
      // Bioluminescent Jellyfish Cluster (3 glowing jellyfish bobbing in the sea!)
      const offsets: [number, number, number, number][] = [
        [0, 0.15, 0, 1.0],
        [0.14, 0.11, 0.08, 0.72],
        [-0.12, 0.12, -0.09, 0.78],
      ];
      offsets.forEach(([ox, oy, oz, sc], idx) => {
        const sub = new THREE.Group();
        sub.position.set(ox, oy, oz);
        sub.scale.setScalar(sc);
        sub.name = `jelly_${idx}`;
        const bell = new THREE.Mesh(this.jellyBellGeo, this.jellyNightMat);
        bell.userData.nightGlow = 'jelly';
        sub.add(bell);
        for (let t = 0; t < 4; t++) {
          const a = (t / 4) * Math.PI * 2;
          const tent = new THREE.Mesh(this.jellyTentacleGeo, this.jellyNightMat);
          tent.position.set(Math.cos(a) * 0.036, -0.06, Math.sin(a) * 0.036);
          tent.userData.nightGlow = 'jelly';
          sub.add(tent);
        }
        group.add(sub);
      });
    } else {
      // Adorable Waddling Polar Penguin!
      const body = new THREE.Mesh(this.penguinBodyGeo, this.penguinDarkMat);
      body.position.y = 0.095;
      body.castShadow = true;
      group.add(body);

      const belly = new THREE.Mesh(this.unitBox, this.sheepWoolMat);
      belly.scale.set(0.072, 0.115, 0.042);
      belly.position.set(0, 0.088, 0.038);
      group.add(belly);

      const head = new THREE.Mesh(this.woolPuff, this.penguinDarkMat);
      head.scale.set(0.82, 0.78, 0.82);
      head.position.set(0, 0.195, 0);
      group.add(head);

      const beak = new THREE.Mesh(this.beakGeo, this.penguinOrangeMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.19, 0.068);
      group.add(beak);

      const eyeL = new THREE.Mesh(this.unitBox, this.sheepWoolMat);
      eyeL.scale.set(0.014, 0.014, 0.01);
      eyeL.position.set(-0.022, 0.205, 0.052);
      const eyeR = new THREE.Mesh(this.unitBox, this.sheepWoolMat);
      eyeR.scale.set(0.014, 0.014, 0.01);
      eyeR.position.set(0.022, 0.205, 0.052);
      group.add(eyeL, eyeR);

      const flipL = new THREE.Mesh(this.unitBox, this.penguinDarkMat);
      flipL.scale.set(0.022, 0.095, 0.044);
      flipL.position.set(-0.07, 0.1, 0);
      flipL.rotation.z = 0.28;
      const flipR = new THREE.Mesh(this.unitBox, this.penguinDarkMat);
      flipR.scale.set(0.022, 0.095, 0.044);
      flipR.position.set(0.07, 0.1, 0);
      flipR.rotation.z = -0.28;
      group.add(flipL, flipR);

      const footL = new THREE.Mesh(this.unitBox, this.penguinOrangeMat);
      footL.scale.set(0.032, 0.018, 0.048);
      footL.position.set(-0.026, 0.01, 0.018);
      const footR = new THREE.Mesh(this.unitBox, this.penguinOrangeMat);
      footR.scale.set(0.032, 0.018, 0.048);
      footR.position.set(0.026, 0.01, 0.018);
      group.add(footL, footR);
    }

    return group;
  }

  createRainCloud(): THREE.Group {
    const group = new THREE.Group();
    const cloudBody = new THREE.Group();
    cloudBody.name = 'cloud_body';
    cloudBody.position.y = 0.85;

    const puffs: [number, number, number, number][] = [
      [0, 0.05, 0, 1.2],
      [-0.2, -0.02, 0.05, 0.88],
      [0.21, -0.01, -0.04, 0.92],
      [0.06, 0.02, 0.16, 0.82],
      [-0.09, 0.0, -0.15, 0.8],
    ];
    puffs.forEach(([x, y, z, s], idx) => {
      const puff = new THREE.Mesh(this.cloudPuff, this.cloudMat);
      puff.position.set(x, y, z);
      puff.scale.set(s, s * 0.75, s);
      puff.rotation.set(idx * 0.4, idx * 0.7, 0);
      cloudBody.add(puff);
    });
    group.add(cloudBody);

    const dropsGroup = new THREE.Group();
    dropsGroup.name = 'rain_drops';
    for (let i = 0; i < 16; i++) {
      const drop = new THREE.Mesh(this.raindropGeo, this.raindropMat);
      const angle = (i / 16) * Math.PI * 2;
      const radius = 0.07 + (i % 3) * 0.09;
      drop.position.set(
        Math.cos(angle) * radius,
        0.1 + ((i * 0.21) % 0.68),
        Math.sin(angle) * radius
      );
      dropsGroup.add(drop);
    }
    group.add(dropsGroup);
    return group;
  }

  createFire(): THREE.Group {
    const group = new THREE.Group();
    const scorch = new THREE.Mesh(this.scorchGeo, this.scorchMat);
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.y = 0.015;
    group.add(scorch);

    const outer = new THREE.Mesh(this.flameOuterGeo, this.flameOuterMat);
    outer.position.y = 0.19;
    outer.name = 'flame_outer';
    group.add(outer);

    const mid = new THREE.Mesh(this.flameMidGeo, this.flameMidMat);
    mid.position.set(0.02, 0.145, 0.012);
    mid.rotation.y = 0.8;
    mid.name = 'flame_mid';
    group.add(mid);

    const core = new THREE.Mesh(this.flameCoreGeo, this.flameCoreMat);
    core.position.y = 0.1;
    core.name = 'flame_core';
    group.add(core);

    const ember = new THREE.Mesh(this.emberGeo, this.flameCoreMat);
    ember.position.set(0, 0.36, 0);
    ember.name = 'flame_ember';
    group.add(ember);
    return group;
  }

  createMeteorProjectile(): THREE.Group {
    const group = new THREE.Group();
    const rock = new THREE.Mesh(this.meteorRockGeo, this.meteorRockMat);
    const glow = new THREE.Mesh(this.meteorGlowGeo, this.meteorGlowMat);
    const core = new THREE.Mesh(this.emberGeo, this.flameCoreMat);
    core.scale.setScalar(2.4);
    group.add(rock, glow, core);
    return group;
  }

  createUfoBoss(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'raid_boss_root';

    const hull = new THREE.Mesh(this.ufoDiskGeo, this.ufoHullMat);
    const under = new THREE.Mesh(this.ufoUnderGeo, this.ufoHullMat);
    under.position.y = -0.22;
    const dome = new THREE.Mesh(this.ufoDomeGeo, this.ufoDomeMat);
    dome.position.y = 0.1;
    group.add(hull, under, dome);

    const lightsRing = new THREE.Group();
    lightsRing.name = 'ufo_lights';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bulb = new THREE.Mesh(this.ufoRimLightGeo, this.ufoLightMat);
      bulb.position.set(Math.cos(a) * 1.12, -0.02, Math.sin(a) * 1.12);
      lightsRing.add(bulb);
    }
    group.add(lightsRing);

    const beam = new THREE.Mesh(this.ufoBeamGeo, this.ufoBeamMat);
    beam.position.y = -1.72;
    beam.name = 'ufo_beam';
    group.add(beam);

    return group;
  }

  createSuperMeteorBoss(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'raid_boss_root';

    const rock = new THREE.Mesh(this.superMeteorGeo, this.meteorRockMat);
    const aura = new THREE.Mesh(this.superMeteorAuraGeo, this.meteorGlowMat);
    aura.name = 'meteor_aura';
    group.add(rock, aura);

    const orbiters = new THREE.Group();
    orbiters.name = 'meteor_fragments';
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const frag = new THREE.Mesh(this.miniRockGeo, this.meteorRockMat);
      frag.position.set(Math.cos(a) * 1.8, i % 2 === 0 ? 0.36 : -0.36, Math.sin(a) * 1.8);
      orbiters.add(frag);
    }
    group.add(orbiters);

    return group;
  }

  createSatelliteModel(): THREE.Group {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.satBodyGeo, this.satGoldMat);
    const leftWing = new THREE.Mesh(this.satWingGeo, this.satPanelMat);
    leftWing.position.set(-0.29, 0, 0);
    const rightWing = new THREE.Mesh(this.satWingGeo, this.satPanelMat);
    rightWing.position.set(0.29, 0, 0);
    const dish = new THREE.Mesh(this.satDishGeo, this.stoneMat);
    dish.position.set(0, -0.16, 0);
    dish.rotation.x = Math.PI;
    group.add(body, leftWing, rightWing, dish);
    return group;
  }

  dispose(): void {
    const geos: THREE.BufferGeometry[] = [
      this.trunkGeo, this.rootGeo, this.pineBottomGeo, this.pineMidGeo, this.pineTopGeo,
      this.canopyGeo, this.foundationGeo, this.houseWallGeo, this.houseRoofGeo,
      this.chimneyGeo, this.doorGeo, this.windowGeo, this.smokePuffGeo,
      this.boatHullGeo, this.boatBowGeo, this.boatCabinGeo, this.boatRoofGeo,
      this.boatMastGeo, this.boatSailGeo,
      this.skyPodiumGeo, this.skyLowerGeo, this.skyMidGeo, this.skyTopGeo,
      this.skySpireGeo, this.skyBandGeo, this.skyBandMidGeo,
      this.ancientTrunkGeo, this.ancientButtressGeo, this.ancientCanopyGeo, this.fireflyDotGeo,
      ...this.rainbowBandGeos,
      this.unitBox, this.earCone, this.woolPuff, this.whaleBodyGeo,
      this.jellyBellGeo, this.jellyTentacleGeo, this.penguinBodyGeo, this.beakGeo,
      this.cloudPuff, this.raindropGeo, this.scorchGeo, this.flameOuterGeo,
      this.flameMidGeo, this.flameCoreGeo, this.emberGeo, this.meteorRockGeo,
      this.meteorGlowGeo, this.ufoDiskGeo, this.ufoUnderGeo, this.ufoDomeGeo,
      this.ufoBeamGeo, this.ufoRimLightGeo, this.superMeteorGeo, this.superMeteorAuraGeo,
      this.miniRockGeo, this.satBodyGeo, this.satWingGeo, this.satDishGeo,
    ];
    geos.forEach((g) => g.dispose());

    const mats: THREE.Material[] = [
      this.woodMat, this.boatWoodMat, this.ancientBarkMat, this.pineMatA, this.pineMatB,
      this.oakMat, this.ancientCanopyMat, this.ancientHighlightMat, this.fireflyGlowMat,
      this.blossomMat, this.stoneMat, this.skyBodyMat,
      this.windowDayMat, this.windowNightMat,
      ...this.skyDayMats, ...this.skyNightMats,
      this.jellyDayMat, this.jellyNightMat,
      ...this.rainbowMats, ...this.houseWalls, ...this.houseRoofs, ...this.sailMats,
      this.doorMat, this.smokeMat,
      this.catFurMat, this.catBellyMat, this.sheepWoolMat, this.sheepFaceMat,
      this.deerCoatMat, this.deerAntlerMat, this.whaleBodyMat, this.whaleBellyMat,
      this.penguinDarkMat, this.penguinOrangeMat, this.eyeMat, this.pinkNoseMat,
      this.cloudMat, this.raindropMat, this.scorchMat, this.flameOuterMat,
      this.flameMidMat, this.flameCoreMat, this.meteorRockMat, this.meteorGlowMat,
      this.ufoHullMat, this.ufoDomeMat, this.ufoLightMat, this.ufoBeamMat,
      this.satGoldMat, this.satPanelMat,
    ];
    mats.forEach((m) => m.dispose());
  }
}
