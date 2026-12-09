import React, { useEffect, useState } from 'react';
import { BellRing, CalendarClock, Check, ExternalLink, Sparkles, X } from 'lucide-react';
import {
  formatLocalDateIso,
  getDaysUntilTikTokRename,
  getSocials,
  TIKTOK_RENAME_DATE_ISO,
  TIKTOK_SUGGESTED_HANDLE,
} from '../data/socials';
import type { BrandingConfig } from '../types/studio';

interface TikTokRenameReminderProps {
  branding: BrandingConfig;
  onOpenBranding: () => void;
}

const STORAGE_KEY = 'odlotek_v1_tiktok_rename_reminder';

interface ReminderState {
  done?: boolean;
  /** Hidden strictly until this YYYY-MM-DD local date (inclusive — re-appears automatically ON that day!) */
  snoozeUntil?: string;
}

function loadReminderState(): ReminderState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as ReminderState;
  } catch {
    return {};
  }
}

function saveReminderState(next: ReminderState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {}
}

export const TikTokRenameReminder: React.FC<TikTokRenameReminderProps> = ({
  branding,
  onOpenBranding,
}) => {
  const [state, setState] = useState<ReminderState>(loadReminderState);
  const [now, setNow] = useState<Date>(() => new Date());

  // Re-check calendar date once per hour so an open tab flips right at midnight on Dec 12!
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);

  const socials = getSocials(branding);
  // If user already renamed TikTok handle in Branding or clicked "Zmienione", stay hidden!
  if (!socials.isTempTikTok || state.done) return null;

  const todayIso = formatLocalDateIso(now);
  if (state.snoozeUntil && todayIso < state.snoozeUntil) return null;

  const daysLeft = getDaysUntilTikTokRename(now);
  const isDue = daysLeft <= 0;

  const handleSnoozeUntilDate = () => {
    const next: ReminderState = { snoozeUntil: TIKTOK_RENAME_DATE_ISO };
    saveReminderState(next);
    setState(next);
  };

  const handleSnoozeTomorrow = () => {
    const tmr = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const next: ReminderState = { snoozeUntil: formatLocalDateIso(tmr) };
    saveReminderState(next);
    setState(next);
  };

  const handleMarkDone = () => {
    const next: ReminderState = { done: true };
    saveReminderState(next);
    setState(next);
  };

  if (isDue) {
    return (
      <div className="shrink-0 border-b border-[#ffe600]/45 bg-gradient-to-r from-[#ffe600]/20 via-[#00d8ff]/15 to-[#ff3d1f]/20 px-3 py-1.5 text-xs text-white">
        <div className="mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#ffe600] text-[#0e1014]">
              <BellRing className="h-3.5 w-3.5 animate-pulse" />
            </span>
            <span className="font-bold text-[#ffe600]">
              {daysLeft === 0 ? 'Dziś 12 grudnia!' : 'Przypomnienie (od 12.12):'}
            </span>
            <span className="text-slate-100 truncate sm:whitespace-normal">
              Możesz już zmienić nick na TikToku z{' '}
              <strong className="font-mono text-white">{socials.tiktok.handle}</strong> na{' '}
              <strong className="font-mono text-[#00d8ff]">{TIKTOK_SUGGESTED_HANDLE}</strong>!
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={socials.tiktok.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md bg-[#ffe600] px-2.5 py-1 text-[11px] font-black text-[#0e1014] hover:bg-[#ffed4a] transition"
            >
              Otwórz TikTok
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={onOpenBranding}
              className="inline-flex items-center gap-1 rounded-md border border-[#00d8ff]/45 bg-[#00d8ff]/15 px-2 py-1 text-[11px] font-bold text-[#7cecff] hover:bg-[#00d8ff]/25 transition cursor-pointer"
            >
              <Sparkles className="h-3 w-3" />
              Zaktualizuj w Brandingu
            </button>
            <button
              type="button"
              onClick={handleSnoozeTomorrow}
              className="rounded-md border border-[#2d3548] bg-[#161a24] px-2 py-1 text-[10.5px] font-semibold text-slate-300 hover:text-white transition cursor-pointer"
            >
              Jutro
            </button>
            <button
              type="button"
              onClick={handleMarkDone}
              className="inline-flex items-center gap-0.5 rounded-md border border-emerald-500/45 bg-emerald-500/15 px-2 py-1 text-[10.5px] font-bold text-emerald-300 hover:bg-emerald-500/25 transition cursor-pointer"
              title="Oznacz jako zmienione"
            >
              <Check className="h-3 w-3" />
              Zmienione
            </button>
          </div>
        </div>
      </div>
    );
  }

  const dayWord = daysLeft === 1 ? 'dzień' : 'dni';

  return (
    <div className="studio-reminder shrink-0 border-b border-[#252b38] bg-[#141923] px-3 py-1 text-[11px] text-slate-300">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-[#00d8ff]" />
          <span className="truncate sm:whitespace-normal">
            Przypomnienie TikTok: za{' '}
            <strong className="text-[#ffe600]">
              {daysLeft} {dayWord}
            </strong>{' '}
            (12 grudnia) zmienisz nick{' '}
            <span className="font-mono text-white">{socials.tiktok.handle}</span> →{' '}
            <span className="font-mono text-[#00d8ff]">{TIKTOK_SUGGESTED_HANDLE}</span>
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSnoozeUntilDate}
            className="rounded-md border border-[#2d3548] bg-[#1c2230] px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:border-[#ffe600]/50 hover:text-[#ffe600] transition cursor-pointer"
            title="Ukryj teraz i pokaż automatycznie 12 grudnia"
          >
            Przypomnij 12.12
          </button>
          <button
            type="button"
            onClick={handleMarkDone}
            className="rounded p-0.5 text-slate-500 hover:text-slate-200 transition cursor-pointer"
            title="Zamknij na stałe"
            aria-label="Zamknij przypomnienie"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
