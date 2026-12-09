import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldAlert } from 'lucide-react';

interface StudioGateProps {
  children: (opts: { onLogout: () => Promise<void>; localDev: boolean }) => React.ReactNode;
}

export const StudioGate: React.FC<StudioGateProps> = ({ children }) => {
  const [status, setStatus] = useState<'checking' | 'locked' | 'unconfigured' | 'unlocked'>('checking');
  const [localDev, setLocalDev] = useState(false);
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Dynamically enforce noindex on /studio so search engines never index the private login page
  useEffect(() => {
    document.title = 'ODLOTek — Logowanie prywatne';
    let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    const prev = meta?.content;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow, noarchive';
    return () => {
      if (meta) {
        if (prev) meta.content = prev;
        else meta.remove();
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
      .then((data) => {
        if (cancelled) return;
        setLocalDev(Boolean(data?.localDev));
        if (data?.authenticated) {
          document.title = 'ODLOTek Studio';
          setStatus('unlocked');
        } else if (data?.configured === false) {
          setStatus('unconfigured');
        } else {
          setStatus('locked');
        }
      })
      .catch(() => {
        if (!cancelled) setStatus('locked');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Wpisz hasło.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Nieprawidłowe hasło.');
        return;
      }
      setPassword('');
      document.title = 'ODLOTek Studio';
      setStatus('unlocked');
    } catch {
      setError('Błąd połączenia z serwerem.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth', { method: 'DELETE', credentials: 'include' });
    } catch {}
    setPassword('');
    setStatus('locked');
    document.title = 'ODLOTek — Logowanie prywatne';
  };

  if (status === 'unlocked') {
    return <>{children({ onLogout: handleLogout, localDev })}</>;
  }

  return (
    <div className="min-h-screen bg-[#121417] bg-odlot-dots flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm comic-card rounded-3xl bg-[#1b1f29] overflow-hidden">
        <div className="border-b-[3px] border-[#0e1014] bg-[#ffe600] px-6 py-5 text-center bg-odlot-dots-dark">
          <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-[#0e1014] bg-[#121417] text-[#ffe600] shadow-[3px_3px_0_#0e1014]">
            <Lock className="h-6 w-6" />
          </div>
          <h1
            className="text-xl font-black text-[#0e1014]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Strefa prywatna ODLOTek
          </h1>
          <p className="mt-0.5 text-xs font-bold text-[#1f2430]">
            Dostęp wyłącznie dla właściciela kanału
          </p>
        </div>

        <div className="p-6">
          {status === 'checking' ? (
            <div className="py-6 text-center text-sm font-bold text-slate-300">
              Sprawdzanie sesji...
            </div>
          ) : status === 'unconfigured' ? (
            <div className="space-y-3 text-center">
              <ShieldAlert className="mx-auto h-9 w-9 text-[#ff3d1f]" />
              <p className="text-sm font-bold text-white">Brak hasła na serwerze</p>
              <p className="text-xs text-slate-400">
                Ustaw zmienną środowiskową <code className="text-[#ffe600]">STUDIO_PASSWORD</code> w
                ustawieniach projektu Vercel i uruchom redeploy.
              </p>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="studio-password"
                  className="block text-xs font-extrabold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  Hasło do studia
                </label>
                <div className="relative">
                  <input
                    id="studio-password"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Wpisz hasło..."
                    className="w-full rounded-xl border-2 border-[#0e1014] bg-[#11141c] pl-3.5 pr-11 py-3 text-sm font-bold text-white placeholder:text-slate-500 focus:border-[#ffe600] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Ukryj hasło' : 'Pokaż hasło'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-[#ff3d1f]/60 bg-[#ff3d1f]/15 px-3 py-2 text-xs font-bold text-[#ffb4a8]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="comic-btn w-full rounded-xl bg-[#ffe600] py-3 text-sm font-black text-[#0e1014] disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Logowanie...' : 'Odblokuj Studio'}
              </button>
            </form>
          )}

          <div className="mt-5 border-t border-[#2a3040] pt-4 text-center">
            <a
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-[#ffe600] transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Wróć na stronę główną ODLOTek
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
