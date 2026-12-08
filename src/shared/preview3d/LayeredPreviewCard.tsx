import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { Box, Expand, Layers, Move3d, RotateCcw } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatNumber } from '@/shared/lib/format';
import { Card, CardHeader } from '@/shared/ui/Card';
import { SegmentedControl } from '@/shared/ui/Form';
import type { Layer3D, ViewPreset } from './types';

const LayeredPreview3D = lazy(() => import('./LayeredPreview3D'));

export class WebGLBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-ink-muted">
          <Box size={28} className="text-slate-400" />
          Não foi possível iniciar a visualização 3D (WebGL indisponível neste navegador).
        </div>
      );
    }
    return this.props.children;
  }
}

const VIEW_OPTIONS: Array<{ value: ViewPreset; label: string }> = [
  { value: 'iso', label: 'Isométrica' },
  { value: 'top', label: 'Topo' },
  { value: 'front', label: 'Frente' },
  { value: 'side', label: 'Lateral' },
];

export function LayeredPreviewCard({ layers }: { layers: Layer3D[] }) {
  const [view, setView] = useState<ViewPreset>('iso');
  const [exploded, setExploded] = useState(false);
  const [thicknessScale, setThicknessScale] = useState(1);
  const [resetToken, setResetToken] = useState(0);

  const validLayers = layers.filter((l) => l.widthCm > 0 && l.heightCm > 0);
  const totalThickness = validLayers.reduce((sum, l) => sum + l.thickness, 0);
  const maxW = Math.max(0, ...validLayers.map((l) => l.widthCm));
  const maxH = Math.max(0, ...validLayers.map((l) => l.heightCm));

  return (
    <Card>
      <CardHeader
        icon={Move3d}
        tone="secondary"
        title="Pré-visualização 3D em Camadas"
        description="Arraste para orbitar, role para zoom, clique direito para mover."
      />
      <div className="relative h-[340px] overflow-hidden border-b border-surface-border bg-slate-100 sm:h-[380px]">
        {validLayers.length > 0 ? (
          <WebGLBoundary>
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center gap-2 text-sm text-ink-muted">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-secondary border-t-transparent" />
                  Carregando motor 3D…
                </div>
              }
            >
              <LayeredPreview3D
                layers={validLayers}
                view={view}
                exploded={exploded}
                thicknessScale={thicknessScale}
                resetToken={resetToken}
              />
            </Suspense>
          </WebGLBoundary>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-ink-muted">
            Informe as dimensões da peça para visualizar.
          </div>
        )}

        {/* Overlay de medidas */}
        {validLayers.length > 0 && (
          <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-white/90 px-3 py-2 text-xs shadow-sm ring-1 ring-surface-border backdrop-blur">
            <p className="font-semibold text-ink tabular-nums">
              {formatNumber(maxW, 1)} × {formatNumber(maxH, 1)} cm
            </p>
            <p className="text-ink-muted tabular-nums">
              {validLayers.length} {validLayers.length === 1 ? 'camada' : 'camadas'} · {formatNumber(totalThickness, 1)} mm
              {thicknessScale > 1 && <span className="text-accent-700"> · espessura ×{thicknessScale}</span>}
            </p>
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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setExploded((v) => !v)}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 transition-colors',
              exploded
                ? 'bg-secondary-50 text-secondary-700 ring-secondary-200'
                : 'bg-white text-ink-muted ring-surface-border hover:text-ink',
            )}
          >
            <Expand size={13} /> Explodir camadas
          </button>
          <SegmentedControl
            value={String(thicknessScale)}
            onChange={(v) => setThicknessScale(Number(v))}
            size="sm"
            options={[
              { value: '1', label: 'Real' },
              { value: '3', label: '×3' },
              { value: '6', label: '×6' },
            ]}
          />
        </div>
      </div>

      {validLayers.length > 0 && (
        <ul className="flex flex-wrap gap-2 border-t border-surface-border px-4 py-3">
          {validLayers.map((l, i) => (
            <li
              key={i}
              className="flex items-center gap-2 rounded-full bg-surface-muted py-1 pl-1.5 pr-3 text-xs text-ink ring-1 ring-surface-border"
            >
              <span
                className={cn('h-4 w-4 rounded-full ring-1 ring-black/10', l.finish === 'transparente' && 'opacity-70')}
                style={{ backgroundColor: l.color }}
              />
              <Layers size={12} className="text-ink-muted" />
              <span className="font-medium">{i + 1}.</span> {l.label} · {formatNumber(l.thickness, 1)} mm
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
