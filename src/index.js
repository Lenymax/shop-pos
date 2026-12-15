import { neon } from "@neondatabase/serverless";
import { verifyToken } from "@clerk/backend";

const ALLOWED_ORIGINS = [
  "https://shop-pos.mwaniki-lenymax.workers.dev",
  "http://localhost:8787",
  "http://localhost:5173"
];

async function verifyClerkAuth(request, env) {
  if (!env.CLERK_SECRET_KEY) {
    return { ok: false, error: "CLERK_SECRET_KEY secret is not configured" };
  }

  const authHeader = request.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return { ok: false, error: "Missing session token" };
  }

  try {
    const claims = await verifyToken(token, {
      secretKey: env.CLERK_SECRET_KEY,
      authorizedParties: ALLOWED_ORIGINS
    });
    return { ok: true, userId: claims.sub, claims };
  } catch (err) {
    return { ok: false, error: "Invalid or expired session token" };
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" }
  });
}

function todayStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return json({ ok: true, service: "dukapulse-api" });
    }

    // 1. Upload product photo to Cloudflare R2 (Clerk protected)
    if (url.pathname === "/api/upload" && request.method === "POST") {
      if (!env.PRODUCT_BUCKET) {
        return json({ ok: false, error: "PRODUCT_BUCKET R2 binding not configured" }, 500);
      }

      const auth = await verifyClerkAuth(request, env);
      if (!auth.ok) {
        return json({ ok: false, error: auth.error, authExpired: true }, 401);
      }

      try {
        const form = await request.formData();
        const file = form.get("image");
        const safeShop = String(auth.userId || "shop").replace(/[^a-zA-Z0-9_-]/g, "") || "shop";
        if (!file || typeof file.arrayBuffer !== "function") {
          return json({ ok: false, error: "No image file provided" }, 400);
        }
        const key = `${safeShop}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
        await env.PRODUCT_BUCKET.put(key, await file.arrayBuffer(), {
          httpMetadata: { contentType: file.type || "image/jpeg" }
        });
        return json({ ok: true, url: `/api/img/${key}` });
      } catch (err) {
        return json({ ok: false, error: err.message || "Failed to upload image" }, 500);
      }
    }

    // 2. Serve stored product photo from Cloudflare R2
    if (url.pathname.startsWith("/api/img/") && request.method === "GET") {
      if (!env.PRODUCT_BUCKET) {
        return new Response("R2 bucket not configured", { status: 500 });
      }
      const key = decodeURIComponent(url.pathname.slice("/api/img/".length));
      if (!key || key.includes("..")) {
        return new Response("Invalid key", { status: 400 });
      }
      const obj = await env.PRODUCT_BUCKET.get(key);
      if (!obj) {
        return new Response("Image not found", { status: 404 });
      }
      const headers = new Headers();
      obj.writeHttpMetadata(headers);
      headers.set("Cache-Control", "public, max-age=86400");
      return new Response(obj.body, { headers });
    }

    // 3. Sync shop data & inventory with Neon Postgres (Clerk protected)
    if (url.pathname === "/api/sync" && request.method === "POST") {
      if (!env.DATABASE_URL) {
        return json({ ok: false, error: "DATABASE_URL secret is not configured in Cloudflare" }, 500);
      }

      const auth = await verifyClerkAuth(request, env);
      if (!auth.ok) {
        return json({ ok: false, error: auth.error, authExpired: true }, 401);
      }

      const sql = neon(env.DATABASE_URL);
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, error: "Invalid JSON body" }, 400);
      }

      const action = body.action || "bootstrap";
      const shopId = auth.userId;
      const payload = body.payload || {};

      try {
        // Ensure shop row exists on first login/sync so foreign keys never fail
        await sql`
          INSERT INTO shops (id, shop_name, currency, expiry_date)
          VALUES (${shopId}, ${shopId}, 'KSh', '2027-12-31')
          ON CONFLICT (id) DO NOTHING
        `;

        if (action === "update_shop_profile") {
          const shopName = String(payload.shopName || "").trim();
          const username = String(payload.username || "").trim().toLowerCase();
          if (!shopName || shopName.length > 80) {
            return json({ ok: false, error: "Shop name must be between 1 and 80 characters" }, 400);
          }
          if (!/^[a-z0-9][a-z0-9_-]{2,29}$/.test(username)) {
            return json({ ok: false, error: "Username must be 3–30 characters and start with a letter or number" }, 400);
          }

          try {
            const [shop] = await sql`
              UPDATE shops
              SET shop_name = ${shopName}, app_username = ${username}
              WHERE id = ${shopId}
              RETURNING id, shop_name, app_username, currency, expiry_date
            `;
            return json({
              ok: true,
              shop: {
                shopId: shop.id,
                shopName: shop.shop_name,
                appUsername: shop.app_username,
                currency: shop.currency,
                expiryDate: shop.expiry_date ? String(shop.expiry_date).slice(0, 10) : "2027-12-31"
              }
            });
          } catch (err) {
            if (err.code === "23505") {
              return json({ ok: false, error: "That app username is already taken. Please choose another." }, 409);
            }
            throw err;
          }
        } else if (action === "add_product") {
          const itemId = "ITM-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 5).toUpperCase();
          await sql`
            INSERT INTO inventory (item_id, shop_id, name, category, buy_price, sell_price, stock, reorder_level, image_url)
            VALUES (
              ${itemId},
              ${shopId},
              ${String(payload.name || "").trim()},
              ${String(payload.category || "General").trim()},
              ${Number(payload.buyPrice || 0)},
              ${Number(payload.sellPrice || 0)},
              ${Number(payload.stock || 0)},
              ${Number(payload.reorderLevel ?? 10)},
              ${String(payload.image || "")}
            )
          `;
        } else if (action === "edit_product") {
          await sql`
            UPDATE inventory
            SET
              name = ${String(payload.name || "").trim()},
              category = ${String(payload.category || "General").trim()},
              buy_price = ${Number(payload.buyPrice || 0)},
              sell_price = ${Number(payload.sellPrice || 0)},
              stock = ${Number(payload.stock || 0)},
              reorder_level = ${Number(payload.reorderLevel ?? 10)},
              image_url = ${String(payload.image || "")},
              updated_at = NOW()
            WHERE item_id = ${String(payload.itemId || "")} AND shop_id = ${shopId}
          `;
        } else if (action === "restock_product") {
          await sql`
            UPDATE inventory
            SET stock = stock + ${Number(payload.addQty || 0)}, updated_at = NOW()
            WHERE item_id = ${String(payload.itemId || "")} AND shop_id = ${shopId}
          `;
        } else if (action === "delete_product") {
          await sql`
            DELETE FROM inventory
            WHERE item_id = ${String(payload.itemId || "")} AND shop_id = ${shopId}
          `;
        } else if (action === "sync_sales") {
          const receipts = Array.isArray(payload.receipts) ? payload.receipts : [];
          for (const r of receipts) {
            const items = Array.isArray(r.items) ? r.items : [];
            await sql`
              INSERT INTO receipts (
                receipt_id, shop_id, sale_date, sale_time, payment_mode,
                discount, customer_name, customer_phone, items
              )
              VALUES (
                ${String(r.receiptId)},
                ${shopId},
                ${String(r.date || todayStr())},
                ${String(r.time || "00:00:00")},
                ${String(r.paymentMode || "Cash")},
                ${Number(r.discount || 0)},
                ${String(r.customer || "")},
                ${String(r.customerPhone || "")},
                ${JSON.stringify(items)}
              )
              ON CONFLICT (receipt_id) DO NOTHING
            `;

            for (const line of items) {
              const qty = Number(line.qty || 0);
              if (line.itemId && qty > 0) {
                await sql`
                  UPDATE inventory
                  SET stock = GREATEST(0, stock - ${qty}), updated_at = NOW()
                  WHERE item_id = ${String(line.itemId)} AND shop_id = ${shopId}
                `;
              }
            }
          }
        }

        // Fetch shop metadata and latest inventory
        const [shopRow] = await sql`
          SELECT id, shop_name, app_username, currency, expiry_date
          FROM shops
          WHERE id = ${shopId}
        `;

        const invRows = await sql`
          SELECT item_id, name, category, buy_price, sell_price, stock, reorder_level, image_url
          FROM inventory
          WHERE shop_id = ${shopId}
          ORDER BY name ASC
        `;

        const inventory = invRows.map(row => {
          const stock = Number(row.stock || 0);
          const reorderLevel = Number(row.reorder_level ?? 10);
          return {
            itemId: row.item_id,
            name: row.name,
            category: row.category || "General",
            buyPrice: Number(row.buy_price || 0),
            sellPrice: Number(row.sell_price || 0),
            stock,
            reorderLevel,
            status: stock <= reorderLevel ? "LOW STOCK" : "IN STOCK",
            image: row.image_url || ""
          };
        });

        // Compute today's revenue & profit from receipts
        const tDate = todayStr();
        const todaySales = await sql`
          SELECT payment_mode, items
          FROM receipts
          WHERE shop_id = ${shopId} AND sale_date = ${tDate}
        `;

        let revenue = 0;
        let profit = 0;
        for (const r of todaySales) {
          if (r.payment_mode === "Debt") continue;
          const items = Array.isArray(r.items) ? r.items : JSON.parse(r.items || "[]");
          for (const it of items) {
            const q = Number(it.qty || 0);
            const sp = Number(it.sellPrice || 0);
            const bp = Number(it.buyPrice || 0);
            revenue += q * sp;
            profit += (sp - bp) * q;
          }
        }

        return json({
          ok: true,
          shop: {
            shopId: shopRow ? shopRow.id : shopId,
            shopName: shopRow ? shopRow.shop_name : shopId,
            appUsername: shopRow ? shopRow.app_username : "",
            currency: shopRow ? shopRow.currency : "KSh",
            expiryDate: shopRow && shopRow.expiry_date ? String(shopRow.expiry_date).slice(0, 10) : "2027-12-31"
          },
          inventory,
          dailyStats: {
            date: tDate,
            revenue: Math.round(revenue * 100) / 100,
            profit: Math.round(profit * 100) / 100,
            count: todaySales.length,
            byPayment: {}
          }
        });
      } catch (err) {
        return json({ ok: false, error: err.message || "Database query failed" }, 500);
      }
    }

    return new Response("Not found", { status: 404 });
  }
};
