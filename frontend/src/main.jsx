import { Feedback } from './components/layout/Preferences';
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import ErrorBoundary from './components/common/ErrorBoundary'
import './index.css'
import './workspace.css'
import './interactions.css'
import './studio.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <Toaster
          position="top-right"
          reverseOrder={false}
          gutter={10}
          containerStyle={{ top: 18, right: 18 }}
          toastOptions={{
            duration: 3800,
            className: 'crm-toast',
            style: {
              background: 'rgba(255, 255, 255, 0.96)',
              color: '#0f172a',
              border: '1px solid rgba(226, 232, 240, 0.95)',
              borderRadius: '14px',
              padding: '11px 14px',
              fontSize: '13px',
              fontWeight: '600',
              backdropFilter: 'blur(12px)',
              boxShadow: '0 14px 32px -10px rgba(15, 23, 42, 0.16), 0 2px 6px rgba(15, 23, 42, 0.05)'
            },
            success: {
              iconTheme: { primary: '#10b981', secondary: '#ffffff' }
            },
            error: {
              iconTheme: { primary: '#ef4444', secondary: '#ffffff' }
            }
          }}
        />
        <Feedback />
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
