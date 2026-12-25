# FitDesk v8 — GitHub + automatic subscription backend

## Frontend
Upload the CONTENTS of this folder to the GitHub repository root. `index.html` must be at the root.

## What is included
- FitDesk owner/staff app with top menu only (bottom bar disabled)
- Google login + separate gym data
- Your owner Admin account: `garvitmodak913@gmail.com`
- Admin gym-account list
- Admin-controlled FitDesk subscription pricing
- Automatic lock when `paidUntil` expires
- Razorpay payment flow hooks for automatic activation
- Backend scheduler hooks for subscription reminders
- Member fast check-in without asking the owner for an ID (select/search member on the gym phone)
- Existing one-tap member WhatsApp reminders

## IMPORTANT: automatic features need the backend deployed
GitHub Pages can host the frontend, but it cannot run secure payment webhooks or scheduled WhatsApp messages.
The included `functions/` folder is the Firebase backend.

### Firebase backend secrets
Set these server-side secrets before deploying:
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`
- `WA_TOKEN`
- `WA_PHONE_NUMBER_ID`

Never put these secret values in `config.js` or `index.html`.

### Razorpay
1. Create/verify your Razorpay merchant account.
2. Put the Key ID/Secret into Firebase Functions secrets.
3. Deploy `createRazorpayOrder` and `razorpayWebhook`.
4. Add the deployed `razorpayWebhook` URL in Razorpay Webhooks.
5. Enable payment/order events needed by your Razorpay account.

When a gym owner pays through the FitDesk lock screen, the backend reads the gym UID + plan from the order notes and extends that gym's `paidUntil`. The frontend then unlocks automatically on its next billing check.

### WhatsApp automatic reminders
For true background WhatsApp sending, use a Meta WhatsApp Business Cloud API number and store its token/phone-number ID only as Firebase Functions secrets. The included daily scheduler sends reminders at 7, 3 and 1 day before expiry and after expiry.

### Firestore security
Deploy `firestore.rules`. Only the configured admin email can write subscription billing documents/settings. Each gym can access only its own gym document/parts.

## Demo / member check-in
The member fast check-in is intentionally a local gym-device flow: the member searches/selects their own name. No ID needs to be told to the owner. For unattended self-service kiosks, add a separate member QR/token flow later.
