import type {
  ApiErrorBody,
  CreateSessionInput,
  ErrorCode,
  SessionDetail,
  SubmitDecisionInput,
  TurningPointsResult,
} from "./schemas";

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly code: ErrorCode,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

async function request<T>(path: string, method: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiClientError("Network error. Check your connection.", "INTERNAL", true);
  }
  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (data as ApiErrorBody | null)?.error;
    throw new ApiClientError(
      error?.message ?? "Something went wrong.",
      error?.code ?? "INTERNAL",
      error?.retryable ?? true,
    );
  }
  return data as T;
}

export const api = {
  suggestTurningPoints: (leaderName: string) =>
    request<TurningPointsResult>("/api/turning-points", "POST", { leaderName }),
  createSession: (input: CreateSessionInput) =>
    request<SessionDetail>("/api/sessions", "POST", input),
  getSession: (id: string) => request<SessionDetail>(`/api/sessions/${id}`, "GET"),
  submitDecision: (id: string, input: SubmitDecisionInput) =>
    request<SessionDetail>(`/api/sessions/${id}/decisions`, "POST", input),
  deleteSession: (id: string) => request<void>(`/api/sessions/${id}`, "DELETE"),
};

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}
