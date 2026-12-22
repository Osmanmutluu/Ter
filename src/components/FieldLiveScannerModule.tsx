/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { 
  SensorTelemetry, 
  ScanMode, 
  TargetClassification 
} from '../types/geophysics';
import { generate10x10Grid } from '../services/geophysicsData';
import { sensorService } from '../services/sensorService';
import { audioService } from '../services/audioService';
import { 
  Radar, 
  Play, 
  Square, 
  Compass, 
  Activity, 
  Footprints, 
  Radio, 
  RotateCcw, 
  Layers, 
  Zap, 
  Volume2, 
  VolumeX, 
  Sparkles,
  ShieldCheck,
  AlertCircle,
  Eye,
  Sliders,
  Settings,
  HelpCircle,
  Maximize2,
  Filter,
  Grid,
  TrendingUp,
  ArrowRight,
  Gauge,
  Navigation,
  Flame,
  CheckCircle2,
  Minimize2,
  ChevronRight,
  SlidersHorizontal
} from 'lucide-react';

interface FieldLiveScannerModuleProps {
  telemetry: SensorTelemetry;
}

export type MagLayerFilter = 'all' | 'room_cavity' | 'void_conduit' | 'tunnel_gallery' | 'sarcophagus_lahit' | 'gold_metal';

export const FieldLiveScannerModule: React.FC<FieldLiveScannerModuleProps> = ({ telemetry }) => {
  // Modes: 'grid_10x10_2d' | 'scan_viewer_3d' | 'inside_chamber_3d'
  const [viewMode, setViewMode] = useState<'grid_10x10_2d' | 'scan_viewer_3d' | 'inside_chamber_3d'>('grid_10x10_2d');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanMode, setScanMode] = useState<ScanMode>('zigzag');

  // Chamber 3D Walkthrough Refs & States
  const mountChamberRef = useRef<HTMLDivElement | null>(null);
  const chamberControlsRef = useRef<OrbitControls | null>(null);
  const [isChamberTorchOn, setIsChamberTorchOn] = useState<boolean>(true);
  const [isChamberFlashlightOn, setIsChamberFlashlightOn] = useState<boolean>(true);

  // =========================================================================
  // MAGPROSCAN ÖZELLİKLERİ: KAZANÇ, BALANS, DERİNLİK, VCO SES & POLARİTE
  // =========================================================================
  const [groundBalanceOffset, setGroundBalanceOffset] = useState<number>(0.0); // Zemin Sıfırlama (uT)
  const [sensitivityGain, setSensitivityGain] = useState<number>(1.0); // 0.5x - 3.0x
  const [noiseFilterLevel, setNoiseFilterLevel] = useState<'low' | 'med' | 'high'>('med');
  const [vcoSoundEnabled, setVcoSoundEnabled] = useState<boolean>(true);
  const [selectedLayer, setSelectedLayer] = useState<MagLayerFilter>('all');

  // Scan Viewer Dual Cut Sliders (Screenshot 8 & 9)
  const [voidCut, setVoidCut] = useState<number>(-4.27);
  const [metalCut, setMetalCut] = useState<number>(6.39);
  const [showGridLines, setShowGridLines] = useState<boolean>(true);

  // 10x10 Grid data (Screenshot 5, 7, 10)
  const [gridData, setGridData] = useState(() => generate10x10Grid());
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number; val: number } | null>({ r: 9, c: 9, val: 0.1 });

  // =========================================================================
  // ADIM ADIM ÇALIŞMA İZLEME (STEP-BY-STEP FIELD WALK TRACKING)
  // =========================================================================
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(99); // 0 to 99 (starts at cell 9,9 or 0,0)
  const [isAutoWalking, setIsAutoWalking] = useState<boolean>(false);
  const [walkSpeedMs, setWalkSpeedMs] = useState<number>(800); // ms per step
  const [walkedPath, setWalkedPath] = useState<Set<number>>(() => new Set([99]));
  const [stepDistanceMeters, setStepDistanceMeters] = useState<number>(50); // 50 cm per step

  // 3D Three.js WebGL canvas for Scan Viewer
  const mount3dRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const surfaceMeshRef = useRef<THREE.Mesh | null>(null);
  const gridHelperRef = useRef<THREE.GridHelper | null>(null);

  // Oscilloscope Canvas
  const oscCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [history, setHistory] = useState<number[]>(new Array(40).fill(48950));

  // Current step target alert
  const [detectedAnomaly, setDetectedAnomaly] = useState<{
    type: TargetClassification;
    depth: number;
    signal: number;
    title: string;
    reading: string;
    description: string;
  } | null>(null);

  // Calculate current active row & column from currentStepIndex (Zigzag or Parallel)
  const getCellFromStepIndex = (stepIdx: number): { r: number; c: number } => {
    const r = Math.floor(stepIdx / 10);
    let c = stepIdx % 10;
    if (scanMode === 'zigzag' && r % 2 === 1) {
      c = 9 - c; // reverse on odd rows for S-walk
    }
    return { r, c };
  };

  const activePosition = getCellFromStepIndex(currentStepIndex);
  const activeCellValue = (() => {
    const cell = gridData.cells.find(c => c.r === activePosition.r && c.c === activePosition.c);
    return cell ? cell.val : 0.0;
  })();

  // Calibrated differential reading (Delta B)
  const calibratedDeltaB = Number((activeCellValue - groundBalanceOffset).toFixed(1));

  // Play VCO Audio tone on step based on polarity & reading
  const playVcoStepSound = (val: number) => {
    if (!vcoSoundEnabled) return;
    if (val >= 25.0) {
      audioService.playMetalChirp(100);
    } else if (val >= 10.0) {
      audioService.playMetalChirp(85);
    } else if (val >= 4.5) {
      audioService.playRadarPing(880);
    } else if (val <= -18.0) {
      audioService.playCavityResonance(8);
    } else if (val <= -5.0) {
      audioService.playCavityResonance(4);
    } else {
      audioService.playRadarPing(520);
    }
  };

  // Execute Step (Move forward by 1 step in field walk tracking)
  const executeStep = (targetStep?: number) => {
    const nextStep = targetStep !== undefined ? targetStep : (currentStepIndex + 1) % 100;
    setCurrentStepIndex(nextStep);
    setWalkedPath(prev => new Set(prev).add(nextStep));

    const pos = getCellFromStepIndex(nextStep);
    const cell = gridData.cells.find(c => c.r === pos.r && c.c === pos.c);
    const val = cell ? cell.val : 0.0;
    setSelectedCell({ r: pos.r, c: pos.c, val });

    // Audio feedback
    playVcoStepSound(val);

    // Check layer anomalies on step
    if (val >= 28.0) {
      setDetectedAnomaly({
        type: 'ALTIN_DEGERLI_METAL',
        depth: 4.2,
        signal: 98,
        title: 'ALTIN / DEĞERLİ METAL ANOMALİSİ',
        reading: `+${val.toFixed(1)} µT`,
        description: 'Güçlü pozitif dipol manyetik alan tepe noktası. Çift tepe rezonansı ve yüksek iletkenlik.',
      });
    } else if (val >= 5.0 && val < 10.0) {
      setDetectedAnomaly({
        type: 'LAHIT_KAYA_MEZAR',
        depth: 5.8,
        signal: 92,
        title: 'TAŞ OYMA LAHİT & MEZAR ODASI DUVARI',
        reading: `+${val.toFixed(1)} µT`,
        description: 'Kalker/bazalt taş sanduka sınır yansıması ve metalik süsleme adak alanı.',
      });
    } else if (val <= -18.0) {
      setDetectedAnomaly({
        type: 'ODA_MEZAR_BOSLUK',
        depth: 7.8,
        signal: 95,
        title: 'YERALTI ODA MEZAR & HAVA BOŞLUĞU',
        reading: `${val.toFixed(1)} µT`,
        description: 'Negatif manyetik boşluk çukuru. Dielektrik sabiti ε=1.0 oda mezar tonoz tavanı.',
      });
    } else if (val <= -12.0 && val > -18.0) {
      setDetectedAnomaly({
        type: 'TUNEL_GALERI',
        depth: 18.5,
        signal: 90,
        title: 'ANTİK BAĞLANTI TÜNELİ & SU GALERİSİ',
        reading: `${val.toFixed(1)} µT`,
        description: 'Doğrusal uzanan yeraltı dehliz galerisi ve tonozlu geçit koridoru.',
      });
    } else {
      setDetectedAnomaly(null);
    }
  };

  // Auto-Walking Timer
  useEffect(() => {
    let timer: number;
    if (isAutoWalking && isScanning) {
      timer = window.setInterval(() => {
        executeStep();
      }, walkSpeedMs);
    }
    return () => clearInterval(timer);
  }, [isAutoWalking, isScanning, walkSpeedMs, currentStepIndex, scanMode]);

  // Accelerometer hardware step listener from device
  const prevStepCountRef = useRef(telemetry.stepCount);
  useEffect(() => {
    if (isScanning && !isAutoWalking && telemetry.stepCount > prevStepCountRef.current) {
      prevStepCountRef.current = telemetry.stepCount;
      executeStep();
    }
  }, [telemetry.stepCount, isScanning, isAutoWalking]);

  // Update sensor history for strip chart
  useEffect(() => {
    setHistory((prev) => [...prev.slice(1), telemetry.magneticTotalNt + (calibratedDeltaB * 15)]);
  }, [telemetry.magneticTotalNt, calibratedDeltaB]);

  // Three.js 3D Scan Viewer Surface & Wireframe Mesh
  useEffect(() => {
    if (viewMode !== 'scan_viewer_3d') return;
    const container = mount3dRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 700;
    const height = container.clientHeight || 500;

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0x05070c);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.5, 200);
    camera.position.set(22, 24, 28);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.9);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfff7ed, 1.8);
    dirLight.position.set(20, 35, 20);
    scene.add(dirLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.05;
    controls.target.set(0, 0, 0);
    controls.update();

    // Reference Grid
    const gridHelper = new THREE.GridHelper(24, 12, 0x10b981, 0x334155);
    gridHelper.position.y = 0;
    gridHelperRef.current = gridHelper;
    scene.add(gridHelper);

    // Build 3D Subsurface Continuous Isosurface Surface
    const gridRes = 32;
    const surfaceGeo = new THREE.PlaneGeometry(24, 24, gridRes, gridRes);
    surfaceGeo.rotateX(-Math.PI / 2);

    const pos = surfaceGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);

      // Peak 1: Metal / Gold / Lahit (+33.8 uT) at X = -5.5, Z = 0
      const distMetal = Math.hypot(vx - (-5.5), vz - 0);
      let height = 0;
      if (distMetal < 6.5) {
        height += (1 - distMetal / 6.5) * 8.5 * sensitivityGain;
      }

      // Pit 2: Void / Cavity / Chamber (-23.0 uT) at X = +4.5, Z = 0
      const distVoid = Math.hypot(vx - 4.5, vz - 0);
      if (distVoid < 7.0) {
        height -= (1 - distVoid / 7.0) * 8.0 * sensitivityGain;
      }

      pos.setY(i, height);

      // Color mapping
      if (height > 3.0) {
        colors[i * 3] = 0.95; colors[i * 3 + 1] = 0.15; colors[i * 3 + 2] = 0.05; // Red
      } else if (height > 1.0) {
        colors[i * 3] = 0.95; colors[i * 3 + 1] = 0.75; colors[i * 3 + 2] = 0.1; // Yellow
      } else if (height > -1.5) {
        colors[i * 3] = 0.1; colors[i * 3 + 1] = 0.85; colors[i * 3 + 2] = 0.25; // Green
      } else if (height > -4.0) {
        colors[i * 3] = 0.05; colors[i * 3 + 1] = 0.75; colors[i * 3 + 2] = 0.95; // Cyan
      } else {
        colors[i * 3] = 0.05; colors[i * 3 + 1] = 0.25; colors[i * 3 + 2] = 0.95; // Deep Blue
      }
    }

    surfaceGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    surfaceGeo.computeVertexNormals();

    const surfaceMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.35,
      metalness: 0.25,
      side: THREE.DoubleSide,
    });

    const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
    surfaceMeshRef.current = surfaceMesh;
    scene.add(surfaceMesh);

    const wireMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      wireframe: true,
      transparent: true,
      opacity: 0.25,
    });
    const wireMesh = new THREE.Mesh(surfaceGeo, wireMat);
    surfaceMesh.add(wireMesh);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, [viewMode, sensitivityGain]);

  // =========================================================================
  // CANLI ODA BOŞLUK İÇİNDE 3B CANLI GÖRÜNÜM (SUBTERRANEAN CHAMBER WALKTHROUGH)
  // =========================================================================
  useEffect(() => {
    if (viewMode !== 'inside_chamber_3d') return;
    const container = mountChamberRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 750;
    const height = container.clientHeight || 560;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060912);
    scene.fog = new THREE.FogExp2(0x060912, 0.04);

    const camera = new THREE.PerspectiveCamera(55, width / height, 0.2, 80);
    camera.position.set(0, 1.6, 3.8); // Operator standing inside the subterranean room

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2 + 0.12;
    controls.minDistance = 0.4;
    controls.maxDistance = 14.0;
    controls.target.set(0, 1.1, -1.0);
    controls.update();
    chamberControlsRef.current = controls;

    // Ambient subterranean cave light
    const ambLight = new THREE.AmbientLight(0x1a2638, 0.9);
    scene.add(ambLight);

    // Operator Headlamp Flashlight
    const flashLight = new THREE.SpotLight(0xfff5dd, isChamberFlashlightOn ? 2.6 : 0, 25, Math.PI / 4, 0.4, 1.2);
    flashLight.position.set(0, 0, 0);
    flashLight.target.position.set(0, 0, -1);
    camera.add(flashLight);
    camera.add(flashLight.target);
    scene.add(camera);

    // Wall Torch Flickering Firelight
    const torchLight = new THREE.PointLight(0xff8822, isChamberTorchOn ? 2.4 : 0, 14, 1.4);
    torchLight.position.set(-3.2, 2.2, -0.5);
    scene.add(torchLight);

    // 1. Floor: Ancient Stone Flagstones
    const floorGeo = new THREE.PlaneGeometry(8, 14, 8, 14);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x222938,
      roughness: 0.85,
      metalness: 0.15,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(0, 0, -1);
    scene.add(floorMesh);

    const floorGrid = new THREE.GridHelper(14, 14, 0x334466, 0x162030);
    floorGrid.position.set(0, 0.01, -1);
    scene.add(floorGrid);

    // 2. Chamber Masonry Walls (Tuff Rock)
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x1d2536,
      roughness: 0.92,
      metalness: 0.08,
    });

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.8, 14), wallMat);
    leftWall.position.set(-4, 1.9, -1);
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.8, 14), wallMat);
    rightWall.position.set(4, 1.9, -1);
    scene.add(rightWall);

    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(8, 3.8, 0.4), wallMat);
    frontWall.position.set(0, 1.9, 6);
    scene.add(frontWall);

    // Back wall with Archway portal leading to Tunnel Gallery
    const backWallLeft = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.8, 0.4), wallMat);
    backWallLeft.position.set(-2.6, 1.9, -8);
    scene.add(backWallLeft);

    const backWallRight = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.8, 0.4), wallMat);
    backWallRight.position.set(2.6, 1.9, -8);
    scene.add(backWallRight);

    const backWallTop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 0.4), wallMat);
    backWallTop.position.set(0, 3.2, -8);
    scene.add(backWallTop);

    // 3. Vaulted Ceiling (Tonozlu Mezar Odası Tavanı)
    const vaultGeo = new THREE.CylinderGeometry(4, 4, 14, 24, 1, false, Math.PI, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    vaultGeo.rotateY(Math.PI / 2);
    const vaultMat = new THREE.MeshStandardMaterial({
      color: 0x182030,
      roughness: 0.88,
      side: THREE.BackSide,
    });
    const vaultMesh = new THREE.Mesh(vaultGeo, vaultMat);
    vaultMesh.position.set(0, 2.2, -1);
    scene.add(vaultMesh);

    // Arch structural ribs
    for (let z = -7; z <= 5; z += 2.5) {
      const archRib = new THREE.TorusGeometry(3.96, 0.12, 8, 24, Math.PI);
      archRib.rotateY(Math.PI / 2);
      const archMat = new THREE.MeshStandardMaterial({ color: 0x334866, roughness: 0.7 });
      const archMesh = new THREE.Mesh(archRib, archMat);
      archMesh.position.set(0, 2.2, z);
      scene.add(archMesh);
    }

    // 4. Subterranean Connecting Gallery (Derinkuyu Tünel Katmanı)
    const tunnelGeo = new THREE.CylinderGeometry(1.4, 1.4, 18, 16, 1, true, Math.PI, Math.PI);
    tunnelGeo.rotateZ(Math.PI / 2);
    tunnelGeo.rotateY(Math.PI / 2);
    const tunnelMat = new THREE.MeshStandardMaterial({
      color: 0x0c101a,
      roughness: 0.95,
      side: THREE.BackSide,
    });
    const tunnelMesh = new THREE.Mesh(tunnelGeo, tunnelMat);
    tunnelMesh.position.set(0, 1.3, -17);
    scene.add(tunnelMesh);

    const tunnelFloor = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 18), floorMat);
    tunnelFloor.rotateX(-Math.PI / 2);
    tunnelFloor.position.set(0, 0.01, -17);
    scene.add(tunnelFloor);

    // 5. Carved Stone Sarcophagus (Lahit Sanduka)
    const sarcMat = new THREE.MeshStandardMaterial({
      color: 0x3a3530,
      roughness: 0.76,
      metalness: 0.12,
    });
    const sarcBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 1.3), sarcMat);
    sarcBase.position.set(-1.0, 0.45, -1.5);
    scene.add(sarcBase);

    // Interior cavity
    const sarcHollow = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 1.0), new THREE.MeshStandardMaterial({ color: 0x161310, roughness: 0.9 }));
    sarcHollow.position.set(-1.0, 0.6, -1.5);
    scene.add(sarcHollow);

    // Sarcophagus Lid slid ajar
    const sarcLid = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 1.4), sarcMat);
    sarcLid.position.set(-0.7, 0.98, -1.2);
    sarcLid.rotateY(0.22);
    sarcLid.rotateZ(0.12);
    scene.add(sarcLid);

    // 6. SOY METAL: Pure Gold Treasure Chest & Relics (Altın Sandık & Sikkeler)
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffcc00,
      roughness: 0.16,
      metalness: 0.96,
      envMapIntensity: 1.6,
    });

    const chestBase = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.42, 0.52), goldMat);
    chestBase.position.set(-1.1, 0.65, -1.5);
    scene.add(chestBase);

    const chestLid = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.85, 16, 1, false, 0, Math.PI), goldMat);
    chestLid.rotateZ(Math.PI / 2);
    chestLid.position.set(-1.1, 0.86, -1.5);
    scene.add(chestLid);

    // Golden Chalice & Votive Offering
    const chaliceMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.05, 0.26, 12), goldMat);
    chaliceMesh.position.set(-0.55, 0.72, -1.45);
    scene.add(chaliceMesh);

    // Radiant Gold Point Light casting warm aura from the treasure
    const goldGlowLight = new THREE.PointLight(0xffb703, 3.4, 5.5, 1.8);
    goldGlowLight.position.set(-1.0, 0.95, -1.5);
    scene.add(goldGlowLight);

    // Floating Golden Aura Particles
    const particleCount = 75;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPos[i * 3] = -1.0 + (Math.random() - 0.5) * 2.0;
      pPos[i * 3 + 1] = 0.5 + Math.random() * 1.8;
      pPos[i * 3 + 2] = -1.5 + (Math.random() - 0.5) * 2.0;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xffe066,
      size: 0.09,
      transparent: true,
      opacity: 0.9,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    // Animation loop
    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const elapsedTime = clock.getElapsedTime();

      // Flicker torchlight
      if (isChamberTorchOn) {
        torchLight.intensity = 2.2 + Math.sin(elapsedTime * 9) * 0.3 + Math.cos(elapsedTime * 14) * 0.2;
      }
      goldGlowLight.intensity = 3.0 + Math.sin(elapsedTime * 3) * 0.5;

      // Swirl golden particles
      const pArr = pGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < particleCount; i++) {
        pArr[i * 3 + 1] += Math.sin(elapsedTime * 2.5 + i) * 0.0035;
        if (pArr[i * 3 + 1] > 2.3) pArr[i * 3 + 1] = 0.6;
      }
      pGeo.attributes.position.needsUpdate = true;

      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, [viewMode, isChamberTorchOn, isChamberFlashlightOn]);

  // Strip chart oscilloscope
  useEffect(() => {
    const canvas = oscCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = 'rgba(0, 255, 170, 0.1)';
    ctx.lineWidth = 1;
    for (let y = 0; y < h; y += 20) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Baseline (0 uT)
    const midY = h / 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Curve
    ctx.beginPath();
    ctx.strokeStyle = detectedAnomaly ? (detectedAnomaly.reading.startsWith('-') ? '#06b6d4' : '#ef4444') : '#10b981';
    ctx.lineWidth = 2.5;

    const stepX = w / (history.length - 1);
    history.forEach((val, i) => {
      const diff = val - 48950;
      const y = midY - (diff * 1.5);
      if (i === 0) ctx.moveTo(0, y);
      else ctx.lineTo(i * stepX, y);
    });
    ctx.stroke();
  }, [history, detectedAnomaly]);

  const toggleScan = async () => {
    if (!isScanning) {
      await sensorService.startSensors();
      setIsScanning(true);
      setIsAutoWalking(true);
      audioService.playRadarPing(880);
    } else {
      setIsScanning(false);
      setIsAutoWalking(false);
      audioService.playRadarPing(500);
    }
  };

  // Ground balance reset
  const handleGroundBalance = () => {
    setGroundBalanceOffset(activeCellValue);
    audioService.playRadarPing(900);
  };

  // Helper for 10x10 cell background color matching MagProScan color palette
  const getCellColor = (val: number, isFilteredOut: boolean) => {
    if (isFilteredOut) {
      return 'bg-slate-900/40 text-slate-600 opacity-30 border border-slate-800';
    }
    if (val >= 25.0) return 'bg-red-600 text-white font-black shadow-lg shadow-red-900/50';
    if (val >= 15.0) return 'bg-orange-500 text-white font-bold';
    if (val >= 5.0) return 'bg-yellow-400 text-slate-950 font-bold';
    if (val <= -18.0) return 'bg-blue-600 text-white font-black shadow-lg shadow-blue-900/50';
    if (val <= -10.0) return 'bg-cyan-500 text-slate-950 font-bold';
    if (val <= -2.0) return 'bg-teal-600 text-white';
    return 'bg-emerald-600/90 text-white';
  };

  // Check if cell is highlighted under current layer filter
  const isCellMatchingFilter = (val: number) => {
    if (selectedLayer === 'all') return true;
    if (selectedLayer === 'room_cavity') return val <= -18.0;
    if (selectedLayer === 'void_conduit') return val <= -2.0 && val > -18.0;
    if (selectedLayer === 'tunnel_gallery') return val <= -15.0 && val >= -22.0;
    if (selectedLayer === 'sarcophagus_lahit') return val >= 5.0 && val <= 10.0;
    if (selectedLayer === 'gold_metal') return val >= 25.0;
    return true;
  };

  return (
    <div className="flex flex-col gap-3 p-1.5 sm:p-3 text-slate-200 font-sans">
      
      {/* ========================================================================= */}
      {/* TOP STATUS BAR: MAGPROSCAN LIVE STATUS & FIELD TRACKING HEADER             */}
      {/* ========================================================================= */}
      <div className="p-3 rounded-2xl border border-slate-800 bg-[#070c17] shadow-2xl flex flex-wrap items-center justify-between gap-3 font-data">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-amber-500 p-[1px] flex items-center justify-center shadow-lg flex-shrink-0">
            <div className="w-full h-full bg-[#060a12] rounded-xl flex items-center justify-center">
              <Radar className={`w-5 h-5 text-emerald-400 ${isScanning ? 'animate-spin' : ''}`} />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-tech text-white font-extrabold text-base sm:text-lg tracking-wider uppercase">
                SCORPION <span className="text-emerald-400">MAGPROSCAN CANLI ALAN TARAYICI</span>
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950 border border-emerald-500 text-emerald-300 font-bold font-mono">
                ODA • BOŞLUK • TÜNEL • LAHİT KATMANLI
              </span>
            </div>
            <div className="text-slate-400 text-xs">
              Arazide her adımda canlı izleme, zemin balansı, 10x10 tomografi ve diferansiyel gradiometre motoru
            </div>
          </div>
        </div>

        {/* 2D 10x10 vs 3D Scan Viewer View Switcher & Scan Button */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => {
                setViewMode('grid_10x10_2d');
                audioService.playRadarPing(750);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                viewMode === 'grid_10x10_2d'
                  ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-950/60 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>10x10 GRID (2D)</span>
            </button>

            <button
              onClick={() => {
                setViewMode('scan_viewer_3d');
                audioService.playRadarPing(800);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                viewMode === 'scan_viewer_3d'
                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-950/60 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>SCAN VIEWER (3D)</span>
            </button>

            <button
              onClick={() => {
                setViewMode('inside_chamber_3d');
                audioService.playRadarPing(950);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                viewMode === 'inside_chamber_3d'
                  ? 'bg-gradient-to-r from-amber-600 to-yellow-500 text-black shadow-lg shadow-amber-950/80 font-bold ring-2 ring-yellow-400/60'
                  : 'text-amber-400 hover:text-amber-200 hover:bg-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>👑 ODA BOŞLUK İÇİ (3B CANLI)</span>
            </button>
          </div>

          <button
            onClick={toggleScan}
            className={`px-4 py-2 rounded-xl font-tech font-bold text-xs tracking-wider flex items-center gap-2 shadow-xl transition-all border active:scale-95 ${
              isScanning
                ? 'bg-red-950 border-red-500 text-red-200 animate-pulse shadow-red-950/80'
                : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-500 hover:from-emerald-500 hover:to-teal-400 text-white border-emerald-400/50 shadow-emerald-950/80'
            }`}
          >
            {isScanning ? (
              <>
                <Square className="w-4 h-4 text-white" />
                <span>TARAMAYI DURDUR</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 text-white" />
                <span>CANLI TARAMAYI BAŞLAT</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MAGPROSCAN CANLI ÇALIŞMA İZLEME (LIVE STEP-BY-STEP TRACKING CONTROL BAR)   */}
      {/* ========================================================================= */}
      <div className="p-3 rounded-2xl border-2 border-emerald-700/80 bg-gradient-to-r from-[#091522] via-[#0b1b2d] to-[#07111c] shadow-2xl font-data text-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-emerald-900/60">
          {/* Active Step Status Badge */}
          <div className="flex items-center gap-3">
            <div className="px-3 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-500 text-emerald-300 font-bold font-mono text-sm flex items-center gap-2 shadow-lg">
              <Footprints className="w-4 h-4 text-emerald-400 animate-bounce" />
              <span>ADIM: {currentStepIndex + 1} / 100</span>
            </div>

            <div className="text-[11px] font-mono text-slate-300">
              <span>Hat: <strong className="text-white">{activePosition.r + 1}</strong> / 10 • </span>
              <span>Sütun: <strong className="text-white">{activePosition.c + 1}</strong> / 10 • </span>
              <span>Mesafe: <strong className="text-cyan-400">{(activePosition.c * 0.5).toFixed(1)}m × {(activePosition.r * 0.5).toFixed(1)}m</strong></span>
            </div>
          </div>

          {/* Real-time Gradiometer Delta B Reading with Polarity */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-slate-950 border border-slate-700">
              <span className="text-slate-400 text-[11px]">Polarite &amp; ΔB:</span>
              <span className={`font-mono font-bold text-sm ${
                calibratedDeltaB > 0 ? 'text-red-400' : calibratedDeltaB < 0 ? 'text-cyan-400' : 'text-emerald-400'
              }`}>
                {calibratedDeltaB > 0 ? `+${calibratedDeltaB}` : calibratedDeltaB} µT
              </span>
              <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${
                calibratedDeltaB > 15 ? 'bg-red-950 text-red-300' : calibratedDeltaB < -15 ? 'bg-blue-950 text-cyan-300' : 'bg-emerald-950 text-emerald-300'
              }`}>
                {calibratedDeltaB > 15 ? 'METAL/LAHİT' : calibratedDeltaB < -15 ? 'ODA/BOŞLUK' : 'ZEMİN'}
              </span>
            </div>

            {/* Zemin Balansı (Ground Balance) Button */}
            <button
              onClick={handleGroundBalance}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-emerald-600 text-emerald-300 font-semibold text-xs flex items-center gap-1.5 transition-all shadow"
              title="Mevcut hücre değerini referans zemin olarak sıfırla (0.0 µT)"
            >
              <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
              <span>Zemin Balansı Sıfırla</span>
            </button>
          </div>
        </div>

        {/* Step-by-Step Operator Controls (Manuel Adım / Otomatik Yürü / Hız / Rota) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Step trigger button */}
            <button
              onClick={() => executeStep()}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-tech font-bold text-xs flex items-center gap-2 shadow-lg shadow-emerald-950/80 transition-all active:scale-95 border border-emerald-400/50"
            >
              <Footprints className="w-4 h-4 text-white" />
              <span>+1 ADIM AT (MANUEL)</span>
            </button>

            {/* Auto-walk play / pause */}
            <button
              onClick={() => {
                setIsAutoWalking(!isAutoWalking);
                audioService.playRadarPing(isAutoWalking ? 600 : 900);
              }}
              className={`px-3 py-2 rounded-xl text-xs font-bold font-tech flex items-center gap-1.5 transition-all border ${
                isAutoWalking
                  ? 'bg-amber-600 text-white border-amber-400 shadow-lg shadow-amber-950/80'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              <Play className={`w-3.5 h-3.5 ${isAutoWalking ? 'animate-spin' : ''}`} />
              <span>{isAutoWalking ? 'OTOMATİK YÜRÜYOR (DURDUR)' : 'OTOMATİK YÜRÜ'}</span>
            </button>

            {/* Walk Speed Selector */}
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-[11px]">
              <span className="text-slate-400 pl-1">Hız:</span>
              {[
                { label: '0.4s', val: 400 },
                { label: '0.8s', val: 800 },
                { label: '1.5s', val: 1500 },
              ].map(s => (
                <button
                  key={s.val}
                  onClick={() => setWalkSpeedMs(s.val)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
                    walkSpeedMs === s.val
                      ? 'bg-emerald-950 border border-emerald-500 text-emerald-300 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Walk Pattern Mode: Zigzag vs Parallel */}
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-[11px]">
              <span className="text-slate-400 pl-1">Rota:</span>
              <button
                onClick={() => setScanMode('zigzag')}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                  scanMode === 'zigzag'
                    ? 'bg-cyan-950 border border-cyan-500 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Zikzak (S-Walk)
              </button>
              <button
                onClick={() => setScanMode('parallel')}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                  scanMode === 'parallel'
                    ? 'bg-cyan-950 border border-cyan-500 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Paralel (Tek Yön)
              </button>
            </div>
          </div>

          {/* Sound & Reset */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setVcoSoundEnabled(!vcoSoundEnabled)}
              className={`p-2 rounded-xl border transition-colors ${
                vcoSoundEnabled ? 'bg-emerald-950/90 border-emerald-600 text-emerald-300' : 'bg-slate-900 border-slate-800 text-slate-500'
              }`}
              title={vcoSoundEnabled ? 'VCO Adım Sesini Kapat' : 'VCO Adım Sesini Aç'}
            >
              {vcoSoundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              onClick={() => {
                setCurrentStepIndex(0);
                setWalkedPath(new Set([0]));
                setSelectedCell({ r: 0, c: 0, val: gridData.cells[0].val });
                audioService.playRadarPing(700);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-white text-xs flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Başa Sar</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ODA BOŞLUK TÜNEL LAHİT VE METAL KATMAN SEÇİCİ TOOLBAR                      */}
      {/* ========================================================================= */}
      <div className="p-2.5 rounded-xl border border-slate-800 bg-[#080d1a] shadow-xl font-data text-xs">
        <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-800">
          <span className="font-tech text-white font-bold tracking-wide uppercase flex items-center gap-1.5 text-xs">
            <Layers className="w-4 h-4 text-cyan-400" />
            KATMAN İZOLASYONU &amp; HEDEF AYRIŞTIRMA (ODA • BOŞLUK • TÜNEL • LAHİT):
          </span>
          <span className="text-[10px] text-slate-400 font-mono">
            Tıklayarak yalnızca ilgili katmanı parlatın
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-1.5">
          {[
            { id: 'all', label: 'TÜM KATMANLAR', badge: '100% Grid', color: 'border-slate-700 text-slate-200' },
            { id: 'room_cavity', label: '🏛️ ODA MEZAR', badge: '-18..-23 µT (7.8m)', color: 'border-blue-500 text-blue-300' },
            { id: 'void_conduit', label: '🕳️ HAVA BOŞLUĞU', badge: '-2..-10 µT (3.5m)', color: 'border-teal-500 text-teal-300' },
            { id: 'tunnel_gallery', label: '🚇 ANTİK TÜNEL', badge: '-15..-22 µT (18.5m)', color: 'border-cyan-500 text-cyan-300' },
            { id: 'sarcophagus_lahit', label: '⚰️ TAŞ LAHİT', badge: '+5..+7 µT (5.8m)', color: 'border-amber-500 text-amber-300' },
            { id: 'gold_metal', label: '👑 ALTIN / METAL', badge: '+30..+34 µT (4.2m)', color: 'border-red-500 text-red-300' },
          ].map((item) => {
            const isSelected = selectedLayer === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setSelectedLayer(item.id as MagLayerFilter);
                  audioService.playRadarPing(800);
                }}
                className={`p-1.5 rounded-lg text-left border transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'bg-slate-800 border-white text-white shadow-md ring-1 ring-white/60'
                    : 'bg-slate-900/80 border-slate-800 hover:border-slate-700 text-slate-400'
                }`}
              >
                <div className="font-tech font-bold text-[11px] truncate">{item.label}</div>
                <div className="text-[9px] font-mono opacity-80 truncate">{item.badge}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MAIN VIEW: 10x10 TOMOGRAFI GRID OR SCAN VIEWER 3D                         */}
      {/* ========================================================================= */}
      {viewMode === 'grid_10x10_2d' ? (
        <div className="p-3 sm:p-4 rounded-2xl border border-slate-800 bg-[#070c17] shadow-2xl font-data flex flex-col items-center">
          <div className="w-full max-w-2xl flex items-center justify-between pb-2 mb-2 border-b border-slate-800">
            <div>
              <div className="font-tech text-white font-bold text-sm tracking-wider uppercase flex items-center gap-2">
                <span>ANALYSIS: 10x10 GRID</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-emerald-400 font-mono">
                  Adım Aralığı: 50 cm
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                Arazide atılan her adımda güncellenen gerçek zamanlı microTesla (µT) okumaları
              </div>
            </div>

            <div className="text-[11px] text-slate-300 font-mono flex items-center gap-2">
              <span className="text-red-400 font-bold">Maks: +33.8 µT</span>
              <span>|</span>
              <span className="text-blue-400 font-bold">Min: -23.0 µT</span>
            </div>
          </div>

          {/* 10x10 Numeric Grid Matrix with Live Active Cursor & Footprints */}
          <div className="grid grid-cols-10 gap-1 sm:gap-1.5 p-2 rounded-2xl bg-black border-2 border-slate-800 shadow-2xl relative select-none">
            {gridData.cells.map((cell) => {
              const isActiveStep = activePosition.r === cell.r && activePosition.c === cell.c;
              const isSelected = selectedCell?.r === cell.r && selectedCell?.c === cell.c;
              const isMatching = isCellMatchingFilter(cell.val);

              // Calculate flat index in zigzag or parallel
              const cellStepIdx = scanMode === 'zigzag' && cell.r % 2 === 1 
                ? (cell.r * 10) + (9 - cell.c) 
                : (cell.r * 10) + cell.c;
              const hasBeenWalked = walkedPath.has(cellStepIdx);

              return (
                <button
                  key={`${cell.r}-${cell.c}`}
                  onClick={() => {
                    executeStep(cellStepIdx);
                  }}
                  className={`w-9 h-9 sm:w-13 sm:h-13 rounded-lg flex flex-col items-center justify-center text-[9px] sm:text-xs font-mono transition-all relative ${
                    getCellColor(cell.val, !isMatching)
                  } ${
                    isActiveStep 
                      ? 'ring-3 ring-white scale-110 z-20 shadow-[0_0_20px_#ffffff]' 
                      : isSelected 
                      ? 'ring-2 ring-emerald-400 scale-105 z-10' 
                      : ''
                  }`}
                >
                  {/* Numeric µT Value */}
                  <span className="font-bold">{cell.val.toFixed(1)}</span>

                  {/* Footprint badge for walked cells */}
                  {hasBeenWalked && !isActiveStep && (
                    <span className="absolute top-0.5 right-0.5 text-[7px] text-white/70 font-mono">✓</span>
                  )}

                  {/* Active Operator Step Radar Pulse */}
                  {isActiveStep && (
                    <div className="absolute -inset-1 rounded-lg border-2 border-white animate-ping pointer-events-none" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Grid Sensitivity Slider & Active Selected Cell Details Card */}
          <div className="w-full max-w-2xl mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs">
            <div className="flex-1 w-full">
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
                  Görsel Hassasiyet (Visual Sensitivity / Dynamic Gain):
                </span>
                <span className="text-emerald-400 font-mono font-bold">{sensitivityGain.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="3.0"
                step="0.1"
                value={sensitivityGain}
                onChange={(e) => setSensitivityGain(parseFloat(e.target.value))}
                className="w-full accent-emerald-400 bg-slate-950 rounded cursor-pointer h-2"
              />
            </div>

            {selectedCell && (
              <div className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-right whitespace-nowrap">
                <div className="text-[10px] text-slate-400">Aktif Hücre: [Hat:{selectedCell.r + 1}, Adım:{selectedCell.c + 1}]</div>
                <div className="font-bold font-mono text-emerald-400 text-sm">
                  {selectedCell.val > 0 ? `+${selectedCell.val.toFixed(1)}` : selectedCell.val.toFixed(1)} µT
                </div>
              </div>
            )}
          </div>
        </div>
      ) : viewMode === 'scan_viewer_3d' ? (
        /* Scan Viewer 3D Continuous Isosurface View */
        <div className="relative rounded-2xl border border-slate-800 bg-[#05070c] overflow-hidden shadow-2xl min-h-[560px] flex flex-col justify-between">
          <div className="absolute top-3 left-1/2 transform -translate-x-1/2 z-20 flex items-center gap-2 font-data">
            <div className="px-3 py-1.5 rounded-xl bg-[#090e1b]/95 border border-slate-700/80 shadow-2xl backdrop-blur-md flex items-center gap-3 text-slate-300">
              <span className="font-tech text-white font-bold text-xs">Scan Viewer 3D</span>
              <div className="h-4 w-[1px] bg-slate-700" />
              <button 
                onClick={() => {
                  setShowGridLines(!showGridLines);
                  if (gridHelperRef.current) gridHelperRef.current.visible = !showGridLines;
                  audioService.playRadarPing(700);
                }}
                className={`transition-colors ${showGridLines ? 'text-emerald-400' : 'text-slate-500'}`} 
                title="Grid Aç/Kapat"
              >
                <Grid className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="absolute top-3 left-4 z-20 pointer-events-none font-data">
            <div className="px-3 py-1.5 rounded-xl bg-[#080d19]/95 border border-slate-700/80 text-xs shadow-xl backdrop-blur">
              <div className="font-tech text-emerald-400 font-bold text-xs uppercase">
                4D HARDWARE WEBGL 3D SCANNER
              </div>
              <div className="flex items-center gap-3 text-[11px] font-mono mt-0.5">
                <span className="text-cyan-400">Void Cut: {voidCut.toFixed(2)} µT</span>
                <span className="text-slate-600">|</span>
                <span className="text-red-400">Metal Cut: +{metalCut.toFixed(2)} µT</span>
              </div>
            </div>
          </div>

          <div ref={mount3dRef} className="w-full h-[520px] cursor-grab active:cursor-grabbing" />

          {/* Dual Cut Sliders */}
          <div className="p-3 bg-[#080d19]/95 border-t border-slate-800/80 font-data text-xs space-y-2.5 z-20">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-4xl mx-auto">
              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-cyan-900/60">
                <div className="flex justify-between items-center text-[11px] mb-1">
                  <span className="text-cyan-300 font-semibold flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                    VOID / KÜNG / ODA BOŞLUK EŞİĞİ:
                  </span>
                  <span className="text-cyan-400 font-mono font-bold">{voidCut.toFixed(2)} µT</span>
                </div>
                <input
                  type="range"
                  min="-9.17"
                  max="-1.0"
                  step="0.1"
                  value={voidCut}
                  onChange={(e) => setVoidCut(parseFloat(e.target.value))}
                  className="w-full accent-cyan-400 bg-slate-950 rounded cursor-pointer h-2"
                />
              </div>

              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-red-900/60">
                <div className="flex justify-between items-center text-[11px] mb-1">
                  <span className="text-red-300 font-semibold flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
                    METAL / DUVAR / LAHİT / ALTIN EŞİĞİ:
                  </span>
                  <span className="text-red-400 font-mono font-bold">+{metalCut.toFixed(2)} µT</span>
                </div>
                <input
                  type="range"
                  min="1.0"
                  max="7.38"
                  step="0.1"
                  value={metalCut}
                  onChange={(e) => setMetalCut(parseFloat(e.target.value))}
                  className="w-full accent-red-400 bg-slate-950 rounded cursor-pointer h-2"
                />
              </div>
            </div>

            {/* Color Spectrum Percentage Bar */}
            <div className="max-w-2xl mx-auto">
              <div className="flex justify-between text-[10px] font-mono font-bold mb-1 px-1">
                <span className="text-blue-400">2.5%</span>
                <span className="text-cyan-400">9.9%</span>
                <span className="text-emerald-400">70.6%</span>
                <span className="text-yellow-400">10.7%</span>
                <span className="text-red-500">6.2%</span>
              </div>
              <div className="w-full h-3 rounded-full bg-gradient-to-r from-blue-600 via-cyan-400 via-emerald-400 via-yellow-400 to-red-600 border border-slate-700 shadow-inner" />
              <div className="flex justify-between text-[9px] text-slate-400 mt-1 px-1">
                <span>Oda / Boşluk</span>
                <span>Tünel</span>
                <span>Doğal Zemin</span>
                <span>Mineral / Lahit</span>
                <span>Altın / Metal</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Canlı Oda Boşluk İçi 3B Gerçekçi Yeraltı Mezar Odası Görünümü */
        <div className="relative rounded-2xl border-2 border-amber-600/80 bg-[#05070c] overflow-hidden shadow-2xl min-h-[580px] flex flex-col justify-between font-data">
          {/* Top HUD Floating Bar inside Chamber */}
          <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <div className="px-3 py-1.5 rounded-xl bg-[#080d19]/95 border border-amber-500/80 text-xs shadow-2xl backdrop-blur pointer-events-auto flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
              <div>
                <div className="font-tech text-amber-400 font-bold text-xs uppercase flex items-center gap-2">
                  <span>🏛️ YERALTI MEZAR ODASI &amp; TÜNEL BOŞLUĞU İÇİNDESİNİZ</span>
                  <span className="px-1.5 py-0.2 rounded bg-amber-950 border border-amber-500 text-amber-200 text-[10px]">
                    3B CANLI SİMÜLASYON
                  </span>
                </div>
                <div className="text-[10px] text-slate-300 font-mono flex items-center gap-2 mt-0.5">
                  <span className="text-amber-300 font-semibold">Soy Metal (Altın Sandık): +33.8 µT</span>
                  <span>•</span>
                  <span className="text-cyan-300">Tonoz Tavan Boşluğu: -23.0 µT</span>
                  <span>•</span>
                  <span className="text-purple-300">Dehliz Tüneli: 18.5m</span>
                </div>
              </div>
            </div>

            {/* Chamber Camera Controls */}
            <div className="flex items-center gap-1.5 bg-[#080d19]/95 p-1 rounded-xl border border-slate-700 shadow-2xl backdrop-blur pointer-events-auto text-xs">
              <button
                onClick={() => {
                  if (chamberControlsRef.current) {
                    chamberControlsRef.current.target.set(-1.0, 0.8, -1.5);
                    chamberControlsRef.current.object.position.set(-0.2, 1.4, 0.5);
                    chamberControlsRef.current.update();
                    audioService.playMetalChirp(100);
                  }
                }}
                className="px-2 py-1 rounded bg-amber-950/90 hover:bg-amber-900 border border-amber-500 text-amber-300 text-[10px] font-bold cursor-pointer transition-colors"
                title="Sarcophagus ve Altın Sandığa Odaklan"
              >
                👑 Lahite Odaklan
              </button>

              <button
                onClick={() => {
                  if (chamberControlsRef.current) {
                    chamberControlsRef.current.target.set(0, 1.3, -12.0);
                    chamberControlsRef.current.object.position.set(0, 1.5, -4.0);
                    chamberControlsRef.current.update();
                    audioService.playCavityResonance(18.5);
                  }
                }}
                className="px-2 py-1 rounded bg-purple-950/90 hover:bg-purple-900 border border-purple-500 text-purple-300 text-[10px] font-bold cursor-pointer transition-colors"
                title="Arka Tünel ve Dehliz Geçidine Odaklan"
              >
                🚪 Tünele Odaklan
              </button>

              <button
                onClick={() => {
                  if (chamberControlsRef.current) {
                    chamberControlsRef.current.target.set(0, 1.1, -1.0);
                    chamberControlsRef.current.object.position.set(0, 1.6, 3.8);
                    chamberControlsRef.current.update();
                    audioService.playRadarPing(700);
                  }
                }}
                className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer"
                title="Oda Girişine Geri Dön"
              >
                🔄 Sıfırla
              </button>

              <button
                onClick={() => {
                  setIsChamberTorchOn(!isChamberTorchOn);
                  audioService.playRadarPing(600);
                }}
                className={`px-2 py-1 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                  isChamberTorchOn
                    ? 'bg-orange-950 border-orange-500 text-orange-300'
                    : 'bg-slate-900 border-slate-800 text-slate-500'
                }`}
                title="Meşale Ateşini Aç/Kapat"
              >
                🔥 Meşale
              </button>

              <button
                onClick={() => {
                  setIsChamberFlashlightOn(!isChamberFlashlightOn);
                  audioService.playRadarPing(750);
                }}
                className={`px-2 py-1 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                  isChamberFlashlightOn
                    ? 'bg-cyan-950 border-cyan-500 text-cyan-300'
                    : 'bg-slate-900 border-slate-800 text-slate-500'
                }`}
                title="Baş Fenerini Aç/Kapat"
              >
                🔦 Fener
              </button>
            </div>
          </div>

          {/* Three.js Chamber Canvas Container */}
          <div ref={mountChamberRef} className="w-full h-[540px] cursor-grab active:cursor-grabbing" />

          {/* Floating On-Canvas Target Identifiers */}
          <div className="absolute bottom-16 left-3 z-20 pointer-events-none flex flex-col gap-1.5 max-w-sm font-data">
            <div className="p-2 rounded-xl bg-slate-950/90 border border-amber-500/80 text-[11px] text-slate-200 backdrop-blur shadow-2xl">
              <div className="flex items-center gap-1.5 text-amber-400 font-bold">
                <span>🟡 SOY METAL (24K ALTIN / SİKKELER):</span>
              </div>
              <div className="text-[10px] text-slate-300 font-mono mt-0.5 space-y-0.5">
                <div>Polarite: <strong className="text-amber-400">+33.8 µT Manyetik Anomali</strong></div>
                <div>Faz Açısı: <strong className="text-white">84.5° (Soy Metal Karakteristiği)</strong></div>
                <div>İletkenlik: <strong className="text-cyan-400">%98.4 (Saf Non-Ferrous)</strong></div>
                <div>Konum: <strong className="text-white">Taş Sanduka Lahit İçi (Derinlik: 5.8m)</strong></div>
              </div>
            </div>

            <div className="p-2 rounded-xl bg-slate-950/90 border border-cyan-500/80 text-[11px] text-slate-200 backdrop-blur shadow-2xl">
              <div className="flex items-center gap-1.5 text-cyan-400 font-bold">
                <span>🕳️ TONOZLU ODA MEZAR &amp; TÜNEL:</span>
              </div>
              <div className="text-[10px] text-slate-300 font-mono mt-0.5">
                <div>Boşluk Değeri: <strong className="text-cyan-300">-23.0 µT Çukur</strong> (Dielektrik ε=1.0)</div>
                <div>Boyutlar: <strong>7.0m Genişlik × 3.8m Yükseklik × 14.0m Derinlik</strong></div>
              </div>
            </div>
          </div>

          {/* Bottom Chamber Exploration Helper */}
          <div className="p-2.5 bg-[#080d19]/95 border-t border-slate-800 font-data text-xs flex flex-wrap items-center justify-between gap-2 z-20">
            <div className="text-slate-400 text-[11px] flex items-center gap-2">
              <span className="text-emerald-400">🖱️ Fare ile oda içinde 360° dönebilir, tekerlekle ileri/geri yürüyebilirsiniz.</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => audioService.playMetalChirp(100)}
                className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-black font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>🔊 Altın Çınlamasını Dinle</span>
              </button>
              <button
                onClick={() => audioService.playCavityResonance(7.8)}
                className="px-2.5 py-1 rounded bg-cyan-950 hover:bg-cyan-900 border border-cyan-600 text-cyan-300 font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>🔊 Boşluk Rezonansını Dinle</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SOY METAL VE TÜNEL KATMANLAR BOŞLUK METAL AYIRMA SİSTEMİ                   */}
      {/* ========================================================================= */}
      <div className="p-3.5 sm:p-4 rounded-2xl border-2 border-amber-600/80 bg-gradient-to-br from-[#0c1322] via-[#0e1628] to-[#090e18] shadow-2xl font-data text-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-amber-900/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-yellow-600 flex items-center justify-center text-black font-bold shadow-lg shadow-amber-950/60">
              ⚡
            </div>
            <div>
              <div className="font-tech text-white font-extrabold text-sm sm:text-base tracking-wide flex items-center gap-2">
                <span>SOY METAL VE KATMANLAR BOŞLUK - METAL AYIRMA SİSTEMİ</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-950 border border-amber-500 text-amber-300 font-mono font-bold">
                  FAZ &amp; İLETKENLİK ANALİZİ
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                Altın/Gümüş (Soy Metal) • Değerli Bakır/Bronz • Değersiz Demir/Pas • Oda Mezar • Tünel Ayrıştırma
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => {
                audioService.playMetalChirp(100);
              }}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-tech font-bold text-xs flex items-center gap-1.5 shadow-lg transition-all cursor-pointer"
            >
              <span>👑 Altın Sinyali Test</span>
            </button>
            <button
              onClick={() => {
                audioService.playRadarPing(320);
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-mono cursor-pointer"
            >
              <span>🔩 Demir Pas Sesi</span>
            </button>
            <button
              onClick={() => {
                audioService.playCavityResonance(8);
              }}
              className="px-3 py-1.5 rounded-xl bg-blue-950 hover:bg-blue-900 border border-blue-600 text-cyan-300 text-xs font-mono cursor-pointer"
            >
              <span>🕳️ Boşluk Uğultusu</span>
            </button>
          </div>
        </div>

        {/* 5-Channel Discrimination Spectrum Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {/* Channel 1: Soy Metal */}
          <div className="p-3 rounded-xl bg-[#141208] border-2 border-amber-500 shadow-xl shadow-amber-950/40 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-tech font-bold text-amber-400 text-xs flex items-center gap-1">
                <span>🟡</span>
                <span>SOY METAL (ALTIN)</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-emerald-400">%98.4 SAF</span>
            </div>
            <div className="space-y-1 text-[11px] font-mono text-slate-300">
              <div className="flex justify-between"><span className="text-slate-400">Faz Açısı:</span> <strong className="text-amber-300">84.5°</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">İletkenlik:</span> <strong className="text-cyan-400">98 S/m</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">Manyetik:</span> <strong className="text-red-400">+33.8 µT</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">Karakter:</span> <span className="text-white">Non-ferromanyetik</span></div>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div className="w-[98%] h-full bg-gradient-to-r from-amber-400 to-yellow-300" />
            </div>
          </div>

          {/* Channel 2: Değerli Metal */}
          <div className="p-3 rounded-xl bg-[#140e08] border border-orange-600 shadow-md space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-tech font-bold text-orange-400 text-xs flex items-center gap-1">
                <span>🟠</span>
                <span>DEĞERLİ (BRONZ/BAKIR)</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-orange-300">%85.0</span>
            </div>
            <div className="space-y-1 text-[11px] font-mono text-slate-300">
              <div className="flex justify-between"><span className="text-slate-400">Faz Açısı:</span> <strong className="text-orange-300">68.0°</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">İletkenlik:</span> <strong className="text-cyan-400">78 S/m</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">Manyetik:</span> <strong className="text-amber-400">+22.4 µT</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">Karakter:</span> <span className="text-white">Yüksek İletken</span></div>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div className="w-[85%] h-full bg-gradient-to-r from-orange-500 to-amber-400" />
            </div>
          </div>

          {/* Channel 3: Değersiz Demir */}
          <div className="p-3 rounded-xl bg-[#140a0a] border border-red-800 shadow-md space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-tech font-bold text-red-400 text-xs flex items-center gap-1">
                <span>🔴</span>
                <span>DEĞERSİZ (DEMİR/ÇİVİ)</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-red-400">ELENDİ</span>
            </div>
            <div className="space-y-1 text-[11px] font-mono text-slate-300">
              <div className="flex justify-between"><span className="text-slate-400">Faz Açısı:</span> <strong className="text-red-400">28.0°</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">İletkenlik:</span> <strong className="text-slate-400">32 S/m</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">Manyetik:</span> <strong className="text-red-400">+8.5 µT Dipol</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">Karakter:</span> <span className="text-slate-400">Ferromanyetik Pas</span></div>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div className="w-[32%] h-full bg-red-600" />
            </div>
          </div>

          {/* Channel 4: Oda Mezar & Boşluk */}
          <div className="p-3 rounded-xl bg-[#09111e] border border-blue-600 shadow-md space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-tech font-bold text-blue-400 text-xs flex items-center gap-1">
                <span>🔵</span>
                <span>ODA MEZAR BOŞLUĞU</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-cyan-300">-23.0 µT</span>
            </div>
            <div className="space-y-1 text-[11px] font-mono text-slate-300">
              <div className="flex justify-between"><span className="text-slate-400">Dielektrik:</span> <strong className="text-cyan-300">ε = 1.0</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">Hacim:</span> <strong className="text-white">39 m³</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">Tavan Kotu:</span> <strong className="text-blue-300">-7.8 Metre</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">Karakter:</span> <span className="text-cyan-200">Tonozlu Oda</span></div>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div className="w-[95%] h-full bg-gradient-to-r from-blue-600 to-cyan-400" />
            </div>
          </div>

          {/* Channel 5: Tünel & Dehliz */}
          <div className="p-3 rounded-xl bg-[#100c1e] border border-purple-600 shadow-md space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-tech font-bold text-purple-400 text-xs flex items-center gap-1">
                <span>🟣</span>
                <span>ANTİK DEHLİZ TÜNELİ</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-purple-300">-19.6 µT</span>
            </div>
            <div className="space-y-1 text-[11px] font-mono text-slate-300">
              <div className="flex justify-between"><span className="text-slate-400">Derinlik:</span> <strong className="text-purple-300">18.5 Metre</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">Uzunluk:</span> <strong className="text-white">20 Metre Galeri</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">Manyetik:</span> <strong className="text-purple-400">-19.6 µT</strong></div>
              <div className="flex justify-between"><span className="text-slate-400">Karakter:</span> <span className="text-purple-200">Doğrusal Geçit</span></div>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div className="w-[90%] h-full bg-gradient-to-r from-purple-600 to-indigo-400" />
            </div>
          </div>
        </div>
      </div>

      {/* Target Anomaly Pop-up Alert when in-field step lands on target */}
      {detectedAnomaly && (
        <div className="p-4 rounded-xl border-2 border-amber-500/80 bg-gradient-to-r from-amber-950/90 via-slate-900 to-amber-950/90 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 font-data animate-bounce-subtle">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-amber-500 text-amber-950 font-black flex items-center justify-center text-lg shadow-lg flex-shrink-0">
              {detectedAnomaly.depth.toFixed(1)}m
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-tech text-amber-300 font-bold text-base tracking-wide">
                  {detectedAnomaly.title}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-900 border border-amber-500 text-white font-bold text-xs">
                  SİNYAL: {detectedAnomaly.reading}
                </span>
              </div>
              <div className="text-slate-300 text-xs mt-0.5">
                {detectedAnomaly.description} • Tahmini Derinlik: <strong>{detectedAnomaly.depth} Metre</strong>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={() => {
                if (detectedAnomaly.type === 'ALTIN_DEGERLI_METAL' || detectedAnomaly.type === 'LAHIT_KAYA_MEZAR') {
                  audioService.playMetalChirp(98);
                } else {
                  audioService.playCavityResonance(detectedAnomaly.depth);
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-amber-950 font-bold text-xs flex items-center gap-1.5 transition-colors shadow"
            >
              <Volume2 className="w-4 h-4" />
              Rezonansı Çal
            </button>
          </div>
        </div>
      )}

      {/* Real Mobile Sensor Oscilloscope & Gradiometer Frequency Meter */}
      <div className="p-3.5 rounded-xl border border-slate-800 bg-[#070c17] shadow-xl font-data">
        <div className="flex items-center justify-between mb-2">
          <span className="font-tech text-white font-bold text-xs sm:text-sm tracking-wide flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            CANLI MANYETOMETRE SİNYAL OSİLOSKOPU &amp; FREKANSMETRE
          </span>
          <div className="flex items-center gap-3 text-xs">
            <span className="text-cyan-400 font-mono">VLF: {(telemetry.frequencyHz / 1000).toFixed(1)} kHz</span>
            <span className="text-emerald-400 font-mono">Manyetik: {telemetry.magneticTotalNt} nT</span>
          </div>
        </div>

        <div className="w-full h-24 rounded-lg bg-black border border-slate-800 relative overflow-hidden">
          <canvas ref={oscCanvasRef} width={800} height={96} className="w-full h-full object-fill" />
        </div>
      </div>
    </div>
  );
};
