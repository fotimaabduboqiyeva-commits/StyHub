import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import '@fontsource-variable/manrope'
import '@fontsource/cormorant-garamond/500.css'
import '@fontsource/cormorant-garamond/600.css'
import '@fontsource/cormorant-garamond/700.css'
import '@fontsource/cormorant-garamond/500-italic.css'
import './index.css'
import App from './App.jsx'
import ErrorBoundary from './components/ui/ErrorBoundary.jsx'
import { ThemeProvider } from './context/ThemeContext.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { RealtimeProvider } from './context/RealtimeContext.jsx'
import { StoreProvider } from './context/StoreContext.jsx'
import { ToastProvider } from './context/ToastContext.jsx'
import { UIProvider } from './context/UIContext.jsx'
import { I18nProvider } from './i18n/I18nContext.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      {/* Transitions stay off so navigation and store updates render in the same pass. */}
      <HashRouter future={{ v7_startTransition: false, v7_relativeSplatPath: true }}>
        <I18nProvider>
          <ThemeProvider>
            <ToastProvider>
              <UIProvider>
                <AuthProvider>
                  <StoreProvider>
                    <RealtimeProvider>
                      <App />
                    </RealtimeProvider>
                  </StoreProvider>
                </AuthProvider>
              </UIProvider>
            </ToastProvider>
          </ThemeProvider>
        </I18nProvider>
      </HashRouter>
    </ErrorBoundary>
  </StrictMode>,
)
