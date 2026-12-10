# Evidence extraction sample

A language model reads a company's website pages and reports what they say: what the company sells, who it sells to, its size, visible signals, and general contact points. This module decides what of that answer is kept.

The rule is one sentence: **a statement is kept only when its quote appears in the stored text of the page it cites.** Everything else is dropped and counted, never repaired.

## What the code does

- `src/schema.ts` - the shape of the model's answer (statement kinds, contact types, limits) and its JSON schema for structured output.
- `src/prompt.ts` - builds the instructions and the pages given to the model. Page text is untrusted data: it goes between `<page>` markers, a page cannot close its own marker, and the instructions never contain page text.
- `src/validate.ts` - checks the answer against the stored pages:
  - a statement's quote must stand on the page it cites (ignoring spacing and letter case); the stored quote is cut from the page itself, so it is always the page's own words, never the model's copy of them;
  - a quote that is too short, too long, on the wrong page or on a page that was not given is dropped with its reason;
  - a "buyers" statement must say who the buyers are;
  - a contact is kept only when it is written on the cited page, and only a general mailbox (such as `info@` or `sales@`), never an address that may be a person's;
  - duplicates and anything over the limits are dropped; fields outside the schema are not kept; an answer that is not the agreed shape keeps nothing.
- `src/email.ts` - normalizes one email address.

The code makes no network or API call. The model is not part of this sample: the tests write the model's answers themselves.

## Run the tests

Requires Node.js 22.

```
npm install
npm test
```

`npm run typecheck` checks the types with TypeScript.

## Notes

- This code is an extract from a private project. It is shared as a sample, not as a maintained library.
- Every company, page, address and phone number in the tests is made up.

Shared as a work sample from a private project. All rights reserved.
