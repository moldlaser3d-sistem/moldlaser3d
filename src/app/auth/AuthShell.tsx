import { useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { Check, Eye, EyeOff, type LucideIcon, X } from 'lucide-react';
import { MoldlaserWordmark } from '@/shared/layout/MoldlaserSymbol';
import { cn } from '@/shared/lib/cn';
import { AnimatedLogo } from './AnimatedLogo';

/** Moldura das telas de acesso: fundo animado, marca à esquerda e cartão à direita. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    // overflow-clip (e não hidden): o fundo animado nunca "rola" quando um campo recebe foco.
    <div className="auth-bg relative flex min-h-screen items-center justify-center overflow-clip px-4 py-10 text-slate-200">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-clip">
        <div className="auth-blob left-[-10%] top-[-15%] h-[55vmax] w-[55vmax] bg-primary" />
        <div className="auth-blob bottom-[-20%] right-[-10%] h-[50vmax] w-[50vmax] bg-secondary [animation-delay:-6s]" />
        <div className="auth-blob bottom-[10%] left-[30%] h-[30vmax] w-[30vmax] bg-accent opacity-25 [animation-delay:-12s]" />
        <div className="auth-beam left-0 top-[70%]" />
        <div className="auth-beam left-[10%] top-[95%] [animation-delay:-3.5s]" />
      </div>

      <div className="relative grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <section className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <AnimatedLogo className="h-32 w-32 sm:h-44 sm:w-44 lg:h-56 lg:w-56" />
          <h1 className="auth-card-in mt-6 bg-brand-gradient bg-clip-text text-5xl font-black tracking-[0.12em] text-transparent sm:text-6xl">
            SIGMOL
          </h1>
          <p className="auth-card-in mt-2 text-base font-medium text-slate-300 sm:text-lg">
            Sistema Integrado de Gestão · <MoldlaserWordmark />
          </p>
          <p className="auth-card-in mt-4 hidden max-w-sm text-sm leading-relaxed text-slate-400 lg:block">
            Orçamentos, produção, materiais e finanças da oficina em um só lugar — com cada ação registrada por usuário.
          </p>
        </section>

        <section className="auth-card-in w-full max-w-md justify-self-center rounded-3xl border border-white/10 bg-white/[0.06] p-6 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-8">
          {children}
        </section>
      </div>

      <p className="absolute bottom-3 left-0 right-0 text-center text-[11px] text-slate-600">
        Acesso restrito · todas as ações são registradas
      </p>
    </div>
  );
}

const inputClass =
  'h-12 w-full rounded-xl border border-white/10 bg-white/[0.07] pl-11 pr-4 text-[15px] text-white placeholder:text-slate-500 ' +
  'transition focus:border-primary/70 focus:bg-white/10 focus:outline-none focus:ring-4 focus:ring-primary/20';

export function AuthInput({
  label,
  icon: Icon,
  hint,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; icon: LucideIcon; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </label>
      <div className="relative">
        <Icon size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden />
        <input id={id} className={inputClass} {...rest} />
      </div>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function PasswordInput({
  label,
  icon: Icon,
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string; icon: LucideIcon }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </label>
      <div className="relative">
        <Icon size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden />
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          className={cn(inputClass, 'pr-12')}
          onKeyUp={(e) => setCapsLock(e.getModifierState('CapsLock'))}
          onBlur={() => setCapsLock(false)}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
          title={visible ? 'Ocultar senha' : 'Mostrar senha'}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {capsLock && <p className="mt-1 text-xs font-medium text-amber-400">Caps Lock está ligado.</p>}
    </div>
  );
}

export function AuthButton({
  children,
  loading,
  variant = 'primary',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean; variant?: 'primary' | 'ghost' }) {
  return (
    <button
      className={cn(
        'relative inline-flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-xl text-[15px] font-bold transition',
        'focus:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60',
        variant === 'primary'
          ? 'bg-brand-gradient text-white shadow-lg shadow-primary/30 hover:brightness-110 focus-visible:ring-primary/40'
          : 'border border-white/10 bg-transparent text-slate-300 hover:bg-white/5 focus-visible:ring-white/20',
        className,
      )}
      disabled={loading || rest.disabled}
      {...rest}
    >
      {loading && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden />
      )}
      {children}
    </button>
  );
}

export function AuthAlert({ tone, children }: { tone: 'error' | 'success' | 'info'; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-xl border px-4 py-3 text-sm',
        tone === 'error' && 'border-red-400/30 bg-red-500/10 text-red-200',
        tone === 'success' && 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
        tone === 'info' && 'border-secondary/30 bg-secondary/10 text-cyan-100',
      )}
    >
      {children}
    </div>
  );
}

export function PasswordChecklist({ checks }: { checks: Array<{ label: string; ok: boolean }> }) {
  return (
    <ul className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
      {checks.map((c) => (
        <li key={c.label} className={cn('flex items-center gap-1.5', c.ok ? 'text-emerald-300' : 'text-slate-500')}>
          {c.ok ? <Check size={13} /> : <X size={13} />}
          {c.label}
        </li>
      ))}
    </ul>
  );
}
