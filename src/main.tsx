import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/playfair-display/wght.css';
import '@fontsource-variable/playfair-display/wght-italic.css';
import '@fontsource-variable/source-serif-4/opsz.css';
import '@fontsource-variable/source-serif-4/opsz-italic.css';
import App from './App.tsx';
import './index.css';
import { startSync } from './state/sync';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Installierbare App: offline nutzbar (nur im Build) und Speicher vor dem automatischen Aufräumen schützen
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'));
}
void navigator.storage?.persist?.();
// Gemeinsamer Stand mit dem zweiten Handy (nur wenn unter „Daten“ eingerichtet)
startSync();
