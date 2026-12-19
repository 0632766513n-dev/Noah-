# CyberCobber

*Your mate in cyber safety.* A scam and cyber-safety education business for everyday Australians.

| Folder | What it is |
| --- | --- |
| `public/` | The website (`index.html`), the member web app that also installs on phones (`app.html`, `app.js`, `sw.js`), privacy and terms pages |
| `server.js` | The backend: accounts, login, saved progress, course access, Stripe payment webhook. No dependencies |
| `course/` | The paid course, "The CyberCobber Lockdown": 8 modules, 32 lessons in Markdown |
| `marketing/` | Brand guide, 12 video scripts and rendered videos, 6 carousels, 30-day calendar, ads, emails, DM replies |
| `LAUNCH.md` | The owner's checklist: what is finished and what only you can do |

## Run it

Needs Node.js 22.5 or newer. Nothing to install.

```bash
cd cybercobber
node server.js          # then open http://localhost:3000
```

## Settings (environment variables)

| Variable | Purpose |
| --- | --- |
| `PORT` | Port to listen on (default 3000) |
| `NODE_ENV=production` | Turns on secure cookies and HSTS. Always set this on the live site (which must use HTTPS) |
| `DATA_DIR` | Folder for the SQLite database (default `./data`). Put it on a persistent disk and back it up |
| `STRIPE_PAYMENT_LINK` | The Stripe Payment Link URL for the course. Until set, the buy button says checkout opens soon |
| `STRIPE_WEBHOOK_SECRET` | Signing secret (`whsec_...`) of the Stripe webhook. Needed to unlock the course after payment |
| `PRICE_LABEL` | Price shown on the site (default `A$97`) |

## Taking payments with Stripe

1. In Stripe, create a product "The CyberCobber Lockdown" at A$97 one-off, and create a **Payment Link** for it.
   Set its after-payment redirect to `https://YOURDOMAIN/app#/course`.
2. Add a webhook endpoint `https://YOURDOMAIN/api/stripe/webhook` listening for `checkout.session.completed`.
3. Put the link and the webhook signing secret in the two `STRIPE_` variables and restart.

A buyer is matched to their account by account ID (sent to Stripe automatically) or by email. Someone who pays
before creating an account is unlocked when they sign up with the same email.

## How the "real protection" tools work

- **Security check-up:** 12 weighted questions based on the Australian Cyber Security Centre's core advice, producing a
  score out of 100 and a ranked fix list. Works without an account; signing up saves it.
- **Leaked password checker:** uses the Have I Been Pwned "Pwned Passwords" range API. The password is hashed in the
  browser and only the first five characters of the hash are sent, so nobody (including us) learns the password.
- **Scam message checker:** runs entirely in the browser against rules for common Australian scam scripts. It is a guide,
  not a guarantee, and says so.
- **Help now:** the response steps and Australian contacts (bank, IDCARE, ReportCyber, Scamwatch, AFCA, Lifeline).

## Security notes

Passwords are stored as scrypt hashes; sessions are random tokens stored hashed, in HTTP-only SameSite cookies; login and
signup are rate limited; a strict Content-Security-Policy forbids inline scripts; lesson Markdown is HTML-escaped before
rendering; the Stripe webhook verifies the signature and timestamp. Run behind HTTPS.

## Rebuilding the social media pack

```bash
cd marketing
node tools/make-media.js              # videos, carousels, profile picture, cover
node tools/make-media.js --no-videos  # images only
```

Needs `ffmpeg` and Playwright. To add voiceover, save `v01.mp3` to `v12.mp3` in `marketing/voiceover/` and run it
again: each video is re-timed to its audio.
