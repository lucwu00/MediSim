import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { installPreviewApi } from './preview/mock'

if (import.meta.env.VITE_PREVIEW === '1') installPreviewApi()

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
