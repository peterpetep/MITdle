import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/space-mono/400.css';
import '@fontsource/space-mono/700.css';
import '../styles/index.css';
import UnlimitedApp from './UnlimitedApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UnlimitedApp />
  </StrictMode>,
);
