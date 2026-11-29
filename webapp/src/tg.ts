// Telegram WebApp SDK (https://telegram.org/js/telegram-web-app.js) — index.html'da yuklanadi
type Haptic = {
  selectionChanged: () => void;
  impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
};
type BackButton = { show: () => void; hide: () => void; onClick: (cb: () => void) => void; offClick: (cb: () => void) => void };
export type TelegramWebApp = {
  initData: string;
  ready: () => void;
  expand: () => void;
  close: () => void;
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  HapticFeedback?: Haptic;
  BackButton?: BackButton;
};

declare global {
  interface Window { Telegram?: { WebApp?: TelegramWebApp } }
}

export const tg: TelegramWebApp | undefined = window.Telegram?.WebApp;
export const inTelegram = !!tg?.initData;

export function initTelegram() {
  if (!tg) return;
  tg.ready();
  tg.expand();
  try { tg.setHeaderColor?.('#7C3AED'); tg.setBackgroundColor?.('#4C1D95'); } catch { /* eski klientlar */ }
}

export const haptic = {
  selection: () => { try { tg?.HapticFeedback?.selectionChanged(); } catch { /* yo'q */ } },
  light: () => { try { tg?.HapticFeedback?.impactOccurred('light'); } catch { /* yo'q */ } },
};
