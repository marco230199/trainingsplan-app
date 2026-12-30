import { Component, type ReactNode } from "react";

/** Zeigt bei unerwarteten Fehlern eine Meldung statt einer leeren Seite. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { message: string | null }> {
  override state = { message: null };

  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : String(error) };
  }

  override render() {
    if (this.state.message === null) return this.props.children;
    return (
      <div role="alert" className="m-4 rounded-xl border border-line bg-surface p-4">
        <h1 className="text-xl font-semibold">Das hat nicht geklappt</h1>
        <p className="mt-2">Lade die Seite neu. Deine gespeicherten Daten bleiben erhalten.</p>
        <p className="mt-2 text-sm text-muted">Fehlermeldung: {this.state.message}</p>
        <button
          type="button"
          className="mt-3 min-h-11 text-accent underline"
          onClick={() => location.reload()}
        >
          Seite neu laden
        </button>
      </div>
    );
  }
}
