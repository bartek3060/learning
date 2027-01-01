export class CacheUnavailableError extends Error {
  constructor(cause: unknown) {
    super('Cache unavailable', { cause });
  }
}
