import { expect, it } from "vitest";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { tool, string } from "@airpg/dm";
import { claudeCode, gameModel } from "../src/providers.js";

it("uses an isolated, tool-free Claude session and accepts its structured response", async () => {
  const dir = mkdtempSync(join(tmpdir(), "airpg-claude-test-"));
  const oldPath = process.env.PATH;
  const argsPath = join(dir, "args");
  try {
    const executable = join(dir, "claude");
    writeFileSync(executable, `#!/bin/sh\nprintf '%s\\n' "$@" > '${argsPath}'\ncat >/dev/null\nprintf '%s\\n' '{"structured_output":{"greeting":"Hello"},"usage":{"input_tokens":2,"output_tokens":3}}'\n`);
    chmodSync(executable, 0o700);
    process.env.PATH = `${dir}:${oldPath}`;
    const result = await claudeCode("sonnet", { system: "Test", data: "Hello", tool: tool("test", { greeting: string }) });
    expect(JSON.parse(result.text)).toEqual({ greeting: "Hello" });
    const args = readFileSync(argsPath, "utf8").split("\n");
    expect(args).toContain("--restricted");
    expect(args).toContain("--no-session-persistence");
    expect(args[args.indexOf("--tools") + 1]).toBe("");
    expect(gameModel("claude").narrator).toBe("sonnet");
  } finally {
    process.env.PATH = oldPath;
    rmSync(dir, { recursive: true, force: true });
  }
});

it("routes adult scenes to a separate provider only when one is set", () => {
  expect(gameModel("claude").model.explicitAdult).toBeUndefined();
  const routed = gameModel("claude", undefined, undefined, "codex");
  expect(routed.model.explicitAdult).toBe(true);
  expect(routed.adult).toBe("gpt-6-luna");
  expect(routed.narrator).toBe("sonnet");
  expect(gameModel("claude", undefined, undefined, "claude").model.explicitAdult).toBeUndefined();
  expect(() => gameModel("claude", undefined, undefined, "grok")).toThrow(/AIRPG_ADULT_PROVIDER/);
});

it("streams prose from partial structured output and still returns the final result", async () => {
  const dir = mkdtempSync(join(tmpdir(), "airpg-claude-stream-"));
  const oldPath = process.env.PATH;
  const argsPath = join(dir, "args");
  const lines = [
    { type: "system" },
    { type: "stream_event", event: { type: "content_block_start", index: 0 } },
    { type: "stream_event", event: { type: "content_block_delta", delta: { type: "input_json_delta", partial_json: "" } } },
    { type: "stream_event", event: { type: "content_block_delta", delta: { type: "input_json_delta", partial_json: "{\"prose\": \"The old" } } },
    { type: "stream_event", event: { type: "content_block_delta", delta: { type: "input_json_delta", partial_json: " bell\\n\\\"rang\\\"" } } },
    { type: "stream_event", event: { type: "content_block_delta", delta: { type: "input_json_delta", partial_json: ".\"}" } } },
    { type: "result", structured_output: { prose: "The old bell\n\"rang\"." }, usage: { input_tokens: 2, output_tokens: 3 } },
  ];
  try {
    writeFileSync(join(dir, "out.jsonl"), lines.map(l => JSON.stringify(l)).join("\n") + "\n");
    const executable = join(dir, "claude");
    writeFileSync(executable, `#!/bin/sh\nprintf '%s\\n' "$@" > '${argsPath}'\ncat >/dev/null\ncat '${join(dir, "out.jsonl")}'\n`);
    chmodSync(executable, 0o700);
    process.env.PATH = `${dir}:${oldPath}`;
    const seen: string[] = [];
    const result = await claudeCode("sonnet", { system: "Test", data: "Hi", tool: tool("narrate", { prose: string }), onProse: t => seen.push(t) });
    expect(JSON.parse(result.text)).toEqual({ prose: "The old bell\n\"rang\"." });
    expect(seen).toEqual(["The old", "The old bell\n\"rang\"", "The old bell\n\"rang\"."]);
    const args = readFileSync(argsPath, "utf8").split("\n");
    expect(args).toContain("stream-json");
    expect(args).toContain("--include-partial-messages");
    expect(args).toContain("--restricted");
  } finally {
    process.env.PATH = oldPath;
    rmSync(dir, { recursive: true, force: true });
  }
});
