import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Field, FieldDescription, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { RadioGroup, RadioGroupItem } from '#/components/ui/radio-group'
import { Textarea } from '#/components/ui/textarea'
import { choiceClass } from '#/components/tools/ToolKit'
import { cn } from '#/lib/utils'

/**
 * Form and preview building blocks shared by the invoice and document
 * generators (UAE tax invoice, Saudi receipt voucher / quotation / credit note).
 */
const PREVIEW_WIDTH = 794

export function RadioCards<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  dir,
  hideLegend = false,
}: {
  name: string
  legend: string
  hideLegend?: boolean
  options: ReadonlyArray<readonly [T, string]>
  value: T
  onChange: (value: T) => void
  /** Page direction, so arrow keys move the way the cards are laid out. */
  dir?: 'ltr' | 'rtl'
}) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col">
      <span id={`${id}-legend`} className={hideLegend ? 'sr-only' : 'mb-1.5 text-[0.8125rem] font-medium text-foreground'}>
        {legend}
      </span>
      <RadioGroup
        name={name}
        aria-labelledby={`${id}-legend`}
        dir={dir}
        value={value}
        onValueChange={(next) => onChange(next as T)}
        className="grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-1.5"
      >
        {options.map(([optionValue, label]) => (
          <Label
            key={optionValue}
            htmlFor={`${id}-${optionValue}`}
            className={choiceClass}
          >
            <RadioGroupItem id={`${id}-${optionValue}`} value={optionValue} className="sr-only" />
            {label}
          </Label>
        ))}
      </RadioGroup>
    </div>
  )
}

/** Group of fields in a ToolForm. The floated legend stays inside the padding. */
export function Section({
  legend,
  hint,
  hideLegend = false,
  children,
}: {
  legend: string
  hint?: string
  hideLegend?: boolean
  children: ReactNode
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2.5 px-4 py-3">
      <legend className={hideLegend ? 'sr-only' : 'float-start text-[0.8125rem] font-semibold text-foreground'}>
        {legend}
        {hint ? <span className="ms-2 text-xs font-normal text-muted-foreground">{hint}</span> : null}
      </legend>
      {children}
    </fieldset>
  )
}

export function TextField({
  id,
  label,
  value,
  onChange,
  hint,
  ltr,
  type = 'text',
  multiline,
  inputMode,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  hint?: string
  ltr?: boolean
  type?: string
  multiline?: boolean
  inputMode?: 'decimal' | 'numeric'
}) {
  const hintId = hint ? `${id}-hint` : undefined
  return (
    <Field className="min-w-0">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {multiline ? (
        <Textarea
          id={id}
          value={value}
          rows={1}
          maxLength={500}
          className="min-h-9 resize-none py-1.5"
          aria-describedby={hintId}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <Input
          id={id}
          type={type}
          value={value}
          dir={ltr ? 'ltr' : undefined}
          inputMode={inputMode}
          autoComplete="off"
          maxLength={type === 'date' ? undefined : 200}
          aria-describedby={hintId}
          className={cn(ltr && 'tabular-nums', ltr && 'rtl:text-end')}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {hint ? <FieldDescription id={hintId}>{hint}</FieldDescription> : null}
    </Field>
  )
}

/** Renders the invoice HTML at A4 width and scales it down to fit the column. */
export function InvoicePreview({ html, title, heading }: { html: string; title: string; heading: string }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [scale, setScale] = useState(1)
  const [height, setHeight] = useState(700)

  useEffect(() => {
    const box = boxRef.current
    if (!box || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      setScale(Math.min(1, entry.contentRect.width / PREVIEW_WIDTH))
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const measure = () => {
    const doc = frameRef.current?.contentDocument
    // body height is the content height (documentElement grows with the frame)
    if (doc?.body) setHeight(Math.ceil(doc.body.getBoundingClientRect().height) + 2)
  }

  return (
    <section aria-label={heading} className="min-w-0">
      <h2 className="sr-only">{heading}</h2>
      <div
        ref={boxRef}
        className="overflow-hidden rounded-md border border-border bg-white"
        style={{ height: Math.ceil(height * scale) }}
      >
        <iframe
          ref={frameRef}
          title={title}
          srcDoc={html}
          onLoad={measure}
          sandbox="allow-same-origin"
          tabIndex={-1}
          className="pointer-events-none origin-top-left border-0 rtl:origin-top-right"
          style={{ width: PREVIEW_WIDTH, height, transform: `scale(${scale})` }}
        />
      </div>
    </section>
  )
}
