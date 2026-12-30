import { cn } from "#/lib/utils";

export type ToolFaqItem = {
  question: string;
  answer: string;
  /** Optional follow-up link shown under the answer (not part of FAQ JSON-LD text). */
  link?: { label: string; href: string };
};

type ToolFaqSectionProps = {
  title: string;
  items: readonly ToolFaqItem[];
  /** Tool pages: full page width in two columns. Guides keep the reading width. */
  wide?: boolean;
};

export function ToolFaqSection({ title, items, wide = false }: ToolFaqSectionProps) {
  return (
    <section className={wide ? "qaftr-wrap pt-6 pb-10" : "mx-auto max-w-3xl px-5 py-12 md:px-8"}>
      <h2 className="mb-4 font-[family-name:var(--font-qaftr-display)] text-xl font-bold text-foreground">
        {title}
      </h2>
      <dl className={cn("grid border-t border-border", wide && "gap-x-12 lg:grid-cols-2")}>
        {items.map((item) => (
          <div key={item.question} className="border-b border-border py-4">
            <dt className="text-[0.9375rem] font-semibold text-foreground">{item.question}</dt>
            <dd className="mt-1 max-w-[80ch] text-sm leading-relaxed text-muted-foreground">
              {item.answer}
              {item.link ? (
                <>
                  {" "}
                  <a href={item.link.href} className="font-medium !text-primary !underline underline-offset-4">
                    {item.link.label}
                  </a>
                </>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function buildFaqSchema(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}
