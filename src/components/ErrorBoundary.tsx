import React from 'react';
import { AlertTriangle, Copy, RefreshCw } from 'lucide-react';

interface Props {
  children: React.ReactNode;
  /** Krótka nazwa obszaru, np. „Studio” albo „Panel”. */
  label?: string;
}

interface State {
  error: Error | null;
  info: string | null;
}

/**
 * Zabezpieczenie przed „białym ekranem”.
 *
 * Bez tego komponentu pojedynczy błąd renderowania (np. uszkodzony odcinek
 * z chmury) wywalał całą aplikację i zostawiał pustą stronę bez żadnej
 * informacji — a właściciel tracił dostęp do studia razem z danymi w IndexedDB.
 *
 * Ekran awaryjny pozwala: odświeżyć, skopiować raport i wrócić na stronę główną,
 * nie kasując przy tym lokalnych nagrań ani projektu.
 */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null, info: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // Ślad trafia do konsoli (i mogłoby tu być wysyłane do monitoringu).
    console.error('[ODLOTek] Nieoczekiwany błąd UI:', error, info.componentStack);
    this.setState({ info: info.componentStack || null });
  }

  private buildReport = (): string => {
    const { error, info } = this.state;
    return [
      `Obszar: ${this.props.label || 'aplikacja'}`,
      `Czas: ${new Date().toISOString()}`,
      `Adres: ${typeof window !== 'undefined' ? window.location.href : ''}`,
      `Przeglądarka: ${typeof navigator !== 'undefined' ? navigator.userAgent : ''}`,
      '',
      `Błąd: ${error?.name || 'Error'}: ${error?.message || 'brak opisu'}`,
      '',
      'Stack:',
      error?.stack || '(brak)',
      '',
      'Komponenty:',
      info || '(brak)',
    ].join('\n');
  };

  private copyReport = async () => {
    try {
      await navigator.clipboard.writeText(this.buildReport());
      alert('Raport skopiowany do schowka.');
    } catch {
      alert('Nie udało się skopiować raportu. Zrzut ekranu też pomoże.');
    }
  };

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#0d0f13] px-4 py-10 text-slate-100">
        <div className="w-full max-w-lg rounded-3xl border border-[#2a3040] bg-[#14171e] p-6 shadow-2xl sm:p-8">
          <div className="mb-5 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#ff3d1f]/15 text-[#ff6b52]">
              <AlertTriangle className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-lg font-black leading-tight sm:text-xl">Coś się zacieło</h1>
              <p className="text-xs font-semibold text-slate-400">
                {this.props.label ? `Obszar: ${this.props.label}` : 'Nieoczekiwany błąd interfejsu'}
              </p>
            </div>
          </div>

          <p className="mb-4 text-sm leading-relaxed text-slate-300">
            Twoje nagrania i projekt są bezpieczne — zostały na tym urządzeniu i w chmurze.
            Odśwież stronę, a jeśli błąd wróci, skopiuj raport i wyślij go właścicielowi.
          </p>

          <pre className="mb-5 max-h-32 overflow-auto rounded-xl border border-[#2a3040] bg-[#0b0d11] p-3 text-[11px] leading-relaxed text-slate-400">
            {this.state.error.name}: {this.state.error.message}
          </pre>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#ffe600] px-4 py-2.5 text-sm font-black text-[#101319] transition hover:brightness-110 active:scale-[0.98]"
            >
              <RefreshCw className="h-4 w-4" /> Odśwież
            </button>
            <button
              type="button"
              onClick={this.copyReport}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#2a3040] px-4 py-2.5 text-sm font-bold text-slate-200 transition hover:bg-[#1e2330] active:scale-[0.98]"
            >
              <Copy className="h-4 w-4" /> Skopiuj raport
            </button>
            <a
              href="/"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#2a3040] px-4 py-2.5 text-sm font-bold text-slate-200 transition hover:bg-[#1e2330] active:scale-[0.98]"
            >
              Strona główna
            </a>
          </div>
        </div>
      </div>
    );
  }
}
