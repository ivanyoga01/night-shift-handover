import { HttpError } from '../common/http-error.js';

/** Only a server error or a network error can be over a moment later. Quota, key, timeout and output errors are not. */
export const isShortFailure = (cause: unknown): boolean => {
  const { name, status, cause: inner } = (cause ?? {}) as { name?: unknown; status?: unknown; cause?: { code?: unknown } };
  if (typeof status === 'number') return status >= 500;
  if (name === 'APIConnectionError') return true;
  // The SDK passes on a connection that is lost during the answer as a TypeError, with the reason inside.
  const code = inner?.code;
  return name === 'TypeError' && typeof code === 'string' && /^(UND_ERR_|E[A-Z])/.test(code) && !/TIME/.test(code);
};

/** Turns any model failure into a safe error. The cause can hold log text or a key, so its message is not used. */
export const modelFailure = (cause: unknown): HttpError => {
  const { name, status } = (cause ?? {}) as { name?: unknown; status?: unknown };
  const upstreamStatus = typeof status === 'number' ? status : undefined;
  const logDetails = { cause: typeof name === 'string' ? name : 'unknown', upstreamStatus };
  const fail = (code: string, message: string, retry: 'now' | 'later' | 'no') =>
    new HttpError(message, 502, code, { retry, logDetails });

  if (name === 'ModelNotConfigured' || (upstreamStatus !== undefined && [400, 401, 403, 404].includes(upstreamStatus))) {
    return fail('MODEL_MISCONFIGURED', 'The free-text log could not be read because the service is not set up correctly.', 'no');
  }
  if (upstreamStatus === 429) {
    return fail('MODEL_QUOTA', 'The free-text log could not be read because the usage limit of the model is reached.', 'later');
  }
  if (name === 'ModelTimeout' || name === 'AbortError' || name === 'RequestTimeoutError') {
    return fail('MODEL_TIMEOUT', 'Reading the free-text log took too long.', 'now');
  }
  if (name === 'ModelIncomplete' || name === 'SyntaxError' || name === 'ZodError' || name === '$ZodError') {
    return fail('MODEL_INVALID_OUTPUT', 'The free-text log could not be read reliably.', 'now');
  }
  return fail('MODEL_UNAVAILABLE', 'The free-text log could not be read because the model did not respond.', 'now');
};
