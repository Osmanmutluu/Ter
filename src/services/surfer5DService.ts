/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface GeoPoint5D {
  latitude: number;        // X
  longitude: number;       // Y
  depthMeters: number;     // Z (Derinlik)
  timestamp: number;       // 4. Boyut: Zaman
  magneticValue: number;   // 5. Boyut A: Manyetik anomali (nT)
  resistivityValue: number;// 5. Boyut B: Özdirenç (Ohm-m)
}

export interface SurferGrid {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
  rows: number;
  cols: number;
  values: number[][];      // [row][col] matrisi
  minValue: number;
  maxValue: number;
}

/**
 * Interpolates 5D points into a regular Surfer grid using inverse distance weighting (IDW)
 */
export const interpolateSurferGrid = (
  points: GeoPoint5D[],
  centerLat: number,
  centerLng: number,
  boxSizeMeters: number,
  rows: number = 40,
  cols: number = 40
): SurferGrid => {
  const latSpan = (boxSizeMeters / 111320);
  const lngSpan = (boxSizeMeters / (111320 * Math.cos((centerLat * Math.PI) / 180)));

  const minLat = centerLat - latSpan / 2;
  const maxLat = centerLat + latSpan / 2;
  const minLon = centerLng - lngSpan / 2;
  const maxLon = centerLng + lngSpan / 2;

  const values: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  let minValue = Infinity;
  let maxValue = -Infinity;

  for (let r = 0; r < rows; r++) {
    const lat = maxLat - (r / (rows - 1)) * latSpan;
    for (let c = 0; c < cols; c++) {
      const lon = minLon + (c / (cols - 1)) * lngSpan;

      // IDW interpolation from points or fallback synthetic anomaly generator
      let val = 0;
      if (points.length > 0) {
        let weightSum = 0;
        let valSum = 0;
        points.forEach(pt => {
          const dist = Math.hypot(pt.latitude - lat, pt.longitude - lon);
          if (dist === 0) {
            valSum = pt.magneticValue;
            weightSum = 1;
          } else {
            const w = 1 / Math.pow(dist, 2);
            weightSum += w;
            valSum += pt.magneticValue * w;
          }
        });
        val = weightSum > 0 ? valSum / weightSum : 0;
      } else {
        // Synthetic Central Anatolian magnetic anomaly simulation
        const dx = (c - cols / 2) / (cols / 2);
        const dy = (r - rows / 2) / (rows / 2);
        val = Math.sin(dx * Math.PI * 2) * Math.cos(dy * Math.PI * 2) * 25.0 + Math.sin(dx * 4) * 8.0;
      }

      values[r][c] = val;
      if (val < minValue) minValue = val;
      if (val > maxValue) maxValue = val;
    }
  }

  if (minValue === Infinity) minValue = -30;
  if (maxValue === -Infinity) maxValue = 35;

  return {
    minLat,
    maxLat,
    minLon,
    maxLon,
    rows,
    cols,
    values,
    minValue,
    maxValue,
  };
};

/**
 * Converts a SurferGrid into a Data URL bitmap using classical color interpolation
 * (Blue for voids/low -> Green for normal soil -> Red for high magnetic/metal anomaly)
 */
export const gridToBitmapDataUrl = (
  grid: SurferGrid, 
  alpha: number = 180,
  palette: 'surfer_classic' | 'thermal_ironbow' | 'rainbow' = 'surfer_classic'
): string => {
  const canvas = document.createElement('canvas');
  canvas.width = grid.cols;
  canvas.height = grid.rows;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(grid.cols, grid.rows);

  const rawRange = grid.maxValue - grid.minValue;
  const range = rawRange > 0 ? rawRange : 1.0;

  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const val = grid.values[r][c];
      const normalized = Math.max(0, Math.min(1, (val - grid.minValue) / range));
      const bitmapY = grid.rows - 1 - r;
      const idx = (bitmapY * grid.cols + c) * 4;

      let red = 0, green = 0, blue = 0;

      if (palette === 'surfer_classic') {
        // Blue (0) -> Cyan (0.25) -> Green (0.5) -> Yellow (0.75) -> Red (1.0)
        if (normalized < 0.25) {
          const f = normalized / 0.25;
          red = 0; green = Math.round(f * 180); blue = 255;
        } else if (normalized < 0.5) {
          const f = (normalized - 0.25) / 0.25;
          red = 0; green = 255; blue = Math.round(255 * (1 - f));
        } else if (normalized < 0.75) {
          const f = (normalized - 0.5) / 0.25;
          red = Math.round(f * 255); green = 255; blue = 0;
        } else {
          const f = (normalized - 0.75) / 0.25;
          red = 255; green = Math.round(255 * (1 - f)); blue = 0;
        }
      } else if (palette === 'thermal_ironbow') {
        if (normalized < 0.3) {
          const f = normalized / 0.3;
          red = Math.round(f * 100); green = 0; blue = Math.round(150 + f * 105);
        } else if (normalized < 0.7) {
          const f = (normalized - 0.3) / 0.4;
          red = Math.round(100 + f * 155); green = Math.round(f * 180); blue = 0;
        } else {
          const f = (normalized - 0.7) / 0.3;
          red = 255; green = Math.round(180 + f * 75); blue = Math.round(f * 255);
        }
      } else {
        // Rainbow
        const hue = (1.0 - normalized) * 240;
        // Simple HSV to RGB
        const rgb = hsvToRgb(hue / 360, 1.0, 1.0);
        red = rgb[0]; green = rgb[1]; blue = rgb[2];
      }

      imgData.data[idx] = red;
      imgData.data[idx + 1] = green;
      imgData.data[idx + 2] = blue;
      imgData.data[idx + 3] = Math.round((alpha / 255) * 255);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
};

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  let r = 0, g = 0, b = 0;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    case 5: r = v; g = p; b = q; break;
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}
