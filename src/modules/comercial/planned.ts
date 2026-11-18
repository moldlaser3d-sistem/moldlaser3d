import { Cake, ClockFading, MessageCircle, Tags, UserRound, Users } from 'lucide-react';
import type { PlannedModule } from '@/shared/roadmap/types';

export const PLANNED_COMERCIAL: PlannedModule[] = [
  {
    id: 'clientes',
    path: '/comercial/clientes',
    area: 'comercial',
    areaLabel: 'Área Comercial',
    title: 'Clientes',
    icon: Users,
    phase: 'Fase 2',
    summary: 'Cadastro único de clientes com histórico de compras, segmentação e gatilhos de recompra pelo WhatsApp.',
    features: [
      {
        icon: UserRound,
        title: 'Ficha completa do cliente',
        description: 'Contato, CPF/CNPJ opcional, endereço de entrega, canal de origem (Instagram, indicação, loja).',
      },
      {
        icon: ClockFading,
        title: 'Histórico unificado',
        description: 'Todos os orçamentos, pedidos e valores do cliente em uma linha do tempo, com ticket médio e LTV.',
      },
      {
        icon: Tags,
        title: 'Segmentação',
        description: 'Pessoa física, lojistas/revenda, eventos e corporativo — com tabelas de preço por segmento.',
      },
      {
        icon: Cake,
        title: 'Datas comemorativas',
        description: 'Aniversários, formaturas e datas sazonais (Dia das Mães, Natal) para campanhas de recompra.',
      },
      {
        icon: MessageCircle,
        title: 'Follow-up automático',
        description: 'Lembretes para retomar orçamentos pendentes há X dias, com mensagem pronta para WhatsApp.',
      },
    ],
    connections: [
      { source: 'Simulador de Orçamento', data: 'Nome e WhatsApp de cada orçamento viram a base inicial de clientes (deduplicação pelo telefone).' },
      { source: 'Histórico & Funil CRM', data: 'Status e valores dos orçamentos alimentam frequência de compra, LTV e taxa de conversão por cliente.' },
      { source: 'Integração WhatsApp', data: 'O mesmo serviço de mensagens será reutilizado para follow-ups e campanhas.' },
    ],
  },
];
