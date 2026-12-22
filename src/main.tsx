import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ErrorNotice from './components/ErrorNotice'
import { AuthProvider } from './lib/useAuth'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthProvider>
      <App />
      <ErrorNotice />
    </AuthProvider>
  </React.StrictMode>,
)
