import type { Vec3Tuple } from './ecosystem';

/** Spacious large planet radius (6.8 units) so hundreds of structures fit comfortably */
export const PLANET_RADIUS = 6.8;

/** Threshold below which terrain is seabed (covered by dynamic translucent ocean sphere) */
export const OCEAN_THRESHOLD = -0.025;

/** Absolute Y latitude threshold for icy polar caps & penguin habitat */
export const POLAR_LATITUDE = 0.74;

/**
 * Deterministic multi-octave 3D continent height function on the unit sphere.
 * Returns negative values for ocean floor (-0.26..-0.025) and positive values for land (+0.02..+0.44).
 */
export function getRawTerrainNoise(nx: number, ny: number, nz: number): number {
  const n1 =
    Math.sin(nx * 2.25 + 0.55) * Math.cos(ny * 2.1 - 0.25) * Math.sin(nz * 2.35 + 0.9);
  const n2 =
    Math.sin(nx * 4.4 - nz * 3.3 + 1.15) * Math.cos(ny * 3.9 + nx * 1.9) * 0.44;
  const n3 = Math.cos((nx * 1.2 - ny * 1.1 + nz * 1.3) * 5.2) * 0.16;
  // Ensure crisp icy landmasses at both North and South poles for penguins & melting ice caps
  const polarLift = Math.max(0, Math.abs(ny) - 0.68) * 1.95;
  return n1 + n2 + n3 + polarLift;
}

/**
 * Raw solid land/seabed elevation offset from PLANET_RADIUS.
 * Ocean seabed sits below 0 (-0.26..-0.06); continents rise cleanly above 0 (+0.05..+0.44).
 */
export function getLandElevation(nx: number, ny: number, nz: number): number {
  const combined = getRawTerrainNoise(nx, ny, nz);
  if (combined < OCEAN_THRESHOLD) {
    const depth = Math.min(1, (OCEAN_THRESHOLD - combined) / 0.85);
    return -0.07 - depth * 0.21;
  }
  const landH = combined - OCEAN_THRESHOLD;
  return Math.min(0.44, 0.055 + landH * 0.34);
}

/**
 * Dynamic sea-level offset driven by global temperature:
 * - Below 60°C: baseline sea level (0.0)
 * - Above 60°C: polar ice melts, raising sea level gently up to +0.16 units
 */
export function getSeaLevelOffset(temperatureC: number): number {
  if (temperatureC <= 60) return 0;
  const t = Math.min(1, (temperatureC - 60) / 40);
  return t * 0.16;
}

/** Returns true if a unit-sphere direction is currently underwater at the given global temperature */
export function isOceanAt(
  nx: number,
  ny: number,
  nz: number,
  temperatureC = 22
): boolean {
  const landElev = getLandElevation(nx, ny, nz);
  const seaLevel = getSeaLevelOffset(temperatureC);
  return landElev <= seaLevel + 0.015;
}

/** Returns true if a unit-sphere direction is inside the polar region */
export function isPolarAt(ny: number): boolean {
  return Math.abs(ny) >= POLAR_LATITUDE;
}

/** Surface radius for grounding entities (top of land OR top of dynamic ocean surface) */
export function getSurfaceRadiusAt(
  nx: number,
  ny: number,
  nz: number,
  temperatureC = 22
): number {
  const landElev = getLandElevation(nx, ny, nz);
  const seaLevel = getSeaLevelOffset(temperatureC);
  return PLANET_RADIUS + Math.max(landElev, seaLevel);
}

/** Convenience helper to find a deterministic land or ocean direction near a random sample */
export function pickTerrainDirection(
  wantOcean: boolean,
  wantPolar: boolean,
  temperatureC = 22,
  randomFn: () => number = Math.random
): Vec3Tuple {
  for (let attempt = 0; attempt < 48; attempt++) {
    const u = randomFn();
    const v = randomFn();
    const theta = 2 * Math.PI * u;
    let ny: number;
    if (wantPolar) {
      const sign = randomFn() < 0.5 ? 1 : -1;
      ny = sign * (0.76 + randomFn() * 0.21);
    } else {
      ny = 2 * v - 1;
      if (!wantOcean && Math.abs(ny) > 0.8) {
        ny *= 0.72;
      }
    }
    const r = Math.sqrt(Math.max(0, 1 - ny * ny));
    const nx = r * Math.cos(theta);
    const nz = r * Math.sin(theta);
    const ocean = isOceanAt(nx, ny, nz, temperatureC);
    if (wantPolar) {
      if (!ocean) return [nx, ny, nz];
    } else if (ocean === wantOcean) {
      return [nx, ny, nz];
    }
  }
  return wantPolar ? [0.1, 0.98, 0.14] : [0.45, 0.25, 0.85];
}
