import { readFileSync } from "node:fs";
import { parseConfig, planDashboard } from "@profile-bits/core";
import { describe, expect, it } from "vitest";
import { exportWorkflow } from "@/src/codegen/export-workflow";
import { editorMode, editorRequest } from "@/src/editor/route-state";

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8").trimEnd();
const guide = (name: string) => read(`../../content/docs/${name}.mdx`);
const example = (name: string) => read(`../../../../examples/${name}`);
const action = read("../../../../action/README.md");

function yamlBlocks(text: string) {
  return [...text.matchAll(/```yaml[^\n]*\n([\s\S]+?)\n```/g)].map(
    (match) => match[1],
  );
}

describe("rendering and repository guides", () => {
  it("opens the exact GitHub starter selection and matches both image links", () => {
    const quick = guide("quickstart");
    const [yaml] = yamlBlocks(quick);
    const config = parseConfig({ yaml });
    const widgets = Object.keys(config.plugins.github?.widgets ?? {});
    expect(widgets).toEqual(["stats", "languages"]);
    const link = quick.match(/\]\((\/playground\/github\?enabled=[^)]+)\)/);
    if (!link) throw new Error("Missing starter link");
    const url = new URL(link[1], "https://profile-bits.example");
    expect(editorMode(url.pathname, url.searchParams)).toBe("repository");
    expect(editorRequest(url.pathname, url.search)).toMatchObject({
      enabled: widgets,
    });
    for (const name of widgets) {
      const image = `./${config.output_dir}/${name}.${config.format}`;
      for (const text of [quick, example("readme-embed.md"), action])
        expect(text).toContain(image);
    }
  });

  it("keeps the example workflow identical to the guarded repository export", () => {
    const { workflowYml } = exportWorkflow({
      plugin: "github",
      enabled: ["stats", "languages"],
      user: "",
      format: "svg",
      theme: "dark",
      output_pair: false,
    });
    const workflow = example("profile-readme.yml");
    expect(workflow).toBe(workflowYml.trimEnd());
    expect(yamlBlocks(action)[0]).toBe(workflow);
  });

  it("plans the documented pairs from the portfolio source", () => {
    const docs = guide("configuration");
    const [project, portfolio] = yamlBlocks(docs);
    expect(parseConfig({ yaml: project }).output_pair).toBe(true);
    expect(portfolio).toBe(example("portfolio.yml"));
    const config = parseConfig({ yaml: portfolio });
    const plan = planDashboard(config);
    expect(plan).toMatchObject({ width: 968, height: 328 });
    const all = [...plan.files, ...plan.cards.flatMap(({ files }) => files)];
    expect(all).toHaveLength(10);
    for (const { filename } of plan.files) {
      for (const text of [docs, example("readme-embed.md")])
        expect(text).toContain(`./${config.output_dir}/${filename}`);
    }
  });

  it("validates the Action and GitHub guides against the current parser", () => {
    const [, starter, projects] = yamlBlocks(action);
    expect(parseConfig({ yaml: starter })).toEqual(
      parseConfig({ yaml: yamlBlocks(guide("quickstart"))[0] }),
    );
    const config = parseConfig({ yaml: projects });
    const plan = planDashboard(config);
    for (const { filename } of plan.files)
      expect(action).toContain(`./${config.output_dir}/${filename}`);
    const github = parseConfig({ yaml: yamlBlocks(guide("github"))[0] });
    expect(github.plugins.github?.widgets?.["top-repos"]?.source).toBe(
      "pinned",
    );
  });
});
