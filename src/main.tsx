import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// 鎖定整頁瀏覽器雙指縮放（特別針對 iOS Safari / Chrome WKWebView），
// 僅允許 K 線圖表內部的原生雙指縮放與左右上下拖曳。
if (typeof document !== 'undefined') {
  const preventPageGesture = (e: Event) => {
    e.preventDefault();
  };
  document.addEventListener('gesturestart', preventPageGesture, { passive: false });
  document.addEventListener('gesturechange', preventPageGesture, { passive: false });
  document.addEventListener('gestureend', preventPageGesture, { passive: false });

  document.addEventListener(
    'touchmove',
    (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false }
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
