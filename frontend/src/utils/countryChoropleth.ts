import earcut from 'earcut';
import * as THREE from 'three';
import { feature } from 'topojson-client';
import type { CountryEnergyStats, OilGasMetricMode } from '../types/news';
import { resolveCountryEnergyStats } from './countryLookup';
import { latLonToVector3 } from './geo';
import type { TopoJsonData } from './globeGeometry';

interface CountryVertexRange {
  id: string;
  name: string;
  startVertex: number;
  vertexCount: number;
}

export interface CountryChoroplethData {
  geometry: THREE.BufferGeometry;
  ranges: CountryVertexRange[];
}

export const CHOROPLETH_RAMP_STOPS = [
  '#1d2127', // 0
  '#333b45', // ~0.4 mb/d
  '#6d5228', // ~1.8 mb/d
  '#b8731e', // ~6.5 mb/d
  '#f59e0b', // 18+ mb/d
] as const;

export const DISCREPANCY_RAMP_STOPS = [
  '#38bdf8', // -10+ mb/d (net importer)
  '#0369a1', // ~-1.5 mb/d
  '#1d2127', // 0 (balanced)
  '#9a6019', // ~+1.5 mb/d
  '#f59e0b', // +10+ mb/d (net exporter)
] as const;

const RAMP_COLORS = CHOROPLETH_RAMP_STOPS.map((hex) => new THREE.Color(hex));
const DISCREPANCY_COLORS = DISCREPANCY_RAMP_STOPS.map(
  (hex) => new THREE.Color(hex),
);
const MAX_EDGE_DEG = 2.0;

function sampleRampColor(tbpd: number | null, out: THREE.Color): THREE.Color {
  if (tbpd === null || tbpd <= 0) {
    return out.copy(RAMP_COLORS[0]);
  }
  const norm = THREE.MathUtils.clamp(
    Math.log10(1 + tbpd / 180) / Math.log10(1 + 22000 / 180),
    0,
    1,
  );
  const scaled = norm * (RAMP_COLORS.length - 1);
  const idx = Math.min(RAMP_COLORS.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  return out.copy(RAMP_COLORS[idx]).lerp(RAMP_COLORS[idx + 1], frac);
}

function sampleDiscrepancyColor(
  diffTbpd: number | null,
  out: THREE.Color,
): THREE.Color {
  if (diffTbpd === null || !Number.isFinite(diffTbpd)) {
    return out.copy(DISCREPANCY_COLORS[2]);
  }
  const mag = THREE.MathUtils.clamp(
    Math.log10(1 + Math.abs(diffTbpd) / 250) / Math.log10(1 + 10000 / 250),
    0,
    1,
  );
  if (diffTbpd >= 0) {
    // 0 -> index 2 (#1d2127), +1 -> index 4 (#f59e0b)
    const scaled = mag * 2;
    const idx = Math.min(1, Math.floor(scaled));
    const frac = scaled - idx;
    return out
      .copy(DISCREPANCY_COLORS[2 + idx])
      .lerp(DISCREPANCY_COLORS[3 + idx], frac);
  }
  // 0 -> index 2 (#1d2127), -1 -> index 0 (#38bdf8)
  const scaled = mag * 2;
  const idx = Math.min(1, Math.floor(scaled));
  const frac = scaled - idx;
  return out
    .copy(DISCREPANCY_COLORS[2 - idx])
    .lerp(DISCREPANCY_COLORS[1 - idx], frac);
}

function subdivideAndEmitTriangle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  radius: number,
  positions: number[],
  depth = 0,
): void {
  const dAB = Math.hypot(bx - ax, by - ay);
  const dBC = Math.hypot(cx - bx, cy - by);
  const dCA = Math.hypot(ax - cx, ay - cy);
  const maxD = Math.max(dAB, dBC, dCA);

  if (maxD > MAX_EDGE_DEG && depth < 6) {
    const abx = (ax + bx) * 0.5;
    const aby = (ay + by) * 0.5;
    const bcx = (bx + cx) * 0.5;
    const bcy = (by + cy) * 0.5;
    const cax = (cx + ax) * 0.5;
    const cay = (cy + ay) * 0.5;

    subdivideAndEmitTriangle(ax, ay, abx, aby, cax, cay, radius, positions, depth + 1);
    subdivideAndEmitTriangle(abx, aby, bx, by, bcx, bcy, radius, positions, depth + 1);
    subdivideAndEmitTriangle(cax, cay, bcx, bcy, cx, cy, radius, positions, depth + 1);
    subdivideAndEmitTriangle(abx, aby, bcx, bcy, cax, cay, radius, positions, depth + 1);
    return;
  }

  const v = new THREE.Vector3();
  latLonToVector3(ay, ax, radius, v);
  positions.push(v.x, v.y, v.z);
  latLonToVector3(by, bx, radius, v);
  positions.push(v.x, v.y, v.z);
  latLonToVector3(cy, cx, radius, v);
  positions.push(v.x, v.y, v.z);
}

function cleanRing(ring: Array<[number, number]>): Array<[number, number]> {
  const cleaned: Array<[number, number]> = [];
  for (const pt of ring) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 1e-6) {
      cleaned.push(pt);
    }
  }
  if (cleaned.length > 2) {
    const first = cleaned[0];
    const last = cleaned[cleaned.length - 1];
    if (Math.hypot(last[0] - first[0], last[1] - first[1]) <= 1e-6) {
      cleaned.pop();
    }
  }
  return cleaned;
}

function unwrapRing(
  ring: Array<[number, number]>,
  refLon?: number,
): Array<[number, number]> {
  if (ring.length === 0) return [];
  const out: Array<[number, number]> = ring.map(([lon, lat]) => [lon, lat]);
  if (refLon !== undefined) {
    while (out[0][0] - refLon > 180) out[0][0] -= 360;
    while (out[0][0] - refLon < -180) out[0][0] += 360;
  }
  for (let i = 1; i < out.length; i += 1) {
    while (out[i][0] - out[i - 1][0] > 180) out[i][0] -= 360;
    while (out[i][0] - out[i - 1][0] < -180) out[i][0] += 360;
  }
  return out;
}

function triangulatePolygonWithHoles(
  polyRings: Array<Array<[number, number]>>,
  radius: number,
  positions: number[],
): void {
  if (polyRings.length === 0) return;
  const unwrappedOuter = unwrapRing(polyRings[0]);
  if (unwrappedOuter.length < 3) return;

  // Skip true polar-wrap rings (e.g. Antarctica 360° loop) while keeping antimeridian-crossing countries (e.g. Russia)
  if (
    Math.abs(
      unwrappedOuter[unwrappedOuter.length - 1][0] - unwrappedOuter[0][0],
    ) > 180
  ) {
    return;
  }

  const outer = cleanRing(unwrappedOuter);
  if (outer.length < 3) return;

  const flatCoords: number[] = [];
  const holeIndices: number[] = [];

  for (const [lon, lat] of outer) {
    flatCoords.push(lon, lat);
  }

  for (let r = 1; r < polyRings.length; r += 1) {
    const hole = cleanRing(unwrapRing(polyRings[r], outer[0][0]));
    if (hole.length < 3) continue;
    holeIndices.push(flatCoords.length / 2);
    for (const [lon, lat] of hole) {
      flatCoords.push(lon, lat);
    }
  }

  const indices = earcut(flatCoords, holeIndices.length > 0 ? holeIndices : undefined, 2);
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 2;
    const i1 = indices[i + 1] * 2;
    const i2 = indices[i + 2] * 2;

    subdivideAndEmitTriangle(
      flatCoords[i0],
      flatCoords[i0 + 1],
      flatCoords[i1],
      flatCoords[i1 + 1],
      flatCoords[i2],
      flatCoords[i2 + 1],
      radius,
      positions,
    );
  }
}

export function buildCountryChoroplethData(
  topology: TopoJsonData,
  radius = 1.0014,
): CountryChoroplethData {
  const obj = topology.objects.countries;
  const positions: number[] = [];
  const ranges: CountryVertexRange[] = [];

  if (!obj) {
    return { geometry: new THREE.BufferGeometry(), ranges };
  }

  const geo = feature(topology, obj as Parameters<typeof feature>[1]) as unknown as {
    features?: Array<{
      id?: string | number;
      properties?: { name?: string };
      geometry?: { type?: string; coordinates?: unknown } | null;
    }>;
  };

  for (const f of geo.features ?? []) {
    const geom = f.geometry;
    if (!geom || !geom.coordinates) continue;

    const startVertex = positions.length / 3;

    if (geom.type === 'Polygon') {
      const poly = geom.coordinates as Array<Array<[number, number]>>;
      triangulatePolygonWithHoles(poly, radius, positions);
    } else if (geom.type === 'MultiPolygon') {
      const multi = geom.coordinates as Array<Array<Array<[number, number]>>>;
      for (const poly of multi) {
        triangulatePolygonWithHoles(poly, radius, positions);
      }
    }

    const vertexCount = positions.length / 3 - startVertex;
    if (vertexCount > 0) {
      ranges.push({
        id: String(f.id ?? '').padStart(3, '0'),
        name: f.properties?.name ?? 'Unknown',
        startVertex,
        vertexCount,
      });
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  const colors = new Float32Array(positions.length);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();

  return { geometry, ranges };
}

export function updateCountryChoroplethColors(
  choropleth: CountryChoroplethData,
  countriesMap: Record<string, CountryEnergyStats>,
  mode: OilGasMetricMode,
): void {
  const attr = choropleth.geometry.getAttribute('color') as
    | THREE.BufferAttribute
    | undefined;
  if (!attr) return;

  const tmpColor = new THREE.Color();

  for (const range of choropleth.ranges) {
    const { stats } = resolveCountryEnergyStats(
      { id: range.id, name: range.name },
      countriesMap,
    );
    if (mode === 'discrepancy') {
      const prod =
        stats?.totalLiquidsProductionTbpd ?? stats?.oilProductionTbpd ?? null;
      const cons = stats?.oilConsumptionTbpd ?? null;
      const diff =
        prod !== null && cons !== null ? prod - cons : null;
      sampleDiscrepancyColor(diff, tmpColor);
    } else {
      const val = stats
        ? mode === 'production'
          ? (stats.totalLiquidsProductionTbpd ?? stats.oilProductionTbpd)
          : stats.oilConsumptionTbpd
        : null;
      sampleRampColor(val, tmpColor);
    }

    const end = range.startVertex + range.vertexCount;
    for (let v = range.startVertex; v < end; v += 1) {
      attr.setXYZ(v, tmpColor.r, tmpColor.g, tmpColor.b);
    }
  }

  attr.needsUpdate = true;
}
