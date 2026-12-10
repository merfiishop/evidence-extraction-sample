// The check between what the AI answered and what is kept: the guard against
// "AI invents a fact". Pure code. The rule is one sentence: a statement is
// kept only when its quoted words stand in the stored text of the page it
// cites. Everything else is dropped and counted, never repaired.
//
// What is kept as the quote is cut out of the page text itself, so the stored
// words are always the website's, in the website's spelling - never the
// model's copy of them.

import { normalizeEmail } from "./email";
import {
  CONTACT_TYPES,
  MAX_CLAIM_CHARS,
  MAX_CONTACTS,
  MAX_QUOTE_CHARS,
  MAX_STATEMENTS,
  MIN_QUOTE_CHARS,
  SELLS_TO,
  STATEMENT_KINDS,
  type ContactType,
  type DropReason,
  type Dropped,
  type EvidencePage,
  type StatedBuyers,
  type StatementKind,
  type ValidContact,
  type ValidStatement,
} from "./schema";

export type Validation =
  | { ok: true; statements: ValidStatement[]; contacts: ValidContact[]; dropped: Dropped[] }
  /** The answer is not the agreed shape at all: nothing is kept. */
  | { ok: false; error: "output_invalid" };

// Mailboxes of a company, not of a person. A local part outside this list
// ("john", "j.smith", "anna.de.vries") may be a person's address and is dropped.
const GENERAL_MAILBOXES = new Set([
  "info", "contact", "hello", "hi", "office", "mail", "post", "enquiries", "enquiry", "inquiries", "inquiry", "sales", "trade", "orders", "order",
  "support", "service", "customerservice", "customercare", "help", "admin", "reception", "general", "team", "studio", "showroom", "shop", "store",
  "export", "projects", "contract", "contracts", "commercial", "b2b", "business", "quotes", "quote", "accounts", "marketing", "press",
  "verkoop", "kantoor", "klantenservice", "zakelijk", "hallo", "welkom", "administratie", "offerte", "bestellingen",
]);

/** One space for every run of white space, composed characters, lowercase: for finding words, not for storing them. */
function fold(text: string): { folded: string; map: number[] } {
  // map[i] = index in the original text of the i-th character of `folded`.
  const map: number[] = [];
  let folded = "";
  let space = true; // leading white space is dropped
  for (let i = 0; i < text.length; i++) {
    const character = text[i];
    if (/\s/.test(character)) {
      if (!space) {
        folded += " ";
        map.push(i);
        space = true;
      }
      continue;
    }
    const lower = character.toLowerCase();
    // A character whose lowercase form is longer would shift the map: keep it as it is.
    folded += lower.length === 1 ? lower : character;
    map.push(i);
    space = false;
  }
  if (folded.endsWith(" ")) {
    folded = folded.slice(0, -1);
    map.pop();
  }
  return { folded, map };
}

/** The words of `quote` as they stand in `pageText`, or null when they are not there. */
export function findQuote(pageText: string, quote: string): string | null {
  const needle = fold(quote.normalize("NFC")).folded;
  if (needle === "") return null;
  const page = fold(pageText);
  const at = page.folded.indexOf(needle);
  if (at === -1) return null;
  const start = page.map[at];
  const end = page.map[at + needle.length - 1] + 1;
  return pageText.slice(start, end).replace(/\s+/g, " ");
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const digits = (text: string) => text.replace(/\D/g, "");

function checkStatement(item: unknown, pages: ReadonlyMap<number, EvidencePage>): ValidStatement | DropReason {
  if (!isRecord(item)) return "field_invalid";
  const { kind, claim, quote, page, sellsTo } = item;
  if (typeof kind !== "string" || !(STATEMENT_KINDS as readonly string[]).includes(kind)) return "field_invalid";
  if (typeof claim !== "string" || typeof quote !== "string" || typeof page !== "number" || !Number.isInteger(page)) return "field_invalid";
  const cleanClaim = claim.replace(/\s+/g, " ").trim();
  if (cleanClaim === "" || cleanClaim.length > MAX_CLAIM_CHARS) return "field_invalid";
  let buyers: StatedBuyers | null = null;
  if (kind === "buyers") {
    if (typeof sellsTo !== "string" || !(SELLS_TO as readonly string[]).includes(sellsTo)) return "field_invalid";
    buyers = sellsTo as StatedBuyers;
  }
  const source = pages.get(page);
  if (!source) return "page_unknown";
  const trimmed = quote.replace(/\s+/g, " ").trim();
  if (trimmed.length < MIN_QUOTE_CHARS) return "quote_too_short";
  if (trimmed.length > MAX_QUOTE_CHARS) return "quote_too_long";
  const found = findQuote(source.text, trimmed);
  if (found === null) return "quote_not_found";
  return { kind: kind as StatementKind, claim: cleanClaim, quote: found, page, sellsTo: buyers };
}

function checkContact(item: unknown, pages: ReadonlyMap<number, EvidencePage>): ValidContact | DropReason {
  if (!isRecord(item)) return "field_invalid";
  const { type, value, page } = item;
  if (typeof type !== "string" || !(CONTACT_TYPES as readonly string[]).includes(type)) return "field_invalid";
  if (typeof value !== "string" || typeof page !== "number" || !Number.isInteger(page)) return "field_invalid";
  const source = pages.get(page);
  if (!source) return "page_unknown";

  if (type === "email") {
    const email = normalizeEmail(value);
    if (!email.ok) return "field_invalid";
    if (!source.text.toLowerCase().includes(email.value)) return "value_not_on_page";
    const mailbox = email.value.slice(0, email.value.indexOf("@")).replace(/[._-]/g, "");
    if (!GENERAL_MAILBOXES.has(mailbox)) return "personal_address";
    return { type: "email", value: email.value, page };
  }
  // A phone number: its digits must stand on the page in the same order, and what is kept is the page's own writing of it.
  const wanted = digits(value);
  if (wanted.length < 7 || wanted.length > 15) return "field_invalid";
  const written = /\+?\d[\d\s().\/-]{5,24}\d/g;
  for (const match of source.text.matchAll(written)) {
    const candidate = digits(match[0]);
    if (candidate === wanted || candidate.endsWith(wanted) || wanted.endsWith(candidate)) {
      if (Math.min(candidate.length, wanted.length) >= 7) return { type: "phone" as ContactType, value: match[0].replace(/\s+/g, " ").trim(), page };
    }
  }
  return "value_not_on_page";
}

/**
 * Keeps what the pages say and drops the rest. `raw` is the model's answer as
 * parsed JSON; `pages` are the stored pages that were given to the model.
 */
export function validateExtraction(raw: unknown, pages: readonly EvidencePage[]): Validation {
  if (!isRecord(raw) || !Array.isArray(raw.statements) || !Array.isArray(raw.contacts)) return { ok: false, error: "output_invalid" };
  const byPosition = new Map(pages.map((page) => [page.position, page]));
  const dropped: Dropped[] = [];

  const statements: ValidStatement[] = [];
  const seenStatements = new Set<string>();
  raw.statements.forEach((item, index) => {
    if (index >= MAX_STATEMENTS) return void dropped.push({ list: "statements", index, reason: "over_limit" });
    const result = checkStatement(item, byPosition);
    if (typeof result === "string") return void dropped.push({ list: "statements", index, reason: result });
    const key = `${result.kind}|${result.page}|${result.quote.toLowerCase()}`;
    if (seenStatements.has(key)) return void dropped.push({ list: "statements", index, reason: "duplicate" });
    seenStatements.add(key);
    statements.push(result);
  });

  const contacts: ValidContact[] = [];
  const seenContacts = new Set<string>();
  raw.contacts.forEach((item, index) => {
    if (index >= MAX_CONTACTS) return void dropped.push({ list: "contacts", index, reason: "over_limit" });
    const result = checkContact(item, byPosition);
    if (typeof result === "string") return void dropped.push({ list: "contacts", index, reason: result });
    const key = `${result.type}|${result.type === "phone" ? digits(result.value) : result.value}`;
    if (seenContacts.has(key)) return void dropped.push({ list: "contacts", index, reason: "duplicate" });
    seenContacts.add(key);
    contacts.push(result);
  });

  return { ok: true, statements, contacts, dropped };
}
