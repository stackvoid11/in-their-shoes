import { describe, expect, it } from "vitest";
import { z } from "zod";
import { FakeProvider } from "@/server/llm/fake";
import { createStructuredClient } from "@/server/llm/structured-client";
import { LlmError, type LlmProvider } from "@/server/llm/types";

const schema = z.object({ answer: z.string().min(1) });
const request = { system: "sys", prompt: "prompt", schema, temperature: 0.5 };
const valid = JSON.stringify({ answer: "yes" });

function clientFor(provider: LlmProvider, timeoutMs = 1000) {
  return createStructuredClient(provider, { timeoutMs });
}

async function expectLlmError(promise: Promise<unknown>, kind: LlmError["kind"]) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(LlmError);
  expect((error as LlmError).kind).toBe(kind);
}

describe("structured LLM client", () => {
  it("returns validated output and sends a JSON schema without the dialect key", async () => {
    const provider = new FakeProvider([valid]);
    await expect(clientFor(provider).generate(request)).resolves.toEqual({ answer: "yes" });
    expect(provider.requests[0].jsonSchema).toMatchObject({ type: "object", required: ["answer"] });
    expect(provider.requests[0].jsonSchema).not.toHaveProperty("$schema");
  });

  it("retries once when the reply is not JSON", async () => {
    const provider = new FakeProvider(["not json", valid]);
    await expect(clientFor(provider).generate(request)).resolves.toEqual({ answer: "yes" });
    expect(provider.requests).toHaveLength(2);
  });

  it("retries once when the reply fails the schema", async () => {
    const provider = new FakeProvider([JSON.stringify({ answer: "" }), valid]);
    await expect(clientFor(provider).generate(request)).resolves.toEqual({ answer: "yes" });
  });

  it("retries once on a transient provider error", async () => {
    const provider = new FakeProvider([new LlmError("transient", "503"), valid]);
    await expect(clientFor(provider).generate(request)).resolves.toEqual({ answer: "yes" });
  });

  it("gives up after the second invalid reply", async () => {
    const provider = new FakeProvider(["{}", "{}", valid]);
    await expectLlmError(clientFor(provider).generate(request), "invalid_output");
    expect(provider.requests).toHaveLength(2);
  });

  it.each(["rate_limited", "fatal"] as const)("does not retry %s errors", async (kind) => {
    const provider = new FakeProvider([new LlmError(kind, "nope"), valid]);
    await expectLlmError(clientFor(provider).generate(request), kind);
    expect(provider.requests).toHaveLength(1);
  });

  it("turns an aborted request into a timeout error without retrying", async () => {
    let calls = 0;
    const hanging: LlmProvider = {
      complete: ({ signal }) => {
        calls++;
        return new Promise((_, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason));
        });
      },
    };
    await expectLlmError(clientFor(hanging, 20).generate(request), "timeout");
    expect(calls).toBe(1);
  });
});
