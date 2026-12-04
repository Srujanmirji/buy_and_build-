import type { ReactNode } from 'react';
import { Card } from '@buybuild/ui/Card';
import type { LegalDocument } from '../legal-content';

interface LegalDocumentLayoutProps {
  document: LegalDocument;
  /** Shown under the intro, before the sections: a page's call to action. */
  children?: ReactNode;
}

/**
 * Shared reading layout for long-form legal documents.
 *
 * Renders a sticky table of contents alongside the document body so a reader
 * can jump to a clause directly. Section ids double as URL fragments, which
 * makes individual clauses linkable from support articles and consent copy.
 */
export function LegalDocumentLayout({ document, children }: LegalDocumentLayoutProps) {
  return (
    <div className="bg-surface min-h-screen">
      <header className="bg-gradient-to-br from-brand-ink via-teal-900 to-slate-950 text-white px-4 sm:px-6 lg:px-8 py-12">
        <div className="max-w-container-max mx-auto">
          <span className="inline-block bg-emerald-800 text-emerald-200 font-bold text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full border border-emerald-700">
            Legal
          </span>
          <h1 className="font-heading font-black text-3xl sm:text-4xl mt-3">{document.title}</h1>
          <p className="text-emerald-100/80 text-sm mt-2 max-w-2xl">{document.subtitle}</p>
          <p className="text-emerald-300 text-xs font-semibold mt-4">
            Last updated: {document.lastUpdated}
          </p>
        </div>
      </header>

      <div className="max-w-container-max mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-10">
        <nav aria-label="On this page" className="hidden lg:block">
          <div className="sticky top-24 space-y-3">
            <h2 className="font-bold text-on-surface text-xs uppercase tracking-wider border-b border-outline-variant pb-2">
              On this page
            </h2>
            <ul className="space-y-2 text-xs font-semibold text-on-surface-variant">
              {document.sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="hover:text-primary transition-colors block leading-snug"
                  >
                    {section.heading}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <div className="min-w-0">
          <Card padding="none" className="p-6 sm:p-8">
            <p className="text-on-surface-variant text-sm leading-relaxed border-l-4 border-primary-container pl-4">
              {document.intro}
            </p>

            {children}

            <div className="mt-8 space-y-8">
              {document.sections.map((section) => (
                <section key={section.id} id={section.id} className="scroll-mt-24">
                  <h2 className="font-heading font-black text-lg text-on-surface">
                    {section.heading}
                  </h2>

                  {section.paragraphs.map((paragraph) => (
                    <p
                      key={paragraph.slice(0, 48)}
                      className="text-on-surface-variant text-sm leading-relaxed mt-3"
                    >
                      {paragraph}
                    </p>
                  ))}

                  {section.bullets && (
                    <ul className="mt-3 space-y-2">
                      {section.bullets.map((bullet) => (
                        <li
                          key={bullet.slice(0, 48)}
                          className="text-on-surface-variant text-sm leading-relaxed flex gap-2.5"
                        >
                          <span aria-hidden="true" className="text-primary font-bold shrink-0">
                            •
                          </span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          </Card>

          <p className="text-on-surface-variant text-xs mt-6 leading-relaxed">
            This document is provided for transparency about how the platform operates. It is not
            legal advice. For a specific property or transaction, consult a qualified advocate.
          </p>
        </div>
      </div>
    </div>
  );
}
