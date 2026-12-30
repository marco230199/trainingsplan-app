import type { ButtonHTMLAttributes } from "react";

const VARIANTS = {
  primary: "bg-accent text-on-accent font-semibold",
  secondary: "border border-line bg-surface font-medium",
  quiet: "text-accent font-medium underline underline-offset-4",
  danger: "text-danger font-medium underline underline-offset-4",
} as const;

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
}

export function Button({ variant = "secondary", className = "", ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={`min-h-11 rounded-lg px-4 py-2 disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...rest}
    />
  );
}
