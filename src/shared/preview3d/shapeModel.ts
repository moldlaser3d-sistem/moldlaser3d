/**
 * Montagem 3D de caixas e cestas a partir das medidas (1 unidade = 1 cm).
 * Eixos: X = largura, Y = altura (para cima), Z = profundidade.
 * Só para visualização: o custo continua saindo da lista de peças (domain/shapes).
 */
import { resolveLid } from '@/domain/shapes';
import type { Material, MaterialFinish, ShapeSpec } from '@/domain/types';

export interface Panel3D {
  key: string;
  label: string;
  /** Tamanho do painel em cm: [x, y, z]. */
  size: [number, number, number];
  /** Centro do painel em cm. */
  position: [number, number, number];
  color: string;
  finish: MaterialFinish;
  /** Faz parte da tampa (sobe quando "abrir tampa" está ligado). */
  lid?: boolean;
  /** Alça: painel vertical no plano XY com um rasgo para a mão. */
  handleSlot?: { widthCm: number; heightCm: number; centerYFromTopCm: number };
}

export interface ShapeModel3D {
  panels: Panel3D[];
  /** Medidas externas do conjunto montado (cm). */
  width: number;
  height: number;
  depth: number;
}

const look = (materials: ReadonlyArray<Material>, id: string) => {
  const m = materials.find((x) => x.id === id);
  return {
    t: Math.max((m?.thicknessMm ?? 3) / 10, 0.05),
    color: m?.color ?? '#B9875A',
    finish: m?.finish ?? ('madeira' as MaterialFinish),
  };
};

/** Fundo + 4 paredes de uma caixa aberta com medidas externas W × H × D. */
function openBox(prefix: string, w: number, h: number, d: number, mat: ReturnType<typeof look>): Panel3D[] {
  const { t, color, finish } = mat;
  const innerW = Math.max(w - 2 * t, 0.1);
  const innerD = Math.max(d - 2 * t, 0.1);
  return [
    { key: `${prefix}-fundo`, label: 'Fundo', size: [innerW, t, innerD], position: [0, t / 2, 0], color, finish },
    { key: `${prefix}-frente`, label: 'Frente', size: [w, h, t], position: [0, h / 2, d / 2 - t / 2], color, finish },
    { key: `${prefix}-tras`, label: 'Trás', size: [w, h, t], position: [0, h / 2, -(d / 2 - t / 2)], color, finish },
    { key: `${prefix}-esq`, label: 'Lateral', size: [t, h, innerD], position: [-(w / 2 - t / 2), h / 2, 0], color, finish },
    { key: `${prefix}-dir`, label: 'Lateral', size: [t, h, innerD], position: [w / 2 - t / 2, h / 2, 0], color, finish },
  ];
}

export function buildShapeModel(shape: ShapeSpec, materials: ReadonlyArray<Material>): ShapeModel3D | null {
  const w = shape.widthCm;
  const h = shape.heightCm;
  const d = shape.depthCm;
  if (!(w > 0 && h > 0 && d > 0)) return null;
  const body = look(materials, shape.materialId);
  const panels = openBox(shape.kind, w, h, d, body);
  let width = w;
  let height = h;
  let depth = d;

  if (shape.kind === 'caixa' && shape.withLid) {
    const lid = resolveLid(shape, materials);
    const lm = look(materials, lid.materialId);
    const lw = Math.max(lid.widthCm, 0.1);
    const ld = Math.max(lid.depthCm, 0.1);
    const rim = Math.max(shape.lidRimCm, 0);
    const { t, color, finish } = lm;
    // O topo da tampa apoia na borda da caixa; as abas descem por fora.
    panels.push({ key: 'tampa', label: 'Tampa', size: [lw, t, ld], position: [0, h + t / 2, 0], color, finish, lid: true });
    if (rim > 0) {
      panels.push(
        { key: 'aba-frente', label: 'Aba', size: [lw, rim, t], position: [0, h - rim / 2, ld / 2 - t / 2], color, finish, lid: true },
        { key: 'aba-tras', label: 'Aba', size: [lw, rim, t], position: [0, h - rim / 2, -(ld / 2 - t / 2)], color, finish, lid: true },
        { key: 'aba-esq', label: 'Aba', size: [t, rim, Math.max(ld - 2 * t, 0.1)], position: [-(lw / 2 - t / 2), h - rim / 2, 0], color, finish, lid: true },
        { key: 'aba-dir', label: 'Aba', size: [t, rim, Math.max(ld - 2 * t, 0.1)], position: [lw / 2 - t / 2, h - rim / 2, 0], color, finish, lid: true },
      );
    }
    width = Math.max(w, lw);
    depth = Math.max(d, ld);
    height = h + t;
  }

  if (shape.kind === 'cesta' && shape.withHandle && shape.handleHeightCm > 0) {
    const handleH = h + shape.handleHeightCm;
    const innerW = Math.max(w - 2 * body.t, 0.1);
    const slotH = Math.min(3, shape.handleHeightCm * 0.5);
    panels.push({
      key: 'alca',
      label: 'Alça central',
      size: [innerW, handleH, body.t],
      position: [0, handleH / 2, 0],
      color: body.color,
      finish: body.finish,
      handleSlot: {
        widthCm: Math.min(11, innerW * 0.45),
        heightCm: slotH,
        centerYFromTopCm: Math.min(shape.handleHeightCm / 2, slotH / 2 + 1.5),
      },
    });
    height = handleH;
  }

  return { panels, width, height, depth };
}
