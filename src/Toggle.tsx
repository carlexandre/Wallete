import type { InputHTMLAttributes, ReactNode } from "react";
export function Toggle({
  label,
  ...props
}: { label: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="switch-option">
      <span>{label}</span>
      <input {...props} type="checkbox" role="switch" />
      <span className="switch-track" aria-hidden="true" />
    </label>
  );
}
