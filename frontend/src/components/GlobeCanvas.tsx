import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  BoundingBox,
  FirmsHotspot,
  FirmsLayerResponse,
  LayerSignalDetail,
  MaritimeEventPoint,
  MaritimeLayerResponse,
  NewsItem,
  OilGasLayerResponse,
  OilGasMetricMode,
  ShippingLaneRoute,
  WeatherLayerResponse,
} from '../types/news';
import { SHIPPING_LANES } from '../data/shippingLanes';
import { CATEGORY_COLORS } from '../utils/categoryColors';
import {
  buildCountryChoroplethData,
  type CountryChoroplethData,
  updateCountryChoroplethColors,
} from '../utils/countryChoropleth';
import {
  CountryPolygonIndex,
  resolveCountryEnergyStats,
} from '../utils/countryLookup';
import {
  buildBoundingBox,
  formatRelativeTime,
  isPointInBoundingBox,
  latLonToVector3,
  vector3ToLatLon,
} from '../utils/geo';
import {
  buildCountryBordersGeometry,
  buildGraticuleGeometry,
  buildPolylinesGeometry,
  buildSelectionBoxGeometries,
  type TopoJsonData,
} from '../utils/globeGeometry';

export type InteractionMode = 'orbit' | 'select';
export type BorderLod = 'country' | 'state';

interface GlobeCanvasProps {
  items: NewsItem[];
  selectedBounds: BoundingBox | null;
  selectedItemIds: string[];
  interactionMode: InteractionMode;
  focusTarget: { lat: number; lon: number; distance?: number; seq: number } | null;
  showNewsLayer: boolean;
  showWeatherLayer: boolean;
  weatherLayer: WeatherLayerResponse | null;
  showFirmsLayer: boolean;
  firmsLayer: FirmsLayerResponse | null;
  showMaritimeLayer: boolean;
  maritimeLayer: MaritimeLayerResponse | null;
  showOilGasLayer: boolean;
  oilGasLayer: OilGasLayerResponse | null;
  oilGasMetricMode: OilGasMetricMode;
  onSelectArea: (bounds: BoundingBox) => void;
  onSelectPings: (items: NewsItem[]) => void;
  onSelectLayerSignal: (signal: LayerSignalDetail) => void;
  onBorderLodChange: (lod: BorderLod) => void;
}

interface PingVisual {
  item: NewsItem;
  group: THREE.Group;
  normal: THREE.Vector3;
  dotMesh: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  ringMesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  hitMesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  phaseOffset: number;
  ageHours: number;
}

interface MaritimeInstanceEntry {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  event: MaritimeEventPoint;
}

interface HoverTooltip {
  x: number;
  y: number;
  item: NewsItem;
  overlapCount: number;
}

interface LayerTooltip {
  x: number;
  y: number;
  badge: string;
  color: string;
  title: string;
  subtitle: string;
}

const STATE_FADE_START_DIST = 2.05;
const STATE_FADE_END_DIST = 1.55;
const STATE_LOD_THRESHOLD = 1.95;
const OVERLAP_PIXEL_RADIUS = 14;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function formatLayerTooltip(
  signal: LayerSignalDetail,
  x: number,
  y: number,
): LayerTooltip {
  switch (signal.kind) {
    case 'fire':
      return {
        x,
        y,
        badge: 'NASA FIRMS',
        color: '#ef4444',
        title: `Thermal Hotspot · ${signal.hotspot.frp.toFixed(1)} MW FRP`,
        subtitle: `${signal.hotspot.lat.toFixed(2)}°, ${signal.hotspot.lon.toFixed(2)}° · ${signal.hotspot.acqDate} · Click for details`,
      };
    case 'maritime':
      return {
        x,
        y,
        badge: `${signal.event.source} · ${signal.event.type.toUpperCase()}`,
        color:
          signal.event.cargoClass === 'lng-tanker' ? '#fbbf24' : '#22d3ee',
        title: signal.event.vesselName,
        subtitle: `${signal.event.sog !== null ? `${signal.event.sog} kn · ` : ''}${signal.event.heading !== null ? `${Math.round(signal.event.heading)}° · ` : ''}${signal.event.destination ? `To ${signal.event.destination} · ` : ''}Click for details`,
      };
    case 'country-energy':
      return {
        x,
        y,
        badge: 'COUNTRY OIL & GAS',
        color: '#f59e0b',
        title: signal.countryName,
        subtitle: signal.stats
          ? `Oil: ${signal.stats.oilProductionTbpd ?? '—'} TBPD · Gas: ${signal.stats.gasProductionBcf ?? '—'} BCF`
          : 'Click for EIA energy profile',
      };
    case 'basin':
      return {
        x,
        y,
        badge: 'OIL & GAS BASIN',
        color: '#fb923c',
        title: `${signal.basin.name} (${signal.basin.country})`,
        subtitle: `${signal.basin.oilProductionMbpd ? `${signal.basin.oilProductionMbpd} mb/d oil ` : ''}${signal.basin.gasProductionBcfd ? `${signal.basin.gasProductionBcfd} Bcf/d gas` : ''}`.trim(),
      };
    case 'energy-hub':
      return {
        x,
        y,
        badge: signal.hub.kind.replace('-', ' ').toUpperCase(),
        color: signal.hub.kind === 'lng-terminal' ? '#a78bfa' : '#fb923c',
        title: `${signal.hub.name} (${signal.hub.country})`,
        subtitle: signal.hub.role,
      };
    case 'shipping-lane':
      return {
        x,
        y,
        badge:
          signal.lane.cargoKind === 'lng'
            ? 'LNG SHIPPING CORRIDOR'
            : 'CRUDE & PRODUCTS CORRIDOR',
        color: signal.lane.cargoKind === 'lng' ? '#fbbf24' : '#22d3ee',
        title: signal.lane.name,
        subtitle: `${signal.lane.dailyVolume} · Click for details`,
      };
    case 'weather-hub':
      return {
        x,
        y,
        badge: 'WEATHER HUB',
        color: '#34d399',
        title: `${signal.hub.name} (${signal.hub.commodityFocus})`,
        subtitle: `${signal.hub.tempC}°C · Wind ${signal.hub.windKmh} km/h · Precip ${signal.hub.precipMm} mm`,
      };
    case 'river-gauge':
      return {
        x,
        y,
        badge: 'RIVER GAUGE',
        color: '#38bdf8',
        title: signal.gauge.name,
        subtitle: `Stage: ${signal.gauge.value} ${signal.gauge.unit} · ${signal.gauge.river}`,
      };
    case 'storm':
      return {
        x,
        y,
        badge: 'NHC STORM',
        color: '#f87171',
        title: `${signal.storm.classification} ${signal.storm.name}`,
        subtitle: `Max winds ${signal.storm.windMph} mph`,
      };
  }
}

export function GlobeCanvas({
  items,
  selectedBounds,
  selectedItemIds,
  interactionMode,
  focusTarget,
  showNewsLayer,
  showWeatherLayer,
  weatherLayer,
  showFirmsLayer,
  firmsLayer,
  showMaritimeLayer,
  maritimeLayer,
  showOilGasLayer,
  oilGasLayer,
  oilGasMetricMode,
  onSelectArea,
  onSelectPings,
  onSelectLayerSignal,
  onBorderLodChange,
}: GlobeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [tooltip, setTooltip] = useState<HoverTooltip | null>(null);
  const [layerTooltip, setLayerTooltip] = useState<LayerTooltip | null>(null);
  const [bordersReady, setBordersReady] = useState(false);

  // Refs to keep latest callbacks & state accessible inside Three.js event handlers without recreating WebGL context
  const interactionModeRef = useRef(interactionMode);
  interactionModeRef.current = interactionMode;

  const selectedBoundsRef = useRef(selectedBounds);
  selectedBoundsRef.current = selectedBounds;

  const selectedItemIdsRef = useRef<Set<string>>(new Set(selectedItemIds));
  selectedItemIdsRef.current = new Set(selectedItemIds);

  const onSelectAreaRef = useRef(onSelectArea);
  onSelectAreaRef.current = onSelectArea;

  const onSelectPingsRef = useRef(onSelectPings);
  onSelectPingsRef.current = onSelectPings;

  const onSelectLayerSignalRef = useRef(onSelectLayerSignal);
  onSelectLayerSignalRef.current = onSelectLayerSignal;

  const onBorderLodChangeRef = useRef(onBorderLodChange);
  onBorderLodChangeRef.current = onBorderLodChange;

  const showNewsLayerRef = useRef(showNewsLayer);
  showNewsLayerRef.current = showNewsLayer;

  const showOilGasLayerRef = useRef(showOilGasLayer);
  showOilGasLayerRef.current = showOilGasLayer;

  const oilGasLayerRef = useRef(oilGasLayer);
  oilGasLayerRef.current = oilGasLayer;

  const sceneRefs = useRef<{
    camera?: THREE.PerspectiveCamera;
    controls?: OrbitControls;
    pingsGroup?: THREE.Group;
    weatherGroup?: THREE.Group;
    weatherMarkers: THREE.Group[];
    weatherHitMeshes: THREE.Mesh[];
    firmsGroup?: THREE.Group;
    firmsPoints?: THREE.Points;
    firmsData: FirmsHotspot[];
    maritimeGroup?: THREE.Group;
    maritimeInstancedMesh?: THREE.InstancedMesh;
    maritimeInstances: MaritimeInstanceEntry[];
    maritimePoints?: THREE.Points;
    maritimeData: MaritimeEventPoint[];
    maritimeHitMeshes: THREE.Mesh[];
    lastMaritimeScaleDist: number;
    oilGasGroup?: THREE.Group;
    oilGasMarkers: THREE.Group[];
    oilGasHitMeshes: THREE.Mesh[];
    countryHighlightGroup?: THREE.Group;
    countryChoroplethMesh?: THREE.Mesh;
    countryChoroplethData?: CountryChoroplethData;
    countryIndex?: CountryPolygonIndex;
    pingVisuals: PingVisual[];
    selectionGroup?: THREE.Group;
    hoveredId: string | null;
    flyToGoal: THREE.Vector3 | null;
    updateSelectionMesh: (bounds: BoundingBox | null) => void;
    refreshPingStyling: () => void;
  }>({
    pingVisuals: [],
    weatherMarkers: [],
    weatherHitMeshes: [],
    firmsData: [],
    maritimeInstances: [],
    maritimeData: [],
    maritimeHitMeshes: [],
    lastMaritimeScaleDist: -1,
    oilGasMarkers: [],
    oilGasHitMeshes: [],
    hoveredId: null,
    flyToGoal: null,
    updateSelectionMesh: () => {},
    refreshPingStyling: () => {},
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#111315');

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.05, 50);
    latLonToVector3(24, -22, 2.75, camera.position);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.15;
    controls.maxDistance = 4.2;
    controls.zoomSpeed = 0.85;
    controls.rotateSpeed = 0.65;

    // Subtle studio lighting for matte dark charcoal globe
    const ambientLight = new THREE.AmbientLight('#d4d8de', 1.1);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight('#ffffff', 0.45);
    keyLight.position.set(4, 3, 5);
    scene.add(keyLight);

    // Base matte globe sphere
    const globeGeom = new THREE.SphereGeometry(1.0, 96, 64);
    const globeMat = new THREE.MeshStandardMaterial({
      color: '#191c20',
      roughness: 0.94,
      metalness: 0.04,
    });
    const globeMesh = new THREE.Mesh(globeGeom, globeMat);
    scene.add(globeMesh);

    // Subtle Fresnel atmospheric rim
    const atmosGeom = new THREE.SphereGeometry(1.028, 64, 48);
    const atmosMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uColor: { value: new THREE.Color('#6b7280') },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPosition.xyz);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float rim = pow(0.65 - dot(vNormal, vViewDir), 3.2);
          gl_FragColor = vec4(uColor, clamp(rim * 0.28, 0.0, 0.22));
        }
      `,
    });
    const atmosMesh = new THREE.Mesh(atmosGeom, atmosMat);
    scene.add(atmosMesh);

    // Subtle 30-deg graticule
    const graticuleGeom = buildGraticuleGeometry(1.0006, 30);
    const graticuleMat = new THREE.LineBasicMaterial({
      color: '#2c3138',
      transparent: true,
      opacity: 0.35,
    });
    const graticuleLines = new THREE.LineSegments(graticuleGeom, graticuleMat);
    scene.add(graticuleLines);

    // Borders group (Country always visible; Admin-1 fades in on zoom)
    const bordersGroup = new THREE.Group();
    scene.add(bordersGroup);

    let countryLines: THREE.LineSegments | null = null;
    let admin1Lines: THREE.LineSegments | null = null;
    const admin1Mat = new THREE.LineBasicMaterial({
      color: '#5c6570',
      transparent: true,
      opacity: 0,
    });

    // Selection overlay group
    const selectionGroup = new THREE.Group();
    scene.add(selectionGroup);

    const selectionFillMat = new THREE.MeshBasicMaterial({
      color: '#60a5fa',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const selectionOutlineMat = new THREE.LineBasicMaterial({
      color: '#93c5fd',
      transparent: true,
      opacity: 0.92,
    });

    let selectionFillMesh: THREE.Mesh | null = null;
    let selectionOutlineLines: THREE.LineSegments | null = null;

    const updateSelectionMesh = (bounds: BoundingBox | null) => {
      if (selectionFillMesh) {
        selectionGroup.remove(selectionFillMesh);
        selectionFillMesh.geometry.dispose();
        selectionFillMesh = null;
      }
      if (selectionOutlineLines) {
        selectionGroup.remove(selectionOutlineLines);
        selectionOutlineLines.geometry.dispose();
        selectionOutlineLines = null;
      }

      if (!bounds) return;

      const { fill, outline } = buildSelectionBoxGeometries(bounds, 1.004);
      selectionFillMesh = new THREE.Mesh(fill, selectionFillMat);
      selectionOutlineLines = new THREE.LineSegments(outline, selectionOutlineMat);
      selectionGroup.add(selectionFillMesh);
      selectionGroup.add(selectionOutlineLines);
    };

    // Pings group
    const pingsGroup = new THREE.Group();
    scene.add(pingsGroup);

    // Optional overlay groups: weather alerts/hubs, FIRMS fires, & GFW maritime
    const weatherGroup = new THREE.Group();
    scene.add(weatherGroup);

    const firmsGroup = new THREE.Group();
    scene.add(firmsGroup);

    const maritimeGroup = new THREE.Group();
    scene.add(maritimeGroup);

    const oilGasGroup = new THREE.Group();
    scene.add(oilGasGroup);

    const countryHighlightGroup = new THREE.Group();
    scene.add(countryHighlightGroup);

    let choroplethMesh: THREE.Mesh | null = null;

    const refreshPingStyling = () => {
      const bounds = selectedBoundsRef.current;
      const activeIds = selectedItemIdsRef.current;
      const hasActiveIds = activeIds.size > 0;
      const hoveredId = sceneRefs.current.hoveredId;

      for (const pv of sceneRefs.current.pingVisuals) {
        const categoryColor = CATEGORY_COLORS[pv.item.category] ?? '#e5e7eb';
        const inBounds = bounds
          ? isPointInBoundingBox(
              pv.item.location.lat,
              pv.item.location.lon,
              bounds,
            )
          : false;
        const isSelected = activeIds.has(pv.item.id);
        const isHovered = hoveredId === pv.item.id;

        if (isSelected || isHovered) {
          pv.dotMesh.material.color.set('#ffffff');
          pv.dotMesh.material.opacity = 1;
          pv.ringMesh.material.color.set(categoryColor);
        } else if (bounds || hasActiveIds) {
          const highlighted = bounds ? inBounds : isSelected;
          pv.dotMesh.material.color.set(categoryColor);
          pv.ringMesh.material.color.set(categoryColor);
          pv.dotMesh.material.opacity = highlighted ? 0.98 : 0.22;
        } else {
          const isFresh = pv.ageHours <= 24;
          pv.dotMesh.material.color.set(categoryColor);
          pv.dotMesh.material.opacity = isFresh ? 0.96 : 0.72;
          pv.ringMesh.material.color.set(categoryColor);
        }
      }
    };

    sceneRefs.current.camera = camera;
    sceneRefs.current.controls = controls;
    sceneRefs.current.pingsGroup = pingsGroup;
    sceneRefs.current.weatherGroup = weatherGroup;
    sceneRefs.current.firmsGroup = firmsGroup;
    sceneRefs.current.maritimeGroup = maritimeGroup;
    sceneRefs.current.oilGasGroup = oilGasGroup;
    sceneRefs.current.countryHighlightGroup = countryHighlightGroup;
    sceneRefs.current.selectionGroup = selectionGroup;
    sceneRefs.current.updateSelectionMesh = updateSelectionMesh;
    sceneRefs.current.refreshPingStyling = refreshPingStyling;

    // Load vector boundaries asynchronously
    let disposed = false;

    fetch('/data/countries-50m.json')
      .then((res) => res.json() as Promise<TopoJsonData>)
      .then((topology) => {
        if (disposed) return;
        sceneRefs.current.countryIndex = new CountryPolygonIndex(topology);

        const choroplethData = buildCountryChoroplethData(topology, 1.0014);
        const choroplethMat = new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        choroplethMesh = new THREE.Mesh(choroplethData.geometry, choroplethMat);
        choroplethMesh.visible = showOilGasLayerRef.current;
        scene.add(choroplethMesh);
        sceneRefs.current.countryChoroplethMesh = choroplethMesh;
        sceneRefs.current.countryChoroplethData = choroplethData;

        if (oilGasLayerRef.current) {
          updateCountryChoroplethColors(
            choroplethData,
            oilGasLayerRef.current.countries,
            oilGasMetricMode,
          );
        }

        const geom = buildCountryBordersGeometry(topology, 'countries', 1.0016);
        const mat = new THREE.LineBasicMaterial({
          color: '#737d8a',
          transparent: true,
          opacity: 0.86,
        });
        countryLines = new THREE.LineSegments(geom, mat);
        bordersGroup.add(countryLines);
        setBordersReady(true);
      })
      .catch((err) => {
        console.error('Failed to load country borders:', err);
      });

    fetch('/data/admin1-lines.json')
      .then((res) => res.json() as Promise<[number, number][][]>)
      .then((lines) => {
        if (disposed) return;
        const geom = buildPolylinesGeometry(lines, 1.0012);
        admin1Lines = new THREE.LineSegments(geom, admin1Mat);
        admin1Lines.visible = false;
        bordersGroup.add(admin1Lines);
      })
      .catch((err) => {
        console.error('Failed to load state/province borders:', err);
      });

    // Pointer interaction for area drag-selection & ping picking
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    let isDraggingArea = false;
    let dragStartLatLon: { lat: number; lon: number } | null = null;
    let draftBounds: BoundingBox | null = null;
    let pointerDownScreen = { x: 0, y: 0 };

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      return rect;
    };

    const pickGlobeLatLon = (
      clientX: number,
      clientY: number,
    ): { lat: number; lon: number } | null => {
      updatePointerNdc(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(globeMesh, false);
      if (hits.length === 0) return null;
      return vector3ToLatLon(hits[0].point);
    };

    const pickFrontPing = (
      clientX: number,
      clientY: number,
    ): PingVisual | null => {
      if (!showNewsLayerRef.current) return null;
      const hitMeshes = sceneRefs.current.pingVisuals.map((pv) => pv.hitMesh);
      if (hitMeshes.length === 0) return null;

      updatePointerNdc(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length === 0) return null;

      // Ensure hit ping is on the camera-facing hemisphere
      const camDir = camera.position.clone().normalize();
      for (const hit of hits) {
        const pv = hit.object.userData.pingVisual as PingVisual | undefined;
        if (!pv) continue;
        const pingDir = pv.group.position.clone().normalize();
        if (pingDir.dot(camDir) > 0.05) {
          return pv;
        }
      }

      return null;
    };

    const pickLayerSignal = (
      clientX: number,
      clientY: number,
    ): LayerSignalDetail | null => {
      updatePointerNdc(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const camDir = camera.position.clone().normalize();
      const tmpPos = new THREE.Vector3();

      // 1. Check weather & oil/gas hubs/basins hit meshes
      const allMarkerHits = [
        ...sceneRefs.current.weatherHitMeshes,
        ...sceneRefs.current.oilGasHitMeshes,
      ];
      if (allMarkerHits.length > 0) {
        const wHits = raycaster.intersectObjects(allMarkerHits, false);
        for (const hit of wHits) {
          const sig = hit.object.userData.layerSignal as
            | LayerSignalDetail
            | undefined;
          if (!sig) continue;
          hit.object.getWorldPosition(tmpPos).normalize();
          if (tmpPos.dot(camDir) > 0.05) return sig;
        }
      }

      // 1b. Check AIS tanker arrowheads InstancedMesh
      const instMesh = sceneRefs.current.maritimeInstancedMesh;
      if (instMesh) {
        const iHits = raycaster.intersectObject(instMesh, false);
        for (const hit of iHits) {
          if (hit.instanceId === undefined) continue;
          const entry = sceneRefs.current.maritimeInstances[hit.instanceId];
          if (!entry) continue;
          tmpPos.copy(entry.pos).normalize();
          if (tmpPos.dot(camDir) > 0.05) {
            return { kind: 'maritime', event: entry.event };
          }
        }
      }

      // 2. Check FIRMS thermal hotspots & GFW maritime points
      const pointTargets: THREE.Points[] = [];
      if (sceneRefs.current.firmsPoints) {
        pointTargets.push(sceneRefs.current.firmsPoints);
      }
      if (sceneRefs.current.maritimePoints) {
        pointTargets.push(sceneRefs.current.maritimePoints);
      }

      if (pointTargets.length > 0) {
        raycaster.params.Points = {
          threshold: THREE.MathUtils.clamp(camera.position.length() * 0.012, 0.01, 0.032),
        };
        const pHits = raycaster.intersectObjects(pointTargets, false);
        for (const hit of pHits) {
          if (hit.index === undefined) continue;
          if (hit.object === sceneRefs.current.firmsPoints) {
            const hotspot = sceneRefs.current.firmsData[hit.index];
            if (!hotspot) continue;
            latLonToVector3(hotspot.lat, hotspot.lon, 1, tmpPos).normalize();
            if (tmpPos.dot(camDir) > 0.05) {
              return { kind: 'fire', hotspot };
            }
          } else if (hit.object === sceneRefs.current.maritimePoints) {
            const event = sceneRefs.current.maritimeData[hit.index];
            if (!event) continue;
            latLonToVector3(event.lat, event.lon, 1, tmpPos).normalize();
            if (tmpPos.dot(camDir) > 0.05) {
              return { kind: 'maritime', event };
            }
          }
        }
      }

      if (sceneRefs.current.maritimeHitMeshes.length > 0) {
        const laneHits = raycaster.intersectObjects(
          sceneRefs.current.maritimeHitMeshes,
          false,
        );
        for (const hit of laneHits) {
          const sig = hit.object.userData.layerSignal as
            | LayerSignalDetail
            | undefined;
          if (!sig) continue;
          if (hit.point.clone().normalize().dot(camDir) > 0.05) return sig;
        }
      }

      return null;
    };

    const projVec = new THREE.Vector3();

    const findOverlappingPings = (target: PingVisual): PingVisual[] => {
      const rect = renderer.domElement.getBoundingClientRect();
      const camDir = camera.position.clone().normalize();

      projVec.copy(target.group.position).project(camera);
      const targetPxX = ((projVec.x + 1) * 0.5) * rect.width;
      const targetPxY = ((-projVec.y + 1) * 0.5) * rect.height;

      const overlapping: PingVisual[] = [];
      for (const pv of sceneRefs.current.pingVisuals) {
        const pingDir = pv.group.position.clone().normalize();
        if (pingDir.dot(camDir) <= 0.05) continue;

        const sameSpot =
          Math.abs(pv.item.location.lat - target.item.location.lat) < 0.05 &&
          Math.abs(pv.item.location.lon - target.item.location.lon) < 0.05;

        if (!sameSpot) {
          projVec.copy(pv.group.position).project(camera);
          const pxX = ((projVec.x + 1) * 0.5) * rect.width;
          const pxY = ((-projVec.y + 1) * 0.5) * rect.height;
          if (Math.hypot(pxX - targetPxX, pxY - targetPxY) > OVERLAP_PIXEL_RADIUS) {
            continue;
          }
        }

        overlapping.push(pv);
      }

      overlapping.sort(
        (a, b) => Date.parse(b.item.publishedAt) - Date.parse(a.item.publishedAt),
      );
      return overlapping.length > 0 ? overlapping : [target];
    };

    const handlePointerDown = (e: PointerEvent) => {
      sceneRefs.current.flyToGoal = null;
      pointerDownScreen = { x: e.clientX, y: e.clientY };

      const wantsAreaSelect =
        e.button === 0 &&
        (interactionModeRef.current === 'select' || e.shiftKey);

      if (!wantsAreaSelect) return;

      const latLon = pickGlobeLatLon(e.clientX, e.clientY);
      if (!latLon) return;

      isDraggingArea = true;
      dragStartLatLon = latLon;
      draftBounds = buildBoundingBox(latLon, latLon);
      controls.enabled = false;
      renderer.domElement.setPointerCapture(e.pointerId);
      updateSelectionMesh(draftBounds);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (isDraggingArea && dragStartLatLon) {
        const currentLatLon = pickGlobeLatLon(e.clientX, e.clientY);
        if (currentLatLon) {
          draftBounds = buildBoundingBox(dragStartLatLon, currentLatLon);
          updateSelectionMesh(draftBounds);
        }
        return;
      }

      // Hover detection for pings
      const pv = pickFrontPing(e.clientX, e.clientY);
      const nextHoveredId = pv ? pv.item.id : null;
      if (sceneRefs.current.hoveredId !== nextHoveredId) {
        sceneRefs.current.hoveredId = nextHoveredId;
        refreshPingStyling();
      }

      if (pv) {
        const rect = renderer.domElement.getBoundingClientRect();
        const overlapping = findOverlappingPings(pv);
        setLayerTooltip(null);
        setTooltip({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          item: overlapping[0].item,
          overlapCount: overlapping.length,
        });
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setTooltip(null);
        const layerSig = pickLayerSignal(e.clientX, e.clientY);
        if (layerSig) {
          const rect = renderer.domElement.getBoundingClientRect();
          setLayerTooltip(formatLayerTooltip(layerSig, e.clientX - rect.left, e.clientY - rect.top));
          renderer.domElement.style.cursor = 'pointer';
        } else {
          setLayerTooltip(null);
          renderer.domElement.style.cursor =
            interactionModeRef.current === 'select' ? 'crosshair' : 'grab';
        }
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (isDraggingArea) {
        isDraggingArea = false;
        controls.enabled = true;
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }

        const start = dragStartLatLon;
        dragStartLatLon = null;

        if (start && draftBounds) {
          const latSpan = Math.abs(draftBounds.maxLat - draftBounds.minLat);
          const distPx = Math.hypot(
            e.clientX - pointerDownScreen.x,
            e.clientY - pointerDownScreen.y,
          );

          if (distPx < 6 && latSpan < 0.5) {
            // Single click in select mode: check ping first, otherwise inspect ±4° neighborhood
            const clickedPing = pickFrontPing(e.clientX, e.clientY);
            if (clickedPing) {
              updateSelectionMesh(selectedBoundsRef.current);
              const overlapping = findOverlappingPings(clickedPing);
              onSelectPingsRef.current(overlapping.map((p) => p.item));
            } else {
              const neighborhood = buildBoundingBox(
                { lat: start.lat - 4, lon: start.lon - 5 },
                { lat: start.lat + 4, lon: start.lon + 5 },
              );
              updateSelectionMesh(neighborhood);
              onSelectAreaRef.current(neighborhood);
            }
          } else {
            updateSelectionMesh(draftBounds);
            onSelectAreaRef.current(draftBounds);
          }
        }
        draftBounds = null;
        return;
      }

      // Orbit mode quick click on a ping or active layer marker
      const movedPx = Math.hypot(
        e.clientX - pointerDownScreen.x,
        e.clientY - pointerDownScreen.y,
      );
      if (e.button === 0 && movedPx < 5) {
        const clickedPing = pickFrontPing(e.clientX, e.clientY);
        if (clickedPing) {
          const overlapping = findOverlappingPings(clickedPing);
          onSelectPingsRef.current(overlapping.map((p) => p.item));
        } else {
          const layerSig = pickLayerSignal(e.clientX, e.clientY);
          if (layerSig) {
            onSelectLayerSignalRef.current(layerSig);
          } else if (
            showOilGasLayerRef.current &&
            sceneRefs.current.countryIndex
          ) {
            const latLon = pickGlobeLatLon(e.clientX, e.clientY);
            if (latLon) {
              const rec = sceneRefs.current.countryIndex.findAt(
                latLon.lon,
                latLon.lat,
              );
              const hlGroup = sceneRefs.current.countryHighlightGroup;
              if (hlGroup) {
                while (hlGroup.children.length > 0) {
                  const ch = hlGroup.children[0];
                  hlGroup.remove(ch);
                  if (ch instanceof THREE.LineSegments) {
                    ch.geometry.dispose();
                    (ch.material as THREE.Material).dispose();
                  }
                }
                if (rec) {
                  const geom = buildPolylinesGeometry(rec.rings, 1.0021);
                  const mat = new THREE.LineBasicMaterial({
                    color: '#fbbf24',
                    transparent: true,
                    opacity: 0.95,
                  });
                  hlGroup.add(new THREE.LineSegments(geom, mat));
                }
              }
              if (rec) {
                const { iso3, stats } = resolveCountryEnergyStats(
                  rec,
                  oilGasLayerRef.current?.countries ?? {},
                );
                onSelectLayerSignalRef.current({
                  kind: 'country-energy',
                  countryName: rec.name,
                  iso3,
                  stats,
                });
              }
            }
          }
        }
      }
    };

      const handlePointerLeave = () => {
        setTooltip(null);
        setLayerTooltip(null);
        if (sceneRefs.current.hoveredId !== null) {
          sceneRefs.current.hoveredId = null;
          refreshPingStyling();
        }
      };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    // Resize observer
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = entry.contentRect.width;
      const h = entry.contentRect.height;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop
    let animFrameId = 0;
    let lastLod: BorderLod = 'country';
    const clock = new THREE.Clock();
    const camDir = new THREE.Vector3();
    const frustum = new THREE.Frustum();
    const projScreenMatrix = new THREE.Matrix4();
    const instMatrix = new THREE.Matrix4();
    const instScaleVec = new THREE.Vector3();
    const tmpNormal = new THREE.Vector3();

    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      if (sceneRefs.current.flyToGoal) {
        camera.position.lerp(sceneRefs.current.flyToGoal, 0.08);
        if (camera.position.distanceTo(sceneRefs.current.flyToGoal) < 0.015) {
          camera.position.copy(sceneRefs.current.flyToGoal);
          sceneRefs.current.flyToGoal = null;
        }
      }

      controls.update();
      camera.updateMatrixWorld();

      const camDist = camera.position.length();
      camDir.copy(camera.position).normalize();
      projScreenMatrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      );
      frustum.setFromProjectionMatrix(projScreenMatrix);

      // Scale rotation speed proportionally to surface altitude for crisp zoom control
      controls.rotateSpeed = THREE.MathUtils.clamp((camDist - 1.0) * 0.46, 0.14, 0.8);

      // Zoom-based LOD: country borders always visible; state/province lines only when zoomed in
      if (admin1Lines) {
        if (camDist >= STATE_FADE_START_DIST) {
          admin1Lines.visible = false;
          admin1Mat.opacity = 0;
        } else {
          admin1Lines.visible = true;
          admin1Mat.opacity =
            0.62 * smoothstep(STATE_FADE_START_DIST, STATE_FADE_END_DIST, camDist);
        }
      }

      const nextLod: BorderLod =
        camDist <= STATE_LOD_THRESHOLD ? 'state' : 'country';
      if (nextLod !== lastLod) {
        lastLod = nextLod;
        onBorderLodChangeRef.current(nextLod);
      }

      // Cull & scale overlay markers only when visible in camera hemisphere + frustum
      const baseScale = THREE.MathUtils.clamp(camDist * 0.34, 0.25, 0.9);
      const overlayScale = THREE.MathUtils.clamp(camDist * 0.42, 0.32, 1.05);

      for (const wm of sceneRefs.current.weatherMarkers) {
        tmpNormal.copy(wm.position).normalize();
        const inView =
          tmpNormal.dot(camDir) > -0.05 && frustum.containsPoint(wm.position);
        wm.visible = inView;
        if (inView) wm.scale.setScalar(overlayScale);
      }

      for (const og of sceneRefs.current.oilGasMarkers) {
        tmpNormal.copy(og.position).normalize();
        const inView =
          tmpNormal.dot(camDir) > -0.05 && frustum.containsPoint(og.position);
        og.visible = inView;
        if (inView) og.scale.setScalar(overlayScale);
      }

      // Update AIS InstancedMesh scale only when zoom distance meaningfully changes
      const instMesh = sceneRefs.current.maritimeInstancedMesh;
      if (
        instMesh &&
        Math.abs(camDist - sceneRefs.current.lastMaritimeScaleDist) > 0.025
      ) {
        sceneRefs.current.lastMaritimeScaleDist = camDist;
        instScaleVec.setScalar(overlayScale);
        const entries = sceneRefs.current.maritimeInstances;
        for (let i = 0; i < entries.length; i += 1) {
          instMatrix.compose(entries[i].pos, entries[i].quat, instScaleVec);
          instMesh.setMatrixAt(i, instMatrix);
        }
        instMesh.instanceMatrix.needsUpdate = true;
      }

      // Cull back-facing & off-screen news pings before animating rings
      if (showNewsLayerRef.current) {
        const activeBounds = selectedBoundsRef.current;
        const activeIds = selectedItemIdsRef.current;
        const hasSelection = Boolean(activeBounds) || activeIds.size > 0;

        for (const pv of sceneRefs.current.pingVisuals) {
          const inView =
            pv.normal.dot(camDir) > -0.05 &&
            frustum.containsPoint(pv.group.position);
          pv.group.visible = inView;
          if (!inView) continue;

          const importanceBoost = 0.88 + pv.item.importance * 0.05;
          pv.group.scale.setScalar(baseScale * importanceBoost);

          const inBounds = activeBounds
            ? isPointInBoundingBox(
                pv.item.location.lat,
                pv.item.location.lon,
                activeBounds,
              )
            : false;
          const isHighlighted = activeIds.has(pv.item.id) || inBounds;

          const cycle = (elapsed * 0.65 + pv.phaseOffset) % 1;
          const ringScale = 1 + cycle * (isHighlighted ? 2.1 : 1.45);
          pv.ringMesh.scale.setScalar(ringScale);
          const maxAlpha = hasSelection && !isHighlighted ? 0.12 : isHighlighted ? 0.82 : 0.45;
          pv.ringMesh.material.opacity = (1 - cycle) * maxAlpha;
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(animFrameId);
      resizeObserver.disconnect();

      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);

      controls.dispose();
      globeGeom.dispose();
      globeMat.dispose();
      atmosGeom.dispose();
      atmosMat.dispose();
      graticuleGeom.dispose();
      graticuleMat.dispose();
      selectionFillMat.dispose();
      selectionOutlineMat.dispose();
      admin1Mat.dispose();

      if (countryLines) {
        countryLines.geometry.dispose();
        (countryLines.material as THREE.Material).dispose();
      }
      if (admin1Lines) {
        admin1Lines.geometry.dispose();
      }
      if (choroplethMesh) {
        choroplethMesh.geometry.dispose();
        (choroplethMesh.material as THREE.Material).dispose();
      }

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Sync news items -> 3D ping meshes
  useEffect(() => {
    const pingsGroup = sceneRefs.current.pingsGroup;
    if (!pingsGroup) return;

    // Clear previous pings (dispose per-ping materials; reuse shared geometries)
    for (const pv of sceneRefs.current.pingVisuals) {
      pingsGroup.remove(pv.group);
      pv.dotMesh.material.dispose();
      pv.ringMesh.material.dispose();
      pv.hitMesh.material.dispose();
    }
    sceneRefs.current.pingVisuals = [];

    if (items.length === 0) return;

    const nowMs = Date.now();
    const lookTarget = new THREE.Vector3();
    const sharedDotGeom = new THREE.CircleGeometry(0.0048, 12);
    const sharedRingGeom = new THREE.RingGeometry(0.0058, 0.008, 16);
    const sharedHitGeom = new THREE.SphereGeometry(0.016, 6, 6);
    const sharedHitMat = new THREE.MeshBasicMaterial({ visible: false });

    const created: PingVisual[] = items.map((item, idx) => {
      const group = new THREE.Group();
      latLonToVector3(item.location.lat, item.location.lon, 1.0035, group.position);
      const normal = group.position.clone().normalize();
      lookTarget.copy(group.position).multiplyScalar(2);
      group.lookAt(lookTarget);

      const dotMat = new THREE.MeshBasicMaterial({
        color: '#e5e7eb',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const dotMesh = new THREE.Mesh(sharedDotGeom, dotMat);

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#9ca3af',
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(sharedRingGeom, ringMat);

      const hitMesh = new THREE.Mesh(sharedHitGeom, sharedHitMat);

      group.add(dotMesh);
      group.add(ringMesh);
      group.add(hitMesh);
      pingsGroup.add(group);

      const ageHours = Math.max(
        0,
        (nowMs - Date.parse(item.publishedAt)) / (1000 * 60 * 60),
      );

      const pv: PingVisual = {
        item,
        group,
        normal,
        dotMesh,
        ringMesh,
        hitMesh,
        phaseOffset: (idx * 0.23) % 1,
        ageHours,
      };
      hitMesh.userData.pingVisual = pv;
      return pv;
    });

    sceneRefs.current.pingVisuals = created;
    sceneRefs.current.refreshPingStyling();

    return () => {
      sharedDotGeom.dispose();
      sharedRingGeom.dispose();
      sharedHitGeom.dispose();
      sharedHitMat.dispose();
    };
  }, [items]);

  // Sync selected bounds & item highlights
  useEffect(() => {
    sceneRefs.current.updateSelectionMesh(selectedBounds);
    sceneRefs.current.refreshPingStyling();
  }, [selectedBounds, selectedItemIds]);

  // Sync weather overlay layer (NWS polygons + Open-Meteo hubs + NHC storms + river gauges)
  useEffect(() => {
    const group = sceneRefs.current.weatherGroup;
    if (!group) return;

    const disposeGroup = (g: THREE.Group) => {
      for (const child of [...g.children]) {
        g.remove(child);
        if (child instanceof THREE.Group) {
          disposeGroup(child);
        } else if (child instanceof THREE.LineSegments || child instanceof THREE.Mesh) {
          child.geometry.dispose();
          (child.material as THREE.Material).dispose();
        }
      }
    };

    disposeGroup(group);
    sceneRefs.current.weatherMarkers = [];
    sceneRefs.current.weatherHitMeshes = [];

    if (!showWeatherLayer || !weatherLayer) return;

    const rings: Array<Array<[number, number]>> = [];
    for (const alert of weatherLayer.alertPolygons) {
      for (const ring of alert.rings) {
        if (ring.length >= 2) rings.push(ring);
      }
    }

    if (rings.length > 0) {
      const geom = buildPolylinesGeometry(rings, 1.0024);
      const mat = new THREE.LineBasicMaterial({
        color: '#2dd4bf',
        transparent: true,
        opacity: 0.85,
      });
      group.add(new THREE.LineSegments(geom, mat));
    }

    const lookTarget = new THREE.Vector3();
    const initialScale = sceneRefs.current.camera
      ? THREE.MathUtils.clamp(sceneRefs.current.camera.position.length() * 0.42, 0.32, 1.05)
      : 0.9;

    const addWeatherMarker = (
      lat: number,
      lon: number,
      color: string,
      signal: LayerSignalDetail,
      dotRadius = 0.0065,
    ) => {
      const markerGroup = new THREE.Group();
      latLonToVector3(lat, lon, 1.003, markerGroup.position);
      lookTarget.copy(markerGroup.position).multiplyScalar(2);
      markerGroup.lookAt(lookTarget);
      markerGroup.scale.setScalar(initialScale);

      const core = new THREE.Mesh(
        new THREE.CircleGeometry(dotRadius, 12),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(dotRadius * 1.35, dotRadius * 1.85, 16),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.6,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.02, 8, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hit.userData.layerSignal = signal;

      markerGroup.add(core, ring, hit);
      group.add(markerGroup);
      sceneRefs.current.weatherMarkers.push(markerGroup);
      sceneRefs.current.weatherHitMeshes.push(hit);
    };

    for (const hub of weatherLayer.commodityHubs) {
      const isStormy = hub.windKmh >= 35 || hub.precipMm >= 2;
      addWeatherMarker(
        hub.lat,
        hub.lon,
        isStormy ? '#fbbf24' : '#34d399',
        { kind: 'weather-hub', hub },
      );
    }

    for (const storm of weatherLayer.activeStorms ?? []) {
      addWeatherMarker(
        storm.lat,
        storm.lon,
        '#f87171',
        { kind: 'storm', storm },
        0.0085,
      );
    }

    for (const gauge of weatherLayer.riverGauges ?? []) {
      addWeatherMarker(
        gauge.lat,
        gauge.lon,
        '#38bdf8',
        { kind: 'river-gauge', gauge },
      );
    }
  }, [showWeatherLayer, weatherLayer]);

  // Toggle News pings layer visibility
  useEffect(() => {
    if (sceneRefs.current.pingsGroup) {
      sceneRefs.current.pingsGroup.visible = showNewsLayer;
    }
    if (!showNewsLayer) {
      setTooltip(null);
    }
  }, [showNewsLayer]);

  // Sync FIRMS thermal hotspots layer
  useEffect(() => {
    const group = sceneRefs.current.firmsGroup;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (child instanceof THREE.Points) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
    sceneRefs.current.firmsPoints = undefined;
    sceneRefs.current.firmsData = [];

    if (!showFirmsLayer || !firmsLayer || firmsLayer.hotspots.length === 0) {
      return;
    }

    const positions: number[] = [];
    const p = new THREE.Vector3();
    for (const h of firmsLayer.hotspots) {
      latLonToVector3(h.lat, h.lon, 1.0026, p);
      positions.push(p.x, p.y, p.z);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#ef4444',
      size: 5.5,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.9,
    });
    const points = new THREE.Points(geom, mat);
    group.add(points);
    sceneRefs.current.firmsPoints = points;
    sceneRefs.current.firmsData = firmsLayer.hotspots;
  }, [showFirmsLayer, firmsLayer]);

function buildShippingLaneHitMesh(lane: ShippingLaneRoute): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const radius = 1.002;

  for (let w = 0; w < lane.waypoints.length - 1; w++) {
    latLonToVector3(lane.waypoints[w][0], lane.waypoints[w][1], 1, a);
    latLonToVector3(lane.waypoints[w + 1][0], lane.waypoints[w + 1][1], 1, b);
    const angle = a.angleTo(b);
    const steps = Math.max(3, Math.ceil((angle * 180) / Math.PI / 6));
    for (let s = 0; s < steps; s++) {
      pts.push(a.clone().lerp(b, s / steps).normalize().multiplyScalar(radius));
    }
  }
  const last = lane.waypoints[lane.waypoints.length - 1];
  pts.push(latLonToVector3(last[0], last[1], radius, new THREE.Vector3()));

  const curve = new THREE.CatmullRomCurve3(pts);
  const geom = new THREE.TubeGeometry(curve, Math.max(16, pts.length * 2), 0.011, 5, false);
  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.userData.layerSignal = { kind: 'shipping-lane', lane } satisfies LayerSignalDetail;
  return mesh;
}

function buildDashedShippingLaneSegments(
  routes: Array<Array<[number, number]>>,
  colorHex: string,
  opacity: number,
): THREE.LineSegments {
  const positions: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const radius = 1.0018;

  for (const waypoints of routes) {
    for (let w = 0; w < waypoints.length - 1; w++) {
      latLonToVector3(waypoints[w][0], waypoints[w][1], 1, a);
      latLonToVector3(waypoints[w + 1][0], waypoints[w + 1][1], 1, b);
      const angle = a.angleTo(b);
      const steps = Math.max(4, Math.ceil((angle * 180) / Math.PI / 2.2));
      for (let s = 0; s < steps; s += 2) {
        const t0 = s / steps;
        const t1 = Math.min(1, (s + 1) / steps);
        p0.copy(a).lerp(b, t0).normalize().multiplyScalar(radius);
        p1.copy(a).lerp(b, t1).normalize().multiplyScalar(radius);
        positions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return new THREE.LineSegments(geom, mat);
}

  // Sync Maritime layer: AIS Oil/LNG Tankers + Major Oceanic Shipping Lanes
  useEffect(() => {
    const group = sceneRefs.current.maritimeGroup;
    if (!group) return;

    for (const child of [...group.children]) {
      group.remove(child);
      if (
        child instanceof THREE.InstancedMesh ||
        child instanceof THREE.Points ||
        child instanceof THREE.Mesh ||
        child instanceof THREE.LineSegments
      ) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }

    sceneRefs.current.maritimeInstancedMesh = undefined;
    sceneRefs.current.maritimeInstances = [];
    sceneRefs.current.maritimePoints = undefined;
    sceneRefs.current.maritimeData = [];
    sceneRefs.current.maritimeHitMeshes = [];
    sceneRefs.current.lastMaritimeScaleDist = -1;

    if (!showMaritimeLayer) {
      return;
    }

    // Subtle oceanic crude & LNG shipping lane corridors + clickable hit meshes
    const crudeRoutes = SHIPPING_LANES.filter((l) => l.cargoKind === 'crude').map(
      (l) => l.waypoints,
    );
    const lngRoutes = SHIPPING_LANES.filter((l) => l.cargoKind === 'lng').map(
      (l) => l.waypoints,
    );
    group.add(buildDashedShippingLaneSegments(crudeRoutes, '#22d3ee', 0.28));
    group.add(buildDashedShippingLaneSegments(lngRoutes, '#fbbf24', 0.28));

    for (const lane of SHIPPING_LANES) {
      const hitMesh = buildShippingLaneHitMesh(lane);
      group.add(hitMesh);
      sceneRefs.current.maritimeHitMeshes.push(hitMesh);
    }

    if (!maritimeLayer || maritimeLayer.events.length === 0) {
      return;
    }

    const aisShips = maritimeLayer.events.filter((e) => e.source === 'AIS');
    if (aisShips.length === 0) return;

    // Single sleek arrowhead ShapeGeometry rendered via 1 InstancedMesh draw call
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.011);
    arrowShape.lineTo(0.0062, -0.0065);
    arrowShape.lineTo(0, -0.0028);
    arrowShape.lineTo(-0.0062, -0.0065);
    arrowShape.closePath();
    const arrowGeom = new THREE.ShapeGeometry(arrowShape);
    const arrowMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const instMesh = new THREE.InstancedMesh(arrowGeom, arrowMat, aisShips.length);
    const dummy = new THREE.Object3D();
    const lookTarget = new THREE.Vector3();
    const zAxis = new THREE.Vector3(0, 0, 1);
    const headingQuat = new THREE.Quaternion();
    const colorOil = new THREE.Color('#22d3ee');
    const colorLng = new THREE.Color('#fbbf24');

    const camDist = sceneRefs.current.camera
      ? sceneRefs.current.camera.position.length()
      : 2.75;
    const initialScale = THREE.MathUtils.clamp(camDist * 0.42, 0.32, 1.05);
    const instances: MaritimeInstanceEntry[] = [];

    aisShips.forEach((ship, idx) => {
      latLonToVector3(ship.lat, ship.lon, 1.0031, dummy.position);
      dummy.up.set(0, 1, 0);
      lookTarget.copy(dummy.position).multiplyScalar(2);
      dummy.lookAt(lookTarget);

      if (ship.heading !== null) {
        headingQuat.setFromAxisAngle(zAxis, (-ship.heading * Math.PI) / 180);
        dummy.quaternion.multiply(headingQuat);
      }

      dummy.scale.setScalar(initialScale);
      dummy.updateMatrix();

      instMesh.setMatrixAt(idx, dummy.matrix);
      instMesh.setColorAt(
        idx,
        ship.cargoClass === 'lng-tanker' ? colorLng : colorOil,
      );

      instances.push({
        pos: dummy.position.clone(),
        quat: dummy.quaternion.clone(),
        event: ship,
      });
    });

    instMesh.instanceMatrix.needsUpdate = true;
    if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
    instMesh.computeBoundingSphere();

    group.add(instMesh);
    sceneRefs.current.maritimeInstancedMesh = instMesh;
    sceneRefs.current.maritimeInstances = instances;
    sceneRefs.current.lastMaritimeScaleDist = camDist;
  }, [showMaritimeLayer, maritimeLayer]);

  // Sync Oil & Gas layer: Basins, Major Hubs/Ports, and Country Click Highlight
  useEffect(() => {
    const group = sceneRefs.current.oilGasGroup;
    if (!group) return;

    const disposeGroup = (g: THREE.Group) => {
      for (const child of [...g.children]) {
        g.remove(child);
        if (child instanceof THREE.Group) {
          disposeGroup(child);
        } else if (
          child instanceof THREE.LineSegments ||
          child instanceof THREE.Mesh
        ) {
          child.geometry.dispose();
          (child.material as THREE.Material).dispose();
        }
      }
    };

    disposeGroup(group);
    sceneRefs.current.oilGasMarkers = [];
    sceneRefs.current.oilGasHitMeshes = [];

    if (!showOilGasLayer && sceneRefs.current.countryHighlightGroup) {
      disposeGroup(sceneRefs.current.countryHighlightGroup);
    }

    if (sceneRefs.current.countryChoroplethMesh) {
      sceneRefs.current.countryChoroplethMesh.visible = showOilGasLayer;
    }

    if (!showOilGasLayer || !oilGasLayer) return;

    if (sceneRefs.current.countryChoroplethData) {
      updateCountryChoroplethColors(
        sceneRefs.current.countryChoroplethData,
        oilGasLayer.countries,
        oilGasMetricMode,
      );
    }

    // 1. Basins as geodesic perimeter rings + clickable center marker
    const basinPolylines: Array<Array<[number, number]>> = [];
    for (const basin of oilGasLayer.basins) {
      const ring: Array<[number, number]> = [];
      const steps = 28;
      const cosLat = Math.max(0.2, Math.cos((basin.lat * Math.PI) / 180));
      for (let i = 0; i <= steps; i += 1) {
        const a = (i / steps) * Math.PI * 2;
        ring.push([
          basin.lon + (Math.cos(a) * basin.radiusDeg) / cosLat,
          basin.lat + Math.sin(a) * basin.radiusDeg,
        ]);
      }
      basinPolylines.push(ring);
    }

    if (basinPolylines.length > 0) {
      const geom = buildPolylinesGeometry(basinPolylines, 1.0022);
      const mat = new THREE.LineBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.65,
      });
      group.add(new THREE.LineSegments(geom, mat));
    }

    const lookTarget = new THREE.Vector3();
    const initialScale = sceneRefs.current.camera
      ? THREE.MathUtils.clamp(sceneRefs.current.camera.position.length() * 0.42, 0.32, 1.05)
      : 0.9;

    for (const basin of oilGasLayer.basins) {
      const markerGroup = new THREE.Group();
      latLonToVector3(basin.lat, basin.lon, 1.0028, markerGroup.position);
      lookTarget.copy(markerGroup.position).multiplyScalar(2);
      markerGroup.lookAt(lookTarget);
      markerGroup.scale.setScalar(initialScale);

      const color =
        basin.primaryType === 'gas'
          ? '#a78bfa'
          : basin.primaryType === 'oil'
            ? '#f59e0b'
            : '#fb923c';

      const dot = new THREE.Mesh(
        new THREE.CircleGeometry(0.0055, 6),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.88,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 8, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hit.userData.layerSignal = { kind: 'basin', basin };

      markerGroup.add(dot, hit);
      group.add(markerGroup);
      sceneRefs.current.oilGasMarkers.push(markerGroup);
      sceneRefs.current.oilGasHitMeshes.push(hit);
    }

    // 2. Major Oil Hubs, LNG Terminals & Energy Ports
    for (const hub of oilGasLayer.hubsAndPorts) {
      const markerGroup = new THREE.Group();
      latLonToVector3(hub.lat, hub.lon, 1.003, markerGroup.position);
      lookTarget.copy(markerGroup.position).multiplyScalar(2);
      markerGroup.lookAt(lookTarget);
      markerGroup.scale.setScalar(initialScale);

      const color =
        hub.kind === 'lng-terminal'
          ? '#a78bfa'
          : hub.kind === 'oil-hub'
            ? '#fb923c'
            : '#fbbf24';

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.0045, 0.0078, 4),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 8, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hit.userData.layerSignal = { kind: 'energy-hub', hub };

      markerGroup.add(ring, hit);
      group.add(markerGroup);
      sceneRefs.current.oilGasMarkers.push(markerGroup);
      sceneRefs.current.oilGasHitMeshes.push(hit);
    }
  }, [showOilGasLayer, oilGasLayer, oilGasMetricMode]);

  // Sync fly-to focus target
  useEffect(() => {
    if (!focusTarget) return;
    const dist = focusTarget.distance ?? 2.05;
    sceneRefs.current.flyToGoal = latLonToVector3(
      focusTarget.lat,
      focusTarget.lon,
      dist,
    );
  }, [focusTarget]);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full select-none overflow-hidden bg-[#111315]"
      style={{ cursor: interactionMode === 'select' ? 'crosshair' : 'grab' }}
    >
      {!bordersReady && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-md border border-white/10 bg-[#181b1f]/90 px-4 py-2 text-xs tracking-wide text-zinc-400">
            Loading global vector borders…
          </div>
        </div>
      )}

      {tooltip && (
        <div
          className="pointer-events-none absolute z-20 max-w-xs -translate-y-full rounded-md border border-white/15 bg-[#181b1f]/95 px-3 py-2 shadow-xl backdrop-blur-md"
          style={{
            left: Math.min(tooltip.x + 14, window.innerWidth - 280),
            top: Math.max(tooltip.y - 12, 80),
          }}
        >
          <div className="flex items-center justify-between gap-3 text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5 font-medium text-zinc-200">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: CATEGORY_COLORS[tooltip.item.category] }}
              />
              {tooltip.item.location.placeName}, {tooltip.item.location.countryCode}
            </span>
            <span className="font-mono-tech text-[10px] text-zinc-500">
              {formatRelativeTime(tooltip.item.publishedAt)}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-xs leading-snug text-zinc-100">
            {tooltip.item.title}
          </p>
          {tooltip.overlapCount > 1 && (
            <p className="mt-1 font-mono-tech text-[10px] text-blue-300">
              +{tooltip.overlapCount - 1} overlapping here · Click to view all
            </p>
          )}
        </div>
      )}

      {!tooltip && layerTooltip && (
        <div
          className="pointer-events-none absolute z-20 max-w-xs -translate-y-full rounded-md border border-white/15 bg-[#181b1f]/95 px-3 py-2 shadow-xl backdrop-blur-md"
          style={{
            left: Math.min(layerTooltip.x + 14, window.innerWidth - 280),
            top: Math.max(layerTooltip.y - 12, 80),
          }}
        >
          <div className="flex items-center gap-1.5 font-mono-tech text-[10px] text-zinc-300">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: layerTooltip.color }}
            />
            {layerTooltip.badge}
          </div>
          <p className="mt-1 text-xs font-medium leading-snug text-zinc-100">
            {layerTooltip.title}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {layerTooltip.subtitle}
          </p>
        </div>
      )}
    </div>
  );
}
