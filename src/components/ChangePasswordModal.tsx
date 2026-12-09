import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, ShieldAlert, X } from 'lucide-react';

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  onUnauthorized?: () => void;
}

function passwordStrength(pw: string): { label: string; color: string; pct: number } {
  if (!pw) return { label: '', color: 'bg-slate-600', pct: 0 };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^a-zA-Z0-9]/.test(pw)) score += 1;

  if (pw.length < 8) return { label: 'Za krótkie (min. 8 znaków)', color: 'bg-[#ff3d1f]', pct: 20 };
  if (score <= 2) return { label: 'Słabe', color: 'bg-amber-400', pct: 45 };
  if (score <= 3) return { label: 'Okej', color: 'bg-[#00d8ff]', pct: 72 };
  return { label: 'Mocne', color: 'bg-[#22c55e]', pct: 100 };
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  open,
  onClose,
  onUnauthorized,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successAt, setSuccessAt] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);

    // Blokada przewijania tła — modal nie może „uciekać” pod palcem.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, saving, onClose]);

  useEffect(() => {
    if (open) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setError(null);
      setSuccessAt(null);
    }
  }, [open]);

  if (!open) return null;

  const strength = passwordStrength(newPassword);
  const mismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!currentPassword) {
      setError('Wpisz obecne hasło.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Nowe hasło musi mieć przynajmniej 8 znaków.');
      return;
    }
    if (newPassword.length > 128) {
      setError('Nowe hasło może mieć maksymalnie 128 znaków.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Nowe hasło musi być inne niż obecne.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Hasła się nie zgadzają.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401 && json?.error?.includes('Brak autoryzacji')) {
        onUnauthorized?.();
        return;
      }
      if (!res.ok) {
        setError(json?.error || 'Nie udało się zmienić hasła.');
        return;
      }
      setSuccessAt(json?.passwordChangedAt || new Date().toISOString());
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch {
      setError('Brak połączenia z serwerem. Spróbuj jeszcze raz.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#2a3142] bg-[#141821] text-[#f4f5f7] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#242a38] bg-[#191e2a] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#ffe600]/40 bg-[#ffe600]/12 text-[#ffe600]">
              <KeyRound className="h-4 w-4" />
            </span>
            <div>
              <h2 id="change-password-title" className="text-sm font-black text-white">
                Zmiana hasła
              </h2>
              <p className="text-[11px] text-slate-400">
                Działa jednocześnie dla /studio i /panel
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-[#2a3040] p-1.5 text-slate-400 hover:bg-[#232938] hover:text-white transition cursor-pointer disabled:opacity-50"
            aria-label="Zamknij"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          {successAt ? (
            <div className="space-y-4 py-2 text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#22c55e]/50 bg-[#22c55e]/15 text-[#4ade80]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <p className="text-base font-black text-white">Hasło zmienione!</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Od teraz logujesz się nowym hasłem. Tutaj zostałeś zalogowany, a stare sesje na innych urządzeniach zostały wylogowane.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl bg-[#ffe600] px-4 py-2.5 text-sm font-black text-[#0e1014] hover:bg-[#ffed4a] transition cursor-pointer"
              >
                Zamknij
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="cp-current"
                  className="mb-1.5 block text-xs font-bold text-slate-300"
                >
                  Obecne hasło
                </label>
                <div className="relative">
                  <input
                    id="cp-current"
                    type={showCurrent ? 'text' : 'password'}
                    autoComplete="current-password"
                    autoFocus
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Wpisz aktualne hasło"
                    className="w-full rounded-xl border border-[#2d3548] bg-[#0e1118] px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-[#ffe600] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                    tabIndex={-1}
                    aria-label={showCurrent ? 'Ukryj obecne hasło' : 'Pokaż obecne hasło'}
                  >
                    {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="cp-new"
                  className="mb-1.5 block text-xs font-bold text-slate-300"
                >
                  Nowe hasło
                </label>
                <div className="relative">
                  <input
                    id="cp-new"
                    type={showNew ? 'text' : 'password'}
                    autoComplete="new-password"
                    maxLength={128}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 znaków"
                    className="w-full rounded-xl border border-[#2d3548] bg-[#0e1118] px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-[#ffe600] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                    tabIndex={-1}
                    aria-label={showNew ? 'Ukryj nowe hasło' : 'Pokaż nowe hasło'}
                  >
                    {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {newPassword.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#222836]">
                      <div
                        className={`h-full transition-all duration-200 ${strength.color}`}
                        style={{ width: `${strength.pct}%` }}
                      />
                    </div>
                    <p className="text-[11px] font-medium text-slate-400">{strength.label}</p>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="cp-confirm"
                  className="mb-1.5 block text-xs font-bold text-slate-300"
                >
                  Powtórz nowe hasło
                </label>
                <input
                  id="cp-confirm"
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Wpisz nowe hasło jeszcze raz"
                  className={`w-full rounded-xl border bg-[#0e1118] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                    mismatch
                      ? 'border-[#ff3d1f] focus:border-[#ff3d1f]'
                      : 'border-[#2d3548] focus:border-[#ffe600]'
                  }`}
                />
                {mismatch && (
                  <p className="mt-1 text-[11px] font-semibold text-[#ff6b52]">
                    Hasła nie są identyczne.
                  </p>
                )}
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-[#ff3d1f]/45 bg-[#ff3d1f]/12 px-3.5 py-2.5 text-xs font-semibold text-[#ff8b77]">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <p className="rounded-xl border border-[#232a3a] bg-[#0f131b] px-3 py-2 text-[11px] leading-relaxed text-slate-400">
                Hasło zapisuje się zaszyfrowane (<code className="text-slate-300">scrypt</code>) w bazie i wylogowuje inne urządzenia. Jakbyś je kiedyś zapomniał, zmień <code className="text-slate-300">STUDIO_PASSWORD</code> w ustawieniach Vercel i zrób redeploy.
              </p>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="rounded-xl border border-[#2a3142] px-4 py-2 text-xs font-bold text-slate-300 hover:bg-[#1f2533] transition cursor-pointer disabled:opacity-50"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={saving || mismatch || !currentPassword || newPassword.length < 8}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffe600] px-4 py-2 text-xs font-black text-[#0e1014] hover:bg-[#ffed4a] disabled:opacity-50 transition cursor-pointer"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {saving ? 'Zapisywanie...' : 'Zapisz nowe hasło'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
