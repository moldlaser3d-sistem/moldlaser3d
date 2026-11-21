import { useCallback, useEffect, useState } from 'react';
import { CircleAlert, CircleCheck, History, RefreshCw } from 'lucide-react';
import { AUDIT_ACTION_LABEL, type AuditEntry, type PublicUser } from '@/domain/auth';
import { adminApi } from '@/services/auth/authApi';
import { formatDateTime } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field, Select, TextInput } from '@/shared/ui/Form';
import { EmptyState, LoadingBlock, PageHeader } from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';

const PAGE = 100;

const ACTION_GROUPS = [
  { value: '', label: 'Todas as ações' },
  { value: 'auth.', label: 'Acesso (login, senha)' },
  { value: 'auth.login_falhou', label: 'Logins que falharam' },
  { value: 'usuario.', label: 'Usuários' },
  { value: 'orcamento.', label: 'Orçamentos' },
  { value: 'material.', label: 'Materiais' },
  { value: 'config.', label: 'Configurações' },
  { value: 'acesso.negado', label: 'Acessos negados' },
  { value: 'sistema.', label: 'Sistema' },
];

const KEY_LABEL: Record<string, string> = {
  primeiroAcesso: 'primeiro acesso',
  contatosAlterados: 'contatos de recuperação alterados',
  role: 'função',
  username: 'usuário',
  fullName: 'nome',
  full_name: 'nome',
  bloqueadaAte: 'bloqueada até',
  codigo: 'código',
  sessoes: 'sessões',
  phone: 'celular',
  email: 'e-mail',
  active: 'ativo',
};
const label = (k: string) => KEY_LABEL[k] ?? k;
const VALUE_LABEL: Record<string, string> = { admin: 'administrador', padrao: 'padrão', true: 'sim', false: 'não' };
const value = (v: unknown) => (v === null || v === undefined ? '—' : (VALUE_LABEL[String(v)] ?? String(v)));

/** Transforma os detalhes gravados em texto curto legível. */
function describe(details: Record<string, unknown> | null): string {
  if (!details) return '';
  return Object.entries(details)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => {
      if (k === 'alteracoes' && typeof v === 'object') {
        return Object.entries(v as Record<string, { de: unknown; para: unknown }>)
          .map(([campo, c]) => `${label(campo)}: ${value(c.de)} → ${value(c.para)}`)
          .join(' · ');
      }
      if (Array.isArray(v)) return `${label(k)}: ${v.join(', ')}`;
      if (typeof v === 'boolean') return v ? label(k) : '';
      if (k === 'bloqueadaAte') return `${label(k)} ${formatDateTime(String(v))}`;
      return `${label(k)}: ${value(v)}`;
    })
    .filter(Boolean)
    .join(' · ');
}

export function AuditoriaPage() {
  const toast = useToast();
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [userId, setUserId] = useState('');
  const [action, setAction] = useState('');
  const [day, setDay] = useState('');
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    adminApi.listUsers().then(setUsers, () => undefined);
  }, []);

  const range = useCallback(() => {
    if (!day) return {};
    const from = new Date(`${day}T00:00:00`);
    const to = new Date(from.getTime() + 86_400_000);
    return { from: from.toISOString(), to: to.toISOString() };
  }, [day]);

  const load = useCallback(() => {
    setEntries(null);
    adminApi.audit({ userId, action, ...range(), limit: PAGE }).then(
      (list) => {
        setEntries(list);
        setHasMore(list.length === PAGE);
      },
      (err) => {
        setEntries([]);
        toast.error('Falha ao carregar a auditoria', err instanceof Error ? err.message : undefined);
      },
    );
  }, [userId, action, range, toast]);
  useEffect(load, [load]);

  const loadMore = async () => {
    if (!entries?.length) return;
    setLoadingMore(true);
    try {
      const more = await adminApi.audit({ userId, action, ...range(), limit: PAGE, beforeId: entries[entries.length - 1].id });
      setEntries([...entries, ...more]);
      setHasMore(more.length === PAGE);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <>
      <PageHeader
        area="Administração"
        title="Auditoria"
        icon={History}
        description="Registro permanente de quem fez o quê, quando e de qual computador. Os registros não podem ser alterados nem apagados."
        actions={
          <Button variant="outline" icon={RefreshCw} onClick={load}>
            Atualizar
          </Button>
        }
      />

      <Card className="mb-4 grid gap-4 p-4 sm:grid-cols-3">
        <Field label="Usuário">
          <Select value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">Todos</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName} ({u.username})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Ação">
          <Select value={action} onChange={(e) => setAction(e.target.value)}>
            {ACTION_GROUPS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Dia">
          <TextInput type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
      </Card>

      {!entries ? (
        <LoadingBlock />
      ) : entries.length === 0 ? (
        <EmptyState icon={History} title="Nenhum registro" description="Nada encontrado com esses filtros." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead className="border-b border-surface-border bg-surface-muted">
                <tr>
                  <th className="table-head w-40">Quando</th>
                  <th className="table-head w-40">Quem</th>
                  <th className="table-head">O quê</th>
                  <th className="table-head w-32">De onde (IP)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {entries.map((e) => (
                  <tr key={e.id} className={e.success ? '' : 'bg-red-50/50'}>
                    <td className="table-cell whitespace-nowrap text-xs tabular-nums">{formatDateTime(e.at)}</td>
                    <td className="table-cell font-mono text-xs">{e.username ?? '—'}</td>
                    <td className="table-cell">
                      <div className="flex items-start gap-2">
                        {e.success ? (
                          <CircleCheck size={15} className="mt-0.5 shrink-0 text-emerald-600" />
                        ) : (
                          <CircleAlert size={15} className="mt-0.5 shrink-0 text-red-600" />
                        )}
                        <div className="min-w-0">
                          <p className="font-medium">{AUDIT_ACTION_LABEL[e.action] ?? e.action}</p>
                          {describe(e.details) && (
                            <p className="break-words text-xs text-ink-muted">{describe(e.details)}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="table-cell font-mono text-xs text-ink-muted" title={e.userAgent ?? undefined}>
                      {e.ip ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {hasMore && (
            <div className="border-t border-surface-border p-3 text-center">
              <Button variant="outline" size="sm" loading={loadingMore} onClick={loadMore}>
                Carregar mais
              </Button>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
