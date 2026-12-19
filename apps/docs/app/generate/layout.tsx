import { HomeLayout } from "fumadocs-ui/layouts/home";
import { type ReactNode, Suspense } from "react";
import { baseOptions } from "@/lib/layout.shared";
import { GenerateShell } from "@/src/generate/shell";

export default function GenerateLayout({ children }: { children: ReactNode }) {
  return (
    <HomeLayout {...baseOptions()}>
      <Suspense
        fallback={
          <div className="mx-auto w-full min-w-0 max-w-5xl px-4 py-6">
            {children}
          </div>
        }
      >
        <GenerateShell>{children}</GenerateShell>
      </Suspense>
    </HomeLayout>
  );
}
