import React from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/theme.css';
import { ContestsApp } from './ContestsApp';

const themeParam = new URLSearchParams(window.location.search).get('theme');
if (themeParam === 'amoled' || themeParam === 'light') {
  document.documentElement.setAttribute('data-theme', themeParam);
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ContestsApp />
  </React.StrictMode>
);
