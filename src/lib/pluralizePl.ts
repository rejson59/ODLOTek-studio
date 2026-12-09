/**
 * Poprawna odmiana polskich rzeczowników po liczbie.
 *
 * Polski ma trzy formy mnogie zależne od końcówki liczby:
 *   1        → „historia”
 *   2–4      → „historie”   (ale 12–14 → „historii”)
 *   5+ i 0   → „historii”
 *
 * Wcześniej w UI było `n === 1 ? 'historia' : n < 5 ? 'historie' : 'historię'`,
 * co dawało „22 historie”, „112 historie” i „0 historię”.
 */

interface PluralForms {
  /** formy dla 1, 2–4, 5+ (mianownik liczby pojedynczej / mnogiej / dopełniacz) */
  one: string;
  few: string;
  many: string;
}

/**
 * Zwraca właściwą formę rzeczownika dla podanej liczby.
 *
 * @example pluralizePl(1, { one: 'historia', few: 'historie', many: 'historii' }) // 'historia'
 * @example pluralizePl(3, …)   // 'historie'
 * @example pluralizePl(22, …)  // 'historie'
 * @example pluralizePl(25, …)  // 'historii'
 * @example pluralizePl(0, …)   // 'historii'
 */
export function pluralizePl(count: number, forms: PluralForms): string {
  const n = Math.abs(Math.trunc(Number.isFinite(count) ? count : 0));

  // 12–14 to wyjątek: mimo końcówki 2–4 biorą formę „many”
  // („dwanaście historii”, nie „dwanaście historie”).
  const lastTwo = n % 100;
  if (lastTwo >= 12 && lastTwo <= 14) return forms.many;

  const last = n % 10;
  if (last === 1) return forms.one; // 1, 21, 101, 1021…
  if (last >= 2 && last <= 4) return forms.few; // 2–4, 22–24, 102–104…
  return forms.many; // 0, 5–9, 11, 15+…
}

/** Skrót dla najczęstszych przypadków w UI. */
export const PLURAL = {
  historia: { one: 'historia', few: 'historie', many: 'historii' },
  odcinek: { one: 'odcinek', few: 'odcinki', many: 'odcinków' },
  scena: { one: 'scena', few: 'sceny', many: 'scen' },
  nagranie: { one: 'nagranie', few: 'nagrania', many: 'nagrań' },
  part: { one: 'part', few: 'party', many: 'partów' },
  wpis: { one: 'wpis', few: 'wpisy', many: 'wpisów' },
  film: { one: 'film', few: 'filmy', many: 'filmów' },
  postać: { one: 'postać', few: 'postacie', many: 'postaci' },
} as const;

/**
 * Łączy liczbę z rzeczownikiem: `22 historie`, `25 historii`, `1 odcinek`.
 * Wstawia niełamliwą spację, żeby liczba nie zostawała na końcu wiersza.
 */
export function withCountPl(count: number, forms: PluralForms): string {
  return `${count}\u00a0${pluralizePl(count, forms)}`;
}
