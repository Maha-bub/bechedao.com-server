// An error with an HTTP status code we choose (404, 403, ...).
// Anything thrown without an AppError is treated as a 500.
export class AppError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}
