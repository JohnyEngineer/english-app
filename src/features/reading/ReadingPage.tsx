import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { TopBar } from '../../ui/TopBar'
import { ReadingView } from './ReadingView'

/** Маршрут `/reading/:id` (`?mode=listen` — аудирование). */
export function ReadingPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  return (
    <>
      <TopBar backTo="/reading" backLabel="Назад к списку текстов" />
      <ReadingView textId={id} mode={params.get('mode') === 'listen' ? 'listen' : 'read'} onDone={() => navigate('/reading')} />
    </>
  )
}
