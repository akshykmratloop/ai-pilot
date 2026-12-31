import Link from "next/link";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { buttonClassName, type ButtonSize, type ButtonVariant } from "./buttonStyles";

export interface ButtonLinkProps extends ComponentPropsWithRef<typeof Link> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}

/** A `next/link` styled exactly like `Button`, for navigation actions. */
export function ButtonLink({
  variant,
  size,
  fullWidth,
  leadingIcon,
  trailingIcon,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={buttonClassName({ variant, size, fullWidth, className })} {...rest}>
      {leadingIcon && <span className="shrink-0 text-[1.25em] leading-none">{leadingIcon}</span>}
      <span>{children}</span>
      {trailingIcon && <span className="shrink-0 text-[1.25em] leading-none">{trailingIcon}</span>}
    </Link>
  );
}
