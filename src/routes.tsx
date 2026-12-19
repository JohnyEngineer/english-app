import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import * as P from './features/placeholders'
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
              <P.Onboarding />
            </main>
          </ErrorBoundary>
        }
      />
      <Route element={<RequireProfile />}>
        <Route index element={<P.Home />} />
        <Route path="session" element={<P.Session />} />
        <Route path="review" element={<P.Review />} />
        <Route path="words" element={<P.Words />} />
        <Route path="topics" element={<P.Topics />} />
        <Route path="topics/:unitId" element={<P.Unit />} />
        <Route path="grammar" element={<P.Grammar />} />
        <Route path="grammar/:id" element={<P.GrammarTopic />} />
        <Route path="reading" element={<P.Reading />} />
        <Route path="reading/:id" element={<P.ReadingText />} />
        <Route path="progress" element={<P.Progress />} />
        <Route path="settings" element={<P.Settings />} />
        <Route path="test" element={<P.LevelTest />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
