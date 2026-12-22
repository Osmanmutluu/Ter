/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ScanSessionData, AnomalyPoint } from '../types/geophysics';

/**
 * Generates Google Earth compliant KML 2.2 XML string
 */
export function generateKML(session: ScanSessionData): string {
  const { centerLat, centerLng, title, points, gridWidthMeters, gridLengthMeters, maxDepthMeters } = session;

  // Conversion: 1 deg lat approx 111,320m, lng approx 111,320 * cos(lat)
  const latMeters = 111320;
  const lngMeters = 111320 * Math.cos((centerLat * Math.PI) / 180);

  const halfW = (gridWidthMeters / 2) / lngMeters;
  const halfH = (gridLengthMeters / 2) / latMeters;

  const nw = `${(centerLng - halfW).toFixed(6)},${(centerLat + halfH).toFixed(6)},0`;
  const ne = `${(centerLng + halfW).toFixed(6)},${(centerLat + halfH).toFixed(6)},0`;
  const se = `${(centerLng + halfW).toFixed(6)},${(centerLat - halfH).toFixed(6)},0`;
  const sw = `${(centerLng - halfW).toFixed(6)},${(centerLat - halfH).toFixed(6)},0`;

  const anomalyPlacemarks = points.map((pt, idx) => {
    // Relative offset from grid center
    const dLng = ((pt.x - gridWidthMeters / 2) / lngMeters);
    const dLat = ((pt.y - gridLengthMeters / 2) / latMeters);
    const ptLng = (centerLng + dLng).toFixed(6);
    const ptLat = (centerLat + dLat).toFixed(6);
    // Negative altitude for subterranean
    const subAlt = (-pt.depth).toFixed(1);

    const styleMap: Record<string, { color: string; icon: string }> = {
      'ALTIN_DEGERLI_METAL': { color: 'ff00d7ff', icon: 'http://maps.google.com/mapfiles/kml/shapes/star.png' },
      'ODA_MEZAR_BOSLUK': { color: 'ffffaa00', icon: 'http://maps.google.com/mapfiles/kml/shapes/square.png' },
      'TUNEL_GALERI': { color: 'ff00aaff', icon: 'http://maps.google.com/mapfiles/kml/shapes/polygon.png' },
      'DEMIR_FERROMANYETIK': { color: 'ff5555ff', icon: 'http://maps.google.com/mapfiles/kml/shapes/triangle.png' },
      'SU_NEMLI_TABAKA': { color: 'ffff5500', icon: 'http://maps.google.com/mapfiles/kml/shapes/water.png' },
    };
    const style = styleMap[pt.classification] || { color: 'ff00ff00', icon: 'http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png' };

    return `
    <Placemark id="anomaly_${idx}">
      <name>${pt.classification.replace(/_/g, ' ')} [${pt.depth.toFixed(1)}m]</name>
      <description><![CDATA[
        <div style="font-family:sans-serif; font-size:13px; color:#222;">
          <h3 style="margin:0 0 8px 0; color:#b45309;">SCORPION JEOFİZİK HEDEF ANALİZİ</h3>
          <p><b>Hedef Türü:</b> ${pt.classification}</p>
          <p><b>Derinlik:</b> ${pt.depth.toFixed(2)} Metre (Maks: 50m)</p>
          <p><b>Sinyal Gücü:</b> %${pt.signalStrength}</p>
          <p><b>Manyetik Anomali:</b> ${pt.magneticAnomalyNt} nT</p>
          <p><b>Özdirenç (Rezistivite):</b> ${pt.resistivityOhmM} Ω·m</p>
          <p><b>Kızılötesi Termal:</b> Δ${pt.thermalIRDeltaC.toFixed(1)} °C</p>
          <p><b>Güvenilirlik Oranı:</b> %${pt.confidence}</p>
          <p><b>Açıklama:</b> ${pt.description}</p>
          <hr style="border:0; border-top:1px solid #ccc;"/>
          <small>Scorpion Sentinel-Landsat Subsurface Radar System</small>
        </div>
      ]]></description>
      <Style>
        <IconStyle>
          <color>${style.color}</color>
          <scale>1.2</scale>
          <Icon><href>${style.icon}</href></Icon>
        </IconStyle>
      </Style>
      <Point>
        <altitudeMode>relativeToGround</altitudeMode>
        <coordinates>${ptLng},${ptLat},${subAlt}</coordinates>
      </Point>
    </Placemark>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${title} - Scorpion Yeraltı Tarama</name>
    <open>1</open>
    <description>Scorpion Yeraltı Görüntüleme &amp; Jeofizik Analiz Raporu - Max Derinlik: ${maxDepthMeters}m</description>

    <!-- Grid Bounding Polygon -->
    <Style id="gridBoxStyle">
      <LineStyle>
        <color>ff00ff00</color>
        <width>3</width>
      </LineStyle>
      <PolyStyle>
        <color>3300ff00</color>
      </PolyStyle>
    </Style>

    <Placemark>
      <name>Scorpion Tarama Alanı (${gridWidthMeters}m x ${gridLengthMeters}m)</name>
      <styleUrl>#gridBoxStyle</styleUrl>
      <Polygon>
        <altitudeMode>clampToGround</altitudeMode>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>
              ${nw}
              ${ne}
              ${se}
              ${sw}
              ${nw}
            </coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>
    </Placemark>

    <!-- Subsurface Anomalies -->
    ${anomalyPlacemarks}
  </Document>
</kml>`;
}

/**
 * Generates GPZ (Geophysical Project Zip/JSON format)
 */
export function generateGPZ(session: ScanSessionData): string {
  const payload = {
    format: 'SCORPION_GPZ_V5',
    software: 'Scorpion Underground Geospatial Subsurface Scanner',
    version: '2026.4.2-PRO',
    generatedAt: new Date().toISOString(),
    session,
    systemSpecs: {
      radarType: 'Stepped-Frequency Continuous Wave (SFCW) + VLF + Thermal NIR/SWIR',
      depthRangeMeters: [0, 50],
      frequencyRangeKhz: [3, 900000],
      satelliteBandsSupported: ['Sentinel-2A/B B02-B12', 'Landsat-8/9 OLI/TIRS', 'Google Earth Optical'],
    }
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Generates Surfer / Voxler ASCII Grid DAT/CSV format
 */
export function generateSurferGridCSV(session: ScanSessionData): string {
  let csv = 'X_METERS,Y_METERS,DEPTH_METERS,MAG_NT,RESISTIVITY_OHM_M,THERMAL_C,CONFIDENCE_PCT,CLASSIFICATION\n';
  
  session.points.forEach(p => {
    csv += `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.depth.toFixed(2)},${p.magneticAnomalyNt},${p.resistivityOhmM},${p.thermalIRDeltaC.toFixed(2)},${p.confidence},"${p.classification}"\n`;
  });

  return csv;
}

/**
 * Helper to download raw text content as file
 */
export function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
