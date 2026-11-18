import { Fragment, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  CircleDollarSign,
  Copy,
  Inbox,
  MessageCircle,
  Percent,
  Plus,
  Receipt,
  Search,
  SquareKanban,
  SquarePen,
  Trash,
  TrendingUp,
} from 'lucide-react';
import { QUOTE_STATUS, QUOTE_STATUS_LIST } from '@/domain/quoteStatus';
import type { Quote, QuoteStatus } from '@/domain/types';
import { useQuotes } from '@/services/database/hooks';
import { changeQuoteStatus, deleteQuote, duplicateQuote } from '@/services/quotes/quoteService';
import { buildQuoteMessage, buildWhatsAppUrl } from '@/services/whatsapp/whatsappService';
import { cn } from '@/shared/lib/cn';
import { formatCurrency, formatDate, formatDateTime, formatNumber, formatPercent } from '@/shared/lib/format';
import { maskPhone } from '@/shared/lib/masks';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { TextInput } from '@/shared/ui/Form';
import { ConfirmDialog } from '@/shared/ui/Modal';
import { EmptyState, LoadingBlock, PageHeader, StatCard } from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';
import { QuoteXRay } from '../shared/QuoteXRay';

type StatusFilter = QuoteStatus | 'todos';

function StatusSelect({ quote, onChange }: { quote: Quote; onChange: (status: QuoteStatus) => void }) {
  const meta = QUOTE_STATUS[quote.status];
  return (
    <div className="relative inline-flex">
      <select
        value={quote.status}
        onChange={(e) => onChange(e.target.value as QuoteStatus)}
        aria-label={`Alterar status de ${quote.code}`}
        className={cn(
          'cursor-pointer appearance-none rounded-full py-1 pl-6 pr-7 text-xs font-bold ring-1 ring-inset focus:outline-none focus:ring-2',
          meta.badgeClass,
        )}
      >
        {QUOTE_STATUS_LIST.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      <span className={cn('pointer-events-none absolute left-2.5 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full', meta.dotClass)} />
      <ChevronDown size={12} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 opacity-60" />
    </div>
  );
}

function marginClass(quote: Quote) {
  const status = quote.result.outcome.marginStatus;
  return status === 'prejuizo' ? 'text-red-600' : status === 'baixa' ? 'text-accent-700' : 'text-emerald-700';
}

function QuoteDetails({ quote }: { quote: Quote }) {
  const { result } = quote;
  return (
    <div className="grid gap-5 bg-surface-muted/70 px-4 py-4 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-muted">Raio-X (snapshot salvo)</p>
        <QuoteXRay result={result} />
      </div>
      <div className="space-y-4 text-sm">
        <div>
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted">Materiais</p>
          <ul className="space-y-1">
            {result.layers.map((l, i) => (
              <li key={i} className="text-ink">
                {l.materialName}{' '}
                <span className="text-ink-muted">
                  — {formatNumber(quote.input.layers[i]?.widthCm ?? 0, 1)} × {formatNumber(quote.input.layers[i]?.heightCm ?? 0, 1)} cm
                </span>
              </li>
            ))}
          </ul>
        </div>
        {quote.notes && (
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-ink-muted">Observações internas</p>
            <p className="text-ink">{quote.notes}</p>
          </div>
        )}
        <div>
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted">Linha do tempo</p>
          <ol className="space-y-1.5">
            {[...quote.statusHistory].reverse().map((h, i) => (
              <li key={i} className="flex items-center gap-2 text-xs">
                <span className={cn('h-2 w-2 rounded-full', QUOTE_STATUS[h.status].dotClass)} />
                <span className="font-semibold text-ink">{QUOTE_STATUS[h.status].label}</span>
                <span className="text-ink-muted">{formatDateTime(h.at)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

export function CrmPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const allQuotes = useQuotes();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [search, setSearch] = useState('');
  const filteredQuotes = useQuotes({ status: statusFilter, search });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Quote | null>(null);

  const kpis = useMemo(() => {
    const quotes = allQuotes ?? [];
    const won = quotes.filter((q) => QUOTE_STATUS[q.status].isWon);
    const decided = quotes.filter((q) => q.status !== 'pendente');
    const totalQuoted = quotes.reduce((s, q) => s + q.result.pricing.finalPrice, 0);
    const wonValue = won.reduce((s, q) => s + q.result.pricing.finalPrice, 0);
    const expectedProfit = won.reduce((s, q) => s + q.result.outcome.netProfit, 0);
    return {
      count: quotes.length,
      totalQuoted,
      conversion: quotes.length ? (won.length / quotes.length) * 100 : 0,
      decidedConversion: decided.length ? (won.length / decided.length) * 100 : 0,
      wonCount: won.length,
      wonValue,
      expectedProfit,
      avgTicket: won.length ? wonValue / won.length : 0,
      byStatus: QUOTE_STATUS_LIST.map((s) => {
        const items = quotes.filter((q) => q.status === s.value);
        return { ...s, count: items.length, amount: items.reduce((sum, q) => sum + q.result.pricing.finalPrice, 0) };
      }),
    };
  }, [allQuotes]);

  if (!allQuotes) return <LoadingBlock label="Carregando orçamentos…" />;

  const handleStatus = async (quote: Quote, status: QuoteStatus) => {
    await changeQuoteStatus(quote.id, status);
    toast.success(`${quote.code}: ${QUOTE_STATUS[status].label}`);
  };

  const handleDuplicate = async (quote: Quote) => {
    const copy = await duplicateQuote(quote.id);
    toast.show({
      tone: 'success',
      title: `${quote.code} duplicado como ${copy.code}`,
      action: { label: 'Abrir cópia no simulador', onClick: () => navigate(`/comercial/simulador?quote=${copy.id}`) },
    });
  };

  const handleWhatsApp = (quote: Quote) => {
    const text = buildQuoteMessage({
      code: quote.code,
      clientName: quote.client.name,
      projectName: quote.projectName,
      quantity: quote.result.quantity,
      layers: quote.result.layers.map((l, i) => ({
        materialName: l.materialName,
        widthCm: quote.input.layers[i]?.widthCm ?? 0,
        heightCm: quote.input.layers[i]?.heightCm ?? 0,
      })),
      unitPrice: quote.result.pricing.unitPrice,
      finalPrice: quote.result.pricing.finalPrice,
      discountPercent: quote.result.pricing.discountPercent,
      validityDays: quote.settingsSnapshot.financial.quoteValidityDays,
    });
    const win = window.open(buildWhatsAppUrl(quote.client.phone, text), '_blank');
    if (win) win.opener = null;
  };

  const reopen = (quote: Quote) => navigate(`/comercial/simulador?quote=${quote.id}`);
  const quotes = filteredQuotes ?? [];

  const actions = (quote: Quote) => (
    <div className="flex items-center justify-end gap-0.5">
      <IconButton icon={SquarePen} label="Reabrir no simulador" tone="primary" onClick={() => reopen(quote)} />
      <IconButton icon={Copy} label="Duplicar orçamento" onClick={() => handleDuplicate(quote)} />
      <IconButton icon={MessageCircle} label="Reenviar via WhatsApp" onClick={() => handleWhatsApp(quote)} />
      <IconButton icon={Trash} label="Excluir" tone="danger" onClick={() => setToDelete(quote)} />
    </div>
  );

  return (
    <>
      <PageHeader
        area="Área Comercial"
        title="Histórico & Funil CRM"
        icon={SquareKanban}
        description="Todos os orçamentos salvos, com status do funil, snapshot de custos e ações rápidas."
        actions={
          <Button icon={Plus} onClick={() => navigate('/comercial/simulador')}>
            Novo orçamento
          </Button>
        }
      />

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total orçado"
          value={formatCurrency(kpis.totalQuoted)}
          hint={`${kpis.count} ${kpis.count === 1 ? 'orçamento' : 'orçamentos'} no histórico`}
          icon={Receipt}
          tone="secondary"
        />
        <StatCard
          label="Taxa de conversão"
          value={formatPercent(kpis.conversion)}
          hint={`${kpis.wonCount} ganhos · ${formatPercent(kpis.decidedConversion, 0)} dos já decididos`}
          icon={Percent}
          tone="primary"
        />
        <StatCard
          label="Lucro previsto (aprovados)"
          value={formatCurrency(kpis.expectedProfit)}
          hint="Aprovado + Em Produção + Concluído"
          icon={TrendingUp}
          tone="success"
        />
        <StatCard
          label="Ticket médio (ganhos)"
          value={formatCurrency(kpis.avgTicket)}
          hint={`Faturamento previsto ${formatCurrency(kpis.wonValue)}`}
          icon={CircleDollarSign}
          tone="accent"
        />
      </div>

      {/* Funil */}
      <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => setStatusFilter('todos')}
          className={cn(
            'rounded-xl px-3 py-2.5 text-left ring-1 transition-all',
            statusFilter === 'todos' ? 'bg-ink text-white ring-ink' : 'bg-white text-ink ring-surface-border hover:ring-slate-300',
          )}
        >
          <p className={cn('text-[11px] font-bold uppercase', statusFilter === 'todos' ? 'text-slate-300' : 'text-ink-muted')}>
            Todos
          </p>
          <p className="text-lg font-extrabold tabular-nums">{kpis.count}</p>
          <p className={cn('text-[11px] tabular-nums', statusFilter === 'todos' ? 'text-slate-300' : 'text-ink-muted')}>
            {formatCurrency(kpis.totalQuoted)}
          </p>
        </button>
        {kpis.byStatus.map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => setStatusFilter(s.value)}
            className={cn(
              'relative overflow-hidden rounded-xl bg-white px-3 py-2.5 text-left ring-1 transition-all',
              statusFilter === s.value ? 'ring-2 ring-primary' : 'ring-surface-border hover:ring-slate-300',
            )}
          >
            <span className={cn('absolute inset-x-0 top-0 h-1', s.dotClass)} />
            <p className="text-[11px] font-bold uppercase text-ink-muted">{s.label}</p>
            <p className="text-lg font-extrabold tabular-nums text-ink">{s.count}</p>
            <p className="text-[11px] tabular-nums text-ink-muted">{formatCurrency(s.amount)}</p>
          </button>
        ))}
      </div>

      {/* Lista */}
      <Card className="mt-6">
        <div className="flex flex-col gap-3 border-b border-surface-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-sm">
            <TextInput
              placeholder="Buscar por código, cliente, projeto ou telefone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              prefix={<Search size={15} />}
              aria-label="Buscar orçamentos"
            />
          </div>
          <p className="text-xs text-ink-muted">
            {quotes.length} {quotes.length === 1 ? 'resultado' : 'resultados'}
            {statusFilter !== 'todos' && ` · filtro: ${QUOTE_STATUS[statusFilter].label}`}
          </p>
        </div>

        {quotes.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title={allQuotes.length === 0 ? 'Nenhum orçamento salvo ainda' : 'Nenhum orçamento encontrado'}
            description={
              allQuotes.length === 0
                ? 'Use o Simulador para criar o primeiro orçamento.'
                : 'Ajuste a busca ou o filtro de status.'
            }
            action={
              allQuotes.length === 0 ? (
                <Button icon={Plus} onClick={() => navigate('/comercial/simulador')}>
                  Abrir simulador
                </Button>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('todos');
                  }}
                >
                  Limpar filtros
                </Button>
              )
            }
          />
        ) : (
          <>
            {/* Desktop */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full">
                <thead className="border-b border-surface-border bg-surface-muted/60">
                  <tr>
                    <th className="table-head w-8" />
                    <th className="table-head">Código</th>
                    <th className="table-head">Cliente / Projeto</th>
                    <th className="table-head text-right">Qtd</th>
                    <th className="table-head text-right">Total</th>
                    <th className="table-head text-right">Lucro</th>
                    <th className="table-head">Status</th>
                    <th className="table-head text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {quotes.map((quote) => {
                    const open = expanded === quote.id;
                    return (
                      <Fragment key={quote.id}>
                        <tr className={cn('transition-colors hover:bg-surface-muted/50', open && 'bg-surface-muted/50')}>
                          <td className="table-cell pr-0">
                            <IconButton
                              icon={ChevronDown}
                              label={open ? 'Recolher' : 'Ver detalhes'}
                              onClick={() => setExpanded(open ? null : quote.id)}
                              className={cn('transition-transform', open && 'rotate-180')}
                            />
                          </td>
                          <td className="table-cell whitespace-nowrap">
                            <p className="font-bold text-ink">#{quote.code}</p>
                            <p className="text-xs text-ink-muted">{formatDate(quote.createdAt)}</p>
                          </td>
                          <td className="table-cell max-w-[320px]">
                            <p className="truncate font-semibold text-ink">{quote.client.name || 'Sem nome'}</p>
                            <p className="truncate text-xs text-ink-muted">
                              {quote.projectName || 'Sem projeto'}
                              {quote.client.phone && ` · ${maskPhone(quote.client.phone)}`}
                            </p>
                          </td>
                          <td className="table-cell text-right tabular-nums">{quote.result.quantity}</td>
                          <td className="table-cell text-right">
                            <p className="font-bold tabular-nums">{formatCurrency(quote.result.pricing.finalPrice)}</p>
                            <p className="text-xs tabular-nums text-ink-muted">
                              {formatCurrency(quote.result.pricing.unitPrice)}/un
                            </p>
                          </td>
                          <td className="table-cell text-right">
                            <p className={cn('font-semibold tabular-nums', marginClass(quote))}>
                              {formatCurrency(quote.result.outcome.netProfit)}
                            </p>
                            <p className={cn('text-xs tabular-nums', marginClass(quote))}>
                              {formatPercent(quote.result.outcome.netMarginPercent)}
                            </p>
                          </td>
                          <td className="table-cell">
                            <StatusSelect quote={quote} onChange={(s) => handleStatus(quote, s)} />
                          </td>
                          <td className="table-cell">{actions(quote)}</td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={8} className="p-0">
                              <QuoteDetails quote={quote} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile / tablet */}
            <ul className="divide-y divide-surface-border lg:hidden">
              {quotes.map((quote) => {
                const open = expanded === quote.id;
                return (
                  <li key={quote.id}>
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-ink-muted">
                            #{quote.code} · {formatDate(quote.createdAt)}
                          </p>
                          <p className="truncate font-semibold text-ink">{quote.client.name || 'Sem nome'}</p>
                          <p className="truncate text-xs text-ink-muted">{quote.projectName}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-extrabold tabular-nums text-ink">
                            {formatCurrency(quote.result.pricing.finalPrice)}
                          </p>
                          <p className={cn('text-xs font-semibold tabular-nums', marginClass(quote))}>
                            lucro {formatCurrency(quote.result.outcome.netProfit)}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <StatusSelect quote={quote} onChange={(s) => handleStatus(quote, s)} />
                        <div className="flex items-center">
                          <IconButton
                            icon={ChevronDown}
                            label={open ? 'Recolher' : 'Ver detalhes'}
                            onClick={() => setExpanded(open ? null : quote.id)}
                            className={cn('transition-transform', open && 'rotate-180')}
                          />
                          {actions(quote)}
                        </div>
                      </div>
                    </div>
                    {open && <QuoteDetails quote={quote} />}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>

      <ConfirmDialog
        open={toDelete !== null}
        title={`Excluir ${toDelete?.code ?? ''}?`}
        message={
          <>
            O orçamento de <strong>{toDelete?.client.name}</strong> ({formatCurrency(toDelete?.result.pricing.finalPrice ?? 0)})
            será removido permanentemente do banco local. O código não será reutilizado.
          </>
        }
        confirmLabel="Excluir orçamento"
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          await deleteQuote(toDelete.id);
          toast.success(`${toDelete.code} excluído`);
          setToDelete(null);
        }}
      />
    </>
  );
}
