import {
  Boxes,
  Briefcase,
  Calculator,
  ChartLine,
  Cpu,
  Factory,
  FileText,
  Landmark,
  Layers,
  LayoutDashboard,
  ListOrdered,
  Percent,
  SquareKanban,
  Target,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export type AreaId = 'comercial' | 'operacional' | 'financeiro' | 'estrategico';
export type NavStatus = 'ativo' | 'planejado';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  status: NavStatus;
}

export interface NavArea {
  id: AreaId;
  label: string;
  icon: LucideIcon;
  /** Classe de cor do ícone da área na sidebar. */
  accentClass: string;
  description: string;
  items: NavItem[];
}

/** Arquitetura completa do SIGMOL: 4 áreas corporativas. */
export const NAV_AREAS: NavArea[] = [
  {
    id: 'comercial',
    label: 'Área Comercial',
    icon: Briefcase,
    accentClass: 'text-primary',
    description: 'Orçamentos, funil de vendas e relacionamento com clientes.',
    items: [
      { id: 'simulador', label: 'Simulador de Orçamento', path: '/comercial/simulador', icon: Calculator, status: 'ativo' },
      { id: 'crm', label: 'Histórico & Funil CRM', path: '/comercial/crm', icon: SquareKanban, status: 'ativo' },
      { id: 'clientes', label: 'Clientes', path: '/comercial/clientes', icon: Users, status: 'planejado' },
    ],
  },
  {
    id: 'operacional',
    label: 'Área Operacional',
    icon: Factory,
    accentClass: 'text-secondary',
    description: 'Materiais, máquina laser, produção e estoque.',
    items: [
      { id: 'materiais', label: 'Matéria-Prima & Chapas', path: '/operacional/materiais', icon: Layers, status: 'ativo' },
      { id: 'maquina', label: 'Parâmetros da Máquina Laser', path: '/operacional/maquina', icon: Cpu, status: 'ativo' },
      { id: 'fila', label: 'Fila de Corte & Produção', path: '/operacional/fila-producao', icon: ListOrdered, status: 'planejado' },
      { id: 'estoque', label: 'Controle de Estoque e Retalhos', path: '/operacional/estoque', icon: Boxes, status: 'planejado' },
    ],
  },
  {
    id: 'financeiro',
    label: 'Área Financeira',
    icon: Landmark,
    accentClass: 'text-accent',
    description: 'Formação de preço, impostos MEI e fluxo de caixa.',
    items: [
      { id: 'markup', label: 'Regras de Markup & Impostos', path: '/financeiro/markup', icon: Percent, status: 'ativo' },
      { id: 'caixa', label: 'Fluxo de Caixa & Contas', path: '/financeiro/fluxo-caixa', icon: Wallet, status: 'planejado' },
      { id: 'das', label: 'Controle DAS MEI & Notas Fiscais', path: '/financeiro/das-notas', icon: FileText, status: 'planejado' },
    ],
  },
  {
    id: 'estrategico',
    label: 'Área Estratégica',
    icon: ChartLine,
    accentClass: 'text-violet-400',
    description: 'Indicadores, metas e inteligência de precificação.',
    items: [
      { id: 'dashboard', label: 'Dashboard Executivo & KPIs', path: '/estrategico/dashboard', icon: LayoutDashboard, status: 'planejado' },
      { id: 'metas', label: 'Metas & Precificação Inteligente', path: '/estrategico/metas', icon: Target, status: 'planejado' },
    ],
  },
];

export function findNavByPath(pathname: string): { area: NavArea; item: NavItem } | undefined {
  for (const area of NAV_AREAS) {
    const item = area.items.find((i) => pathname.startsWith(i.path));
    if (item) return { area, item };
  }
  return undefined;
}
