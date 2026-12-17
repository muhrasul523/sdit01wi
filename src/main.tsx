import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Auto-register PWA service worker safely without throwing in unsupported contexts
try {
  registerSW({
    immediate: true,
    onOfflineReady() {
      console.info('BTHQ Smart Grade siap digunakan secara offline.');
    },
  });
} catch (err) {
  console.warn('PWA service worker registration skipped:', err);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
