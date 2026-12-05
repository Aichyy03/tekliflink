import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource-variable/source-serif-4';
import './index.css';
import App from './App.jsx';
import { supabaseConfigured } from './lib/supabase.js';

function MissingConfig() {
  return (
    <div className="mx-auto max-w-lg px-6 py-20">
      <h1 className="text-xl font-semibold">Supabase bağlantısı yapılandırılmamış</h1>
      <p className="mt-3 text-sm leading-relaxed text-ink-soft">
        <code>VITE_SUPABASE_URL</code> ve <code>VITE_SUPABASE_ANON_KEY</code> ortam değişkenlerini tanımlayın. Yerelde{' '}
        <code>.env</code> dosyasına, Vercel’de Project Settings &gt; Environment Variables bölümüne ekleyip yeniden derleyin.
      </p>
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {supabaseConfigured ? (
      <BrowserRouter>
        <App />
      </BrowserRouter>
    ) : (
      <MissingConfig />
    )}
  </StrictMode>,
);
