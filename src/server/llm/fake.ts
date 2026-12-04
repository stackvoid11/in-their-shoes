import type { LlmProvider, RawCompletionRequest } from "./types";

type Responder = (request: RawCompletionRequest) => string | Error;

/**
 * Test double for a provider. Each call takes the next scripted reply; once the
 * script runs out, the fallback responder is used. Errors in the script are thrown.
 */
export class FakeProvider implements LlmProvider {
  readonly requests: RawCompletionRequest[] = [];
  readonly script: Array<string | Error>;

  constructor(
    script: Array<string | Error> = [],
    private readonly fallback?: Responder,
  ) {
    this.script = [...script];
  }

  async complete(request: RawCompletionRequest): Promise<string> {
    this.requests.push(request);
    const reply = this.script.length > 0 ? this.script.shift() : this.fallback?.(request);
    if (reply === undefined) throw new Error("FakeProvider: no reply scripted");
    if (reply instanceof Error) throw reply;
    return reply;
  }
}
