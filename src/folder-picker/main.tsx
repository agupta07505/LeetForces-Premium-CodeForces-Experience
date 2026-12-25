import React from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/theme.css';
import { FolderPicker } from './FolderPicker';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <FolderPicker />
  </React.StrictMode>
);
