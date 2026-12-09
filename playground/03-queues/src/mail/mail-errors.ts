export class MailServerUnavailableError extends Error {
  readonly status = 503;
}

export class MailRejectedError extends Error {
  readonly status = 400;
}
