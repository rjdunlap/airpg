import Anthropic from "@anthropic-ai/sdk";

export type Tool = Anthropic.Messages.Tool;
export interface Request {
  system: string;
  data: string;
  tool: Tool;
  /** An intimate scene between eligible adults. Providers may route it to a separate backend. */
  mature?: boolean;
  /** Called with the prose written so far, for providers that can stream. Never part of the prompt. */
  onProse?: (text: string) => void;
}

/** The value of "prose" in a partial JSON object, decoded as far as it has arrived. */
export function partialProse(json: string): string | undefined {
  const start = /"prose"\s*:\s*"/.exec(json);
  if (!start) return undefined;
  let out = "";
  for (let i = start.index + start[0].length; i < json.length; i++) {
    const c = json[i]!;
    if (c === '"') return out;
    if (c !== "\\") { out += c; continue; }
    const n = json[i + 1];
    if (n === undefined) return out;
    if (n === "u") {
      const hex = json.slice(i + 2, i + 6);
      if (hex.length < 4) return out;
      out += String.fromCharCode(parseInt(hex, 16));
      i += 5;
      continue;
    }
    out += ({ n: "\n", t: "\t", r: "\r", b: "\b", f: "\f" } as Record<string, string>)[n] ?? n;
    i++;
  }
  return out;
}
/** `explicitAdult` is set when mature requests go to a backend configured for explicit adult content. */
export type Model = ((request: Request) => Promise<unknown>) & { explicitAdult?: boolean };

export function claude(client: Anthropic, models: { narrator: string; small: string }): Model {
  return async ({ system, data, tool }) => {
    const request = {
      model: tool.name === "narrate" ? models.narrator : models.small,
      system,
      messages: [{ role: "user" as const, content: data }],
      tools: [tool],
      tool_choice: { type: "tool" as const, name: tool.name, disable_parallel_tool_use: true },
    };
    const count = await client.messages.countTokens(request);
    if (count.input_tokens > 16_000) throw new Error("Prompt exceeds 16k");
    const reply = await client.messages.create({ ...request, max_tokens: 2048 });
    const block = reply.content.find((b) => b.type === "tool_use");
    if (reply.stop_reason !== "tool_use" || !block || block.name !== tool.name) throw new Error("Missing tool result");
    return block.input;
  };
}

export function schema(properties: Record<string, unknown>) {
  return { type: "object" as const, properties, additionalProperties: false, required: Object.keys(properties) };
}

export function tool(name: string, properties: Record<string, unknown>): Tool {
  return { name, strict: true, input_schema: schema(properties) };
}

export const string = { type: "string" };
export const strings = { type: "array", items: string };
