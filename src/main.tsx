import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './index.css';
import './ui/theme';
import { Layout } from './pages/Layout';
import { Archive } from './pages/Archive';
import { NewDay } from './pages/NewDay';
import { Day } from './pages/Day';
import { Lab } from './pages/Lab';
import { Pro } from './pages/Pro';
import { Reel } from './pages/Reel';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        {/* dev-only guided demo tour for screen recording */}
        {import.meta.env.DEV && <Route path="/reel" element={<Reel />} />}
        <Route element={<Layout />}>
          <Route path="/" element={<NewDay />} />
          <Route path="/archive" element={<Archive />} />
          <Route path="/new" element={<Navigate to="/" replace />} />
          <Route path="/day/:id" element={<Day />} />
          <Route path="/lab" element={<Lab />} />
          <Route path="/pro" element={<Pro />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
