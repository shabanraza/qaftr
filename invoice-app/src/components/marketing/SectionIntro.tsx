import type { ReactNode } from 'react'

/** Centred title and one line, the same at the top of every marketing section. */
export function SectionIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <h2 className="qaftr-h2">{title}</h2>
      {children ? <p className="qaftr-lead mt-4 text-muted-foreground">{children}</p> : null}
    </div>
  )
}
