/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { ScanSessionData } from '../types/geophysics';
import { 
  Clock, 
  Play, 
  Pause, 
  RotateCcw, 
  Calendar, 
  TrendingUp, 
  AlertTriangle, 
  Droplet, 
  Zap,
  Layers
} from 'lucide-react';
import { audioService } from '../services/audioService';

interface Temporal4DModuleProps {
  session: ScanSessionData;
}

interface TimeSnapshot {
  id: string;
  season: string;
  year: string;
  date: string;
  moistureIndex: number; // 0 - 100%
  cavitySubsidenceMm: number; // ground deformation mm
  magneticDriftNt: number;
  temperatureGroundC: number;
  radarEchoCoherence: number; // 0 - 100%
  description: string;
}

const TIMELINE_SNAPSHOTS: TimeSnapshot[] = [
  {
    id: 'snap-1',
    season: 'İlkbahar',
    year: '2024',
    date: '15 Nisan 2024',
    moistureIndex: 78,
    cavitySubsidenceMm: 0.2,
    magneticDriftNt: 48930,
    temperatureGroundC: 14.2,
    radarEchoCoherence: 98,
    description: 'Yüksek zemin nemi; kil katmanında dielektrik artışı. Oda mezar tavanında henüz deformasyon yok.',
  },
  {
    id: 'snap-2',
    season: 'Yaz',
    year: '2024',
    date: '10 Ağustos 2024',
    moistureIndex: 32,
    cavitySubsidenceMm: 1.4,
    magneticDriftNt: 48942,
    temperatureGroundC: 28.6,
    radarEchoCoherence: 95,
    description: 'Kurak dönem; toprak kuruyup çatladıkça radar penetrasyonu 50 metreye kadar %40 daha derinleşti.',
  },
  {
    id: 'snap-3',
    season: 'Sonbahar',
    year: '2025',
    date: '20 Ekim 2025',
    moistureIndex: 58,
    cavitySubsidenceMm: 2.1,
    magneticDriftNt: 48951,
    temperatureGroundC: 17.5,
    radarEchoCoherence: 94,
    description: 'Tünel tonozunda hafif diferansiyel zemin gerilimi; oda mezar içi mikro-iklim sıcaklık farkı stabil.',
  },
  {
    id: 'snap-4',
    season: 'Kış',
    year: '2025',
    date: '12 Ocak 2026',
    moistureIndex: 85,
    cavitySubsidenceMm: 2.8,
    magneticDriftNt: 48958,
    temperatureGroundC: 6.8,
    radarEchoCoherence: 91,
    description: 'Donma derinliği ilk 1.5 metrede dielektrik yansımayı artırdı, derin galerilerde su sızıntı hattı parladı.',
  },
  {
    id: 'snap-5',
    season: 'Günümüz',
    year: '2026',
    date: 'Bugün (Canlı Tarama)',
    moistureIndex: 54,
    cavitySubsidenceMm: 3.2,
    magneticDriftNt: 48950,
    temperatureGroundC: 19.4,
    radarEchoCoherence: 96,
    description: 'Hedef anomaliler (Altın sikke oda içi küpü & ana mezar odası) 2 yıllık izlemede %99.2 stabil doğrulandı.',
  },
];

export const Temporal4DModule: React.FC<Temporal4DModuleProps> = ({ session }) => {
  const [currentIdx, setCurrentIdx] = useState<number>(4);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const snap = TIMELINE_SNAPSHOTS[currentIdx];

  // Auto timeline playback
  useEffect(() => {
    let interval: number;
    if (isPlaying) {
      interval = window.setInterval(() => {
        setCurrentIdx((prev) => {
          const next = (prev + 1) % TIMELINE_SNAPSHOTS.length;
          audioService.playRadarPing(600 + next * 80);
          return next;
        });
      }, 1800);
    }
    return () => clearInterval(interval);
  }, [isPlaying]);

  const togglePlay = () => {
    setIsPlaying(!isPlaying);
    audioService.playRadarPing(800);
  };

  return (
    <div className="flex flex-col gap-3 p-3 text-slate-200">
      {/* 4D Header Card */}
      <div className="p-3 rounded-xl border border-slate-800 bg-[#090f1b] shadow-xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-purple-950/80 border border-purple-500/80 flex items-center justify-center text-purple-300 shadow-lg">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-tech text-white font-bold text-base tracking-wide">
                4D ZAMANSAL YERALTI DEĞİŞİM ANALİZİ
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-purple-950 border border-purple-600 text-purple-300 font-bold font-mono">
                ΔT DİNAMİK İZLEME
              </span>
            </div>
            <div className="text-slate-400 text-xs">
              Mevsimsel nem, zemin oturması ve uydu radar yansıma tutarlılığı zaman serisi (2024 - 2026)
            </div>
          </div>
        </div>

        {/* Timeline Play / Pause Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={togglePlay}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-all ${
              isPlaying
                ? 'bg-amber-950 border-amber-500 text-amber-200'
                : 'bg-emerald-950 hover:bg-emerald-900 border-emerald-500 text-emerald-300'
            }`}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Zaman Akışını Duraklat' : 'Zaman Akışını Oynat (4D)'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Timeline Stepper */}
      <div className="p-4 rounded-xl border border-slate-800 bg-[#080d17] shadow-xl font-data">
        <div className="flex justify-between items-center mb-3">
          <span className="text-slate-400 text-xs">Zaman Adımı:</span>
          <span className="font-tech text-purple-400 font-bold text-sm">{snap.season} {snap.year} • {snap.date}</span>
        </div>

        {/* Step Buttons */}
        <div className="grid grid-cols-5 gap-2 mb-4">
          {TIMELINE_SNAPSHOTS.map((s, idx) => {
            const isSelected = currentIdx === idx;
            return (
              <button
                key={s.id}
                onClick={() => {
                  setCurrentIdx(idx);
                  audioService.playRadarPing(650 + idx * 50);
                }}
                className={`p-2 rounded-lg border text-left transition-all ${
                  isSelected
                    ? 'bg-purple-950/90 border-purple-500 text-purple-200 shadow-lg shadow-purple-950/50'
                    : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 text-slate-400'
                }`}
              >
                <div className="text-[10px] text-slate-500">{s.year}</div>
                <div className="font-semibold text-xs text-white">{s.season}</div>
                <div className="text-[9px] text-purple-300 mt-1 font-mono">Nem: %{s.moistureIndex}</div>
              </button>
            );
          })}
        </div>

        {/* Progress Slider */}
        <input
          type="range"
          min="0"
          max="4"
          step="1"
          value={currentIdx}
          onChange={(e) => setCurrentIdx(parseInt(e.target.value))}
          className="w-full accent-purple-400 bg-slate-900 rounded cursor-pointer h-2"
        />
      </div>

      {/* 4D Temporal Comparison Metrics & Heatmap Simulation */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Dynamic Metric Cards */}
        <div className="space-y-3">
          <div className="p-3 rounded-xl border border-slate-800 bg-[#0b1220] shadow-lg font-data">
            <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
              <span className="flex items-center gap-1.5"><Droplet className="w-3.5 h-3.5 text-blue-400" /> Zemin Nem İndeksi</span>
              <span className="text-blue-400 font-bold font-mono">%{snap.moistureIndex}</span>
            </div>
            <div className="w-full bg-slate-900 h-2 rounded overflow-hidden">
              <div className="bg-blue-500 h-full transition-all duration-300" style={{ width: `${snap.moistureIndex}%` }} />
            </div>
            <div className="text-[10px] text-slate-500 mt-1">Düşük nem GPR derinlik penetrasyonunu %40 artırır.</div>
          </div>

          <div className="p-3 rounded-xl border border-slate-800 bg-[#0b1220] shadow-lg font-data">
            <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
              <span className="flex items-center gap-1.5"><TrendingUp className="w-3.5 h-3.5 text-amber-400" /> Kümülatif Zemin Deformasyonu</span>
              <span className="text-amber-400 font-bold font-mono">+{snap.cavitySubsidenceMm} mm</span>
            </div>
            <div className="w-full bg-slate-900 h-2 rounded overflow-hidden">
              <div className="bg-amber-500 h-full transition-all duration-300" style={{ width: `${(snap.cavitySubsidenceMm / 5) * 100}%` }} />
            </div>
            <div className="text-[10px] text-slate-500 mt-1">Tünel ve oda boşluğu üzerindeki mikro-zemin çökme miktarı.</div>
          </div>

          <div className="p-3 rounded-xl border border-slate-800 bg-[#0b1220] shadow-lg font-data">
            <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
              <span className="flex items-center gap-1.5"><Zap className="w-3.5 h-3.5 text-emerald-400" /> Radar Eko Tutarlılığı</span>
              <span className="text-emerald-400 font-bold font-mono">%{snap.radarEchoCoherence}</span>
            </div>
            <div className="w-full bg-slate-900 h-2 rounded overflow-hidden">
              <div className="bg-emerald-500 h-full transition-all duration-300" style={{ width: `${snap.radarEchoCoherence}%` }} />
            </div>
            <div className="text-[10px] text-slate-500 mt-1">Yüksek tutarlılık sabit yapay objeyi (oda/lahit) teyit eder.</div>
          </div>
        </div>

        {/* 4D Temporal Differential Heatmap Visualizer */}
        <div className="lg:col-span-2 p-4 rounded-xl border border-slate-800 bg-[#080d17] shadow-xl flex flex-col justify-between font-data">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="font-tech text-white font-bold text-sm tracking-wide">
                ZAMANSAL DİFERANSİYEL RADAR DAĞILIMI (4D DELTA)
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                Sıcaklık: {snap.temperatureGroundC}°C
              </span>
            </div>

            {/* Differential Graphic Canvas simulation */}
            <div className="w-full h-52 rounded-lg bg-[#05080f] border border-slate-800 relative overflow-hidden flex items-center justify-center">
              {/* Animated differential pulse circles */}
              <div 
                className="absolute w-44 h-44 rounded-full border border-purple-500/40 bg-purple-950/20 transition-all duration-700 flex items-center justify-center"
                style={{
                  transform: `scale(${0.8 + (snap.moistureIndex / 100) * 0.4})`,
                }}
              >
                <div 
                  className="w-24 h-24 rounded-full border border-cyan-400/50 bg-cyan-950/30 transition-all duration-500 flex items-center justify-center"
                  style={{
                    transform: `scale(${1 + (snap.cavitySubsidenceMm / 3.2) * 0.3})`,
                  }}
                >
                  <div className="w-6 h-6 rounded-full bg-amber-400 shadow-[0_0_15px_#f59e0b]" />
                </div>
              </div>

              {/* Grid overlay */}
              <div className="absolute inset-0 radar-grid opacity-20 pointer-events-none" />

              {/* Callouts */}
              <div className="absolute top-3 left-4 text-[10px] text-purple-300 font-mono bg-slate-950/80 px-2 py-1 rounded border border-purple-800">
                Oda Mezar Tavanı: Deformasyon {snap.cavitySubsidenceMm} mm
              </div>
              <div className="absolute bottom-3 right-4 text-[10px] text-amber-300 font-mono bg-slate-950/80 px-2 py-1 rounded border border-amber-800">
                Altın/Değerli Metal: Sinyal Sapması %0.02 (Tam Sabit)
              </div>
            </div>
          </div>

          <div className="mt-3 p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 leading-relaxed">
            <span className="text-purple-300 font-semibold">Jeofiziksel Yorum: </span>
            {snap.description}
          </div>
        </div>
      </div>
    </div>
  );
};
