// Result of normalizing one value. A failure carries a reason, never an
// invented value: unknown data stays unknown.

export type NormalizeFailure =
  | "empty" // nothing was given; not a problem, the field is simply unknown
  | "invalid" // given, but not a usable value of this kind
  | "too_long"; // longer than the stored field allows; never cut silently

export type Normalized<T> = { ok: true; value: T } | { ok: false; reason: NormalizeFailure };

export function ok<T>(value: T): Normalized<T> {
  return { ok: true, value };
}

export function fail(reason: NormalizeFailure): { ok: false; reason: NormalizeFailure } {
  return { ok: false, reason };
}

// \s also covers tabs, new lines, no-break spaces and the byte order mark
// that CSV exports often start with.
const WHITESPACE = /\s+/g;
// Control characters and zero-width characters that are invisible but would
// make two equal-looking values different.
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f​-‍⁠]/g;

/** Trimmed text with single spaces and no invisible characters. Not a string → "". */
export function cleanText(raw: string | null | undefined): string {
  if (typeof raw !== "string") return "";
  return raw.replace(WHITESPACE, " ").replace(INVISIBLE, "").replace(WHITESPACE, " ").trim();
}

// The shape of one email address, plus characters that only appear when a
// field holds a list, a display name or a mailto query.
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const NOT_ONE_ADDRESS = /[,;<>()[\]\\"?]/;
const MAX_LENGTH = 320;

/** One business email address in lowercase, the form in which it is stored. */
export function normalizeEmail(raw: string | null | undefined): Normalized<string> {
  const text = cleanText(raw);
  if (!text) return fail("empty");

  const email = text.replace(/^mailto:/i, "").toLowerCase();
  if (email.length > MAX_LENGTH) return fail("too_long");
  if (NOT_ONE_ADDRESS.test(email) || !EMAIL.test(email)) return fail("invalid");
  return ok(email);
}
