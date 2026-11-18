import { useEffect, useRef, useState } from 'react';
import { CircleX, Copy, FileBraces, FileUp, Sparkles } from 'lucide-react';
import {
  JOB_PAYLOAD_SCHEMA,
  parseJobPayload,
  SAMPLE_JOB_PAYLOAD,
  toJobPayload,
  type ParsedJob,
} from '@/domain/integration/jobPayload';
import type { Material, PricingInput, SystemSettings } from '@/domain/types';
import { copyToClipboard } from '@/services/whatsapp/whatsappService';
import { Button } from '@/shared/ui/Button';
import { SegmentedControl, Textarea } from '@/shared/ui/Form';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/Toast';

export type JobJsonMode = 'importar' | 'exportar';

export function JobJsonModal({
  open,
  initialMode,
  onClose,
  materials,
  settings,
  current,
  onImport,
}: {
  open: boolean;
  initialMode: JobJsonMode;
  onClose: () => void;
  materials: Material[];
  settings: SystemSettings;
  current: { input: PricingInput; client: { name: string; phone: string }; projectName: string; notes: string };
  onImport: (job: ParsedJob) => void;
}) {
  const toast = useToast();
  const [mode, setMode] = useState<JobJsonMode>(initialMode);
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setErrors([]);
    }
  }, [open, initialMode]);

  const exported = JSON.stringify(toJobPayload(current), null, 2);

  const handleImport = () => {
    const parsed = parseJobPayload(text, materials, {
      setupMinutes: settings.machine.defaultSetupMinutes,
      extraCosts: settings.machine.defaultExtrasPerOrder,
      applyMinimumOrder: settings.financial.applyMinimumByDefault,
    });
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    onImport(parsed.job);
    toast.success(
      'Job importado para o simulador',
      parsed.job.warnings.length > 0 ? parsed.job.warnings.join(' ') : `Origem: ${parsed.job.sourceLabel}`,
    );
    setText('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Integração JSON · Software de desenho"
      description={
        <>
          Contrato <code className="rounded bg-slate-100 px-1 text-xs">{JOB_PAYLOAD_SCHEMA}</code> — o mesmo payload que o
          futuro software estilo LightBurn enviará ao motor <code className="text-xs">pricingEngine.ts</code>.
        </>
      }
      footer={
        mode === 'importar' ? (
          <>
            <Button variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button icon={FileBraces} onClick={handleImport} disabled={!text.trim()}>
              Importar para o simulador
            </Button>
          </>
        ) : (
          <Button
            icon={Copy}
            onClick={async () => {
              const ok = await copyToClipboard(exported);
              if (ok) toast.success('JSON copiado');
              else toast.error('Não foi possível copiar');
            }}
          >
            Copiar JSON
          </Button>
        )
      }
    >
      <SegmentedControl
        value={mode}
        onChange={setMode}
        options={[
          { value: 'importar', label: 'Importar job' },
          { value: 'exportar', label: 'Exportar simulação atual' },
        ]}
        className="mb-4"
      />

      {mode === 'importar' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={Sparkles}
              onClick={() => {
                setText(JSON.stringify(SAMPLE_JOB_PAYLOAD, null, 2));
                setErrors([]);
              }}
            >
              Carregar exemplo (unidades em mm)
            </Button>
            <Button variant="outline" size="sm" icon={FileUp} onClick={() => fileRef.current?.click()}>
              Abrir arquivo .json
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setText(await file.text());
                  setErrors([]);
                }
                e.target.value = '';
              }}
            />
          </div>
          <Textarea
            rows={14}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setErrors([]);
            }}
            placeholder={`{\n  "schema": "${JOB_PAYLOAD_SCHEMA}",\n  "units": "mm",\n  "job": { "machineTime": "00:06:40", "layers": [ ... ] }\n}`}
            className="font-mono text-xs"
            spellCheck={false}
          />
          {errors.length > 0 && (
            <ul className="space-y-1 rounded-lg bg-red-50 p-3 text-xs text-red-800 ring-1 ring-red-200">
              {errors.map((err) => (
                <li key={err} className="flex items-start gap-2">
                  <CircleX size={14} className="mt-0.5 shrink-0" /> {err}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <pre className="max-h-[50vh] overflow-auto rounded-lg bg-ink p-4 text-xs leading-relaxed text-slate-200">
          {exported}
        </pre>
      )}
    </Modal>
  );
}
