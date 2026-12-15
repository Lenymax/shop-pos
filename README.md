# shop-pos
Shop Inventory management, Financial Analysis and Real time Financial Risk Assessment.

## Shop profiles

Before deploying the shop profile editor, apply [`migrations/0001_shop_profile.sql`](./migrations/0001_shop_profile.sql) to the Neon database configured by `DATABASE_URL`. It adds a case-insensitive unique username for each shop. Members can then set their shop name and app handle under **Settings → Shop Details**; the handle is not used to sign in.
