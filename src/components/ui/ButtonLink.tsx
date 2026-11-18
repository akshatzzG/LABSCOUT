import { Link } from 'react-router';
import type { LinkProps } from 'react-router';

import { buttonClasses, type ButtonSize, type ButtonVariant } from './button-styles';

export type ButtonLinkProps = LinkProps & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
};

/** Navigation that looks like an action. Never use it for side effects. */
export function ButtonLink({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className,
  ...rest
}: ButtonLinkProps) {
  return <Link className={buttonClasses({ variant, size, fullWidth, className })} {...rest} />;
}
