import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
  const ua = navigator.userAgent || '';
  const isIosInAppBrowser =
    /iPhone|iPad|iPod/i.test(ua) &&
    /Instagram|FBAN|FBAV|FBIOS|FB_IAB|TikTok|BytedanceWebview|Musical_ly|Line\//i.test(
      ua
    );

  if (isIosInAppBrowser) {
    let lockedWidth = window.innerWidth;
    const applyLockedIosInAppViewport = () => {
      const screenH = Math.max(window.screen?.height || 0, window.innerHeight);
      const svhPx = Math.max(window.innerHeight, Math.round(screenH * 0.7));
      const lvhPx = Math.max(svhPx, Math.round(screenH * 0.92));
      const root = document.documentElement;
      root.style.setProperty('--samo-iab-svh', `${(svhPx / 100).toFixed(3)}px`);
      root.style.setProperty('--samo-iab-lvh', `${(lvhPx / 100).toFixed(3)}px`);
      root.classList.add('samo-ios-iab');
    };

    applyLockedIosInAppViewport();
    window.addEventListener(
      'resize',
      () => {
        if (Math.abs(window.innerWidth - lockedWidth) > 10) {
          lockedWidth = window.innerWidth;
          applyLockedIosInAppViewport();
        }
      },
      { passive: true }
    );
  }
}

createRoot(document.getElementById('root')!).render(<App />);
