import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import './index.css';
import * as api from './services/api';
import * as store from './services/store';

// Development only: lets the end-to-end tests reach the same api and store the app uses. Not in production builds.
if (import.meta.env.DEV) (window as unknown as { __tallyx: unknown }).__tallyx = { api, store };

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || undefined}>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
