import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CellCoord } from '../types/multiplayer';

interface TowerMap3DProps {
  board: number[][];
  initialGrid: number[][];
  gridSize: number;
  selectedCell: CellCoord | null;
  errorCells: CellCoord[];
  title?: string;
}

function readIsDarkTheme(): boolean {
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

export const TowerMap3D: React.FC<TowerMap3DProps> = ({
  board,
  initialGrid,
  gridSize,
  selectedCell,
  errorCells,
  title = '3D Building Map',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [yawAngle, setYawAngle] = useState<number>(38);
  const [isDark, setIsDark] = useState<boolean>(readIsDarkTheme);
  const dragState = useRef<{ dragging: boolean; lastX: number }>({ dragging: false, lastX: 0 });

  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    meshes: THREE.Mesh[][];
    baseMat: THREE.MeshStandardMaterial;
    frameId: number;
  } | null>(null);

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(readIsDarkTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 320;
    const height = 280;

    const scene = new THREE.Scene();
    const bgHex = isDark ? 0x0b1222 : 0xf1f5f9;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, gridSize * 2.4 + 4, gridSize * 4.5 + 14);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, isDark ? 0.78 : 0.92);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.0);
    dirLight.position.set(8, 15, 10);
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x3b82f6, 0.4);
    rimLight.position.set(-8, 6, -10);
    scene.add(rimLight);

    const baseGeo = new THREE.BoxGeometry(gridSize + 0.7, 0.22, gridSize + 0.7);
    const baseMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x162238 : 0xe2e8f0,
      roughness: 0.78,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.set(0, -0.11, 0);
    scene.add(baseMesh);

    const gridHelper = new THREE.GridHelper(
      gridSize,
      gridSize,
      isDark ? 0x3b82f6 : 0x64748b,
      isDark ? 0x26354d : 0xcbd5e1
    );
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    const meshes: THREE.Mesh[][] = [];
    const edgesList: THREE.EdgesGeometry[] = [];
    const lineMat = new THREE.LineBasicMaterial({
      color: isDark ? 0x0f172a : 0x334155,
      transparent: true,
      opacity: isDark ? 0.55 : 0.35,
    });
    const offset = (gridSize - 1) / 2;

    for (let r = 0; r < gridSize; r++) {
      const rowMeshes: THREE.Mesh[] = [];
      for (let c = 0; c < gridSize; c++) {
        const geo = new THREE.BoxGeometry(0.74, 1, 0.74);
        const mat = new THREE.MeshStandardMaterial({
          color: 0x3b82f6,
          roughness: 0.32,
          metalness: 0.14,
        });
        const mesh = new THREE.Mesh(geo, mat);
        const edgeGeo = new THREE.EdgesGeometry(geo);
        edgesList.push(edgeGeo);
        mesh.add(new THREE.LineSegments(edgeGeo, lineMat));
        mesh.position.set(c - offset, 0.05, r - offset);
        scene.add(mesh);
        rowMeshes.push(mesh);
      }
      meshes.push(rowMeshes);
    }

    let frameId = 0;
    const renderLoop = () => {
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(renderLoop);
    };
    renderLoop();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 320;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener('resize', handleResize);

    sceneRef.current = { renderer, scene, camera, meshes, baseMat, frameId };

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(frameId);
      meshes.flat().forEach((m) => {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
      edgesList.forEach((e) => e.dispose());
      lineMat.dispose();
      baseGeo.dispose();
      baseMat.dispose();
      renderer.dispose();
      sceneRef.current = null;
    };
  }, [gridSize, isDark]);

  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const rad = (yawAngle * Math.PI) / 180;
    const dist = gridSize * 1.6 + 2.5;
    ctx.camera.position.set(Math.sin(rad) * dist, gridSize * 1.05 + 2.3, Math.cos(rad) * dist);
    ctx.camera.lookAt(0, gridSize * 0.25, 0);

    const errSet = new Set(errorCells.map((e) => `${e.row},${e.col}`));

    for (let r = 0; r < gridSize; r++) {
      for (let c = 0; c < gridSize; c++) {
        const mesh = ctx.meshes[r]?.[c];
        if (!mesh) continue;
        const val = board[r]?.[c] ?? 0;
        const isGiven = (initialGrid[r]?.[c] ?? 0) !== 0;
        const isSelected = selectedCell?.row === r && selectedCell?.col === c;
        const isError = errSet.has(`${r},${c}`);

        const h = val > 0 ? val * 0.54 : 0.07;
        mesh.scale.set(1, h, 1);
        mesh.position.y = h / 2;

        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (val === 0) {
          mat.color.setHex(isSelected ? 0x3b82f6 : isDark ? 0x1e293b : 0xcbd5e1);
          mat.emissive.setHex(isSelected ? 0x1d4ed8 : 0x000000);
        } else if (isError) {
          mat.color.setHex(0xef4444);
          mat.emissive.setHex(isDark ? 0x7f1d1d : 0x450a0a);
        } else if (isSelected) {
          mat.color.setHex(0x3b82f6);
          mat.emissive.setHex(isDark ? 0x1e40af : 0x1d4ed8);
        } else if (isGiven) {
          mat.color.setHex(0xf59e0b);
          mat.emissive.setHex(0x000000);
        } else {
          mat.color.setHex(0x16a34a);
          mat.emissive.setHex(0x000000);
        }
      }
    }
  }, [board, initialGrid, gridSize, selectedCell, errorCells, yawAngle, isDark]);

  return (
    <div className="tower-map-card">
      <div className="tower-map-header">
        <span>{title}</span>
        <div className="tower-map-controls">
          <button type="button" className="pill-btn" onClick={() => setYawAngle(38)}>
            Iso
          </button>
          <button type="button" className="pill-btn" onClick={() => setYawAngle(0)}>
            Front
          </button>
          <button type="button" className="pill-btn" onClick={() => setYawAngle(90)}>
            Side
          </button>
          <div className="camera-slider">
            <label htmlFor={`yaw-${title}`}>Angle</label>
            <input
              id={`yaw-${title}`}
              type="range"
              min={0}
              max={360}
              value={yawAngle}
              onChange={(e) => setYawAngle(Number(e.target.value))}
            />
          </div>
        </div>
      </div>

      <div
        ref={containerRef}
        className="tower-map-canvas"
        onPointerDown={(e) => {
          dragState.current = { dragging: true, lastX: e.clientX };
        }}
        onPointerMove={(e) => {
          if (!dragState.current.dragging) return;
          const dx = e.clientX - dragState.current.lastX;
          dragState.current.lastX = e.clientX;
          setYawAngle((prev) => (prev - dx * 0.65 + 360) % 360);
        }}
        onPointerUp={() => {
          dragState.current.dragging = false;
        }}
        onPointerLeave={() => {
          dragState.current.dragging = false;
        }}
      />

      <div className="tower-legend-row">
        <span>Drag 3D view to orbit</span>
        <span>Gold: Given • Green: Placed • Blue: Selected • Red: Error</span>
      </div>
    </div>
  );
};
