# shop-pos
Shop Inventory management, Financial Analysis and Real time Financial Risk Assessment.

## Shop profiles

Before deploying the shop profile editor, apply [`migrations/0001_shop_profile.sql`](./migrations/0001_shop_profile.sql) to the Neon database configured by `DATABASE_URL`. It adds a case-insensitive unique username for each shop. Members can then set their shop name and app handle under **Settings → Shop Details**; the handle is not used to sign in.

## GitHub deployment

The GitHub Actions workflow deploys the Worker on pushes to `main`. Before it can deploy, add these repository secrets under **Settings → Secrets and variables → Actions**:

- `CLOUDFLARE_API_TOKEN`: a Cloudflare API token with the **Edit Cloudflare Workers** permission, scoped to the account that hosts this Worker.
- `CLOUDFLARE_ACCOUNT_ID`: that Cloudflare account's ID.

Keep the API token in GitHub Secrets; do not commit it to the repository.
