/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ScanSessionData, AnomalyPoint } from '../types/geophysics';
import { 
  Box, 
  Eye, 
  RotateCcw, 
  Layers, 
  Sliders, 
  ShieldAlert, 
  Maximize2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { audioService } from '../services/audioService';

interface Volume3DModuleProps {
  session: ScanSessionData;
}

export const Volume3DModule: React.FC<Volume3DModuleProps> = ({ session }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'cavities_only' | 'metals_only'>('all');
  const [sliceDepth, setSliceDepth] = useState<number>(50); // 0 to 50m
  const [wireframeOnly, setWireframeOnly] = useState<boolean>(false);
  const [isControlsCollapsed, setIsControlsCollapsed] = useState<boolean>(false);
  const [inspectedTarget, setInspectedTarget] = useState<string | null>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const objectsGroupRef = useRef<THREE.Group | null>(null);
  const cuttingPlaneMeshRef = useRef<THREE.Mesh | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL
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
    const height = container.clientHeight || 550;

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0x060a12);
    scene.fog = new THREE.FogExp2(0x060a12, 0.015);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.5, 300);
    camera.position.set(38, 28, 48);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    // Studio Environment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.7);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfff3d6, 1.8);
    dirLight.position.set(25, 40, 25);
    dirLight.castShadow = !isSoftwareGl;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2 + 0.3; // allow looking slightly from below
    controls.target.set(0, -12, 0);
    controls.update();

    // Main 3D subterranean objects group
    const mainGroup = new THREE.Group();
    objectsGroupRef.current = mainGroup;
    scene.add(mainGroup);

    // Ground Surface Wireframe Grid (Z=0)
    const groundGrid = new THREE.GridHelper(40, 20, 0x10b981, 0x1e293b);
    groundGrid.position.set(0, 0, 0);
    scene.add(groundGrid);

    // Subterranean Bounding Box (40m width x 40m length x 50m depth)
    // Scale: 1 Three.js unit = 1 meter, Y is down (negative)
    const boxGeo = new THREE.BoxGeometry(40, 50, 40);
    const boxEdges = new THREE.EdgesGeometry(boxGeo);
    const boxLine = new THREE.LineSegments(boxEdges, new THREE.LineBasicMaterial({ color: 0x334155 }));
    boxLine.position.set(0, -25, 0);
    scene.add(boxLine);

    // Vertical Depth Ruler (-50m ticks)
    for (let d = 0; d <= 50; d += 10) {
      const tickGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-20, -d, -20),
        new THREE.Vector3(-22, -d, -20),
      ]);
      const tickLine = new THREE.Line(tickGeo, new THREE.LineBasicMaterial({ color: 0x00e5a3 }));
      scene.add(tickLine);
    }

    // Cutting Plane Visualizer
    const planeGeo = new THREE.PlaneGeometry(42, 42);
    planeGeo.rotateX(Math.PI / 2);
    const planeMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cuttingPlane = new THREE.Mesh(planeGeo, planeMat);
    cuttingPlane.position.y = -sliceDepth;
    cuttingPlaneMeshRef.current = cuttingPlane;
    scene.add(cuttingPlane);

    // Build Subterranean Anomaly Meshes from session points
    const anomalyGroup = new THREE.Group();
    anomalyGroup.name = 'anomalies';

    session.points.forEach((pt) => {
      // Map to 3D center: X: 0..40 -> -20..20, Y: -depth, Z: 0..40 -> -20..20
      const posX = pt.x - 20;
      const posY = -pt.depth;
      const posZ = pt.y - 20;

      const subGroup = new THREE.Group();
      subGroup.position.set(posX, posY, posZ);
      subGroup.userData = { pt };

      if (pt.classification === 'ALTIN_DEGERLI_METAL') {
        // High-luster gold cluster
        const geo = new THREE.DodecahedronGeometry(pt.width * 1.2, 1);
        const mat = new THREE.MeshPhysicalMaterial({
          color: 0xffd700,
          emissive: 0xb45309,
          emissiveIntensity: 0.35,
          metalness: 0.95,
          roughness: 0.18,
          clearcoat: 1.0,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        subGroup.add(mesh);

        // Surrounding magnetic field contour ring
        const ringGeo = new THREE.TorusGeometry(pt.width * 2.2, 0.08, 8, 32);
        ringGeo.rotateX(Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, wireframe: true });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        subGroup.add(ring);

      } else if (pt.classification === 'ODA_MEZAR_BOSLUK') {
        // Hollow stone chamber room with carved walls
        const roomW = pt.width;
        const roomH = pt.height;
        const roomL = pt.length;

        // Outer chamber boundary
        const geo = new THREE.BoxGeometry(roomW, roomH, roomL);
        const mat = new THREE.MeshStandardMaterial({
          color: 0x06b6d4,
          transparent: true,
          opacity: 0.45,
          roughness: 0.4,
          metalness: 0.1,
          wireframe: wireframeOnly,
        });
        const mesh = new THREE.Mesh(geo, mat);
        subGroup.add(mesh);

        // Chamber wireframe edges
        const edges = new THREE.EdgesGeometry(geo);
        const edgeLine = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x22d3ee }));
        subGroup.add(edgeLine);

      } else if (pt.classification === 'LAHIT_KAYA_MEZAR') {
        // Carved Stone Sarcophagus (Lahit) with Golden Inlays
        const sarcBaseGeo = new THREE.BoxGeometry(pt.width, pt.height * 0.7, pt.length);
        const sarcMat = new THREE.MeshStandardMaterial({
          color: 0xd97706,
          roughness: 0.5,
          metalness: 0.35,
        });
        const sarcBase = new THREE.Mesh(sarcBaseGeo, sarcMat);
        subGroup.add(sarcBase);

        // Ornate Sarcophagus Lid with Golden Crown
        const lidGeo = new THREE.CylinderGeometry(pt.width * 0.55, pt.width * 0.55, pt.length, 12, 1, false, 0, Math.PI);
        lidGeo.rotateZ(Math.PI / 2);
        const lidMat = new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          metalness: 0.7,
          roughness: 0.25,
        });
        const lid = new THREE.Mesh(lidGeo, lidMat);
        lid.position.y = pt.height * 0.4;
        subGroup.add(lid);

        // Inner Golden Relic glow
        const relicGeo = new THREE.SphereGeometry(pt.width * 0.25, 16, 16);
        const relicMat = new THREE.MeshPhysicalMaterial({
          color: 0xffd700,
          emissive: 0xb45309,
          emissiveIntensity: 0.8,
          metalness: 0.95,
          roughness: 0.1,
        });
        const relic = new THREE.Mesh(relicGeo, relicMat);
        subGroup.add(relic);

      } else if (pt.classification === 'TUNEL_GALERI') {
        // Subsurface arched gallery / tunnel
        const tunnelGeo = new THREE.CylinderGeometry(pt.width * 0.7, pt.width * 0.7, pt.length, 16, 1, true);
        tunnelGeo.rotateZ(Math.PI / 2);
        const tunnelMat = new THREE.MeshStandardMaterial({
          color: 0xa855f7,
          transparent: true,
          opacity: 0.5,
          side: THREE.DoubleSide,
          roughness: 0.3,
        });
        const tunnelMesh = new THREE.Mesh(tunnelGeo, tunnelMat);
        subGroup.add(tunnelMesh);

      } else {
        // Iron / Mineral anomaly
        const geo = new THREE.BoxGeometry(pt.width, pt.height, pt.length);
        const mat = new THREE.MeshStandardMaterial({
          color: 0xef4444,
          metalness: 0.8,
          roughness: 0.3,
        });
        const mesh = new THREE.Mesh(geo, mat);
        subGroup.add(mesh);
      }

      anomalyGroup.add(subGroup);
    });

    mainGroup.add(anomalyGroup);

    // Geological Strata Slices (Semi-transparent geological bed layers)
    const strataColors = [0x1e293b, 0x1e3a5f, 0x14532d, 0x3f2d1e];
    for (let i = 1; i <= 4; i++) {
      const strataGeo = new THREE.PlaneGeometry(39.8, 39.8);
      strataGeo.rotateX(Math.PI / 2);
      const strataMat = new THREE.MeshBasicMaterial({
        color: strataColors[i - 1],
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
      });
      const strataMesh = new THREE.Mesh(strataGeo, strataMat);
      strataMesh.position.y = -i * 12;
      mainGroup.add(strataMesh);
    }

    // Animation Loop
    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const delta = clock.getDelta();

      // Subtle rotation on gold ring
      const goldAnom = anomalyGroup.children.find(c => c.userData?.pt?.classification === 'ALTIN_DEGERLI_METAL');
      if (goldAnom && goldAnom.children[1]) {
        goldAnom.children[1].rotation.z += delta * 0.6;
      }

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
  }, [session, wireframeOnly]);

  // Handle Dynamic Cutting Plane and Filter Changes
  useEffect(() => {
    if (cuttingPlaneMeshRef.current) {
      cuttingPlaneMeshRef.current.position.y = -sliceDepth;
    }

    if (objectsGroupRef.current) {
      const anomalyGroup = objectsGroupRef.current.getObjectByName('anomalies');
      if (anomalyGroup) {
        anomalyGroup.children.forEach((child) => {
          const pt: AnomalyPoint = child.userData?.pt;
          if (!pt) return;

          let visible = true;
          // Depth cutting plane check
          if (pt.depth > sliceDepth) {
            visible = false;
          }

          // Category filter check
          if (filterMode === 'cavities_only') {
            visible = visible && (pt.classification === 'ODA_MEZAR_BOSLUK' || pt.classification === 'TUNEL_GALERI');
          } else if (filterMode === 'metals_only') {
            visible = visible && (pt.classification === 'ALTIN_DEGERLI_METAL' || pt.classification === 'DEMIR_FERROMANYETIK' || pt.classification === 'GUMUS_BAKIR');
          }

          child.visible = visible;
        });
      }
    }
  }, [sliceDepth, filterMode]);

  return (
    <div className="relative w-full h-[640px] rounded-xl border border-slate-800 bg-[#060a12] overflow-hidden shadow-2xl flex flex-col">
      {/* 3D WebGL Canvas Container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top Left Spec Badge */}
      <div className="absolute top-3 left-3 flex flex-col gap-1 pointer-events-none font-data z-10">
        <div className="px-2.5 py-1 rounded bg-[#0b1320]/90 border border-slate-700/80 text-xs text-white backdrop-blur shadow-lg flex items-center gap-2">
          <Box className="w-4 h-4 text-amber-400" />
          <span className="font-tech font-bold uppercase tracking-wide">SCORPION 3D HACİM MODELİ</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-950 border border-amber-600 text-amber-300">
            0-50m İSOSURFACE
          </span>
        </div>
        <div className="text-[10px] text-slate-400 bg-slate-950/80 px-2 py-0.5 rounded border border-slate-800/80 w-fit">
          Döndürmek için Sol Tık + Sürükle | Yakınlaşmak için Tekerlek | Kaydırmak için Sağ Tık
        </div>
      </div>

      {/* 3D Subterranean Depth Indicators Top Right */}
      <div className="absolute top-3 right-3 flex items-center gap-2 pointer-events-none font-data z-10">
        <div className="px-3 py-1.5 rounded-lg bg-[#0b121e]/90 border border-slate-700/80 text-[11px] text-slate-300 shadow-xl pointer-events-auto">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
            <span className="font-semibold text-white">Altın: 4.2m</span>
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 ml-2" />
            <span className="font-semibold text-white">Oda Mezar: 7.8m</span>
            <span className="w-2.5 h-2.5 rounded-full bg-purple-400 ml-2" />
            <span className="font-semibold text-white">Tünel: 18.5m</span>
          </div>
        </div>
      </div>

      {/* Unified Ergonomic Collapsible Bottom Dock (Zero Viewport Occlusion) */}
      <div 
        className={`absolute bottom-3 left-1/2 transform -translate-x-1/2 w-[95%] max-w-4xl z-20 transition-all duration-300 ${
          isControlsCollapsed ? 'translate-y-full opacity-60 hover:opacity-100' : 'translate-y-0'
        }`}
      >
        {/* Collapse / Expand Toggle Button */}
        <div className="flex justify-center -mb-2">
          <button
            onClick={() => setIsControlsCollapsed(!isControlsCollapsed)}
            className="px-3 py-1 rounded-t-md bg-[#0d1626] border-t border-x border-slate-700 text-[10px] text-slate-300 font-data hover:text-emerald-400 flex items-center gap-1 shadow-lg"
          >
            {isControlsCollapsed ? (
              <>
                <ChevronUp className="w-3 h-3 text-emerald-400" />
                <span>3D Kontrollerini Göster</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3 h-3 text-emerald-400" />
                <span>Sinema Modu (Kontrolleri Gizle)</span>
              </>
            )}
          </button>
        </div>

        {/* Dock Card */}
        <div className="p-3 rounded-xl bg-[#090f1b]/95 border border-slate-700/80 shadow-2xl backdrop-blur-md font-data text-xs flex flex-wrap items-center justify-between gap-4">
          {/* Depth Cutting Plane Slider */}
          <div className="flex-1 min-w-[240px]">
            <div className="flex justify-between items-center text-[11px] mb-1">
              <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                Yatay Derinlik Kesit Düzlemi (Z-Cut):
              </span>
              <span className="text-cyan-400 font-mono font-bold">{sliceDepth} Metre</span>
            </div>
            <input
              type="range"
              min="2"
              max="50"
              step="1"
              value={sliceDepth}
              onChange={(e) => setSliceDepth(parseInt(e.target.value))}
              className="w-full accent-cyan-400 bg-slate-900 rounded cursor-pointer h-2"
            />
            <div className="flex justify-between text-[9px] text-slate-500 mt-0.5">
              <span>0m Yüzey</span>
              <span>25m Orta Katman</span>
              <span>50m Maks Penetrasyon</span>
            </div>
          </div>

          {/* Anomaly Category Filter Pills */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                setFilterMode('all');
                audioService.playRadarPing(700);
              }}
              className={`px-3 py-1.5 rounded text-[11px] font-medium border transition-colors ${
                filterMode === 'all'
                  ? 'bg-emerald-950 border-emerald-500 text-emerald-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Tüm Yeraltı Hacmi
            </button>
            <button
              onClick={() => {
                setFilterMode('cavities_only');
                audioService.playCavityResonance(8);
              }}
              className={`px-3 py-1.5 rounded text-[11px] font-medium border transition-colors ${
                filterMode === 'cavities_only'
                  ? 'bg-cyan-950 border-cyan-500 text-cyan-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Yalnızca Boşluk &amp; Tüneller
            </button>
            <button
              onClick={() => {
                setFilterMode('metals_only');
                audioService.playMetalChirp(92);
              }}
              className={`px-3 py-1.5 rounded text-[11px] font-medium border transition-colors ${
                filterMode === 'metals_only'
                  ? 'bg-amber-950 border-amber-500 text-amber-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Yalnızca Metaller
            </button>
          </div>

          {/* Wireframe Toggle */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setWireframeOnly(!wireframeOnly)}
              className={`px-3 py-1.5 rounded text-[11px] font-medium border transition-colors flex items-center gap-1.5 ${
                wireframeOnly
                  ? 'bg-purple-950 border-purple-500 text-purple-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Tel Çerçeve (Wireframe)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
