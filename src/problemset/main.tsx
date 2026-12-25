import React from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/theme.css';
import { ProblemsetApp } from './ProblemsetApp';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ProblemsetApp />
  </React.StrictMode>
);
