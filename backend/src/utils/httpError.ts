/**
 * An error that carries an HTTP status code and a stable machine-readable code.
 * Controllers throw it; the central error handler turns it into JSON.
 */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "HttpError";
  }
}
