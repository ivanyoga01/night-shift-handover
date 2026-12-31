/** Whether the caller gains anything by sending the same request again. */
export type Retry = 'now' | 'later' | 'no';

export interface FieldProblem {
  field: string;
  problem: string;
}

interface Options {
  retry?: Retry;
  fields?: FieldProblem[];
  /** For the logs only. Must not hold input or model output. */
  logDetails?: Record<string, string | number | undefined>;
}

export class HttpError extends Error {
  readonly retry: Retry;
  readonly fields: FieldProblem[] | undefined;
  readonly logDetails: Options['logDetails'];

  constructor(message: string, readonly status: number, readonly code: string, options: Options = {}) {
    super(message);
    this.name = 'HttpError';
    this.retry = options.retry ?? 'no';
    this.fields = options.fields;
    this.logDetails = options.logDetails;
  }
}
