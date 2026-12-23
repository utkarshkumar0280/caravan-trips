# Put it online, step by step

For Utkarsh. It takes four free accounts and no code. Why it looks like this is in
[ADR-0009](adr/0009-free-hosting.md).

**Two rules before you start**
- If a site asks for a card, stop. We pick another one.
- A key goes from one website straight into the other. Never put one in the repo, a
  pull request, a screenshot or a chat.

Keep a note open on your own computer for the four things you collect:

| # | What | From | To |
| --- | --- | --- | --- |
| A | Your web address, `https://caravan-trips.YOUR-NAME.workers.dev` | Cloudflare | Render |
| B | The database line, `mongodb+srv://…` | Atlas | Render |
| C | The email key | Brevo | Render |
| D | The shared secret | Render | Cloudflare |

The names of buttons change now and then. If one looks different, go by what the
step is for.

## 1. Cloudflare: pick your address

1. Make an account at https://dash.cloudflare.com/sign-up and choose the free plan.
2. Open **Workers & Pages**. It asks you to pick a name for your `workers.dev`
   address, the first time.
3. Your web address will be `https://caravan-trips.` + that name + `.workers.dev`.
   Write it down. That is **A**. It does not work yet.

## 2. MongoDB Atlas: the database

1. Make an account at https://www.mongodb.com/cloud/atlas/register and create a
   **Free** cluster. Pick Singapore if it is offered.
2. **Database Access**, add a user:
   - name `caravan-api`, and let Atlas make a long password
   - specific privileges: `readWrite` on database `caravan`, and `dbAdmin` on
     database `caravan`. The second one lets the app put its own checks inside
     the database.
3. **Network Access**, add `0.0.0.0/0`. Render has no fixed address on the free
   plan, so the long password is the lock.
4. **Connect**, then **Drivers**. Copy the line. Put the password in place of
   `<db_password>`, and write `caravan` before the question mark:

   ```text
   mongodb+srv://caravan-api:PASSWORD@cluster0.xxxxx.mongodb.net/caravan?retryWrites=true
   ```

   That is **B**.

## 3. Brevo: the emails

1. Make an account at https://www.brevo.com.
2. **Senders**: add a sender named `Caravan Trips` with an email address of yours,
   and confirm it with the code it sends you.
3. **SMTP & API**, then **API keys**: make a new key. That is **C**.

## 4. Render: the Python API

1. Make an account at https://render.com with your GitHub, and let it see only
   `caravan-trips`.
2. **New**, **Blueprint**, pick `caravan-trips`. Render reads `render.yaml`.
3. It asks for four values:

   | Name | What to paste |
   | --- | --- |
   | `MONGODB_URI` | **B** |
   | `CARAVAN_WEB_URL` | **A** |
   | `BREVO_API_KEY` | **C** |
   | `MAIL_FROM` | `Caravan Trips <the address you confirmed in Brevo>` |

4. Wait for the first build, then open the service's address with `/health` at the
   end. It should say `{"status":"UP"}`.
5. Open **Environment**, and copy the value of `CARAVAN_PROXY_SECRET`. Render made
   it up. That is **D**. Copy the service's address too,
   `https://caravan-trips-api….onrender.com`.

## 5. Cloudflare: the web app

1. **Workers & Pages**, **Create**, import the repository `caravan-trips`.
2. Fill in:

   | Setting | Value |
   | --- | --- |
   | Name | `caravan-trips` |
   | Root directory | `frontend` |
   | Build command | `pnpm install --frozen-lockfile && pnpm build:online` |
   | Deploy command | `npx wrangler deploy` |

3. When it is deployed, open the Worker's **Settings**, **Variables and Secrets**:

   | Name | Kind | Value |
   | --- | --- | --- |
   | `API_ORIGIN` | Text | Render's address, with no `/` at the end |
   | `CARAVAN_PROXY_SECRET` | Secret | **D** |

## 6. Try it

- [ ] Open **A**. The welcome page shows.
- [ ] Create an account with your real email. If the letter is not there in a
      minute, look in spam, and mark it as not spam.
- [ ] Look at the link before you press it. It should start with your own
      address, **A**.
- [ ] Make a trip, and open its invite link on your phone.
- [ ] In Cloudflare, open the Worker's **Settings**, **Trigger Events**. There is one timer,
      `*/5 * * * *`. It keeps the free server awake, so it notices a missed check-in. It
      comes from `wrangler.jsonc`, so there is nothing to fill in.
- [ ] On your trip's **Safety** page, add a check-in five minutes from now, and don't press
      "I'm OK". You get an email at that time.
- [ ] In Atlas, **Browse Collections**, the trip is under `caravan.trips`.

## 7. The AI, only if you want it

It is off online. A free server is far too small for a model, so there Google would answer,
on the free plan of Gemini. That is a choice for you to make first, because Google may keep
what is asked, let people read it, and learn from it. The app tells everyone this before their
first question, and sends nothing until they say it is fine.

1. Make a free key at [Google AI Studio](https://aistudio.google.com/apikey).
2. In Render, open your service, then **Environment**, and add `AI_PROVIDER` with the value
   `gemini`, and `AI_GEMINI_API_KEY` with your key. Don't put the key anywhere else.
3. Save. Render starts the API again, and "Ask Caravan" shows up on your trips.

To turn it off, delete `AI_PROVIDER`.

## From now on

Merge a pull request, and both sites update by themselves. Render waits until the
tests on GitHub pass.

| You see | What it means |
| --- | --- |
| "Something went wrong on our side. The code is …" | Open Render's **Logs** and search for that code. The line next to it says what broke |
| "The server is waking up" | It was asleep. Wait about a minute. If you see it often, the timer in Cloudflare is not running |
| Render says the free hours are used up | The timer keeps one free server awake all month, about 744 of 750 hours. A second free service on the same account does not fit |
| "API_ORIGIN is missing in Cloudflare" | Step 5.3 is not done |
| "This change came from another website" | `CARAVAN_WEB_URL` on Render is not exactly your address **A** |
| "We could not send the email" | The Brevo key or the sender is wrong. Render's **Logs** say which |
| Brevo writes to you about an unknown address using your key | Brevo can block addresses it has not seen. Render's address changes, so decide in Brevo's security settings whether to allow it |
| Render's build works but `/health` never says UP | The database line, or step 2.3 |

## What was tried, and what was not

The Worker ran in Cloudflare's own runtime on a test machine, in front of the real
API and MongoDB, and a person's path from the emailed link to a saved trip worked.
Nothing has been deployed to a real Cloudflare, Render, Atlas or Brevo account yet,
because those are yours. So the first time, tell me where a step looks different.
