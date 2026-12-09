import * as THREE from 'three';
import { mesh } from 'topojson-client';
import type { BoundingBox } from '../types/news';
import { getLonSpan, latLonToVector3 } from './geo';

type LonLat = [number, number];
export type TopoJsonData = Parameters<typeof mesh>[0];

function appendPolylineSegments(
  coords: LonLat[],
  radius: number,
  positions: number[],
): void {
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();

  for (let i = 0; i < coords.length - 1; i += 1) {
    const [lon1, lat1] = coords[i];
    const [lon2, lat2] = coords[i + 1];

    // Skip antimeridian wrap-around artifacts
    if (Math.abs(lon2 - lon1) > 180) continue;

    latLonToVector3(lat1, lon1, radius, a);
    latLonToVector3(lat2, lon2, radius, b);
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
}

/**
 * Builds a single merged LineSegments BufferGeometry from a TopoJSON country/land topology.
 */
export function buildCountryBordersGeometry(
  topology: TopoJsonData,
  objectKey: string,
  radius: number,
): THREE.BufferGeometry {
  const obj = topology.objects[objectKey];
  if (!obj) {
    return new THREE.BufferGeometry();
  }

  // `mesh` deduplicates shared arcs between adjacent countries for clean 1-pass lines
  const multiLine = mesh(
    topology,
    obj as Parameters<typeof mesh>[1],
  );
  const positions: number[] = [];

  for (const line of multiLine.coordinates) {
    appendPolylineSegments(line as LonLat[], radius, positions);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a single merged LineSegments BufferGeometry from compact [lon, lat][] polylines.
 */
export function buildPolylinesGeometry(
  lines: LonLat[][],
  radius: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  for (const line of lines) {
    appendPolylineSegments(line, radius, positions);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a subtle latitude/longitude graticule every `stepDeg` degrees.
 */
export function buildGraticuleGeometry(
  radius: number,
  stepDeg = 30,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();

  // Parallels
  for (let lat = -60; lat <= 60; lat += stepDeg) {
    for (let lon = -180; lon < 180; lon += 4) {
      latLonToVector3(lat, lon, radius, a);
      latLonToVector3(lat, lon + 4, radius, b);
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }

  // Meridians
  for (let lon = -180; lon < 180; lon += stepDeg) {
    for (let lat = -84; lat < 84; lat += 4) {
      latLonToVector3(lat, lon, radius, a);
      latLonToVector3(lat + 4, lon, radius, b);
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  return geometry;
}

/**
 * Builds a curved spherical patch + outline geometry for a selected geographic bounding box.
 */
export function buildSelectionBoxGeometries(
  bounds: BoundingBox,
  radius: number,
): {
  outline: THREE.BufferGeometry;
  fill: THREE.BufferGeometry;
} {
  const lonSpan = Math.max(0.1, getLonSpan(bounds));
  const latSpan = Math.max(0.1, bounds.maxLat - bounds.minLat);

  const lonSteps = Math.max(6, Math.min(48, Math.ceil(lonSpan / 2.5)));
  const latSteps = Math.max(6, Math.min(36, Math.ceil(latSpan / 2.5)));

  // 1. Curved grid fill mesh
  const fillPositions: number[] = [];
  const fillIndices: number[] = [];
  const p = new THREE.Vector3();

  for (let i = 0; i <= latSteps; i += 1) {
    const lat = bounds.minLat + (latSpan * i) / latSteps;
    for (let j = 0; j <= lonSteps; j += 1) {
      const lon = bounds.minLon + (lonSpan * j) / lonSteps;
      latLonToVector3(lat, lon, radius, p);
      fillPositions.push(p.x, p.y, p.z);
    }
  }

  const rowLen = lonSteps + 1;
  for (let i = 0; i < latSteps; i += 1) {
    for (let j = 0; j < lonSteps; j += 1) {
      const idx0 = i * rowLen + j;
      const idx1 = idx0 + 1;
      const idx2 = (i + 1) * rowLen + j;
      const idx3 = idx2 + 1;
      fillIndices.push(idx0, idx2, idx1, idx1, idx2, idx3);
    }
  }

  const fill = new THREE.BufferGeometry();
  fill.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(fillPositions, 3),
  );
  fill.setIndex(fillIndices);

  // 2. Perimeter outline segments
  const outlinePositions: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const outlineR = radius + 0.001;

  // Bottom & top edges (along parallels)
  for (let j = 0; j < lonSteps; j += 1) {
    const lon1 = bounds.minLon + (lonSpan * j) / lonSteps;
    const lon2 = bounds.minLon + (lonSpan * (j + 1)) / lonSteps;

    latLonToVector3(bounds.minLat, lon1, outlineR, a);
    latLonToVector3(bounds.minLat, lon2, outlineR, b);
    outlinePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);

    latLonToVector3(bounds.maxLat, lon1, outlineR, a);
    latLonToVector3(bounds.maxLat, lon2, outlineR, b);
    outlinePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }

  // West & east edges (along meridians)
  for (let i = 0; i < latSteps; i += 1) {
    const lat1 = bounds.minLat + (latSpan * i) / latSteps;
    const lat2 = bounds.minLat + (latSpan * (i + 1)) / latSteps;

    latLonToVector3(lat1, bounds.minLon, outlineR, a);
    latLonToVector3(lat2, bounds.minLon, outlineR, b);
    outlinePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);

    const eastLon = bounds.minLon + lonSpan;
    latLonToVector3(lat1, eastLon, outlineR, a);
    latLonToVector3(lat2, eastLon, outlineR, b);
    outlinePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }

  const outline = new THREE.BufferGeometry();
  outline.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(outlinePositions, 3),
  );

  return { outline, fill };
}
