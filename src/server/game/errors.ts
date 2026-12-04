type GameErrorCode = "NOT_FOUND" | "CONFLICT" | "RATE_LIMITED";

export class GameError extends Error {
  constructor(
    readonly code: GameErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "GameError";
  }
}

export const sessionNotFound = () => new GameError("NOT_FOUND", "This session does not exist.");
