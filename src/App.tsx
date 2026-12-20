import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { AppProvider } from './context/AppStore';
import { Layout } from './components/Layout';
import { PageLoadingSkeleton } from './components/PageLoadingSkeleton';
import { SEOManager } from './components/SEOManager';
import { PrivateRoute } from './components/PrivateRoute';
import { AdminRoute } from './components/AdminRoute';
import { MaintenanceGate } from './components/MaintenanceGate';
import { AnnouncementBanner } from './components/AnnouncementBanner';
import { AnalyticsRouteTracker } from './components/AnalyticsRouteTracker';
import { AnalyticsConsent } from './components/AnalyticsConsent';
import { AnimeErrorCard } from './components/AnimeErrorCard';
import { useAppTranslation } from './hooks/useAppTranslation';

// Route-level code splitting using React.lazy for optimized bundle loading
const Home = lazy(() => import('./pages/Home').then(m => ({ default: m.Home })));
const Discover = lazy(() => import('./pages/Discover').then(m => ({ default: m.Discover })));
const Expeditions = lazy(() => import('./pages/Expeditions').then((m) => ({ default: m.Expeditions })));
const MyList = lazy(() => import('./pages/MyList').then(m => ({ default: m.MyList })));
const Profile = lazy(() => import('./pages/Profile').then(m => ({ default: m.Profile })));
const AnimeDetail = lazy(() => import('./pages/AnimeDetail').then(m => ({ default: m.AnimeDetail })));
const MediaDetail = lazy(() => import('./pages/MediaDetail').then(m => ({ default: m.MediaDetail })));
const ListsPage = lazy(() => import('./pages/Lists').then(m => ({ default: m.ListsPage })));
const OnlinePage = lazy(() => import('./pages/OnlinePage').then(m => ({ default: m.OnlinePage })));
const AiringCalendar = lazy(() => import('./pages/AiringCalendar').then(m => ({ default: m.AiringCalendar })));
const AnimeGridMaker = lazy(() => import('./pages/AnimeGridMaker').then(m => ({ default: m.AnimeGridMaker })));
const MusicQuiz = lazy(() => import('./pages/MusicQuiz').then(m => ({ default: m.MusicQuiz })));
const VoiceDuel = lazy(() => import('./pages/VoiceDuel').then(m => ({ default: m.VoiceDuel })));
const TextAdventure = lazy(() => import('./pages/TextAdventure').then(m => ({ default: m.TextAdventure })));
const WatchParty = lazy(() => import('./pages/WatchParty').then(m => ({ default: m.WatchParty })));
const WeeklyChallengePage = lazy(() => import('./pages/WeeklyChallengePage').then(m => ({ default: m.WeeklyChallengePage })));
const AniSyncDle = lazy(() => import('./pages/AniSyncDle').then(m => ({ default: m.AniSyncDle })));
const Arcade = lazy(() => import('./pages/Arcade').then(m => ({ default: m.Arcade })));
const AnimeLifeSim = lazy(() => import('./pages/AnimeLifeSim').then(m => ({ default: m.AnimeLifeSim })));
const FanLore = lazy(() => import('./pages/FanLore').then(m => ({ default: m.FanLore })));
const Confessions = lazy(() => import('./pages/Confessions').then(m => ({ default: m.Confessions })));
const IconicScenes = lazy(() => import('./pages/IconicScenes').then(m => ({ default: m.IconicScenes })));
const AdminPage = lazy(() => import('./pages/admin/AdminPage').then(m => ({ default: m.AdminPage })));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const LegalPage = lazy(() => import('./pages/Legal').then(m => ({ default: m.LegalPage })));

const NotFoundPage = () => {
  const navigate = useNavigate();
  const { t } = useAppTranslation();
  return (
    <div className="max-w-2xl mx-auto my-12">
      <AnimeErrorCard
        code="NOT_FOUND"
        title={t('err_404_title')}
        message={t('err_404_msg')}
        onUseFallback={() => navigate('/discover')}
      />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <SEOManager />
        <AnalyticsRouteTracker />
        <MaintenanceGate>
          <AnnouncementBanner />
          <AnalyticsConsent />
          <Suspense fallback={<PageLoadingSkeleton />}>
            <Routes>
              <Route path="/" element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="challenge" element={<WeeklyChallengePage />} />
              <Route path="polls" element={<Navigate to="/challenge" replace />} />
              <Route path="dle" element={<AniSyncDle />} />
              <Route path="anisyncdle" element={<Navigate to="/dle" replace />} />
              <Route path="music-quiz" element={<MusicQuiz />} />
<Route path="voice-duel" element={<VoiceDuel />} />
              <Route path="arcade" element={<Arcade />} />
              <Route path="text-adventure" element={<TextAdventure />} />
              <Route path="anime-life-sim" element={<AnimeLifeSim />} />
              <Route path="calendar" element={<AiringCalendar />} />
              <Route path="discover" element={<Discover />} />
              <Route path="expeditions" element={<Expeditions />} />
              <Route path="lore" element={<FanLore />} />
              <Route path="scenes" element={<IconicScenes />} />
              <Route path="lists" element={<ListsPage />} />
              <Route path="online" element={<OnlinePage />} />
              <Route path="confessions" element={<Confessions />} />
              <Route path="anime/:id" element={<AnimeDetail />} />
              <Route path="media/:id" element={<MediaDetail />} />
              <Route path="privacy" element={<LegalPage kind="privacy" />} />
              <Route path="terms" element={<LegalPage kind="terms" />} />
              <Route path="guidelines" element={<LegalPage kind="guidelines" />} />
              
              {/* Private Routes Protected by PrivateRoute */}
              <Route path="onboarding" element={<PrivateRoute><Onboarding /></PrivateRoute>} />
              <Route path="watch-party" element={<PrivateRoute><WatchParty /></PrivateRoute>} />
              <Route path="watch-party/:roomId" element={<PrivateRoute><WatchParty /></PrivateRoute>} />
              <Route path="grid-maker" element={<PrivateRoute><AnimeGridMaker /></PrivateRoute>} />
              <Route path="list" element={<MyList />} />
              <Route path="profile" element={<PrivateRoute><Profile /></PrivateRoute>} />
              <Route path="profile/:uid" element={<Profile />} />

              {/* Admin Panel — sadece yetkililere */}
              <Route path="admin" element={<AdminRoute><AdminPage /></AdminRoute>} />

              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
        </MaintenanceGate>
      </BrowserRouter>
    </AppProvider>
  );
}
