import type { LucideIcon } from 'lucide-react';
import type { AreaId } from '@/app/navigation';

export interface PlannedFeature {
  icon: LucideIcon;
  title: string;
  description: string;
}

export interface PlannedConnection {
  /** Módulo/fonte de dados já existente no SIGMOL. */
  source: string;
  /** O que flui da fonte para o módulo planejado. */
  data: string;
}

export type PlannedPreview = 'dashboard' | 'kanban';

/** Descrição de um módulo do roadmap (exibido como "Visão de Módulo Futuro"). */
export interface PlannedModule {
  id: string;
  path: string;
  area: AreaId;
  areaLabel: string;
  title: string;
  icon: LucideIcon;
  phase: string;
  summary: string;
  features: PlannedFeature[];
  connections: PlannedConnection[];
  preview?: PlannedPreview;
}
