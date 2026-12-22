/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  ScanSessionData, 
  AnomalyPoint 
} from '../types/geophysics';
import { TURKEY_HOTSPOTS, LocationPreset } from '../services/geophysicsData';
import { 
  MapPin, 
  Crosshair, 
  Navigation, 
  Check, 
  X, 
  Search, 
  Save, 
  Trash2, 
  ExternalLink, 
  Compass, 
  Layers, 
  ShieldCheck, 
  Sparkles,
  Download,
  Share2,
  Copy,
  ChevronRight,
  Globe2,
  Bookmark
} from 'lucide-react';
import { audioService } from '../services/audioService';
import { generateKML, triggerDownload } from '../services/kmlGpzService';

interface LocationCoordinateSystemModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: ScanSessionData;
  onUpdateLocation: (newLat: number, newLng: number, newName: string) => void;
}

export interface SavedBookmark {
  id: string;
  name: string;
  province: string;
  lat: number;
  lng: number;
  targetFocus: string;
  dateAdded: string;
}

export const LocationCoordinateSystemModal: React.FC<LocationCoordinateSystemModalProps> = ({
  isOpen,
  onClose,
  session,
  onUpdateLocation,
}) => {
  // Input fields
  const [addressName, setAddressName] = useState<string>(session.locationName);
  const [latInput, setLatInput] = useState<string>(session.centerLat.toFixed(5));
  const [lngInput, setLngInput] = useState<string>(session.centerLng.toFixed(5));
  const [altitudeMInput, setAltitudeMInput] = useState<number>(742);
  const [soilType, setSoilType] = useState<string>('kirec_tasi');

  // Search input for quick lookup
  const [searchQuery, setSearchQuery] = useState<string>('');

  // DMS Conversion States
  const [dmsLat, setDmsLat] = useState<string>('');
  const [dmsLng, setDmsLng] = useState<string>('');
  const [utmZone, setUtmZone] = useState<string>('UTM Zon 36N');
  const [utmEastingNorthing, setUtmEastingNorthing] = useState<string>('');

  // Validation State
  const [isValid, setIsValid] = useState<boolean>(true);
  const [isInTurkey, setIsInTurkey] = useState<boolean>(true);
  const [validationMessage, setValidationMessage] = useState<string>('');

  // Saved Bookmarks List (from LocalStorage + Default Turkish Hotspots)
  const [savedBookmarks, setSavedBookmarks] = useState<SavedBookmark[]>(() => {
    try {
      const stored = localStorage.getItem('scorpion_saved_coordinates');
      if (stored) return JSON.parse(stored);
    } catch {
      // fallback
    }
    return TURKEY_HOTSPOTS.map(h => ({
      id: h.id,
      name: h.name,
      province: h.province,
      lat: h.lat,
      lng: h.lng,
      targetFocus: h.targetFocus,
      dateAdded: 'Sistem Noktası',
    }));
  });

  const [copyFeedback, setCopyFeedback] = useState<boolean>(false);

  // Synchronize when opened with current session
  useEffect(() => {
    if (isOpen) {
      setAddressName(session.locationName);
      setLatInput(session.centerLat.toFixed(5));
      setLngInput(session.centerLng.toFixed(5));
    }
  }, [isOpen, session]);

  // Convert decimal to DMS
  const toDMS = (val: number, isLat: boolean): string => {
    const dir = isLat ? (val >= 0 ? 'N' : 'S') : (val >= 0 ? 'E' : 'W');
    const abs = Math.abs(val);
    const deg = Math.floor(abs);
    const minFloat = (abs - deg) * 60;
    const min = Math.floor(minFloat);
    const sec = ((minFloat - min) * 60).toFixed(1);
    return `${deg}° ${min}' ${sec}" ${dir}`;
  };

  // Live validator & coordinate calculation
  useEffect(() => {
    const lat = parseFloat(latInput.replace(',', '.').trim());
    const lng = parseFloat(lngInput.replace(',', '.').trim());

    if (isNaN(lat) || isNaN(lng)) {
      setIsValid(false);
      setValidationMessage('Geçersiz sayısal koordinat formatı!');
      return;
    }

    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setIsValid(false);
      setValidationMessage('Enlem [-90, +90] veya Boylam [-180, +180] aralığı dışında!');
      return;
    }

    const inTurkey = lat >= 35.8 && lat <= 42.2 && lng >= 25.6 && lng <= 44.8;
    setIsValid(true);
    setIsInTurkey(inTurkey);

    // DMS
    setDmsLat(toDMS(lat, true));
    setDmsLng(toDMS(lng, false));

    // UTM Zone
    const zoneNum = Math.floor((lng + 180) / 6) + 1;
    const zStr = `UTM Zon ${zoneNum}N (WGS-84)`;
    setUtmZone(zStr);

    const approxEasting = Math.round(500000 + (lng - (zoneNum * 6 - 183)) * 88000);
    const approxNorthing = Math.round(lat * 110574);
    setUtmEastingNorthing(`Doğu (X): ${approxEasting.toLocaleString()}m, Kuzey (Y): ${approxNorthing.toLocaleString()}m`);

    setValidationMessage(
      inTurkey 
        ? '✓ Geçerli Türkiye Koordinatı ve Adres Tanımı' 
        : '✓ Geçerli Küresel Koordinat ve Adres Tanımı'
    );
  }, [latInput, lngInput]);

  if (!isOpen) return null;

  // Apply new coordinates to app
  const handleApplyLocation = () => {
    const lat = parseFloat(latInput.replace(',', '.').trim());
    const lng = parseFloat(lngInput.replace(',', '.').trim());
    if (!isNaN(lat) && !isNaN(lng)) {
      onUpdateLocation(lat, lng, addressName.trim() || `GPS (${lat.toFixed(5)}°N, ${lng.toFixed(5)}°E)`);
      audioService.playRadarPing(980);
      audioService.playMetalChirp(92);
      onClose();
    }
  };

  // Save current coordinates to bookmarks
  const handleSaveToBookmarks = () => {
    const lat = parseFloat(latInput.replace(',', '.').trim());
    const lng = parseFloat(lngInput.replace(',', '.').trim());
    if (isNaN(lat) || isNaN(lng)) return;

    const newBookmark: SavedBookmark = {
      id: `bm-${Date.now()}`,
      name: addressName.trim() || `Özel Parsel (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      province: isInTurkey ? 'Türkiye' : 'Küresel',
      lat,
      lng,
      targetFocus: 'Kullanıcı Özel Jeofizik Alanı',
      dateAdded: new Date().toLocaleDateString('tr-TR'),
    };

    const updated = [newBookmark, ...savedBookmarks];
    setSavedBookmarks(updated);
    try {
      localStorage.setItem('scorpion_saved_coordinates', JSON.stringify(updated));
    } catch {
      // ignore
    }
    audioService.playRadarPing(850);
  };

  // Delete Bookmark
  const handleDeleteBookmark = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const filtered = savedBookmarks.filter(b => b.id !== id);
    setSavedBookmarks(filtered);
    try {
      localStorage.setItem('scorpion_saved_coordinates', JSON.stringify(filtered));
    } catch {
      // ignore
    }
  };

  // Select Bookmark
  const handleSelectBookmark = (b: SavedBookmark) => {
    setAddressName(b.name);
    setLatInput(b.lat.toFixed(5));
    setLngInput(b.lng.toFixed(5));
    audioService.playRadarPing(750);
  };

  // Copy coordinates string
  const handleCopyCoordinates = () => {
    const str = `${latInput}, ${lngInput} (${addressName})`;
    navigator.clipboard.writeText(str);
    setCopyFeedback(true);
    audioService.playRadarPing(800);
    setTimeout(() => setCopyFeedback(false), 2500);
  };

  // Export KML
  const handleDownloadKML = () => {
    const kml = generateKML(session);
    triggerDownload(kml, `Scorpion_${addressName.replace(/\s+/g, '_')}.kmz`, 'application/vnd.google-earth.kmz');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border-2 border-emerald-500/80 bg-[#090f1d] shadow-2xl text-slate-200 font-sans p-4 sm:p-6 space-y-4">
        
        {/* Modal Top Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 p-[1px] flex items-center justify-center shadow-lg">
              <div className="w-full h-full bg-[#070b14] rounded-xl flex items-center justify-center text-emerald-400">
                <MapPin className="w-5 h-5" />
              </div>
            </div>
            <div>
              <div className="font-tech text-white font-extrabold text-base sm:text-lg tracking-wider uppercase flex items-center gap-2">
                <span>KONUM, ADRES &amp; KORDİNAT SİSTEMİ</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950 border border-emerald-500 text-emerald-300 font-mono font-bold">
                  WGS-84 / UTM
                </span>
              </div>
              <div className="text-slate-400 text-xs font-data">
                Yeni konum oluşturma, adres doğrulama, format dönüştürme ve araziye kilitlenme
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ========================================================================= */}
        {/* SECTION 1: YENİ KONUM VE ADRES BİLGİLERİ OLUŞTURMA                         */}
        {/* ========================================================================= */}
        <div className="p-3.5 rounded-xl bg-[#0b1322] border border-emerald-900/60 shadow-lg space-y-3 font-data text-xs">
          <div className="font-tech text-emerald-400 font-bold tracking-wide uppercase text-xs flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>1. Konum &amp; Adres Tanımı Oluştur:</span>
          </div>

          <div>
            <label className="text-[11px] text-slate-300 font-semibold mb-1 block">
              Konum / Parsel / Saha Adı:
            </label>
            <input
              type="text"
              value={addressName}
              onChange={(e) => setAddressName(e.target.value)}
              placeholder="Örn: Aksaray Güzelyurt Manastır Vadisi, Derinkuyu Mevkii..."
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Coordinates (Decimal Lat & Lng) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-slate-300 font-semibold mb-1 flex items-center justify-between">
                <span>Enlem (Latitude °N):</span>
                <span className="text-[10px] text-cyan-400 font-mono">Ondalık Derece</span>
              </label>
              <input
                type="text"
                value={latInput}
                onChange={(e) => setLatInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs font-mono focus:border-emerald-500 focus:outline-none font-bold"
                placeholder="38.37340"
              />
            </div>

            <div>
              <label className="text-[11px] text-slate-300 font-semibold mb-1 flex items-center justify-between">
                <span>Boylam (Longitude °E):</span>
                <span className="text-[10px] text-cyan-400 font-mono">Ondalık Derece</span>
              </label>
              <input
                type="text"
                value={lngInput}
                onChange={(e) => setLngInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs font-mono focus:border-emerald-500 focus:outline-none font-bold"
                placeholder="34.73500"
              />
            </div>
          </div>

          {/* Additional Geodetic Specs */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="text-[10px] text-slate-400 mb-1 block">Tahmini İrtifa (Kot):</label>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-cyan-300 font-mono">
                <Compass className="w-3.5 h-3.5 text-cyan-400" />
                <span>{altitudeMInput} Metre (Denizden)</span>
              </div>
            </div>

            <div>
              <label className="text-[10px] text-slate-400 mb-1 block">Jeolojik Zemin Formasyonu:</label>
              <select
                value={soilType}
                onChange={(e) => setSoilType(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-xs focus:border-emerald-500 focus:outline-none"
              >
                <option value="kirec_tasi">Kalker / Kireçtaşı (Kaya Mezar)</option>
                <option value="tuf_kaya">Tüf / Volkanik Kaya (Kapadokya)</option>
                <option value="bazalt">Bazalt / Sert Magmatik</option>
                <option value="aluvyon">Alüvyal Toprak / Vadi Tabanı</option>
                <option value="kumtasi">Kumtaşı / Sedimanter</option>
              </select>
            </div>
          </div>

          {/* Format Conversions Card (DMS & UTM) */}
          <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span>DMS (Derece-Dakika-Saniye):</span>
              <span className="text-amber-400 font-semibold">{dmsLat} • {dmsLng}</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>Projeksiyon &amp; UTM Zon:</span>
              <span className="text-cyan-400 font-semibold">{utmZone}</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>Metrik Koordinatlar:</span>
              <span className="text-slate-300">{utmEastingNorthing}</span>
            </div>
          </div>

          {/* Validation Status Badge */}
          <div className={`p-2 rounded-lg border text-xs font-semibold flex items-center justify-between ${
            isValid 
              ? 'bg-emerald-950/80 border-emerald-500 text-emerald-300' 
              : 'bg-red-950/80 border-red-500 text-red-300'
          }`}>
            <div className="flex items-center gap-2">
              {isValid ? <Check className="w-4 h-4 text-emerald-400" /> : <X className="w-4 h-4 text-red-400" />}
              <span>{validationMessage}</span>
            </div>
            <span className="text-[10px] font-mono opacity-80">
              {isInTurkey ? 'TÜRKİYE BÖLGESİ' : 'DÜNYA / KÜRESEL'}
            </span>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* SECTION 2: HIZLI UYGULA, KAYDET VE DIŞA AKTAR                              */}
        {/* ========================================================================= */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-data text-xs">
          <button
            onClick={handleApplyLocation}
            className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-tech font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/80 border border-emerald-400/50 transition-all active:scale-98"
          >
            <Crosshair className="w-4 h-4 text-white" />
            <span>KONUMU ARAZİYE UYGULA</span>
          </button>

          <button
            onClick={handleSaveToBookmarks}
            className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-amber-500 text-amber-300 font-tech font-bold text-xs flex items-center justify-center gap-2 transition-all"
          >
            <Bookmark className="w-4 h-4 text-amber-400" />
            <span>KAYITLI PARSELLERE EKLE</span>
          </button>

          <button
            onClick={handleCopyCoordinates}
            className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white font-tech font-bold text-xs flex items-center justify-center gap-2 transition-all"
          >
            {copyFeedback ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-cyan-400" />}
            <span>{copyFeedback ? 'KOPYALANDI!' : 'KOORDİNATI KOPYALA'}</span>
          </button>
        </div>

        {/* ========================================================================= */}
        {/* SECTION 3: KAYITLI PARSELLER VE TÜRKİYE SICAK NOKTALARI LİSTESİ           */}
        {/* ========================================================================= */}
        <div className="p-3.5 rounded-xl bg-[#070c17] border border-slate-800 space-y-2.5 font-data text-xs">
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
            <span className="font-tech text-white font-bold uppercase text-xs flex items-center gap-1.5">
              <Bookmark className="w-4 h-4 text-amber-400" />
              <span>Kayıtlı Konumlar &amp; Türkiye Arkeolojik Sit Alanları:</span>
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              {savedBookmarks.length} Kayıtlı Konum
            </span>
          </div>

          <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
            {savedBookmarks.map((bm) => (
              <div
                key={bm.id}
                onClick={() => handleSelectBookmark(bm)}
                className="p-2 rounded-lg bg-slate-900/80 hover:bg-emerald-950/70 border border-slate-800 hover:border-emerald-500 cursor-pointer transition-all flex items-center justify-between group"
              >
                <div className="min-w-0">
                  <div className="font-tech text-white group-hover:text-emerald-300 font-bold text-xs truncate flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                    <span>{bm.name}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono truncate mt-0.5">
                    {bm.lat.toFixed(5)}°N, {bm.lng.toFixed(5)}°E • {bm.province} • <span className="text-cyan-400">{bm.targetFocus}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateLocation(bm.lat, bm.lng, bm.name);
                      audioService.playRadarPing(900);
                      onClose();
                    }}
                    className="px-2 py-1 rounded bg-emerald-950 border border-emerald-600 text-emerald-300 hover:bg-emerald-600 hover:text-white text-[10px] font-bold transition-all"
                  >
                    Git →
                  </button>
                  {bm.dateAdded !== 'Sistem Noktası' && (
                    <button
                      onClick={(e) => handleDeleteBookmark(bm.id, e)}
                      className="p-1 text-slate-500 hover:text-red-400 rounded"
                      title="Sil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Modal Bottom Actions */}
        <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs font-data">
          <button
            onClick={handleDownloadKML}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Google Earth KMZ İndir</span>
          </button>

          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};
