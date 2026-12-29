import { useEffect, useRef } from "react";
import { AlertCircle } from "lucide-react";

export function AuthFormError({ message }: { message: string | null }) {
  const alert = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (message) alert.current?.focus();
  }, [message]);

  if (!message) return null;
  return (
    <div
      className="flex scroll-mt-24 items-start gap-2.5 rounded-2xl border border-terracotta/40 bg-terracotta-soft p-3.5 text-sm text-terracotta-deep"
      ref={alert}
      role="alert"
      tabIndex={-1}
    >
      <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
