/** Clothsy error code → our HTTP status, shopper-safe copy, and the documented retry rule. */
export type ErrorInfo = { http: number; message: string; retryable: boolean };

export const CLOTHSY_ERRORS: Record<string, ErrorInfo> = {
  MISSING_IDEMPOTENCY_KEY: { http: 500, message: "We couldn't start this try-on. Please try again.", retryable: false },
  INVALID_IMAGE_URL: { http: 500, message: "We couldn't read one of the images.", retryable: false },
  IMAGE_DOWNLOAD_FAILED: { http: 502, message: "We couldn't read one of the images.", retryable: false },
  UNSUPPORTED_IMAGE: { http: 400, message: "Please use a JPEG or PNG photo.", retryable: false },
  INVALID_IMAGE_ID: { http: 409, message: "Your photo expired. Please add it again.", retryable: false },
  INVALID_API_KEY: { http: 503, message: "Live try-on is not configured right now.", retryable: false },
  INSUFFICIENT_CREDITS: { http: 402, message: "Live try-ons are paused: the credit allowance is used up. You can still watch recorded results.", retryable: false },
  CONSENT_REQUIRED: { http: 403, message: "We need your consent before processing a photo.", retryable: false },
  NOT_FOUND: { http: 404, message: "That try-on could not be found.", retryable: false },
  METHOD_NOT_ALLOWED: { http: 500, message: "Something went wrong on our side.", retryable: false },
  IMAGE_TOO_LARGE: { http: 413, message: "That photo is too large. Please use one under 4 MB.", retryable: false },
  PERSON_PHOTO_REJECTED: { http: 422, message: "Please use a clear, well-lit photo of just you, head to feet.", retryable: false },
  IMAGE_REJECTED: { http: 422, message: "That image can't be used for try-on. Please choose a different photo.", retryable: false },
  GARMENT_REJECTED: { http: 422, message: "This piece isn't supported by the try-on engine.", retryable: false },
  RATE_LIMITED: { http: 429, message: "The try-on engine is busy. Your render is waiting in line.", retryable: true },
  INTERNAL_ERROR: { http: 502, message: "The try-on engine hit a problem. Retrying.", retryable: true },
  START_FAILED: { http: 502, message: "The try-on couldn't start. Retrying (no credit used).", retryable: true },
  UNAVAILABLE: { http: 503, message: "Try-on is temporarily unavailable. Retrying shortly.", retryable: true },
  CONNECTION_ERROR: { http: 504, message: "We lost the connection to the try-on engine. Retrying.", retryable: true },
  TRYON_FAILED: { http: 200, message: "The engine couldn't produce a safe result for this one (no credit used).", retryable: false },
};

const UNKNOWN: ErrorInfo = { http: 500, message: "Something went wrong with this try-on.", retryable: false };

export function describeError(code: string | null | undefined): ErrorInfo {
  return (code && CLOTHSY_ERRORS[code]) || UNKNOWN;
}

/** Extract a code from an SDK error (or anything thrown). */
export function errorCode(e: unknown): string {
  if (e && typeof e === "object" && "code" in e && typeof (e as { code: unknown }).code === "string") {
    const code = (e as { code: string }).code;
    if (code === "CONNECTION_ERROR" || code === "TIMEOUT") return "CONNECTION_ERROR";
    return code;
  }
  return "UNKNOWN";
}
