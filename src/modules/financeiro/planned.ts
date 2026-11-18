import {
  ArrowLeftRight,
  Banknote,
  CalendarClock,
  ChartColumn,
  FileText,
  Gauge,
  Receipt,
  Wallet,
} from 'lucide-react';
import type { PlannedModule } from '@/shared/roadmap/types';

export const PLANNED_FINANCEIRO: PlannedModule[] = [
  {
    id: 'fluxo-caixa',
    path: '/financeiro/fluxo-caixa',
    area: 'financeiro',
    areaLabel: 'Área Financeira',
    title: 'Fluxo de Caixa & Contas',
    icon: Wallet,
    phase: 'Fase 2',
    summary: 'Contas a receber geradas pelos orçamentos aprovados, contas a pagar e fluxo projetado × realizado.',
    features: [
      {
        icon: Receipt,
        title: 'Recebíveis automáticos',
        description: 'Orçamento aprovado gera as parcelas (ex.: 50% de sinal + 50% na entrega) com vencimentos.',
      },
      {
        icon: Banknote,
        title: 'Contas a pagar',
        description: 'Compras de chapas, reposição de tubo, manutenção, DAS e despesas fixas.',
      },
      {
        icon: ArrowLeftRight,
        title: 'Conciliação PIX / maquininha',
        description: 'Confere valores recebidos versus taxas previstas no markup.',
      },
      {
        icon: ChartColumn,
        title: 'DRE simplificada',
        description: 'Receita, custo dos produtos (CMV), impostos e lucro real do mês a partir dos snapshots.',
      },
    ],
    connections: [
      { source: 'Histórico & Funil CRM', data: 'Mudança de status para “Aprovado” cria contas a receber.' },
      { source: 'Raio-X do Orçamento', data: 'Cada venda já separa matéria-prima, máquina, impostos e lucro — base da DRE.' },
      { source: 'Parâmetros da Máquina', data: 'Reposição de tubo/óticas e manutenção previstas viram contas a pagar programadas.' },
    ],
  },
  {
    id: 'das-notas',
    path: '/financeiro/das-notas',
    area: 'financeiro',
    areaLabel: 'Área Financeira',
    title: 'Controle DAS MEI & Notas Fiscais',
    icon: FileText,
    phase: 'Fase 3',
    summary: 'Obrigações do MEI em dia: limite de faturamento, vencimento do DAS, relatório mensal e emissão de notas.',
    features: [
      {
        icon: Gauge,
        title: 'Limite anual do MEI',
        description: 'Acompanhamento do faturamento acumulado com projeção e alerta antes de estourar o teto.',
      },
      {
        icon: CalendarClock,
        title: 'Vencimento do DAS',
        description: 'Lembrete mensal do DAS e histórico de pagamentos.',
      },
      {
        icon: FileText,
        title: 'Notas fiscais',
        description: 'Emissão de NFS-e/NF-e a partir do pedido concluído (integração com o emissor nacional).',
      },
      {
        icon: ChartColumn,
        title: 'Relatório mensal de receitas',
        description: 'Gerado automaticamente a partir das vendas concluídas, pronto para a declaração anual.',
      },
    ],
    connections: [
      { source: 'Histórico & Funil CRM', data: 'Faturamento mensal dos pedidos concluídos alimenta o limite do MEI.' },
      { source: 'Regras de Markup & Impostos', data: 'O DAS proporcional passa a ser recalculado com o faturamento real.' },
    ],
  },
];
