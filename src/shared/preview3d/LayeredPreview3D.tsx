/**
 * Cena 3D (react-three-fiber) que empilha as camadas de material com espessura real.
 * Unidade da cena: 1 = 1 cm. Carregado sob demanda (React.lazy) para não pesar o bundle inicial.
 */
import { useEffect, useMemo } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows, Edges, Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { Layer3D, ViewPreset } from './types';

/** Subconjunto do OrbitControls que a câmera precisa (evita depender de three-stdlib). */
interface OrbitControlsLike {
  target: THREE.Vector3;
  update: () => void;
}

export interface LayeredPreview3DProps {
  layers: Layer3D[];
  view: ViewPreset;
  /** Separa as camadas verticalmente para inspeção. */
  exploded: boolean;
  /** Exagero visual da espessura (1 = escala real). */
  thicknessScale: number;
  /** Incrementar para recentralizar a câmera. */
  resetToken: number;
}

const VIEW_DIRECTIONS: Record<ViewPreset, [number, number, number]> = {
  iso: [1, 0.85, 1.25],
  top: [0, 1, 0.001],
  front: [0, 0.18, 1],
  side: [1, 0.18, 0],
};

interface StackedLayer {
  layer: Layer3D;
  y: number;
  heightCm: number;
}

function buildGeometry(layer: Layer3D, thicknessCm: number): THREE.BufferGeometry {
  const outline = layer.outline;
  if (outline && outline.length >= 3) {
    const xs = outline.map((p) => p[0]);
    const ys = outline.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x - cx, y - cy)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: thicknessCm, bevelEnabled: false });
    // Extrusão no eixo +Y (camadas empilhadas para cima).
    geometry.rotateX(-Math.PI / 2);
    return geometry;
  }
  const geometry = new THREE.BoxGeometry(layer.widthCm, thicknessCm, layer.heightCm);
  geometry.translate(0, thicknessCm / 2, 0);
  return geometry;
}

export function LayerMaterial({ layer }: { layer: Layer3D }) {
  const color = layer.color ?? '#CBD5E1';
  switch (layer.finish) {
    case 'transparente':
      return (
        <meshPhysicalMaterial
          color={color}
          transparent
          opacity={0.42}
          roughness={0.04}
          metalness={0}
          clearcoat={1}
          clearcoatRoughness={0.05}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      );
    case 'espelhado':
      return <meshStandardMaterial color={color} metalness={0.75} roughness={0.15} />;
    case 'madeira':
      return <meshStandardMaterial color={color} roughness={0.9} metalness={0} />;
    default:
      return <meshStandardMaterial color={color} roughness={0.35} metalness={0.05} />;
  }
}

export function edgeColorFor(layer: Layer3D): string {
  if (layer.finish === 'transparente') return '#0096C7';
  const hex = (layer.color ?? '#CBD5E1').replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.35 ? '#64748B' : '#475569';
}

function LayerSolid({ item, thicknessScale }: { item: StackedLayer; thicknessScale: number }) {
  const thicknessCm = (item.layer.thickness / 10) * thicknessScale;
  const { layer } = item;
  const geometry = useMemo(() => buildGeometry(layer, thicknessCm), [layer, thicknessCm]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} position={[0, item.y, 0]} renderOrder={item.layer.finish === 'transparente' ? 2 : 1}>
      <LayerMaterial layer={item.layer} />
      <Edges threshold={20} color={edgeColorFor(item.layer)} />
    </mesh>
  );
}

export function CameraRig({
  view,
  distance,
  centerY,
  resetToken,
}: {
  view: ViewPreset;
  distance: number;
  centerY: number;
  resetToken: number;
}) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsLike | null;
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    const dir = new THREE.Vector3(...VIEW_DIRECTIONS[view]).normalize();
    camera.position.set(dir.x * distance, centerY + dir.y * distance, dir.z * distance);
    camera.near = Math.max(0.05, distance / 200);
    camera.far = distance * 20;
    camera.updateProjectionMatrix();
    if (controls) {
      controls.target.set(0, centerY, 0);
      controls.update();
    } else {
      camera.lookAt(0, centerY, 0);
    }
    invalidate();
    // Recentraliza apenas quando a vista, o tamanho do modelo ou o token mudam.
  }, [view, distance, centerY, resetToken, camera, controls, invalidate]);

  return null;
}

export default function LayeredPreview3D({ layers, view, exploded, thicknessScale, resetToken }: LayeredPreview3DProps) {
  const maxDim = Math.max(1, ...layers.flatMap((l) => [l.widthCm, l.heightCm]));

  const { stacked, totalHeight } = useMemo(() => {
    const gap = exploded ? Math.max(maxDim * 0.12, 0.6) : 0;
    let y = 0;
    const items: StackedLayer[] = layers.map((layer) => {
      const heightCm = (layer.thickness / 10) * thicknessScale;
      const item = { layer, y, heightCm };
      y += heightCm + gap;
      return item;
    });
    return { stacked: items, totalHeight: Math.max(0, y - gap) };
  }, [layers, exploded, thicknessScale, maxDim]);

  // Arredonda para evitar recentralizar a câmera a cada tecla digitada em pequenas mudanças.
  const distance = Math.round((maxDim * 1.55 + 4) * 2) / 2;
  const centerY = Math.round((totalHeight / 2) * 100) / 100;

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
        {stacked.map((item, index) => (
          <LayerSolid key={`${index}-${item.layer.materialId}`} item={item} thicknessScale={thicknessScale} />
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
      <ContactShadows position={[0, -0.001, 0]} scale={maxDim * 3} blur={2.2} opacity={0.3} far={Math.max(2, maxDim / 2)} />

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
