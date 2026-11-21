import { cn } from '@/shared/lib/cn';

const M_PATH = 'M10 4 L46 28 L82 4 V50 H118 L106 60 H70 V30 L46 46 L24 30 V58 L50 72 H118 L106 82 H48 L2 62 L10 56 Z';

/**
 * Símbolo da Moldlaser 3D animado como um corte a laser:
 * o feixe "desenha" o contorno do M, ele é preenchido, as camadas
 * laranja e ciano encaixam por baixo e um scanner varre a peça em seguida.
 */
export function AnimatedLogo({ className }: { className?: string }) {
  return (
    <div className={cn('ml-logo relative', className)}>
      <div className="ml-logo-glow" aria-hidden />
      <svg viewBox="-6 -6 132 118" className="relative h-full w-full overflow-visible" role="img" aria-label="Moldlaser 3D">
        <defs>
          <filter id="ml-spark-blur" x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="2.2" />
          </filter>
          <linearGradient id="ml-scan-gradient" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#00B4D8" stopOpacity="0" />
            <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="1" stopColor="#E60067" stopOpacity="0" />
          </linearGradient>
          <clipPath id="ml-logo-clip">
            <path d={M_PATH} />
            <path d="M4 67 L48 86 H102 L96 93 H46 L0 73 Z" />
            <path d="M4 78 L48 97 H104 L118 85 V92 L106 104 H46 L0 84 Z" />
          </clipPath>
        </defs>

        <g className="ml-logo-float">
          <path className="ml-logo-m" d={M_PATH} pathLength={1} />
          <path className="ml-logo-layer ml-logo-layer-1" fill="#F77F00" d="M4 67 L48 86 H102 L96 93 H46 L0 73 Z" />
          <path
            className="ml-logo-layer ml-logo-layer-2"
            fill="#00B4D8"
            d="M4 78 L48 97 H104 L118 85 V92 L106 104 H46 L0 84 Z"
          />

          {/* Faixa de brilho que varre a peça já cortada */}
          <g clipPath="url(#ml-logo-clip)">
            <rect className="ml-logo-shine" x="-40" y="-10" width="36" height="130" fill="white" opacity="0.35" />
          </g>

          {/* Scanner horizontal */}
          <g className="ml-logo-scan">
            <rect x="-6" y="0" width="132" height="1.4" fill="url(#ml-scan-gradient)" />
            <rect x="-6" y="-2" width="132" height="5" fill="url(#ml-scan-gradient)" opacity="0.25" />
          </g>

          {/* Cabeçote do laser percorrendo o contorno */}
          <g className="ml-logo-spark" style={{ offsetPath: `path('${M_PATH}')` }}>
            <circle r="5" fill="#FF4FA0" filter="url(#ml-spark-blur)" />
            <circle r="1.8" fill="#FFFFFF" />
          </g>
        </g>
      </svg>
    </div>
  );
}
