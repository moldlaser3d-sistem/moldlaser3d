import { describe, expect, it } from 'vitest';
import { defaultBasket, defaultBox } from '@/domain/shapes';
import { buildShapeModel } from './shapeModel';

describe('montagem 3D de caixa e cesta', () => {
  it('caixa com tampa e aba: 5 painéis da caixa + topo + 4 abas', () => {
    const model = buildShapeModel({ ...defaultBox('x'), widthCm: 20, heightCm: 10, depthCm: 15, lidRimCm: 3 }, []);
    expect(model?.panels).toHaveLength(10);
    expect(model?.panels.filter((p) => p.lid)).toHaveLength(5);
    // Tampa automática (3 mm + 1 mm de folga por lado) é mais larga que a caixa.
    expect(model?.width).toBeCloseTo(20.8, 5);
  });

  it('cesta com alça: alça sobe acima da borda e tem rasgo', () => {
    const model = buildShapeModel({ ...defaultBasket('x'), heightCm: 10, handleHeightCm: 12 }, []);
    const handle = model?.panels.find((p) => p.key === 'alca');
    expect(handle?.size[1]).toBe(22);
    expect(handle?.handleSlot).toBeDefined();
    expect(model?.height).toBe(22);
  });

  it('sem medidas não monta nada', () => {
    expect(buildShapeModel({ ...defaultBox('x'), depthCm: 0 }, [])).toBeNull();
  });
});
