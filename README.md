# shop-pos
Shop Inventory management, Financial Analysis and Real time Financial Risk Assessment.

## Shop profiles

Before deploying the shop profile editor, apply [`migrations/0001_shop_profile.sql`](./migrations/0001_shop_profile.sql) to the Neon database configured by `DATABASE_URL`. It adds a case-insensitive unique username for each shop. Members can then set their shop name and app handle under **Settings → Shop Details**; the handle is not used to sign in.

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

The app's **Business Advisor** uses the Cloudflare Workers AI binding configured in `wrangler.jsonc`; make sure Workers AI is available for the Cloudflare account before deploying. It uses `@cf/meta/llama-3.1-8b-instruct`. The chat sends the user's question and a minimized 30-day sales/product summary to Cloudflare Workers AI. The generated summary excludes customer names, phone numbers, and receipt details; users should avoid including customer details in chat messages. Locally recorded expenses and debt settlements may only cover the current device. The advisor needs an internet connection and its financial suggestions are informational.

**WhatsApp Support** opens a chat to the configured business number. To change it, update `SUPPORT_WHATSAPP` in `public/index.html` using the international country code and digits only (no `+`, spaces, or punctuation).
