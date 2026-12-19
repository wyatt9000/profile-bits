import { HomeLayout } from "fumadocs-ui/layouts/home";
import type { Metadata } from "next";
import { type ReactNode, Suspense } from "react";
import { baseOptions } from "@/lib/layout.shared";
import { PlaygroundShell } from "@/src/codegen/shell";

export const metadata: Metadata = {
  title: "Playground",
  description:
    "Customize a card or dashboard, download an image or prepare a workflow, config and README example for your repository.",
};

export default function PlaygroundLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <HomeLayout {...baseOptions()}>
      <Suspense fallback={children}>
        <PlaygroundShell>{children}</PlaygroundShell>
      </Suspense>
    </HomeLayout>
  );
}
