import {
  ArrowDownToLine,
  Boxes,
  CalendarClock,
  Gauge,
  Grid3x3,
  Layers,
  ListOrdered,
  Plug,
  Puzzle,
  ShoppingCart,
  SquareKanban,
} from 'lucide-react';
import type { PlannedModule } from '@/shared/roadmap/types';

export const PLANNED_OPERACIONAL: PlannedModule[] = [
  {
    id: 'fila-producao',
    path: '/operacional/fila-producao',
    area: 'operacional',
    areaLabel: 'Área Operacional',
    title: 'Fila de Corte & Produção',
    icon: ListOrdered,
    phase: 'Fase 2',
    summary:
      'Kanban de produção integrado diretamente ao futuro software de desenho/controle estilo LightBurn: do orçamento aprovado à máquina.',
    preview: 'kanban',
    features: [
      {
        icon: SquareKanban,
        title: 'Kanban de produção',
        description: 'Aprovado → Na mesa do laser → Acabamento → Pronto → Entregue, com arrastar e soltar.',
      },
      {
        icon: Plug,
        title: 'Integração nativa com o software de corte',
        description: 'Envio do job (arquivo + camadas + parâmetros) direto para a máquina, sem exportar manualmente.',
      },
      {
        icon: Gauge,
        title: 'Tempo real × estimado',
        description: 'O tempo efetivo de cada corte volta para o SIGMOL e calibra automaticamente o custo por minuto.',
      },
      {
        icon: Grid3x3,
        title: 'Nesting entre pedidos',
        description: 'Agrupa jobs do mesmo material/espessura na mesma chapa para reduzir a perda real.',
      },
      {
        icon: CalendarClock,
        title: 'Prazos e capacidade',
        description: 'Agenda de produção pela capacidade de horas-máquina, com alerta de atraso.',
      },
    ],
    connections: [
      { source: 'Histórico & Funil CRM', data: 'Orçamentos com status “Aprovado” entram automaticamente na fila.' },
      { source: 'Simulador / pricingEngine', data: 'O tempo do LightBurn de cada orçamento vira a meta de produção do job.' },
      { source: 'Contrato sigmol.job/v1', data: 'O mesmo JSON de camadas e tempos é reutilizado para enviar o job à máquina.' },
    ],
  },
  {
    id: 'estoque',
    path: '/operacional/estoque',
    area: 'operacional',
    areaLabel: 'Área Operacional',
    title: 'Controle de Estoque e Retalhos',
    icon: Boxes,
    phase: 'Fase 3',
    summary: 'Estoque de chapas com baixa automática pela produção e banco de retalhos reaproveitáveis.',
    features: [
      {
        icon: ArrowDownToLine,
        title: 'Entrada de chapas',
        description: 'Registro de compras (com NF) que atualiza o custo médio ponderado de cada material.',
      },
      {
        icon: Layers,
        title: 'Baixa automática',
        description: 'Ao concluir um pedido, a área consumida (com perda) é baixada do estoque.',
      },
      {
        icon: Puzzle,
        title: 'Banco de retalhos',
        description: 'Retalhos com dimensões cadastradas; o simulador sugere usar um retalho quando a peça couber.',
      },
      {
        icon: ShoppingCart,
        title: 'Estoque mínimo e lista de compras',
        description: 'Alertas por material e projeção de consumo com base nos orçamentos aprovados.',
      },
    ],
    connections: [
      { source: 'Matéria-Prima & Chapas', data: 'Cadastro de chapas, dimensões e custo/cm² — base do estoque.' },
      { source: 'Simulador / pricingEngine', data: 'Estimativa de chapas consumidas por orçamento (campo sheetsEstimate do Raio-X).' },
      { source: 'Fila de Produção', data: 'Conclusão do job dispara a baixa de material e o registro de retalhos.' },
    ],
  },
];
