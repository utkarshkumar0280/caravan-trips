# ADR-0008: Who are you? Our own emailed links, not a login server

- Status: Proposed on Dec 23 2026. It becomes Accepted when Utkarsh merges the
  PR that adds it.
- Replaces: the Keycloak recommendation in the founding architecture and in
  the ADR review of Dec 15.
- How sign-in works, step by step: [ADR-0022](0022-sign-in-with-a-single-use-emailed-link.md).

## Context
The founding document planned Keycloak, a separate login server, next to a
Java API. Since then three things changed: the backend moved to Python
(ADR-0018), Utkarsh chose emailed links with no passwords (ADR-0022), and the
app should run on free hosting, where the whole API gets 512 MB of memory.

## Decision
We do sign-in ourselves, in `caravan.services.accounts`. There are three ways
to reach the API, and each one says who is asking:

| Who | How they prove it | Built |
| --- | --- | --- |
| A person in the web app | A session cookie, given after an emailed link | Step 3 |
| A visitor | Nothing. They only get the demo trip | Step 4 |
| An AI client through MCP | A token of its own, never the person's cookie | Step 13 |

**Cookies need protection from other websites** (called CSRF): a browser sends
our cookie along by itself, even when another site started the request. So the
cookie is `SameSite=Lax`, and every change must come from our own web address.

## Why not Keycloak
- It would be the biggest program in the project, to do one job: send a link.
- Free hosting has no room for it.
- We store no passwords, which is the hard and dangerous part a login server
  protects you from.

## What we gave up
- "Continue with Google" and passkeys do not come for free any more. Google
  can be added later as a second way to prove an email address, and it would
  end in the same account and the same cookie.
- Security here is our job. That is why ADR-0022 lists each rule with a test.

## What would change our mind
Company customers who want to use their own login system.
