import {
  BrainCircuit,
  ChartColumn,
  ChartLine,
  ChartPie,
  Crosshair,
  Flag,
  Gauge,
  LayoutDashboard,
  Scale,
  Target,
} from 'lucide-react';
import type { PlannedModule } from '@/shared/roadmap/types';

export const PLANNED_ESTRATEGICO: PlannedModule[] = [
  {
    id: 'dashboard',
    path: '/estrategico/dashboard',
    area: 'estrategico',
    areaLabel: 'Área Estratégica',
    title: 'Dashboard Executivo & KPIs',
    icon: LayoutDashboard,
    phase: 'Fase 3',
    summary: 'Visão de dono: faturamento, ticket médio, margem real, conversão, curva ABC e ocupação da máquina.',
    preview: 'dashboard',
    features: [
      {
        icon: ChartColumn,
        title: 'Faturamento e lucro',
        description: 'Mensal e anual, comparando previsto (orçamentos) × realizado (caixa).',
      },
      {
        icon: Gauge,
        title: 'Ticket médio e margem real',
        description: 'Por período, por material e por tipo de produto, a partir dos snapshots de cada orçamento.',
      },
      {
        icon: ChartPie,
        title: 'Curva ABC de produtos',
        description: 'Quais produtos e materiais geram 80% do faturamento — foco de marketing e estoque.',
      },
      {
        icon: ChartLine,
        title: 'Ocupação da máquina',
        description: 'Horas de laser vendidas × disponíveis, mostrando quando vale investir em uma segunda máquina.',
      },
    ],
    connections: [
      { source: 'Histórico & Funil CRM', data: 'Conversão, ticket médio e faturamento previsto por status.' },
      { source: 'Raio-X do Orçamento', data: 'Margem líquida real de cada venda (snapshot imutável).' },
      { source: 'Fila de Produção', data: 'Tempo real de máquina para o indicador de ocupação.' },
    ],
  },
  {
    id: 'metas',
    path: '/estrategico/metas',
    area: 'estrategico',
    areaLabel: 'Área Estratégica',
    title: 'Metas & Precificação Inteligente',
    icon: Target,
    phase: 'Fase 4',
    summary: 'Metas de faturamento e lucro, ponto de equilíbrio do negócio e sugestões de preço baseadas no seu histórico.',
    features: [
      { icon: Flag, title: 'Metas mensais', description: 'Faturamento e lucro com barra de progresso e ritmo diário necessário.' },
      {
        icon: Scale,
        title: 'Ponto de equilíbrio',
        description: 'Quanto vender por mês para cobrir custos fixos, a partir da margem de contribuição real.',
      },
      {
        icon: Crosshair,
        title: 'Elasticidade de preço',
        description: 'Compara preços aceitos × rejeitados por faixa e categoria para sugerir o markup ideal.',
      },
      {
        icon: BrainCircuit,
        title: 'Precificação inteligente',
        description: 'Simulações em lote no pricingEngine: impacto de reajuste de chapas e sugestão de desconto máximo.',
      },
    ],
    connections: [
      { source: 'Histórico & Funil CRM', data: 'Orçamentos aprovados × rejeitados por faixa de preço e margem.' },
      { source: 'pricingEngine.ts', data: 'Motor puro reutilizado para simular cenários em lote (sem UI).' },
      { source: 'Regras de Markup', data: 'Sugestões aplicáveis com um clique às regras de margem.' },
    ],
  },
];
