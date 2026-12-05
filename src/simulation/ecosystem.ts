import {
  getSeaLevelOffset,
  isOceanAt,
  isPolarAt,
  pickTerrainDirection,
} from './terrain';

export type ToolId = 'tree' | 'rain' | 'house' | 'creature' | 'meteor';

export type EntityKind =
  | 'tree'
  | 'house'
  | 'boat_house'
  | 'creature'
  | 'fire'
  | 'cloud'
  | 'skyscraper'
  | 'ancient_tree'
  | 'rainbow';

export type CreatureSpecies =
  | 'cat'
  | 'sheep'
  | 'deer'
  | 'whale'
  | 'jellyfish'
  | 'penguin';

export type BotRole = 'forest' | 'architect' | 'animal_lover' | 'destroyer';
export type CrowdMode = 'normal' | 'crowded';

export type Vec3Tuple = [number, number, number];

export interface ToolConfig {
  id: ToolId;
  label: string;
  shortLabel: string;
  emoji: string;
  cooldownMs: number;
  shortcut: string;
  accentHex: string;
  description: string;
}

export const TOOL_CONFIGS: Record<ToolId, ToolConfig> = {
  tree: {
    id: 'tree',
    label: 'Trồng cây',
    shortLabel: 'Cây',
    emoji: '🌱',
    cooldownMs: 2000,
    shortcut: '1',
    accentHex: '#34d399',
    description: 'Trồng cây trên đất liền tăng Oxy (5 cây gần nhau → Cây cổ thụ)',
  },
  rain: {
    id: 'rain',
    label: 'Gọi mưa',
    shortLabel: 'Mưa',
    emoji: '🌧️',
    cooldownMs: 3000,
    shortcut: '2',
    accentHex: '#38bdf8',
    description: 'Dập lửa, làm mát hành tinh (dập lửa → Cầu vồng 3D)',
  },
  house: {
    id: 'house',
    label: 'Xây nhà',
    shortLabel: 'Nhà',
    emoji: '🏠',
    cooldownMs: 2500,
    shortcut: '3',
    accentHex: '#fbbf24',
    description: 'Xây trên đất liền (3 nhà → Chọc trời) hoặc trên biển (Thuyền nhà nổi)',
  },
  creature: {
    id: 'creature',
    label: 'Thả sinh vật',
    shortLabel: 'Thú',
    emoji: '🐱',
    cooldownMs: 2500,
    shortcut: '4',
    accentHex: '#f472b6',
    description: 'Tự chọn loài theo môi trường: Cá voi/Sứa biển, Mèo/Cừu/Hươu, Cánh cụt cực',
  },
  meteor: {
    id: 'meteor',
    label: 'Thiên thạch',
    shortLabel: 'Phá đám',
    emoji: '☄️',
    cooldownMs: 4800,
    shortcut: '5',
    accentHex: '#fb7185',
    description: 'Gây va chạm lớn, đốt cháy xung quanh và tăng nhiệt',
  },
};

export const TOOL_ORDER: ToolId[] = ['tree', 'rain', 'house', 'creature', 'meteor'];

export const SPECIES_LABELS: Record<CreatureSpecies | 'bird', string> = {
  cat: 'Mèo nhỏ',
  sheep: 'Cừu bông',
  deer: 'Hươu sao',
  whale: 'Cá voi',
  jellyfish: 'Sứa phát sáng',
  penguin: 'Chim cánh cụt',
  bird: 'Đàn chim trời',
};

export const SPECIES_EMOJIS: Record<CreatureSpecies | 'bird', string> = {
  cat: '🐱',
  sheep: '🐑',
  deer: '🦌',
  whale: '🐋',
  jellyfish: '🪼',
  penguin: '🐧',
  bird: '🕊️',
};

export interface PlanetEntity {
  id: string;
  kind: EntityKind;
  /** Normalized surface direction vector on unit sphere */
  direction: Vec3Tuple;
  /** Visual sub-variant (e.g., tree shape, house roof color) */
  variant: number;
  /** Biodiversity species when kind === 'creature' */
  species?: CreatureSpecies;
  /** True when naturally born on a lush green planet */
  isBaby?: boolean;
  /** Scale multiplier for organic variety */
  scale: number;
  /** Spawn timestamp in ms */
  createdAt: number;
  /** Optional remaining lifetime in seconds (for clouds, fires, rainbows) */
  ttlSeconds?: number;
  /** Random yaw angle around surface normal */
  yaw: number;
  /** Creator display name for hover/click inspection */
  actorName: string;
}

export interface PlanetActionEvent {
  id: string;
  tool: ToolId;
  /** Normalized direction vector on the planet sphere */
  direction: Vec3Tuple;
  actorName: string;
  isLocal: boolean;
  timestamp: number;
  /** Deterministic seed 0..1 for variant/scale */
  seed: number;
  /** Optional custom Live Feed copy (e.g. firefighter bot rushing to save the planet) */
  customFeedMessage?: string;
  /** Optional bot role for visual cursor coordination */
  botRole?: BotRole;
}

export interface FeedItem {
  id: string;
  icon: string;
  message: string;
  tone: 'green' | 'sky' | 'amber' | 'pink' | 'danger' | 'evolution';
  timestamp: number;
  isLocal: boolean;
}

export type PlanetStatusTone = 'paradise' | 'balanced' | 'urban' | 'burning' | 'frozen' | 'arid';

export interface EcosystemStats {
  temperature: number; // -28..100 °C
  oxygen: number; // 0..100 %
  population: number; // houses + boatHouses + creatures + skyscraper*5
  treeCount: number;
  ancientTreeCount: number;
  houseCount: number;
  boatHouseCount: number;
  skyscraperCount: number;
  creatureCount: number;
  fireCount: number;
  cloudCount: number;
  rainbowCount: number;
  speciesCount: number;
  activeSpecies: string[];
  hasBirds: boolean;
  hasAurora: boolean;
  seaLevelOffset: number;
  isOceanFrozen: boolean;
  statusTitle: string;
  statusTone: PlanetStatusTone;
}

export interface ClimateBlend {
  lush: number; // 0..1
  arid: number; // 0..1
  scorching: number; // 0..1
  frozen: number; // 0..1
}

export interface SatelliteMessage {
  id: string;
  text: string;
  author: string;
  createdAt: number;
  orbitInclination: number;
  orbitPhase: number;
  orbitSpeed: number;
  colorHex: string;
}

export type RaidKind = 'ufo' | 'super_meteor';

export interface RaidState {
  id: string;
  kind: RaidKind;
  title: string;
  subtitle: string;
  hp: number;
  maxHp: number;
  remainingSeconds: number;
  direction: Vec3Tuple;
  status: 'active' | 'won' | 'failed';
}

export interface PlanetObituary {
  planetNumber: number;
  survivedSeconds: number;
  peakPopulation: number;
  cause: string;
  totalActions: number;
  evolutionsCount: number;
}

export interface SimulationState {
  planetNumber: number;
  biomeIndex: number;
  startedAtMs: number;
  entities: PlanetEntity[];
  /** Dynamic thermal impulse from rain/meteors/raids that decays over time */
  thermalImpulse: number;
  feed: FeedItem[];
  actionCount: number;
  evolutionsCount: number;
  peakPopulation: number;
  satellites: SatelliteMessage[];
}

export type CooldownMap = Record<ToolId, number>;

export const MAX_ENTITIES_BY_KIND: Record<EntityKind, number> = {
  tree: 105,
  house: 60,
  boat_house: 24,
  creature: 44,
  fire: 22,
  cloud: 12,
  skyscraper: 22,
  ancient_tree: 22,
  rainbow: 8,
};

/** Global performance ceiling so 60 FPS stays rock-solid even in Siêu đông mode */
export const MAX_TOTAL_ENTITIES = 215;

export const MAX_FEED_ITEMS = 5;
export const MAX_SATELLITES = 5;
export const HOUSE_EVOLUTION_COUNT = 3;
export const HOUSE_EVOLUTION_RADIUS_RAD = 0.28;
export const TREE_EVOLUTION_COUNT = 5;
export const TREE_EVOLUTION_RADIUS_RAD = 0.32;

export function normalizeVec3(v: Vec3Tuple): Vec3Tuple {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-6) return [0, 1, 0];
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function dotVec3(a: Vec3Tuple, b: Vec3Tuple): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function angularDistance(a: Vec3Tuple, b: Vec3Tuple): number {
  const d = Math.max(-1, Math.min(1, dotVec3(a, b)));
  return Math.acos(d);
}

export function averageDirection(dirs: Vec3Tuple[]): Vec3Tuple {
  if (dirs.length === 0) return [0, 1, 0];
  let x = 0;
  let y = 0;
  let z = 0;
  for (const d of dirs) {
    x += d[0];
    y += d[1];
    z += d[2];
  }
  return normalizeVec3([x, y, z]);
}

/** Generate a point slightly offset on the unit sphere from a center direction */
export function offsetDirectionOnSphere(
  center: Vec3Tuple,
  angleRad: number,
  azimuthRad: number
): Vec3Tuple {
  const [cx, cy, cz] = normalizeVec3(center);
  const ref: Vec3Tuple = Math.abs(cy) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let tx = ref[1] * cz - ref[2] * cy;
  let ty = ref[2] * cx - ref[0] * cz;
  let tz = ref[0] * cy - ref[1] * cx;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  tx /= tLen;
  ty /= tLen;
  tz /= tLen;

  const bx = cy * tz - cz * ty;
  const by = cz * tx - cx * tz;
  const bz = cx * ty - cy * tx;

  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const cosAz = Math.cos(azimuthRad);
  const sinAz = Math.sin(azimuthRad);

  return normalizeVec3([
    cx * cosA + (tx * cosAz + bx * sinAz) * sinA,
    cy * cosA + (ty * cosAz + by * sinAz) * sinA,
    cz * cosA + (tz * cosAz + bz * sinAz) * sinA,
  ]);
}

/**
 * Environment-aware smart creature species selection:
 * - Ocean click -> Whale (60%) or Bioluminescent Jellyfish (40%)
 * - Polar region or cold climate (< 10°C) -> Penguin
 * - Temperate land -> Cat, Sheep, or Deer
 */
export function determineCreatureSpecies(
  direction: Vec3Tuple,
  temperatureC: number,
  seed: number
): CreatureSpecies {
  const [nx, ny, nz] = normalizeVec3(direction);
  if (isOceanAt(nx, ny, nz, temperatureC)) {
    return seed < 0.58 ? 'whale' : 'jellyfish';
  }
  if (isPolarAt(ny) || temperatureC < 10) {
    return 'penguin';
  }
  const landPool: CreatureSpecies[] = ['cat', 'sheep', 'deer'];
  return landPool[Math.floor(seed * 30) % landPool.length];
}

export function getEntityDisplayName(
  entity: Pick<PlanetEntity, 'kind' | 'variant' | 'species' | 'isBaby'>
): string {
  switch (entity.kind) {
    case 'tree':
      return entity.variant === 2 ? 'Cây hoa anh đào' : 'Cây xanh';
    case 'ancient_tree':
      return 'Cây cổ thụ khổng lồ';
    case 'house':
      return 'Ngôi nhà nhỏ';
    case 'boat_house':
      return 'Thuyền nhà nổi';
    case 'skyscraper':
      return 'Tòa nhà chọc trời';
    case 'creature': {
      const sp = entity.species ?? (entity.variant % 2 === 0 ? 'cat' : 'sheep');
      const base = SPECIES_LABELS[sp];
      return entity.isBaby ? `${base} con` : base;
    }
    case 'cloud':
      return 'Đám mây mưa';
    case 'rainbow':
      return 'Cầu vồng hy vọng';
    case 'fire':
      return 'Đám cháy thiên thạch';
  }
}

export function formatPlanetLabel(planetNumber: number): string {
  return `Hành tinh #${String(planetNumber).padStart(2, '0')}`;
}

export function calculateEcosystemStats(
  entities: PlanetEntity[],
  thermalImpulse: number
): EcosystemStats {
  let treeCount = 0;
  let ancientTreeCount = 0;
  let houseCount = 0;
  let boatHouseCount = 0;
  let skyscraperCount = 0;
  let creatureCount = 0;
  let fireCount = 0;
  let cloudCount = 0;
  let rainbowCount = 0;

  const speciesSet = new Set<CreatureSpecies | 'bird'>();

  for (const e of entities) {
    if (e.kind === 'tree') treeCount++;
    else if (e.kind === 'ancient_tree') ancientTreeCount++;
    else if (e.kind === 'house') houseCount++;
    else if (e.kind === 'boat_house') boatHouseCount++;
    else if (e.kind === 'skyscraper') skyscraperCount++;
    else if (e.kind === 'creature') {
      creatureCount++;
      speciesSet.add(e.species ?? (e.variant % 2 === 0 ? 'cat' : 'sheep'));
    } else if (e.kind === 'fire') fireCount++;
    else if (e.kind === 'cloud') cloudCount++;
    else if (e.kind === 'rainbow') rainbowCount++;
  }

  const hasBirds = ancientTreeCount >= 1 || treeCount >= 12;
  if (hasBirds) {
    speciesSet.add('bird');
  }

  // Oxygen: trees & giant ancient trees strongly generate O2; fires & dense urban sprawl deplete it (0..100%)
  const rawOxygen =
    18 +
    treeCount * 2.5 +
    ancientTreeCount * 16.5 -
    fireCount * 6.2 -
    skyscraperCount * 1.4 -
    Math.max(0, houseCount + boatHouseCount - 12) * 0.65;
  const oxygen = Math.round(Math.max(0, Math.min(100, rawOxygen)));

  // Temperature: -28°C .. 100°C (can reach 100°C apocalypse if fires & meteors go unchecked!)
  const equilibriumTemp =
    23.0 -
    treeCount * 0.34 -
    ancientTreeCount * 2.2 -
    cloudCount * 3.1 +
    (houseCount + boatHouseCount * 0.6) * 0.6 +
    skyscraperCount * 2.2 +
    fireCount * 6.6 +
    thermalImpulse;
  const temperature = Math.round(Math.max(-28, Math.min(100, equilibriumTemp)) * 10) / 10;

  const population = houseCount + boatHouseCount + creatureCount + skyscraperCount * 5;

  let statusTitle = 'Cân bằng dịu mát';
  let statusTone: PlanetStatusTone = 'balanced';

  if (temperature >= 42 || fireCount >= 3) {
    statusTitle = 'Đang bốc cháy!';
    statusTone = 'burning';
  } else if (temperature <= 4) {
    statusTitle = 'Kỷ băng hà';
    statusTone = 'frozen';
  } else if (temperature >= 32 && oxygen < 42) {
    statusTitle = 'Khô cằn hạn hán';
    statusTone = 'arid';
  } else if (
    houseCount + boatHouseCount + skyscraperCount * 3 >= 11 &&
    houseCount + boatHouseCount + skyscraperCount * 3 >=
      (treeCount + ancientTreeCount * 4) * 0.6
  ) {
    statusTitle = 'Đô thị hóa';
    statusTone = 'urban';
  } else if (oxygen >= 65 && temperature >= 12 && temperature <= 28 && fireCount === 0) {
    statusTitle = 'Thiên đường xanh';
    statusTone = 'paradise';
  }

  const activeSpecies = Array.from(speciesSet).map((s) => SPECIES_LABELS[s]);

  return {
    temperature,
    oxygen,
    population,
    treeCount,
    ancientTreeCount,
    houseCount,
    boatHouseCount,
    skyscraperCount,
    creatureCount,
    fireCount,
    cloudCount,
    rainbowCount,
    speciesCount: speciesSet.size,
    activeSpecies,
    hasBirds,
    hasAurora: statusTone === 'paradise',
    seaLevelOffset: getSeaLevelOffset(temperature),
    isOceanFrozen: temperature < 0,
    statusTitle,
    statusTone,
  };
}

export function checkApocalypseCondition(stats: EcosystemStats): {
  critical: boolean;
  reason: string | null;
} {
  if (stats.temperature >= 100) {
    return {
      critical: true,
      reason: 'Nhiệt độ chạm 100°C — Bề mặt hành tinh quá nhiệt và phát nổ!',
    };
  }
  if (stats.oxygen <= 0) {
    return {
      critical: true,
      reason: 'Oxy cạn kiệt về 0% — Hệ sinh thái ngừng hô hấp hoàn toàn!',
    };
  }
  return { critical: false, reason: null };
}

export function computeClimateBlend(stats: EcosystemStats): ClimateBlend {
  const { temperature, oxygen, fireCount } = stats;
  const frozen = Math.max(0, Math.min(1, (10 - temperature) / 18));
  const scorching = Math.max(
    0,
    Math.min(1, Math.max((temperature - 34) / 22, fireCount / 5))
  );
  const arid = Math.max(0, Math.min(1, (temperature - 26) / 15)) * (1 - scorching * 0.4);
  const lush = Math.max(
    0,
    Math.min(1, (oxygen - 24) / 55) * (1 - frozen * 0.85) * (1 - scorching * 0.9)
  );
  return { lush, arid, scorching, frozen };
}

export function formatFeedMessage(
  event: PlanetActionEvent,
  extinguishedCount: number,
  destroyedCount: number,
  spawnedSpecies?: CreatureSpecies,
  isBoatHouse?: boolean
): Omit<FeedItem, 'id' | 'timestamp' | 'isLocal'> {
  const actor = event.actorName;

  if (event.customFeedMessage) {
    return {
      icon: event.tool === 'rain' ? '🌧️' : event.tool === 'meteor' ? '🔥' : '✨',
      message: event.customFeedMessage,
      tone:
        event.tool === 'rain'
          ? 'sky'
          : event.tool === 'meteor'
          ? 'danger'
          : 'green',
    };
  }

  switch (event.tool) {
    case 'tree':
      return {
        icon: '🌱',
        message: `${actor} vừa trồng một cây xanh mới`,
        tone: 'green',
      };
    case 'rain':
      if (extinguishedCount > 0) {
        return {
          icon: '🌧️',
          message: `${actor} gọi mưa dập tắt ${extinguishedCount} đám cháy!`,
          tone: 'sky',
        };
      }
      return {
        icon: '🌧️',
        message: `${actor} vừa gọi cơn mưa mát lành`,
        tone: 'sky',
      };
    case 'house':
      if (isBoatHouse) {
        return {
          icon: '⛵',
          message: `${actor} vừa dựng một thuyền nhà nổi trên đại dương`,
          tone: 'sky',
        };
      }
      return {
        icon: '🏠',
        message: `${actor} vừa xây một ngôi nhà ấm cúng`,
        tone: 'amber',
      };
    case 'creature': {
      const sp = spawnedSpecies ?? 'cat';
      const emoji = SPECIES_EMOJIS[sp];
      const name = SPECIES_LABELS[sp].toLowerCase();
      return {
        icon: emoji,
        message: `${actor} vừa thả ${name} vào đúng môi trường sống`,
        tone: sp === 'whale' || sp === 'jellyfish' || sp === 'penguin' ? 'sky' : 'pink',
      };
    }
    case 'meteor':
      if (destroyedCount > 0) {
        return {
          icon: '🔥',
          message: `${actor} thả thiên thạch thiêu rụi ${destroyedCount} vật thể! Mau gọi mưa!`,
          tone: 'danger',
        };
      }
      return {
        icon: '🔥',
        message: `${actor} vừa thả thiên thạch! Mau gọi mưa dập lửa!`,
        tone: 'danger',
      };
  }
}

export type EvolutionEventKind = 'skyscraper' | 'ancient_tree' | 'rainbow' | null;

export interface ActionOutcome {
  nextState: SimulationState;
  spawnedIds: string[];
  removedIds: string[];
  extinguishedCount: number;
  destroyedCount: number;
  evolutionEvent: EvolutionEventKind;
  evolutionDirection: Vec3Tuple | null;
  spawnedSpecies?: CreatureSpecies;
  spawnedBoatHouse?: boolean;
  rejectedReason?: string;
}

export function applyActionToState(
  state: SimulationState,
  event: PlanetActionEvent
): ActionOutcome {
  const dir = normalizeVec3(event.direction);
  const currentStats = calculateEcosystemStats(state.entities, state.thermalImpulse);
  const onOcean = isOceanAt(dir[0], dir[1], dir[2], currentStats.temperature);

  // Rule: Trees can ONLY be planted on continents / land
  if (event.tool === 'tree' && onOcean) {
    return {
      nextState: state,
      spawnedIds: [],
      removedIds: [],
      extinguishedCount: 0,
      destroyedCount: 0,
      evolutionEvent: null,
      evolutionDirection: null,
      rejectedReason: '🌱 Chỉ có thể trồng cây trên đất liền (hãy chạm vào vùng lục địa)!',
    };
  }

  let entities = [...state.entities];
  let thermalImpulse = state.thermalImpulse;
  let evolutionsCount = state.evolutionsCount;
  const spawnedIds: string[] = [];
  const removedIds: string[] = [];
  let extinguishedCount = 0;
  let destroyedCount = 0;
  let evolutionEvent: EvolutionEventKind = null;
  let evolutionDirection: Vec3Tuple | null = null;
  let spawnedSpecies: CreatureSpecies | undefined;
  let spawnedBoatHouse = false;
  const extraFeedItems: FeedItem[] = [];

  const trimExcess = (kind: EntityKind) => {
    const limit = MAX_ENTITIES_BY_KIND[kind];
    let count = 0;
    for (const e of entities) {
      if (e.kind === kind) count++;
    }
    if (count > limit) {
      let toRemove = count - limit;
      entities = entities.filter((e) => {
        if (toRemove > 0 && e.kind === kind) {
          toRemove--;
          removedIds.push(e.id);
          return false;
        }
        return true;
      });
    }

    // Global gentle cap so mobile & desktop stay silky smooth at 60 FPS
    if (entities.length > MAX_TOTAL_ENTITIES) {
      let over = entities.length - MAX_TOTAL_ENTITIES;
      entities = entities.filter((e) => {
        if (
          over > 0 &&
          (e.kind === 'tree' || e.kind === 'house' || e.kind === 'creature')
        ) {
          over--;
          removedIds.push(e.id);
          return false;
        }
        return true;
      });
    }
  };

  if (event.tool === 'tree') {
    const entity: PlanetEntity = {
      id: `${event.id}_tree`,
      kind: 'tree',
      direction: dir,
      variant: Math.floor(event.seed * 3) % 3,
      scale: 0.86 + event.seed * 0.3,
      createdAt: event.timestamp,
      yaw: event.seed * Math.PI * 2,
      actorName: event.actorName,
    };
    entities.push(entity);
    spawnedIds.push(entity.id);
    thermalImpulse = Math.max(-16, thermalImpulse - 0.5);

    // Check Emergent Evolution: 5 trees nearby -> Ancient Giant Tree with fireflies!
    const nearbyTrees = entities
      .filter(
        (e) =>
          e.kind === 'tree' &&
          angularDistance(e.direction, dir) <= TREE_EVOLUTION_RADIUS_RAD
      )
      .sort(
        (a, b) =>
          angularDistance(a.direction, dir) - angularDistance(b.direction, dir)
      );

    if (nearbyTrees.length >= TREE_EVOLUTION_COUNT) {
      const consumed = nearbyTrees.slice(0, TREE_EVOLUTION_COUNT);
      const consumedIds = new Set(consumed.map((e) => e.id));
      entities = entities.filter((e) => !consumedIds.has(e.id));
      consumed.forEach((c) => removedIds.push(c.id));

      const centroid = averageDirection(consumed.map((c) => c.direction));
      const ancient: PlanetEntity = {
        id: `${event.id}_ancient`,
        kind: 'ancient_tree',
        direction: centroid,
        variant: Math.floor(event.seed * 2) % 2,
        scale: 1.0,
        createdAt: event.timestamp,
        yaw: event.seed * Math.PI * 2,
        actorName: event.actorName,
      };
      entities.push(ancient);
      spawnedIds.push(ancient.id);
      evolutionEvent = 'ancient_tree';
      evolutionDirection = centroid;
      evolutionsCount++;
      extraFeedItems.push({
        id: `${event.id}_evo_tree`,
        icon: '🌳',
        message: `Tiến hóa! 5 cây xanh hợp nhất thành Cây cổ thụ khổng lồ của ${event.actorName}!`,
        tone: 'evolution',
        timestamp: event.timestamp + 1,
        isLocal: event.isLocal,
      });
      trimExcess('ancient_tree');
    } else {
      trimExcess('tree');
    }
  } else if (event.tool === 'house') {
    if (onOcean) {
      // Automatically build a floating Boat House on the ocean!
      spawnedBoatHouse = true;
      const boat: PlanetEntity = {
        id: `${event.id}_boat`,
        kind: 'boat_house',
        direction: dir,
        variant: Math.floor(event.seed * 3) % 3,
        scale: 0.94 + event.seed * 0.16,
        createdAt: event.timestamp,
        yaw: event.seed * Math.PI * 2,
        actorName: event.actorName,
      };
      entities.push(boat);
      spawnedIds.push(boat.id);
      thermalImpulse = Math.min(55, thermalImpulse + 0.35);
      trimExcess('boat_house');
    } else {
      const entity: PlanetEntity = {
        id: `${event.id}_house`,
        kind: 'house',
        direction: dir,
        variant: Math.floor(event.seed * 4) % 4,
        scale: 0.92 + event.seed * 0.2,
        createdAt: event.timestamp,
        yaw: event.seed * Math.PI * 2,
        actorName: event.actorName,
      };
      entities.push(entity);
      spawnedIds.push(entity.id);
      thermalImpulse = Math.min(55, thermalImpulse + 0.55);

      // Check Emergent Evolution: 3 land houses nearby -> Neon Skyscraper!
      const nearbyHouses = entities
        .filter(
          (e) =>
            e.kind === 'house' &&
            angularDistance(e.direction, dir) <= HOUSE_EVOLUTION_RADIUS_RAD
        )
        .sort(
          (a, b) =>
            angularDistance(a.direction, dir) - angularDistance(b.direction, dir)
        );

      if (nearbyHouses.length >= HOUSE_EVOLUTION_COUNT) {
        const consumed = nearbyHouses.slice(0, HOUSE_EVOLUTION_COUNT);
        const consumedIds = new Set(consumed.map((e) => e.id));
        entities = entities.filter((e) => !consumedIds.has(e.id));
        consumed.forEach((c) => removedIds.push(c.id));

        const centroid = averageDirection(consumed.map((c) => c.direction));
        const skyscraper: PlanetEntity = {
          id: `${event.id}_sky`,
          kind: 'skyscraper',
          direction: centroid,
          variant: Math.floor(event.seed * 3) % 3,
          scale: 1.0,
          createdAt: event.timestamp,
          yaw: event.seed * Math.PI * 2,
          actorName: event.actorName,
        };
        entities.push(skyscraper);
        spawnedIds.push(skyscraper.id);
        evolutionEvent = 'skyscraper';
        evolutionDirection = centroid;
        evolutionsCount++;
        extraFeedItems.push({
          id: `${event.id}_evo_sky`,
          icon: '🏙️',
          message: `Tiến hóa! 3 ngôi nhà gộp thành Tòa nhà chọc trời của ${event.actorName}!`,
          tone: 'evolution',
          timestamp: event.timestamp + 1,
          isLocal: event.isLocal,
        });
        trimExcess('skyscraper');
      } else {
        trimExcess('house');
      }
    }
  } else if (event.tool === 'creature') {
    spawnedSpecies = determineCreatureSpecies(dir, currentStats.temperature, event.seed);
    const entity: PlanetEntity = {
      id: `${event.id}_creature`,
      kind: 'creature',
      direction: dir,
      species: spawnedSpecies,
      variant: Math.floor(event.seed * 10) % 3,
      scale: 0.94 + event.seed * 0.16,
      createdAt: event.timestamp,
      yaw: event.seed * Math.PI * 2,
      actorName: event.actorName,
    };
    entities.push(entity);
    spawnedIds.push(entity.id);
    trimExcess('creature');
  } else if (event.tool === 'rain') {
    const rainRadiusRad = 0.65;
    entities = entities.filter((e) => {
      if (e.kind === 'fire' && angularDistance(e.direction, dir) <= rainRadiusRad) {
        removedIds.push(e.id);
        extinguishedCount++;
        return false;
      }
      return true;
    });

    const cloud: PlanetEntity = {
      id: `${event.id}_cloud`,
      kind: 'cloud',
      direction: dir,
      variant: Math.floor(event.seed * 2) % 2,
      scale: 0.96 + event.seed * 0.2,
      createdAt: event.timestamp,
      ttlSeconds: 6.5,
      yaw: event.seed * Math.PI * 2,
      actorName: event.actorName,
    };
    entities.push(cloud);
    spawnedIds.push(cloud.id);
    thermalImpulse = Math.max(-20, thermalImpulse - 4.2 - extinguishedCount * 1.8);
    trimExcess('cloud');

    // Emergent Evolution: Extinguishing fire with rain spawns a 12-second 3D Rainbow!
    if (extinguishedCount > 0) {
      const rainbow: PlanetEntity = {
        id: `${event.id}_rainbow`,
        kind: 'rainbow',
        direction: dir,
        variant: 0,
        scale: 1.0,
        createdAt: event.timestamp,
        ttlSeconds: 12,
        yaw: event.seed * Math.PI * 2,
        actorName: event.actorName,
      };
      entities.push(rainbow);
      spawnedIds.push(rainbow.id);
      evolutionEvent = 'rainbow';
      evolutionDirection = dir;
      evolutionsCount++;
      extraFeedItems.push({
        id: `${event.id}_evo_rainbow`,
        icon: '🌈',
        message: `Cầu vồng 3D rực rỡ xuất hiện sau cơn mưa dập lửa của ${event.actorName}!`,
        tone: 'evolution',
        timestamp: event.timestamp + 1,
        isLocal: event.isLocal,
      });
      trimExcess('rainbow');
    }
  } else if (event.tool === 'meteor') {
    const blastRadiusRad = 0.28;
    entities = entities.filter((e) => {
      if (
        (e.kind === 'tree' ||
          e.kind === 'house' ||
          e.kind === 'boat_house' ||
          e.kind === 'creature' ||
          e.kind === 'skyscraper' ||
          e.kind === 'ancient_tree') &&
        angularDistance(e.direction, dir) <= blastRadiusRad
      ) {
        removedIds.push(e.id);
        destroyedCount++;
        return false;
      }
      return true;
    });

    const fireOffsets = [
      dir,
      offsetDirectionOnSphere(dir, 0.085, event.seed * Math.PI * 2),
    ];
    fireOffsets.forEach((fDir, idx) => {
      const fire: PlanetEntity = {
        id: `${event.id}_fire_${idx}`,
        kind: 'fire',
        direction: fDir,
        variant: idx % 2,
        scale: 0.92 + ((event.seed + idx * 0.27) % 0.28),
        createdAt: event.timestamp,
        ttlSeconds: 34,
        yaw: (event.seed + idx * 1.7) * Math.PI,
        actorName: event.actorName,
      };
      entities.push(fire);
      spawnedIds.push(fire.id);
    });
    thermalImpulse = Math.min(60, thermalImpulse + 8.5);
    trimExcess('fire');
  }

  const formatted = formatFeedMessage(
    event,
    extinguishedCount,
    destroyedCount,
    spawnedSpecies,
    spawnedBoatHouse
  );
  const primaryFeedItem: FeedItem = {
    id: event.id,
    icon: formatted.icon,
    message: formatted.message,
    tone: formatted.tone,
    timestamp: event.timestamp,
    isLocal: event.isLocal,
  };

  const feed = [...extraFeedItems, primaryFeedItem, ...state.feed].slice(
    0,
    MAX_FEED_ITEMS
  );

  const nextStats = calculateEcosystemStats(entities, thermalImpulse);
  const peakPopulation = Math.max(state.peakPopulation, nextStats.population);

  return {
    nextState: {
      ...state,
      entities,
      thermalImpulse,
      feed,
      actionCount: state.actionCount + 1,
      evolutionsCount,
      peakPopulation,
    },
    spawnedIds,
    removedIds,
    extinguishedCount,
    destroyedCount,
    evolutionEvent,
    evolutionDirection,
    spawnedSpecies,
    spawnedBoatHouse,
  };
}

/**
 * When Oxygen > 70% and creatures exist, occasionally births a cute baby creature
 * right next to a parent so the living ecosystem feels joyful and self-sustaining!
 */
export function spawnNaturalBabyCreature(
  state: SimulationState,
  nowMs = Date.now(),
  randomFn: () => number = Math.random
): { nextState: SimulationState; babyEntity: PlanetEntity | null } {
  const stats = calculateEcosystemStats(state.entities, state.thermalImpulse);
  if (stats.oxygen <= 70 || stats.creatureCount < 2) {
    return { nextState: state, babyEntity: null };
  }
  if (stats.creatureCount >= MAX_ENTITIES_BY_KIND.creature - 2) {
    return { nextState: state, babyEntity: null };
  }

  const parents = state.entities.filter((e) => e.kind === 'creature' && !e.isBaby);
  if (parents.length === 0) return { nextState: state, babyEntity: null };

  const parent = parents[Math.floor(randomFn() * parents.length)];
  const babyDir = offsetDirectionOnSphere(parent.direction, 0.055, randomFn() * Math.PI * 2);
  const sp = parent.species ?? 'cat';
  const baby: PlanetEntity = {
    id: `baby_${nowMs}_${Math.floor(randomFn() * 10000)}`,
    kind: 'creature',
    direction: babyDir,
    species: sp,
    isBaby: true,
    variant: parent.variant,
    scale: Math.max(0.66, parent.scale * 0.72),
    createdAt: nowMs,
    yaw: randomFn() * Math.PI * 2,
    actorName: 'Thiên nhiên',
  };

  const nextEntities = [...state.entities, baby];
  const nextStats = calculateEcosystemStats(nextEntities, state.thermalImpulse);
  const birthFeed: FeedItem = {
    id: `${baby.id}_feed`,
    icon: '💖',
    message: `Một bé ${SPECIES_LABELS[sp].toLowerCase()} con vừa chào đời trên hành tinh xanh!`,
    tone: 'pink',
    timestamp: nowMs,
    isLocal: false,
  };

  return {
    nextState: {
      ...state,
      entities: nextEntities,
      peakPopulation: Math.max(state.peakPopulation, nextStats.population),
      feed: [birthFeed, ...state.feed].slice(0, MAX_FEED_ITEMS),
    },
    babyEntity: baby,
  };
}

export function createRaidState(
  kind: RaidKind,
  direction: Vec3Tuple,
  id = `raid_${Date.now()}`
): RaidState {
  const dir = normalizeVec3(direction);
  if (kind === 'ufo') {
    return {
      id,
      kind,
      title: '🛸 Đĩa bay UFO đang hút sinh vật!',
      subtitle: 'Chạm liên tục vào UFO để bắn tia năng lượng đẩy lùi!',
      hp: 100,
      maxHp: 100,
      remainingSeconds: 15,
      direction: dir,
      status: 'active',
    };
  }
  return {
    id,
    kind,
    title: '☄️ Siêu thiên thạch sắp va chạm!',
    subtitle: 'Chạm liên tục vào Siêu thiên thạch để phá hủy trước khi quá muộn!',
    hp: 120,
    maxHp: 120,
    remainingSeconds: 15,
    direction: dir,
    status: 'active',
  };
}

export function damageRaid(
  raid: RaidState,
  amount: number
): { nextRaid: RaidState; justWon: boolean } {
  if (raid.status !== 'active') {
    return { nextRaid: raid, justWon: false };
  }
  const nextHp = Math.max(0, raid.hp - amount);
  if (nextHp <= 0) {
    return {
      nextRaid: { ...raid, hp: 0, status: 'won' },
      justWon: true,
    };
  }
  return {
    nextRaid: { ...raid, hp: nextHp },
    justWon: false,
  };
}

export function applyRaidFailurePenalty(
  state: SimulationState,
  raid: RaidState,
  nowMs = Date.now()
): SimulationState {
  const victims = state.entities.filter(
    (e) =>
      e.kind === 'tree' ||
      e.kind === 'creature' ||
      e.kind === 'house' ||
      e.kind === 'boat_house'
  );
  const removeCount = Math.min(16, Math.max(4, Math.ceil(victims.length * 0.42)));
  const removedSet = new Set(victims.slice(0, removeCount).map((v) => v.id));

  const remaining = state.entities.filter((e) => !removedSet.has(e.id));

  for (let i = 0; i < 4; i++) {
    const fDir = offsetDirectionOnSphere(raid.direction, 0.2 + i * 0.08, i * 1.55);
    remaining.push({
      id: `${raid.id}_penalty_fire_${i}`,
      kind: 'fire',
      direction: fDir,
      variant: i % 2,
      scale: 1.15,
      createdAt: nowMs,
      ttlSeconds: 36,
      yaw: i * 1.2,
      actorName: raid.kind === 'ufo' ? 'UFO' : 'Siêu thiên thạch',
    });
  }

  const nextThermal = Math.min(68, state.thermalImpulse + 24);
  const failFeed: FeedItem = {
    id: `${raid.id}_fail_feed`,
    icon: '💥',
    message:
      raid.kind === 'ufo'
        ? `UFO đã hút đi ${removedSet.size} sinh vật & cây cối, nhiệt độ tăng vọt!`
        : `Siêu thiên thạch va chạm thiêu rụi ${removedSet.size} vật thể, hành tinh bốc cháy!`,
    tone: 'danger',
    timestamp: nowMs,
    isLocal: false,
  };

  return {
    ...state,
    entities: remaining,
    thermalImpulse: nextThermal,
    feed: [failFeed, ...state.feed].slice(0, MAX_FEED_ITEMS),
  };
}

export function addSatelliteMessage(
  state: SimulationState,
  rawText: string,
  author: string,
  nowMs = Date.now(),
  isLocal = true
): SimulationState {
  const cleaned = rawText.trim().slice(0, 40);
  if (!cleaned) return state;

  const palette = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#f472b6'];
  const idx = (state.satellites.length + state.actionCount) % palette.length;
  const sat: SatelliteMessage = {
    id: `sat_${nowMs}_${Math.floor(Math.random() * 1000)}`,
    text: cleaned,
    author: author.trim() || 'Bạn',
    createdAt: nowMs,
    orbitInclination: (idx - 2) * 0.26 + (Math.random() - 0.5) * 0.14,
    orbitPhase: Math.random() * Math.PI * 2,
    orbitSpeed: 0.22 + (idx % 3) * 0.045,
    colorHex: palette[idx],
  };

  const nextSats = [sat, ...state.satellites].slice(0, MAX_SATELLITES);
  const feedItem: FeedItem = {
    id: `${sat.id}_feed`,
    icon: '🛰️',
    message: `${sat.author} vừa phóng vệ tinh: "${sat.text}"`,
    tone: 'sky',
    timestamp: nowMs,
    isLocal,
  };

  return {
    ...state,
    satellites: nextSats,
    feed: [feedItem, ...state.feed].slice(0, MAX_FEED_ITEMS),
  };
}

export function tickEcosystem(state: SimulationState, dtSeconds: number): SimulationState {
  if (dtSeconds <= 0) return state;

  const decayFactor = Math.exp(-dtSeconds * 0.038);
  const nextThermalImpulse = state.thermalImpulse * decayFactor;

  let changed = Math.abs(nextThermalImpulse - state.thermalImpulse) > 0.001;
  const nextEntities: PlanetEntity[] = [];

  for (const entity of state.entities) {
    if (entity.ttlSeconds !== undefined) {
      const remaining = entity.ttlSeconds - dtSeconds;
      if (remaining <= 0) {
        changed = true;
        continue;
      }
      nextEntities.push({ ...entity, ttlSeconds: remaining });
      changed = true;
    } else {
      nextEntities.push(entity);
    }
  }

  if (!changed) return state;

  return {
    ...state,
    entities: nextEntities,
    thermalImpulse: nextThermalImpulse,
  };
}

export function isToolReady(cooldowns: CooldownMap, tool: ToolId, nowMs: number): boolean {
  return (cooldowns[tool] ?? 0) <= nowMs;
}

export function getCooldownRemainingMs(
  cooldowns: CooldownMap,
  tool: ToolId,
  nowMs: number
): number {
  return Math.max(0, (cooldowns[tool] ?? 0) - nowMs);
}

/** Deterministic PRNG for clean, repeatable initial continents & habitats */
function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Deterministic, rich living starting world with land continents, oceans, polar caps & 6 species */
export function createInitialSimulationState(
  nowMs = Date.now(),
  planetNumber = 1
): SimulationState {
  const rand = createSeededRandom(4200 + planetNumber * 7919);
  const entities: PlanetEntity[] = [];
  const seedNames = ['Bảo', 'Linh', 'Khoa', 'Nhi', 'Đạt', 'Trang', 'Mèo Béo', 'Huy'];
  const biomeIndex = (planetNumber - 1) % 4;

  // 20 lush initial trees strictly placed on LAND continents
  for (let i = 0; i < 20; i++) {
    const dir = pickTerrainDirection(false, false, 22, rand);
    entities.push({
      id: `p${planetNumber}_seed_tree_${i}`,
      kind: 'tree',
      direction: dir,
      variant: (i + biomeIndex) % 3,
      scale: 0.88 + rand() * 0.28,
      createdAt: nowMs - 60000,
      yaw: rand() * Math.PI * 2,
      actorName: seedNames[i % seedNames.length],
    });
  }

  // 5 cozy land houses strictly on LAND
  for (let i = 0; i < 5; i++) {
    const dir = pickTerrainDirection(false, false, 22, rand);
    entities.push({
      id: `p${planetNumber}_seed_house_${i}`,
      kind: 'house',
      direction: dir,
      variant: (i + biomeIndex) % 4,
      scale: 1.0,
      createdAt: nowMs - 45000,
      yaw: rand() * Math.PI * 2,
      actorName: seedNames[(i + 1) % seedNames.length],
    });
  }

  // 2 floating boat-houses strictly on OCEAN
  for (let i = 0; i < 2; i++) {
    const dir = pickTerrainDirection(true, false, 22, rand);
    entities.push({
      id: `p${planetNumber}_seed_boat_${i}`,
      kind: 'boat_house',
      direction: dir,
      variant: i % 3,
      scale: 1.0,
      createdAt: nowMs - 40000,
      yaw: rand() * Math.PI * 2,
      actorName: seedNames[(i + 4) % seedNames.length],
    });
  }

  // Rich initial biodiversity: Cat, Sheep, Deer (land), Whale & Jellyfish (ocean), Penguin (polar)!
  const starterSpecs: Array<{
    species: CreatureSpecies;
    ocean: boolean;
    polar: boolean;
  }> = [
    { species: 'cat', ocean: false, polar: false },
    { species: 'sheep', ocean: false, polar: false },
    { species: 'deer', ocean: false, polar: false },
    { species: 'whale', ocean: true, polar: false },
    { species: 'jellyfish', ocean: true, polar: false },
    { species: 'penguin', ocean: false, polar: true },
  ];

  starterSpecs.forEach((spec, idx) => {
    const dir = pickTerrainDirection(spec.ocean, spec.polar, 22, rand);
    entities.push({
      id: `p${planetNumber}_seed_creature_${idx}`,
      kind: 'creature',
      species: spec.species,
      direction: dir,
      variant: idx % 3,
      scale: 1.0,
      createdAt: nowMs - 30000,
      yaw: rand() * Math.PI * 2,
      actorName: seedNames[(idx + 2) % seedNames.length],
    });
  });

  const stats = calculateEcosystemStats(entities, 0);

  const feed: FeedItem[] =
    planetNumber === 1
      ? [
          {
            id: 'seed_feed_1',
            icon: '🌱',
            message: 'Linh vừa trồng thêm khu rừng xanh trên lục địa',
            tone: 'green',
            timestamp: nowMs - 5000,
            isLocal: false,
          },
          {
            id: 'seed_feed_2',
            icon: '🐋',
            message: 'Mèo Béo vừa thả một chú cá voi bơi ngoài đại dương',
            tone: 'sky',
            timestamp: nowMs - 11000,
            isLocal: false,
          },
          {
            id: 'seed_feed_3',
            icon: '⛵',
            message: 'Khoa vừa dựng một thuyền nhà nổi cực chill',
            tone: 'amber',
            timestamp: nowMs - 17000,
            isLocal: false,
          },
        ]
      : [
          {
            id: `rebirth_feed_${planetNumber}`,
            icon: '🌍',
            message: `${formatPlanetLabel(planetNumber)} vừa được khởi tạo với diện mạo mới!`,
            tone: 'evolution',
            timestamp: nowMs,
            isLocal: true,
          },
        ];

  return {
    planetNumber,
    biomeIndex,
    startedAtMs: nowMs,
    entities,
    thermalImpulse: 0,
    feed,
    actionCount: 0,
    evolutionsCount: 0,
    peakPopulation: stats.population,
    satellites: [],
  };
}
