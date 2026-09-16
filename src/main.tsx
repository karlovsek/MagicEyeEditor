import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { useStore } from './app/store';
import { dbWorker, depthWorker } from './app/lib/workers';
import './app/index.css';

if (import.meta.env.DEV) {
  // Handy for poking at state from the DevTools console during development.
  Object.assign(window, { __store: useStore, __db: dbWorker(), __ml: depthWorker });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
