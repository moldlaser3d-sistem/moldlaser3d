import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ParsedJob } from '@/domain/integration/jobPayload';
import { buildMaterialModels, toModelId } from '@/domain/materialModels';
import { calculatePricing } from '@/domain/pricingEngine';
import type { Material, PricingResult, Quote, SystemSettings } from '@/domain/types';
import { useMaterials, useSettings } from '@/services/database/hooks';
import { readStorage, writeStorage } from '@/shared/lib/storage';
import {
  createDefaultForm,
  createEmptyDraft,
  createLayer,
  draftFromParsedJob,
  draftFromQuote,
  DRAFT_STORAGE_KEY,
  normalizeDraft,
  serializeForm,
  toPricingInput,
  type SimulatorDraft,
  type SimulatorForm,
  type SimulatorLayer,
} from './simulatorState';

export interface SimulatorApi {
  ready: boolean;
  settings: SystemSettings | undefined;
  /** Modelos de chapa com custo médio (inclui inativos, para orçamentos antigos). */
  materials: Material[];
  draft: SimulatorDraft | null;
  form: SimulatorForm | null;
  result: PricingResult | null;
  isDirty: boolean;
  updateForm: (patch: Partial<SimulatorForm>) => void;
  updateLayer: (uid: string, patch: Partial<SimulatorLayer>) => void;
  addLayer: () => void;
  removeLayer: (uid: string) => void;
  moveLayer: (uid: string, direction: -1 | 1) => void;
  resetForm: () => void;
  loadQuote: (quote: Quote) => void;
  loadParsedJob: (job: ParsedJob) => void;
  markSaved: (quote: Quote) => void;
}

/** Estado do simulador com rascunho persistido (sobrevive à navegação entre telas). */
export function useSimulator(): SimulatorApi {
  const settings = useSettings();
  const materialsQuery = useMaterials({ includeInactive: true });
  // Só chapas (laser), agrupadas por modelo (tipo + cor + espessura) com custo médio.
  // Filamento 3D é calculado por peso e não entra no corte.
  const materials = useMemo(() => buildMaterialModels(materialsQuery ?? []), [materialsQuery]);

  const [stored, setDraft] = useState<SimulatorDraft | null>(() => readStorage<SimulatorDraft>(DRAFT_STORAGE_KEY));

  // Rascunhos antigos / orçamentos reabertos: completa campos novos e troca a compra pelo modelo.
  const draft = useMemo(() => {
    if (!stored || !materialsQuery) return null;
    const fallbackId = (materials.find((m) => m.active) ?? materials[0])?.id ?? '';
    return normalizeDraft(stored, (id) => toModelId(id, materialsQuery), fallbackId);
  }, [stored, materialsQuery, materials]);
  useEffect(() => {
    if (draft && draft !== stored) setDraft(draft);
  }, [draft, stored]);
  const ready = Boolean(settings && materialsQuery && draft);

  // Primeiro acesso: cria um formulário com os padrões configurados.
  useEffect(() => {
    if (!stored && settings && materialsQuery) {
      setDraft(createEmptyDraft(createDefaultForm(settings, materials)));
    }
  }, [stored, settings, materialsQuery, materials]);

  useEffect(() => {
    if (draft) writeStorage(DRAFT_STORAGE_KEY, draft);
  }, [draft]);

  const form = draft?.form ?? null;

  const result = useMemo(() => {
    if (!form || !settings) return null;
    return calculatePricing(toPricingInput(form, materials), {
      materials,
      machine: settings.machine,
      financial: settings.financial,
    });
  }, [form, settings, materials]);

  const isDirty = Boolean(draft && draft.savedSnapshot !== serializeForm(draft.form));

  const updateForm = useCallback((patch: Partial<SimulatorForm>) => {
    setDraft((d) => (d ? { ...d, form: { ...d.form, ...patch } } : d));
  }, []);

  const updateLayer = useCallback((uid: string, patch: Partial<SimulatorLayer>) => {
    setDraft((d) =>
      d
        ? {
            ...d,
            form: {
              ...d.form,
              layers: d.form.layers.map((l) => {
                if (l.uid !== uid) return l;
                const next = { ...l, ...patch };
                // Se o usuário redimensionar, a área/contorno importados deixam de valer.
                if (('widthCm' in patch || 'heightCm' in patch) && (l.areaCm2 || l.outline)) {
                  delete next.areaCm2;
                  delete next.outline;
                }
                return next;
              }),
            },
          }
        : d,
    );
  }, []);

  const addLayer = useCallback(() => {
    setDraft((d) => {
      if (!d) return d;
      const last = d.form.layers[d.form.layers.length - 1];
      const defaultMaterial = materials.find((m) => m.active)?.id ?? '';
      const layer = createLayer(last?.materialId ?? defaultMaterial, last?.widthCm ?? 10, last?.heightCm ?? 10);
      return { ...d, form: { ...d.form, layers: [...d.form.layers, layer] } };
    });
  }, [materials]);

  const removeLayer = useCallback((uid: string) => {
    setDraft((d) =>
      d && d.form.layers.length > 1 ? { ...d, form: { ...d.form, layers: d.form.layers.filter((l) => l.uid !== uid) } } : d,
    );
  }, []);

  const moveLayer = useCallback((uid: string, direction: -1 | 1) => {
    setDraft((d) => {
      if (!d) return d;
      const layers = [...d.form.layers];
      const index = layers.findIndex((l) => l.uid === uid);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= layers.length) return d;
      [layers[index], layers[target]] = [layers[target], layers[index]];
      return { ...d, form: { ...d.form, layers } };
    });
  }, []);

  const resetForm = useCallback(() => {
    if (settings) setDraft(createEmptyDraft(createDefaultForm(settings, materials)));
  }, [settings, materials]);

  const loadQuote = useCallback((quote: Quote) => setDraft(draftFromQuote(quote)), []);
  const loadParsedJob = useCallback((job: ParsedJob) => setDraft(draftFromParsedJob(job)), []);

  const markSaved = useCallback((quote: Quote) => {
    setDraft((d) =>
      d
        ? {
            ...d,
            editingQuoteId: quote.id,
            editingCode: quote.code,
            savedSnapshot: serializeForm(d.form),
            originalFinalPrice: quote.result.pricing.finalPrice,
          }
        : d,
    );
  }, []);

  return {
    ready,
    settings,
    materials,
    draft,
    form,
    result,
    isDirty,
    updateForm,
    updateLayer,
    addLayer,
    removeLayer,
    moveLayer,
    resetForm,
    loadQuote,
    loadParsedJob,
    markSaved,
  };
}
