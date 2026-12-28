import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

const SW_RELOAD_GUARD_KEY = 'amigodex_sw_reload_ts';
const SW_RELOAD_COOLDOWN_MS = 10_000;
const SW_UPDATE_INTERVAL_MS = 30 * 60 * 1000;

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let isReloading = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || isReloading) return;

    try {
      const lastReload = Number(sessionStorage.getItem(SW_RELOAD_GUARD_KEY) ?? '0');
      if (Date.now() - lastReload < SW_RELOAD_COOLDOWN_MS) return;
      sessionStorage.setItem(SW_RELOAD_GUARD_KEY, String(Date.now()));
    } catch {
      // sessionStorage pode estar indisponível em contextos restritos; mantém guarda em memória.
    }

    isReloading = true;
    window.location.reload();
  });

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;

      const checkForUpdate = () => {
        registration.update().catch(() => {
          // Ignora falhas transitórias de rede ao verificar nova versão do SW.
        });
      };

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkForUpdate();
        }
      });

      window.setInterval(checkForUpdate, SW_UPDATE_INTERVAL_MS);
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
