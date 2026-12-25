import React from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/theme.css';
import { ContestsApp } from './ContestsApp';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ContestsApp />
  </React.StrictMode>
);
