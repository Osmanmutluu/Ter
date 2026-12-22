/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ScanSessionData, AnomalyPoint } from '../types/geophysics';
import { 
  Cpu, 
  Activity, 
  Zap, 
  Flame, 
  Radio, 
  Waves, 
  CheckCircle2, 
  Sliders, 
  Crosshair,
  Award
} from 'lucide-react';
import { audioService } from '../services/audioService';

interface MultiLayer5DModuleProps {
  session: ScanSessionData;
}

export const MultiLayer5DModule: React.FC<MultiLayer5DModuleProps> = ({ session }) => {
  const [selectedTargetId, setSelectedTargetId] = useState<string>(session.points[0]?.id || '');
  const currentTarget = session.points.find(p => p.id === selectedTargetId) || session.points[0];

  // Vectors calculation
  const getVectors = (target: AnomalyPoint) => {
    // 1. Magnetic (Normalized 0 - 100)
    const magNorm = Math.min(100, Math.max(0, (target.magneticAnomalyNt + 1000) / 35));
    // 2. Resistivity (Logarithmic)
    const resNorm = Math.min(100, Math.max(5, (Math.log10(target.resistivityOhmM + 0.1) / 4) * 100));
    // 3. Thermal IR
    const thermNorm = Math.min(100, Math.max(0, ((target.thermalIRDeltaC + 5) / 10) * 100));
    // 4. Acoustic
    const acousticNorm = Math.min(100, Math.max(0, (target.acousticVelocityMs / 5000) * 100));
    // 5. VLF Phase
    const vlfNorm = Math.min(100, Math.max(0, ((target.vlfPhaseDeg + 90) / 180) * 100));

    return [
      { name: '1. Manyetik Akı (nT)', value: `${target.magneticAnomalyNt} nT`, norm: magNorm, icon: <Activity className="w-4 h-4 text-amber-400" />, desc: 'Dipol manyetik alan şiddeti' },
      { name: '2. Rezistivite (Ω·m)', value: `${target.resistivityOhmM} Ω·m`, norm: resNorm, icon: <Zap className="w-4 h-4 text-cyan-400" />, desc: 'Elektriksel özdirenç (Boşluk > 3000)' },
      { name: '3. Termal IR (Δ°C)', value: `Δ${target.thermalIRDeltaC.toFixed(1)} °C`, norm: thermNorm, icon: <Flame className="w-4 h-4 text-pink-400" />, desc: 'SWIR kızılötesi sıcaklık anomalisi' },
      { name: '4. Akustik Hız (Vp)', value: `${target.acousticVelocityMs} m/s`, norm: acousticNorm, icon: <Waves className="w-4 h-4 text-emerald-400" />, desc: 'Sismik P-dalgası hızı (Hava: 340)' },
      { name: '5. VLF Rezonansı (θ)', value: `${target.vlfPhaseDeg}° Faz`, norm: vlfNorm, icon: <Radio className="w-4 h-4 text-purple-400" />, desc: 'Düşük frekans rezonans faz kayması' },
    ];
  };

  const vectors = getVectors(currentTarget);

  return (
    <div className="flex flex-col gap-3 p-3 text-slate-200">
      {/* 5D Header Banner */}
      <div className="p-3 rounded-xl border border-slate-800 bg-[#090f1b] shadow-xl flex flex-wrap items-center justify-between gap-3 font-data">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-pink-950/80 border border-pink-500/80 flex items-center justify-center text-pink-300 shadow-lg">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-tech text-white font-bold text-base tracking-wide">
                5D ÇOK KATMANLI FİZİKSEL FÜZYON ANALİZÖRÜ
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-pink-950 border border-pink-600 text-pink-300 font-bold font-mono">
                5 BAĞIMSIZ VEKTÖR
              </span>
            </div>
            <div className="text-slate-400 text-xs">
              Manyetik + Rezistivite + Termal Kızılötesi + Akustik Hız + VLF Rezonans Çapraz Teyit Matrisi
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">Hedef Derinliği:</span>
          <span className="px-3 py-1 rounded bg-slate-900 border border-slate-700 text-emerald-400 font-bold font-mono text-sm">
            {currentTarget.depth.toFixed(2)} Metre
          </span>
        </div>
      </div>

      {/* Target Selector Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar font-data">
        {session.points.map((pt) => {
          const isSelected = selectedTargetId === pt.id;
          return (
            <button
              key={pt.id}
              onClick={() => {
                setSelectedTargetId(pt.id);
                if (pt.classification === 'ALTIN_DEGERLI_METAL') {
                  audioService.playMetalChirp(95);
                } else {
                  audioService.playCavityResonance(pt.depth);
                }
              }}
              className={`px-3 py-2 rounded-lg border text-left whitespace-nowrap transition-all ${
                isSelected
                  ? 'bg-gradient-to-r from-pink-950/90 to-slate-900 border-pink-500 text-pink-200 shadow-lg'
                  : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 text-slate-400'
              }`}
            >
              <div className="font-tech font-bold text-xs text-white flex items-center justify-between gap-2">
                <span>{pt.classification.replace(/_/g, ' ')}</span>
                <span className="text-emerald-400 font-mono text-[10px]">{pt.depth.toFixed(1)}m</span>
              </div>
              <div className="text-[9px] text-slate-400 mt-0.5">Güven Oranı: %{pt.confidence}</div>
            </button>
          );
        })}
      </div>

      {/* Main 5-Vector Display Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
        {vectors.map((vec, idx) => (
          <div key={idx} className="p-3 rounded-xl border border-slate-800 bg-[#080d17] shadow-xl flex flex-col justify-between font-data">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-slate-300 font-semibold text-xs flex items-center gap-1.5">
                  {vec.icon}
                  {vec.name}
                </span>
              </div>
              <div className="font-tech text-white font-extrabold text-lg tracking-wide mb-1">
                {vec.value}
              </div>
              <div className="text-[10px] text-slate-500 mb-3">{vec.desc}</div>
            </div>

            <div>
              <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                <span>Vektör Şiddeti:</span>
                <span className="text-pink-400 font-mono font-bold">%{Math.round(vec.norm)}</span>
              </div>
              <div className="w-full bg-slate-950 h-2.5 rounded-full overflow-hidden border border-slate-800">
                <div 
                  className="h-full bg-gradient-to-r from-pink-500 via-purple-500 to-cyan-400 transition-all duration-500"
                  style={{ width: `${vec.norm}%` }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Target Conclusion & Cross-Validation Box */}
      <div className="p-4 rounded-xl border border-pink-900/50 bg-[#0c1222] shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 font-data">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-pink-500 to-amber-500 p-[1px] flex items-center justify-center flex-shrink-0">
            <div className="w-full h-full bg-[#0a101d] rounded-xl flex items-center justify-center">
              <Award className="w-6 h-6 text-amber-400" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-tech text-white font-bold text-base tracking-wide">
                5D ÇAPRAZ DOĞRULAMA: {currentTarget.classification.replace(/_/g, ' ')}
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-500 text-emerald-300 font-bold text-xs font-mono">
                %{currentTarget.confidence} TEYİT
              </span>
            </div>
            <div className="text-slate-300 text-xs mt-1 leading-relaxed">
              {currentTarget.description}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="text-right">
            <div className="text-[10px] text-slate-400">Tahmini Kütle / Hacim</div>
            <div className="font-mono text-emerald-400 font-bold text-sm">
              {(currentTarget.width * currentTarget.length * currentTarget.height).toFixed(1)} m³
            </div>
          </div>
          <div className="text-right border-l border-slate-700 pl-3">
            <div className="text-[10px] text-slate-400">SFCW Frekans Aralığı</div>
            <div className="font-mono text-cyan-400 font-bold text-sm">15 - 450 MHz</div>
          </div>
        </div>
      </div>
    </div>
  );
};
