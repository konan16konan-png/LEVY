import * as THREE from 'three';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countriesAtlas from 'world-atlas/countries-110m.json';
import { COUNTRY_METADATA } from '../data/worldCountries';
import {
  BoundingBox,
  ContinentFr,
  CountryFeatureRecord,
  GlobeThemeMode,
} from '../types';

interface RawFeatureProps {
  name?: string;
}

function getPolygonAreaApprox(ring: number[][]): number {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) * 0.5;
}

function computeRingCentroid(ring: number[][]): { lat: number; lon: number } {
  let minLon = 180;
  let maxLon = -180;
  let minLat = 90;
  let maxLat = -90;
  let sumLon = 0;
  let sumLat = 0;

  for (const [lon, lat] of ring) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    sumLon += lon;
    sumLat += lat;
  }

  // Handle antimeridian wrap (e.g. Russia, Fiji)
  if (maxLon - minLon > 180) {
    let wrappedSum = 0;
    for (const [lon] of ring) {
      wrappedSum += lon < 0 ? lon + 360 : lon;
    }
    let avgLon = wrappedSum / ring.length;
    if (avgLon > 180) avgLon -= 360;
    return {
      lat: sumLat / ring.length,
      lon: avgLon,
    };
  }

  return {
    lat: (minLat + maxLat) * 0.5,
    lon: (minLon + maxLon) * 0.5,
  };
}

function computeMultiPolygonCentroid(polygons: number[][][][]): { lat: number; lon: number } {
  let bestArea = -1;
  let bestRing: number[][] | null = null;

  for (const poly of polygons) {
    if (!poly.length || poly[0].length < 3) continue;
    const area = getPolygonAreaApprox(poly[0]);
    if (area > bestArea) {
      bestArea = area;
      bestRing = poly[0];
    }
  }

  if (!bestRing) return { lat: 0, lon: 0 };
  return computeRingCentroid(bestRing);
}

function computeBBox(polygons: number[][][][]): BoundingBox {
  let minLon = 180;
  let maxLon = -180;
  let minLat = 90;
  let maxLat = -90;

  for (const poly of polygons) {
    for (const ring of poly) {
      for (const [lon, lat] of ring) {
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }

  return { minLon, maxLon, minLat, maxLat };
}

function buildWorldCountries(): CountryFeatureRecord[] {
  const topology = countriesAtlas as unknown as Topology<{
    countries: GeometryCollection<RawFeatureProps>;
  }>;
  const geo = feature(topology, topology.objects.countries);

  const records: CountryFeatureRecord[] = [];

  for (const feat of geo.features) {
    const rawName = feat.properties?.name ?? 'Territoire';
    const id = String(feat.id ?? rawName);
    const geom = feat.geometry;
    if (!geom) continue;

    let polygons: number[][][][] = [];
    if (geom.type === 'Polygon') {
      polygons = [geom.coordinates as number[][][]];
    } else if (geom.type === 'MultiPolygon') {
      polygons = geom.coordinates as number[][][][];
    } else {
      continue;
    }

    const meta = COUNTRY_METADATA[id] ?? {
      nameFr: rawName,
      capital: '—',
      continent: 'Afrique' as ContinentFr,
      population: '—',
      areaKm2: 0,
      language: '—',
      currency: '—',
    };

    const centroid = computeMultiPolygonCentroid(polygons);
    const bbox = computeBBox(polygons);

    records.push({
      id,
      rawName,
      meta,
      centroid,
      polygons,
      bbox,
    });
  }

  return records.sort((a, b) => a.meta.nameFr.localeCompare(b.meta.nameFr, 'fr'));
}

export const WORLD_COUNTRIES: CountryFeatureRecord[] = buildWorldCountries();

function pointInRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    // Skip antimeridian-wrapping segments
    if (Math.abs(xi - xj) > 180) continue;

    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygon(lon: number, lat: number, poly: number[][][]): boolean {
  if (!poly.length || !pointInRing(lon, lat, poly[0])) return false;
  for (let h = 1; h < poly.length; h++) {
    if (pointInRing(lon, lat, poly[h])) return false;
  }
  return true;
}

export function findCountryAtLatLon(lat: number, lon: number): CountryFeatureRecord | null {
  for (const country of WORLD_COUNTRIES) {
    const { minLat, maxLat, minLon, maxLon } = country.bbox;
    if (lat < minLat || lat > maxLat) continue;
    // Only skip by lon bbox if the country doesn't wrap the antimeridian
    if (maxLon - minLon < 180 && (lon < minLon || lon > maxLon)) continue;

    for (const poly of country.polygons) {
      if (pointInPolygon(lon, lat, poly)) {
        return country;
      }
    }
  }
  return null;
}

export function latLonToVector3(
  lat: number,
  lon: number,
  radius: number,
  target = new THREE.Vector3()
): THREE.Vector3 {
  const phi = ((lon + 180) * Math.PI) / 180;
  const theta = ((90 - lat) * Math.PI) / 180;

  target.set(
    -radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.cos(theta),
    radius * Math.sin(phi) * Math.sin(theta)
  );
  return target;
}

interface ThemePalette {
  oceanTop: string;
  oceanMid: string;
  oceanBottom: string;
  graticule: string;
  border: string;
  continents: Record<ContinentFr, string>;
  hoverFill: string;
  selectedFill: string;
  selectedStroke: string;
}

const THEME_PALETTES: Record<GlobeThemeMode, ThemePalette> = {
  politique: {
    oceanTop: '#0d2642',
    oceanMid: '#0b3259',
    oceanBottom: '#08203a',
    graticule: 'rgba(148, 197, 240, 0.14)',
    border: 'rgba(15, 23, 42, 0.55)',
    continents: {
      Afrique: '#d99b52',
      Europe: '#7ea8be',
      Asie: '#79a88b',
      'Amérique du Nord': '#c78c6d',
      'Amérique du Sud': '#8eb67e',
      Océanie: '#b28ec4',
      Antarctique: '#cbd5e1',
    },
    hoverFill: '#fde047',
    selectedFill: '#f59e0b',
    selectedStroke: '#ffffff',
  },
  nocturne: {
    oceanTop: '#040b18',
    oceanMid: '#071429',
    oceanBottom: '#030812',
    graticule: 'rgba(56, 189, 248, 0.12)',
    border: 'rgba(56, 189, 248, 0.35)',
    continents: {
      Afrique: '#1e293b',
      Europe: '#1f2d42',
      Asie: '#1a283b',
      'Amérique du Nord': '#1e293b',
      'Amérique du Sud': '#1c2b3d',
      Océanie: '#213046',
      Antarctique: '#273549',
    },
    hoverFill: '#0284c7',
    selectedFill: '#0ea5e9',
    selectedStroke: '#e0f2fe',
  },
  carto: {
    oceanTop: '#d7e6f2',
    oceanMid: '#c6dced',
    oceanBottom: '#d7e6f2',
    graticule: 'rgba(71, 85, 105, 0.16)',
    border: 'rgba(71, 85, 105, 0.45)',
    continents: {
      Afrique: '#ebe4d5',
      Europe: '#e5dfd1',
      Asie: '#e9e3d4',
      'Amérique du Nord': '#ebe5d7',
      'Amérique du Sud': '#e6e0d2',
      Océanie: '#e9e2d3',
      Antarctique: '#f8fafc',
    },
    hoverFill: '#93c5fd',
    selectedFill: '#0284c7',
    selectedStroke: '#0f172a',
  },
};

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  poly: number[][][],
  width: number,
  height: number
) {
  for (const ring of poly) {
    if (ring.length < 2) continue;
    let prevLon = ring[0][0];
    let x = ((prevLon + 180) / 360) * width;
    let y = ((90 - ring[0][1]) / 180) * height;
    ctx.moveTo(x, y);

    for (let i = 1; i < ring.length; i++) {
      const [lon, lat] = ring[i];
      x = ((lon + 180) / 360) * width;
      y = ((90 - lat) / 180) * height;
      // Break line if ring jumps across the antimeridian
      if (Math.abs(lon - prevLon) > 180) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
      prevLon = lon;
    }
  }
}

export function paintEarthColorCanvas(
  canvas: HTMLCanvasElement,
  theme: GlobeThemeMode,
  selectedId: string | null,
  hoveredId: string | null,
  showGraticule: boolean
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { width, height } = canvas;
  const palette = THEME_PALETTES[theme];

  // Ocean gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, palette.oceanTop);
  grad.addColorStop(0.5, palette.oceanMid);
  grad.addColorStop(1, palette.oceanBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Graticule (parallels & meridians every 15°)
  if (showGraticule) {
    ctx.strokeStyle = palette.graticule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let lon = -165; lon <= 165; lon += 15) {
      const x = ((lon + 180) / 360) * width;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let lat = -75; lat <= 75; lat += 15) {
      const y = ((90 - lat) / 180) * height;
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Equator slightly stronger
    ctx.strokeStyle =
      theme === 'carto' ? 'rgba(15, 23, 42, 0.25)' : 'rgba(148, 197, 240, 0.26)';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.5);
    ctx.lineTo(width, height * 0.5);
    ctx.stroke();
  }

  // Draw all country polygons
  for (const country of WORLD_COUNTRIES) {
    const isSelected = country.id === selectedId;
    const isHovered = country.id === hoveredId && !isSelected;

    ctx.beginPath();
    for (const poly of country.polygons) {
      drawPolygonPath(ctx, poly, width, height);
    }

    if (isSelected) {
      ctx.fillStyle = palette.selectedFill;
    } else if (isHovered) {
      ctx.fillStyle = palette.hoverFill;
    } else {
      ctx.fillStyle = palette.continents[country.meta.continent] ?? '#64748b';
    }
    ctx.fill();

    ctx.strokeStyle = isSelected ? palette.selectedStroke : palette.border;
    ctx.lineWidth = isSelected ? 2.2 : 0.9;
    ctx.stroke();
  }
}

export function paintEarthRoughnessCanvas(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { width, height } = canvas;
  // Ocean = smooth specular (dark grayscale = low roughness ~0.28)
  ctx.fillStyle = '#484848';
  ctx.fillRect(0, 0, width, height);

  // Land = matte (bright grayscale = high roughness ~0.82)
  ctx.fillStyle = '#d2d2d2';
  for (const country of WORLD_COUNTRIES) {
    ctx.beginPath();
    for (const poly of country.polygons) {
      drawPolygonPath(ctx, poly, width, height);
    }
    ctx.fill();
  }
}

export function buildBorderLineGeometry(radius: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();

  for (const country of WORLD_COUNTRIES) {
    for (const poly of country.polygons) {
      for (const ring of poly) {
        for (let i = 0; i < ring.length - 1; i++) {
          const [lon1, lat1] = ring[i];
          const [lon2, lat2] = ring[i + 1];
          if (Math.abs(lon1 - lon2) > 180) continue;

          latLonToVector3(lat1, lon1, radius, a);
          latLonToVector3(lat2, lon2, radius, b);
          positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeBoundingSphere();
  return geometry;
}
