# CyberCobber launch checklist

## The business in one page

- **Name:** CyberCobber ("cobber" = mate). Tagline: *Your mate in cyber safety.*
- **Name check (19 Dec 2026):** `cybercobber.com` and `cybercobber.com.au` both came back as not registered in the
  domain registries, and a web search found no existing business using the name. Not checked: the trade mark
  register (search "cybercobber" at IP Australia, free) and social handles (checked when the accounts are created).
- **Niche:** everyday Australians, 35 to 70: parents, retirees, sole traders. Australia first, then other countries by
  swapping the statistics, agencies and phone numbers.
- **Offer:** free 5-minute Security Check-up and tools (lead magnet), then "The CyberCobber Lockdown" course.
- **Price:** A$97 one-off, 30-day money-back guarantee. For comparison, the University of Tasmania's "Cyber safe"
  short course is listed at $225 and AI Group's 2-hour Cyber Security Essentials from $207; government material is free.
  A$97 sits under the paid courses while the personal fix list and app justify charging at all.
- **Funnel:** short video or carousel, then link in bio, then free check-up (score and fix list), then free account
  (saves results, unlocks lesson 1), then course purchase, with a 5-email follow-up for people who opted in.

## What is finished

- Website, member login, web app that installs on phones, and backend (`README.md` explains how to run it).
- The full course: 8 modules, 32 lessons, each ending in a "Do this now" checklist.
- 12 short vertical videos with captions (`marketing/videos/`), currently silent: see "Voiceover" below.
- 6 carousels (42 slides), profile picture, Facebook cover (`marketing/carousels/`, `marketing/brand-assets/`).
- 30-day posting calendar, captions, bios, 5 ad variants, 5-email welcome sequence, 8 saved DM replies.
- Draft privacy policy and terms.

## What only you can do

1. **Register the business.** Get an ABN (free at abr.gov.au), and register the business name with ASIC. A `.com.au`
   domain needs an ABN. Register for GST once turnover reaches $75,000.
2. **Buy the domains** `cybercobber.com` and `cybercobber.com.au`.
3. **Host the site.** Any host that runs Node.js 22 with a persistent disk and HTTPS. Set the variables in `README.md`.
4. **Connect Stripe** (steps in `README.md`). Stripe was not signed in during the build, so checkout is switched off
   and the buy button says "Checkout opens soon".
5. **Fill in the legal pages.** `public/privacy.html` and `public/terms.html` have `[BRACKETED]` placeholders and a red
   draft notice. Have them reviewed. The footer and email footer need your legal name and ABN.
6. **Have the course reviewed** by someone with cyber security experience before selling it. It was written against
   official Australian guidance, but menu names change and you are the one making the promise to customers.
7. **Create the social accounts** `@cybercobber` on Instagram, Facebook, TikTok. Each needs your phone or email
   verification. Then connect them to Metricool so posts can be scheduled.
8. **Voiceover.** The ElevenLabs account is on the free plan with no credits left (they reset on 24 Dec 2026, to 10,000
   characters, enough for roughly 15 of these scripts). Suggested Australian voices: "Rachel - Warm" for Mel and
   "Maurice - Deep Australian Bloke" for Davo. Save the audio as `marketing/voiceover/v01.mp3` etc. and run
   `node tools/make-media.js`.
9. **AI presenter video.** The Higgsfield connection in this workspace is read-only, so no talking-avatar footage was
   generated. Add the full Higgsfield connector (higgsfield.ai/mcp) or make the avatar in your tool of choice, using the
   scripts in `marketing/video-scripts.json`. Keep the "AI presenter" label on screen and switch on the platform's
   AI-generated content label when uploading.
10. **Answer messages yourself.** The saved replies say a real team member reads DMs. That has to be true.

## Rules that keep the business safe

- Use only statistics you can source. Every number in the pack comes from the National Anti-Scam Centre's Targeting Scams
  report 2025 or ASD's Annual Cyber Threat Report 2024-25.
- No invented testimonials, customer counts, countdown timers or "only 3 left". Misleading conduct breaches the
  Australian Consumer Law, and it is fatal for a brand that sells trust.
- Never imply government or bank endorsement, and never use their logos in videos.
- Only email people who ticked the opt-in box, and include an unsubscribe link (Spam Act 2003).
- Do not start paid ads until checkout, legal pages and refunds are working.
