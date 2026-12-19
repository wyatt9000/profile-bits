import { DocsLayout } from "fumadocs-ui/layouts/docs";
import type { ReactNode } from "react";
import { docsSource } from "@/lib/docs-source";
import { baseOptions } from "@/lib/layout.shared";

export default function DocsSectionLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <DocsLayout {...baseOptions()} tree={docsSource.getPageTree()}>
      {children}
    </DocsLayout>
  );
}
