/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ScanMode = 'zigzag' | 'parallel' | 'free_walk';

export type TargetClassification = 
  | 'ALTIN_DEGERLI_METAL'
  | 'LAHIT_KAYA_MEZAR'
  | 'GUMUS_BAKIR'
  | 'DEMIR_FERROMANYETIK'
  | 'ODA_MEZAR_BOSLUK'
  | 'TUNEL_GALERI'
  | 'SU_NEMLI_TABAKA'
  | 'DOGAL_KAYA_MINERAL';

export type MapProvider = 
  | 'google_earth' 
  | 'yandex_maps' 
  | 'sentinel_landsat' 
  | 'surveymap' 
  | 'ridgeread' 
  | 'veldscan';

export interface AnomalyPoint {
  id: string;
  x: number; // meters from grid origin
  y: number; // meters from grid origin
  depth: number; // meters (0 to 50m)
  width: number; // meters
  length: number; // meters
  height: number; // meters
  classification: TargetClassification;
  signalStrength: number; // 0 - 100%
  magneticAnomalyNt: number; // nanoTesla (-1200 to +2500)
  resistivityOhmM: number; // Ohm*m
  thermalIRDeltaC: number; // Delta Celsius
  acousticVelocityMs: number; // m/s
  vlfPhaseDeg: number; // degrees
  confidence: number; // 0 - 100%
  description: string;
}

export interface SatelliteLayerConfig {
  id: string;
  name: string;
  provider: MapProvider;
  source: string;
  resolution: string;
  wavelength: string;
  description: string;
}

export interface Grid10x10Cell {
  row: number;
  col: number;
  valueMicroTesla: number; // e.g. -23.0 to +33.8 uT
  depthM: number;
  type?: TargetClassification;
}

export interface GridScanBounds {
  lat: number;
  lng: number;
  widthMeters: number;
  heightMeters: number;
  gridDensity: number; // points per meter
  rotationDeg: number;
}

export interface ScanSessionData {
  id: string;
  title: string;
  date: string;
  locationName: string;
  centerLat: number;
  centerLng: number;
  maxDepthMeters: number;
  gridWidthMeters: number;
  gridLengthMeters: number;
  soilType: 'kirec_tasi' | 'killi_toprak' | 'kumlu_aluvyon' | 'bazalt_volkanik' | 'nemli_kara_toprak';
  dielectricConstant: number;
  points: AnomalyPoint[];
  matrix2D: number[][]; // [depthLevels, xPoints] density/amplitude
  voxelGrid: {
    dimX: number;
    dimY: number;
    dimZ: number;
    voxels: { x: number; y: number; z: number; density: number; classification?: TargetClassification }[];
  };
}

export interface SensorTelemetry {
  compassHeading: number;
  magneticFieldX: number;
  magneticFieldY: number;
  magneticFieldZ: number;
  magneticTotalNt: number;
  frequencyHz: number;
  deviceAccX: number;
  deviceAccY: number;
  deviceAccZ: number;
  stepCount: number;
  isCalibrated: boolean;
  gpsAccuracy: number;
}
