import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { ApocalypseOverlay } from './components/ApocalypseOverlay';
import { LiveFeed } from './components/LiveFeed';
import { RaidBanner } from './components/RaidBanner';
import { SatelliteModal } from './components/SatelliteModal';
import { ToolDock } from './components/ToolDock';
import { TopHud } from './components/TopHud';
import {
  PlanetCanvas,
  type InspectedObjectInfo,
  type PlanetCanvasHandle,
} from './scene/PlanetCanvas';
import {
  addSatelliteMessage,
  applyActionToState,
  applyRaidFailurePenalty,
  calculateEcosystemStats,
  checkApocalypseCondition,
  computeClimateBlend,
  createInitialSimulationState,
  createRaidState,
  damageRaid,
  formatPlanetLabel,
  isToolReady,
  MAX_FEED_ITEMS,
  spawnNaturalBabyCreature,
  tickEcosystem,
  TOOL_CONFIGS,
  TOOL_ORDER,
  type CooldownMap,
  type CrowdMode,
  type PlanetActionEvent,
  type PlanetObituary,
  type RaidKind,
  type RaidState,
  type SimulationState,
  type ToolId,
  type Vec3Tuple,
} from './simulation/ecosystem';
import {
  SimulatedCommunityAdapter,
  type PlanetRealtimeAdapter,
} from './simulation/multiplayerBus';
import { isOceanAt } from './simulation/terrain';

const INITIAL_COOLDOWNS: CooldownMap = {
  tree: 0,
  rain: 0,
  house: 0,
  creature: 0,
  meteor: 0,
};

export default function App() {
  const [simState, setSimState] = useState<SimulationState>(() =>
    createInitialSimulationState(Date.now(), 1)
  );
  const [playerName, setPlayerName] = useState<string>('Bạn');
  const [activeTool, setActiveTool] = useState<ToolId | null>('tree');
  const [cooldowns, setCooldowns] = useState<CooldownMap>(INITIAL_COOLDOWNS);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [onlineCount, setOnlineCount] = useState<number>(128);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [hasInteracted, setHasInteracted] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [inspected, setInspected] = useState<InspectedObjectInfo | null>(null);
  const [satelliteModalOpen, setSatelliteModalOpen] = useState<boolean>(false);
  const [crowdMode, setCrowdMode] = useState<CrowdMode>('normal');

  // Global Raid state
  const [raid, setRaid] = useState<RaidState | null>(null);

  // Apocalypse & Rebirth state
  const [apocalypseCountdown, setApocalypseCountdown] = useState<number | null>(null);
  const [apocalypseReason, setApocalypseReason] = useState<string | null>(null);
  const [obituary, setObituary] = useState<PlanetObituary | null>(null);

  const canvasRef = useRef<PlanetCanvasHandle | null>(null);
  const adapterRef = useRef<PlanetRealtimeAdapter | null>(null);
  const activeToolRef = useRef<ToolId | null>(activeTool);
  const cooldownsRef = useRef<CooldownMap>(cooldowns);
  const playerNameRef = useRef<string>(playerName);
  const raidRef = useRef<RaidState | null>(raid);
  const obituaryRef = useRef<PlanetObituary | null>(obituary);
  const simStateRef = useRef<SimulationState>(simState);
  const crowdModeRef = useRef<CrowdMode>(crowdMode);
  const toastTimerRef = useRef<number | null>(null);
  const localSeqRef = useRef<number>(0);

  activeToolRef.current = activeTool;
  cooldownsRef.current = cooldowns;
  playerNameRef.current = playerName;
  raidRef.current = raid;
  obituaryRef.current = obituary;
  simStateRef.current = simState;
  crowdModeRef.current = crowdMode;

  const stats = useMemo(
    () => calculateEcosystemStats(simState.entities, simState.thermalImpulse),
    [simState.entities, simState.thermalImpulse]
  );
  const statsRef = useRef(stats);
  statsRef.current = stats;

  const climateBlend = useMemo(() => computeClimateBlend(stats), [stats]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2800);
  }, []);

  /**
   * Core unified action handler for both local user interactions and remote/simulated
   * multiplayer events. Ready to swap SimulatedCommunityAdapter with Firebase/Supabase Realtime.
   */
  const executePlanetAction = useCallback(
    (event: PlanetActionEvent) => {
      if (obituaryRef.current) return;

      let evoKind: 'skyscraper' | 'ancient_tree' | 'rainbow' | null = null;
      let rejected: string | undefined;
      setSimState((prev) => {
        const outcome = applyActionToState(prev, event);
        evoKind = outcome.evolutionEvent;
        rejected = outcome.rejectedReason;
        return outcome.nextState;
      });

      // Defer sound & toast until state updater runs synchronously/queued
      window.setTimeout(() => {
        if (rejected) {
          if (event.isLocal) showToast(rejected);
          return;
        }

        const volumeScale = event.isLocal ? 1.0 : 0.3;

        if (event.tool === 'meteor') {
          canvasRef.current?.triggerMeteorVisual(event.direction);
          window.setTimeout(() => {
            soundEngine.playMeteorImpact(volumeScale);
          }, 400);
        } else if (event.tool === 'rain') {
          soundEngine.playRain(volumeScale);
        } else if (event.tool === 'tree') {
          soundEngine.playTreePop(volumeScale);
        } else if (event.tool === 'house') {
          soundEngine.playHousePop(volumeScale);
        } else if (event.tool === 'creature') {
          const isHighPitch = Math.floor(event.seed * 10) % 2 === 0;
          soundEngine.playCreaturePop(isHighPitch, volumeScale);
        }

        if (evoKind === 'skyscraper') {
          soundEngine.playEvolutionChime();
          showToast('🏙️ Tiến hóa! 3 ngôi nhà vừa hợp nhất thành Tòa nhà chọc trời!');
        } else if (evoKind === 'ancient_tree') {
          soundEngine.playEvolutionChime();
          showToast('🌳 Tiến hóa! 5 cây xanh vừa hóa thành Cây cổ thụ khổng lồ!');
        } else if (evoKind === 'rainbow') {
          soundEngine.playEvolutionChime();
          showToast('🌈 Mưa dập tắt lửa đã tạo ra Cầu vồng 3D rực rỡ!');
        }
      }, 0);
    },
    [showToast]
  );

  // Mount simulated multiplayer community adapter (2.0 with bot dive + autonomous satellites)
  useEffect(() => {
    const adapter = new SimulatedCommunityAdapter();
    adapterRef.current = adapter;

    const unsubActions = adapter.subscribeActions((event) => {
      if (obituaryRef.current) return;
      if (canvasRef.current) {
        canvasRef.current.dispatchBotApproach(
          event.botRole ?? 'forest',
          event.direction,
          () => executePlanetAction(event)
        );
      } else {
        executePlanetAction(event);
      }
    });
    const unsubPresence = adapter.subscribePresence((count) => {
      setOnlineCount(count);
    });
    const unsubSatellites = adapter.subscribeBotSatellites?.((ev) => {
      if (obituaryRef.current) return;
      setSimState((prev) =>
        addSatelliteMessage(prev, ev.text, ev.author, Date.now(), false)
      );
    });

    adapter.start();

    return () => {
      unsubActions();
      unsubPresence();
      unsubSatellites?.();
      adapter.stop();
      adapterRef.current = null;
    };
  }, [executePlanetAction]);

  useEffect(() => {
    adapterRef.current?.updateContext?.(stats, simState.entities);
  }, [stats, simState.entities]);

  useEffect(() => {
    adapterRef.current?.setCrowdMode?.(crowdMode);
  }, [crowdMode]);

  // Ecosystem 1Hz tick (thermal decay + timed clouds/fires/rainbows)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (obituaryRef.current) return;
      setSimState((prev) => tickEcosystem(prev, 1.0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Natural baby creature births when Oxygen > 70% (triggers rising 3D hearts)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (obituaryRef.current) return;
      if (statsRef.current.oxygen <= 70) return;

      let babySpawned = false;
      setSimState((prev) => {
        const res = spawnNaturalBabyCreature(prev, Date.now(), Math.random);
        if (res.babyEntity) {
          babySpawned = true;
        }
        return res.nextState;
      });

      window.setTimeout(() => {
        if (babySpawned) {
          soundEngine.playCreaturePop(true, 0.45);
        }
      }, 0);
    }, 16000);
    return () => window.clearInterval(timer);
  }, []);

  // Global Raid trigger helper
  const startGlobalRaid = useCallback(
    (forcedKind?: RaidKind) => {
      if (obituaryRef.current) return;
      if (raidRef.current && raidRef.current.status === 'active') return;

      const kind: RaidKind =
        forcedKind ?? (Math.random() < 0.5 ? 'ufo' : 'super_meteor');
      const newRaid = createRaidState(kind, [0.2, 0.35, 0.92]);
      setRaid(newRaid);
      soundEngine.playRaidAlarm();

      setSimState((prev) => ({
        ...prev,
        feed: [
          {
            id: `${newRaid.id}_start`,
            icon: kind === 'ufo' ? '🛸' : '☄️',
            message:
              kind === 'ufo'
                ? 'BÁO ĐỘNG! Đĩa bay UFO xuất hiện! Chạm liên tục để bắn hạ!'
                : 'BÁO ĐỘNG! Siêu thiên thạch đang lao tới! Mau hợp lực phá hủy!',
            tone: 'danger' as const,
            timestamp: Date.now(),
            isLocal: false,
          },
          ...prev.feed,
        ].slice(0, MAX_FEED_ITEMS),
      }));
    },
    []
  );

  // Automatic Global Raid every 90-120 seconds
  useEffect(() => {
    let timerId: number | null = null;
    const schedule = () => {
      const delayMs = 90000 + Math.random() * 30000;
      timerId = window.setTimeout(() => {
        if (!obituaryRef.current && (!raidRef.current || raidRef.current.status !== 'active')) {
          startGlobalRaid();
        }
        schedule();
      }, delayMs);
    };
    schedule();
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [startGlobalRaid]);

  const handleRaidVictory = useCallback(
    (defeatedRaid: RaidState) => {
      soundEngine.playFireworks();
      canvasRef.current?.triggerFireworks();
      showToast('🎆 Chiến thắng! Cộng đồng đã bảo vệ hành tinh thành công!');

      setSimState((prev) => ({
        ...prev,
        thermalImpulse: Math.max(-12, prev.thermalImpulse - 3.5),
        feed: [
          {
            id: `${defeatedRaid.id}_win`,
            icon: '🎆',
            message:
              defeatedRaid.kind === 'ufo'
                ? 'Cả cộng đồng đã đánh đuổi UFO thành công! Pháo hoa rực rỡ!'
                : 'Siêu thiên thạch đã bị bắn tan tành trước khi chạm đất!',
            tone: 'evolution' as const,
            timestamp: Date.now(),
            isLocal: true,
          },
          ...prev.feed,
        ].slice(0, MAX_FEED_ITEMS),
      }));

      window.setTimeout(() => {
        setRaid((cur) => (cur?.id === defeatedRaid.id ? null : cur));
      }, 600);
    },
    [showToast]
  );

  // Active Raid 15s countdown + community bots assisting automatically!
  useEffect(() => {
    if (!raid || raid.status !== 'active') return;

    const countdownInterval = window.setInterval(() => {
      setRaid((prev) => {
        if (!prev || prev.status !== 'active') return prev;
        const nextSec = prev.remainingSeconds - 0.25;
        if (nextSec <= 0) {
          // Raid Failed!
          soundEngine.playMeteorImpact(1.0);
          setSimState((s) => applyRaidFailurePenalty(s, prev));
          showToast('💥 Không kịp ngăn chặn! Hành tinh chịu thiệt hại nặng nề!');
          window.setTimeout(() => {
            setRaid((cur) => (cur?.id === prev.id ? null : cur));
          }, 500);
          return { ...prev, remainingSeconds: 0, status: 'failed' };
        }
        return { ...prev, remainingSeconds: nextSec };
      });
    }, 250);

    // Swarming community bots barrage the Boss with colorful energy beams!
    const assistDelayMs = crowdModeRef.current === 'crowded' ? 750 : 1050;
    const botAssistInterval = window.setInterval(() => {
      if (obituaryRef.current) return;
      canvasRef.current?.fireLaserAtBoss(true);
      setRaid((prev) => {
        if (!prev || prev.status !== 'active') return prev;
        const { nextRaid, justWon } = damageRaid(prev, 6);
        if (justWon) {
          window.setTimeout(() => handleRaidVictory(nextRaid), 0);
        }
        return nextRaid;
      });
    }, assistDelayMs);

    return () => {
      window.clearInterval(countdownInterval);
      window.clearInterval(botAssistInterval);
    };
  }, [raid?.id, raid?.status, handleRaidVictory, showToast]);

  // Player clicks directly on 3D Boss
  const handleBossHit = useCallback(() => {
    soundEngine.playLaserZap();
    setRaid((prev) => {
      if (!prev || prev.status !== 'active') return prev;
      const { nextRaid, justWon } = damageRaid(prev, 12);
      if (justWon) {
        window.setTimeout(() => handleRaidVictory(nextRaid), 0);
      }
      return nextRaid;
    });
  }, [handleRaidVictory]);

  // Apocalypse 10-second continuous critical monitor (Temp >= 100°C or Oxy <= 0%)
  const apocalypseCheck = useMemo(() => checkApocalypseCondition(stats), [stats]);

  useEffect(() => {
    if (obituary) return;

    if (!apocalypseCheck.critical) {
      setApocalypseCountdown(null);
      setApocalypseReason(null);
      return;
    }

    setApocalypseReason(apocalypseCheck.reason);
    setApocalypseCountdown((prev) => (prev === null ? 10 : prev));

    const timer = window.setInterval(() => {
      setApocalypseCountdown((prev) => {
        if (prev === null) return 10;
        const next = prev - 1;
        if (next <= 0) {
          // BOOM! Planet explodes into 3D shards and shows Obituary!
          soundEngine.playApocalypseBoom();
          canvasRef.current?.triggerPlanetExplosion();
          setRaid(null);
          setInspected(null);
          const cur = simStateRef.current;
          setObituary({
            planetNumber: cur.planetNumber,
            survivedSeconds: Math.max(
              1,
              Math.floor((Date.now() - cur.startedAtMs) / 1000)
            ),
            peakPopulation: cur.peakPopulation,
            cause:
              apocalypseCheck.reason ??
              'Hệ sinh thái sụp đổ vượt ngưỡng chịu đựng.',
            totalActions: cur.actionCount,
            evolutionsCount: cur.evolutionsCount,
          });
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [apocalypseCheck.critical, apocalypseCheck.reason, obituary]);

  const handleRebirthPlanet = useCallback(() => {
    const nextNumber = simStateRef.current.planetNumber + 1;
    soundEngine.playEvolutionChime();
    setObituary(null);
    setApocalypseCountdown(null);
    setApocalypseReason(null);
    setRaid(null);
    setCooldowns(INITIAL_COOLDOWNS);
    setSimState(createInitialSimulationState(Date.now(), nextNumber));
    showToast(`🌍 Chào mừng đến với ${formatPlanetLabel(nextNumber)}!`);
  }, [showToast]);

  // Smooth cooldown progress ticker (runs only when any cooldown is active)
  const hasActiveCooldown = useMemo(() => {
    return TOOL_ORDER.some((id) => cooldowns[id] > nowMs);
  }, [cooldowns, nowMs]);

  useEffect(() => {
    if (!hasActiveCooldown) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 100);
    return () => window.clearInterval(id);
  }, [hasActiveCooldown]);

  const handleSurfaceClick = useCallback(
    (direction: Vec3Tuple) => {
      const tool = activeToolRef.current;
      if (!tool || obituaryRef.current) return;
      const now = Date.now();

      if (!isToolReady(cooldownsRef.current, tool, now)) {
        const remaining = ((cooldownsRef.current[tool] - now) / 1000).toFixed(1);
        showToast(`${TOOL_CONFIGS[tool].label} đang hồi chiêu (${remaining}s)`);
        return;
      }

      // Trees can only be planted on raised continents (not ocean)
      if (
        tool === 'tree' &&
        isOceanAt(direction[0], direction[1], direction[2], statsRef.current.temperature)
      ) {
        showToast('🌱 Chỉ có thể trồng cây trên phần đất liền thôi!');
        return;
      }

      setHasInteracted(true);
      const nextReadyAt = now + TOOL_CONFIGS[tool].cooldownMs;
      setCooldowns((prev) => ({ ...prev, [tool]: nextReadyAt }));
      setNowMs(now);

      localSeqRef.current++;
      const event: PlanetActionEvent = {
        id: `local_${now}_${localSeqRef.current}`,
        tool,
        direction,
        actorName: playerNameRef.current,
        isLocal: true,
        timestamp: now,
        seed: Math.random(),
      };

      executePlanetAction(event);
      adapterRef.current?.publishLocalAction(event);
    },
    [executePlanetAction, showToast]
  );

  const handleSelectTool = useCallback((tool: ToolId | null) => {
    setActiveTool(tool);
    soundEngine.playToolSelect();
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      if (!next) {
        soundEngine.playToolSelect();
      }
      return next;
    });
  }, []);

  const handleCaptureScreenshot = useCallback(() => {
    const dataUrl = canvasRef.current?.captureScreenshot();
    if (!dataUrl) {
      showToast('Không thể chụp ảnh lúc này, vui lòng thử lại.');
      return;
    }

    soundEngine.playShutter();
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    link.download = `hanh-tinh-song-chung-${stamp}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('📸 Đã lưu ảnh hành tinh về máy!');
  }, [showToast]);

  const handleLaunchSatellite = useCallback(
    (message: string) => {
      setSimState((prev) =>
        addSatelliteMessage(prev, message, playerNameRef.current)
      );
      soundEngine.playEvolutionChime();
      showToast('🛰️ Đã phóng vệ tinh lời nhắn lên quỹ đạo!');
    },
    [showToast]
  );

  const handleToggleCrowdMode = useCallback(() => {
    soundEngine.playToolSelect();
    setCrowdMode((prev) => {
      const next: CrowdMode = prev === 'normal' ? 'crowded' : 'normal';
      showToast(
        next === 'crowded'
          ? '🔥 Chế độ Siêu đông: Cộng đồng hoạt động gấp đôi tốc độ!'
          : '👥 Chế độ Bình thường: Nhịp sống hành tinh êm đềm'
      );
      return next;
    });
  }, [showToast]);

  // Keyboard shortcuts: 1-5 select tools, Esc inspect mode, M mute, H collapse dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key >= '1' && e.key <= '5') {
        const idx = Number(e.key) - 1;
        const tool = TOOL_ORDER[idx];
        if (tool) handleSelectTool(tool);
      } else if (e.key === 'Escape') {
        setSatelliteModalOpen(false);
        setActiveTool(null);
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectTool, handleToggleMute]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  return (
    <main
      className="relative w-screen h-screen overflow-hidden bg-[#090d1c]"
      data-planet={simState.planetNumber}
      data-status={stats.statusTone}
      data-temp={stats.temperature.toFixed(1)}
      data-oxygen={stats.oxygen}
      data-population={stats.population}
      data-species={stats.speciesCount}
      data-crowd-mode={crowdMode}
      data-aurora={stats.hasAurora ? 'true' : 'false'}
      data-birds={stats.hasBirds ? 'true' : 'false'}
      data-actions={simState.actionCount}
      data-raid={raid?.status ?? 'none'}
      data-satellites={simState.satellites.length}
    >
      {/* Full-viewport interactive 3D Low-Poly Planet */}
      <PlanetCanvas
        ref={canvasRef}
        entities={simState.entities}
        satellites={simState.satellites}
        biomeIndex={simState.biomeIndex}
        climateBlend={climateBlend}
        temperature={stats.temperature}
        hasAurora={stats.hasAurora}
        hasBirds={stats.hasBirds}
        activeTool={activeTool}
        raid={raid}
        isExploded={obituary !== null}
        onSurfaceClick={handleSurfaceClick}
        onBossHit={handleBossHit}
        onInspectChange={setInspected}
      />

      {/* Top Glassmorphism Ecosystem Status HUD */}
      <TopHud
        planetNumber={simState.planetNumber}
        playerName={playerName}
        stats={stats}
        onlineCount={onlineCount}
        isMuted={isMuted}
        onRenamePlayer={(name) => {
          setPlayerName(name);
          showToast(`✨ Đã đổi tên thành "${name}"`);
        }}
        onToggleMute={handleToggleMute}
        onCaptureScreenshot={handleCaptureScreenshot}
      />

      {/* Global Raid Boss HP Bar & 15s Timer */}
      {raid && <RaidBanner raid={raid} />}

      {/* Apocalypse 10s Countdown Warning & Planet Obituary Rebirth Modal */}
      <ApocalypseOverlay
        countdownSeconds={apocalypseCountdown}
        criticalReason={apocalypseReason}
        obituary={obituary}
        onRebirth={handleRebirthPlanet}
      />

      {/* Hover / Click Owner Tooltip: "[Tên vật thể] của [Tên chủ]" */}
      {inspected && !obituary && (
        <div
          role="tooltip"
          data-testid="entity-tooltip"
          className="pointer-events-none fixed z-30 px-3 py-1.5 rounded-xl bg-slate-950/90 border border-sky-300/35 text-xs font-semibold text-white shadow-xl whitespace-nowrap"
          style={{
            left: Math.min(window.innerWidth - 220, Math.max(12, inspected.x + 14)),
            top: Math.max(76, inspected.y - 38),
          }}
        >
          {inspected.label}
        </div>
      )}

      {/* Lower-Left Translucent Community Live Feed */}
      <LiveFeed items={simState.feed} />

      {/* Bottom Floating 5-Tool Action Dock + Satellite & Raid Quick Triggers */}
      <ToolDock
        activeTool={activeTool}
        cooldowns={cooldowns}
        nowMs={nowMs}
        collapsed={dockCollapsed}
        showHint={!hasInteracted}
        raidActive={raid !== null && raid.status === 'active'}
        satelliteCount={simState.satellites.length}
        crowdMode={crowdMode}
        onSelectTool={handleSelectTool}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        onOpenSatelliteModal={() => setSatelliteModalOpen(true)}
        onTriggerTestRaid={() => startGlobalRaid()}
        onToggleCrowdMode={handleToggleCrowdMode}
      />

      {/* Orbiting Message Satellite Launch Modal */}
      <SatelliteModal
        open={satelliteModalOpen}
        satellites={simState.satellites}
        playerName={playerName}
        onClose={() => setSatelliteModalOpen(false)}
        onLaunch={handleLaunchSatellite}
      />

      {/* Ephemeral Action Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-30 hud-glass rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium text-white shadow-xl max-w-[90vw] text-center ${
            raid?.status === 'active'
              ? 'top-[244px] sm:top-[196px]'
              : 'top-[132px] sm:top-[84px]'
          }`}
        >
          {toast}
        </div>
      )}
    </main>
  );
}
