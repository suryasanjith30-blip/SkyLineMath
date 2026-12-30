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

export const TowerMap3D: React.FC<TowerMap3DProps> = ({
  board,
  initialGrid,
  gridSize,
  selectedCell,
  errorCells,
  title = '3D Building Map',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [yawAngle, setYawAngle] = useState<number>(40);

  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    meshes: THREE.Mesh[][];
    frameId: number;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 300;
    const height = 220;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.72);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xfff4e0, 0.95);
    dirLight.position.set(8, 14, 10);
    scene.add(dirLight);

    const baseGeo = new THREE.BoxGeometry(gridSize + 0.6, 0.18, gridSize + 0.6);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.set(0, -0.09, 0);
    scene.add(baseMesh);

    const gridHelper = new THREE.GridHelper(gridSize, gridSize, 0x38bdf8, 0x334155);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    const meshes: THREE.Mesh[][] = [];
    const offset = (gridSize - 1) / 2;

    for (let r = 0; r < gridSize; r++) {
      const rowMeshes: THREE.Mesh[] = [];
      for (let c = 0; c < gridSize; c++) {
        const geo = new THREE.BoxGeometry(0.72, 1, 0.72);
        const mat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          roughness: 0.35,
          metalness: 0.15,
        });
        const mesh = new THREE.Mesh(geo, mat);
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
      const w = container.clientWidth || 300;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener('resize', handleResize);

    sceneRef.current = { renderer, scene, camera, meshes, frameId };

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(frameId);
      meshes.flat().forEach((m) => {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
      baseGeo.dispose();
      baseMat.dispose();
      renderer.dispose();
      sceneRef.current = null;
    };
  }, [gridSize]);

  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const rad = (yawAngle * Math.PI) / 180;
    const dist = gridSize * 1.65 + 2.4;
    ctx.camera.position.set(Math.sin(rad) * dist, gridSize * 1.1 + 2.2, Math.cos(rad) * dist);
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

        const h = val > 0 ? val * 0.52 : 0.08;
        mesh.scale.set(1, h, 1);
        mesh.position.y = h / 2;

        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (val === 0) {
          mat.color.setHex(isSelected ? 0x0284c7 : 0x1e293b);
          mat.emissive.setHex(isSelected ? 0x0369a1 : 0x000000);
        } else if (isError) {
          mat.color.setHex(0xef4444);
          mat.emissive.setHex(0x7f1d1d);
        } else if (isSelected) {
          mat.color.setHex(0x38bdf8);
          mat.emissive.setHex(0x0c4a6e);
        } else if (isGiven) {
          mat.color.setHex(0xf59e0b);
          mat.emissive.setHex(0x000000);
        } else {
          mat.color.setHex(0x22c55e);
          mat.emissive.setHex(0x000000);
        }
      }
    }
  }, [board, initialGrid, gridSize, selectedCell, errorCells, yawAngle]);

  return (
    <div className="tower-map-card">
      <div className="tower-map-header">
        <span>{title}</span>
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
      <div ref={containerRef} className="tower-map-canvas" />
    </div>
  );
};
