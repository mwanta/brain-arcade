import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import Layout from './components/Layout.jsx';
import RequireLogin from './components/RequireLogin.jsx';
import { CurrentPlayerProvider } from './context/CurrentPlayerContext.jsx';
import { TEST_HOOKS } from './games/missing-piece/devHooks.js';
import LoginPage from './pages/LoginPage.jsx';
import DriftGamePage from './pages/DriftGamePage.jsx';
import MissingPiecePage from './pages/MissingPiecePage.jsx';
import PlayerStatsPage from './pages/PlayerStatsPage.jsx';
import QuickMatchPage from './pages/QuickMatchPage.jsx';
import './styles.css';

// Test-hook builds only: a page of generated Missing Piece puzzles for the harness. A production
// build drops it, chunk and all.
const PuzzleGallery = TEST_HOOKS
  ? lazy(() => import('./games/missing-piece/PuzzleGallery.jsx'))
  : null;

// Gameplay and stats use the logged-in player held by CurrentPlayerProvider.
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <CurrentPlayerProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/games/quick-match"
              element={
                <RequireLogin>{(playerId) => <QuickMatchPage playerId={playerId} />}</RequireLogin>
              }
            />
            <Route
              path="/stats"
              element={
                <RequireLogin>{(playerId) => <PlayerStatsPage playerId={playerId} />}</RequireLogin>
              }
            />
            <Route
              path="/drift/*"
              element={
                <RequireLogin>{(playerId) => <DriftGamePage playerId={playerId} />}</RequireLogin>
              }
            />
            <Route
              path="/missing-piece/*"
              element={
                <RequireLogin>
                  {(playerId) => <MissingPiecePage playerId={playerId} />}
                </RequireLogin>
              }
            />
            {PuzzleGallery && (
              <Route
                path="/dev/missing-piece-gallery"
                element={
                  <Suspense fallback={<p>Loading gallery…</p>}>
                    <PuzzleGallery />
                  </Suspense>
                }
              />
            )}
            <Route path="*" element={<Navigate to="/stats" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </CurrentPlayerProvider>
  </React.StrictMode>
);
