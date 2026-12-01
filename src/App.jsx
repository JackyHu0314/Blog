import { Routes, Route } from 'react-router-dom'
import MainLayout from './layouts/MainLayout'
import { usePageTransition } from './hooks/usePageTransition'
import Landing from './pages/Landing'
import Journal from './pages/Journal'
import JournalDetail from './pages/JournalDetail'
import About from './pages/About'
import Projects from './pages/Projects'
import Research from './pages/Research'
import Music from './pages/Music'
import Links from './pages/Links'
import Policy from './pages/Policy'

function App() {
  const { location, leaving } = usePageTransition()

  return (
    <MainLayout pageKey={location.pathname} leaving={leaving}>
      <Routes location={location}>
        <Route index element={<Landing />} />
        <Route path="/journal" element={<Journal />} />
        <Route path="/journal/:id" element={<JournalDetail />} />
        <Route path="/music" element={<Music />} />
        <Route path="/about" element={<About />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/research" element={<Research />} />
        <Route path="/links" element={<Links />} />
        <Route path="/policy" element={<Policy />} />
      </Routes>
    </MainLayout>
  )
}

export default App
