import {
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/shared/lib/cn';
import { parseLocaleNumber } from '@/shared/lib/masks';

const controlBase =
  'w-full rounded-lg border border-surface-border bg-white text-sm text-ink placeholder:text-slate-400 ' +
  'transition-colors focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10 ' +
  'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-muted';

/* ------------------------------------------------------------------ */

export function Field({
  label,
  hint,
  error,
  htmlFor,
  className,
  children,
  aside,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  htmlFor?: string;
  className?: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          {label}
        </label>
        {aside}
      </div>
      {children}
      {error ? (
        <p className="mt-1 text-xs font-medium text-red-600">{error}</p>
      ) : (
        hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Affix({ children, side }: { children: ReactNode; side: 'left' | 'right' }) {
  return (
    <span
      className={cn(
        'pointer-events-none absolute inset-y-0 flex items-center text-sm text-ink-muted',
        side === 'left' ? 'left-3' : 'right-3',
      )}
    >
      {children}
    </span>
  );
}

export function TextInput({
  className,
  prefix,
  suffix,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> & { prefix?: ReactNode; suffix?: ReactNode }) {
  return (
    <div className="relative">
      {prefix && <Affix side="left">{prefix}</Affix>}
      <input
        className={cn(controlBase, 'h-10 px-3', prefix ? 'pl-9' : '', suffix ? 'pr-12' : '', className)}
        {...rest}
      />
      {suffix && <Affix side="right">{suffix}</Affix>}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function toText(value: number, maxDecimals: number, fixedDecimals?: number): string {
  if (!Number.isFinite(value)) return '';
  return value.toLocaleString('pt-BR', {
    useGrouping: false,
    maximumFractionDigits: fixedDecimals ?? maxDecimals,
    minimumFractionDigits: fixedDecimals ?? 0,
  });
}

export interface NumberInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'prefix' | 'type' | 'min' | 'max'> {
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Casas decimais máximas aceitas na exibição. */
  maxDecimals?: number;
  /** Força casas fixas ao sair do campo (ex.: 2 para dinheiro). */
  fixedDecimals?: number;
  integer?: boolean;
  prefix?: ReactNode;
  suffix?: ReactNode;
}

/**
 * Campo numérico com padrão brasileiro (aceita vírgula ou ponto).
 * Mantém o texto digitado enquanto o usuário edita e normaliza ao sair do campo.
 */
export function NumberInput({
  value,
  onValueChange,
  min,
  max,
  maxDecimals = 4,
  fixedDecimals,
  integer,
  prefix,
  suffix,
  className,
  onBlur,
  ...rest
}: NumberInputProps) {
  const decimals = integer ? 0 : maxDecimals;
  const [text, setText] = useState(() => toText(value, decimals, fixedDecimals));
  const lastEmitted = useRef(value);

  // Sincroniza quando o valor muda "de fora" (reset, importação, reabrir orçamento).
  useEffect(() => {
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      setText(toText(value, decimals, fixedDecimals));
    }
  }, [value, decimals, fixedDecimals]);

  const clampValue = (n: number) => {
    let next = integer ? Math.round(n) : n;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    return next;
  };

  return (
    <div className="relative">
      {prefix && <Affix side="left">{prefix}</Affix>}
      <input
        type="text"
        inputMode={integer ? 'numeric' : 'decimal'}
        autoComplete="off"
        value={text}
        onChange={(e) => {
          const raw = e.target.value;
          setText(raw);
          const parsed = parseLocaleNumber(raw);
          if (parsed !== null) {
            const next = clampValue(parsed);
            lastEmitted.current = next;
            onValueChange(next);
          }
        }}
        onBlur={(e) => {
          const parsed = parseLocaleNumber(text);
          const next = clampValue(parsed ?? min ?? 0);
          if (next !== value) {
            lastEmitted.current = next;
            onValueChange(next);
          }
          setText(toText(next, decimals, fixedDecimals));
          onBlur?.(e);
        }}
        className={cn(
          controlBase,
          'h-10 px-3 tabular-nums',
          prefix ? 'pl-9' : '',
          suffix ? 'pr-14' : '',
          className,
        )}
        {...rest}
      />
      {suffix && <Affix side="right">{suffix}</Affix>}
    </div>
  );
}

/* ------------------------------------------------------------------ */

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        controlBase,
        'h-10 appearance-none bg-[length:16px_16px] bg-[right_0.6rem_center] bg-no-repeat pl-3 pr-9',
        "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2364748B' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")]",
        className,
      )}
      {...rest}
    >
      {children}
    </select>
  );
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(controlBase, 'min-h-[80px] px-3 py-2', className)} {...rest} />;
}

/* ------------------------------------------------------------------ */

export function Toggle({
  checked,
  onChange,
  label,
  description,
  tone = 'primary',
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: ReactNode;
  description?: ReactNode;
  tone?: 'primary' | 'secondary' | 'accent';
  disabled?: boolean;
}) {
  const id = useId();
  const on = { primary: 'bg-primary', secondary: 'bg-secondary', accent: 'bg-accent' }[tone];
  return (
    <div className="flex items-start gap-3">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors',
          'focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 disabled:opacity-50',
          checked ? on : 'bg-slate-300',
        )}
      >
        <span
          className={cn(
            'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-[22px]' : 'translate-x-0.5',
          )}
        />
      </button>
      {(label || description) && (
        <label htmlFor={id} className="cursor-pointer select-none">
          {label && <span className="block text-sm font-semibold text-ink">{label}</span>}
          {description && <span className="block text-xs text-ink-muted">{description}</span>}
        </label>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: ReactNode }>;
  size?: 'sm' | 'md';
  className?: string;
}) {
  return (
    <div className={cn('inline-flex rounded-lg bg-slate-100 p-1', className)} role="radiogroup">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          onClick={() => onChange(opt.value)}
          className={cn(
            'flex-1 whitespace-nowrap rounded-md font-semibold transition-all',
            size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm',
            value === opt.value ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
