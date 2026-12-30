import type { ReactNode } from "react";

export function PageTitle({
  children,
  back,
}: {
  children: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="mb-5">
      {back && (
        <a href={back.href} className="inline-flex min-h-11 items-center text-accent">
          ← {back.label}
        </a>
      )}
      <h1 className="text-2xl font-bold">{children}</h1>
    </header>
  );
}

export function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mb-5 rounded-xl border border-line bg-surface p-4">
      {title && <h2 className="mb-3 text-lg font-semibold">{title}</h2>}
      <div className="space-y-4">{children}</div>
    </section>
  );
}

/** Hinweise und fehlende Angaben. Blockiert selbst nichts. */
export function Notice({ messages }: { messages: string[] }) {
  if (messages.length === 0) return null;
  return (
    <ul className="space-y-1 rounded-lg bg-notice-bg px-3 py-2 text-notice">
      {messages.map((message) => (
        <li key={message}>{message}</li>
      ))}
    </ul>
  );
}

export function Loading() {
  return <p className="text-muted">Lädt …</p>;
}
