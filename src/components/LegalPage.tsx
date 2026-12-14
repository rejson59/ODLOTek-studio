import React, { useEffect } from 'react';
import { ArrowLeft, FileCheck2, LockKeyhole, ShieldCheck, Sparkles } from 'lucide-react';

type LegalPageKind = 'privacy' | 'terms';

interface LegalPageProps {
  kind: LegalPageKind;
}

const UpdatedStamp: React.FC = () => (
  <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#0e1014] bg-[#f4efe1] px-3 py-1 text-[10px] font-black uppercase tracking-wide text-[#0e1014] shadow-[2px_2px_0_#0e1014]">
    <Sparkles className="h-3.5 w-3.5 text-[#ff3d1f]" />
    Aktualne: 9 grudnia 2026
  </span>
);

const LegalCard: React.FC<{ no: string; title: string; children: React.ReactNode }> = ({ no, title, children }) => (
  <section className="relative overflow-hidden rounded-2xl border-2 border-[#30394c] bg-[#181d27] p-5 sm:p-6 shadow-[4px_4px_0_#08090c]">
    <span className="absolute -right-2 -top-6 text-8xl font-black leading-none text-white/[0.035]">{no}</span>
    <div className="relative">
      <span className="inline-flex rounded-lg bg-[#00d8ff] px-2 py-0.5 font-mono text-[10px] font-black text-[#0e1014]">{no}</span>
      <h2 className="mt-2 text-lg font-black text-white" style={{ fontFamily: 'var(--font-display)' }}>{title}</h2>
      <div className="mt-2 text-sm leading-relaxed text-slate-300">{children}</div>
    </div>
  </section>
);

export const LegalPage: React.FC<LegalPageProps> = ({ kind }) => {
  const isPrivacy = kind === 'privacy';

  useEffect(() => {
    document.title = isPrivacy ? 'ODLOTek — Polityka prywatności' : 'ODLOTek — Warunki korzystania';
  }, [isPrivacy]);

  const heading = isPrivacy ? 'Polityka prywatności' : 'Warunki korzystania';
  const eyebrow = isPrivacy ? 'PRYWATNOŚĆ' : 'ZASADY';
  const Icon = isPrivacy ? ShieldCheck : FileCheck2;

  return (
    <div className="min-h-screen bg-[#121417] text-[#f4f5f7] bg-odlot-dots">
      <header className="border-b-[3px] border-[#0e1014] bg-[#121417]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <a href="/" className="group flex items-center gap-2.5">
            <img src="/branding/odlotek-logo.png" alt="ODLOTek" className="h-9 w-auto object-contain" />
          </a>
          <a href="/" className="comic-btn inline-flex items-center gap-1.5 rounded-xl bg-[#ffe600] px-3 py-2 text-xs font-black text-[#0e1014]">
            <ArrowLeft className="h-3.5 w-3.5" />
            Wróć
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-16">
        <section className="relative overflow-hidden rounded-[2rem] border-[3px] border-[#0e1014] bg-[#ffe600] p-6 text-[#0e1014] shadow-[7px_7px_0_#0e1014] sm:p-9 bg-odlot-dots-dark">
          <div className="pointer-events-none absolute -right-8 -bottom-10 opacity-15"><Icon className="h-52 w-52" /></div>
          <div className="relative">
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#0e1014] bg-[#121417] px-2.5 py-0.5 text-xs font-black tracking-wide text-[#ffe600]">
              <Icon className="h-3.5 w-3.5" />
              {eyebrow}
            </span>
            <h1 className="mt-3 text-3xl font-black sm:text-5xl" style={{ fontFamily: 'var(--font-display)' }}>{heading}</h1>
            <p className="mt-2 max-w-xl text-sm font-bold leading-relaxed text-[#1f2430] sm:text-base">
              Krótko i po ludzku — dla strony ODLOTek oraz prywatnego narzędzia twórcy do obsługi własnych kanałów.
            </p>
            <div className="mt-4"><UpdatedStamp /></div>
          </div>
        </section>

        {isPrivacy ? (
          <div className="mt-8 grid gap-4">
            <LegalCard no="01" title="Co może trafić do systemu?">
              Dane konta połączonego przez oficjalne logowanie platformy (np. identyfikator, nazwa profilu i podstawowe statystyki) oraz pliki, które właściciel sam wybierze do wysłania.
            </LegalCard>
            <LegalCard no="02" title="Po co to jest?">
              Tylko do działania prywatnego panelu ODLOTek: odczytu statystyk, przygotowania opisów oraz wysłania filmu na konto właściciela po jego wyraźnym kliknięciu.
            </LegalCard>
            <LegalCard no="03" title="Tokeny i bezpieczeństwo">
              Tokeny dostępu są szyfrowane po stronie serwera algorytmem AES-256-GCM. Nie są zwracane do przeglądarki, sprzedawane ani używane do reklam. Film nie publikuje się sam.
            </LegalCard>
            <LegalCard no="05" title="Wysłane historie">
              Publiczna lista może pokazywać tytuł i status zgłoszenia. Treść historii i podpis nie pojawiają się w tej tabeli. Historia może zostać wykorzystana w filmie zgodnie ze zgodą autora. Aby ograniczyć spam, system zapisuje skrót adresu IP i ogranicza liczbę zgłoszeń z danego połączenia.
            </LegalCard>
            <LegalCard no="04" title="Kontrola należy do właściciela">
              Konto można odłączyć w panelu. Dane połączenia i pliki można usunąć z kolejki. ODLOTek nie udostępnia danych osobom trzecim poza usługą potrzebną do wykonania wybranej przez właściciela akcji.
            </LegalCard>
          </div>
        ) : (
          <div className="mt-8 grid gap-4">
            <LegalCard no="01" title="Do czego służy ODLOTek?">
              To prywatne narzędzie twórcy kanału do robienia i obsługi własnych animacji, opisów oraz szkiców wrzutek na własne profile społecznościowe.
            </LegalCard>
            <LegalCard no="02" title="Publikacja zawsze wymaga decyzji">
              Odlotek nie publikuje automatycznie. Właściciel wybiera materiał, widoczność i akcję. YouTube domyślnie dostaje film prywatny, a TikTok — szkic do sprawdzenia.
            </LegalCard>
            <LegalCard no="03" title="Treści">
              Właściciel odpowiada za materiały i prawa do nich. Historie wysłane przez formularz mogą zostać lekko przerobione pod animację wyłącznie zgodnie z zaznaczoną zgodą autora.
            </LegalCard>
            <LegalCard no="04" title="Niezależność platform">
              ODLOTek nie jest powiązany ani wspierany przez TikTok, Google, YouTube, Instagram ani Meta. Ich zasady korzystania obowiązują osobno.
            </LegalCard>
          </div>
        )}

        <div className="mt-8 flex items-center justify-center gap-2 text-center text-xs font-semibold text-slate-500">
          <LockKeyhole className="h-3.5 w-3.5 text-[#00d8ff]" />
          ODLOTek • proste animacje, pełna kontrola twórcy
        </div>
      </main>
    </div>
  );
};
