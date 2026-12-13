import React from 'react';
import { createRoot } from 'react-dom/client';
import 'glisse';
import './styles.css';
import App from './App.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
window.__nx_mounted = true;   // stale-HTML self-heal check in index.html

