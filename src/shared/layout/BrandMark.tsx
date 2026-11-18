import { useId } from 'react';
import { cn } from '@/shared/lib/cn';

/** Marca SIGMOL estilizada com as cores da Moldlaser 3D. */
export function BrandMark({ compact, className }: { compact?: boolean; className?: string }) {
  // ID único por instância: a marca aparece em mais de um lugar (sidebar, drawer, topbar).
  const gradientId = `sigmol-g-${useId().replace(/:/g, '')}`;
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-gradient p-[2px] shadow-lg shadow-primary/30">
        <span className="flex h-full w-full items-center justify-center rounded-[10px] bg-ink">
          <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#E60067" />
                <stop offset="0.55" stopColor="#F77F00" />
                <stop offset="1" stopColor="#00B4D8" />
              </linearGradient>
            </defs>
            <path d="M6 24 L16 7 L26 24 Z" fill="none" stroke={`url(#${gradientId})`} strokeWidth="3" strokeLinejoin="round" />
            <circle cx="16" cy="18.5" r="2.4" fill="#00B4D8" />
          </svg>
        </span>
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
