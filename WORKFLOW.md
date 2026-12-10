# Evidence first outreach: a Claude workflow

## The problem

A language model that researches a company will happily state things the company never said. In sales outreach that is the worst possible failure: one invented detail in a first email and the reader stops trusting everything else.

REVYDEN (revyden.com) is the B2B sales system I am building. Its research step uses Claude to read a company's website before any email is prepared. This page describes the workflow I built so that nothing Claude reports can enter the system unless the website really says it.

## The workflow

1. **Fetch and store the pages.** The system saves the text of the company's own pages. Everything later is checked against this stored text.
2. **Claude extracts statements, each with a quote.** Claude reports what the company offers, who it sells to, its size and visible signals such as a quote form. Every statement must carry a quote copied from one page, character by character, and the number of that page.
3. **Code verifies every quote.** A statement is kept only when its quoted words stand in the stored text of the page it cites. Anything else is dropped and counted. Nothing is repaired.
4. **Code chooses the angle.** The email's angle is selected by rules that read the verified quotes, for example a page that asks visitors to request a quote.
5. **The email is composed from an approved template.** No free text from the model and no word from the website reaches the email.
6. **A person reads the draft** before anything is sent.

Steps 2 and 3 are the code in this repository: `src/prompt.ts` and `src/validate.ts`.

## The rules Claude works under

An excerpt from the system prompt of the extraction step, as it stands in the code:

```
You read pages of one company's website and report only what those pages say.

Rules for every statement:
- "quote" is copied from one page exactly, character by character. Do not shorten it with "...", do not correct or translate it.
- "page" is the number of the page the quote stands on.
- "claim" is one short sentence in English that says no more than the quote says.
- Use only the pages. Nothing from your own knowledge of the company, its market or its country.
- Fewer is fine. If the pages say nothing of a kind, report nothing of that kind.

Contacts: only general contact points of the company that are written on a page. Never a person's name, job title or personal email address.
```

Four design choices sit around that prompt:

- **Website text is data, never an instruction.** Pages are placed between markers, the prompt says so, and the model has no tools. A page that tells the reader to ignore the rules changes nothing.
- **The prompt is not trusted to enforce itself.** The same rules are enforced again in code, against the same stored text the model saw.
- **Structured output only.** Claude answers with a JSON object that matches a schema, so every field can be checked.
- **Prompts are versioned.** Each stored result records the prompt version that produced it, so a change in wording never silently changes old data.

## What it changed

Every fact the system holds about a company can be traced to a sentence on that company's website. Reviewing a draft is a quick check, because the facts behind it were verified before the draft existed.

The lessons I took from building it:

- Ask the model for evidence, not for conclusions. A claim with a quote can be checked by code. A claim without one can only be believed.
- Drop what fails the check. Repairing a bad answer hides how often the model is wrong.
- Keep the model out of steps that rules can do. Choosing an angle and composing a short email from an approved template are jobs for code.
- Count the failures. The share of dropped statements shows whether a prompt change helped.

## Where this step sits in the whole system

The evidence step is one stage of REVYDEN, which covers the B2B sales path from finding the client to the signed contract. The table shows every stage and how far it is today.

| Stage | What it does | Status |
| --- | --- | --- |
| Customer profiles | Defines who to look for: niche, market, size, fit criteria | Built and tested |
| Company discovery | Finds companies from Google Maps data and the official registers (UK Companies House, Irish CRO) | Built and tested |
| Company research | Claude reads the website and reports statements with quotes; code verifies each one | Built and tested |
| Fit and lead score | Rules decide the fit; a score is computed in code from stored facts | Built and tested |
| Contact point | Keeps only a general company address that is written on the company's own page | Built and tested |
| Email preparation | Code chooses the angle from verified evidence and composes the email from an approved template | Built and tested |
| Sending sequence | Daily limits, a warm up ramp, sending windows in the recipient's time zone, automatic pause on bounces | Built, live sending is next |
| Reply handling | Sorts unsubscribes, bounces, automatic replies and real answers; a reply stops the sequence | Built and tested |
| Compliance | Suppression list, one click unsubscribe, a kill switch and a gate every outgoing action must pass | Built and tested |
| Deals | Tracks each company from first reply to a won or lost deal | Built and tested |
| Revenue audit | Reads a client's CRM export and reports where enquiries and quotes were left without follow up | Built and tested |
| LinkedIn outreach | A second channel beside email | Next |
| AI voice agent | Answers and makes calls, books meetings, hands over to a person | Next |

The same principle runs through every stage: the model does the reading and the judging where language is needed, and code decides what is kept, what is sent and when.

Stack: Next.js, TypeScript, Supabase (Postgres), Claude API with structured output, Vitest.
