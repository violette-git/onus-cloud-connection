import type { ReactNode } from "react";

export function Prose({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="container-onus py-12 sm:py-16">
      <article className="mx-auto max-w-2xl">
        <p className="eyebrow mb-2">ONUS</p>
        <h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-fg-subtle">Last updated {updated}</p>
        <div className="mt-10 space-y-8 text-base leading-relaxed text-fg-soft [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:mt-1.5 [&_p+p]:mt-3 [&_ul+p]:mt-3 [&_p+ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </div>
      </article>
    </div>
  );
}
