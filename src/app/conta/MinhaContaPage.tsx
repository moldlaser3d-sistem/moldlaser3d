import { useState } from 'react';
import { KeyRound, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth, useCurrentUser } from '@/app/auth/AuthProvider';
import { EMAIL_PATTERN, isValidMobile, normalizePhone, ROLE_LABEL } from '@/domain/auth';
import { authApi, passwordChecks } from '@/services/auth/authApi';
import { cn } from '@/shared/lib/cn';
import { formatDateTime } from '@/shared/lib/format';
import { maskPhone } from '@/shared/lib/masks';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { Field, TextInput } from '@/shared/ui/Form';
import { PageHeader } from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Falha ao salvar.');

export function MinhaContaPage() {
  const user = useCurrentUser();
  return (
    <>
      <PageHeader
        area="Minha conta"
        title={user.fullName}
        icon={UserRound}
        badge={<Badge tone={user.role === 'admin' ? 'primary' : 'neutral'}>{ROLE_LABEL[user.role]}</Badge>}
        description={
          <>
            Usuário <span className="font-mono">{user.username}</span>
            {user.lastLoginAt && <> · último acesso em {formatDateTime(user.lastLoginAt)}</>}
            {user.passwordChangedAt && <> · senha alterada em {formatDateTime(user.passwordChangedAt)}</>}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <ChangePasswordCard />
        <ContactsCard />
      </div>
    </>
  );
}

function ChangePasswordCard() {
  const user = useCurrentUser();
  const { setUser } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const checks = [
    ...passwordChecks(password, user.username),
    { label: 'As duas senhas iguais', ok: !!password && password === confirm },
  ];

  return (
    <Card>
      <CardHeader
        icon={KeyRound}
        title="Trocar senha"
        description="Ao trocar, os outros computadores em que você está logado são desconectados."
      />
      <CardBody className="space-y-4">
        <Field label="Senha atual">
          <TextInput type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nova senha">
            <TextInput type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Confirme">
            <TextInput type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
        </div>
        <ul className="grid gap-1 text-xs sm:grid-cols-2">
          {checks.map((c) => (
            <li key={c.label} className={cn(c.ok ? 'text-emerald-600' : 'text-ink-muted')}>
              {c.ok ? '✓' : '•'} {c.label}
            </li>
          ))}
        </ul>
        <Button
          icon={ShieldCheck}
          loading={saving}
          disabled={!current || !checks.every((c) => c.ok)}
          onClick={async () => {
            setSaving(true);
            try {
              setUser(await authApi.changePassword({ currentPassword: current, newPassword: password }));
              setCurrent('');
              setPassword('');
              setConfirm('');
              toast.success('Senha alterada');
            } catch (err) {
              toast.error('Não foi possível trocar a senha', errorText(err));
            } finally {
              setSaving(false);
            }
          }}
        >
          Salvar nova senha
        </Button>
      </CardBody>
    </Card>
  );
}

function ContactsCard() {
  const user = useCurrentUser();
  const { setUser } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState(user.email ?? '');
  const [phone, setPhone] = useState(maskPhone(user.phone ?? ''));
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const emailOk = !email.trim() || EMAIL_PATTERN.test(email.trim());
  const phoneOk = !phone.trim() || isValidMobile(normalizePhone(phone));
  const hasContact = !!email.trim() || !!phone.trim();

  return (
    <Card>
      <CardHeader
        icon={Mail}
        tone="secondary"
        title="Recuperação de senha"
        description="Para onde enviamos o código se você esquecer a senha. Mantenha pelo menos um."
      />
      <CardBody className="space-y-4">
        <Field label="E-mail (Gmail)" error={!emailOk ? 'E-mail inválido.' : undefined}>
          <TextInput type="email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Celular com WhatsApp" error={!phoneOk ? 'DDD + celular com 9 dígitos.' : undefined}>
          <TextInput inputMode="tel" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} />
        </Field>
        <Field label="Senha atual" hint="Confirme a sua senha para alterar os contatos.">
          <TextInput type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button
          variant="secondary"
          loading={saving}
          disabled={!password || !emailOk || !phoneOk || !hasContact}
          onClick={async () => {
            setSaving(true);
            try {
              setUser(
                await authApi.updateContacts({ currentPassword: password, email: email.trim(), phone: normalizePhone(phone) }),
              );
              setPassword('');
              toast.success('Contatos de recuperação salvos');
            } catch (err) {
              toast.error('Não foi possível salvar', errorText(err));
            } finally {
              setSaving(false);
            }
          }}
        >
          Salvar contatos
        </Button>
      </CardBody>
    </Card>
  );
}
