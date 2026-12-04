import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import { installRuntimeErrorHandlers } from './app/lib/runtimeErrors'
import { logFirebaseStartupStatus } from './app/lib/firebase'
import './index.css'

installRuntimeErrorHandlers()
// Status singkat saat boot: tidak fatal, aplikasi tetap jalan dalam mode tamu/lokal.
logFirebaseStartupStatus()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary label="root">
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
