import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import { Layout } from './pages/Layout';
import { Archive } from './pages/Archive';
import { NewDay } from './pages/NewDay';
import { Day } from './pages/Day';
import { Lab } from './pages/Lab';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Archive />} />
          <Route path="/new" element={<NewDay />} />
          <Route path="/day/:id" element={<Day />} />
          <Route path="/lab" element={<Lab />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
