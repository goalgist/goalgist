import React from 'react';
import ReactDOM from 'react-dom/client';

import App from './App.tsx';
import { applyTheme } from '@/lib/theme';

import './style.css';

// Apply the saved Light or Dark choice before the first render.
applyTheme();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
