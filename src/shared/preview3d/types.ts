import type { Material, MaterialFinish, Point2D, PricingLayer } from '@/domain/types';

/**
 * Contrato aberto da pré-visualização 3D.
 * O futuro software de desenho pode enviar diretamente um array de `Layer3D`
 * (no mínimo `{ materialId, thickness }`), com contorno real opcional.
 */
export interface Layer3D {
  materialId: string;
  /** Espessura em mm. */
  thickness: number;
  widthCm: number;
  heightCm: number;
  /** Contorno 2D em cm (extrudado). Sem contorno, a camada vira um bloco retangular. */
  outline?: Point2D[];
  color?: string;
  finish?: MaterialFinish;
  label?: string;
}

export type ViewPreset = 'iso' | 'top' | 'front' | 'side';

/** Converte as camadas do payload de precificação em geometrias 3D. */
export function layersFromPricing(layers: PricingLayer[], materials: Material[]): Layer3D[] {
  const byId = new Map(materials.map((m) => [m.id, m]));
  return layers.map((layer) => {
    const material = byId.get(layer.materialId);
    return {
      materialId: layer.materialId,
      thickness: material?.thicknessMm ?? 3,
      widthCm: layer.widthCm,
      heightCm: layer.heightCm,
      outline: layer.outline,
      color: material?.color ?? '#CBD5E1',
      finish: material?.finish ?? 'solido',
      label: layer.label ?? material?.name,
    };
  });
}
