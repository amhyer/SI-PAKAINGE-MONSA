import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import './index.css';
import { initializeFirestoreOfflinePersistence } from './firebase';
import { precacheActiveBundleAssets } from './utils/offlineStorage';

// Enable Firestore IndexedDB offline persistence at the main web entry point
initializeFirestoreOfflinePersistence();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((reg) => {
        if (reg.active) {
          precacheActiveBundleAssets(reg);
        }
        return navigator.serviceWorker.ready;
      })
      .then((readyReg) => {
        if (readyReg) {
          precacheActiveBundleAssets(readyReg);
        }
      })
      .catch(() => null);
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
