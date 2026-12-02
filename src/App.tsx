import { Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Home } from './pages/Home'
import { Setup } from './pages/Setup'
import { ModulePage } from './pages/ModulePage'
import { LessonPage } from './pages/LessonPage'
import { ExercisePage } from './pages/ExercisePage'
import { InterviewPage } from './pages/InterviewPage'
import { Flashcards } from './pages/Flashcards'
import { CheatSheets } from './pages/CheatSheets'
import { MockInterview } from './pages/MockInterview'

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/setup" element={<Setup />} />
        <Route path="/review" element={<Flashcards />} />
        <Route path="/cheats" element={<CheatSheets />} />
        <Route path="/mock" element={<MockInterview />} />
        <Route path="/m/:mid" element={<ModulePage />} />
        <Route path="/m/:mid/lesson/:id" element={<LessonPage />} />
        <Route path="/m/:mid/exercise/:id" element={<ExercisePage />} />
        <Route path="/m/:mid/interview" element={<InterviewPage />} />
      </Routes>
    </Layout>
  )
}
