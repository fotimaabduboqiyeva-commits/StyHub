import { Component } from 'react'
import { translate } from '../../i18n/core.js'

export default class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    // This sits above every provider, so the language is read from <html lang>.
    const t = (key) => translate(document.documentElement.lang, key)
    return (
      <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-4xl">{t('error.title')}</h1>
        <p className="max-w-sm text-sm text-muted">{t('error.message')}</p>
        <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
          {t('error.reload')}
        </button>
      </div>
    )
  }
}
