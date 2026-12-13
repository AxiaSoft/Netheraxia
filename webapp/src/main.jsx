import React from 'react';
import { createRoot } from 'react-dom/client';
import 'glisse';
import './styles.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(<App />);
window.__nx_mounted = true;   // stale-HTML self-heal check in index.html
