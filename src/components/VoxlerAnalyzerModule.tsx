/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ScanSessionData, AnomalyPoint } from '../types/geophysics';
import { 
  Compass, 
  Layers, 
  Sliders, 
  ArrowUpRight, 
  CheckSquare, 
  Maximize2,
  ChevronDown,
  ChevronUp,
  Box,
  Eye,
  EyeOff,
  Activity,
  Zap,
  RotateCcw,
  Sparkles,
  Layers as LayersIcon,
  Minimize2,
  Move,
  Palette,
  Crosshair,
  Gauge,
  SlidersHorizontal,
  Flame,
  ArrowUpDown
} from 'lucide-react';
import { audioService } from '../services/audioService';

interface VoxlerAnalyzerModuleProps {
  session: ScanSessionData;
}

export type HudZMode = 'balanced' | 'focus_3d' | 'focus_hud';
export type HudOpacity = 100 | 70 | 35 | 0;
export type PanelDepthState = 'foreground' | 'background' | 'minimized';

export const VoxlerAnalyzerModule: React.FC<VoxlerAnalyzerModuleProps> = ({ session }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const miniCubeRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  // Layer toggles matching Screenshot 1 & 3
  const [layers, setLayers] = useState({
    topography: true,
    geology: true,
    seismic: true,
    density: true,
    anomaly3d: true,
  });

  const [activeTab, setActiveTab] = useState<'hacim' | 'kesit' | 'veri_katmani'>('hacim');
  const [verticalExaggeration, setVerticalExaggeration] = useState<number>(1.8);
  const [slicePlaneY, setSlicePlaneY] = useState<number>(-12);
  const [selectedTarget, setSelectedTarget] = useState<AnomalyPoint | null>(session.points[0] || null);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);

  // ==========================================
  // KATMAN ÖN/ARKA PLAN & DERİNLİK YÖNETİM SİSTEMİ
  // (Renk Ölçeği, Veri Katmanı, Hedef Koordinatı)
  // ==========================================

  // Bağımsız Panel Derinlik Durumları:
  // 'foreground': En ön planda (z-30, %100 opaklık, aktif çerçeve ve parlama)
  // 'background': Arka planda (z-10, %25 şeffaflık, 3D model transparan geçiş)
  // 'minimized': Kompakt hap düğme olarak kenara küçültülmüş
  const [layersDepth, setLayersDepth] = useState<PanelDepthState>('foreground');
  const [scaleDepth, setScaleDepth] = useState<PanelDepthState>('foreground');
  const [targetDepth, setTargetDepth] = useState<PanelDepthState>('foreground');
  const [panelCubeOpen, setPanelCubeOpen] = useState<boolean>(true);

  // Global HUD Derinlik ve Opaklık
  const [hudZMode, setHudZMode] = useState<HudZMode>('balanced');
  const [hudOpacity, setHudOpacity] = useState<HudOpacity>(100);

  // Mobile check: Default to compact/background layout on narrow screens so 3D model is visible
  useEffect(() => {
    if (window.innerWidth < 768) {
      setScaleDepth('background');
      setTargetDepth('minimized');
      setHudOpacity(70);
    }
  }, []);

  // Main Three.js Scene
  useEffect(() => {
    const container = mountRef.current;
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

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 580;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060a14);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 300);
    camera.position.set(38, 28, 42);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.85);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfff7ed, 1.8);
    dirLight.position.set(30, 50, 30);
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.6);
    fillLight.position.set(-20, 20, -20);
    scene.add(fillLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.05;
    controls.target.set(0, -10, 0);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.2;
    controls.update();
    controlsRef.current = controls;

    // Main 3D Geological Block Group
    const blockGroup = new THREE.Group();
    scene.add(blockGroup);

    // 1. Topographic Terrain on Surface (Z = 0)
    const terrainGeo = new THREE.PlaneGeometry(36, 36, 48, 48);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      // Mountain ridge & rolling topography
      const h = Math.sin(vx * 0.2) * Math.cos(vz * 0.2) * 3 + Math.sin(vx * 0.08) * 2;
      pos.setY(i, h);

      const distRiver = Math.abs(vx - vz * 0.6 - 4);
      if (distRiver < 2.0) {
        colors[i * 3] = 0.05; colors[i * 3 + 1] = 0.6; colors[i * 3 + 2] = 0.8; // river cyan
      } else if (h > 2.5) {
        colors[i * 3] = 0.55; colors[i * 3 + 1] = 0.45; colors[i * 3 + 2] = 0.35; // rock ridge
      } else {
        colors[i * 3] = 0.15 + (h + 3) * 0.03; colors[i * 3 + 1] = 0.45 + (h + 3) * 0.04; colors[i * 3 + 2] = 0.2; // valley
      }
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.6,
      metalness: 0.1,
      visible: layers.topography,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.position.y = 0;
    blockGroup.add(terrainMesh);

    // 2. Geological Stratified Rock Layers on Vertical Walls
    const strataCanvas = document.createElement('canvas');
    strataCanvas.width = 512;
    strataCanvas.height = 512;
    const sCtx = strataCanvas.getContext('2d')!;
    
    const layerColors = ['#453229', '#634b35', '#7a624a', '#8a7458', '#424b54', '#2d3748', '#1a202c'];
    for (let y = 0; y < 512; y++) {
      const band = Math.floor((y / 512) * layerColors.length);
      sCtx.fillStyle = layerColors[band];
      sCtx.fillRect(0, y, 512, 1);
      if (Math.random() < 0.2) {
        sCtx.fillStyle = 'rgba(255,255,255,0.08)';
        sCtx.fillRect(0, y, 512, 1);
      }
    }
    const strataTexture = new THREE.CanvasTexture(strataCanvas);

    const wallMat = new THREE.MeshStandardMaterial({
      map: strataTexture,
      roughness: 0.8,
      metalness: 0.1,
      visible: layers.geology,
      transparent: true,
      opacity: layers.geology ? 0.9 : 0.0,
    });

    const blockDepth = 24;
    const wallGeoX = new THREE.PlaneGeometry(36, blockDepth);
    
    // Front
    const frontWall = new THREE.Mesh(wallGeoX, wallMat);
    frontWall.position.set(0, -blockDepth / 2, 18);
    blockGroup.add(frontWall);

    // Back
    const backWall = new THREE.Mesh(wallGeoX, wallMat);
    backWall.position.set(0, -blockDepth / 2, -18);
    backWall.rotateY(Math.PI);
    blockGroup.add(backWall);

    // Left
    const leftWall = new THREE.Mesh(wallGeoX, wallMat);
    leftWall.position.set(-18, -blockDepth / 2, 0);
    leftWall.rotateY(Math.PI / 2);
    blockGroup.add(leftWall);

    // Right
    const rightWall = new THREE.Mesh(wallGeoX, wallMat);
    rightWall.position.set(18, -blockDepth / 2, 0);
    rightWall.rotateY(-Math.PI / 2);
    blockGroup.add(rightWall);

    // 3. Volumetric Anomaly Core inside the block (Red/Orange/Yellow Lahit & Gold)
    const coreGeo = new THREE.SphereGeometry(6.5, 32, 32);
    coreGeo.scale(1.4, 0.9, 1.2);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xff3b00,
      emissive: 0xd97706,
      emissiveIntensity: 0.7,
      roughness: 0.25,
      metalness: 0.8,
      transparent: true,
      opacity: layers.anomaly3d ? 0.92 : 0,
      visible: layers.anomaly3d,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.set(-2, -12, 1);
    blockGroup.add(coreMesh);

    // Inner Gold Cluster
    const goldClusterGeo = new THREE.DodecahedronGeometry(2.8, 1);
    const goldClusterMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      metalness: 0.98,
      roughness: 0.12,
      clearcoat: 1.0,
      visible: layers.density,
    });
    const goldCluster = new THREE.Mesh(goldClusterGeo, goldClusterMat);
    goldCluster.position.set(-2, -12, 1);
    blockGroup.add(goldCluster);

    // Blue/Cyan Cavity & Room Anomaly (Boşluk / Oda Mezar / Tünel)
    const voidGeo = new THREE.SphereGeometry(7.2, 32, 32);
    voidGeo.scale(1.3, 0.7, 1.1);
    const voidMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0284c7,
      emissiveIntensity: 0.5,
      roughness: 0.3,
      metalness: 0.1,
      transparent: true,
      opacity: layers.seismic ? 0.75 : 0,
      visible: layers.seismic,
    });
    const voidMesh = new THREE.Mesh(voidGeo, voidMat);
    voidMesh.position.set(5, -15, -3);
    blockGroup.add(voidMesh);

    // Slicing Plane Cutting Through the Core
    const sliceGeo = new THREE.PlaneGeometry(37, 37);
    sliceGeo.rotateX(Math.PI / 2);
    const sliceMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slicePlane = new THREE.Mesh(sliceGeo, sliceMat);
    slicePlane.position.y = slicePlaneY;
    blockGroup.add(slicePlane);

    // Outer Bounding Wireframe Box
    const boxGeo = new THREE.BoxGeometry(36, blockDepth, 36);
    const boxEdges = new THREE.EdgesGeometry(boxGeo);
    const boxLine = new THREE.LineSegments(boxEdges, new THREE.LineBasicMaterial({ color: 0x475569 }));
    boxLine.position.set(0, -blockDepth / 2, 0);
    blockGroup.add(boxLine);

    // Animation Loop
    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.autoRotate = autoRotate;
      controls.update();
      goldCluster.rotation.y += 0.005;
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
  }, [session, slicePlaneY, layers, autoRotate]);

  // Mini Rotating 3D Voxel Coordinate Cube (Top-Right)
  useEffect(() => {
    const miniContainer = miniCubeRef.current;
    if (!miniContainer) return;

    const miniScene = new THREE.Scene();
    const miniCamera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    miniCamera.position.set(4, 3, 4);
    miniCamera.lookAt(0, 0, 0);

    const miniRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    miniRenderer.setSize(76, 76);
    miniRenderer.outputColorSpace = THREE.SRGBColorSpace;
    miniContainer.innerHTML = '';
    miniContainer.appendChild(miniRenderer.domElement);

    const cubeGeo = new THREE.BoxGeometry(1.8, 1.8, 1.8);
    const cubeMat = new THREE.MeshNormalMaterial({ wireframe: false });
    const cube = new THREE.Mesh(cubeGeo, cubeMat);
    miniScene.add(cube);

    const wireMat = new THREE.MeshBasicMaterial({ color: 0x00e5a3, wireframe: true });
    const wire = new THREE.Mesh(cubeGeo, wireMat);
    miniScene.add(wire);

    const axes = new THREE.AxesHelper(1.8);
    miniScene.add(axes);

    let miniId = 0;
    const animateMini = () => {
      miniId = requestAnimationFrame(animateMini);
      cube.rotation.y += 0.015;
      cube.rotation.x += 0.008;
      wire.rotation.copy(cube.rotation);
      miniRenderer.render(miniScene, miniCamera);
    };
    animateMini();

    return () => {
      cancelAnimationFrame(miniId);
      miniRenderer.dispose();
      if (miniRenderer.domElement.parentNode) {
        miniRenderer.domElement.parentNode.removeChild(miniRenderer.domElement);
      }
    };
  }, [panelCubeOpen]);

  // Reset 3D View Camera
  const handleResetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
      audioService.playRadarPing(800);
    }
  };

  // Helper for HUD opacity style
  const getHudOpacityClass = () => {
    if (hudZMode === 'focus_3d') return 'opacity-20 hover:opacity-100 transition-opacity duration-200 pointer-events-none hover:pointer-events-auto';
    switch (hudOpacity) {
      case 0: return 'opacity-0 pointer-events-none';
      case 35: return 'opacity-35 hover:opacity-95 transition-opacity duration-200';
      case 70: return 'opacity-70 hover:opacity-100 transition-opacity duration-200';
      case 100: default: return 'opacity-100';
    }
  };

  return (
    <div className="flex flex-col gap-2.5 p-1.5 sm:p-3 text-slate-200 font-sans">
      {/* Top Main Title & Navigation Bar */}
      <div className="p-2.5 sm:p-3 rounded-2xl border border-slate-800 bg-[#070c17] shadow-2xl flex flex-wrap items-center justify-between gap-3 font-data">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 via-amber-500 to-red-500 p-[1px] flex items-center justify-center shadow-lg flex-shrink-0">
            <div className="w-full h-full bg-[#060a12] rounded-xl flex items-center justify-center">
              <Box className="w-5 h-5 text-cyan-400" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-tech text-white font-extrabold text-base sm:text-lg tracking-wider">
                SCORPION <span className="text-cyan-400">VOXLER 3D ANALİZ</span>
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-950 border border-cyan-500 text-cyan-300 font-bold font-mono">
                JEOFİZİK HACİM &amp; KESİT
              </span>
            </div>
            <div className="text-slate-400 text-xs hidden sm:block">
              Altın, lahit, oda mezar ve tünel boşluklarının 3B eşyüzey, stratigrafi ve kesit analizi
            </div>
          </div>
        </div>

        {/* View Mode Tabs: HACİM, KESİT, VERİ KATMANI */}
        <div className="flex items-center gap-1.5 bg-slate-900/90 p-1 rounded-xl border border-slate-800">
          {[
            { id: 'hacim', label: 'HACİM', icon: <Box className="w-3.5 h-3.5" /> },
            { id: 'kesit', label: 'KESİT', icon: <Layers className="w-3.5 h-3.5" /> },
            { id: 'veri_katmani', label: 'VERİ KATMANI', icon: <Activity className="w-3.5 h-3.5" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id as typeof activeTab);
                audioService.playRadarPing(800);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                activeTab === tab.id
                  ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-950/60'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* KATMAN ÖN/ARKA PLAN VE DERİNLİK YÖNETİM BAR */}
      <div className="px-3 py-2 rounded-xl border border-cyan-900/60 bg-gradient-to-r from-[#091122] via-[#0b152b] to-[#070e1c] shadow-xl flex flex-wrap items-center justify-between gap-2.5 font-data text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-cyan-400 font-bold font-tech uppercase tracking-wide">
            <LayersIcon className="w-4 h-4 text-cyan-400" />
            <span>KATMAN DERİNLİĞİ &amp; ÖN / ARKA PLAN:</span>
          </div>

          {/* Master Quick Depth Presets */}
          <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-800 flex-wrap">
            <button
              onClick={() => {
                setLayersDepth('background');
                setScaleDepth('background');
                setTargetDepth('background');
                audioService.playRadarPing(850);
              }}
              className="px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold shadow-md shadow-cyan-950/60 transition-all cursor-pointer"
              title="Tüm panelleri arka plana alarak 3D yeraltı modelini net gösterir"
            >
              <Eye className="w-3.5 h-3.5 text-cyan-200" />
              <span>👑 3D Model Önde (Tüm Paneller Arkada)</span>
            </button>

            <button
              onClick={() => {
                setLayersDepth('foreground');
                setScaleDepth('foreground');
                setTargetDepth('foreground');
                audioService.playRadarPing(800);
              }}
              className="px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-600/40 transition-all cursor-pointer"
              title="Tüm panelleri (Veri Katmanı, Renk Ölçeği, Hedef) en ön plana al"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>✨ Tümünü Öne Al</span>
            </button>
          </div>
        </div>

        {/* Individual Panel Quick Depth Selectors */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Veri Katmanı Depth Selector */}
          <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[11px]">
            <span className="text-cyan-400 font-medium">📋 Veri Katmanı:</span>
            <button
              onClick={() => {
                setLayersDepth(layersDepth === 'foreground' ? 'background' : 'foreground');
                audioService.playRadarPing(700);
              }}
              className={`px-1.5 py-0.5 rounded font-mono font-bold text-[10px] transition-colors cursor-pointer ${
                layersDepth === 'foreground'
                  ? 'bg-cyan-500 text-black'
                  : layersDepth === 'background'
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-slate-900 text-slate-500'
              }`}
            >
              {layersDepth === 'foreground' ? '🔼 Önde' : layersDepth === 'background' ? '🔽 Arkada' : '➖ Gizli'}
            </button>
          </div>

          {/* Renk Ölçeği Depth Selector */}
          <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[11px]">
            <span className="text-amber-400 font-medium">🎨 Renk Ölçeği:</span>
            <button
              onClick={() => {
                setScaleDepth(scaleDepth === 'foreground' ? 'background' : 'foreground');
                audioService.playRadarPing(720);
              }}
              className={`px-1.5 py-0.5 rounded font-mono font-bold text-[10px] transition-colors cursor-pointer ${
                scaleDepth === 'foreground'
                  ? 'bg-amber-500 text-black'
                  : scaleDepth === 'background'
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-slate-900 text-slate-500'
              }`}
            >
              {scaleDepth === 'foreground' ? '🔼 Önde' : scaleDepth === 'background' ? '🔽 Arkada' : '➖ Gizli'}
            </button>
          </div>

          {/* Hedef Koordinatı Depth Selector */}
          <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[11px]">
            <span className="text-emerald-400 font-medium">🎯 Hedef:</span>
            <button
              onClick={() => {
                setTargetDepth(targetDepth === 'foreground' ? 'background' : 'foreground');
                audioService.playRadarPing(740);
              }}
              className={`px-1.5 py-0.5 rounded font-mono font-bold text-[10px] transition-colors cursor-pointer ${
                targetDepth === 'foreground'
                  ? 'bg-emerald-500 text-black'
                  : targetDepth === 'background'
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-slate-900 text-slate-500'
              }`}
            >
              {targetDepth === 'foreground' ? '🔼 Önde' : targetDepth === 'background' ? '🔽 Arkada' : '➖ Gizli'}
            </button>
          </div>

          {/* Cube Toggle */}
          <button
            onClick={() => {
              setPanelCubeOpen(!panelCubeOpen);
              audioService.playRadarPing(760);
            }}
            className={`px-2 py-1 rounded text-[11px] border flex items-center gap-1 transition-all cursor-pointer ${
              panelCubeOpen
                ? 'bg-purple-950/90 border-purple-500 text-purple-300 font-semibold'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            <span>🎲 Küp</span>
          </button>
        </div>
      </div>

      {/* Main 3D Viewport with Intelligently Positioned Non-Overlapping Panels */}
      <div className="relative rounded-2xl border border-slate-800 bg-[#060a14] overflow-hidden shadow-2xl min-h-[580px] sm:min-h-[640px] flex">
        
        {/* ============================================================== */}
        {/* PANEL 1: VERİ KATMANI (DATA LAYERS) - TOP LEFT               */}
        {/* ============================================================== */}
        {layersDepth === 'minimized' ? (
          <button
            onClick={() => {
              setLayersDepth('foreground');
              audioService.playRadarPing(800);
            }}
            className="absolute top-3 left-3 z-30 px-3 py-1.5 rounded-xl bg-[#080e1b]/95 border border-cyan-500/80 text-cyan-300 text-xs font-semibold shadow-2xl backdrop-blur-md flex items-center gap-2 hover:bg-cyan-950/80 transition-all cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            <span>📋 Veri Katmanları (5)</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-cyan-900/60 text-cyan-200">Aç ▾</span>
          </button>
        ) : (
          <div 
            className={`absolute top-3 left-3 w-56 sm:w-60 p-3 rounded-xl border font-data text-xs space-y-2 transition-all duration-300 ${
              layersDepth === 'foreground'
                ? 'z-30 bg-[#080e1b]/95 border-cyan-500/80 shadow-2xl shadow-cyan-950/50 backdrop-blur-md opacity-100 ring-1 ring-cyan-500/30'
                : 'z-10 bg-[#080e1b]/35 border-slate-700/50 shadow-sm backdrop-blur-[2px] opacity-25 hover:opacity-95'
            }`}
          >
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
              <div className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                <span className="text-[11px] font-tech text-cyan-400 font-bold uppercase tracking-wider">
                  VERİ KATMANI
                </span>
                <span className={`text-[8px] px-1 py-0.2 rounded font-mono font-bold ${
                  layersDepth === 'foreground' ? 'bg-cyan-950 text-cyan-300 border border-cyan-600' : 'bg-slate-800 text-slate-400'
                }`}>
                  {layersDepth === 'foreground' ? 'ÖN PLAN' : 'ARKA PLAN'}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {layersDepth === 'foreground' ? (
                  <button
                    onClick={() => {
                      setLayersDepth('background');
                      audioService.playRadarPing(650);
                    }}
                    className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 flex items-center gap-1 transition-colors cursor-pointer"
                    title="Arka Plana Al (Şeffaflaştır, 3D model arkasından görünsün)"
                  >
                    <span>🔽 Arkaya Al</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setLayersDepth('foreground');
                      audioService.playRadarPing(850);
                    }}
                    className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-500 hover:bg-cyan-400 text-black border border-cyan-400 shadow-md flex items-center gap-1 transition-colors cursor-pointer"
                    title="Ön Plana Al (Tam görünür ve odaklı yap)"
                  >
                    <span>🔼 Öne Al</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    setLayersDepth('minimized');
                    audioService.playRadarPing(600);
                  }}
                  className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                  title="Küçült"
                >
                  <Minimize2 className="w-3 h-3" />
                </button>
              </div>
            </div>

            {[
              { key: 'topography', label: 'Topografya', color: 'text-emerald-400' },
              { key: 'geology', label: 'Jeolojik Katmanlar', color: 'text-amber-400' },
              { key: 'seismic', label: 'Sismik Genlik', color: 'text-cyan-400' },
              { key: 'density', label: 'Yoğunluk Modeli', color: 'text-yellow-400' },
              { key: 'anomaly3d', label: '3D Anomali', color: 'text-red-400' },
            ].map((item) => {
              const isChecked = layers[item.key as keyof typeof layers];
              return (
                <label key={item.key} className="flex items-center justify-between cursor-pointer text-slate-300 hover:text-white transition-colors group">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => {
                        setLayers(prev => ({ ...prev, [item.key]: !isChecked }));
                        audioService.playRadarPing(700);
                      }}
                      className="accent-cyan-400 w-3.5 h-3.5 rounded"
                    />
                    <span className="text-[11px] group-hover:text-cyan-300">{item.label}</span>
                  </div>
                  <span className={`w-2 h-2 rounded-full ${isChecked ? 'bg-cyan-400' : 'bg-slate-700'}`} />
                </label>
              );
            })}

            {/* Slicing Depth Slider */}
            <div className="pt-2 border-t border-slate-800">
              <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                <span>Kesit Düzlemi (Y):</span>
                <span className="text-cyan-400 font-mono font-bold">{Math.abs(slicePlaneY)}m</span>
              </div>
              <input
                type="range"
                min="-24"
                max="-2"
                step="1"
                value={slicePlaneY}
                onChange={(e) => setSlicePlaneY(parseInt(e.target.value))}
                className="w-full accent-cyan-400 bg-slate-900 rounded cursor-pointer h-1.5"
              />
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* PANEL 2: VOXEL XYZ MINI-CUBE (TOP RIGHT)                       */}
        {/* ============================================================== */}
        {panelCubeOpen && (
          <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-1 font-data">
            <div className="p-1 rounded-xl bg-[#080e1b]/95 border border-slate-700/80 shadow-2xl backdrop-blur-md flex flex-col items-center relative group">
              <button
                onClick={() => setPanelCubeOpen(false)}
                className="absolute top-1 right-1 p-0.5 text-slate-400 hover:text-white rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                title="Kapat"
              >
                <Minimize2 className="w-2.5 h-2.5" />
              </button>
              <div ref={miniCubeRef} className="w-18 h-18 sm:w-20 sm:h-20" />
              <div className="text-[9px] font-mono text-cyan-300 font-bold -mt-1 pb-0.5">
                VOXEL XYZ
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* PANEL 3: RENK ÖLÇEĞİ (COLOR SCALE)                             */}
        {/* With Ön Plana Al / Arka Plana Al / Küçült Controls             */}
        {/* ============================================================== */}
        {scaleDepth === 'minimized' ? (
          <button
            onClick={() => {
              setScaleDepth('foreground');
              audioService.playRadarPing(800);
            }}
            className="absolute top-28 right-3 z-30 px-3 py-1.5 rounded-xl bg-[#080e1b]/95 border border-amber-500/80 text-amber-300 text-xs font-semibold shadow-2xl backdrop-blur-md flex items-center gap-2 hover:bg-amber-950/80 transition-all cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5 text-amber-400" />
            <span>🎨 Renk Ölçeği</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-900/60 text-amber-200">Aç ▾</span>
          </button>
        ) : (
          <div 
            className={`absolute top-28 sm:top-24 right-3 p-3 rounded-xl border font-data text-xs flex flex-col items-center transition-all duration-300 ${
              scaleDepth === 'foreground'
                ? 'z-30 bg-[#080e1b]/95 border-amber-500/80 shadow-2xl shadow-amber-950/50 backdrop-blur-md opacity-100 ring-1 ring-amber-500/30'
                : 'z-10 bg-[#080e1b]/35 border-slate-700/50 shadow-sm backdrop-blur-[2px] opacity-25 hover:opacity-95'
            }`}
          >
            <div className="w-full flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-800 gap-2">
              <div className="flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-[10px] font-tech text-amber-400 font-bold uppercase tracking-wider">
                  RENK ÖLÇEĞİ
                </span>
                <span className={`text-[8px] px-1 py-0.2 rounded font-mono font-bold ${
                  scaleDepth === 'foreground' ? 'bg-amber-950 text-amber-300 border border-amber-600' : 'bg-slate-800 text-slate-400'
                }`}>
                  {scaleDepth === 'foreground' ? 'ÖN PLAN' : 'ARKA PLAN'}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {scaleDepth === 'foreground' ? (
                  <button
                    onClick={() => {
                      setScaleDepth('background');
                      audioService.playRadarPing(650);
                    }}
                    className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                    title="Arka Plana Al"
                  >
                    <span>🔽 Arkaya Al</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setScaleDepth('foreground');
                      audioService.playRadarPing(850);
                    }}
                    className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500 hover:bg-amber-400 text-black border border-amber-400 shadow transition-colors cursor-pointer"
                    title="Ön Plana Al"
                  >
                    <span>🔼 Öne Al</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    setScaleDepth('minimized');
                    audioService.playRadarPing(600);
                  }}
                  className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                  title="Küçült"
                >
                  <Minimize2 className="w-2.5 h-2.5" />
                </button>
              </div>
            </div>

            <div className="flex gap-2.5">
              <div className="w-4 h-48 sm:h-56 rounded-md bg-gradient-to-b from-red-600 via-orange-500 via-yellow-400 via-green-400 via-cyan-400 to-blue-700 border border-slate-600 shadow-inner" />
              <div className="flex flex-col justify-between text-[9px] sm:text-[10px] font-mono text-slate-300">
                <span className="text-red-400 font-bold">1.00 (Metal/Altın)</span>
                <span className="text-orange-400 font-semibold">0.75 (Lahit)</span>
                <span className="text-yellow-400">0.50</span>
                <span className="text-green-400">0.00 (Zemin)</span>
                <span className="text-cyan-400">-0.50 (Oda Mezar)</span>
                <span className="text-blue-500 font-bold">-1.00 (Boşluk/Tünel)</span>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* PANEL 4: HEDEF KOORDİNATI (TARGET COORDINATES)                 */}
        {/* With Ön Plana Al / Arka Plana Al / Küçült Controls             */}
        {/* ============================================================== */}
        {targetDepth === 'minimized' ? (
          <button
            onClick={() => {
              setTargetDepth('foreground');
              audioService.playRadarPing(800);
            }}
            className="absolute bottom-4 right-3 z-30 px-3 py-1.5 rounded-xl bg-[#080e1b]/95 border border-emerald-500/80 text-emerald-300 text-xs font-semibold shadow-2xl backdrop-blur-md flex items-center gap-2 hover:bg-emerald-950/80 transition-all cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
            <span>🎯 Hedef: -5.80m Lahit</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-900/60 text-emerald-200">Aç ▾</span>
          </button>
        ) : (
          <div 
            className={`absolute bottom-4 right-3 p-3 rounded-xl border font-data text-xs space-y-1 transition-all duration-300 ${
              targetDepth === 'foreground'
                ? 'z-30 bg-[#080e1b]/95 border-emerald-500/80 shadow-2xl shadow-emerald-950/50 backdrop-blur-md opacity-100 ring-1 ring-emerald-500/30'
                : 'z-10 bg-[#080e1b]/35 border-slate-700/50 shadow-sm backdrop-blur-[2px] opacity-25 hover:opacity-95'
            }`}
          >
            <div className="flex items-center justify-between pb-1 border-b border-slate-800 gap-3">
              <div className="flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-[10px] text-emerald-400 font-tech font-bold uppercase tracking-wider">
                  HEDEF KOORDİNATI
                </span>
                <span className={`text-[8px] px-1 py-0.2 rounded font-mono font-bold ${
                  targetDepth === 'foreground' ? 'bg-emerald-950 text-emerald-300 border border-emerald-600' : 'bg-slate-800 text-slate-400'
                }`}>
                  {targetDepth === 'foreground' ? 'ÖN PLAN' : 'ARKA PLAN'}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {targetDepth === 'foreground' ? (
                  <button
                    onClick={() => {
                      setTargetDepth('background');
                      audioService.playRadarPing(650);
                    }}
                    className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                    title="Arka Plana Al"
                  >
                    <span>🔽 Arkaya Al</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setTargetDepth('foreground');
                      audioService.playRadarPing(850);
                    }}
                    className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500 hover:bg-emerald-400 text-black border border-emerald-400 shadow transition-colors cursor-pointer"
                    title="Ön Plana Al"
                  >
                    <span>🔼 Öne Al</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    setTargetDepth('minimized');
                    audioService.playRadarPing(600);
                  }}
                  className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                  title="Küçült"
                >
                  <Minimize2 className="w-2.5 h-2.5" />
                </button>
              </div>
            </div>

            <div className="flex justify-between gap-3 text-[11px]"><span className="text-slate-400">X (m):</span> <span className="text-white font-mono font-semibold">452,320</span></div>
            <div className="flex justify-between gap-3 text-[11px]"><span className="text-slate-400">Y (m):</span> <span className="text-white font-mono font-semibold">4,216,780</span></div>
            <div className="flex justify-between gap-3 text-[11px]"><span className="text-slate-400">Z (m):</span> <span className="text-amber-400 font-mono font-bold">-5.80 m (Lahit)</span></div>
            <div className="flex justify-between gap-3 text-[11px]"><span className="text-slate-400">Değer:</span> <span className="text-emerald-400 font-mono font-semibold">0.94</span></div>
            <div className="flex justify-between gap-3 text-[11px]"><span className="text-slate-400">Katman:</span> <span className="text-cyan-300 font-semibold">3D Anomali</span></div>
          </div>
        )}

        {/* Floating Bottom Left 3D Controls (Rotate, Reset) */}
        <div className="absolute bottom-4 left-3 z-20 flex items-center gap-1.5 font-data">
          <button
            onClick={() => {
              setAutoRotate(!autoRotate);
              audioService.playRadarPing(autoRotate ? 600 : 900);
            }}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold shadow-2xl backdrop-blur flex items-center gap-1.5 transition-all ${
              autoRotate
                ? 'bg-cyan-600 text-white border-cyan-400'
                : 'bg-[#080e1b]/90 text-slate-300 border-slate-700 hover:text-white'
            }`}
            title="3B Modeli Otomatik Döndür"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${autoRotate ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{autoRotate ? 'Dönüşü Durdur' : 'Oto Döndür'}</span>
          </button>

          <button
            onClick={handleResetCamera}
            className="px-2.5 py-1.5 rounded-xl bg-[#080e1b]/90 text-slate-300 border border-slate-700 hover:text-white text-xs font-semibold shadow-2xl backdrop-blur flex items-center gap-1.5 transition-all"
            title="Kamera Açısını Sıfırla"
          >
            <Compass className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Kamera Sıfırla</span>
          </button>
        </div>

        {/* Main 3D Canvas Mounting Container */}
        <div 
          ref={mountRef} 
          className="w-full h-full cursor-grab active:cursor-grabbing" 
        />
      </div>

      {/* Bottom 3 Cross-Section Sub-Panels (Matching Screenshot 1 & 3: KESİT-XZ, KESİT-YZ, ÜST GÖRÜNÜM XY) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-data">
        {/* Panel 1: KESİT - XZ */}
        <div className="p-3 rounded-xl border border-slate-800 bg-[#070c17] shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800">
            <span className="font-tech text-white font-bold text-xs tracking-wider">KESİT - XZ</span>
            <span className="text-[10px] text-cyan-400 font-mono">DÜŞEY DERİNLİK</span>
          </div>

          <div className="w-full h-36 rounded-lg bg-[#04070e] border border-slate-800 relative overflow-hidden flex items-center justify-center">
            {/* Simulated Geological cross-section with glowing anomaly */}
            <svg className="w-full h-full" viewBox="0 0 200 120">
              <defs>
                <radialGradient id="xzGlow" cx="50%" cy="55%" r="40%">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.9" />
                  <stop offset="40%" stopColor="#f59e0b" stopOpacity="0.8" />
                  <stop offset="70%" stopColor="#06b6d4" stopOpacity="0.6" />
                  <stop offset="100%" stopColor="transparent" stopOpacity="0" />
                </radialGradient>
              </defs>
              <rect x="0" y="0" width="200" height="25" fill="#453229" opacity="0.6" />
              <rect x="0" y="25" width="200" height="30" fill="#634b35" opacity="0.6" />
              <rect x="0" y="55" width="200" height="35" fill="#424b54" opacity="0.6" />
              <rect x="0" y="90" width="200" height="30" fill="#2d3748" opacity="0.6" />

              <circle cx="100" cy="65" r="32" fill="url(#xzGlow)" />
              <line x1="20" y1="20" x2="180" y2="20" stroke="#334155" strokeDasharray="3,3" />
              <line x1="20" y1="60" x2="180" y2="60" stroke="#334155" strokeDasharray="3,3" />
              <line x1="20" y1="100" x2="180" y2="100" stroke="#334155" strokeDasharray="3,3" />
            </svg>
            <div className="absolute top-2 left-2 text-[9px] font-mono text-slate-400">0 m</div>
            <div className="absolute top-1/2 left-2 text-[9px] font-mono text-cyan-400 -translate-y-1/2">-5.8 m (Lahit)</div>
            <div className="absolute bottom-2 left-2 text-[9px] font-mono text-slate-400">-50 m</div>
          </div>
        </div>

        {/* Panel 2: KESİT - YZ */}
        <div className="p-3 rounded-xl border border-slate-800 bg-[#070c17] shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800">
            <span className="font-tech text-white font-bold text-xs tracking-wider">KESİT - YZ</span>
            <span className="text-[10px] text-amber-400 font-mono">ENİNE PROFİL</span>
          </div>

          <div className="w-full h-36 rounded-lg bg-[#04070e] border border-slate-800 relative overflow-hidden flex items-center justify-center">
            <svg className="w-full h-full" viewBox="0 0 200 120">
              <defs>
                <radialGradient id="yzGlow" cx="50%" cy="50%" r="40%">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.9" />
                  <stop offset="50%" stopColor="#06b6d4" stopOpacity="0.7" />
                  <stop offset="100%" stopColor="transparent" stopOpacity="0" />
                </radialGradient>
              </defs>
              <path d="M 0 30 Q 50 15 100 35 T 200 25 L 200 120 L 0 120 Z" fill="#382923" opacity="0.6" />
              <circle cx="100" cy="62" r="30" fill="url(#yzGlow)" />
            </svg>
            <div className="absolute top-2 left-2 text-[9px] font-mono text-slate-400">Z(m) 0</div>
            <div className="absolute bottom-2 left-2 text-[9px] font-mono text-slate-400">-50 m</div>
          </div>
        </div>

        {/* Panel 3: ÜST GÖRÜNÜM (XY) */}
        <div className="p-3 rounded-xl border border-slate-800 bg-[#070c17] shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800">
            <span className="font-tech text-white font-bold text-xs tracking-wider">ÜST GÖRÜNÜM (XY)</span>
            <span className="text-[10px] text-emerald-400 font-mono">TOMOGRAFİ</span>
          </div>

          <div className="w-full h-36 rounded-lg bg-[#04070e] border border-slate-800 relative overflow-hidden flex items-center justify-center">
            <svg className="w-full h-full" viewBox="0 0 200 120">
              <defs>
                <radialGradient id="xyTopGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.95" />
                  <stop offset="30%" stopColor="#f59e0b" stopOpacity="0.85" />
                  <stop offset="60%" stopColor="#10b981" stopOpacity="0.6" />
                  <stop offset="85%" stopColor="#06b6d4" stopOpacity="0.5" />
                  <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0.2" />
                </radialGradient>
              </defs>
              <pattern id="xyGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1e293b" strokeWidth="0.8" />
              </pattern>
              <rect width="200" height="120" fill="url(#xyGrid)" />
              <ellipse cx="100" cy="60" rx="65" ry="45" fill="url(#xyTopGlow)" />
            </svg>
            <div className="absolute top-2 right-2 flex items-center gap-1 text-[9px] font-mono text-emerald-400">
              <span>▲ N</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="p-3 rounded-xl border border-slate-800 bg-[#070c17] shadow-xl flex flex-wrap items-center justify-between gap-3 font-data text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => {
              setVerticalExaggeration(v => (v >= 3.0 ? 1.0 : v + 0.5));
              audioService.playRadarPing(850);
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-1.5 transition-colors"
          >
            <Box className="w-4 h-4 text-cyan-400" />
            <span>3D DÜŞEY ABARTMA ({verticalExaggeration.toFixed(1)}x)</span>
          </button>

          <button
            onClick={() => {
              setLayers(l => ({ ...l, geology: !l.geology, anomaly3d: !l.anomaly3d }));
              audioService.playRadarPing(900);
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-1.5 transition-colors"
          >
            <Layers className="w-4 h-4 text-emerald-400" />
            <span>ÇOKLU KATMAN GEÇİŞİ</span>
          </button>

          <button
            onClick={() => {
              setSlicePlaneY(y => (y <= -20 ? -4 : y - 4));
              audioService.playRadarPing(950);
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-1.5 transition-colors"
          >
            <Sliders className="w-4 h-4 text-amber-400" />
            <span>KESİT DERİNLİĞİ ({Math.abs(slicePlaneY)}m)</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-slate-400">Doğrulanmış Hedef:</span>
          <span className="px-2.5 py-1 rounded bg-amber-950 border border-amber-500 text-amber-300 font-bold font-mono text-xs flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
            <span>LAHİT / ALTIN KÜPÜ (-5.80m)</span>
          </span>
        </div>
      </div>
    </div>
  );
};
