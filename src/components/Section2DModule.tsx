/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect, useState } from 'react';
import { ScanSessionData, AnomalyPoint } from '../types/geophysics';
import { 
  Layers, 
  Sliders, 
  Eye, 
  Crosshair, 
  Volume2, 
  Info, 
  Zap, 
  ChevronRight,
  Maximize2
} from 'lucide-react';
import { audioService } from '../services/audioService';

interface Section2DModuleProps {
  session: ScanSessionData;
}

export type ColorPalette = 'surfer_rainbow' | 'ironbow_thermal' | 'geologic' | 'grayscale_radar';

export const Section2DModule: React.FC<Section2DModuleProps> = ({ session }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [palette, setPalette] = useState<ColorPalette>('surfer_rainbow');
  const [gain, setGain] = useState<number>(3.5);
  const [dielectric, setDielectric] = useState<number>(session.dielectricConstant);
  const [filterSurfaceClutter, setFilterSurfaceClutter] = useState<boolean>(true);
  const [hoverInfo, setHoverInfo] = useState<{ xMeters: number; depthMeters: number; amp: number } | null>(null);
  const [selectedAnomaly, setSelectedAnomaly] = useState<AnomalyPoint | null>(null);

  // Palette color mapper
  const getColor = (normalizedVal: number): [number, number, number] => {
    // normalizedVal: 0.0 to 1.0
    const v = Math.max(0, Math.min(1, normalizedVal));

    if (palette === 'surfer_rainbow') {
      // Blue -> Cyan -> Green -> Yellow -> Red -> Magenta
      if (v < 0.2) return [0, Math.floor(v * 5 * 255), 255];
      if (v < 0.4) return [0, 255, Math.floor((1 - (v - 0.2) * 5) * 255)];
      if (v < 0.6) return [Math.floor((v - 0.4) * 5 * 255), 255, 0];
      if (v < 0.8) return [255, Math.floor((1 - (v - 0.6) * 5) * 255), 0];
      return [255, 0, Math.floor((v - 0.8) * 5 * 255)];
    } else if (palette === 'ironbow_thermal') {
      // Black -> Purple -> Orange -> Bright Yellow
      if (v < 0.3) return [Math.floor(v * 3.3 * 80), 0, Math.floor(v * 3.3 * 160)];
      if (v < 0.7) return [Math.floor(80 + (v - 0.3) * 2.5 * 175), Math.floor((v - 0.3) * 2.5 * 140), 0];
      return [255, Math.floor(140 + (v - 0.7) * 3.3 * 115), Math.floor((v - 0.7) * 3.3 * 220)];
    } else if (palette === 'geologic') {
      // Earth Brown -> Ochre -> Stone Gray -> Emerald Vein -> Gold Red
      if (v < 0.25) return [40, 25, 15]; // Cavity Void
      if (v < 0.5) return [120, 90, 60]; // Clay / soil
      if (v < 0.75) return [110, 115, 125]; // Stone / rock
      return [230, 180, 25]; // Metal / high density
    } else {
      // Grayscale
      const g = Math.floor(v * 255);
      return [g, g, g];
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    const matrix = session.matrix2D;
    const depthRows = matrix.length;
    const xCols = matrix[0].length;

    // Render 2D pixel buffer for tomogram
    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    for (let py = 0; py < height; py++) {
      const depthRatio = py / height;
      const depthMeters = depthRatio * session.maxDepthMeters;
      const rowIdx = Math.min(depthRows - 1, Math.floor(depthRatio * depthRows));

      for (let px = 0; px < width; px++) {
        const xRatio = px / width;
        const colIdx = Math.min(xCols - 1, Math.floor(xRatio * xCols));

        let rawVal = matrix[rowIdx][colIdx];

        // Apply Surface Clutter filter in first 2.5m
        if (filterSurfaceClutter && depthMeters < 2.5) {
          rawVal = rawVal * (depthMeters / 2.5);
        }

        // Apply gain multiplier
        let amplified = (rawVal / 100) * gain;
        // Dielectric velocity correction
        const velocityCorr = Math.sqrt(dielectric / 7.2);
        amplified *= velocityCorr;

        const normalized = (amplified + 1) / 2;
        const [r, g, b] = getColor(normalized);

        const pIdx = (py * width + px) * 4;
        data[pIdx] = r;
        data[pIdx + 1] = g;
        data[pIdx + 2] = b;
        data[pIdx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // Draw horizontal geological depth line markers
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);

    for (let d = 5; d <= 50; d += 5) {
      const y = (d / 50) * height;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Draw Anomaly Bounding Boxes and Labels on 2D slice
    session.points.forEach((pt) => {
      const normX = (pt.x / session.gridWidthMeters) * width;
      const normY = (pt.depth / session.maxDepthMeters) * height;
      const boxW = Math.max(18, (pt.width / session.gridWidthMeters) * width);
      const boxH = Math.max(14, (pt.height / session.maxDepthMeters) * height);

      const isSel = selectedAnomaly?.id === pt.id;
      const strokeColor = isSel ? '#ffffff' : (
        pt.classification === 'ALTIN_DEGERLI_METAL' ? '#fbbf24' :
        pt.classification === 'LAHIT_KAYA_MEZAR' ? '#f97316' :
        pt.classification === 'ODA_MEZAR_BOSLUK' ? '#22d3ee' :
        pt.classification === 'TUNEL_GALERI' ? '#a855f7' : '#ef4444'
      );
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = isSel ? 2.5 : 1.5;
      ctx.strokeRect(normX - boxW / 2, normY - boxH / 2, boxW, boxH);

      // Label pin
      ctx.fillStyle = 'rgba(8, 14, 26, 0.85)';
      ctx.fillRect(normX - boxW / 2, normY - boxH / 2 - 16, 96, 14);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.font = 'bold 9px monospace';
      const shortTitle = pt.classification === 'LAHIT_KAYA_MEZAR' ? 'LAHİT' : pt.classification.split('_')[0];
      ctx.fillText(`${pt.depth.toFixed(1)}m: ${shortTitle}`, normX - boxW / 2 + 2, normY - boxH / 2 - 5);
    });

  }, [session, palette, gain, dielectric, filterSurfaceClutter, selectedAnomaly]);

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    const xMeters = (px / rect.width) * session.gridWidthMeters;
    const depthMeters = (py / rect.height) * session.maxDepthMeters;

    const row = Math.floor((py / rect.height) * session.matrix2D.length);
    const col = Math.floor((px / rect.width) * session.matrix2D[0].length);
    const amp = session.matrix2D[Math.min(session.matrix2D.length - 1, row)][Math.min(session.matrix2D[0].length - 1, col)];

    setHoverInfo({ xMeters, depthMeters, amp });
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const xMeters = (px / rect.width) * session.gridWidthMeters;
    const depthMeters = (py / rect.height) * session.maxDepthMeters;

    // Find nearest anomaly point within 3 meters
    const nearest = session.points.find(p => Math.hypot(p.x - xMeters, p.depth - depthMeters) < 3.5);
    if (nearest) {
      setSelectedAnomaly(nearest);
      if (nearest.classification === 'ALTIN_DEGERLI_METAL') {
        audioService.playMetalChirp(90);
      } else {
        audioService.playCavityResonance(nearest.depth);
      }
    } else {
      setSelectedAnomaly(null);
      audioService.playRadarPing(800);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-3 p-3 text-slate-200">
      {/* Left Control Bar: Radar parameters */}
      <div className="w-full lg:w-72 flex-shrink-0 flex flex-col gap-3 font-data text-xs">
        {/* Color Palette Selector */}
        <div className="bg-[#0b121e] border border-slate-800 rounded-lg p-3 shadow-xl">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800">
            <span className="font-tech text-cyan-400 font-bold tracking-wider flex items-center gap-1.5 uppercase">
              <Layers className="w-4 h-4 text-cyan-400" />
              Surfer Renk Paleti
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: 'surfer_rainbow', name: 'Surfer Rainbow', desc: 'Klasik Jeofizik' },
              { id: 'ironbow_thermal', name: 'Ironbow Termal', desc: 'Kızılötesi Sıcaklık' },
              { id: 'geologic', name: 'Jeolojik Katman', desc: 'Taş / Toprak / Metal' },
              { id: 'grayscale_radar', name: 'GPR Gri Ton', desc: 'Standart Radargram' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  setPalette(p.id as ColorPalette);
                  audioService.playRadarPing(700);
                }}
                className={`p-2 rounded text-left border transition-all ${
                  palette === p.id
                    ? 'bg-cyan-950/80 border-cyan-500 text-cyan-200'
                    : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 text-slate-300'
                }`}
              >
                <div className="font-semibold text-[11px] text-white">{p.name}</div>
                <div className="text-[9px] text-slate-400 mt-0.5">{p.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Radar Filters & Sliders */}
        <div className="bg-[#0b121e] border border-slate-800 rounded-lg p-3 shadow-xl space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="font-tech text-amber-400 font-bold tracking-wider flex items-center gap-1.5 uppercase">
              <Sliders className="w-4 h-4 text-amber-400" />
              Derinlik &amp; Kazanç Filtreleri
            </span>
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-400">Radar Kazancı (Gain):</span>
              <span className="text-amber-400 font-mono font-bold">{gain.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min="1"
              max="10"
              step="0.2"
              value={gain}
              onChange={(e) => setGain(parseFloat(e.target.value))}
              className="w-full accent-amber-400 bg-slate-900 rounded cursor-pointer h-1.5"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-400">Dielektrik Sabiti (ε):</span>
              <span className="text-cyan-400 font-mono font-bold">{dielectric.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min="1"
              max="20"
              step="0.5"
              value={dielectric}
              onChange={(e) => setDielectric(parseFloat(e.target.value))}
              className="w-full accent-cyan-400 bg-slate-900 rounded cursor-pointer h-1.5"
            />
            <div className="flex justify-between text-[9px] text-slate-500 mt-0.5">
              <span>Hava/Boşluk (ε=1)</span>
              <span>Kaya (ε=7)</span>
              <span>Nemli (ε=16)</span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[11px] text-slate-300">Yüzey Gürültüsü Filtresi (0-2m):</span>
              <input
                type="checkbox"
                checked={filterSurfaceClutter}
                onChange={(e) => setFilterSurfaceClutter(e.target.checked)}
                className="accent-emerald-500 w-4 h-4 rounded"
              />
            </label>
          </div>
        </div>

        {/* Selected Anomaly Card */}
        {selectedAnomaly ? (
          <div className="bg-[#0b121e] border border-cyan-800 rounded-lg p-3 shadow-xl">
            <div className="text-[10px] text-cyan-400 font-bold uppercase tracking-wider mb-1">Seçili Anomali Hedefi</div>
            <div className="font-tech text-white font-bold text-sm mb-1">{selectedAnomaly.classification.replace(/_/g, ' ')}</div>
            <div className="space-y-1 text-[11px] text-slate-300">
              <div className="flex justify-between"><span className="text-slate-400">Net Derinlik:</span> <span className="text-emerald-400 font-bold font-mono">{selectedAnomaly.depth.toFixed(2)} Metre</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Yatay Mesafe:</span> <span className="text-white font-mono">{selectedAnomaly.x.toFixed(1)} Metre</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Manyetik Alan:</span> <span className="text-amber-400 font-mono">{selectedAnomaly.magneticAnomalyNt} nT</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Özdirenç:</span> <span className="text-cyan-400 font-mono">{selectedAnomaly.resistivityOhmM} Ω·m</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Güven Oranı:</span> <span className="text-emerald-300 font-bold font-mono">%{selectedAnomaly.confidence}</span></div>
            </div>
          </div>
        ) : (
          <div className="bg-[#0b121e] border border-slate-800 rounded-lg p-3 text-[11px] text-slate-400">
            Kesit üzerindeki hedeflere (kare işaretleyicilere) tıklayarak net derinlik ve jeofizik verisini inceleyin.
          </div>
        )}
      </div>

      {/* Main Center Area: 2D Radargram Canvas with 0-50m vertical Depth Scale */}
      <div className="flex-1 flex flex-col gap-2">
        <div className="rounded-xl border border-slate-800 bg-[#070b14] p-3 shadow-2xl flex flex-col">
          {/* Header readout */}
          <div className="flex items-center justify-between mb-2 text-xs font-data">
            <div className="flex items-center gap-2">
              <span className="font-tech text-white font-bold text-sm tracking-wide">
                2D YERALTI RADARGRAM KESİTİ (0m - 50m)
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950 border border-emerald-600 text-emerald-300">
                SFCW TOMOGRAFİ
              </span>
            </div>

            {hoverInfo && (
              <div className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-200 text-[11px] flex items-center gap-3">
                <span>Mesafe: <strong className="text-emerald-400 font-mono">{hoverInfo.xMeters.toFixed(1)}m</strong></span>
                <span>Derinlik: <strong className="text-cyan-400 font-mono">{hoverInfo.depthMeters.toFixed(2)}m</strong></span>
                <span>Genlik: <strong className="text-amber-400 font-mono">{hoverInfo.amp} dB</strong></span>
              </div>
            )}
          </div>

          {/* Section Container with Vertical 0-50m Scale on Left */}
          <div className="flex gap-2">
            {/* 0 to 50 meter depth ruler */}
            <div className="w-12 flex-shrink-0 flex flex-col justify-between text-[10px] font-mono text-slate-400 select-none py-1 border-r border-slate-800 pr-1 text-right">
              {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50].map((d) => (
                <div key={d} className="flex items-center justify-end gap-1">
                  <span>{d}m</span>
                  <div className={`h-[1px] bg-slate-600 ${d % 10 === 0 ? 'w-2.5 bg-emerald-400' : 'w-1.5'}`} />
                </div>
              ))}
            </div>

            {/* Canvas Viewport */}
            <div className="flex-1 relative rounded border border-slate-800 overflow-hidden bg-black">
              <canvas
                ref={canvasRef}
                width={800}
                height={550}
                onMouseMove={handleCanvasMouseMove}
                onMouseLeave={() => setHoverInfo(null)}
                onClick={handleCanvasClick}
                className="w-full h-[520px] object-fill cursor-crosshair"
              />
            </div>
          </div>

          {/* Bottom X-axis Distance scale (0 to 40 meters) */}
          <div className="flex items-center justify-between pl-14 pr-2 pt-1.5 text-[10px] font-mono text-slate-400 border-t border-slate-800/80 mt-1">
            <span>0m (Başlangıç)</span>
            <span>10m</span>
            <span>20m (Orta Nokta)</span>
            <span>30m</span>
            <span>40m (Bitiş Hattı)</span>
          </div>
        </div>
      </div>
    </div>
  );
};
