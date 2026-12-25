import React from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/theme.css';
import { ProblemsetApp } from './ProblemsetApp';

const themeParam = new URLSearchParams(window.location.search).get('theme');
if (themeParam === 'amoled' || themeParam === 'light') {
  document.documentElement.setAttribute('data-theme', themeParam);
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ProblemsetApp />
  </React.StrictMode>
);
