import React from 'react';
import { createRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import '../styles/theme.css';
import { App } from './App';

const themeParam = new URLSearchParams(window.location.search).get('theme');
if (themeParam === 'amoled' || themeParam === 'light') {
  document.documentElement.setAttribute('data-theme', themeParam);
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
