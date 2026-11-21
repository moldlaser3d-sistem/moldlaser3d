import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

type Variant = 'primary' | 'secondary' | 'accent' | 'outline' | 'ghost' | 'danger' | 'whatsapp';
type Size = 'xs' | 'sm' | 'md' | 'lg';

const variants: Record<Variant, string> = {
  primary: 'bg-primary text-white hover:bg-primary-hover shadow-sm shadow-primary/20 focus-visible:ring-primary/40',
  secondary: 'bg-secondary text-white hover:bg-secondary-hover shadow-sm focus-visible:ring-secondary/40',
  accent: 'bg-accent text-white hover:bg-accent-hover shadow-sm focus-visible:ring-accent/40',
  outline:
    'border border-surface-border bg-white text-ink hover:bg-surface-muted hover:border-slate-300 focus-visible:ring-slate-300',
  ghost: 'text-ink-muted hover:bg-slate-100 hover:text-ink focus-visible:ring-slate-300',
  danger: 'bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-300',
  whatsapp: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm focus-visible:ring-emerald-300',
};

const sizes: Record<Size, string> = {
  xs: 'h-7 px-2 text-xs gap-1',
  sm: 'h-8 px-3 text-sm gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-5 text-base gap-2',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
  children?: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  loading,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  const iconSize = size === 'lg' ? 18 : size === 'xs' ? 14 : 16;
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg font-semibold transition-colors',
        'focus:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    >
      {loading ? (
        <span
          className="inline-block animate-spin rounded-full border-2 border-current border-t-transparent"
          style={{ width: iconSize, height: iconSize }}
          aria-hidden
        />
      ) : (
        Icon && <Icon size={iconSize} aria-hidden />
      )}
      {children}
      {IconRight && <IconRight size={iconSize} aria-hidden />}
    </button>
  );
}

export function IconButton({
  icon: Icon,
  label,
  className,
  tone = 'default',
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: LucideIcon;
  label: string;
  tone?: 'default' | 'danger' | 'primary';
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors',
        'focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-200 disabled:opacity-40',
        tone === 'danger' && 'text-ink-muted hover:bg-red-50 hover:text-red-600',
        tone === 'primary' && 'text-ink-muted hover:bg-primary-50 hover:text-primary',
        tone === 'default' && 'text-ink-muted hover:bg-slate-100 hover:text-ink',
        className,
      )}
      {...rest}
    >
      <Icon size={16} aria-hidden />
    </button>
  );
}
