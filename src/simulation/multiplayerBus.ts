import {
  offsetDirectionOnSphere,
  type BotRole,
  type CrowdMode,
  type EcosystemStats,
  type PlanetActionEvent,
  type PlanetEntity,
  type ToolId,
  type Vec3Tuple,
} from './ecosystem';
import { isOceanAt, pickTerrainDirection } from './terrain';

export interface BotSatelliteEvent {
  text: string;
  author: string;
  role: BotRole;
}

export interface PlanetRealtimeAdapter {
  /** Subscribe to incoming planet actions (remote or simulated) */
  subscribeActions(handler: (event: PlanetActionEvent) => void): () => void;
  /** Subscribe to online community member count updates */
  subscribePresence(handler: (onlineCount: number) => void): () => void;
  /** Subscribe to autonomous community bot message satellites */
  subscribeBotSatellites?(handler: (event: BotSatelliteEvent) => void): () => void;
  /** Publish a local user action (ready to be forwarded to Firebase / Supabase Realtime) */
  publishLocalAction(event: PlanetActionEvent): void;
  /** Provide current snapshot so simulated bots react intelligently to fires/climate/houses */
  updateContext?(stats: EcosystemStats, entities: PlanetEntity[]): void;
  /** Switch between normal and crowded (2x speed) community mode */
  setCrowdMode?(mode: CrowdMode): void;
  start(): void;
  stop(): void;
}

export interface BotPersona {
  name: string;
  role: BotRole;
}

export const BOT_ROSTER: BotPersona[] = [
  // 🌿 Thần Rừng (12 bots ~35%)
  { name: 'Linh', role: 'forest' },
  { name: 'Bảo', role: 'forest' },
  { name: 'Thảo', role: 'forest' },
  { name: 'Hương', role: 'forest' },
  { name: 'Mai', role: 'forest' },
  { name: 'An', role: 'forest' },
  { name: 'Ngọc', role: 'forest' },
  { name: 'Trâm', role: 'forest' },
  { name: 'Yến', role: 'forest' },
  { name: 'Sóc Nâu', role: 'forest' },
  { name: 'Minh', role: 'forest' },
  { name: 'Hân', role: 'forest' },

  // 🏗️ Kiến Trúc Sư (9 bots ~26%)
  { name: 'Khoa', role: 'architect' },
  { name: 'Đạt', role: 'architect' },
  { name: 'Huy', role: 'architect' },
  { name: 'Tuấn', role: 'architect' },
  { name: 'Khánh', role: 'architect' },
  { name: 'Đức', role: 'architect' },
  { name: 'Quân', role: 'architect' },
  { name: 'Phúc', role: 'architect' },
  { name: 'Kiệt', role: 'architect' },

  // 🐾 Người Yêu Động Vật (8 bots ~24%)
  { name: 'Nhi', role: 'animal_lover' },
  { name: 'Trang', role: 'animal_lover' },
  { name: 'Vy', role: 'animal_lover' },
  { name: 'Mèo Béo', role: 'animal_lover' },
  { name: 'Cá Voi Con', role: 'animal_lover' },
  { name: 'Trà Sữa', role: 'animal_lover' },
  { name: 'Bánh Bao', role: 'animal_lover' },
  { name: 'Cáo Nhỏ', role: 'animal_lover' },

  // ☄️ Kẻ Phá Đám (5 bots ~15%)
  { name: 'Gà Mờ', role: 'destroyer' },
  { name: 'Tùng', role: 'destroyer' },
  { name: 'Nam', role: 'destroyer' },
  { name: 'Duy', role: 'destroyer' },
  { name: 'Khoai Lang', role: 'destroyer' },
];

const BOT_SATELLITE_MESSAGES = [
  'Ai đừng thả thiên thạch nữa nha 😭',
  'Xây thêm nhà đi anh em ơi!',
  'Cứu mấy con mèo!! 🐱',
  'Thả cá voi xuống biển đi mọi người 🐋',
  'Gộp 3 nhà thành chọc trời nào 🏙️',
  'Hành tinh đẹp quá trời luôn 💚',
  'Đừng đốt rừng của tui nữa 🔥',
  'Cực quang đẹp xỉu mấy bạn ơi ✨',
  'Ai xây thuyền nhà nổi chung không? ⛵',
  'Chào mọi người đang sống chung nhé! 👋',
];

function pickBotByRole(role?: BotRole): BotPersona {
  if (!role) {
    return BOT_ROSTER[Math.floor(Math.random() * BOT_ROSTER.length)];
  }
  const pool = BOT_ROSTER.filter((b) => b.role === role);
  return pool[Math.floor(Math.random() * pool.length)] ?? BOT_ROSTER[0];
}

/**
 * Browser-local simulated multiplayer community adapter (2.0).
 * 4 distinct bot personalities react intelligently to fires, clusters, oceans & climate.
 */
export class SimulatedCommunityAdapter implements PlanetRealtimeAdapter {
  private actionHandlers = new Set<(event: PlanetActionEvent) => void>();
  private presenceHandlers = new Set<(onlineCount: number) => void>();
  private satelliteHandlers = new Set<(event: BotSatelliteEvent) => void>();
  private actionTimer: number | null = null;
  private presenceTimer: number | null = null;
  private satelliteTimer: number | null = null;
  private onlineCount = 132;
  private crowdMode: CrowdMode = 'normal';
  private running = false;
  private latestStats: EcosystemStats | null = null;
  private latestEntities: PlanetEntity[] = [];
  private seq = 0;

  subscribeActions(handler: (event: PlanetActionEvent) => void): () => void {
    this.actionHandlers.add(handler);
    return () => this.actionHandlers.delete(handler);
  }

  subscribePresence(handler: (onlineCount: number) => void): () => void {
    this.presenceHandlers.add(handler);
    handler(this.onlineCount);
    return () => this.presenceHandlers.delete(handler);
  }

  subscribeBotSatellites(handler: (event: BotSatelliteEvent) => void): () => void {
    this.satelliteHandlers.add(handler);
    return () => this.satelliteHandlers.delete(handler);
  }

  publishLocalAction(_event: PlanetActionEvent): void {
    // Ready to forward to Firebase / Supabase Realtime channel.
  }

  updateContext(stats: EcosystemStats, entities: PlanetEntity[]): void {
    this.latestStats = stats;
    this.latestEntities = entities;
  }

  setCrowdMode(mode: CrowdMode): void {
    if (this.crowdMode === mode) return;
    this.crowdMode = mode;
    this.onlineCount =
      mode === 'crowded'
        ? 258 + Math.floor(Math.random() * 44)
        : 118 + Math.floor(Math.random() * 28);
    this.presenceHandlers.forEach((h) => h(this.onlineCount));

    if (this.running) {
      if (this.actionTimer !== null) {
        window.clearTimeout(this.actionTimer);
        this.actionTimer = null;
      }
      this.scheduleNextBotAction();
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.scheduleNextBotAction();
    this.scheduleNextBotSatellite();
    this.schedulePresenceDrift();
  }

  stop(): void {
    this.running = false;
    if (this.actionTimer !== null) {
      window.clearTimeout(this.actionTimer);
      this.actionTimer = null;
    }
    if (this.presenceTimer !== null) {
      window.clearInterval(this.presenceTimer);
      this.presenceTimer = null;
    }
    if (this.satelliteTimer !== null) {
      window.clearTimeout(this.satelliteTimer);
      this.satelliteTimer = null;
    }
  }

  private schedulePresenceDrift(): void {
    this.presenceTimer = window.setInterval(() => {
      const delta = Math.floor(Math.random() * 7) - 3;
      const min = this.crowdMode === 'crowded' ? 235 : 102;
      const max = this.crowdMode === 'crowded' ? 348 : 186;
      this.onlineCount = Math.max(min, Math.min(max, this.onlineCount + delta));
      this.presenceHandlers.forEach((h) => h(this.onlineCount));
    }, 4500);
  }

  private scheduleNextBotAction(): void {
    if (!this.running) return;
    // Normal: 1.5s - 3.0s; Crowded ("🔥 Siêu đông"): 2x faster (0.75s - 1.5s)!
    const baseMin = this.crowdMode === 'crowded' ? 750 : 1500;
    const baseSpan = this.crowdMode === 'crowded' ? 750 : 1500;
    const delayMs = baseMin + Math.random() * baseSpan;

    this.actionTimer = window.setTimeout(() => {
      if (!this.running) return;
      this.emitSimulatedAction();
      this.scheduleNextBotAction();
    }, delayMs);
  }

  private scheduleNextBotSatellite(): void {
    if (!this.running) return;
    // Normal: 40-60s; Crowded: 24-38s
    const minMs = this.crowdMode === 'crowded' ? 24000 : 40000;
    const spanMs = this.crowdMode === 'crowded' ? 14000 : 20000;
    const delayMs = minMs + Math.random() * spanMs;

    this.satelliteTimer = window.setTimeout(() => {
      if (!this.running) return;
      const bot = pickBotByRole();
      const text =
        BOT_SATELLITE_MESSAGES[
          Math.floor(Math.random() * BOT_SATELLITE_MESSAGES.length)
        ];
      this.satelliteHandlers.forEach((h) =>
        h({ text, author: bot.name, role: bot.role })
      );
      this.scheduleNextBotSatellite();
    }, delayMs);
  }

  private emitSimulatedAction(): void {
    const stats = this.latestStats;
    const temp = stats?.temperature ?? 22;
    const fires = this.latestEntities.filter((e) => e.kind === 'fire');
    const landHouses = this.latestEntities.filter((e) => e.kind === 'house');
    const landTrees = this.latestEntities.filter((e) => e.kind === 'tree');
    const targetsForDestroyer = this.latestEntities.filter(
      (e) => e.kind === 'house' || e.kind === 'skyscraper' || e.kind === 'boat_house'
    );

    let bot: BotPersona;
    let tool: ToolId;
    let direction: Vec3Tuple;
    let customFeedMessage: string | undefined;

    // Emergency Reaction: Forest Guardians immediately rush to extinguish active fires!
    if (fires.length > 0 && Math.random() < 0.72) {
      bot = pickBotByRole('forest');
      tool = 'rain';
      const targetFire = fires[Math.floor(Math.random() * fires.length)];
      direction = targetFire.direction;
      customFeedMessage = `${bot.name} đang chạy tới dập lửa giúp mọi người!`;
    } else {
      // Pick personality according to ratios: 35% forest, 25% architect, 25% animal_lover, 15% destroyer
      const roll = Math.random();
      if (roll < 0.35) {
        bot = pickBotByRole('forest');
      } else if (roll < 0.6) {
        bot = pickBotByRole('architect');
      } else if (roll < 0.85) {
        bot = pickBotByRole('animal_lover');
      } else {
        bot = pickBotByRole('destroyer');
      }

      if (bot.role === 'forest') {
        if (stats && stats.temperature > 34 && Math.random() < 0.6) {
          tool = 'rain';
          direction = pickTerrainDirection(false, false, temp);
        } else {
          tool = 'tree';
          // 45% chance to plant near existing trees to help evolve an Ancient Giant Tree!
          if (landTrees.length > 0 && Math.random() < 0.45) {
            const anchor = landTrees[Math.floor(Math.random() * landTrees.length)];
            const candidate = offsetDirectionOnSphere(
              anchor.direction,
              0.12 + Math.random() * 0.1,
              Math.random() * Math.PI * 2
            );
            direction = isOceanAt(candidate[0], candidate[1], candidate[2], temp)
              ? anchor.direction
              : candidate;
          } else {
            direction = pickTerrainDirection(false, false, temp);
          }
        }
      } else if (bot.role === 'architect') {
        tool = 'house';
        // 70% chance to build near existing land house to trigger Skyscraper evolution!
        if (landHouses.length > 0 && Math.random() < 0.7) {
          const anchor = landHouses[Math.floor(Math.random() * landHouses.length)];
          const candidate = offsetDirectionOnSphere(
            anchor.direction,
            0.11 + Math.random() * 0.09,
            Math.random() * Math.PI * 2
          );
          direction = isOceanAt(candidate[0], candidate[1], candidate[2], temp)
            ? anchor.direction
            : candidate;
        } else if (Math.random() < 0.25) {
          // Sometimes architects build charming floating boat-houses on the ocean
          direction = pickTerrainDirection(true, false, temp);
        } else {
          direction = pickTerrainDirection(false, false, temp);
        }
      } else if (bot.role === 'animal_lover') {
        tool = 'creature';
        const habitatRoll = Math.random();
        if (habitatRoll < 0.36) {
          // Ocean -> Whale or Bioluminescent Jellyfish
          direction = pickTerrainDirection(true, false, temp);
        } else if (habitatRoll < 0.54) {
          // Polar -> Penguin
          direction = pickTerrainDirection(false, true, temp);
        } else {
          // Temperate Land -> Cat, Sheep, or Deer
          direction = pickTerrainDirection(false, false, temp);
        }
      } else {
        // Destroyer sneaks in and targets someone else's house/structure!
        tool = 'meteor';
        if (targetsForDestroyer.length > 0 && Math.random() < 0.75) {
          const victim =
            targetsForDestroyer[
              Math.floor(Math.random() * targetsForDestroyer.length)
            ];
          direction = victim.direction;
        } else {
          direction = pickTerrainDirection(false, false, temp);
        }
      }
    }

    this.seq++;
    const event: PlanetActionEvent = {
      id: `sim_${Date.now()}_${this.seq}`,
      tool,
      direction,
      actorName: bot.name,
      botRole: bot.role,
      isLocal: false,
      timestamp: Date.now(),
      seed: Math.random(),
      customFeedMessage,
    };

    this.actionHandlers.forEach((h) => h(event));
  }
}
