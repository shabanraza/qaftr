import { ChevronDown } from "lucide-react";

export type ToolFaqItem = {
  question: string;
  answer: string;
  /** Optional follow-up link shown under the answer (not part of FAQ JSON-LD text). */
  link?: { label: string; href: string };
};

type ToolFaqSectionProps = {
  title: string;
  items: readonly ToolFaqItem[];
  id?: string;
};

/**
 * The one FAQ of the public site: a single centred column of native
 * disclosures, so every answer is in the HTML whether or not it is open.
 */
export function ToolFaqSection({ title, items, id }: ToolFaqSectionProps) {
  return (
    <section id={id} className="qaftr-section">
      <div data-faq="" className="mx-auto w-full max-w-3xl px-5 md:px-8">
        <h2 className="qaftr-h2 text-center">{title}</h2>
        <div className="mt-8 border-t border-border md:mt-10">
          {items.map((item) => (
            <details key={item.question} className="group border-b border-border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 rounded-sm py-5 text-[1.0625rem] font-semibold leading-relaxed text-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                {item.question}
                <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="max-w-[68ch] pb-6 leading-relaxed text-muted-foreground">
                {item.answer}
                {item.link ? (
                  <>
                    {" "}
                    <a href={item.link.href} className="font-medium !text-primary !underline underline-offset-4">
                      {item.link.label}
                    </a>
                  </>
                ) : null}
              </p>
            </details>
          ))}
        </div>
      </div>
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
