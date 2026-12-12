// Google Identity Services, loaded only when the server has a client id and the login dialog is open.
import { api } from './api.js'

let configPromise = null

/** The Google client id from the server, or null (also when the request fails). Asked once. */
export function getGoogleClientId() {
  if (!configPromise) {
    configPromise = api('/auth/config')
      .then((data) => data?.googleClientId || null)
      .catch(() => {
        configPromise = null
        return null
      })
  }
  return configPromise
}

let scriptPromise = null

/** Loads https://accounts.google.com/gsi/client once. Rejects when it is blocked or offline. */
export function loadGoogleScript(lang = 'en') {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id)
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      // `hl` picks the language of the button; it is read when the script loads.
      script.src = `https://accounts.google.com/gsi/client?hl=${encodeURIComponent(lang)}`
      script.async = true
      script.defer = true
      script.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('gsi')))
      script.onerror = () => {
        script.remove()
        scriptPromise = null
        reject(new Error('gsi'))
      }
      document.head.appendChild(script)
    })
  }
  return scriptPromise
}
