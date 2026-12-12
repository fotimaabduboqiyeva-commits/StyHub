import { cx } from '../../lib/format.js'

export default function EmptyState({ icon: Icon, title, message, children, className, headingLevel = 2 }) {
  const Heading = `h${headingLevel}`
  return (
    <div
      className={cx(
        'flex animate-fade flex-col items-center rounded-3xl border border-dashed border-sand/70 bg-cream/60 px-6 py-14 text-center',
        className,
      )}
    >
      {Icon && (
        <span className="mb-5 inline-flex h-16 w-16 items-center justify-center rounded-full bg-beige text-accent">
          <Icon size={28} strokeWidth={1.5} aria-hidden="true" />
        </span>
      )}
      <Heading className="text-3xl">{title}</Heading>
      {message && <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">{message}</p>}
      {children && <div className="mt-6 flex flex-wrap items-center justify-center gap-3">{children}</div>}
    </div>
  )
}
