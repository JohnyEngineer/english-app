import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ReviewScreen } from './features/cards/ReviewScreen'
import { GrammarList } from './features/grammar/GrammarList'
import { GrammarTopicScreen } from './features/grammar/GrammarTopicScreen'
import { HomeScreen } from './features/home/HomeScreen'
import { ReadingLibrary } from './features/reading/ReadingLibrary'
import { ReadingPage } from './features/reading/ReadingPage'
import { LevelTest } from './features/onboarding/LevelTest'
import { Onboarding } from './features/onboarding/Onboarding'
import { ProgressScreen } from './features/progress/ProgressScreen'
import { SettingsScreen } from './features/settings/SettingsScreen'
import { SessionRunner } from './features/session/SessionRunner'
import { TopicsScreen } from './features/topics/TopicsScreen'
import { UnitScreen } from './features/topics/UnitScreen'
import { WordsScreen } from './features/words/WordsScreen'
import { useProfile } from './profile'
import { Layout } from './ui/Layout'
import { ErrorBoundary } from './ui/ErrorBoundary'

function RequireProfile() {
  const { profile } = useProfile()
  const { pathname } = useLocation()
  if (!profile && pathname !== '/onboarding') return <Navigate to="/onboarding" replace />
  return <Layout />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/onboarding"
        element={
          <ErrorBoundary>
            <main className="page">
              <Onboarding />
            </main>
          </ErrorBoundary>
        }
      />
      <Route element={<RequireProfile />}>
        <Route index element={<HomeScreen />} />
        <Route path="session" element={<SessionRunner />} />
        <Route path="review" element={<ReviewScreen />} />
        <Route path="words" element={<WordsScreen />} />
        <Route path="topics" element={<TopicsScreen />} />
        <Route path="topics/:unitId" element={<UnitScreen />} />
        <Route path="grammar" element={<GrammarList />} />
        <Route path="grammar/:id" element={<GrammarTopicScreen />} />
        <Route path="reading" element={<ReadingLibrary />} />
        <Route path="reading/:id" element={<ReadingPage />} />
        <Route path="progress" element={<ProgressScreen />} />
        <Route path="settings" element={<SettingsScreen />} />
        <Route path="test" element={<LevelTest />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
