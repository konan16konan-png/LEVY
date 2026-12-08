export type ContinentFr =
  | 'Afrique'
  | 'Europe'
  | 'Asie'
  | 'Amérique du Nord'
  | 'Amérique du Sud'
  | 'Océanie'
  | 'Antarctique';

export type GlobeThemeMode = 'politique' | 'nocturne' | 'carto';

export interface CountryMetadata {
  nameFr: string;
  capital: string;
  continent: ContinentFr;
  population: string;
  areaKm2: number;
  language: string;
  currency: string;
  iso2?: string;
}

export interface BoundingBox {
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
}

export interface CountryFeatureRecord {
  id: string;
  rawName: string;
  meta: CountryMetadata;
  centroid: {
    lat: number;
    lon: number;
  };
  polygons: number[][][][]; // MultiPolygon coordinates: [polygon][ring][point(lon, lat)]
  bbox: BoundingBox;
}
