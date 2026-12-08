import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { formatDistanceToNow } from 'date-fns';
import { ja as dateFnsJa } from 'date-fns/locale';
import { en } from './locales/en';
import { ja } from './locales/ja';

export const STORAGE_KEY = 'itsm-lang';

export type AppLanguage = 'en' | 'ja';

function readStoredLanguage(): AppLanguage {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'en' || raw === 'ja') return raw;
  } catch {
    // Storage unavailable — fall back to browser language.
  }
  return navigator.language?.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

const initialLanguage = readStoredLanguage();

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ja: { translation: ja },
  },
  lng: initialLanguage,
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React already escapes
});

// `index.html` ships `lang="en"` and `setLanguage` is the only other writer, so
// a stored JA choice used to leave the document claiming to be English — screen
// readers would then pronounce Japanese with an English voice. Mirror the
// resolved language here, not just on an explicit switch.
document.documentElement.lang = i18n.language ?? initialLanguage;

i18n.on('languageChanged', (lang) => {
  document.documentElement.lang = lang;
});

/** Locale-aware relative time (e.g. "2 days ago" / "2日前"). */
export function formatRelativeTime(date: Date): string {
  return formatDistanceToNow(date, {
    addSuffix: true,
    locale: i18n.language === 'ja' ? dateFnsJa : undefined,
  });
}

/** Switch language, persist the choice, and update <html lang>. */
export function setLanguage(lang: AppLanguage) {
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Non-fatal: language simply won't persist.
  }
  document.documentElement.lang = lang;
  void i18n.changeLanguage(lang);
}

export default i18n;