import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addSatelliteMessage,
  applyActionToState,
  applyRaidFailurePenalty,
  calculateEcosystemStats,
  checkApocalypseCondition,
  createInitialSimulationState,
  createRaidState,
  damageRaid,
  determineCreatureSpecies,
  formatPlanetLabel,
  getCooldownRemainingMs,
  getEntityDisplayName,
  isToolReady,
  offsetDirectionOnSphere,
  spawnNaturalBabyCreature,
  tickEcosystem,
  type CooldownMap,
  type PlanetActionEvent,
} from './ecosystem';
import {
  getSeaLevelOffset,
  isOceanAt,
  pickTerrainDirection,
} from './terrain';

test('initial state creates a lush Planet #01 with land/ocean placement and rich biodiversity', () => {
  const state = createInitialSimulationState(100000, 1);
  const stats = calculateEcosystemStats(state.entities, state.thermalImpulse);

  assert.equal(state.planetNumber, 1);
  assert.equal(formatPlanetLabel(state.planetNumber), 'Hành tinh #01');
  assert.equal(stats.treeCount, 20);
  assert.equal(stats.houseCount, 5);
  assert.equal(stats.boatHouseCount, 2);
  assert.equal(stats.creatureCount, 6);
  assert.equal(stats.hasBirds, true);
  assert.ok(stats.speciesCount >= 6);
  assert.equal(stats.fireCount, 0);
});

test('ocean rules: trees rejected on ocean, houses on ocean become floating boat_house', () => {
  const state = createInitialSimulationState(100000, 1);
  const oceanSpot = pickTerrainDirection(true, false, 22, () => 0.37);
  assert.equal(isOceanAt(oceanSpot[0], oceanSpot[1], oceanSpot[2], 22), true);

  const treeOnOcean = applyActionToState(state, {
    id: 't_ocean',
    tool: 'tree',
    direction: oceanSpot,
    actorName: 'Bạn',
    isLocal: true,
    timestamp: 101000,
    seed: 0.4,
  });
  assert.ok(treeOnOcean.rejectedReason);
  assert.equal(treeOnOcean.spawnedIds.length, 0);

  const houseOnOcean = applyActionToState(state, {
    id: 'h_ocean',
    tool: 'house',
    direction: oceanSpot,
    actorName: 'Khoa',
    isLocal: true,
    timestamp: 102000,
    seed: 0.4,
  });
  assert.equal(houseOnOcean.spawnedBoatHouse, true);
  const boat = houseOnOcean.nextState.entities.find((e) => e.id === 'h_ocean_boat');
  assert.ok(boat);
  assert.equal(boat.kind, 'boat_house');
  assert.equal(getEntityDisplayName(boat), 'Thuyền nhà nổi');
});

test('sea level rises above 60°C and ocean freezes below 0°C', () => {
  assert.equal(getSeaLevelOffset(24), 0);
  assert.equal(getSeaLevelOffset(60), 0);
  assert.ok(getSeaLevelOffset(85) > 0.08);
  assert.ok(getSeaLevelOffset(100) >= 0.15);

  const frozenStats = calculateEcosystemStats([], -30);
  assert.equal(frozenStats.isOceanFrozen, true);
});

test('smart biodiversity chooses whale/jellyfish in ocean, penguin at pole/cold, and land mammals on land', () => {
  const oceanSpot = pickTerrainDirection(true, false, 22, () => 0.41);
  const landSpot = pickTerrainDirection(false, false, 22, () => 0.41);
  const polarSpot: [number, number, number] = [0.05, 0.99, 0.08];

  assert.equal(determineCreatureSpecies(oceanSpot, 22, 0.2), 'whale');
  assert.equal(determineCreatureSpecies(oceanSpot, 22, 0.8), 'jellyfish');
  assert.equal(determineCreatureSpecies(polarSpot, 22, 0.3), 'penguin');
  assert.equal(determineCreatureSpecies(landSpot, 5, 0.3), 'penguin');
  const landSp = determineCreatureSpecies(landSpot, 22, 0.08);
  assert.ok(['cat', 'sheep', 'deer'].includes(landSp));
});

test('3 nearby land houses automatically evolve into a Neon Skyscraper', () => {
  let state = createInitialSimulationState(100000, 1);
  // Pick a guaranteed solid land spot (north polar cap is always land)
  const spot: [number, number, number] = [0, 1, 0];

  for (let i = 0; i < 2; i++) {
    const dir = offsetDirectionOnSphere(spot, 0.08, i * 2.0);
    const res = applyActionToState(state, {
      id: `h_${i}`,
      tool: 'house',
      direction: dir,
      actorName: 'Khoa',
      isLocal: false,
      timestamp: 101000 + i * 1000,
      seed: 0.3,
    });
    assert.equal(res.evolutionEvent, null);
    state = res.nextState;
  }

  const thirdRes = applyActionToState(state, {
    id: 'h_3',
    tool: 'house',
    direction: spot,
    actorName: 'Bạn',
    isLocal: true,
    timestamp: 104000,
    seed: 0.5,
  });

  assert.equal(thirdRes.evolutionEvent, 'skyscraper');
  const stats = calculateEcosystemStats(
    thirdRes.nextState.entities,
    thirdRes.nextState.thermalImpulse
  );
  assert.equal(stats.skyscraperCount, 1);
  assert.match(thirdRes.nextState.feed[0].message, /Tòa nhà chọc trời/);
});

test('5 nearby land trees automatically evolve into an Ancient Giant Tree with aurora/birds', () => {
  let state = createInitialSimulationState(100000, 1);
  state = { ...state, entities: [] };
  const spot: [number, number, number] = [0, 1, 0];

  for (let i = 0; i < 4; i++) {
    const dir = offsetDirectionOnSphere(spot, 0.09, i * 1.4);
    const res = applyActionToState(state, {
      id: `t_${i}`,
      tool: 'tree',
      direction: dir,
      actorName: 'Linh',
      isLocal: false,
      timestamp: 101000 + i * 500,
      seed: 0.25,
    });
    assert.equal(res.evolutionEvent, null);
    state = res.nextState;
  }

  const fifth = applyActionToState(state, {
    id: 't_5',
    tool: 'tree',
    direction: spot,
    actorName: 'Bạn',
    isLocal: true,
    timestamp: 105000,
    seed: 0.7,
  });

  assert.equal(fifth.evolutionEvent, 'ancient_tree');
  const stats = calculateEcosystemStats(
    fifth.nextState.entities,
    fifth.nextState.thermalImpulse
  );
  assert.equal(stats.ancientTreeCount, 1);
  assert.equal(stats.treeCount, 0);
  assert.equal(stats.hasBirds, true);
  assert.ok(stats.oxygen >= 34);
});

test('rain extinguishing fire spawns a 12-second 3D rainbow', () => {
  const base = createInitialSimulationState(100000, 1);
  const meteorRes = applyActionToState(base, {
    id: 'm_1',
    tool: 'meteor',
    direction: [0, 1, 0],
    actorName: 'Gà Mờ',
    isLocal: false,
    timestamp: 101000,
    seed: 0.5,
  });

  const rainRes = applyActionToState(meteorRes.nextState, {
    id: 'r_1',
    tool: 'rain',
    direction: [0, 1, 0],
    actorName: 'Linh',
    isLocal: false,
    timestamp: 102000,
    seed: 0.2,
    customFeedMessage: 'Linh đang chạy tới dập lửa giúp mọi người!',
  });

  assert.equal(rainRes.extinguishedCount, 2);
  assert.equal(rainRes.evolutionEvent, 'rainbow');
  const rainbow = rainRes.nextState.entities.find((e) => e.kind === 'rainbow');
  assert.ok(rainbow);
  assert.equal(rainbow.ttlSeconds, 12);

  const ticked = tickEcosystem(rainRes.nextState, 13);
  assert.equal(ticked.entities.filter((e) => e.kind === 'rainbow').length, 0);
});

test('lush green planet (>70% Oxy) enables natural baby creature births and Aurora', () => {
  let state = createInitialSimulationState(100000, 1);
  // Add 1 ancient tree so Oxygen > 75% and status reaches "Thiên đường xanh"
  state = {
    ...state,
    entities: [
      ...state.entities,
      {
        id: 'extra_ancient',
        kind: 'ancient_tree',
        direction: [0, 1, 0],
        variant: 0,
        scale: 1,
        createdAt: 90000,
        yaw: 0,
        actorName: 'Linh',
      },
    ],
  };

  const stats = calculateEcosystemStats(state.entities, state.thermalImpulse);
  assert.ok(stats.oxygen > 70);
  assert.equal(stats.hasAurora, true);

  const birth = spawnNaturalBabyCreature(state, 110000, () => 0.3);
  assert.ok(birth.babyEntity);
  assert.equal(birth.babyEntity.isBaby, true);
  assert.match(getEntityDisplayName(birth.babyEntity), /con$/);
});

test('Global Raid Boss takes damage, wins at 0 HP, and penalizes on failure', () => {
  const raid = createRaidState('ufo', [0, 1, 0], 'raid_test');
  const hit1 = damageRaid(raid, 40);
  assert.equal(hit1.justWon, false);
  assert.equal(hit1.nextRaid.hp, 60);

  const hit2 = damageRaid(hit1.nextRaid, 65);
  assert.equal(hit2.justWon, true);
  assert.equal(hit2.nextRaid.status, 'won');

  const state = createInitialSimulationState(100000, 1);
  const failedState = applyRaidFailurePenalty(state, raid, 115000);
  assert.ok(failedState.entities.filter((e) => e.kind === 'fire').length >= 4);
  assert.ok(failedState.thermalImpulse >= 20);
});

test('Apocalypse triggers at 100°C or 0% oxygen, satellites cap at 5, and cooldowns work', () => {
  const hotStats = calculateEcosystemStats(
    Array.from({ length: 12 }, (_, i) => ({
      id: `f_${i}`,
      kind: 'fire' as const,
      direction: [0, 1, 0] as [number, number, number],
      variant: 0,
      scale: 1,
      createdAt: 0,
      yaw: 0,
      actorName: 'A',
    })),
    40
  );
  assert.equal(hotStats.temperature, 100);
  assert.equal(checkApocalypseCondition(hotStats).critical, true);

  let satState = createInitialSimulationState(100000, 1);
  for (let i = 0; i < 7; i++) {
    satState = addSatelliteMessage(
      satState,
      `Lời nhắn số ${i} siêu dài vượt quá bốn mươi ký tự để kiểm tra cắt chuỗi`,
      'Vy',
      100000 + i * 100
    );
  }
  assert.equal(satState.satellites.length, 5);
  assert.ok(satState.satellites[0].text.length <= 40);

  const cooldowns: CooldownMap = {
    tree: 5000,
    rain: 0,
    house: 0,
    creature: 0,
    meteor: 8000,
  };
  const event: PlanetActionEvent = {
    id: 'e',
    tool: 'tree',
    direction: [0, 1, 0],
    actorName: 'A',
    isLocal: true,
    timestamp: 4500,
    seed: 0.5,
  };
  assert.equal(isToolReady(cooldowns, event.tool, 4500), false);
  assert.equal(getCooldownRemainingMs(cooldowns, event.tool, 4500), 500);
  assert.equal(isToolReady(cooldowns, event.tool, 5000), true);
});
