import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { router } from './app/router';
import { removePrerenderedHead } from './lib/seo';
import './index.css';

// Administration : ses pages posent leurs propres titres ; les balises pré-rendues du site public
// ne doivent pas leur passer devant.
if (window.location.pathname.startsWith('/admin')) removePrerenderedHead();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
