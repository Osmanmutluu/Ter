/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  ScanSessionData, 
  AnomalyPoint 
} from '../types/geophysics';
import { TURKEY_HOTSPOTS, LocationPreset } from '../services/geophysicsData';
import { 
  Globe, 
  Layers, 
  Play, 
  Square, 
  Crosshair, 
  Info, 
  Sparkles, 
  Flame, 
  MapPin, 
  Share2, 
  Compass,
  CheckCircle2,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
  Search,
  Navigation,
  Eye,
  Sliders,
  User,
  Box,
  Map as MapIcon,
  Radio,
  Satellite,
  Check,
  X,
  ExternalLink,
  ShieldCheck,
  Building,
  ChevronRight,
  SlidersHorizontal,
  Move,
  Download,
  FileCode,
  Activity,
  Grid,
  Palette,
  Minimize2,
  Thermometer,
  Expand,
  Shrink
} from 'lucide-react';
import { audioService } from '../services/audioService';
import { generateKML, generateSurferGridCSV, triggerDownload } from '../services/kmlGpzService';
import { interpolateSurferGrid, gridToBitmapDataUrl, GeoPoint5D } from '../services/surfer5DService';
import L from 'leaflet';

interface SatelliteMapModuleProps {
  session: ScanSessionData;
  onUpdateSession: (newSession: ScanSessionData) => void;
  onSelectPreset: (preset: LocationPreset) => void;
  onOpenLocationModal?: () => void;
}

export type MapPanelDepth = 'foreground' | 'background' | 'minimized';

export type TileProviderType = 
  | 'google_satellite' // Google Satellite HD
  | 'google_hybrid'    // Google Satellite + Labels & Roads
  | 'esri_satellite'   // Esri World Imagery
  | 'osm_topo'         // OpenTopo Topographic Terrain
  | 'archival_earth';  // Curated Google Earth settlement photo

export type SubsurfaceEngineType = 'surfer_contour' | 'voxler_volume' | 'voxel_3d';

export const TILE_PROVIDERS: {
  id: TileProviderType;
  title: string;
  badge: string;
  url: string;
  maxZoom: number;
  description: string;
}[] = [
  {
    id: 'google_satellite',
    title: 'Google Uydu HD',
    badge: 'Google Earth Canlı',
    url: 'https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    maxZoom: 20,
    description: 'Ultra yüksek çözünürlüklü gerçek Google Earth uydu fotoğrafları (0.3m piksel).',
  },
  {
    id: 'google_hybrid',
    title: 'Google Hibrit (Uydu + Yol)',
    badge: 'Sokak & Yerleşim',
    url: 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
    maxZoom: 20,
    description: 'Uydu görüntüsü üzerinde sokak, köy, cadde ve parsel sınır çizgileri.',
  },
  {
    id: 'esri_satellite',
    title: 'Esri World Imagery',
    badge: 'Maxar Yüksek Çözünürlük',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19,
    description: 'Küresel jeofizik ve hava fotoğrafı uydusu.',
  },
  {
    id: 'osm_topo',
    title: 'Topografik Arazi & İzohips',
    badge: 'Kot Eğrileri',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    maxZoom: 17,
    description: 'Dağlık arazi eğimleri, vadiler ve yükseklik eğrileri.',
  },
  {
    id: 'archival_earth',
    title: 'Google Earth Taş Evler Sahnesi',
    badge: 'Arşiv Fotoğrafı',
    url: '',
    maxZoom: 19,
    description: 'Yüklediğiniz tarihi meydan ve taş evler görsel sahnesi.',
  },
];

export type ThermalPaletteType = 'flir_ironbow' | 'flir_rainbow' | 'black_hot' | 'white_hot';

/**
 * Generates an ultra-crisp FLIR / Landsat-9 TIRS-2 simulated thermal soil analysis heatmap.
 * Subsurface voids & caves retain cool air creating negative thermal anomalies (-5.6°C).
 * Buried noble metals & metallic clusters conduct heat creating positive thermal hotspots (+7.4°C).
 */
export const generateThermalSoilDataUrl = (
  boxSize: number,
  points: { relX: number; relY: number; depthM: number; microTesla: number; type: string; label: string }[],
  palette: ThermalPaletteType,
  progress: number,
  isScanning: boolean,
  ambientTempC: number = 24.5,
  locationName: string = '',
  lat: number = 0,
  lng: number = 0
): string => {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 600;
  const ctx = canvas.getContext('2d')!;

  // 1. Semi-transparent dark ground
  ctx.fillStyle = 'rgba(8, 10, 22, 0.68)';
  ctx.fillRect(0, 0, 600, 600);

  const res = 50;
  const cellW = 600 / res;
  const cellH = 600 / res;
  const minT = 18.0;
  const maxT = 34.0;

  const getThermalColor = (norm: number, alpha: number = 0.86): string => {
    const t = Math.max(0, Math.min(1, norm));
    if (palette === 'flir_ironbow') {
      if (t < 0.2) {
        const f = t / 0.2;
        return `rgba(${Math.round(20 + f * 50)}, ${Math.round(5 + f * 10)}, ${Math.round(40 + f * 80)}, ${alpha})`;
      } else if (t < 0.45) {
        const f = (t - 0.2) / 0.25;
        return `rgba(${Math.round(70 + f * 110)}, ${Math.round(15 + f * 30)}, ${Math.round(120 - f * 20)}, ${alpha})`;
      } else if (t < 0.7) {
        const f = (t - 0.45) / 0.25;
        return `rgba(${Math.round(180 + f * 55)}, ${Math.round(45 + f * 80)}, ${Math.round(100 - f * 80)}, ${alpha})`;
      } else if (t < 0.9) {
        const f = (t - 0.7) / 0.2;
        return `rgba(${Math.round(235 + f * 20)}, ${Math.round(125 + f * 100)}, ${Math.round(20 - f * 10)}, ${alpha})`;
      } else {
        const f = (t - 0.9) / 0.1;
        return `rgba(255, ${Math.round(225 + f * 30)}, ${Math.round(150 + f * 105)}, ${alpha})`;
      }
    } else if (palette === 'flir_rainbow') {
      if (t < 0.25) {
        const f = t / 0.25;
        return `rgba(0, ${Math.round(f * 200)}, 255, ${alpha})`;
      } else if (t < 0.5) {
        const f = (t - 0.25) / 0.25;
        return `rgba(0, 255, ${Math.round(255 - f * 255)}, ${alpha})`;
      } else if (t < 0.75) {
        const f = (t - 0.5) / 0.25;
        return `rgba(${Math.round(f * 255)}, 255, 0, ${alpha})`;
      } else {
        const f = (t - 0.75) / 0.25;
        return `rgba(255, ${Math.round(255 - f * 255)}, 0, ${alpha})`;
      }
    } else if (palette === 'black_hot') {
      const v = Math.round(255 * (1 - t));
      return `rgba(${v}, ${v}, ${v}, ${alpha})`;
    } else {
      const v = Math.round(255 * t);
      return `rgba(${v}, ${v}, ${v}, ${alpha})`;
    }
  };

  // Thermal simulation grid
  for (let r = 0; r < res; r++) {
    for (let c = 0; c < res; c++) {
      const px = c * cellW + cellW / 2;
      const py = r * cellH + cellH / 2;

      let temp = ambientTempC + (Math.sin(c * 0.2) + Math.cos(r * 0.2)) * 0.35;

      // Positive thermal hotspot: Soy Metal (Gold / Altın)
      const dGold = Math.hypot(px - 170, py - 270);
      if (dGold < 110) {
        const factor = Math.exp(-Math.pow(dGold / 45, 2));
        temp += 7.4 * factor;
      }

      // Positive thermal anomaly: Lahit / Taş Mezar
      const dLahit = Math.hypot(px - 260, py - 210);
      if (dLahit < 85) {
        const factor = Math.exp(-Math.pow(dLahit / 38, 2));
        temp += 2.8 * factor;
      }

      // Negative thermal anomaly: Oda Mezar Hava Boşluğu
      const dVoid = Math.hypot(px - 390, py - 340);
      if (dVoid < 130) {
        const factor = Math.exp(-Math.pow(dVoid / 55, 2));
        temp -= 5.6 * factor;
      }

      // Negative corridor anomaly: Antik Tünel Geçidi
      const distToTunnel = Math.abs(px - 390);
      if (distToTunnel < 45 && py < 340 && py > 80) {
        const factor = Math.exp(-Math.pow(distToTunnel / 24, 2));
        temp -= 4.2 * factor;
      }

      const norm = (temp - minT) / (maxT - minT);
      ctx.fillStyle = getThermalColor(norm, 0.85);
      ctx.fillRect(c * cellW, r * cellH, cellW + 0.5, cellH + 0.5);
    }
  }

  // Draw Isotherm contours
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  [
    { cx: 170, cy: 270, r: 42, label: '31.5°C [SOY METAL]' },
    { cx: 170, cy: 270, r: 75, label: '28.0°C [ISI YAYILIMI]' },
    { cx: 390, cy: 340, r: 52, label: '19.2°C [ODA BOŞLUK]' },
    { cx: 390, cy: 340, r: 95, label: '21.5°C [TERMAL ÇUKUR]' },
  ].forEach((iso) => {
    ctx.beginPath();
    ctx.arc(iso.cx, iso.cy, iso.r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 3;
    ctx.fillText(iso.label, iso.cx, iso.cy - iso.r - 3);
    ctx.shadowBlur = 0;
  });

  // Reticles for hotspots
  const drawThermalReticle = (cx: number, cy: number, tempText: string, tag: string, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy); ctx.lineTo(cx - 14, cy);
    ctx.moveTo(cx + 14, cy); ctx.lineTo(cx + 20, cy);
    ctx.moveTo(cx, cy - 20); ctx.lineTo(cx, cy - 14);
    ctx.moveTo(cx, cy + 14); ctx.lineTo(cx, cy + 20);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(tempText, cx + 18, cy - 2);
    ctx.font = '9px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(tag, cx + 18, cy + 10);
  };

  drawThermalReticle(170, 270, '31.9°C', '🔥 SOY METAL / ALTIN', '#ffd700');
  drawThermalReticle(390, 340, '18.9°C', '❄️ ODA MEZAR BOŞLUĞU', '#38bdf8');
  drawThermalReticle(260, 210, '27.3°C', '🏛️ LAHİT SARKOFAC', '#f97316');

  // FLIR Sweep line if scanning
  if (isScanning) {
    const sweepY = (progress / 100) * 600;
    const gradient = ctx.createLinearGradient(0, sweepY - 50, 0, sweepY);
    gradient.addColorStop(0, 'rgba(245, 158, 11, 0)');
    gradient.addColorStop(1, 'rgba(245, 158, 11, 0.6)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, Math.max(0, sweepY - 50), 600, 50);

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, sweepY); ctx.lineTo(600, sweepY);
    ctx.stroke();
  }

  // Top Thermal Banner
  ctx.fillStyle = 'rgba(6, 11, 20, 0.94)';
  ctx.fillRect(0, 0, 600, 30);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0, 0, 600, 30);

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`🌡️ TERMAL TOPRAK ANALİZİ (FLIR/TIRS-2) • PALET: ${palette.toUpperCase()} • ORTAM: ${ambientTempC.toFixed(1)}°C • ε: 0.94`, 10, 15);

  // Bottom FLIR Color Scale Bar
  ctx.fillStyle = 'rgba(6, 11, 20, 0.92)';
  ctx.fillRect(0, 574, 600, 26);
  const barW = 240;
  const barH = 10;
  const barX = 180;
  const barY = 582;
  for (let i = 0; i < barW; i++) {
    const t = i / barW;
    ctx.fillStyle = getThermalColor(t, 1.0);
    ctx.fillRect(barX + i, barY, 1, barH);
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.strokeRect(barX, barY, barW, barH);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`MIN: 18.0°C`, barX - 10, 590);

  ctx.fillStyle = '#ef4444';
  ctx.textAlign = 'left';
  ctx.fillText(`MAKS: 34.0°C (ΔT: 16°C)`, barX + barW + 10, 590);

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(0, 0, 600, 600);

  return canvas.toDataURL('image/png');
};

/**
 * Generates an ultra-crisp, high-contrast Surfer / Voxler / Voxel colorful
 * geophysical heatmap layer as a Canvas Image Data URL for direct overlay on Google Earth map.
 */
export const generateSurferHeatmapDataUrl = (
  boxSize: number,
  engine: SubsurfaceEngineType,
  progress: number,
  isScanning: boolean,
  locationName: string,
  lat: number,
  lng: number,
  utmZone: string
): string => {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 600;
  const ctx = canvas.getContext('2d')!;

  // 1. Semi-transparent dark ground overlay so satellite imagery shows through naturally
  ctx.fillStyle = 'rgba(6, 12, 22, 0.58)';
  ctx.fillRect(0, 0, 600, 600);

  // 2. 10x10 Matrix of realistic geophysical field readings (Central Anatolian archeo-geophysics)
  const cols = 10;
  const rows = 10;
  const cellW = 600 / cols;
  const cellH = 600 / rows;

  const cellGridValues: number[][] = [
    [0.7, 2.4, 1.3, 0.1, 0.2, 5.8, 0.1, 0.4, -0.2, 2.5],
    [1.8, -2.7, 4.5, 3.5, 1.6, 5.2, 4.2, 1.8, -0.2, 1.0],
    [2.2, 1.4, 1.2, 6.8, 4.0, -23.0, -0.4, 2.4, 3.8, 0.6],
    [2.5, 33.8, 2.3, 6.9, 2.8, -19.6, -0.3, 0.8, -5.1, 1.4],
    [2.9, 31.4, 3.5, 1.1, 0.3, -21.3, 0.8, 0.4, -0.1, 0.6],
    [1.9, 32.6, 4.1, 2.4, 4.5, -19.0, 0.4, 2.0, -0.3, 1.7],
    [-0.6, 31.6, 3.6, 3.6, 2.7, -19.5, -0.8, -0.6, 0.2, 1.1],
    [1.8, 30.9, 0.8, 4.3, 1.8, -18.7, 2.9, -2.7, 0.6, 0.8],
    [2.6, 1.2, 1.7, 4.2, 4.4, -19.6, -0.1, 0.9, 2.1, 3.5],
    [0.0, 1.5, 4.4, 4.4, 2.2, 0.6, -3.1, 4.3, 2.7, 0.1],
  ];

  const getGeophysicalColor = (val: number, alpha = 0.78) => {
    if (val >= 28) return `rgba(239, 68, 68, ${alpha})`; // Red (Metal / Altın)
    if (val >= 18) return `rgba(249, 115, 22, ${alpha})`; // Orange (Lahit)
    if (val >= 5) return `rgba(245, 158, 11, ${alpha})`; // Amber / Yellow (Mineral / Duvar)
    if (val >= 0) return `rgba(16, 185, 129, ${alpha})`; // Green (Zemin)
    if (val >= -10) return `rgba(6, 182, 212, ${alpha})`; // Cyan (Oda Mezar)
    if (val >= -18) return `rgba(14, 116, 144, ${alpha})`; // Deep Cyan (Boşluk)
    return `rgba(29, 78, 216, ${alpha})`; // Cobalt Blue (Tünel / Galeri)
  };

  if (engine === 'voxel_3d') {
    // VOXEL 3D: Discrete cellular voxels with 3D bevel and numeric values
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const val = cellGridValues[r][c];
        const x = c * cellW;
        const y = r * cellH;

        ctx.fillStyle = getGeophysicalColor(val, 0.82);
        ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);

        // Voxel border
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1, y + 1, cellW - 2, cellH - 2);

        // Inner 3D bevel highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.beginPath();
        ctx.moveTo(x + 1, y + cellH - 2);
        ctx.lineTo(x + 1, y + 1);
        ctx.lineTo(x + cellW - 2, y + 1);
        ctx.stroke();

        // Print numeric value
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${val > 0 ? '+' : ''}${val.toFixed(1)}`, x + cellW / 2, y + cellH / 2);
      }
    }
  } else if (engine === 'voxler_volume') {
    // VOXLER VOLUME: Stratigraphic multi-slice representation
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const val = cellGridValues[r][c];
        const x = c * cellW;
        const y = r * cellH;

        ctx.fillStyle = getGeophysicalColor(val, 0.80);
        ctx.fillRect(x, y, cellW, cellH);
      }
    }

    // Stratigraphic cross-cutting horizon bands
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
    for (let i = 1; i < 4; i++) {
      const y = (i / 4) * 600;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(600, y);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`STRATİGRAFİK KESİT (Z: -${i * 12}m)`, 12, y - 5);
    }
  } else {
    // SURFER CONTOUR: Smooth interpolated heatmap + isoline curves
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const val = cellGridValues[r][c];
        const x = c * cellW;
        const y = r * cellH;

        ctx.fillStyle = getGeophysicalColor(val, 0.75);
        ctx.fillRect(x, y, cellW, cellH);
      }
    }

    // Overlay Surfer Isolines (contour curves around metal and void hotspots)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.2;
    [
      { cx: 1.5 * cellW, cy: 4.5 * cellH, r1: 30, r2: 60, r3: 90, label: '+33.8 µT ALTIN' },
      { cx: 5.5 * cellW, cy: 5.5 * cellH, r1: 25, r2: 55, r3: 85, label: '-23.0 µT ODA BOŞLUĞU' },
    ].forEach((hotspot) => {
      [hotspot.r1, hotspot.r2, hotspot.r3].forEach((radius) => {
        ctx.beginPath();
        ctx.ellipse(hotspot.cx, hotspot.cy, radius, radius * 1.3, 0, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Hotspot Label
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 4;
      ctx.fillText(hotspot.label, hotspot.cx, hotspot.cy);
      ctx.shadowBlur = 0;
    });
  }

  // 3. Grid Lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= cols; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cellW, 0);
    ctx.lineTo(i * cellW, 600);
    ctx.stroke();
  }
  for (let j = 0; j <= rows; j++) {
    ctx.beginPath();
    ctx.moveTo(0, j * cellH);
    ctx.lineTo(600, j * cellH);
    ctx.stroke();
  }

  // 4. Live Radar Sweep Line if Scanning
  if (isScanning) {
    const sweepY = (progress / 100) * 600;
    const gradient = ctx.createLinearGradient(0, sweepY - 45, 0, sweepY);
    gradient.addColorStop(0, 'rgba(6, 182, 212, 0)');
    gradient.addColorStop(1, 'rgba(6, 182, 212, 0.55)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, Math.max(0, sweepY - 45), 600, 45);

    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 3.5;
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(0, sweepY);
    ctx.lineTo(600, sweepY);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // 5. High-Tech Corner Ticks & Coordinates Banner on top
  ctx.fillStyle = 'rgba(6, 11, 20, 0.92)';
  ctx.fillRect(0, 0, 600, 28);
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0, 0, 600, 28);

  ctx.fillStyle = '#10b981';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`📍 ${locationName} • ${lat.toFixed(5)}°N, ${lng.toFixed(5)}°E • KARE: ${boxSize}m × ${boxSize}m (${engine.toUpperCase()})`, 10, 14);

  // Outer Box Border
  ctx.strokeStyle = isScanning ? '#00f0ff' : '#10b981';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 600, 600);

  return canvas.toDataURL('image/png');
};

export const SatelliteMapModule: React.FC<SatelliteMapModuleProps> = ({
  session,
  onUpdateSession,
  onSelectPreset,
  onOpenLocationModal,
}) => {
  // Active Tile Provider (Defaults to Google Satellite HD)
  const [activeProvider, setActiveProvider] = useState<TileProviderType>('google_satellite');
  const [selectedAnomaly, setSelectedAnomaly] = useState<AnomalyPoint | null>(session.points[0] || null);

  // =========================================================================
  // ARAZİ ÜZERİNDE KARE İÇİNDE TARAMA: SURFER, VOXLER & VOXEL MOTORU
  // =========================================================================
  const [boxSize, setBoxSize] = useState<number>(40); // 10m, 20m, 40m, 80m
  const [subsurfaceEngine, setSubsurfaceEngine] = useState<SubsurfaceEngineType>('surfer_contour');
  const [scanType, setScanType] = useState<'auto' | 'manual'>('auto');

  // Otomatik Tarama States
  const [isScanningBox, setIsScanningBox] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<number>(0);

  // Manuel Tarama States (Kullanıcının tıkladığı veya eklediği noktalar)
  const [manualSamplePoints, setManualSamplePoints] = useState<{
    id: number;
    relX: number; // meters from box SW
    relY: number; // meters from box SW
    depthM: number;
    microTesla: number;
    type: 'gold' | 'lahit' | 'void' | 'tunnel' | 'soil';
    label: string;
  }[]>([
    { id: 1, relX: 14.2, relY: 18.5, depthM: 4.2, microTesla: 33.8, type: 'gold', label: 'Altın Sikke / Küp (+33.8 µT)' },
    { id: 2, relX: 18.2, relY: 14.5, depthM: 5.8, microTesla: 22.4, type: 'lahit', label: 'Taş Lahit Sarkofaj (+22.4 µT)' },
    { id: 3, relX: 26.0, relY: 22.0, depthM: 7.8, microTesla: -23.0, type: 'void', label: 'Oda Mezar Boşluğu (-23.0 µT)' },
    { id: 4, relX: 20.0, relY: 35.0, depthM: 18.5, microTesla: -19.6, type: 'tunnel', label: 'Antik Bağlantı Tüneli (-19.6 µT)' },
  ]);
  const [activeManualPoint, setActiveManualPoint] = useState<typeof manualSamplePoints[0] | null>(manualSamplePoints[0]);

  // Manuel Zoom Slider States (1x to 20x)
  const [manualZoom, setManualZoom] = useState<number>(17);

  // Coordinate Input States
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [customLat, setCustomLat] = useState<string>(session.centerLat.toFixed(5));
  const [customLng, setCustomLng] = useState<string>(session.centerLng.toFixed(5));

  // Validation Result State
  const [coordValidation, setCoordValidation] = useState<{
    isValid: boolean;
    isInTurkey: boolean;
    utmZone: string;
    eastingNorthing: string;
    message: string;
    nearestLabel?: string;
  }>({
    isValid: true,
    isInTurkey: true,
    utmZone: 'UTM Zon 36N',
    eastingNorthing: 'X: 452,320m, Y: 4,216,780m',
    message: 'Geçerli Türkiye Koordinatı (WGS-84)',
    nearestLabel: 'Nevşehir (Kapadokya)',
  });

  const [pinnedTarget, setPinnedTarget] = useState<{
    lat: number;
    lng: number;
    label: string;
  }>({
    lat: session.centerLat,
    lng: session.centerLng,
    label: session.locationName,
  });

  const [navSuccessMessage, setNavSuccessMessage] = useState<string | null>(null);

  // =========================================================================
  // TERMAL TOPRAK ISI ANALİZİ (FLIR / LANDSAT-9 TIRS-2) SİSTEMİ
  // =========================================================================
  const [isThermalOverlayActive, setIsThermalOverlayActive] = useState<boolean>(false);
  const [thermalPalette, setThermalPalette] = useState<ThermalPaletteType>('flir_ironbow');
  const [ambientTempC, setAmbientTempC] = useState<number>(24.5);
  const [thermalDepth, setThermalDepth] = useState<MapPanelDepth>('foreground');

  // =========================================================================
  // GOOGLE EARTH TAM EKRAN ZOOMLAMA SİSTEMİ
  // =========================================================================
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const mapWrapperRef = useRef<HTMLDivElement | null>(null);

  // =========================================================================
  // SOY METAL, ODA MEZAR & TÜNEL AYRIM FİLTRESİ
  // =========================================================================
  const [targetTypeFilter, setTargetTypeFilter] = useState<'all' | 'gold' | 'void' | 'tunnel' | 'lahit'>('all');
  const [nobleMetalCardDepth, setNobleMetalCardDepth] = useState<MapPanelDepth>('foreground');
  const [isSurfer5DActive, setIsSurfer5DActive] = useState<boolean>(false);

  // Leaflet map container refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const targetMarkerRef = useRef<L.Marker | null>(null);
  const scanBoxPolygonRef = useRef<L.Polygon | null>(null);
  const scanBoxOverlayRef = useRef<L.ImageOverlay | null>(null);
  const manualMarkersGroupRef = useRef<L.LayerGroup | null>(null);

  // =========================================================================
  // KATMAN DERİNLİĞİ & ÖN / ARKA PLAN YÖNETİM SİSTEMİ
  // (Renk Ölçeği, Kare Tarama Kontrolü, Konum & Adres, Canlı Analiz)
  // =========================================================================
  const [scanControlDepth, setScanControlDepth] = useState<MapPanelDepth>('foreground');
  const [colorScaleDepth, setColorScaleDepth] = useState<MapPanelDepth>('foreground');
  const [locationCardDepth, setLocationCardDepth] = useState<MapPanelDepth>('foreground');
  const [liveAnalysisDepth, setLiveAnalysisDepth] = useState<MapPanelDepth>('foreground');

  // Fullscreen change listener
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isNowFs = Boolean(document.fullscreenElement);
      setIsFullscreen(isNowFs);
      setTimeout(() => {
        leafletMapRef.current?.invalidateSize();
      }, 150);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      if (mapWrapperRef.current?.requestFullscreen) {
        mapWrapperRef.current.requestFullscreen().catch(() => {
          setIsFullscreen(prev => !prev);
        });
      } else {
        setIsFullscreen(prev => !prev);
      }
    } else {
      document.exitFullscreen().catch(() => {
        setIsFullscreen(false);
      });
    }
  };

  // Mobile check: Default to compact/background layout on narrow screens so map is visible
  useEffect(() => {
    if (window.innerWidth < 768) {
      setColorScaleDepth('minimized');
      setLiveAnalysisDepth('background');
    }
  }, []);

  // Archival photo zoom/pan states (for 'archival_earth')
  const [archivalZoom, setArchivalZoom] = useState<number>(1.3);
  const [archivalPan, setArchivalPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Coordinate Validation
  const validateCoordinates = (latInput: string, lngInput: string) => {
    const cleanLatStr = latInput.replace(',', '.').trim();
    const cleanLngStr = lngInput.replace(',', '.').trim();

    let lat = parseFloat(cleanLatStr);
    let lng = parseFloat(cleanLngStr);

    if (cleanLatStr.includes(' ') || cleanLatStr.includes(',')) {
      const parts = cleanLatStr.split(/[\s,]+/);
      if (parts.length >= 2) {
        lat = parseFloat(parts[0]);
        lng = parseFloat(parts[1]);
      }
    }

    if (isNaN(lat) || isNaN(lng)) {
      setCoordValidation({
        isValid: false,
        isInTurkey: false,
        utmZone: '-',
        eastingNorthing: '-',
        message: 'Lütfen geçerli sayısal kordinat giriniz (örn: 38.37340, 34.73500)',
      });
      return { isValid: false, lat: 0, lng: 0 };
    }

    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setCoordValidation({
        isValid: false,
        isInTurkey: false,
        utmZone: '-',
        eastingNorthing: '-',
        message: 'Kordinat sınırları aşıldı! Enlem: -90..+90, Boylam: -180..+180',
      });
      return { isValid: false, lat, lng };
    }

    const inTurkey = lat >= 35.8 && lat <= 42.2 && lng >= 25.6 && lng <= 44.8;
    const zoneNum = Math.floor((lng + 180) / 6) + 1;
    const utmZone = `UTM Zon ${zoneNum}N`;

    const approxEasting = Math.round(500000 + (lng - (zoneNum * 6 - 183)) * 88000);
    const approxNorthing = Math.round(lat * 110574);
    const eastingNorthing = `X: ${approxEasting.toLocaleString()}m, Y: ${approxNorthing.toLocaleString()}m`;

    let nearest = TURKEY_HOTSPOTS.find(h => Math.hypot(h.lat - lat, h.lng - lng) < 0.6);
    const nearestLabel = nearest ? `${nearest.name} (${nearest.province})` : (inTurkey ? 'Türkiye Arazi Sahası' : 'Küresel Lokasyon');

    setCoordValidation({
      isValid: true,
      isInTurkey: inTurkey,
      utmZone,
      eastingNorthing,
      message: inTurkey ? `✓ Doğrulandı: Türkiye Koordinatı (${utmZone})` : `✓ Doğrulandı: Küresel Koordinat (${utmZone})`,
      nearestLabel,
    });

    return { isValid: true, lat, lng };
  };

  useEffect(() => {
    validateCoordinates(customLat, customLng);
  }, [customLat, customLng]);

  // Leaflet Map Init
  useEffect(() => {
    if (activeProvider === 'archival_earth') return;
    const container = mapContainerRef.current;
    if (!container) return;

    let map = leafletMapRef.current;

    if (!map) {
      map = L.map(container, {
        center: [pinnedTarget.lat, pinnedTarget.lng],
        zoom: manualZoom,
        zoomControl: false,
        attributionControl: false,
      });

      const provider = TILE_PROVIDERS.find(p => p.id === activeProvider) || TILE_PROVIDERS[0];
      const tileLayer = L.tileLayer(provider.url, {
        maxZoom: provider.maxZoom,
        subdomains: ['a', 'b', 'c'],
      }).addTo(map);
      tileLayerRef.current = tileLayer;

      // Group for manual sample markers
      const manualGroup = L.layerGroup().addTo(map);
      manualMarkersGroupRef.current = manualGroup;

      // Crosshair Pin Icon
      const crosshairIcon = L.divIcon({
        className: 'custom-military-reticle',
        html: `
          <div style="position:relative;width:56px;height:56px;display:flex;align-items:center;justify-content:center;">
            <div style="position:absolute;width:56px;height:56px;border-radius:50%;border:2px solid #10b981;animation:ping 1.6s cubic-bezier(0,0,0.2,1) infinite;opacity:0.8;"></div>
            <div style="position:absolute;width:32px;height:32px;border-radius:50%;border:2px solid #38bdf8;background:rgba(16,185,129,0.25);box-shadow:0 0 15px rgba(16,185,129,0.8);"></div>
            <div style="position:absolute;width:50px;height:1.5px;background:#10b981;"></div>
            <div style="position:absolute;height:50px;width:1.5px;background:#10b981;"></div>
            <div style="width:12px;height:12px;border-radius:50%;background:#10b981;border:2px solid #ffffff;box-shadow:0 0 10px #10b981;"></div>
          </div>
        `,
        iconSize: [56, 56],
        iconAnchor: [28, 28],
      });

      const marker = L.marker([pinnedTarget.lat, pinnedTarget.lng], { icon: crosshairIcon }).addTo(map);
      targetMarkerRef.current = marker;

      // Map Move Listeners
      map.on('move', () => {
        const currentZ = map!.getZoom();
        setManualZoom(currentZ);
      });

      map.on('moveend', () => {
        const center = map!.getCenter();
        setCustomLat(center.lat.toFixed(5));
        setCustomLng(center.lng.toFixed(5));
        if (targetMarkerRef.current) {
          targetMarkerRef.current.setLatLng(center);
        }
      });

      // Map Click: If in manual scan mode, add manual sample point!
      map.on('click', (e: L.LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        if (scanType === 'manual') {
          // Calculate relative position inside the square (0..boxSize)
          const centerLat = pinnedTarget.lat;
          const centerLng = pinnedTarget.lng;
          const latMeters = 111320;
          const lngMeters = 111320 * Math.cos((centerLat * Math.PI) / 180);

          const dY = (lat - centerLat) * latMeters + (boxSize / 2);
          const dX = (lng - centerLng) * lngMeters + (boxSize / 2);

          const relX = Number(Math.max(0, Math.min(boxSize, dX)).toFixed(1));
          const relY = Number(Math.max(0, Math.min(boxSize, dY)).toFixed(1));

          // Generate simulated reading based on proximity to center
          const distToLahit = Math.hypot(relX - (boxSize * 0.45), relY - (boxSize * 0.35));
          const distToVoid = Math.hypot(relX - (boxSize * 0.65), relY - (boxSize * 0.55));

          let uT = 1.2;
          let depth = 3.5;
          let pointType: 'gold' | 'lahit' | 'void' | 'tunnel' | 'soil' = 'soil';
          let label = `Zemin Ölçümü (+1.2 µT)`;

          if (distToLahit < 6) {
            uT = Number((22.4 + (Math.random() - 0.5) * 4).toFixed(1));
            depth = 5.8;
            pointType = 'lahit';
            label = `Lahit / Mezar Sarkofajı (+${uT} µT)`;
            audioService.playMetalChirp(92);
          } else if (distToVoid < 7) {
            uT = Number((-23.0 + (Math.random() - 0.5) * 3).toFixed(1));
            depth = 7.8;
            pointType = 'void';
            label = `Oda Mezar / Boşluk (${uT} µT)`;
            audioService.playCavityResonance(8);
          } else {
            audioService.playRadarPing(700);
          }

          const newPt = {
            id: Date.now(),
            relX,
            relY,
            depthM: depth,
            microTesla: uT,
            type: pointType,
            label,
          };

          setManualSamplePoints(prev => [...prev, newPt]);
          setActiveManualPoint(newPt);
        } else {
          // Regular navigation
          setCustomLat(lat.toFixed(5));
          setCustomLng(lng.toFixed(5));
          navigateToCoordinatesDirectly(lat, lng, `Tıklanan Arazi Noktası (${lat.toFixed(5)}°N, ${lng.toFixed(5)}°E)`);
        }
      });

      leafletMapRef.current = map;
    } else {
      setTimeout(() => {
        map?.invalidateSize();
      }, 100);
    }
  }, [activeProvider, scanType, boxSize]);

  // Update In-Box Bounding Polygon & Colorful Surfer/Voxler/Voxel Heatmap Overlay on Map
  useEffect(() => {
    if (!leafletMapRef.current) return;
    const map = leafletMapRef.current;

    const lat = pinnedTarget.lat;
    const lng = pinnedTarget.lng;
    const latMeters = 111320;
    const lngMeters = 111320 * Math.cos((lat * Math.PI) / 180);

    const halfW = (boxSize / 2) / lngMeters;
    const halfH = (boxSize / 2) / latMeters;

    const bounds: [number, number][] = [
      [lat + halfH, lng - halfW],
      [lat + halfH, lng + halfW],
      [lat - halfH, lng + halfW],
      [lat - halfH, lng - halfW],
    ];

    const imageBounds = L.latLngBounds([lat - halfH, lng - halfW], [lat + halfH, lng + halfW]);

    // Generate colorful Surfer/Voxler/Voxel or Thermal FLIR or Surfer 5D IDW Grid Canvas Image Overlay Data URL
    const dataUrl = isSurfer5DActive
      ? gridToBitmapDataUrl(
          interpolateSurferGrid(
            manualSamplePoints.map(p => ({
              latitude: lat - (boxSize / 2 / latMeters) + (p.relY / latMeters),
              longitude: lng - (boxSize / 2 / lngMeters) + (p.relX / lngMeters),
              depthMeters: p.depthM,
              timestamp: Date.now(),
              magneticValue: p.microTesla,
              resistivityValue: 1200
            })),
            lat,
            lng,
            boxSize,
            50,
            50
          ),
          190,
          'surfer_classic'
        )
      : isThermalOverlayActive
      ? generateThermalSoilDataUrl(
          boxSize,
          manualSamplePoints,
          thermalPalette,
          scanProgress,
          isScanningBox,
          ambientTempC,
          pinnedTarget.label,
          lat,
          lng
        )
      : generateSurferHeatmapDataUrl(
          boxSize,
          subsurfaceEngine,
          scanProgress,
          isScanningBox,
          pinnedTarget.label,
          lat,
          lng,
          coordValidation.utmZone
        );

    if (scanBoxOverlayRef.current) {
      scanBoxOverlayRef.current.setBounds(imageBounds);
      scanBoxOverlayRef.current.setUrl(dataUrl);
    } else {
      const overlay = L.imageOverlay(dataUrl, imageBounds, {
        opacity: 0.90,
        interactive: false,
        zIndex: 10,
      }).addTo(map);
      scanBoxOverlayRef.current = overlay;
    }

    const boxColor = isSurfer5DActive ? '#00f0ff' : isThermalOverlayActive ? '#f59e0b' : '#10b981';

    if (scanBoxPolygonRef.current) {
      scanBoxPolygonRef.current.setLatLngs(bounds);
      scanBoxPolygonRef.current.setStyle({ color: boxColor });
    } else {
      const polygon = L.polygon(bounds, {
        color: boxColor,
        weight: 2.5,
        dashArray: '6, 6',
        fillColor: 'transparent',
        fillOpacity: 0,
      }).addTo(map);
      scanBoxPolygonRef.current = polygon;
    }
  }, [
    pinnedTarget,
    boxSize,
    subsurfaceEngine,
    scanProgress,
    isScanningBox,
    coordValidation.utmZone,
    isThermalOverlayActive,
    thermalPalette,
    ambientTempC,
    manualSamplePoints,
    isSurfer5DActive
  ]);

  // Render Manual Sample Markers inside the box
  useEffect(() => {
    if (!leafletMapRef.current || !manualMarkersGroupRef.current) return;
    const group = manualMarkersGroupRef.current;
    group.clearLayers();

    const lat = pinnedTarget.lat;
    const lng = pinnedTarget.lng;
    const latMeters = 111320;
    const lngMeters = 111320 * Math.cos((lat * Math.PI) / 180);

    const filteredPoints = targetTypeFilter === 'all'
      ? manualSamplePoints
      : manualSamplePoints.filter(p => p.type === targetTypeFilter);

    filteredPoints.forEach((pt) => {
      const ptLat = lat - (boxSize / 2 / latMeters) + (pt.relY / latMeters);
      const ptLng = lng - (boxSize / 2 / lngMeters) + (pt.relX / lngMeters);

      const colorMap = {
        gold: '#ef4444',
        lahit: '#f59e0b',
        void: '#06b6d4',
        tunnel: '#8b5cf6',
        soil: '#10b981',
      };

      const markerIcon = L.divIcon({
        className: 'manual-pt-icon',
        html: `
          <div style="background:${colorMap[pt.type]};color:#000;border:1.5px solid #ffffff;border-radius:50%;width:24px;height:24px;display:flex;align-items:center;justify-content:center;font-size:9px;font-family:monospace;font-weight:bold;box-shadow:0 0 10px ${colorMap[pt.type]};cursor:pointer;">
            ${pt.type === 'gold' ? '🟡' : pt.type === 'lahit' ? '🟠' : pt.type === 'void' ? '🔵' : pt.type === 'tunnel' ? '🟣' : '🟢'}
          </div>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const m = L.marker([ptLat, ptLng], { icon: markerIcon }).addTo(group);
      m.on('click', () => {
        setActiveManualPoint(pt);
        if (pt.type === 'gold' || pt.type === 'lahit') audioService.playMetalChirp(95);
        else if (pt.type === 'void') audioService.playCavityResonance(pt.depthM);
        else audioService.playRadarPing(700);
      });
    });
  }, [manualSamplePoints, pinnedTarget, boxSize, targetTypeFilter]);

  // Otomatik Tarama Animasyonu
  useEffect(() => {
    let timer: number;
    if (isScanningBox && scanType === 'auto') {
      timer = window.setInterval(() => {
        setScanProgress((prev) => {
          if (prev >= 100) {
            setIsScanningBox(false);
            audioService.playMetalChirp(98);
            return 100;
          }
          if (prev % 15 === 0) {
            audioService.playRadarPing(700 + prev * 4);
          }
          return prev + 2;
        });
      }, 60);
    }
    return () => clearInterval(timer);
  }, [isScanningBox, scanType]);

  // =========================================================================
  // NET OLARAK KONUM ÜZERİNE GİTME
  // =========================================================================
  const navigateToCoordinatesDirectly = (targetLat: number, targetLng: number, targetName: string) => {
    setCustomLat(targetLat.toFixed(5));
    setCustomLng(targetLng.toFixed(5));

    const newTarget = {
      lat: targetLat,
      lng: targetLng,
      label: targetName,
    };
    setPinnedTarget(newTarget);

    if (leafletMapRef.current) {
      const targetZoom = Math.max(17, manualZoom);
      setManualZoom(targetZoom);
      leafletMapRef.current.flyTo([targetLat, targetLng], targetZoom, {
        animate: true,
        duration: 1.5,
      });

      if (targetMarkerRef.current) {
        targetMarkerRef.current.setLatLng([targetLat, targetLng]);
      }
    }

    onUpdateSession({
      ...session,
      centerLat: targetLat,
      centerLng: targetLng,
      locationName: targetName,
    });

    audioService.playRadarPing(980);
    audioService.playMetalChirp(94);
    setNavSuccessMessage(`HEDEF KİLİTLENDİ VE GİDİLDİ: ${targetName} (${targetLat.toFixed(5)}°N, ${targetLng.toFixed(5)}°E)`);
    setTimeout(() => setNavSuccessMessage(null), 5000);
  };

  const handleApplyCoordinates = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const res = validateCoordinates(customLat, customLng);
    if (res.isValid) {
      const label = coordValidation.nearestLabel || `GPS Hedef (${res.lat.toFixed(5)}°N, ${res.lng.toFixed(5)}°E)`;
      navigateToCoordinatesDirectly(res.lat, res.lng, label);
    }
  };

  const handleManualZoomChange = (newZoom: number) => {
    const clamped = Math.max(1, Math.min(20, Math.round(newZoom)));
    setManualZoom(clamped);

    if (leafletMapRef.current) {
      leafletMapRef.current.setZoom(clamped);
    }
    audioService.playRadarPing(650 + clamped * 18);
  };

  const handleExportSurferCSV = () => {
    const csv = generateSurferGridCSV(session);
    triggerDownload(csv, `Scorpion_Surfer_Grid_${boxSize}m.csv`, 'text/csv');
  };

  const handleExportKML = () => {
    const kml = generateKML(session);
    triggerDownload(kml, `Scorpion_GoogleEarth_${boxSize}m.kmz`, 'application/vnd.google-earth.kmz');
  };

  return (
    <div 
      ref={mapWrapperRef}
      className={`flex flex-col gap-2.5 text-slate-200 font-sans transition-all ${
        isFullscreen ? 'fixed inset-0 z-[100] bg-[#060a12] p-2.5 overflow-y-auto' : 'p-1.5 sm:p-3'
      }`}
    >
      
      {/* Top Map Provider & High-Tech Features Selector Bar */}
      <div className="p-2 sm:p-3 rounded-2xl border border-slate-800 bg-[#080d1a] shadow-2xl font-data">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-800/80">
          <div className="flex items-center gap-2 flex-wrap">
            <Globe className="w-4 h-4 text-emerald-400" />
            <span className="font-tech text-white font-bold text-xs sm:text-sm tracking-wider uppercase">
              ARAZİ ÜZERİNDE KARE İÇİNDE TARAMA (SURFER • VOXLER • VOXEL • FLIR TERMAL)
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950 border border-emerald-600 text-emerald-300 font-mono font-bold">
              ZOOM: {manualZoom}x • {boxSize}m × {boxSize}m
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Quick Zoom Presets */}
            <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-xl border border-slate-800 text-[10px] font-mono">
              <span className="text-slate-400">Zoom:</span>
              {[
                { label: '14x Bölge', z: 14 },
                { label: '17x Arazi', z: 17 },
                { label: '19x Parsel', z: 19 },
                { label: '21x Mikro', z: 21 },
              ].map(pz => (
                <button
                  key={pz.z}
                  onClick={() => handleManualZoomChange(pz.z)}
                  className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                    manualZoom === pz.z
                      ? 'bg-emerald-600 text-white font-bold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {pz.label}
                </button>
              ))}
            </div>

            {/* FLIR Thermal Soil Analysis Toggle Button */}
            <button
              onClick={() => {
                const next = !isThermalOverlayActive;
                setIsThermalOverlayActive(next);
                if (next) setIsSurfer5DActive(false);
                audioService.playRadarPing(next ? 950 : 500);
              }}
              className={`px-3 py-1.5 rounded-xl font-tech font-bold text-xs flex items-center gap-1.5 transition-all shadow-lg cursor-pointer border ${
                isThermalOverlayActive
                  ? 'bg-gradient-to-r from-amber-600 via-orange-600 to-red-600 border-amber-400 text-white ring-2 ring-amber-400/50 shadow-orange-950/80 animate-pulse'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-amber-300'
              }`}
              title="Yeraltı hava boşluklarını (soğuk) ve gömülü soy metalleri (sıcak) tespit eden termal toprak ısı ataleti katmanı"
            >
              <Thermometer className="w-3.5 h-3.5 text-amber-400" />
              <span>{isThermalOverlayActive ? '🌡️ TERMAL TOPRAK AKTİF' : '🌡️ Termal Toprak Analizi'}</span>
            </button>

            {/* Surfer 5D Grid Interpolation Toggle Button */}
            <button
              onClick={() => {
                const next = !isSurfer5DActive;
                setIsSurfer5DActive(next);
                if (next) setIsThermalOverlayActive(false);
                audioService.playRadarPing(next ? 920 : 500);
              }}
              className={`px-3 py-1.5 rounded-xl font-tech font-bold text-xs flex items-center gap-1.5 transition-all shadow-lg cursor-pointer border ${
                isSurfer5DActive
                  ? 'bg-gradient-to-r from-cyan-600 to-teal-600 border-cyan-400 text-white ring-2 ring-cyan-400/50 shadow-cyan-950/80 animate-pulse'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-cyan-300'
              }`}
              title="GeoPoint5D ve SurferGrid enterpolasyon algoritması ile 5D yeraltı grid haritası"
            >
              <Grid className="w-3.5 h-3.5 text-cyan-400" />
              <span>{isSurfer5DActive ? '🗺️ Surfer 5D Grid Aktif' : '🗺️ Surfer 5D Grid'}</span>
            </button>

            {/* Fullscreen Toggle Button */}
            <button
              onClick={toggleFullscreen}
              className={`px-3 py-1.5 rounded-xl font-tech font-bold text-xs flex items-center gap-1.5 transition-all shadow-lg cursor-pointer border ${
                isFullscreen
                  ? 'bg-cyan-700 hover:bg-cyan-600 border-cyan-400 text-white shadow-cyan-950/80'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
              title={isFullscreen ? 'Tam Ekrandan Çık (ESC)' : 'Haritayı Tam Ekrana Al'}
            >
              {isFullscreen ? <Shrink className="w-3.5 h-3.5 text-cyan-300" /> : <Expand className="w-3.5 h-3.5 text-emerald-400" />}
              <span>{isFullscreen ? 'Normal Ekran' : '⛶ Tam Ekran'}</span>
            </button>
          </div>
        </div>

        {/* Thermal Palette Selector Bar when Thermal is active */}
        {isThermalOverlayActive && (
          <div className="mb-2 p-2 rounded-xl bg-gradient-to-r from-[#19100a] via-[#221307] to-[#120904] border border-amber-600/70 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-amber-400 flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-orange-400" />
                FLIR/TIRS-2 Termal Renk Paleti:
              </span>
              <div className="flex items-center gap-1">
                {[
                  { id: 'flir_ironbow', label: 'FLIR Ironbow (Önerilen)' },
                  { id: 'flir_rainbow', label: 'Rainbow Spektrum' },
                  { id: 'white_hot', label: 'White-Hot (Askeri)' },
                  { id: 'black_hot', label: 'Black-Hot' },
                ].map(p => (
                  <button
                    key={p.id}
                    onClick={() => {
                      setThermalPalette(p.id as ThermalPaletteType);
                      audioService.playRadarPing(800);
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono transition-all cursor-pointer ${
                      thermalPalette === p.id
                        ? 'bg-amber-500 text-black font-bold shadow'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-mono text-slate-300">
              <span>Ortam: <strong className="text-white">{ambientTempC.toFixed(1)}°C</strong></span>
              <span>•</span>
              <span className="text-blue-400 font-bold">Boşluk / Oda: ~19°C (Mavi/Mor)</span>
              <span>•</span>
              <span className="text-amber-400 font-bold">Soy Metal / Lahit: ~32°C (Sarı/Beyaz)</span>
            </div>
          </div>
        )}

        {/* Soy Metal & Anatolia Historical Presets Quick Bar */}
        <div className="mb-2 p-1.5 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-wrap items-center justify-between gap-1.5 text-xs">
          <div className="flex items-center gap-1 text-[11px] text-amber-400 font-bold">
            <span>📍 Hızlı Arkeolojik Soy Metal &amp; Boşluk Konumları:</span>
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            {[
              { name: 'Saratlı Kırkgöz Yeraltı Şehri', lat: 38.4892, lng: 34.2215, desc: 'Oda Mezar & Tünel Katmanı' },
              { name: 'Ihlara Vadisi Kaya Mezarları', lat: 38.2536, lng: 34.3018, desc: 'Kaya Oyma Kripta' },
              { name: 'Derinkuyu Yeraltı Şehri', lat: 38.3739, lng: 34.7347, desc: '7 Katlı Dehliz & Soy Metal' },
              { name: 'Güzelyurt Manastır Vadisi', lat: 38.2764, lng: 34.3732, desc: 'Taş Lahit & Mahzen' },
            ].map(spot => (
              <button
                key={spot.name}
                onClick={() => {
                  setCustomLat(spot.lat.toFixed(5));
                  setCustomLng(spot.lng.toFixed(5));
                  navigateToCoordinatesDirectly(spot.lat, spot.lng, `${spot.name} (${spot.desc})`);
                }}
                className="px-2 py-0.5 rounded bg-slate-900 hover:bg-emerald-950 border border-slate-700 hover:border-emerald-500 text-slate-300 hover:text-emerald-300 text-[10px] font-mono transition-all cursor-pointer"
                title={`${spot.name} • ${spot.lat}°N, ${spot.lng}°E`}
              >
                📍 {spot.name.split(' ')[0]} {spot.name.split(' ')[1]}
              </button>
            ))}
          </div>
        </div>

        {/* Tile Provider Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {TILE_PROVIDERS.map((provider) => {
            const isSelected = activeProvider === provider.id;
            return (
              <button
                key={provider.id}
                onClick={() => {
                  setActiveProvider(provider.id);
                  audioService.playRadarPing(700);
                }}
                className={`p-2 rounded-xl text-left border transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'bg-gradient-to-br from-emerald-950 via-slate-900 to-cyan-950 border-emerald-400 text-white shadow-xl shadow-emerald-950/60 ring-1 ring-emerald-400/50'
                    : 'bg-slate-900/70 border-slate-800 hover:border-slate-700 text-slate-400'
                }`}
              >
                <div>
                  <div className="font-tech font-bold text-[11px] sm:text-xs text-white truncate">{provider.title}</div>
                  <div className="text-[9px] text-emerald-400 font-mono truncate">{provider.badge}</div>
                </div>
                <div className="text-[8px] text-slate-500 font-mono mt-1">Maks: {provider.maxZoom}x</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* KATMAN DERİNLİĞİ, ÖN / ARKA PLAN & KONUM OLUŞTURMA YÖNETİM BARI           */}
      {/* ========================================================================= */}
      <div className="px-3 py-2 rounded-xl border border-emerald-900/60 bg-gradient-to-r from-[#091522] via-[#091b29] to-[#07131e] shadow-xl flex flex-wrap items-center justify-between gap-2.5 font-data text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-emerald-400 font-bold font-tech uppercase tracking-wide">
            <Layers className="w-4 h-4 text-emerald-400" />
            <span>KATMAN DERİNLİĞİ &amp; ÖN / ARKA PLAN:</span>
          </div>

          {/* Master Quick Depth Presets */}
          <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-800 flex-wrap">
            <button
              onClick={() => {
                setScanControlDepth('background');
                setColorScaleDepth('background');
                setLocationCardDepth('background');
                setLiveAnalysisDepth('background');
                audioService.playRadarPing(850);
              }}
              className="px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold shadow-md shadow-emerald-950/60 transition-all cursor-pointer"
              title="Tüm panelleri arka plana alarak Google Earth haritasını ve renkli kare tarama alanını tam netlikte gösterir"
            >
              <Eye className="w-3.5 h-3.5 text-emerald-200" />
              <span>👑 Harita Önde (Tüm Paneller Arkada)</span>
            </button>

            <button
              onClick={() => {
                setScanControlDepth('foreground');
                setColorScaleDepth('foreground');
                setLocationCardDepth('foreground');
                setLiveAnalysisDepth('foreground');
                audioService.playRadarPing(800);
              }}
              className="px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-600/40 transition-all cursor-pointer"
              title="Tüm analiz panellerini en ön plana al"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>✨ Tümünü Öne Al</span>
            </button>
          </div>
        </div>

        {/* Panel Depth Selectors & Konum Oluştur Button */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Renk Skalası Depth Toggle */}
          <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[11px]">
            <span className="text-amber-400 font-medium">🎨 Skala:</span>
            <button
              onClick={() => {
                setColorScaleDepth(colorScaleDepth === 'foreground' ? 'background' : 'foreground');
                audioService.playRadarPing(720);
              }}
              className={`px-1.5 py-0.5 rounded font-mono font-bold text-[10px] transition-colors cursor-pointer ${
                colorScaleDepth === 'foreground'
                  ? 'bg-amber-500 text-black'
                  : colorScaleDepth === 'background'
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-slate-900 text-slate-500'
              }`}
            >
              {colorScaleDepth === 'foreground' ? '🔼 Önde' : colorScaleDepth === 'background' ? '🔽 Arkada' : '➖ Gizli'}
            </button>
          </div>

          {/* Kare Tarama Depth Toggle */}
          <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[11px]">
            <span className="text-emerald-400 font-medium">📋 Kare Kontrol:</span>
            <button
              onClick={() => {
                setScanControlDepth(scanControlDepth === 'foreground' ? 'background' : 'foreground');
                audioService.playRadarPing(700);
              }}
              className={`px-1.5 py-0.5 rounded font-mono font-bold text-[10px] transition-colors cursor-pointer ${
                scanControlDepth === 'foreground'
                  ? 'bg-emerald-500 text-black'
                  : scanControlDepth === 'background'
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-slate-900 text-slate-500'
              }`}
            >
              {scanControlDepth === 'foreground' ? '🔼 Önde' : scanControlDepth === 'background' ? '🔽 Arkada' : '➖ Gizli'}
            </button>
          </div>

          {/* Konum & Adres Depth Toggle */}
          <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[11px]">
            <span className="text-cyan-400 font-medium">📍 Konum/Adres:</span>
            <button
              onClick={() => {
                setLocationCardDepth(locationCardDepth === 'foreground' ? 'background' : 'foreground');
                audioService.playRadarPing(740);
              }}
              className={`px-1.5 py-0.5 rounded font-mono font-bold text-[10px] transition-colors cursor-pointer ${
                locationCardDepth === 'foreground'
                  ? 'bg-cyan-500 text-black'
                  : locationCardDepth === 'background'
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-slate-900 text-slate-500'
              }`}
            >
              {locationCardDepth === 'foreground' ? '🔼 Önde' : locationCardDepth === 'background' ? '🔽 Arkada' : '➖ Gizli'}
            </button>
          </div>

          {/* Konum & Kordinat Oluşturma Modal Butonu */}
          {onOpenLocationModal && (
            <button
              onClick={onOpenLocationModal}
              className="px-3 py-1 rounded-lg bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-tech font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-950/60 border border-emerald-400/40 cursor-pointer"
              title="Konum ve Kordinat Oluşturma / Değiştirme ve Yer İmi Kaydetme"
            >
              <MapPin className="w-3.5 h-3.5 text-white" />
              <span>📍 Konum &amp; Adres Oluştur</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Layout: Left Tools (Kare Tarama Kontrolü) + Center Map Viewport */}
      <div className="flex flex-col lg:flex-row gap-3">
        {/* Left Column Controls */}
        <div className="w-full lg:w-80 flex-shrink-0 flex flex-col gap-3 font-data text-xs">

          {/* ========================================================================= */}
          {/* SOY METAL & BOŞLUK HEDEF AYRIM SİSTEMİ KARTI                              */}
          {/* ========================================================================= */}
          {nobleMetalCardDepth === 'minimized' ? (
            <button
              onClick={() => {
                setNobleMetalCardDepth('foreground');
                audioService.playRadarPing(850);
              }}
              className="py-2 px-3 rounded-xl bg-[#140e06] border-2 border-amber-500/80 text-amber-300 font-tech font-bold text-xs flex items-center justify-between shadow-xl cursor-pointer hover:bg-amber-950/60"
            >
              <div className="flex items-center gap-2">
                <span className="text-base">🟡</span>
                <span>Soy Metal &amp; Hedef Ayrımı</span>
              </div>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-900/60 text-amber-200">Aç ▾</span>
            </button>
          ) : (
            <div className={`bg-[#0d101a] border-2 rounded-xl p-3 shadow-2xl space-y-2.5 transition-all duration-300 ${
              nobleMetalCardDepth === 'foreground'
                ? 'border-amber-500/80 opacity-100 shadow-amber-950/50'
                : 'border-slate-800 opacity-30 hover:opacity-95'
            }`}>
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
                <div className="flex items-center gap-1.5">
                  <span className="text-amber-400 font-bold text-sm">⚡</span>
                  <span className="font-tech text-amber-400 font-bold tracking-wider uppercase text-xs">
                    SOY METAL &amp; HEDEF AYRIMI
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      setNobleMetalCardDepth(nobleMetalCardDepth === 'foreground' ? 'background' : 'foreground');
                      audioService.playRadarPing(700);
                    }}
                    className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
                  >
                    {nobleMetalCardDepth === 'foreground' ? '🔽 Arkaya' : '🔼 Öne'}
                  </button>
                  <button
                    onClick={() => {
                      setNobleMetalCardDepth('minimized');
                      audioService.playRadarPing(600);
                    }}
                    className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                  >
                    <Minimize2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap gap-1">
                {[
                  { id: 'all', label: 'Tümü' },
                  { id: 'gold', label: '🟡 Soy Metal' },
                  { id: 'lahit', label: '🟠 Lahit' },
                  { id: 'void', label: '🔵 Oda Mezar' },
                  { id: 'tunnel', label: '🟣 Tünel' },
                ].map(f => (
                  <button
                    key={f.id}
                    onClick={() => {
                      setTargetTypeFilter(f.id as any);
                      audioService.playRadarPing(750);
                    }}
                    className={`px-2 py-1 rounded text-[10px] font-mono transition-all cursor-pointer ${
                      targetTypeFilter === f.id
                        ? 'bg-amber-500 text-black font-bold shadow'
                        : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Selected Target Deep Reading */}
              {activeManualPoint ? (
                <div className="p-2.5 rounded-lg bg-slate-950/90 border border-amber-900/40 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white flex items-center gap-1">
                      {activeManualPoint.type === 'gold' ? '🟡 SOY METAL (ALTIN / ELEKTRÜM)' :
                       activeManualPoint.type === 'lahit' ? '🟠 LAHİT & MEZAR TAŞI' :
                       activeManualPoint.type === 'void' ? '🔵 ODA MEZAR HAVA BOŞLUĞU' :
                       activeManualPoint.type === 'tunnel' ? '🟣 ANTİK DEHLİZ TÜNELİ' : '🟢 ZEMİN REFERANSI'}
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400 font-bold">
                      {activeManualPoint.microTesla > 0 ? `+${activeManualPoint.microTesla}` : activeManualPoint.microTesla} µT
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1 text-[10px] font-mono text-slate-300">
                    <div>Derinlik: <strong className="text-white">{activeManualPoint.depthM}m</strong></div>
                    <div>Faz Açısı: <strong className="text-amber-400">{activeManualPoint.type === 'gold' ? '84.5°' : activeManualPoint.type === 'lahit' ? '68.0°' : '12.0°'}</strong></div>
                    <div>İletkenlik: <strong className="text-cyan-400">{activeManualPoint.type === 'gold' ? '%98.4 (Saf)' : activeManualPoint.type === 'lahit' ? '%72.0' : '%14.0'}</strong></div>
                    <div>Termal Isı: <strong className="text-orange-400">{activeManualPoint.type === 'gold' ? '+7.4°C' : activeManualPoint.type === 'void' ? '-5.6°C' : '+0.8°C'}</strong></div>
                  </div>

                  <div className="pt-1 flex items-center justify-between gap-1 border-t border-slate-800/80">
                    <button
                      onClick={() => {
                        if (activeManualPoint.type === 'gold' || activeManualPoint.type === 'lahit') {
                          audioService.playMetalChirp(100);
                        } else if (activeManualPoint.type === 'void') {
                          audioService.playCavityResonance(activeManualPoint.depthM);
                        } else {
                          audioService.playRadarPing(800);
                        }
                      }}
                      className="px-2 py-1 rounded bg-amber-950/80 hover:bg-amber-900 border border-amber-600/70 text-amber-200 text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <span>🔊 Rezonans Sesi</span>
                    </button>

                    <span className="text-[10px] text-slate-400">
                      Kare İçi: X:{activeManualPoint.relX}m, Y:{activeManualPoint.relY}m
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-[10px] text-slate-400 italic">
                  Harita üzerindeki kare içi noktalardan birine tıklayarak soy metal veya boşluk ayrımını inceleyebilirsiniz.
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* ARAZİ ÜZERİNDE KARE İÇİNDE TARAMA KONTROL KARTI (SURFER / VOXLER / VOXEL)  */}
          {/* ========================================================================= */}
          {scanControlDepth === 'minimized' ? (
            <button
              onClick={() => {
                setScanControlDepth('foreground');
                audioService.playRadarPing(800);
              }}
              className="py-2 px-3 rounded-xl bg-[#0b121e] border-2 border-emerald-600/80 text-emerald-300 font-tech font-bold text-xs flex items-center justify-between shadow-xl cursor-pointer hover:bg-emerald-950/60"
            >
              <div className="flex items-center gap-2">
                <Square className="w-4 h-4 text-emerald-400" />
                <span>Kare Tarama Kontrolü ({boxSize}m × {boxSize}m)</span>
              </div>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-900/60 text-emerald-200">Aç ▾</span>
            </button>
          ) : (
            <div className={`bg-[#0b121e] border-2 rounded-xl p-3 shadow-2xl space-y-3 transition-all duration-300 ${
              scanControlDepth === 'foreground'
                ? 'border-emerald-600/80 opacity-100 shadow-emerald-950/60'
                : 'border-slate-800 opacity-30 hover:opacity-95'
            }`}>
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
                <div className="flex items-center gap-1.5">
                  <Square className="w-4 h-4 text-emerald-400" />
                  <span className="font-tech text-emerald-400 font-bold tracking-wider uppercase text-xs">
                    Kare Tarama Kontrolü
                  </span>
                  <span className={`text-[8px] px-1 py-0.2 rounded font-mono font-bold ${
                    scanControlDepth === 'foreground' ? 'bg-emerald-950 text-emerald-300 border border-emerald-600' : 'bg-slate-800 text-slate-400'
                  }`}>
                    {scanControlDepth === 'foreground' ? 'ÖN PLAN' : 'ARKA PLAN'}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950 border border-emerald-500 text-emerald-300 font-mono font-bold">
                    {boxSize}m × {boxSize}m
                  </span>
                  {scanControlDepth === 'foreground' ? (
                    <button
                      onClick={() => {
                        setScanControlDepth('background');
                        audioService.playRadarPing(650);
                      }}
                      className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                      title="Arka Plana Al"
                    >
                      <span>🔽 Arkaya Al</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setScanControlDepth('foreground');
                        audioService.playRadarPing(850);
                      }}
                      className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500 hover:bg-emerald-400 text-black border border-emerald-400 shadow transition-colors cursor-pointer"
                      title="Ön Plana Al"
                    >
                      <span>🔼 Öne Al</span>
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setScanControlDepth('minimized');
                      audioService.playRadarPing(600);
                    }}
                    className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                    title="Küçült"
                  >
                    <Minimize2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>

              {/* Square Dimension Selector (10m, 20m, 40m, 80m) */}
              <div>
                <div className="text-[10px] text-slate-400 mb-1 font-semibold">Kare Tarama Boyutu:</div>
                <div className="grid grid-cols-4 gap-1">
                  {[10, 20, 40, 80].map((sz) => (
                    <button
                      key={sz}
                      onClick={() => {
                        setBoxSize(sz);
                        audioService.playRadarPing(750);
                      }}
                      className={`py-1 rounded text-center text-xs font-mono font-bold border transition-all cursor-pointer ${
                        boxSize === sz
                          ? 'bg-emerald-600 border-emerald-400 text-white shadow-md'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {sz}m
                    </button>
                  ))}
                </div>
              </div>

              {/* Subsurface Engine Mode: SURFER / VOXLER / VOXEL */}
              <div>
                <div className="text-[10px] text-slate-400 mb-1 font-semibold">Tarayıcı Analiz Modeli:</div>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { id: 'surfer_contour', label: 'SURFER', desc: '2D/3D Kontur' },
                    { id: 'voxler_volume', label: 'VOXLER', desc: 'Stratigrafi' },
                    { id: 'voxel_3d', label: 'VOXEL', desc: '3B Hücre' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setSubsurfaceEngine(item.id as SubsurfaceEngineType);
                        audioService.playRadarPing(800);
                      }}
                      className={`p-1.5 rounded text-left border transition-all cursor-pointer ${
                        subsurfaceEngine === item.id
                          ? 'bg-cyan-950 border-cyan-400 text-cyan-200 shadow-md font-bold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <div className="text-[11px] font-tech">{item.label}</div>
                      <div className="text-[8px] font-mono opacity-75">{item.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Tarama Şekli: OTOMATİK vs MANUEL */}
              <div>
                <div className="text-[10px] text-slate-400 mb-1 font-semibold">Tarama Yöntemi:</div>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800">
                  <button
                    onClick={() => {
                      setScanType('auto');
                      audioService.playRadarPing(850);
                    }}
                    className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      scanType === 'auto'
                        ? 'bg-emerald-600 text-white font-bold shadow-md'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>OTOMATİK</span>
                  </button>

                  <button
                    onClick={() => {
                      setScanType('manual');
                      audioService.playRadarPing(850);
                    }}
                    className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      scanType === 'manual'
                        ? 'bg-amber-600 text-white font-bold shadow-md'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>MANUEL</span>
                  </button>
                </div>
              </div>

              {/* OTOMATİK TARAMA AKSİYONU */}
              {scanType === 'auto' ? (
                <div className="space-y-2 pt-1 border-t border-slate-800">
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Otomatik Radar İlerlemesi:</span>
                    <span className="text-emerald-400 font-mono font-bold">%{scanProgress}</span>
                  </div>
                  <div className="w-full bg-slate-950 h-2 rounded overflow-hidden border border-slate-800">
                    <div 
                      className="h-full bg-gradient-to-r from-emerald-500 via-amber-400 to-cyan-400 transition-all duration-100"
                      style={{ width: `${scanProgress}%` }}
                    />
                  </div>

                  <button
                    onClick={isScanningBox ? () => setIsScanningBox(false) : () => {
                      setScanProgress(0);
                      setIsScanningBox(true);
                      audioService.playRadarPing(880);
                    }}
                    className={`w-full py-2.5 rounded-xl font-tech font-bold text-xs flex items-center justify-center gap-2 shadow-xl transition-all border cursor-pointer ${
                      isScanningBox
                        ? 'bg-red-950 border-red-500 text-red-200 animate-pulse'
                        : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border-emerald-400/50 shadow-emerald-950/80'
                    }`}
                  >
                    {isScanningBox ? (
                      <>
                        <Square className="w-4 h-4 text-white" />
                        <span>OTOMATİK TARAMAYI DURDUR</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 text-white" />
                        <span>OTOMATİK KARE TARAMAYI BAŞLAT</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                /* MANUEL TARAMA AKSİYONU */
                <div className="space-y-2 pt-1 border-t border-slate-800">
                  <div className="p-2 rounded-lg bg-amber-950/40 border border-amber-600/60 text-[10px] text-amber-300">
                    👆 Harita üzerinde kare içine tıklayarak nokta nokta ölçüm alın veya aşağıdaki butonla numune ekleyin.
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        const newPt = {
                          id: Date.now(),
                          relX: Number((Math.random() * boxSize).toFixed(1)),
                          relY: Number((Math.random() * boxSize).toFixed(1)),
                          depthM: Number((3.5 + Math.random() * 8).toFixed(1)),
                          microTesla: Number((Math.random() > 0.5 ? 24.5 : -19.2).toFixed(1)),
                          type: (Math.random() > 0.5 ? 'lahit' : 'void') as 'lahit' | 'void',
                          label: `Manuel Numune (+24.5 µT)`,
                        };
                        setManualSamplePoints(prev => [...prev, newPt]);
                        setActiveManualPoint(newPt);
                        audioService.playMetalChirp(92);
                      }}
                      className="flex-1 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-tech font-bold text-xs flex items-center justify-center gap-1.5 shadow cursor-pointer"
                    >
                      <span>+ Manuel Ölçüm Ekle</span>
                    </button>

                    <button
                      onClick={() => {
                        setManualSamplePoints([]);
                        setActiveManualPoint(null);
                        audioService.playRadarPing(600);
                      }}
                      className="px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-white cursor-pointer"
                      title="Ölçümleri Temizle"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Active Manual Point Readout */}
                  {activeManualPoint && (
                    <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-[10px] space-y-0.5">
                      <div className="text-white font-bold">{activeManualPoint.label}</div>
                      <div className="flex justify-between text-slate-400 font-mono">
                        <span>Kare İçi Konum:</span>
                        <span className="text-cyan-400">X:{activeManualPoint.relX}m, Y:{activeManualPoint.relY}m</span>
                      </div>
                      <div className="flex justify-between text-slate-400 font-mono">
                        <span>Derinlik / Manyetik:</span>
                        <span className="text-emerald-400 font-bold">{activeManualPoint.depthM}m • {activeManualPoint.microTesla} µT</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Dışa Aktar: Surfer CSV, Voxler, KMZ */}
              <div className="pt-2 border-t border-slate-800 flex items-center gap-1.5">
                <button
                  onClick={handleExportSurferCSV}
                  className="flex-1 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white text-[10px] font-mono flex items-center justify-center gap-1 cursor-pointer"
                  title="Surfer Grid CSV İndir"
                >
                  <Download className="w-3 h-3 text-cyan-400" />
                  <span>Surfer CSV</span>
                </button>

                <button
                  onClick={handleExportKML}
                  className="flex-1 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white text-[10px] font-mono flex items-center justify-center gap-1 cursor-pointer"
                  title="Google Earth KMZ İndir"
                >
                  <Download className="w-3 h-3 text-emerald-400" />
                  <span>Earth KMZ</span>
                </button>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* KORDİNAT GİRİŞİ & DOĞRULAMA KARTI                                         */}
          {/* ========================================================================= */}
          {locationCardDepth === 'minimized' ? (
            <button
              onClick={() => {
                setLocationCardDepth('foreground');
                audioService.playRadarPing(800);
              }}
              className="py-2 px-3 rounded-xl bg-[#0b121e] border border-cyan-800 text-cyan-300 font-tech font-bold text-xs flex items-center justify-between shadow-xl cursor-pointer hover:bg-cyan-950/60"
            >
              <div className="flex items-center gap-2">
                <Navigation className="w-4 h-4 text-cyan-400" />
                <span>Arazi Kordinatı &amp; Konum</span>
              </div>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-cyan-900/60 text-cyan-200">Aç ▾</span>
            </button>
          ) : (
            <div className={`bg-[#0b121e] border rounded-xl p-3 shadow-xl space-y-2 transition-all duration-300 ${
              locationCardDepth === 'foreground'
                ? 'border-cyan-800 opacity-100 shadow-cyan-950/50'
                : 'border-slate-800 opacity-30 hover:opacity-95'
            }`}>
              <div className="flex items-center justify-between pb-1 border-b border-slate-800">
                <div className="flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="font-tech text-white font-bold text-xs uppercase">
                    Arazi Kordinatı &amp; Konum
                  </span>
                  <span className={`text-[8px] px-1 py-0.2 rounded font-mono font-bold ${
                    locationCardDepth === 'foreground' ? 'bg-cyan-950 text-cyan-300 border border-cyan-600' : 'bg-slate-800 text-slate-400'
                  }`}>
                    {locationCardDepth === 'foreground' ? 'ÖN PLAN' : 'ARKA PLAN'}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {locationCardDepth === 'foreground' ? (
                    <button
                      onClick={() => {
                        setLocationCardDepth('background');
                        audioService.playRadarPing(650);
                      }}
                      className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                      title="Arka Plana Al"
                    >
                      <span>🔽 Arkaya Al</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setLocationCardDepth('foreground');
                        audioService.playRadarPing(850);
                      }}
                      className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-cyan-500 hover:bg-cyan-400 text-black border border-cyan-400 shadow transition-colors cursor-pointer"
                      title="Ön Plana Al"
                    >
                      <span>🔼 Öne Al</span>
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setLocationCardDepth('minimized');
                      audioService.playRadarPing(600);
                    }}
                    className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                    title="Küçült"
                  >
                    <Minimize2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>

              <form onSubmit={handleApplyCoordinates} className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={customLat}
                    onChange={(e) => setCustomLat(e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100 text-xs font-mono focus:border-emerald-500 focus:outline-none"
                    placeholder="Enlem"
                  />
                  <input
                    type="text"
                    value={customLng}
                    onChange={(e) => setCustomLng(e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100 text-xs font-mono focus:border-emerald-500 focus:outline-none"
                    placeholder="Boylam"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-tech font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5 text-white" />
                  <span>Kordinata Git &amp; Kareyi Taşı</span>
                </button>
              </form>

              {onOpenLocationModal && (
                <button
                  type="button"
                  onClick={onOpenLocationModal}
                  className="w-full py-1.5 rounded-lg bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-600/60 text-cyan-200 font-tech font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                  title="Gelişmiş Adres / Kordinat Doğrulama ve Oluşturma Sistemi"
                >
                  <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                  <span>📍 Konum / Adres Oluşturma Sistemi</span>
                </button>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* MANUEL HARİTA ZOOM KONTROLÜ (1x - 20x)                                    */}
          {/* ========================================================================= */}
          <div className="bg-[#0b121e] border border-cyan-900/60 rounded-xl p-3 shadow-xl space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-tech text-cyan-400 font-bold uppercase flex items-center gap-1">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Manuel Harita Zoom:
              </span>
              <span className="text-cyan-300 font-mono font-bold bg-cyan-950 px-2 py-0.5 rounded border border-cyan-700">
                {manualZoom}x
              </span>
            </div>

            <input
              type="range"
              min="1"
              max="20"
              step="1"
              value={manualZoom}
              onChange={(e) => handleManualZoomChange(parseInt(e.target.value))}
              className="w-full accent-cyan-400 bg-slate-950 rounded cursor-pointer h-2"
            />

            <div className="grid grid-cols-2 gap-1.5 text-[9px] font-mono">
              <button
                onClick={() => handleManualZoomChange(manualZoom + 1)}
                className="py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center gap-1"
              >
                <ZoomIn className="w-3 h-3 text-emerald-400" />
                <span>Yakınlaş (+)</span>
              </button>
              <button
                onClick={() => handleManualZoomChange(manualZoom - 1)}
                className="py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center gap-1"
              >
                <ZoomOut className="w-3 h-3 text-emerald-400" />
                <span>Uzaklaş (-)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Central Map Viewport with In-Box Surfer/Voxler/Voxel Overlays */}
        <div className="flex-1 flex flex-col gap-2 min-w-0">
          <div className="relative rounded-2xl border-2 border-slate-700/80 bg-[#060a12] overflow-hidden shadow-2xl h-[560px] sm:h-[650px] select-none">
            
            {/* The Real Interactive Leaflet Satellite Map Container */}
            {activeProvider !== 'archival_earth' ? (
              <div 
                ref={mapContainerRef} 
                className="w-full h-full z-0 cursor-crosshair" 
              />
            ) : (
              /* Archival photo mode */
              <div 
                className="w-full h-full cursor-grab active:cursor-grabbing overflow-hidden relative flex items-center justify-center bg-black"
              >
                <div 
                  className="w-full h-full transition-transform duration-100 origin-center flex items-center justify-center relative"
                  style={{
                    transform: `translate(${archivalPan.x}px, ${archivalPan.y}px) scale(${archivalZoom})`,
                  }}
                >
                  <img
                    src="/assets/aistudio/Screenshot_2026-11-09-11-17-05-543_com.google.earth_02ccd129.jpg"
                    alt="Google Earth Settlement"
                    className="w-full h-full object-cover min-w-full min-h-full max-w-none pointer-events-none"
                    draggable={false}
                  />

                  {/* Pulsing Target Pin */}
                  <div className="absolute pointer-events-none z-10 flex items-center justify-center">
                    <div className="w-20 h-20 rounded-full border border-emerald-400/80 animate-ping" />
                    <div className="absolute w-12 h-12 rounded-full border-2 border-emerald-400 flex items-center justify-center bg-emerald-950/40 shadow-[0_0_20px_#10b981]">
                      <div className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse" />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* In-Box Surfer / Voxler / Voxel HUD Top Right Floating Card */}
            {liveAnalysisDepth === 'minimized' ? (
              <button
                onClick={() => {
                  setLiveAnalysisDepth('foreground');
                  audioService.playRadarPing(800);
                }}
                className="absolute top-3 right-3 z-30 px-3 py-1.5 rounded-xl bg-[#090f1d]/95 border border-emerald-500/80 text-emerald-300 text-xs font-semibold shadow-2xl backdrop-blur flex items-center gap-2 cursor-pointer hover:bg-emerald-950/80"
              >
                <Square className="w-3.5 h-3.5 text-emerald-400" />
                <span>🎯 Kare Analiz: {boxSize}m</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-900/60 text-emerald-200">Aç ▾</span>
              </button>
            ) : (
              <div 
                className={`absolute top-3 right-3 flex flex-col items-end gap-2 font-data transition-all duration-300 ${
                  liveAnalysisDepth === 'foreground'
                    ? 'z-30 opacity-100'
                    : 'z-10 opacity-30 hover:opacity-95'
                }`}
              >
                <div className="px-3 py-2 rounded-xl bg-[#090f1d]/95 border border-emerald-600/80 shadow-2xl backdrop-blur text-xs flex flex-col gap-1 max-w-xs">
                  <div className="flex items-center justify-between gap-3 pb-1 border-b border-slate-800">
                    <div className="flex items-center gap-1.5">
                      <Square className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="font-tech text-white font-bold uppercase">
                        KARE ALAN: {boxSize}m × {boxSize}m
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-950 border border-emerald-500 text-emerald-300 font-mono font-bold">
                        {subsurfaceEngine.toUpperCase()}
                      </span>
                      {liveAnalysisDepth === 'foreground' ? (
                        <button
                          onClick={() => {
                            setLiveAnalysisDepth('background');
                            audioService.playRadarPing(650);
                          }}
                          className="px-1 py-0.5 rounded text-[8px] bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
                          title="Arka Plana Al"
                        >
                          Arkaya
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setLiveAnalysisDepth('foreground');
                            audioService.playRadarPing(850);
                          }}
                          className="px-1 py-0.5 rounded text-[8px] bg-emerald-500 text-black font-bold border border-emerald-400 cursor-pointer"
                          title="Ön Plana Al"
                        >
                          Öne
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setLiveAnalysisDepth('minimized');
                          audioService.playRadarPing(600);
                        }}
                        className="p-0.5 text-slate-400 hover:text-white rounded"
                        title="Küçült"
                      >
                        <Minimize2 className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>

                  <div className="text-[10px] text-slate-300 space-y-0.5">
                    <div className="flex justify-between"><span className="text-slate-400">Mod:</span> <span className="text-cyan-300 font-semibold">{scanType === 'auto' ? 'Otomatik Radar Taraması' : 'Manuel Numune Noktaları'}</span></div>
                    <div className="flex justify-between"><span className="text-slate-400">Numuneler:</span> <span className="text-emerald-300 font-mono font-bold">{manualSamplePoints.length} Nokta Kayıtlı</span></div>
                    <div className="flex justify-between"><span className="text-slate-400">Lahit/Metal:</span> <span className="text-amber-400 font-mono font-bold">-5.8m (+22.4 µT)</span></div>
                    <div className="flex justify-between"><span className="text-slate-400">Oda Boşluğu:</span> <span className="text-blue-400 font-mono font-bold">-7.8m (-23.0 µT)</span></div>
                  </div>

                  {isScanningBox && (
                    <div className="pt-1 flex items-center gap-2 text-emerald-400 font-mono text-[10px] animate-pulse">
                      <Activity className="w-3 h-3" />
                      <span>Radar Işını Taranıyor: %{scanProgress}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* NET RENK SKALASI (COLOR SCALE) FLOATING CARD ON MAP             */}
            {/* With Ön Plana Al / Arka Plana Al / Küçült Controls             */}
            {/* ============================================================== */}
            {colorScaleDepth === 'minimized' ? (
              <button
                onClick={() => {
                  setColorScaleDepth('foreground');
                  audioService.playRadarPing(800);
                }}
                className="absolute top-36 right-3 z-30 px-3 py-1.5 rounded-xl bg-[#080e1b]/95 border border-amber-500/80 text-amber-300 text-xs font-semibold shadow-2xl backdrop-blur-md flex items-center gap-2 hover:bg-amber-950/80 transition-all cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5 text-amber-400" />
                <span>🎨 Renk Skalası</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-900/60 text-amber-200">Aç ▾</span>
              </button>
            ) : (
              <div 
                className={`absolute top-36 right-3 p-2.5 sm:p-3 rounded-xl border font-data text-xs flex flex-col items-center transition-all duration-300 ${
                  colorScaleDepth === 'foreground'
                    ? 'z-30 bg-[#080e1b]/95 border-amber-500/80 shadow-2xl shadow-amber-950/50 backdrop-blur-md opacity-100 ring-1 ring-amber-500/30'
                    : 'z-10 bg-[#080e1b]/35 border-slate-700/50 shadow-sm backdrop-blur-[2px] opacity-25 hover:opacity-95'
                }`}
              >
                <div className="w-full flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-800 gap-2">
                  <div className="flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-amber-400" />
                    <span className="text-[10px] font-tech text-amber-400 font-bold uppercase tracking-wider">
                      RENK SKALASI
                    </span>
                    <span className={`text-[8px] px-1 py-0.2 rounded font-mono font-bold ${
                      colorScaleDepth === 'foreground' ? 'bg-amber-950 text-amber-300 border border-amber-600' : 'bg-slate-800 text-slate-400'
                    }`}>
                      {colorScaleDepth === 'foreground' ? 'ÖN PLAN' : 'ARKA PLAN'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {colorScaleDepth === 'foreground' ? (
                      <button
                        onClick={() => {
                          setColorScaleDepth('background');
                          audioService.playRadarPing(650);
                        }}
                        className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                        title="Arka Plana Al (Şeffaflaştır, harita arkasından görünsün)"
                      >
                        <span>🔽 Arkaya Al</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setColorScaleDepth('foreground');
                          audioService.playRadarPing(850);
                        }}
                        className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500 hover:bg-amber-400 text-black border border-amber-400 shadow transition-colors cursor-pointer"
                        title="Ön Plana Al"
                      >
                        <span>🔼 Öne Al</span>
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setColorScaleDepth('minimized');
                        audioService.playRadarPing(600);
                      }}
                      className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                      title="Küçült"
                    >
                      <Minimize2 className="w-2.5 h-2.5" />
                    </button>
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <div className="w-3.5 h-44 sm:h-52 rounded-md bg-gradient-to-b from-red-600 via-orange-500 via-yellow-400 via-emerald-500 via-cyan-400 to-blue-700 border border-slate-600 shadow-inner" />
                  <div className="flex flex-col justify-between text-[9px] sm:text-[10px] font-mono text-slate-300">
                    <span className="text-red-400 font-bold">+40 µT (Metal/Altın)</span>
                    <span className="text-orange-400 font-semibold">+20 µT (Taş Lahit)</span>
                    <span className="text-yellow-400">+5 µT (Mineral/Duvar)</span>
                    <span className="text-emerald-400">0 µT (Zemin Referans)</span>
                    <span className="text-cyan-400">-15 µT (Oda Mezar)</span>
                    <span className="text-blue-500 font-bold">-35 µT (Tünel/Boşluk)</span>
                  </div>
                </div>
              </div>
            )}

            {/* Official On-Screen Zoom & Reset Controls */}
            <div className="absolute right-3 top-1/2 transform -translate-y-1/2 z-30 flex flex-col items-center gap-2 font-data">
              <button
                onClick={() => {
                  if (leafletMapRef.current) {
                    leafletMapRef.current.setView([pinnedTarget.lat, pinnedTarget.lng], 17);
                    setManualZoom(17);
                  }
                  audioService.playRadarPing(800);
                }}
                className="w-10 h-10 rounded-full bg-white/95 hover:bg-white text-slate-800 shadow-2xl flex items-center justify-center transition-transform hover:scale-105 active:scale-95 border border-slate-300"
                title="Kuzey ve Konumu Sıfırla"
              >
                <div className="relative w-6 h-6 flex items-center justify-center">
                  <div className="w-0 h-0 border-x-4 border-x-transparent border-b-[12px] border-b-red-600 absolute top-0" />
                  <div className="w-0 h-0 border-x-4 border-x-transparent border-t-[12px] border-t-slate-400 absolute bottom-0" />
                </div>
              </button>

              <button
                onClick={() => {
                  navigateToCoordinatesDirectly(pinnedTarget.lat, pinnedTarget.lng, pinnedTarget.label);
                }}
                className="w-10 h-10 rounded-full bg-white/95 hover:bg-white text-slate-800 shadow-2xl flex items-center justify-center transition-transform hover:scale-105 active:scale-95 border border-slate-300"
                title="Kordinat Merkezine Kilitlen"
              >
                <Crosshair className="w-5 h-5 text-blue-600" />
              </button>

              <div className="flex flex-col rounded-full bg-white/95 shadow-2xl border border-slate-300 overflow-hidden">
                <button
                  onClick={() => handleManualZoomChange(manualZoom + 1)}
                  className="w-9 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors border-b border-slate-200"
                  title="Manuel Yakınlaş (+)"
                >
                  <ZoomIn className="w-4 h-4 text-emerald-600" />
                </button>
                <button
                  onClick={() => handleManualZoomChange(manualZoom - 1)}
                  className="w-9 h-8 flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors"
                  title="Manuel Uzaklaş (-)"
                >
                  <ZoomOut className="w-4 h-4 text-emerald-600" />
                </button>
              </div>
            </div>

            {/* Top Left Status Box */}
            <div className="absolute top-3 left-3 z-30 flex flex-col gap-1.5 font-data pointer-events-none max-w-[calc(100vw-80px)]">
              <div className="px-3 py-1.5 rounded-2xl bg-[#090e1b]/95 border border-slate-700/80 text-xs text-slate-200 backdrop-blur shadow-2xl flex items-center gap-2.5 pointer-events-auto">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping flex-shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-tech text-white font-extrabold text-xs sm:text-sm tracking-wide truncate">
                      {activeProvider === 'google_satellite' ? 'GOOGLE EARTH CANLI' : activeProvider.toUpperCase()}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950 border border-emerald-600 text-emerald-300 font-mono font-bold">
                      KARE: {boxSize}m × {boxSize}m
                    </span>
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-400 font-mono flex items-center gap-1.5 sm:gap-2 mt-0.5 flex-wrap">
                    <span className="text-emerald-400 font-semibold">{pinnedTarget.lat.toFixed(5)}° N, {pinnedTarget.lng.toFixed(5)}° E</span>
                    <span>•</span>
                    <span className="text-cyan-300 truncate">{pinnedTarget.label}</span>
                  </div>
                </div>
              </div>

              {navSuccessMessage && (
                <div className="px-3 py-2 rounded-xl bg-emerald-950/98 border border-emerald-400 text-emerald-200 text-xs font-mono shadow-2xl flex items-center gap-2 animate-bounce-subtle pointer-events-auto">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  <span>{navSuccessMessage}</span>
                </div>
              )}
            </div>

            {/* Bottom Left WGS-84 Scale */}
            <div className="absolute bottom-3 left-3 z-30 p-2 sm:p-2.5 rounded-xl bg-[#090e1b]/90 border border-slate-700/80 font-data text-[10px] text-slate-300 pointer-events-none shadow-2xl flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-white">Ölçek:</span>
                <div className="w-20 sm:w-24 h-1 bg-white relative">
                  <span className="absolute -top-3 left-0 text-[8px] font-mono">0m</span>
                  <span className="absolute -top-3 right-0 text-[8px] font-mono">{boxSize}m</span>
                </div>
              </div>
              <div className="text-[9px] text-slate-400 font-mono">
                WGS-84 • {coordValidation.utmZone}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
