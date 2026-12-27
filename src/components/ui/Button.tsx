import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';

type Variant = 'primary' | 'brand' | 'secondary' | 'ghost' | 'danger' | 'success';
type Size = 'sm' | 'md';

const variants: Record<Variant, string> = {
  primary: 'bg-ink text-white hover:bg-ink-700',
  brand: 'bg-brand-600 text-white hover:bg-brand-700',
  secondary: 'bg-white text-ink border border-line-strong hover:bg-subtle hover:border-ink-300',
  ghost: 'text-ink-600 hover:bg-muted hover:text-ink',
  danger: 'bg-white text-red-700 border border-red-200 hover:bg-red-50',
  success: 'bg-ink text-white hover:bg-ink-700',
};
const sizes: Record<Size, string> = { sm: 'h-8 px-3 text-[13px] gap-1.5', md: 'h-9 px-3.5 text-sm gap-2' };

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, className = '', children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={`inline-flex shrink-0 items-center justify-center rounded-md font-medium transition-[background-color,border-color,color,transform,box-shadow] duration-150 active:scale-[.98] hover:shadow-xs disabled:pointer-events-none disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

/** Link styled as a button (for navigation). */
export function buttonClass(variant: Variant = 'primary', size: Size = 'md', extra = '') {
  return `inline-flex shrink-0 items-center justify-center rounded-md font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[.98] ${variants[variant]} ${sizes[size]} ${extra}`;
}
