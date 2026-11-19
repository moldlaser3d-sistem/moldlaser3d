import { cn } from '@/shared/lib/cn';

/**
 * Símbolo "ML" da Moldlaser 3D em vetor (M + L em magenta e as camadas
 * laranja/ciano da impressão em camadas). Mantido em sincronia com public/favicon.svg.
 */
export function MoldlaserSymbol({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 106" className={cn('h-full w-full', className)} role="img" aria-label="Moldlaser 3D">
      <path
        fill="#E60067"
        d="M10 4 L46 28 L82 4 V50 H118 L106 60 H70 V30 L46 46 L24 30 V58 L50 72 H118 L106 82 H48 L2 62 L10 56 Z"
      />
      <path fill="#F77F00" d="M4 67 L48 86 H102 L96 93 H46 L0 73 Z" />
      <path fill="#00B4D8" d="M4 78 L48 97 H104 L118 85 V92 L106 104 H46 L0 84 Z" />
    </svg>
  );
}

/** Logotipo por extenso: "Moldlaser" magenta, "3" ciano, "D" laranja. */
export function MoldlaserWordmark({ className }: { className?: string }) {
  return (
    <span className={cn('font-bold tracking-tight', className)}>
      <span className="text-primary">Moldlaser </span>
      <span className="text-secondary">3</span>
      <span className="text-accent">D</span>
    </span>
  );
}
