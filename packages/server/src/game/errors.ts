import { ERROR_CODES, type ErrorCode } from '@avalon/shared';

export class GameError extends Error {
  public readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'GameError';
    this.code = code;
  }

  toJSON() {
    return { code: this.code, message: this.message };
  }
}

export { ERROR_CODES };
