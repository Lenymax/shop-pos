# shop-pos
Shop Inventory management, Financial Analysis and Real time Financial Risk Assessment.

## Shop profiles

Before deploying the shop profile editor, apply [`migrations/0001_shop_profile.sql`](./migrations/0001_shop_profile.sql) to the Neon database configured by `DATABASE_URL`. It adds a case-insensitive unique username for each shop. Members can then set their shop name and app handle under **Settings → Shop Details**; the handle is not used to sign in.

## Admin console

The admin console is available at `/admin.html` and uses the same Clerk sign-in as the shop app. Admin API calls are authorized server-side against the `ADMIN_CLERK_USER_IDS` Worker secret; signing in without an allowlisted Clerk user ID does not grant admin access. Add the administrator Clerk user ID(s), comma-separated, to that secret in the Cloudflare Worker settings (or run `npx wrangler secret put ADMIN_CLERK_USER_IDS`). Do not put admin IDs or credentials in browser code.

Apply [`migrations/0002_admin_management.sql`](./migrations/0002_admin_management.sql) to Neon before using the console. It adds subscription plan/status and archive fields plus an auditable subscription payment ledger. Payment entries are manual records only: verify the M-Pesa transaction or other proof before marking a payment received. There is no automatic payment-provider verification configured.

The console can record a verified payment, update plan and expiry, suspend/reactivate subscriptions, and archive/restore shop accounts. Archiving blocks the shop's cloud API access while preserving its Clerk login, sales, inventory, and product images. Password help points owners to Clerk's self-service **Forgot password?** flow; administrators do not set or view owner passwords.

The console reads shops created in Neon. Existing shop/payment data held only in the legacy Google Apps Script registry is not automatically imported; those payment records should be reconciled before relying on the new "No payment record" status.

## GitHub deployment

The GitHub Actions workflow deploys the Worker on pushes to `main`. Before it can deploy, add these repository secrets under **Settings → Secrets and variables → Actions**:

- `CLOUDFLARE_API_TOKEN`: a Cloudflare API token with the **Edit Cloudflare Workers** permission, scoped to the account that hosts this Worker.
- `CLOUDFLARE_ACCOUNT_ID`: that Cloudflare account's ID.

Keep the API token in GitHub Secrets; do not commit it to the repository.

## Install DukaPulse on Windows or Android

DukaPulse is an installable Progressive Web App (PWA), so it can be installed from its deployed HTTPS address without a separate app-store build. After opening the site:

- **Windows:** In Microsoft Edge, open **Settings and more → Apps → Install this site as an app**. In Chrome, use **Install DukaPulse** when offered, or **Save and share → Install page as app**.
- **Android:** Open the site in Chrome and tap **Install DukaPulse** when offered, or open the ⋮ menu and choose **Install app** / **Add to Home screen**.

The install action inside DukaPulse appears in browsers that support the PWA install prompt. The app still needs an internet connection for sign-in and cloud sync; its existing local data and offline workflows remain available where implemented.

This installs the web app as an app-like shortcut/window, not a native `.exe` or Play Store APK. For store distribution or native device features, package the web app separately (for example with PWABuilder for Windows or a Trusted Web Activity for Android) and follow each store's publishing requirements.

## DukaPulse marketing page

The public, shareable product page is available at `/dukapulse.html`. Its package and setup CTAs open the app's sign-up tab at `/index.html?mode=sign-up`.

## Business advisor and WhatsApp support

The app's **Business Advisor** uses the Cloudflare Workers AI binding configured in `wrangler.jsonc`; make sure Workers AI is available for the Cloudflare account before deploying. It uses `@cf/meta/llama-3.3-70b-instruct-fp8-fast`. The chat sends the user's question and a minimized 30-day sales/product summary to Cloudflare Workers AI. The generated summary excludes customer names, phone numbers, and receipt details; users should avoid including customer details in chat messages. Locally recorded expenses and debt settlements may only cover the current device. The advisor needs an internet connection and its financial suggestions are informational.

**WhatsApp Support** opens a chat to the configured business number. To change it, update `SUPPORT_WHATSAPP` in `public/index.html` using the international country code and digits only (no `+`, spaces, or punctuation).
