import { cn } from '@/shared/lib/cn';
import { MoldlaserSymbol } from './MoldlaserSymbol';

/** Marca SIGMOL com o símbolo da Moldlaser 3D. */
export function BrandMark({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow-lg shadow-primary/20">
        <MoldlaserSymbol />
      </span>
      {!compact && (
        <div className="leading-none">
          <p className="bg-brand-gradient bg-clip-text text-xl font-black tracking-[0.08em] text-transparent">SIGMOL</p>
          <p className="mt-1 text-[11px] font-medium tracking-wide text-slate-400">
            Gestão Integrada · <span className="text-slate-200">Moldlaser 3D</span>
          </p>
        </div>
      )}
    </div>
  );
}
