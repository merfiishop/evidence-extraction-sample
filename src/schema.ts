// What the AI may say about a company after reading its stored pages: a list
// of statements and general contact points, each with the exact words of a
// page and the page they stand on. Pure code, no API call.
//
// AI output is a suggestion: this file is the shape it must have; validate.ts
// checks every item against the stored page text and drops what the pages do
// not say. Nothing here is a fact about a company until it passed that check.

/** Changes with every change of the instructions or the shape: stored with each result. */
export const EVIDENCE_PROMPT_VERSION = "2026-12-04.3";

/**
 * - offer:   what the company makes or sells;
 * - buyers:  who it sells to (only companies that sell to other businesses are targets);
 * - size:    what the site says about its size (people, sites, years, volumes);
 * - signal:  something visible that may matter later (hiring, a new site, export, a trade portal, an online shop).
 */
export const STATEMENT_KINDS = ["offer", "buyers", "size", "signal"] as const;
export type StatementKind = (typeof STATEMENT_KINDS)[number];

/** Who a "buyers" statement says the company sells to. Never "unknown": no statement is the way to say that. */
export const SELLS_TO = ["businesses", "consumers", "both"] as const;
export type StatedBuyers = (typeof SELLS_TO)[number];

/** General contact points only. A person's name, job title or personal address is not collected. */
export const CONTACT_TYPES = ["email", "phone"] as const;
export type ContactType = (typeof CONTACT_TYPES)[number];

/** Also what bounds the length, and so the cost, of an answer. */
export const MAX_STATEMENTS = 20;
export const MAX_CONTACTS = 10;
export const MAX_CLAIM_CHARS = 300;
export const MIN_QUOTE_CHARS = 12;
export const MAX_QUOTE_CHARS = 400;

/** One page given to the model: a stored page with text. */
export interface EvidencePage {
  /** The page's position in its read (0 is the first page). The model cites this number. */
  position: number;
  kind: string;
  url: string;
  /** Text of a website: untrusted input. */
  text: string;
}

export interface ValidStatement {
  kind: StatementKind;
  /** The model's short wording. An AI summary: shown as such, never as the site's words. */
  claim: string;
  /** The words as they stand in the stored page text (taken from the page, not from the model). */
  quote: string;
  page: number;
  /** Only for "buyers". */
  sellsTo: StatedBuyers | null;
}

export interface ValidContact {
  type: ContactType;
  /** A general address in lowercase, or a phone number as the page writes it. */
  value: string;
  page: number;
}

export type DropReason =
  /** The quoted words are not in the cited page: the statement may be invented. */
  | "quote_not_found"
  | "page_unknown"
  | "quote_too_short"
  | "quote_too_long"
  | "field_invalid"
  /** An address that looks like a person's. */
  | "personal_address"
  /** A contact value that is not written on the cited page. */
  | "value_not_on_page"
  | "duplicate"
  | "over_limit";

export interface Dropped {
  list: "statements" | "contacts";
  index: number;
  reason: DropReason;
}

/**
 * The JSON schema of the answer (for structured output). The check in
 * validate.ts does not rely on the provider enforcing it.
 */
export const EXTRACTION_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["statements", "contacts"],
  properties: {
    statements: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "claim", "quote", "page", "sellsTo"],
        properties: {
          kind: { type: "string", enum: [...STATEMENT_KINDS] },
          claim: { type: "string" },
          quote: { type: "string" },
          page: { type: "integer" },
          sellsTo: { anyOf: [{ type: "string", enum: [...SELLS_TO] }, { type: "null" }] },
        },
      },
    },
    contacts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "value", "page"],
        properties: {
          type: { type: "string", enum: [...CONTACT_TYPES] },
          value: { type: "string" },
          page: { type: "integer" },
        },
      },
    },
  },
} as const;
