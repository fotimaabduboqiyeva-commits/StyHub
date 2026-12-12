import { useCallback, useState } from 'react'
import { ImageOff } from 'lucide-react'
import { cx } from '../../lib/format.js'
import { useI18n } from '../../i18n/I18nContext.jsx'

// Sources that already loaded once skip the skeleton when re-mounted.
const loadedSources = new Set()

/**
 * Image with a skeleton, fade-in and graceful fallback.
 * The parent decides the size (usually through an aspect ratio), so nothing shifts.
 */
export default function SmartImage({ src, srcSet, sizes, alt, className, imgClassName, eager = false, lowSrc, fallbackSrc }) {
  const [status, setStatus] = useState(() => (loadedSources.has(src) ? 'loaded' : 'loading'))
  const [currentSrc, setCurrentSrc] = useState(src)
  const [retried, setRetried] = useState(false) // the smaller fallback picture was tried after a failure
  const { t } = useI18n()

  if (currentSrc !== src) {
    setCurrentSrc(src)
    setRetried(false)
    setStatus(loadedSources.has(src) ? 'loaded' : 'loading')
  }

  const done = useCallback(() => {
    loadedSources.add(src)
    setStatus('loaded')
  }, [src])

  // Covers images that finished before React attached the load handler.
  const ref = useCallback(
    (node) => {
      if (node?.complete && node.naturalWidth > 0) done()
    },
    [done],
  )

  return (
    <span className={cx('relative block h-full w-full overflow-hidden bg-beige/60', className)}>
      {status === 'loading' && <span className="skeleton absolute inset-0" aria-hidden="true" />}
      {/* A small blurred copy fills the frame while the full-size picture is still on its way. */}
      {status === 'loading' && lowSrc && lowSrc !== src && (
        <img
          src={lowSrc}
          alt=""
          aria-hidden="true"
          draggable="false"
          className="absolute inset-0 h-full w-full scale-105 object-cover blur-md"
        />
      )}
      {status === 'error' ? (
        <span
          role="img"
          aria-label={alt ? t('image.unavailableAlt', { title: alt }) : t('image.unavailable')}
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-cream to-beige p-3 text-center text-muted"
        >
          <ImageOff size={24} strokeWidth={1.5} aria-hidden="true" />
          <span className="text-xs font-medium">{t('image.unavailable')}</span>
        </span>
      ) : (
        <img
          key={retried ? `${src}#retry` : src}
          ref={ref}
          src={retried ? fallbackSrc : src}
          srcSet={retried ? undefined : srcSet}
          sizes={sizes}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          draggable="false"
          onLoad={done}
          onError={() => {
            // One automatic second chance with a smaller picture before giving up.
            if (!retried && fallbackSrc && fallbackSrc !== src) setRetried(true)
            else setStatus('error')
          }}
          className={cx(
            'absolute inset-0 h-full w-full object-cover transition duration-700 ease-out',
            status === 'loaded' ? 'opacity-100' : 'opacity-0',
            imgClassName,
          )}
        />
      )}
    </span>
  )
}
