import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Calculator, FileBraces, FileDown, Info, Plus, SquarePen } from 'lucide-react';
import { describeShape } from '@/domain/shapes';
import type { Quote } from '@/domain/types';
import { repositories } from '@/services/database';
import { saveQuote } from '@/services/quotes/quoteService';
import { buildQuoteMessage, buildWhatsAppUrl, copyToClipboard } from '@/services/whatsapp/whatsappService';
import { formatCurrency } from '@/shared/lib/format';
import { layersFromPricing } from '@/shared/preview3d/types';
import { LayeredPreviewCard } from '@/shared/preview3d/LayeredPreviewCard';
import { ShapePreviewCard } from '@/shared/preview3d/ShapePreviewCard';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { LoadingBlock, PageHeader } from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';
import { ClientProjectCard, TechnicalDataCard } from './components/InputCards';
import { JobJsonModal, type JobJsonMode } from './components/JobJsonModal';
import { DiscountCard, PriceSummaryCard } from './components/PriceSummaryCard';
import { MarkupComparisonCard, XRayCard } from './components/ResultPanels';
import { ShapePiecesCard } from './components/ShapeCards';
import { toPricingInput } from './simulatorState';
import { useSimulator } from './useSimulator';

/** Erros que impedem salvar (prejuízo/divisor inválido não impedem: viram alerta no histórico). */
const BLOCKING_CODES = new Set(['INVALID_QUANTITY', 'NO_LAYERS', 'MATERIAL_NOT_FOUND', 'INVALID_DIMENSIONS']);

export function SimuladorPage() {
  const sim = useSimulator();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [jsonModal, setJsonModal] = useState<JobJsonMode | null>(null);

  // Reabrir orçamento: /comercial/simulador?quote=<id>
  const quoteParam = params.get('quote');
  const { loadQuote } = sim;
  useEffect(() => {
    if (!quoteParam) return;
    let cancelled = false;
    repositories.quotes.getById(quoteParam).then((quote) => {
      if (cancelled) return;
      if (quote) {
        loadQuote(quote);
        toast.info(`${quote.code} reaberto no simulador`, 'Valores recalculados com os parâmetros e preços atuais.');
      } else {
        toast.error('Orçamento não encontrado');
      }
      setParams({}, { replace: true });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteParam]);

  const { form, result, settings, materials, draft } = sim;

  const input = useMemo(() => (form ? toPricingInput(form, materials) : null), [form, materials]);
  const previewLayers = useMemo(
    () => (input ? layersFromPricing(input.layers, materials) : []),
    [input, materials],
  );

  const message = useMemo(() => {
    if (!form || !result || !settings) return '';
    return buildQuoteMessage({
      code: draft?.editingCode,
      clientName: form.clientName,
      projectName: form.projectName,
      productSummary: input?.shape ? describeShape(input.shape) : undefined,
      quantity: result.quantity,
      layers: result.layers.map((l, i) => ({
        materialName: l.materialName,
        widthCm: form.layers[i]?.widthCm ?? 0,
        heightCm: form.layers[i]?.heightCm ?? 0,
      })),
      unitPrice: result.pricing.unitPrice,
      finalPrice: result.pricing.finalPrice,
      discountPercent: result.pricing.discountPercent,
      validityDays: settings.financial.quoteValidityDays,
    });
  }, [form, input, result, settings, draft?.editingCode]);

  if (!sim.ready || !form || !result || !settings || !input || !draft) {
    return <LoadingBlock label="Carregando simulador…" />;
  }

  const canSave = !result.warnings.some((w) => BLOCKING_CODES.has(w.code));

  /** Salva (cria ou atualiza). Retorna o orçamento persistido. */
  const persist = async (asNew = false): Promise<Quote | null> => {
    if (!canSave) {
      toast.error('Corrija os dados técnicos antes de salvar', result.warnings.find((w) => BLOCKING_CODES.has(w.code))?.message);
      return null;
    }
    if (!form.clientName.trim()) {
      toast.error('Informe o nome do cliente', 'O nome é usado no histórico e na mensagem de WhatsApp.');
      document.getElementById('client-name')?.focus();
      return null;
    }
    const quote = await saveQuote({
      id: asNew ? null : draft.editingQuoteId,
      client: { name: form.clientName, phone: form.clientPhone },
      projectName: form.projectName,
      notes: form.notes,
      input,
      result,
      settings,
      materials,
      source: draft.originLabel ? 'importacao_json' : 'simulador',
    });
    sim.markSaved(quote);
    return quote;
  };

  const handleSave = async (asNew = false) => {
    setSaving(true);
    try {
      const wasEditing = Boolean(draft.editingQuoteId) && !asNew;
      const quote = await persist(asNew);
      if (quote) {
        toast.show({
          tone: 'success',
          title: wasEditing ? `${quote.code} atualizado` : `Orçamento ${quote.code} salvo`,
          description: `${formatCurrency(quote.result.pricing.finalPrice)} · status Pendente`,
          action: { label: 'Ver no Histórico & Funil CRM', onClick: () => navigate('/comercial/crm') },
        });
      }
    } catch (error) {
      toast.error('Falha ao salvar', error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  const handleWhatsApp = async () => {
    setSending(true);
    try {
      // Garante que o orçamento enviado esteja registrado no CRM com código.
      const quote = draft.editingQuoteId && !sim.isDirty ? { code: draft.editingCode } : await persist();
      if (!quote) return;
      const text = buildQuoteMessage({
        code: quote.code,
        clientName: form.clientName,
        projectName: form.projectName,
        quantity: result.quantity,
        layers: result.layers.map((l, i) => ({
          materialName: l.materialName,
          widthCm: form.layers[i]?.widthCm ?? 0,
          heightCm: form.layers[i]?.heightCm ?? 0,
        })),
        unitPrice: result.pricing.unitPrice,
        finalPrice: result.pricing.finalPrice,
        discountPercent: result.pricing.discountPercent,
        validityDays: settings.financial.quoteValidityDays,
      });
      const url = buildWhatsAppUrl(form.clientPhone, text);
      const win = window.open(url, '_blank');
      if (win) {
        win.opener = null;
        toast.success(`WhatsApp aberto com o orçamento ${quote.code}`);
      } else {
        toast.show({
          tone: 'warning',
          title: 'O navegador bloqueou a nova aba',
          description: 'Permita pop-ups para este site ou use “Copiar texto”.',
          action: { label: 'Abrir WhatsApp mesmo assim', onClick: () => (window.location.href = url) },
        });
      }
    } catch (error) {
      toast.error('Falha ao preparar o envio', error instanceof Error ? error.message : String(error));
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async () => {
    const ok = await copyToClipboard(message);
    if (ok) toast.success('Mensagem copiada', 'Cole no WhatsApp, Instagram ou e-mail.');
    else toast.error('Não foi possível copiar o texto');
  };

  const priceChanged =
    draft.originalFinalPrice !== null &&
    draft.editingCode &&
    Math.abs(draft.originalFinalPrice - result.pricing.finalPrice) >= 0.01;

  return (
    <>
      <PageHeader
        area="Área Comercial"
        title="Simulador de Orçamento"
        icon={Calculator}
        description="Transforme os parâmetros do LightBurn em um preço justo, com custos, markup e lucro transparentes."
        badge={
          draft.editingCode ? (
            <Badge tone={sim.isDirty ? 'accent' : 'success'} dot>
              {draft.editingCode} {sim.isDirty ? '· alterações não salvas' : '· salvo'}
            </Badge>
          ) : (
            <Badge tone="neutral">Novo orçamento</Badge>
          )
        }
        actions={
          <>
            <Button variant="outline" size="sm" icon={FileBraces} onClick={() => setJsonModal('importar')}>
              Importar JSON
            </Button>
            <Button variant="outline" size="sm" icon={FileDown} onClick={() => setJsonModal('exportar')}>
              Exportar JSON
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={Plus}
              onClick={() => {
                sim.resetForm();
                toast.info('Novo orçamento iniciado');
              }}
            >
              Novo orçamento
            </Button>
          </>
        }
      />

      {(draft.originLabel || priceChanged) && (
        <div className="mb-6 flex items-start gap-3 rounded-xl bg-secondary-50 px-4 py-3 text-sm text-secondary-700 ring-1 ring-secondary-200">
          {draft.originLabel ? <FileBraces size={18} className="mt-0.5 shrink-0" /> : <SquarePen size={18} className="mt-0.5 shrink-0" />}
          <div>
            {draft.originLabel && (
              <p>
                Job importado de <strong>{draft.originLabel}</strong>. Revise os dados e salve para registrar no CRM.
              </p>
            )}
            {priceChanged && (
              <p>
                <Info size={14} className="mr-1 inline" />
                Preço salvo em {draft.editingCode}: <strong>{formatCurrency(draft.originalFinalPrice ?? 0)}</strong> → com os
                parâmetros atuais: <strong>{formatCurrency(result.pricing.finalPrice)}</strong>. Clique em “Atualizar” para
                gravar o novo valor.
              </p>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <ClientProjectCard form={form} onChange={sim.updateForm} />
          <TechnicalDataCard
            form={form}
            materials={materials}
            settings={settings}
            result={result}
            onChange={sim.updateForm}
            onLayerChange={sim.updateLayer}
            onAddLayer={sim.addLayer}
            onRemoveLayer={sim.removeLayer}
            onMoveLayer={sim.moveLayer}
          />
        </div>

        {/* Resultados: no xl ocupam a coluna direita inteira; abaixo disso aparecem logo após os dados técnicos. */}
        <div className="grid content-start items-start gap-6 md:grid-cols-2 xl:col-span-5 xl:row-span-2 xl:grid-cols-1">
          <PriceSummaryCard
            result={result}
            canSave={canSave}
            editingCode={draft.editingCode}
            isDirty={sim.isDirty}
            saving={saving}
            sending={sending}
            message={message}
            onSave={() => handleSave(false)}
            onSaveAsNew={() => handleSave(true)}
            onWhatsApp={handleWhatsApp}
            onCopy={handleCopy}
          />
          <DiscountCard
            result={result}
            discount={form.discountPercent}
            onChange={(discountPercent) => sim.updateForm({ discountPercent })}
            alertMargin={settings.financial.lowMarginAlertPercent}
          />
          <XRayCard result={result} />
          <MarkupComparisonCard result={result} />
        </div>

        <div className="xl:col-span-7">
          {input.shape ? (
            <div className="space-y-6">
              <ShapePreviewCard shape={input.shape} materials={materials} />
              <ShapePiecesCard shape={input.shape} materials={materials} result={result} />
            </div>
          ) : (
            <LayeredPreviewCard layers={previewLayers} />
          )}
        </div>
      </div>

      <JobJsonModal
        open={jsonModal !== null}
        initialMode={jsonModal ?? 'importar'}
        onClose={() => setJsonModal(null)}
        materials={materials}
        settings={settings}
        current={{
          input,
          client: { name: form.clientName, phone: form.clientPhone.replace(/\D/g, '') },
          projectName: form.projectName,
          notes: form.notes,
        }}
        onImport={sim.loadParsedJob}
      />
    </>
  );
}
