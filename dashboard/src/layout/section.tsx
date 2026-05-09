import type { ReactNode } from 'react';

interface SectionProps {
  title?: string;
  children: ReactNode;
}

export function Section({ title, children }: SectionProps) {
  return (
    <section>
      {title && (
        <h2 className="mb-4 text-lg font-semibold text-zinc-300">{title}</h2>
      )}
      {children}
    </section>
  );
}
