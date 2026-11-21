import { useEffect, useState, type FormEvent } from 'react';
import { LockKeyhole, LogOut, Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import { EMAIL_PATTERN, isValidMobile, normalizePhone } from '@/domain/auth';
import { authApi, passwordChecks } from '@/services/auth/authApi';
import { maskPhone } from '@/shared/lib/masks';
import { useAuth, useCurrentUser } from './AuthProvider';
import { AuthAlert, AuthButton, AuthInput, AuthShell, PasswordChecklist, PasswordInput } from './AuthShell';

/**
 * Primeiro acesso (ou senha redefinida pelo administrador): obriga a criar uma
 * senha pessoal e a cadastrar pelo menos um contato de recuperação.
 */
export function FirstAccessPage() {
  const user = useCurrentUser();
  const { setUser, logout } = useAuth();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [email, setEmail] = useState(user.email ?? '');
  const [phone, setPhone] = useState(maskPhone(user.phone ?? ''));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.title = 'Primeiro acesso · SIGMOL';
  }, []);

  const checks = [
    ...passwordChecks(password, user.username),
    { label: 'As duas senhas iguais', ok: !!password && password === confirm },
  ];
  const phoneDigits = normalizePhone(phone);
  const emailOk = !email.trim() || EMAIL_PATTERN.test(email.trim());
  const phoneOk = !phone.trim() || isValidMobile(phoneDigits);
  const hasContact = (!!email.trim() && emailOk) || (!!phone.trim() && phoneOk);
  const valid = !!current && checks.every((c) => c.ok) && emailOk && phoneOk && hasContact;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const updated = await authApi.changePassword({
        currentPassword: current,
        newPassword: password,
        email: email.trim(),
        phone: phoneDigits,
      });
      setUser(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
      setLoading(false);
    }
  };

  const firstName = user.fullName.split(' ')[0] || user.username;

  return (
    <AuthShell>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <header>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-accent-200">
            <ShieldCheck size={13} /> {user.passwordChangedAt ? 'Senha redefinida' : 'Primeiro acesso'}
          </span>
          <h2 className="mt-3 text-2xl font-bold text-white">Olá, {firstName}! Crie a sua senha</h2>
          <p className="mt-1 text-sm text-slate-400">
            Por segurança, troque a senha provisória por uma só sua e informe como recuperar o acesso se esquecê-la.
          </p>
        </header>

        {error && <AuthAlert tone="error">{error}</AuthAlert>}

        <PasswordInput
          label="Senha provisória (atual)"
          icon={LockKeyhole}
          autoComplete="current-password"
          autoFocus
          maxLength={128}
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordInput
            label="Nova senha"
            icon={LockKeyhole}
            autoComplete="new-password"
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <PasswordInput
            label="Confirme"
            icon={LockKeyhole}
            autoComplete="new-password"
            maxLength={128}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        <PasswordChecklist checks={checks} />

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="text-sm font-semibold text-white">Recuperação de senha</p>
          <p className="mb-3 text-xs text-slate-400">Preencha pelo menos um. Usaremos só para enviar códigos de acesso.</p>
          <div className="space-y-3">
            <AuthInput
              label="E-mail (Gmail)"
              icon={Mail}
              type="email"
              placeholder="seunome@gmail.com"
              autoComplete="email"
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              hint={!emailOk ? <span className="text-red-300">E-mail inválido.</span> : undefined}
            />
            <AuthInput
              label="Celular com WhatsApp"
              icon={MessageCircle}
              inputMode="tel"
              placeholder="(82) 9 9999-9999"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(maskPhone(e.target.value))}
              hint={!phoneOk ? <span className="text-red-300">Use DDD + celular com 9 dígitos.</span> : undefined}
            />
          </div>
        </div>

        <AuthButton type="submit" loading={loading} disabled={!valid}>
          Salvar e entrar
        </AuthButton>
        <AuthButton type="button" variant="ghost" onClick={() => void logout()}>
          <LogOut size={16} /> Sair
        </AuthButton>
      </form>
    </AuthShell>
  );
}
