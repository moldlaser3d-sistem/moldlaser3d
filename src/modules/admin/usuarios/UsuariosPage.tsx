import { useCallback, useEffect, useState } from 'react';
import { KeyRound, LockOpen, LogOut, Pencil, Plus, ShieldCheck, UserCog, Users } from 'lucide-react';
import { useCurrentUser } from '@/app/auth/AuthProvider';
import {
  EMAIL_PATTERN,
  formatPhone,
  isValidMobile,
  normalizePhone,
  ROLE_LABEL,
  USERNAME_PATTERN,
  type PublicUser,
  type UserRole,
} from '@/domain/auth';
import { adminApi } from '@/services/auth/authApi';
import { formatDateTime } from '@/shared/lib/format';
import { maskPhone } from '@/shared/lib/masks';
import { Badge } from '@/shared/ui/Badge';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field, Select, TextInput, Toggle } from '@/shared/ui/Form';
import { ConfirmDialog, Modal } from '@/shared/ui/Modal';
import { LoadingBlock, PageHeader } from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Falha na operação.');

export function UsuariosPage() {
  const me = useCurrentUser();
  const toast = useToast();
  const [users, setUsers] = useState<PublicUser[] | null>(null);
  const [editing, setEditing] = useState<PublicUser | 'novo' | null>(null);
  const [resetting, setResetting] = useState<PublicUser | null>(null);
  const [revoking, setRevoking] = useState<PublicUser | null>(null);

  const load = useCallback(() => {
    adminApi.listUsers().then(setUsers, (err) => toast.error('Não foi possível carregar os usuários', errorText(err)));
  }, [toast]);
  useEffect(load, [load]);

  const replace = (u: PublicUser) => setUsers((list) => list?.map((x) => (x.id === u.id ? u : x)) ?? null);

  return (
    <>
      <PageHeader
        area="Administração"
        title="Usuários e acessos"
        icon={Users}
        description="Crie contas, defina quem é administrador e redefina senhas. Cada pessoa entra com o próprio usuário, e tudo que ela faz fica na auditoria."
        actions={
          <Button icon={Plus} onClick={() => setEditing('novo')}>
            Novo usuário
          </Button>
        }
      />

      {!users ? (
        <LoadingBlock />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead className="border-b border-surface-border bg-surface-muted">
                <tr>
                  <th className="table-head">Usuário</th>
                  <th className="table-head">Função</th>
                  <th className="table-head">Recuperação</th>
                  <th className="table-head">Último acesso</th>
                  <th className="table-head">Situação</th>
                  <th className="table-head text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {users.map((u) => (
                  <tr key={u.id} className={u.active ? '' : 'bg-slate-50 text-ink-muted'}>
                    <td className="table-cell">
                      <p className="font-semibold">
                        {u.fullName} {u.id === me.id && <span className="text-xs font-normal text-ink-muted">(você)</span>}
                      </p>
                      <p className="font-mono text-xs text-ink-muted">{u.username}</p>
                    </td>
                    <td className="table-cell">
                      <Badge tone={u.role === 'admin' ? 'primary' : 'neutral'}>
                        {u.role === 'admin' && <ShieldCheck size={12} />} {ROLE_LABEL[u.role]}
                      </Badge>
                    </td>
                    <td className="table-cell text-xs">
                      {u.email && <p>{u.email}</p>}
                      {u.phone && <p>{formatPhone(u.phone)}</p>}
                      {!u.email && !u.phone && <span className="text-ink-muted">—</span>}
                    </td>
                    <td className="table-cell text-xs">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Nunca entrou'}</td>
                    <td className="table-cell">
                      <div className="flex flex-wrap gap-1">
                        {!u.active && <Badge tone="neutral">Desativado</Badge>}
                        {u.active && u.lockedUntil && <Badge tone="danger">Bloqueado</Badge>}
                        {u.active && u.mustChangePassword && <Badge tone="accent">Troca de senha pendente</Badge>}
                        {u.active && !u.lockedUntil && !u.mustChangePassword && <Badge tone="success" dot>Ativo</Badge>}
                      </div>
                    </td>
                    <td className="table-cell">
                      <div className="flex justify-end gap-1">
                        {u.lockedUntil && (
                          <IconButton
                            icon={LockOpen}
                            label="Desbloquear"
                            tone="primary"
                            onClick={async () => {
                              try {
                                replace(await adminApi.unlock(u.id));
                                toast.success(`${u.username} desbloqueado`);
                              } catch (err) {
                                toast.error('Falha ao desbloquear', errorText(err));
                              }
                            }}
                          />
                        )}
                        <IconButton icon={Pencil} label="Editar" onClick={() => setEditing(u)} />
                        <IconButton icon={KeyRound} label="Redefinir senha" onClick={() => setResetting(u)} />
                        {u.id !== me.id && (
                          <IconButton icon={LogOut} label="Encerrar sessões abertas" onClick={() => setRevoking(u)} />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <UserFormModal
        target={editing}
        isSelf={editing !== 'novo' && editing?.id === me.id}
        onClose={() => setEditing(null)}
        onSaved={(u, created) => {
          setEditing(null);
          if (created) {
            setUsers((list) => [...(list ?? []), u]);
            toast.success(`Usuário ${u.username} criado`, 'Ele vai precisar trocar a senha inicial no primeiro acesso.');
          } else {
            replace(u);
            toast.success('Usuário atualizado');
          }
        }}
      />
      <ResetPasswordModal
        target={resetting}
        onClose={() => setResetting(null)}
        onDone={(u) => {
          setResetting(null);
          replace(u);
          toast.success(`Senha de ${u.username} redefinida`, 'A pessoa terá de criar uma nova senha ao entrar.');
        }}
      />
      <ConfirmDialog
        open={!!revoking}
        title="Encerrar sessões abertas?"
        message={<>Todos os computadores em que <strong>{revoking?.username}</strong> está logado serão desconectados.</>}
        confirmLabel="Encerrar sessões"
        onClose={() => setRevoking(null)}
        onConfirm={async () => {
          if (!revoking) return;
          try {
            const { revoked } = await adminApi.revokeSessions(revoking.id);
            toast.success(revoked ? `${revoked} sessão(ões) encerrada(s)` : 'Nenhuma sessão aberta');
          } catch (err) {
            toast.error('Falha ao encerrar sessões', errorText(err));
          }
          setRevoking(null);
        }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */

function UserFormModal({
  target,
  isSelf,
  onClose,
  onSaved,
}: {
  target: PublicUser | 'novo' | null;
  isSelf: boolean;
  onClose: () => void;
  onSaved: (user: PublicUser, created: boolean) => void;
}) {
  const isNew = target === 'novo';
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('padrao');
  const [active, setActive] = useState(true);
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    const u = target === 'novo' ? null : target;
    setUsername(u?.username ?? '');
    setFullName(u?.fullName ?? '');
    setEmail(u?.email ?? '');
    setPhone(maskPhone(u?.phone ?? ''));
    setRole(u?.role ?? 'padrao');
    setActive(u?.active ?? true);
    setTemporaryPassword('');
    setError(null);
  }, [target]);

  const usernameOk = !isNew || (username.length >= 3 && USERNAME_PATTERN.test(username));
  const emailOk = !email.trim() || EMAIL_PATTERN.test(email.trim());
  const phoneOk = !phone.trim() || isValidMobile(normalizePhone(phone));
  const valid = usernameOk && !!fullName.trim() && emailOk && phoneOk && (!isNew || temporaryPassword.length >= 8);

  const save = async () => {
    if (!target) return;
    setSaving(true);
    setError(null);
    try {
      const body = { fullName: fullName.trim(), email: email.trim(), phone: normalizePhone(phone), role };
      if (target === 'novo') {
        onSaved(await adminApi.createUser({ ...body, username, temporaryPassword }), true);
      } else {
        onSaved(await adminApi.updateUser(target.id, { ...body, active }), false);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!target}
      onClose={onClose}
      title={isNew ? 'Novo usuário' : `Editar ${typeof target === 'object' && target ? target.username : ''}`}
      description={isNew ? 'A pessoa entra com a senha inicial e é obrigada a trocá-la.' : undefined}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button icon={UserCog} onClick={save} loading={saving} disabled={!valid}>
            {isNew ? 'Criar usuário' : 'Salvar'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">{error}</p>}
        <Field
          label="Usuário"
          hint={isNew ? 'Minúsculas, ex.: nome.sobrenome. Não pode ser alterado depois.' : undefined}
          error={!usernameOk && username ? 'Use letras minúsculas e números, separados por ponto.' : undefined}
        >
          <TextInput
            value={username}
            disabled={!isNew}
            maxLength={40}
            autoCapitalize="none"
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))}
          />
        </Field>
        <Field label="Nome completo">
          <TextInput value={fullName} maxLength={120} onChange={(e) => setFullName(e.target.value)} />
        </Field>
        <Field label="E-mail (recuperação)" error={!emailOk ? 'E-mail inválido.' : undefined}>
          <TextInput type="email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Celular WhatsApp (recuperação)" error={!phoneOk ? 'DDD + celular com 9 dígitos.' : undefined}>
          <TextInput inputMode="tel" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} />
        </Field>
        <Field label="Função" hint={isSelf ? 'Você não pode tirar o seu próprio acesso de administrador.' : undefined}>
          <Select value={role} disabled={isSelf} onChange={(e) => setRole(e.target.value as UserRole)}>
            <option value="padrao">{ROLE_LABEL.padrao}</option>
            <option value="admin">{ROLE_LABEL.admin}</option>
          </Select>
        </Field>
        {isNew ? (
          <Field label="Senha inicial" hint="Mínimo 8 caracteres. Passe para a pessoa pessoalmente.">
            <TextInput
              value={temporaryPassword}
              maxLength={128}
              autoComplete="off"
              onChange={(e) => setTemporaryPassword(e.target.value)}
            />
          </Field>
        ) : (
          <div className="flex items-end pb-1">
            <Toggle
              checked={active}
              disabled={isSelf}
              onChange={setActive}
              label="Conta ativa"
              description="Desativada, a pessoa não consegue entrar."
            />
          </div>
        )}
      </div>
    </Modal>
  );
}

function ResetPasswordModal({
  target,
  onClose,
  onDone,
}: {
  target: PublicUser | null;
  onClose: () => void;
  onDone: (user: PublicUser) => void;
}) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setPassword('');
    setError(null);
  }, [target]);

  return (
    <Modal
      open={!!target}
      onClose={onClose}
      size="sm"
      title={`Redefinir senha de ${target?.username ?? ''}`}
      description="As sessões abertas serão encerradas e a pessoa terá de criar uma senha nova ao entrar."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            icon={KeyRound}
            loading={saving}
            disabled={password.length < 8}
            onClick={async () => {
              if (!target) return;
              setSaving(true);
              try {
                onDone(await adminApi.resetPassword(target.id, password));
              } catch (err) {
                setError(errorText(err));
              } finally {
                setSaving(false);
              }
            }}
          >
            Redefinir
          </Button>
        </>
      }
    >
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <Field label="Senha provisória" hint="Mínimo 8 caracteres.">
        <TextInput value={password} maxLength={128} autoComplete="off" onChange={(e) => setPassword(e.target.value)} />
      </Field>
    </Modal>
  );
}
