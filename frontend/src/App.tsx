import { BrowserRouter, MemoryRouter, Route, Routes } from 'react-router-dom'

const Router = import.meta.env.VITE_PREVIEW === '1' ? MemoryRouter : BrowserRouter
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Materials from './pages/Materials'
import Setup from './pages/Setup'
import Room from './pages/Room'
import Results from './pages/Results'

export default function App() {
  return (
    <Router>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="materials" element={<Materials />} />
          <Route path="setup" element={<Setup />} />
          <Route path="room" element={<Room />} />
          <Route path="results/:id" element={<Results />} />
          <Route path="*" element={<Dashboard />} />
        </Route>
      </Routes>
    </Router>
  )
}
