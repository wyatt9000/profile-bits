import type { Writable } from "node:stream";
import type { ActionRunResult } from "@profile-bits/action";
import { runMain } from "@profile-bits/action";
import {
  EXIT_OPERATIONAL,
  EXIT_SIGINT,
  EXIT_SUCCESS,
  EXIT_USAGE,
} from "../errors.ts";
import {
  collectSecrets,
  type IoStreams,
  type Presentation,
  printError,
  printResult,
  startRenderSpinner,
  stopRenderSpinner,
} from "../io.ts";
import { mapInputs, type RenderParserValue } from "../map-inputs.ts";

export type RenderCommandOptions = {
  parsed: RenderParserValue;
  env: NodeJS.ProcessEnv;
  cwd: string;
  io: IoStreams;
  stdinIsTTY: boolean;
  stderrStream?: Writable;
  stderrIsTTY?: boolean;
  installSignals?: boolean;
  runMain?: (options: {
    inputs: Record<string, unknown>;
    env: NodeJS.ProcessEnv;
    cwd: string;
    signal?: AbortSignal;
  }) => Promise<ActionRunResult>;
};

export async function handleRender(
  options: RenderCommandOptions,
): Promise<number> {
  if (
    (options.parsed.output_pair && options.parsed.no_output_pair) ||
    (options.parsed.animated && options.parsed.no_animated)
  ) {
    options.io.stderr(
      "Choose only one form of each motion or output-pair flag.",
    );
    return EXIT_USAGE;
  }
  const presentation = resolvePresentation(options.parsed, options.stdinIsTTY);
  const inputs = mapInputs(options.parsed);
  const secrets = collectSecrets(inputs, options.env);
  const controller = new AbortController();
  let interrupted: number | undefined;
  const spinner = startRenderSpinner(presentation, {
    ...(options.stderrStream === undefined
      ? {}
      : { output: options.stderrStream }),
    signal: controller.signal,
    stderrIsTTY: options.stderrIsTTY ?? process.stderr.isTTY === true,
    env: options.env,
  });
  const uninstallSignals =
    options.installSignals === true
      ? installSignalAbort(controller, (code) => {
          interrupted = code;
          stopRenderSpinner(spinner, "cancel");
        })
      : () => {};
  const engine = options.runMain ?? runMain;

  try {
    if (presentation.verbose && !presentation.quiet) {
      options.io.stderr("Rendering widgets");
    }
    // A CLI invoked inside a workflow still owns stdout and is not an Action step.
    const env = { ...options.env };
    delete env.GITHUB_ACTIONS;
    delete env.GITHUB_OUTPUT;
    const result = await engine({
      inputs,
      env,
      cwd: options.cwd,
      ...(options.installSignals === true ? { signal: controller.signal } : {}),
    });
    if (interrupted !== undefined) return interrupted;
    stopRenderSpinner(spinner, "ok");
    printResult(options.io, result, presentation, secrets);
    return EXIT_SUCCESS;
  } catch (error) {
    if (interrupted !== undefined) return interrupted;
    stopRenderSpinner(spinner, "error");
    printError(options.io, error, secrets);
    return EXIT_OPERATIONAL;
  } finally {
    uninstallSignals();
    if (!controller.signal.aborted) {
      controller.abort();
    }
  }
}

export function resolvePresentation(
  parsed: RenderParserValue,
  stdinIsTTY: boolean,
): Presentation {
  return {
    json: parsed.json,
    quiet: parsed.quiet,
    verbose: parsed.verbose,
    noInput: parsed.noInput || !stdinIsTTY,
    noColor: parsed.noColor,
  };
}

function installSignalAbort(
  controller: AbortController,
  onCancel: (code: number) => void,
): () => void {
  const onSigint = (): void => {
    onCancel(EXIT_SIGINT);
    controller.abort();
  };
  const onSigterm = (): void => {
    onCancel(EXIT_OPERATIONAL);
    controller.abort();
  };
  process.once("SIGINT", onSigint);
  process.once("SIGTERM", onSigterm);
  return () => {
    process.off("SIGINT", onSigint);
    process.off("SIGTERM", onSigterm);
  };
}
