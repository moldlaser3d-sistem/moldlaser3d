/**
 * Cena 3D da caixa/cesta montada (painéis com a espessura real do material).
 * Carregada sob demanda, como a pré-visualização em camadas.
 */
import { useEffect, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Edges, Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { CameraRig, LayerMaterial, edgeColorFor } from './LayeredPreview3D';
import type { Panel3D, ShapeModel3D } from './shapeModel';
import type { Layer3D, ViewPreset } from './types';

export interface ShapePreview3DProps {
  model: ShapeModel3D;
  view: ViewPreset;
  /** Levanta a tampa para ver o interior da caixa. */
  lidOpen: boolean;
  resetToken: number;
}

const asLayer = (p: Panel3D): Layer3D => ({
  materialId: p.key,
  thickness: 3,
  widthCm: p.size[0],
  heightCm: p.size[2],
  color: p.color,
  finish: p.finish,
});

/** Painel retangular, ou alça (plano XY) com rasgo para a mão. */
function panelGeometry(p: Panel3D): THREE.BufferGeometry {
  const [sx, sy, sz] = p.size;
  if (!p.handleSlot) return new THREE.BoxGeometry(sx, sy, sz);
  const shape = new THREE.Shape();
  shape.moveTo(-sx / 2, -sy / 2);
  shape.lineTo(sx / 2, -sy / 2);
  shape.lineTo(sx / 2, sy / 2);
  shape.lineTo(-sx / 2, sy / 2);
  shape.closePath();
  const { widthCm, heightCm, centerYFromTopCm } = p.handleSlot;
  const cy = sy / 2 - centerYFromTopCm;
  const r = Math.min(heightCm / 2, widthCm / 2);
  const half = Math.max(widthCm / 2 - r, 0);
  // Rasgo com pontas arredondadas.
  const hole = new THREE.Path();
  hole.moveTo(-half, cy - r);
  hole.lineTo(half, cy - r);
  hole.absarc(half, cy, r, -Math.PI / 2, Math.PI / 2, false);
  hole.lineTo(-half, cy + r);
  hole.absarc(-half, cy, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  shape.holes.push(hole);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: sz, bevelEnabled: false, curveSegments: 16 });
  geometry.translate(0, 0, -sz / 2);
  return geometry;
}

function PanelMesh({ panel, lift }: { panel: Panel3D; lift: number }) {
  const geometry = useMemo(() => panelGeometry(panel), [panel]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const layer = asLayer(panel);
  const [x, y, z] = panel.position;
  return (
    <mesh geometry={geometry} position={[x, y + (panel.lid ? lift : 0), z]} renderOrder={panel.finish === 'transparente' ? 2 : 1}>
      <LayerMaterial layer={layer} />
      <Edges threshold={20} color={edgeColorFor(layer)} />
    </mesh>
  );
}

export default function ShapePreview3D({ model, view, lidOpen, resetToken }: ShapePreview3DProps) {
  const maxDim = Math.max(1, model.width, model.height, model.depth);
  const lift = lidOpen ? Math.max(model.height * 0.55, 3) : 0;
  const totalHeight = model.height + lift;
  // Arredonda para não recentralizar a câmera a cada tecla digitada.
  const distance = Math.round((maxDim * 2.4 + 8) * 2) / 2;
  const centerY = Math.round((totalHeight / 2) * 10) / 10;

  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ fov: 38, position: [distance, distance, distance] }}
      gl={{ antialias: true, preserveDrawingBuffer: false }}
    >
      <color attach="background" args={['#F1F5F9']} />
      <hemisphereLight args={['#ffffff', '#CBD5E1', 0.9]} />
      <directionalLight position={[maxDim, maxDim * 1.6, maxDim * 0.8]} intensity={1.6} />
      <directionalLight position={[-maxDim, maxDim * 0.6, -maxDim]} intensity={0.45} color="#BFE9F5" />

      <group>
        {model.panels.map((panel) => (
          <PanelMesh key={panel.key} panel={panel} lift={lift} />
        ))}
      </group>

      <Grid
        position={[0, -0.002, 0]}
        infiniteGrid
        cellSize={1}
        sectionSize={10}
        cellThickness={0.6}
        sectionThickness={1.1}
        cellColor="#CBD5E1"
        sectionColor="#94A3B8"
        fadeDistance={maxDim * 5}
        fadeStrength={1.5}
      />
      <ContactShadows position={[0, -0.001, 0]} scale={maxDim * 3} blur={2.2} opacity={0.35} far={Math.max(2, maxDim / 2)} />

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.12}
        minDistance={Math.max(1, maxDim * 0.25)}
        maxDistance={maxDim * 8 + 20}
        maxPolarAngle={Math.PI / 2 - 0.02}
      />
      <CameraRig view={view} distance={distance} centerY={centerY} resetToken={resetToken} />
    </Canvas>
  );
}
