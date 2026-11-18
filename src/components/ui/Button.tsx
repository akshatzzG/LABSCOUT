import { Loader2 } from 'lucide-react';
import type { ComponentPropsWithRef } from 'react';

import { buttonClasses, type ButtonSize, type ButtonVariant } from './button-styles';

export type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  fullWidth?: boolean;
};

/**
 * Base action button.
 *
 * While loading it stays the same size (the label remains visible) and is
 * disabled to prevent double submits; `aria-busy` tells assistive tech why.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  fullWidth = false,
  className,
  children,
  disabled = false,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...rest}
    >
      {isLoading ? <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
