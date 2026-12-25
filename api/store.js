const ADMIN_ID = process.env.ADMIN_ID || "8873148333";

function sbHeaders() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return {
    "Content-Type": "application/json",
    apikey: key,
    Authorization: `Bearer ${key}`,
  };
}

export default async function handler(req, res) {
  const baseUrl = process.env.SUPABASE_URL;
  if (!baseUrl || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(500).json({ ok: false, error: "SUPABASE_ENV_MISSING" });
  }

  if (req.method === "GET") {
    const buyerId = req.query.buyerId ? String(req.query.buyerId) : "";
    const isAdmin = buyerId === String(ADMIN_ID);

    const cfgRes = await fetch(`${baseUrl}/rest/v1/store_config?id=eq.1&select=banner,products`, {
      headers: sbHeaders(),
    });
    const cfgRows = await cfgRes.json();
    const cfg = cfgRows?.[0] || { banner: {}, products: [] };

    const ordersUrl = isAdmin
      ? `${baseUrl}/rest/v1/orders?order=created_at.desc`
      : buyerId
      ? `${baseUrl}/rest/v1/orders?buyer_id=eq.${encodeURIComponent(buyerId)}&order=created_at.desc`
      : "";

    let orders = [];
    if (ordersUrl) {
      const ordRes = await fetch(ordersUrl, { headers: sbHeaders() });
      orders = await ordRes.json();
    }

    return res.status(200).json({
      banner: cfg.banner,
      products: cfg.products,
      orders: Array.isArray(orders) ? orders : [],
    });
  }

  if (req.method === "POST") {
    const body = req.body || {};
    if (String(body.adminId) !== String(ADMIN_ID)) {
      return res.status(403).json({ ok: false, error: "FORBIDDEN" });
    }

    if (body.type === "config") {
      await fetch(`${baseUrl}/rest/v1/store_config?id=eq.1`, {
        method: "PATCH",
        headers: sbHeaders(),
        body: JSON.stringify({
          banner: body.banner,
          products: body.products,
          updated_at: new Date().toISOString(),
        }),
      });
      return res.status(200).json({ ok: true });
    }

    if (body.type === "order_status") {
      await fetch(`${baseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(body.orderId)}`, {
        method: "PATCH",
        headers: sbHeaders(),
        body: JSON.stringify({ status: body.status }),
      });
      return res.status(200).json({ ok: true });
    }
  }

  return res.status(405).json({ ok: false });
}
