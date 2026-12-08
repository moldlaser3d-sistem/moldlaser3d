import { lazy, Suspense, useMemo, useState } from 'react';
import { Box, Move3d, PackageOpen, RotateCcw, ShoppingBasket } from 'lucide-react';
import type { Material, ShapeSpec } from '@/domain/types';
import { cn } from '@/shared/lib/cn';
import { formatNumber } from '@/shared/lib/format';
import { Card, CardHeader } from '@/shared/ui/Card';
import { SegmentedControl } from '@/shared/ui/Form';
import { WebGLBoundary } from './LayeredPreviewCard';
import { buildShapeModel } from './shapeModel';
import type { ViewPreset } from './types';

const ShapePreview3D = lazy(() => import('./ShapePreview3D'));

const VIEW_OPTIONS: Array<{ value: ViewPreset; label: string }> = [
  { value: 'iso', label: 'Isométrica' },
  { value: 'top', label: 'Topo' },
  { value: 'front', label: 'Frente' },
  { value: 'side', label: 'Lateral' },
];

/** Pré-visualização 3D da caixa (com tampa) ou da cesta (com alça) montada. */
export function ShapePreviewCard({ shape, materials }: { shape: ShapeSpec; materials: Material[] }) {
  const [view, setView] = useState<ViewPreset>('iso');
  const [lidOpen, setLidOpen] = useState(false);
  const [resetToken, setResetToken] = useState(0);
  const model = useMemo(() => buildShapeModel(shape, materials), [shape, materials]);
  const isBox = shape.kind === 'caixa';
  const hasLid = isBox && shape.withLid;
  const extra = isBox
    ? shape.withLid
      ? 'com tampa'
      : 'sem tampa'
    : shape.withHandle && shape.handleHeightCm > 0
      ? 'com alça central'
      : 'sem alça';

  return (
    <Card>
      <CardHeader
        icon={Move3d}
        tone="secondary"
        title={isBox ? 'Pré-visualização 3D da Caixa' : 'Pré-visualização 3D da Cesta'}
        description="Arraste para girar, role para zoom, clique direito para mover."
      />
      <div className="relative h-[340px] overflow-hidden border-b border-surface-border bg-slate-100 sm:h-[400px]">
        {model ? (
          <WebGLBoundary>
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center gap-2 text-sm text-ink-muted">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-secondary border-t-transparent" />
                  Carregando motor 3D…
                </div>
              }
            >
              <ShapePreview3D model={model} view={view} lidOpen={hasLid && lidOpen} resetToken={resetToken} />
            </Suspense>
          </WebGLBoundary>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-ink-muted">
            Informe largura, altura e profundidade para visualizar.
          </div>
        )}

        {model && (
          <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-white/90 px-3 py-2 text-xs shadow-sm ring-1 ring-surface-border backdrop-blur">
            <p className="flex items-center gap-1.5 font-semibold text-ink tabular-nums">
              {isBox ? <Box size={13} /> : <ShoppingBasket size={13} />}
              {formatNumber(shape.widthCm, 1)} × {formatNumber(shape.heightCm, 1)} × {formatNumber(shape.depthCm, 1)} cm
            </p>
            <p className="text-ink-muted">L × A × P · {extra}</p>
          </div>
        )}
        <button
          type="button"
          onClick={() => setResetToken((t) => t + 1)}
          className="absolute right-3 top-3 flex items-center gap-1.5 rounded-lg bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-ink-muted shadow-sm ring-1 ring-surface-border hover:text-ink"
        >
          <RotateCcw size={13} /> Centralizar
        </button>
      </div>

      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <SegmentedControl value={view} onChange={setView} options={VIEW_OPTIONS} size="sm" />
        {hasLid && (
          <button
            type="button"
            onClick={() => setLidOpen((v) => !v)}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 transition-colors',
              lidOpen
                ? 'bg-secondary-50 text-secondary-700 ring-secondary-200'
                : 'bg-white text-ink-muted ring-surface-border hover:text-ink',
            )}
          >
            <PackageOpen size={13} /> {lidOpen ? 'Fechar tampa' : 'Abrir tampa'}
          </button>
        )}
      </div>
    </Card>
  );
}
