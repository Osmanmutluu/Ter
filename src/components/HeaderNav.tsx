/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Satellite, 
  Layers, 
  Box, 
  Clock, 
  Cpu, 
  Grid3X3, 
  Compass, 
  Smartphone, 
  Volume2, 
  VolumeX, 
  Download, 
  MapPin, 
  Activity, 
  ShieldAlert, 
  Share2, 
  FileCode,
  Radar
} from 'lucide-react';
import { audioService } from '../services/audioService';
import { ScanSessionData, SensorTelemetry } from '../types/geophysics';
import { generateKML, generateGPZ, generateSurferGridCSV, triggerDownload } from '../services/kmlGpzService';

export type ActiveModule = 
  | 'satellite_map'
  | 'section_2d'
  | 'volume_3d'
  | 'temporal_4d'
  | 'multilayer_5d'
  | 'voxel_3d'
  | 'voxler_3d'
  | 'field_scanner';

interface HeaderNavProps {
  activeModule: ActiveModule;
  setActiveModule: (m: ActiveModule) => void;
  session: ScanSessionData;
  telemetry: SensorTelemetry;
  onOpenApkGuide: () => void;
  onOpenLocationModal: () => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  activeModule,
  setActiveModule,
  session,
  telemetry,
  onOpenApkGuide,
  onOpenLocationModal,
}) => {
  const [isMuted, setIsMuted] = useState(audioService.getIsMuted());
  const [showExportMenu, setShowExportMenu] = useState(false);

  const toggleAudio = () => {
    const next = !isMuted;
    audioService.setMuted(next);
    setIsMuted(next);
    if (!next) {
      audioService.playRadarPing(920);
    }
  };

  const handleExportKML = () => {
    const kml = generateKML(session);
    triggerDownload(kml, `Scorpion_Tarama_${session.centerLat.toFixed(4)}_${session.centerLng.toFixed(4)}.kml`, 'application/vnd.google-earth.kml+xml');
    setShowExportMenu(false);
  };

  const handleExportKMZ = () => {
    // Standard KML exported with kmz naming & mime for Google Earth direct open
    const kml = generateKML(session);
    triggerDownload(kml, `Scorpion_Tarama_GoogleEarth.kmz`, 'application/vnd.google-earth.kmz');
    setShowExportMenu(false);
  };

  const handleExportGPZ = () => {
    const gpz = generateGPZ(session);
    triggerDownload(gpz, `Scorpion_Jeofizik_Archive.gpz`, 'application/json');
    setShowExportMenu(false);
  };

  const handleExportCSV = () => {
    const csv = generateSurferGridCSV(session);
    triggerDownload(csv, `Scorpion_Surfer_Voxler_Grid.csv`, 'text/csv');
    setShowExportMenu(false);
  };

  const navItems: { id: ActiveModule; label: string; badge: string; icon: React.ReactNode }[] = [
    { id: 'satellite_map', label: '1. Uydu & Termal Harita', badge: 'Earth & Termal Analiz', icon: <Satellite className="w-4 h-4 text-emerald-400" /> },
    { id: 'section_2d', label: '2. 2D Yeraltı Kesiti', badge: '0-50m Radargram', icon: <Layers className="w-4 h-4 text-cyan-400" /> },
    { id: 'volume_3d', label: '3. 3D Hacim Modeli', badge: 'Lahit / Altın / Boşluk', icon: <Box className="w-4 h-4 text-amber-400" /> },
    { id: 'temporal_4d', label: '4. 4D Zamansal Değişim', badge: 'Zaman Serisi', icon: <Clock className="w-4 h-4 text-purple-400" /> },
    { id: 'multilayer_5d', label: '5. 5D Çok Katmanlı', badge: '5-Sensör Füzyon', icon: <Cpu className="w-4 h-4 text-pink-400" /> },
    { id: 'voxel_3d', label: '6. 3B Voxel Modeli', badge: 'Hacim Ayrıştırma', icon: <Grid3X3 className="w-4 h-4 text-teal-400" /> },
    { id: 'voxler_3d', label: '7. Voxler 3D Analiz', badge: 'Stratigrafi & Kesit', icon: <Compass className="w-4 h-4 text-yellow-400" /> },
    { id: 'field_scanner', label: '8. Canlı Alan & Oda İçi 3B', badge: 'Soy Metal & Oda İçi', icon: <Radar className="w-4 h-4 text-amber-400 animate-pulse" /> },
  ];

  return (
    <header className="border-b border-emerald-950/60 bg-[#090e17]/95 backdrop-blur-md sticky top-0 z-50 shadow-2xl">
      {/* Top Status & Telemetry Bar */}
      <div className="px-3 py-1.5 border-b border-slate-800/80 bg-[#060910] flex flex-wrap items-center justify-between gap-2 text-xs font-data">
        {/* Branding & Subsurface Capacity */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded bg-gradient-to-br from-emerald-500 via-teal-600 to-amber-500 p-[1px] flex items-center justify-center shadow-lg shadow-emerald-950/60">
              <div className="w-full h-full bg-[#080d15] rounded flex items-center justify-center">
                <span className="font-tech text-emerald-400 font-black text-sm tracking-tighter">⚡SC</span>
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-tech font-extrabold text-white text-base tracking-wider uppercase">SCORPION <span className="text-emerald-400">PRO</span></span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 font-semibold tracking-wide">SENTINEL-LANDSAT GPR</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-600/60 text-amber-300 font-bold">50m DERİNLİK</span>
              </div>
            </div>
          </div>
        </div>

        {/* Live GPS & Field Telemetry */}
        <div className="flex items-center flex-wrap gap-2 text-slate-300">
          <button
            onClick={onOpenLocationModal}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-600/70 text-emerald-300 transition-all shadow-md group cursor-pointer"
            title="Konum ve Kordinat Oluştur / Değiştir / Doğrula"
          >
            <MapPin className="w-3.5 h-3.5 text-emerald-400 group-hover:scale-110 transition-transform" />
            <span className="text-slate-300 font-semibold text-[11px]">📍 Konum &amp; Kordinat:</span>
            <span className="text-emerald-300 font-mono font-medium">{session.centerLat.toFixed(5)}°N, {session.centerLng.toFixed(5)}°E</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-800/80 text-emerald-100 font-bold ml-1">OLUŞTUR</span>
          </button>

          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-900/90 border border-slate-700/60">
            <Compass className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-slate-400">PUSULA:</span>
            <span className="text-cyan-300 font-mono font-medium">{telemetry.compassHeading}°</span>
          </div>

          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-900/90 border border-slate-700/60">
            <Activity className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-slate-400">MANYETİK:</span>
            <span className="text-amber-300 font-mono font-medium">{telemetry.magneticTotalNt} nT</span>
          </div>

          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-900/90 border border-slate-700/60">
            <span className="text-slate-400">VLF:</span>
            <span className="text-emerald-400 font-mono font-medium">{(telemetry.frequencyHz / 1000).toFixed(1)} kHz</span>
          </div>

          {/* Audio Synthesizer toggle */}
          <button 
            onClick={toggleAudio}
            className={`p-1 rounded border transition-colors ${isMuted ? 'bg-red-950/40 border-red-800 text-red-400' : 'bg-emerald-950/40 border-emerald-700 text-emerald-300'}`}
            title={isMuted ? 'Radar Sesini Aç' : 'Radar Sesini Kapat'}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          {/* Export Dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Dışa Aktar (KML/GPZ)</span>
            </button>

            {showExportMenu && (
              <div className="absolute right-0 mt-1 w-56 rounded-md bg-[#0d1422] border border-slate-700 shadow-2xl p-1 z-50 font-data">
                <button
                  onClick={handleExportKML}
                  className="w-full text-left px-3 py-2 text-xs rounded hover:bg-slate-800 flex items-center justify-between text-slate-200"
                >
                  <span className="flex items-center gap-2">
                    <FileCode className="w-3.5 h-3.5 text-amber-400" />
                    Google Earth KML
                  </span>
                  <span className="text-[10px] text-slate-400">.kml</span>
                </button>
                <button
                  onClick={handleExportKMZ}
                  className="w-full text-left px-3 py-2 text-xs rounded hover:bg-slate-800 flex items-center justify-between text-slate-200"
                >
                  <span className="flex items-center gap-2">
                    <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                    Google Earth KMZ
                  </span>
                  <span className="text-[10px] text-slate-400">.kmz</span>
                </button>
                <button
                  onClick={handleExportGPZ}
                  className="w-full text-left px-3 py-2 text-xs rounded hover:bg-slate-800 flex items-center justify-between text-slate-200"
                >
                  <span className="flex items-center gap-2">
                    <Box className="w-3.5 h-3.5 text-cyan-400" />
                    Scorpion Arşiv (GPZ)
                  </span>
                  <span className="text-[10px] text-slate-400">.gpz</span>
                </button>
                <button
                  onClick={handleExportCSV}
                  className="w-full text-left px-3 py-2 text-xs rounded hover:bg-slate-800 flex items-center justify-between text-slate-200"
                >
                  <span className="flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5 text-purple-400" />
                    Surfer / Voxler Grid
                  </span>
                  <span className="text-[10px] text-slate-400">.csv</span>
                </button>
              </div>
            )}
          </div>

          {/* Android APK Compile Guide Button */}
          <button
            onClick={onOpenApkGuide}
            className="flex items-center gap-1.5 px-3 py-1 rounded bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-medium text-xs shadow-lg shadow-emerald-950/80 transition-all border border-emerald-400/40"
          >
            <Smartphone className="w-3.5 h-3.5 text-white" />
            <span>Android APK Oluştur</span>
          </button>
        </div>
      </div>

      {/* Main Module Tabs (7 Essential Visualizers + Field Scanner) */}
      <div className="px-2 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {navItems.map((item) => {
          const isActive = activeModule === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveModule(item.id);
                audioService.playRadarPing(650);
              }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-all border ${
                isActive
                  ? 'bg-gradient-to-r from-emerald-950/80 to-slate-900 text-emerald-300 border-emerald-500/80 shadow-md shadow-emerald-950/40'
                  : 'bg-slate-900/60 hover:bg-slate-800/80 text-slate-400 border-slate-800 hover:border-slate-700'
              }`}
            >
              {item.icon}
              <span className="font-tech tracking-wide">{item.label}</span>
              <span className={`text-[10px] px-1 py-0.2 rounded font-mono ${isActive ? 'bg-emerald-900/80 text-emerald-200' : 'bg-slate-800 text-slate-500'}`}>
                {item.badge}
              </span>
            </button>
          );
        })}
      </div>
    </header>
  );
};
