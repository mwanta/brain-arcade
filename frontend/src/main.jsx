import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import Layout from './components/Layout.jsx';
import RequireLogin from './components/RequireLogin.jsx';
import { CurrentPlayerProvider } from './context/CurrentPlayerContext.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DriftGamePage from './pages/DriftGamePage.jsx';
import FlexibilityPage from './pages/FlexibilityPage.jsx';
import LookalikesPage from './pages/LookalikesPage.jsx';
import PlayerStatsPage from './pages/PlayerStatsPage.jsx';
import QuickMatchPage from './pages/QuickMatchPage.jsx';
import MatrixPage from './pages/MatrixPage.jsx';
import SignalLightsPage from './pages/SignalLightsPage.jsx';
import './styles.css';

// Dev server only: generated Lookalikes creatures and their lookalikes, for checking the art. A
// production build drops it, chunk and all.
const CreatureGallery = import.meta.env.DEV
  ? lazy(() => import('./games/lookalikes/CreatureGallery.jsx'))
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
              path="/games/matrix/*"
              element={
                <RequireLogin>{(playerId) => <MatrixPage playerId={playerId} />}</RequireLogin>
              }
            />
            <Route
              path="/games/signal-lights"
              element={
                <RequireLogin>
                  {(playerId) => <SignalLightsPage playerId={playerId} />}
                </RequireLogin>
              }
            />
            <Route
              path="/games/flexibility"
              element={
                <RequireLogin>{(playerId) => <FlexibilityPage playerId={playerId} />}</RequireLogin>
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
              path="/lookalikes/*"
              element={
                <RequireLogin>{(playerId) => <LookalikesPage playerId={playerId} />}</RequireLogin>
              }
            />
            {CreatureGallery && (
              <Route
                path="/dev/lookalikes-gallery"
                element={
                  <Suspense fallback={<p>Loading the creature gallery…</p>}>
                    <CreatureGallery />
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
