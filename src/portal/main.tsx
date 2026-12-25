import React from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/theme.css';
import { PortalApp } from './PortalApp';

const params = new URLSearchParams(window.location.search);
const initialTheme = params.get('theme');
if (initialTheme === 'amoled' || initialTheme === 'light') {
  document.documentElement.setAttribute('data-theme', initialTheme);
}

const el = document.getElementById('root');
if (el) {
  createRoot(el).render(
    <React.StrictMode>
      <PortalApp />
    </React.StrictMode>
  );
}
