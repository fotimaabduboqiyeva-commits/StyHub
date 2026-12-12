import { useEffect, useRef, useState } from 'react'
import { useTheme } from '../../context/ThemeContext.jsx'
import { useI18n } from '../../i18n/I18nContext.jsx'
import { getGoogleClientId, loadGoogleScript } from '../../lib/google.js'

/**
 * Google's official button with an "or" divider. Renders nothing unless the server has a client id
 * and Google's script could be loaded. `onCredential(idToken)` is called after a successful choice.
 */
export default function GoogleButton({ register, onCredential }) {
  const { lang, t } = useI18n()
  const { dark } = useTheme()
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const box = useRef(null)
  const handler = useRef(onCredential)
  handler.current = onCredential

  useEffect(() => {
    let cancelled = false
    const show = async () => {
      try {
        const clientId = await getGoogleClientId()
        if (!clientId) throw new Error('off')
        const google = await loadGoogleScript(lang)
        if (cancelled || !box.current) return
        google.initialize({
          client_id: clientId,
          callback: (response) => response?.credential && handler.current(response.credential),
          ux_mode: 'popup',
        })
        box.current.textContent = ''
        google.renderButton(box.current, {
          type: 'standard',
          theme: dark ? 'filled_black' : 'outline',
          size: 'large',
          shape: 'pill',
          text: register ? 'continue_with' : 'signin_with',
          width: Math.min(Math.max(box.current.clientWidth || 280, 200), 400),
          locale: lang,
        })
        setReady(true)
      } catch {
        if (!cancelled) setFailed(true)
      }
    }
    show()
    return () => {
      cancelled = true
    }
  }, [dark, lang, register])

  if (failed) return null
  return (
    <div hidden={!ready}>
      <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        {t('auth.or')}
        <span className="h-px flex-1 bg-line" />
      </div>
      <div ref={box} className="mt-4 flex min-h-[44px] justify-center" />
    </div>
  )
}
