/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ScanSessionData, AnomalyPoint } from '../types/geophysics';

export interface LocationPreset {
  id: string;
  name: string;
  province: string;
  lat: number;
  lng: number;
  targetFocus: string;
  depthEstimate: string;
  historicalContext: string;
}

export const TURKEY_HOTSPOTS: LocationPreset[] = [
  {
    id: 'derinkuyu',
    name: 'Derinkuyu Yeraltı Şehri Çevresi',
    province: 'Nevşehir (Kapadokya)',
    lat: 38.3734,
    lng: 34.7350,
    targetFocus: 'Çok Katlı Tünel Sistemi & Oda Boşlukları',
    depthEstimate: '3.5m - 42.0m',
    historicalContext: 'Tüf kayalara oyulmuş 8 katlı yeraltı galerileri, havalandırma bacaları ve gizli kapılar.',
  },
  {
    id: 'frig_vadisi',
    name: 'Frig Vadisi Kaya Mezarları & Tümülüs',
    province: 'Afyon / Eskişehir',
    lat: 39.0682,
    lng: 30.5284,
    targetFocus: 'Oda Mezar, Bronz/Altın Adaklar & Boşluk',
    depthEstimate: '2.8m - 18.5m',
    historicalContext: 'M.Ö. 8. yüzyıl Frig krallık mezar odaları, taş lahitler ve dromos tünel girişleri.',
  },
  {
    id: 'gobeklitepe',
    name: 'Göbeklitepe Arkeolojik Jeofizik Hattı',
    province: 'Şanlıurfa',
    lat: 37.2232,
    lng: 38.9224,
    targetFocus: 'Monolit Taş Duvarlar & Kireçtaşı Platform',
    depthEstimate: '1.8m - 12.0m',
    historicalContext: '12.000 yıllık T-şekilli dikilitaşlar ve henüz açılmamış dairesel tapınak yapıları.',
  },
  {
    id: 'catalhoyuk',
    name: 'Çatalhöyük Neolitik Höyük Sahası',
    province: 'Konya',
    lat: 37.6675,
    lng: 32.8283,
    targetFocus: 'Kerpiç Duvar Temelleri & Zemin Altı Boşluklar',
    depthEstimate: '1.2m - 16.0m',
    historicalContext: 'Dünyanın en eski kentsel yerleşimlerinden, üst üste binen 18 yapı katmanı.',
  },
  {
    id: 'efes',
    name: 'Efes Antik Kenti Yamaç Evleri Çevresi',
    province: 'İzmir / Selçuk',
    lat: 37.9405,
    lng: 27.3414,
    targetFocus: 'Su Kemeri Tüneli, Mahzen & Metal Sikkeler',
    depthEstimate: '2.5m - 22.0m',
    historicalContext: 'Roma dönemi lüks konutlar, yer altı drenaj tonozları ve antik altın/gümüş sikkeler.',
  },
  {
    id: 'truva',
    name: 'Truva (Troy) VI & VII Katmanları',
    province: 'Çanakkale / Tevfikiye',
    lat: 39.9574,
    lng: 26.2389,
    targetFocus: 'Kiklopik Savunma Duvarları & Yeraltı Sarnıcı',
    depthEstimate: '4.0m - 26.5m',
    historicalContext: 'Tunç çağı kraliyet hazineleri ve sarp taş temel tahkimatları.',
  },
  {
    id: 'aksaray_ihlara',
    name: 'Ihlara Vadisi & Saratlı Yeraltı Şehri',
    province: 'Aksaray',
    lat: 38.2389,
    lng: 34.3012,
    targetFocus: 'Çok Katlı Kaya Kiliseleri, Sığınak Odaları & Tünel',
    depthEstimate: '2.5m - 38.0m',
    historicalContext: 'Melendiz çayı boyunca tüf kayalara oyulmuş manastırlar, gizli tünel geçitleri ve 7 katlı Saratlı yeraltı sığınakları.',
  },
  {
    id: 'aksaray_asikli',
    name: 'Aşıklı Höyük Neolitik Yerleşimi',
    province: 'Aksaray / Kızılkaya',
    lat: 38.3486,
    lng: 34.2302,
    targetFocus: 'Kerpiç Mimari Temelleri & Antik Bakır İşliği',
    depthEstimate: '1.5m - 14.0m',
    historicalContext: 'M.Ö. 8200 Neolitik döneme ait Anadolu\'nun en eski yerleşim katmanı ve erken metalürji ocakları.',
  },
  {
    id: 'nemrut',
    name: 'Nemrut Dağı Tümülüsü & Kutsal Alan',
    province: 'Adıyaman / Kahta',
    lat: 37.9806,
    lng: 38.7408,
    targetFocus: 'Kırma Taş Yığma Tümülüs & Kral Antiochos Mezar Odası',
    depthEstimate: '6.0m - 50.0m',
    historicalContext: 'Kommagene Krallığı anıt heykelleri ve yığma taş tümülüs altında henüz girilmemiş krallık mezar tonozu.',
  },
  {
    id: 'van_urartu',
    name: 'Van Kalesi & Çavuştepe Urartu Krallığı',
    province: 'Van',
    lat: 38.5014,
    lng: 43.3400,
    targetFocus: 'Kiklopik Sur Temelleri, Bronz Adaklar & Sarnıç',
    depthEstimate: '3.0m - 28.0m',
    historicalContext: 'Urartu krallarının kaya mezarları, çivi yazılı steller ve bronz maden işleme depoları.',
  },
  {
    id: 'mardin_dara',
    name: 'Dara Antik Kenti Yeraltı Zindanları',
    province: 'Mardin',
    lat: 37.1772,
    lng: 40.9525,
    targetFocus: 'Devasa Kaya Sarnıçları & Mezar Galerileri',
    depthEstimate: '5.0m - 48.0m',
    historicalContext: 'Doğu Roma askeri garnizon kenti, 50m derinliğe inen kaya sarnıç tonozları.',
  },
];

/**
 * Creates a synthetic yet physically grounded 2D radargram matrix (depth 0-50m)
 */
export function generateRadargramMatrix(widthSteps: number = 40, depthSteps: number = 50): number[][] {
  const matrix: number[][] = [];
  for (let d = 0; d < depthSteps; d++) {
    const row: number[] = [];
    const depthMeters = (d / depthSteps) * 50;

    for (let x = 0; x < widthSteps; x++) {
      // Natural geological strata reflection decay
      let val = Math.sin((x * 0.4) + (d * 0.2)) * 12 + Math.cos(d * 0.5) * 8;
      // High frequency ground clutter in top 2 meters
      if (depthMeters < 2.5) {
        val += (Math.random() - 0.5) * 25;
      }

      // Anomaly 1: Precious Metal target at x=14, depth=4.2m
      const distMetal = Math.hypot(x - 14, depthMeters - 4.2);
      if (distMetal < 2.2) {
        val += (1 - distMetal / 2.2) * 85;
      }

      // Anomaly 2: Burial Chamber / Cavity (Boşluk/Oda) at x=26, depth=7.8m
      const distCavity = Math.hypot((x - 26) * 0.8, (depthMeters - 7.8) * 1.2);
      if (distCavity < 3.5) {
        // Void causes phase inversion / negative reflection boundary
        val += (distCavity < 1.8 ? -65 : 45);
      }

      // Anomaly 3: Deep Tunnel / Aqueduct at x=20, depth=18.5m
      const distTunnel = Math.hypot((x - 20) * 0.7, (depthMeters - 18.5));
      if (distTunnel < 3.8) {
        val += (distTunnel < 2.0 ? -50 : 38);
      }

      // Anomaly 4: Natural karst cave cavern at depth 34m
      const distDeepCave = Math.hypot((x - 32) * 0.5, (depthMeters - 34.0) * 0.6);
      if (distDeepCave < 4.0) {
        val += (distDeepCave < 2.5 ? -40 : 30);
      }

      // Normalize between -100 and +100
      row.push(Math.max(-100, Math.min(100, Math.round(val))));
    }
    matrix.push(row);
  }
  return matrix;
}

/**
 * Creates 3D Voxel dataset
 */
export function generateVoxelGrid(dimX: number = 16, dimY: number = 16, dimZ: number = 20) {
  const voxels: { x: number; y: number; z: number; density: number; classification?: AnomalyPoint['classification'] }[] = [];

  for (let z = 0; z < dimZ; z++) {
    const depthMeters = (z / dimZ) * 50;

    for (let y = 0; y < dimY; y++) {
      for (let x = 0; x < dimX; x++) {
        let density = 0.45 + (z / dimZ) * 0.35 + (Math.sin(x * 0.5) * Math.cos(y * 0.5)) * 0.08;
        let classification: AnomalyPoint['classification'] | undefined = undefined;

        // Metal hoard at x: 6, y: 7, z: 2 (depth ~5m)
        const dMetal = Math.hypot(x - 6, y - 7, z - 2);
        if (dMetal < 1.5) {
          density = 0.98;
          classification = 'ALTIN_DEGERLI_METAL';
        }

        // Stone chamber room at x: 10..13, y: 9..12, z: 3..5 (depth ~8-12m)
        if (x >= 10 && x <= 13 && y >= 9 && y <= 12 && z >= 3 && z <= 5) {
          // Hollow interior
          if (x > 10 && x < 13 && y > 9 && y < 12 && z > 3 && z < 5) {
            density = 0.05; // void
            classification = 'ODA_MEZAR_BOSLUK';
          } else {
            density = 0.82; // stone perimeter wall
            classification = 'DOGAL_KAYA_MINERAL';
          }
        }

        // Subsurface Tunnel passing diagonally at z: 7..8 (depth ~18m)
        const dTunnel = Math.abs(x - y);
        if (dTunnel < 1.5 && (z === 7 || z === 8)) {
          density = 0.08;
          classification = 'TUNEL_GALERI';
        }

        // Deep mineral / iron vein at z: 14 (depth ~35m)
        const dIron = Math.hypot(x - 4, y - 12, z - 14);
        if (dIron < 1.8) {
          density = 0.88;
          classification = 'DEMIR_FERROMANYETIK';
        }

        voxels.push({ x, y, z, density, classification });
      }
    }
  }

  return { dimX, dimY, dimZ, voxels };
}

/**
 * Creates default active session initialized around Cappadocia (or customizable)
 */
export function createDefaultSession(preset: LocationPreset = TURKEY_HOTSPOTS[0]): ScanSessionData {
  const points: AnomalyPoint[] = [
    {
      id: 'anom-1',
      x: 14.2,
      y: 18.5,
      depth: 4.2,
      width: 0.8,
      length: 0.8,
      height: 0.6,
      classification: 'ALTIN_DEGERLI_METAL',
      signalStrength: 94,
      magneticAnomalyNt: 1840,
      resistivityOhmM: 0.08,
      thermalIRDeltaC: 3.4,
      acousticVelocityMs: 3200,
      vlfPhaseDeg: 78,
      confidence: 96,
      description: 'Yüksek iletkenlikli altın/değerli metal sikke veya adak küpü odaklanması. Çift kutuplu manyetik tepe.',
    },
    {
      id: 'anom-2',
      x: 26.0,
      y: 22.0,
      depth: 7.8,
      width: 4.5,
      length: 5.2,
      height: 2.8,
      classification: 'ODA_MEZAR_BOSLUK',
      signalStrength: 88,
      magneticAnomalyNt: -640,
      resistivityOhmM: 4500,
      thermalIRDeltaC: -2.8,
      acousticVelocityMs: 340,
      vlfPhaseDeg: -42,
      confidence: 92,
      description: 'Yontma taş duvarlı tonozlu oda mezar / sığınak boşluğu. Dielektrik sabiti ε=1.0 hava boşluğu teyit edildi.',
    },
    {
      id: 'anom-3',
      x: 20.0,
      y: 35.0,
      depth: 18.5,
      width: 2.2,
      length: 18.0,
      height: 2.0,
      classification: 'TUNEL_GALERI',
      signalStrength: 81,
      magneticAnomalyNt: -420,
      resistivityOhmM: 3800,
      thermalIRDeltaC: -1.9,
      acousticVelocityMs: 410,
      vlfPhaseDeg: -35,
      confidence: 89,
      description: 'Güneydoğu eksenli uzanan antik su galerisi ve bağlantı tüneli. Yanal radar kırınım hiperbolleri mevcut.',
    },
    {
      id: 'anom-4',
      x: 8.5,
      y: 12.0,
      depth: 3.1,
      width: 1.2,
      length: 1.5,
      height: 0.8,
      classification: 'DEMIR_FERROMANYETIK',
      signalStrength: 76,
      magneticAnomalyNt: 2450,
      resistivityOhmM: 12,
      thermalIRDeltaC: 1.2,
      acousticVelocityMs: 4800,
      vlfPhaseDeg: 84,
      confidence: 88,
      description: 'Ferromanyetik demir cürufu, kılıç veya demir kapı aksamı anomalisi. Güçlü dipol manyetik alan.',
    },
    {
      id: 'anom-lahit',
      x: 18.2,
      y: 14.5,
      depth: 5.8,
      width: 2.4,
      length: 1.4,
      height: 1.2,
      classification: 'LAHIT_KAYA_MEZAR',
      signalStrength: 91,
      magneticAnomalyNt: 1220,
      resistivityOhmM: 1450,
      thermalIRDeltaC: 2.1,
      acousticVelocityMs: 2800,
      vlfPhaseDeg: 55,
      confidence: 94,
      description: 'Taş oyma lahit / kral mezarı sarkofajı. İçerisinde metalik adak ve takı yansımaları tespit edildi.',
    },
    {
      id: 'anom-5',
      x: 32.0,
      y: 10.5,
      depth: 34.0,
      width: 8.0,
      length: 12.0,
      height: 6.5,
      classification: 'ODA_MEZAR_BOSLUK',
      signalStrength: 72,
      magneticAnomalyNt: -780,
      resistivityOhmM: 6200,
      thermalIRDeltaC: -4.1,
      acousticVelocityMs: 320,
      vlfPhaseDeg: -55,
      confidence: 85,
      description: 'Derin karstik doğal mağara / yeraltı salonu. 50m SFCW radar frekans penetrasyonu ile tespit edildi.',
    },
  ];

  return {
    id: `scan-${preset.id}-${Date.now()}`,
    title: `Scorpion Jeofizik Tarama: ${preset.name}`,
    date: new Date().toLocaleDateString('tr-TR', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
    locationName: `${preset.name}, ${preset.province}`,
    centerLat: preset.lat,
    centerLng: preset.lng,
    maxDepthMeters: 50.0,
    gridWidthMeters: 40.0,
    gridLengthMeters: 40.0,
    soilType: 'kirec_tasi',
    dielectricConstant: 7.2,
    points,
    matrix2D: generateRadargramMatrix(40, 50),
    voxelGrid: generateVoxelGrid(16, 16, 20),
  };
}

/**
 * Creates 10x10 Grid with precise microTesla values matching MagPro / Scan Viewer screenshots
 */
export function generate10x10Grid(): {
  rows: number;
  cols: number;
  stepCm: number;
  maxMicroTesla: number;
  minMicroTesla: number;
  cells: { r: number; c: number; val: number; type?: 'metal' | 'void' | 'normal' }[];
} {
  const baseData = [
    [0.7,  2.4,  1.3,  0.1,  0.2,  5.8,  0.1,  0.4, -0.2,  2.5],
    [1.8, -2.7,  4.5,  3.5,  1.6,  5.2,  4.2,  1.8, -0.2,  1.0],
    [2.2,  1.4,  1.2,  6.8,  4.0, -23.0, -0.4,  2.4,  3.8,  0.6],
    [2.5, 33.8,  2.3,  6.9,  2.8, -19.6, -0.3,  0.8, -5.1,  1.4],
    [2.9, 31.4,  3.5,  1.1,  0.3, -21.3,  0.8,  0.4, -0.1,  0.6],
    [1.9, 32.6,  4.1,  2.4,  4.5, -19.0,  0.4,  2.0, -0.3,  1.7],
    [-0.6, 31.6, 3.6,  3.6,  2.7, -19.5, -0.8, -0.6,  0.2,  1.1],
    [1.8, 30.9,  0.8,  4.3,  1.8, -18.7,  2.9, -2.7,  0.6,  0.8],
    [2.6,  1.2,  1.7,  4.2,  4.4, -19.6, -0.1,  0.9,  2.1,  3.5],
    [0.0,  1.5,  4.4,  4.4,  2.2,  0.6, -3.1,  4.3,  2.7,  0.1],
  ];

  const cells: { r: number; c: number; val: number; type?: 'metal' | 'void' | 'normal' }[] = [];
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const val = baseData[r][c];
      let type: 'metal' | 'void' | 'normal' = 'normal';
      if (val >= 20.0) type = 'metal';
      else if (val <= -15.0) type = 'void';
      cells.push({ r, c, val, type });
    }
  }

  return {
    rows: 10,
    cols: 10,
    stepCm: 50,
    maxMicroTesla: 33.8,
    minMicroTesla: -23.0,
    cells,
  };
}
