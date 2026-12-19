import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  EditOnGitHub,
} from "fumadocs-ui/layouts/docs/page";
import { createRelativeLink } from "fumadocs-ui/mdx";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMDXComponents } from "@/components/mdx";
import { discoveryMetadata } from "@/lib/discovery";
import { docsSource } from "@/lib/docs-source";

type DocsPageProps = Pick<PageProps<"/docs/[[...slug]]">, "params">;

export const dynamicParams = false;

function getPage(slug?: string[]) {
  const page = docsSource.getPage(slug);
  if (!page) notFound();
  return page;
}

export function generateStaticParams() {
  return docsSource.generateParams();
}

export async function generateMetadata({
  params,
}: DocsPageProps): Promise<Metadata> {
  const page = getPage((await params).slug);
  const { title, description } = page.data;
  return description
    ? discoveryMetadata(page.url, title, description)
    : { title };
}

export default async function DocumentationPage({ params }: DocsPageProps) {
  const page = getPage((await params).slug);
  const { body: Content, toc } = await page.data.load();
  const sourcePath = page.path.split("/").map(encodeURIComponent).join("/");

  return (
    <DocsPage toc={toc}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody>
        <Content
          components={getMDXComponents({
            a: createRelativeLink(docsSource, page),
          })}
        />
      </DocsBody>
      <EditOnGitHub
        href={`https://github.com/wyatt9000/profile-bits/edit/main/apps/docs/content/docs/${sourcePath}`}
      >
        Edit this page
      </EditOnGitHub>
    </DocsPage>
  );
}
