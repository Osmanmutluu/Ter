/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ScanSessionData } from '../types/geophysics';
import { 
  Grid3X3, 
  Sliders, 
  RotateCcw, 
  Layers, 
  Eye, 
  ChevronDown, 
  ChevronUp,
  Info
} from 'lucide-react';
import { audioService } from '../services/audioService';

interface Voxel3DModuleProps {
  session: ScanSessionData;
}

export const Voxel3DModule: React.FC<Voxel3DModuleProps> = ({ session }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [minDensity, setMinDensity] = useState<number>(0.2);
  const [maxZLayer, setMaxZLayer] = useState<number>(20); // 0 to 20
  const [showVoidsOnly, setShowVoidsOnly] = useState<boolean>(false);
  const [isControlsCollapsed, setIsControlsCollapsed] = useState<boolean>(false);
  const [selectedVoxelInfo, setSelectedVoxelInfo] = useState<{ x: number; y: number; depthM: number; density: number; type: string } | null>(null);

  const instancedMeshRef = useRef<THREE.InstancedMesh | null>(null);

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
    scene.background = new THREE.Color(0x060911);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.5, 300);
    camera.position.set(28, 22, 34);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    container.appendChild(renderer.domElement);

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x1e293b, 0.9);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xffe4b5, 1.4);
    dirLight.position.set(20, 30, 20);
    scene.add(dirLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.05;
    controls.target.set(0, -10, 0);
    controls.update();

    // Bounding Box
    const boxGeo = new THREE.BoxGeometry(20, 25, 20);
    const boxEdges = new THREE.EdgesGeometry(boxGeo);
    const boxLine = new THREE.LineSegments(boxEdges, new THREE.LineBasicMaterial({ color: 0x334155 }));
    boxLine.position.set(0, -12.5, 0);
    scene.add(boxLine);

    // Build Voxels using InstancedMesh
    const { dimX, dimY, dimZ, voxels } = session.voxelGrid;
    const totalVoxels = voxels.length;

    // Voxel cube geometry slightly smaller than 1 unit for grid spacing
    const voxelGeo = new THREE.BoxGeometry(0.85, 0.85, 0.85);
    const voxelMat = new THREE.MeshStandardMaterial({
      roughness: 0.3,
      metalness: 0.2,
    });

    const instancedMesh = new THREE.InstancedMesh(voxelGeo, voxelMat, totalVoxels);
    instancedMeshRef.current = instancedMesh;

    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();

    voxels.forEach((v, idx) => {
      // Map to 3D center
      const posX = (v.x - dimX / 2) * 1.1;
      const posY = -v.z * 1.1;
      const posZ = (v.y - dimY / 2) * 1.1;

      matrix.setPosition(posX, posY, posZ);
      instancedMesh.setMatrixAt(idx, matrix);

      // Color based on density & classification
      if (v.classification === 'ALTIN_DEGERLI_METAL') {
        color.setHex(0xfbbf24); // gold
      } else if (v.classification === 'ODA_MEZAR_BOSLUK') {
        color.setHex(0x06b6d4); // cyan void
      } else if (v.classification === 'TUNEL_GALERI') {
        color.setHex(0xa855f7); // purple tunnel
      } else if (v.density > 0.8) {
        color.setHex(0xef4444); // dense rock / iron
      } else if (v.density > 0.5) {
        color.setHex(0x3b82f6); // bedrock
      } else {
        color.setHex(0x334155); // low density soil
      }

      instancedMesh.setColorAt(idx, color);
    });

    instancedMesh.instanceMatrix.needsUpdate = true;
    if (instancedMesh.instanceColor) {
      instancedMesh.instanceColor.needsUpdate = true;
    }
    scene.add(instancedMesh);

    // Animation Loop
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
  }, [session]);

  // Update Voxel Visibility & Scaling based on density and Z-slice
  useEffect(() => {
    const instancedMesh = instancedMeshRef.current;
    if (!instancedMesh) return;

    const { dimX, dimY, voxels } = session.voxelGrid;
    const matrix = new THREE.Matrix4();

    voxels.forEach((v, idx) => {
      let isVisible = v.z <= maxZLayer;

      if (showVoidsOnly) {
        isVisible = isVisible && (v.density < 0.25 || v.classification === 'ODA_MEZAR_BOSLUK' || v.classification === 'TUNEL_GALERI');
      } else {
        isVisible = isVisible && (v.density >= minDensity || v.classification !== undefined);
      }

      if (isVisible) {
        const posX = (v.x - dimX / 2) * 1.1;
        const posY = -v.z * 1.1;
        const posZ = (v.y - dimY / 2) * 1.1;
        matrix.makeScale(1, 1, 1);
        matrix.setPosition(posX, posY, posZ);
      } else {
        // Zero scale to hide
        matrix.makeScale(0, 0, 0);
      }

      instancedMesh.setMatrixAt(idx, matrix);
    });

    instancedMesh.instanceMatrix.needsUpdate = true;
  }, [minDensity, maxZLayer, showVoidsOnly, session]);

  return (
    <div className="relative w-full h-[640px] rounded-xl border border-slate-800 bg-[#060a12] overflow-hidden shadow-2xl flex flex-col">
      {/* Three.js Canvas Container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top Left Spec Badge */}
      <div className="absolute top-3 left-3 flex flex-col gap-1 pointer-events-none font-data z-10">
        <div className="px-2.5 py-1 rounded bg-[#0b1320]/90 border border-slate-700/80 text-xs text-white backdrop-blur shadow-lg flex items-center gap-2">
          <Grid3X3 className="w-4 h-4 text-teal-400" />
          <span className="font-tech font-bold uppercase tracking-wide">3B DİJİTAL VOXEL IZGARA MODELİ</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-950 border border-teal-600 text-teal-300 font-mono">
            {session.voxelGrid.dimX}x{session.voxelGrid.dimY}x{session.voxelGrid.dimZ} [{(session.voxelGrid.dimX * session.voxelGrid.dimY * session.voxelGrid.dimZ)} VOXEL]
          </span>
        </div>
      </div>

      {/* Unified Ergonomic Collapsible Bottom Dock */}
      <div 
        className={`absolute bottom-3 left-1/2 transform -translate-x-1/2 w-[95%] max-w-4xl z-20 transition-all duration-300 ${
          isControlsCollapsed ? 'translate-y-full opacity-60 hover:opacity-100' : 'translate-y-0'
        }`}
      >
        <div className="flex justify-center -mb-2">
          <button
            onClick={() => setIsControlsCollapsed(!isControlsCollapsed)}
            className="px-3 py-1 rounded-t-md bg-[#0d1626] border-t border-x border-slate-700 text-[10px] text-slate-300 font-data hover:text-emerald-400 flex items-center gap-1 shadow-lg"
          >
            {isControlsCollapsed ? (
              <>
                <ChevronUp className="w-3 h-3 text-emerald-400" />
                <span>Voxel Kontrollerini Göster</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3 h-3 text-emerald-400" />
                <span>Sinema Modu (Kontrolleri Gizle)</span>
              </>
            )}
          </button>
        </div>

        <div className="p-3 rounded-xl bg-[#090f1b]/95 border border-slate-700/80 shadow-2xl backdrop-blur-md font-data text-xs flex flex-wrap items-center justify-between gap-4">
          {/* Density Threshold Slider */}
          <div className="flex-1 min-w-[200px]">
            <div className="flex justify-between items-center text-[11px] mb-1">
              <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-teal-400" />
                Minimum Yoğunluk Filtresi:
              </span>
              <span className="text-teal-400 font-mono font-bold">{(minDensity * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min="0.0"
              max="0.8"
              step="0.05"
              value={minDensity}
              onChange={(e) => setMinDensity(parseFloat(e.target.value))}
              className="w-full accent-teal-400 bg-slate-900 rounded cursor-pointer h-2"
            />
          </div>

          {/* Z Layer Peeling Slider */}
          <div className="flex-1 min-w-[200px]">
            <div className="flex justify-between items-center text-[11px] mb-1">
              <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                Katman Soyma (Z-Layer):
              </span>
              <span className="text-cyan-400 font-mono font-bold">{maxZLayer} / 20 Katman</span>
            </div>
            <input
              type="range"
              min="1"
              max="20"
              step="1"
              value={maxZLayer}
              onChange={(e) => setMaxZLayer(parseInt(e.target.value))}
              className="w-full accent-cyan-400 bg-slate-900 rounded cursor-pointer h-2"
            />
          </div>

          {/* Voids Toggle */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setShowVoidsOnly(!showVoidsOnly);
                audioService.playRadarPing(800);
              }}
              className={`px-3 py-1.5 rounded text-[11px] font-medium border transition-colors flex items-center gap-1.5 ${
                showVoidsOnly
                  ? 'bg-cyan-950 border-cyan-500 text-cyan-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Yalnızca Boşluk Voxel'leri
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
