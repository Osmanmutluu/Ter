/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { HeaderNav, ActiveModule } from './components/HeaderNav';
import { SatelliteMapModule } from './components/SatelliteMapModule';
import { Section2DModule } from './components/Section2DModule';
import { Volume3DModule } from './components/Volume3DModule';
import { Temporal4DModule } from './components/Temporal4DModule';
import { MultiLayer5DModule } from './components/MultiLayer5DModule';
import { Voxel3DModule } from './components/Voxel3DModule';
import { VoxlerAnalyzerModule } from './components/VoxlerAnalyzerModule';
import { FieldLiveScannerModule } from './components/FieldLiveScannerModule';
import { ApkCompilerGuideModal } from './components/ApkCompilerGuideModal';
import { LocationCoordinateSystemModal } from './components/LocationCoordinateSystemModal';
import { createDefaultSession, LocationPreset, TURKEY_HOTSPOTS } from './services/geophysicsData';
import { sensorService } from './services/sensorService';
import { ScanSessionData, SensorTelemetry } from './types/geophysics';
import { 
  Wifi, 
  BatteryMedium, 
  Activity, 
  Globe2, 
  HardDrive, 
  Layers, 
  Radio, 
  ShieldCheck 
} from 'lucide-react';

export default function App() {
  const [activeModule, setActiveModule] = useState<ActiveModule>('satellite_map');
  const [session, setSession] = useState<ScanSessionData>(() => createDefaultSession(TURKEY_HOTSPOTS[0]));
  const [telemetry, setTelemetry] = useState<SensorTelemetry>({
    compassHeading: 342,
    magneticFieldX: 21.4,
    magneticFieldY: -14.2,
    magneticFieldZ: 43.8,
    magneticTotalNt: 48950,
    frequencyHz: 14200,
    deviceAccX: 0,
    deviceAccY: 0,
    deviceAccZ: 9.81,
    stepCount: 0,
    isCalibrated: true,
    gpsAccuracy: 1.8,
  });
  const [isApkGuideOpen, setIsApkGuideOpen] = useState<boolean>(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState<boolean>(false);

  // Subscribe to live hardware/mobile sensors
  useEffect(() => {
    const unsubscribe = sensorService.subscribe((updated) => {
      setTelemetry(updated);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const handleSelectPreset = (preset: LocationPreset) => {
    const newSession = createDefaultSession(preset);
    setSession(newSession);
  };

  const handleUpdateLocation = (newLat: number, newLng: number, newName: string) => {
    setSession(prev => ({
      ...prev,
      centerLat: newLat,
      centerLng: newLng,
      locationName: newName,
    }));
  };

  return (
    <div className="min-h-screen bg-[#060a12] text-slate-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-black">
      {/* Top Header Navigation */}
      <HeaderNav
        activeModule={activeModule}
        setActiveModule={setActiveModule}
        session={session}
        telemetry={telemetry}
        onOpenApkGuide={() => setIsApkGuideOpen(true)}
        onOpenLocationModal={() => setIsLocationModalOpen(true)}
      />

      {/* Main Content Module Viewport */}
      <main className="flex-1 w-full max-w-[1720px] mx-auto p-2 sm:p-3 flex flex-col">
        {activeModule === 'satellite_map' && (
          <SatelliteMapModule
            session={session}
            onUpdateSession={setSession}
            onSelectPreset={handleSelectPreset}
            onOpenLocationModal={() => setIsLocationModalOpen(true)}
          />
        )}

        {activeModule === 'section_2d' && (
          <Section2DModule session={session} />
        )}

        {activeModule === 'volume_3d' && (
          <Volume3DModule session={session} />
        )}

        {activeModule === 'temporal_4d' && (
          <Temporal4DModule session={session} />
        )}

        {activeModule === 'multilayer_5d' && (
          <MultiLayer5DModule session={session} />
        )}

        {activeModule === 'voxel_3d' && (
          <Voxel3DModule session={session} />
        )}

        {activeModule === 'voxler_3d' && (
          <VoxlerAnalyzerModule session={session} />
        )}

        {activeModule === 'field_scanner' && (
          <FieldLiveScannerModule telemetry={telemetry} />
        )}
      </main>

      {/* Subterranean Footer Status Line */}
      <footer className="px-4 py-2 bg-[#05080e] border-t border-slate-900 text-slate-500 text-[11px] font-data flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="font-semibold">SCORPION RADAR MOTORU ÇALIŞIYOR</span>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1.5 text-slate-400">
            <Globe2 className="w-3.5 h-3.5 text-cyan-400" />
            <span>SENTINEL-2 &amp; LANDSAT-9 SENKRON</span>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-1.5 text-slate-400">
            <Radio className="w-3.5 h-3.5 text-amber-400" />
            <span>SFCW FREKANS ARALIĞI: 15 - 450 MHz</span>
          </div>
        </div>

        <div className="flex items-center gap-4 text-slate-400">
          <div className="flex items-center gap-1">
            <HardDrive className="w-3.5 h-3.5 text-slate-400" />
            <span>KML / KMZ / GPZ HAZIR</span>
          </div>
          <div className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>DERİNLİK SINIRI: 50.0m</span>
          </div>
          <div className="flex items-center gap-1 text-slate-300">
            <BatteryMedium className="w-3.5 h-3.5 text-emerald-400" />
            <span>%96 PİL</span>
          </div>
        </div>
      </footer>

      {/* Android APK Compiler Guide Modal */}
      <ApkCompilerGuideModal
        isOpen={isApkGuideOpen}
        onClose={() => setIsApkGuideOpen(false)}
      />

      {/* Konum & Kordinat & Adres Oluşturma Sistemi Modalı */}
      <LocationCoordinateSystemModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
        session={session}
        onUpdateLocation={handleUpdateLocation}
      />
    </div>
  );
}
