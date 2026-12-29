import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";

const MODEL = process.env.ANTHROPIC_OCR_MODEL || "claude-opus-5-6";
/** AI features run only when the school has set up its own API key on the server. */
export const aiReady = () => Boolean(process.env.ANTHROPIC_API_KEY);

/** One request answered as JSON in the given shape. Throws `${code}_KEY`, `_BUSY` or `_FAILED`, which the interface can explain. */
export async function ask(schema: z.ZodType, content: Anthropic.Beta.BetaContentBlockParam[], code: "OCR" | "AI"): Promise<{ text: string; model: string }> {
  let reply;
  try {
    reply = await new Anthropic().beta.messages
      .stream({
        model: MODEL,
        max_tokens: 64000,
        thinking: { type: "adaptive" },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium", format: zodOutputFormat(schema) },
        messages: [{ role: "user", content }],
      })
      .finalMessage();
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) throw new Error(`${code}_KEY`);
    if (error instanceof Anthropic.RateLimitError) throw new Error(`${code}_BUSY`);
    console.error(error);
    throw new Error(`${code}_FAILED`);
  }
  if (reply.stop_reason !== "end_turn") throw new Error(`${code}_FAILED`);
  return { text: reply.content.map((c) => (c.type === "text" ? c.text : "")).join(""), model: reply.model };
}
