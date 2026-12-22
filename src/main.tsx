import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ErrorNotice from './components/ErrorNotice'
import ErrorBoundary from './components/ErrorBoundary'
import { AuthProvider } from './lib/useAuth'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <App />
        <ErrorNotice />
      </AuthProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)
