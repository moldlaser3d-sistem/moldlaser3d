import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, KeyRound, LockKeyhole, LogIn, Mail, MessageCircle, ShieldCheck, User } from 'lucide-react';
import type { RecoveryChannel } from '@/domain/auth';
import { authApi, passwordChecks } from '@/services/auth/authApi';
import { cn } from '@/shared/lib/cn';
import { useAuth } from './AuthProvider';
import { AuthAlert, AuthButton, AuthInput, AuthShell, PasswordChecklist, PasswordInput } from './AuthShell';

type View = 'login' | 'recuperar' | 'codigo';

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : 'Não foi possível concluir. Tente novamente.');

export function LoginPage() {
  const { setUser, notice } = useAuth();
  const [view, setView] = useState<View>('login');
  const [username, setUsername] = useState('');
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Entrar · SIGMOL';
  }, []);

  return (
    <AuthShell>
      {view === 'login' && (
        <LoginForm
          username={username}
          onUsername={setUsername}
          notice={success ?? notice}
          noticeTone={success ? 'success' : 'info'}
          onForgot={() => {
            setSuccess(null);
            setView('recuperar');
          }}
          onLogged={setUser}
        />
      )}
      {view === 'recuperar' && (
        <RequestCodeForm
          username={username}
          onUsername={setUsername}
          onBack={() => setView('login')}
          onSent={() => setView('codigo')}
        />
      )}
      {view === 'codigo' && (
        <ConfirmCodeForm
          username={username}
          onBack={() => setView('recuperar')}
          onDone={() => {
            setSuccess('Senha redefinida! Entre com a nova senha.');
            setView('login');
          }}
        />
      )}
    </AuthShell>
  );
}

/* ------------------------------------------------------------------ */

function LoginForm({
  username,
  onUsername,
  notice,
  noticeTone,
  onForgot,
  onLogged,
}: {
  username: string;
  onUsername: (v: string) => void;
  notice: string | null;
  noticeTone: 'success' | 'info';
  onForgot: () => void;
  onLogged: ReturnType<typeof useAuth>['setUser'];
}) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await authApi.login(username.trim().toLowerCase(), password);
      setPassword('');
      onLogged(user);
    } catch (err) {
      setPassword('');
      setError(errorMessage(err));
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <header>
        <h2 className="text-2xl font-bold text-white">Bem-vindo de volta</h2>
        <p className="mt-1 text-sm text-slate-400">Entre com o seu usuário para acessar o SIGMOL.</p>
      </header>

      {notice && <AuthAlert tone={noticeTone}>{notice}</AuthAlert>}
      {error && <AuthAlert tone="error">{error}</AuthAlert>}

      <AuthInput
        label="Usuário"
        icon={User}
        placeholder="nome.sobrenome"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus
        required
        maxLength={60}
        value={username}
        onChange={(e) => onUsername(e.target.value)}
      />
      <PasswordInput
        label="Senha"
        icon={LockKeyhole}
        placeholder="••••••••"
        autoComplete="current-password"
        required
        maxLength={128}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      <AuthButton type="submit" loading={loading} disabled={!username.trim() || !password}>
        {!loading && <LogIn size={18} />} Entrar
      </AuthButton>

      <button
        type="button"
        onClick={onForgot}
        className="mx-auto block text-sm font-semibold text-secondary-200 underline-offset-4 hover:text-white hover:underline"
      >
        Esqueci minha senha
      </button>
    </form>
  );
}

/* ------------------------------------------------------------------ */

const CHANNEL_INFO: Record<RecoveryChannel, { label: string; description: string; icon: typeof Mail }> = {
  email: { label: 'E-mail', description: 'Código no Gmail cadastrado', icon: Mail },
  whatsapp: { label: 'WhatsApp', description: 'Código no celular cadastrado', icon: MessageCircle },
};

function RequestCodeForm({
  username,
  onUsername,
  onBack,
  onSent,
}: {
  username: string;
  onUsername: (v: string) => void;
  onBack: () => void;
  onSent: () => void;
}) {
  const [channels, setChannels] = useState<RecoveryChannel[] | null>(null);
  const [channel, setChannel] = useState<RecoveryChannel>('email');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    authApi.recoveryChannels().then(
      (list) => {
        setChannels(list);
        if (list.length) setChannel(list[0]);
      },
      () => setChannels([]),
    );
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await authApi.requestRecovery(username.trim().toLowerCase(), channel);
      onSent();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <BackButton onClick={onBack} label="Voltar ao login" />
      <header>
        <h2 className="text-2xl font-bold text-white">Recuperar senha</h2>
        <p className="mt-1 text-sm text-slate-400">
          Enviaremos um código de 6 dígitos para o contato cadastrado na sua conta.
        </p>
      </header>

      {error && <AuthAlert tone="error">{error}</AuthAlert>}

      {channels === null ? (
        <div className="h-32 animate-pulse rounded-xl bg-white/5" />
      ) : channels.length === 0 ? (
        <AuthAlert tone="info">
          O envio de código por e-mail ou WhatsApp ainda não foi configurado neste servidor. Peça ao administrador do
          sistema para redefinir a sua senha.
        </AuthAlert>
      ) : (
        <>
          <AuthInput
            label="Usuário"
            icon={User}
            placeholder="nome.sobrenome"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            maxLength={60}
            value={username}
            onChange={(e) => onUsername(e.target.value)}
          />
          <fieldset>
            <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">Receber por</legend>
            <div className="grid grid-cols-2 gap-3" role="radiogroup">
              {(['email', 'whatsapp'] as const).map((c) => {
                const info = CHANNEL_INFO[c];
                const Icon = info.icon;
                const available = channels.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={channel === c}
                    disabled={!available}
                    onClick={() => setChannel(c)}
                    className={cn(
                      'flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-40',
                      channel === c
                        ? 'border-primary/70 bg-primary/15 text-white ring-4 ring-primary/15'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]',
                    )}
                  >
                    <Icon size={20} className={c === 'whatsapp' ? 'text-emerald-400' : 'text-secondary'} />
                    <span className="text-sm font-bold">{info.label}</span>
                    <span className="text-[11px] text-slate-400">{available ? info.description : 'Não configurado'}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <AuthButton type="submit" loading={loading} disabled={!username.trim()}>
            {!loading && <KeyRound size={18} />} Enviar código
          </AuthButton>
        </>
      )}
    </form>
  );
}

/* ------------------------------------------------------------------ */

function ConfirmCodeForm({ username, onBack, onDone }: { username: string; onBack: () => void; onDone: () => void }) {
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const checks = passwordChecks(password, username);
  const valid = code.length === 6 && checks.every((c) => c.ok) && password === confirm;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError('As senhas digitadas não são iguais.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await authApi.confirmRecovery(username.trim().toLowerCase(), code, password);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <BackButton onClick={onBack} label="Pedir outro código" />
      <header>
        <h2 className="text-2xl font-bold text-white">Digite o código</h2>
        <p className="mt-1 text-sm text-slate-400">
          Se o usuário <strong className="text-slate-200">{username}</strong> tiver o contato cadastrado, o código chega
          em instantes. Ele vale por 15 minutos.
        </p>
      </header>

      {error && <AuthAlert tone="error">{error}</AuthAlert>}

      <AuthInput
        label="Código de 6 dígitos"
        icon={ShieldCheck}
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="000000"
        autoFocus
        maxLength={6}
        className="[&_input]:text-center [&_input]:font-mono [&_input]:text-xl [&_input]:tracking-[0.5em]"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
      />
      <PasswordInput
        label="Nova senha"
        icon={LockKeyhole}
        autoComplete="new-password"
        maxLength={128}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <PasswordInput
        label="Confirme a nova senha"
        icon={LockKeyhole}
        autoComplete="new-password"
        maxLength={128}
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
      />
      <PasswordChecklist checks={[...checks, { label: 'As duas senhas iguais', ok: !!password && password === confirm }]} />

      <AuthButton type="submit" loading={loading} disabled={!valid}>
        Redefinir senha
      </AuthButton>
    </form>
  );
}

function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-ml-1 inline-flex items-center gap-1 rounded-lg px-1 py-0.5 text-xs font-semibold text-slate-400 hover:text-white"
    >
      <ArrowLeft size={14} /> {label}
    </button>
  );
}
