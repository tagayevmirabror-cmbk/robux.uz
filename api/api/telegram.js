export const config = { api: { bodyParser: false } };

const ADMIN_ID = process.env.ADMIN_ID || "8873148333";

function sbHeaders() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return {
    "Content-Type": "application/json",
    apikey: key,
    Authorization: `Bearer ${key}`,
    Prefer: "return=representation",
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ ok: false });

  const BOT_TOKEN = process.env.BOT_TOKEN;
  const BOT_URL = `https://api.telegram.org/bot${BOT_TOKEN}`;
  const ct = req.headers["content-type"] || "";

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const rawBody = Buffer.concat(chunks);

  // 1) Admin paneldagi status tugmalari -> mijozga xabar
  if (ct.includes("application/json")) {
    const body = JSON.parse(rawBody.toString("utf8") || "{}");
    if (body.action === "status_update") {
      const msgMap = {
        processing: `⏳ Buyurtma #${body.orderId} (${body.productTitle}) qabul qilindi va bajarilmoqda!`,
        done: `✅ Buyurtma #${body.orderId} (${body.productTitle}) bajarildi — Robux tushdi! Rahmat!`,
        canceled: `❌ Buyurtma #${body.orderId} (${body.productTitle}) bekor qilindi. Admin bilan bog'laning.`,
      };
      const text = msgMap[body.status];
      if (text && BOT_TOKEN) {
        await fetch(`${BOT_URL}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: body.buyerId, text }),
        });
      }
    }
    return res.status(200).json({ ok: true });
  }

  // 2) Yangi buyurtma + chek rasmi -> ADMIN_ID ga sendPhoto
  const proxyReq = new Request("http://localhost/api/telegram", {
    method: "POST",
    headers: { "content-type": ct },
    body: rawBody,
  });
  const formData = await proxyReq.formData();

  const orderId = String(formData.get("orderId") || Date.now());
  const productTitle = String(formData.get("productTitle") || "");
  const price = String(formData.get("price") || "");
  const robloxUser = String(formData.get("robloxUser") || "");
  const robloxPass = String(formData.get("robloxPass") || "—");
  const buyerId = String(formData.get("buyerId") || "");
  const buyerName = String(formData.get("buyerName") || "");
  const buyerHandle = String(formData.get("buyerHandle") || "");
  const receipt = formData.get("receipt");

  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    await fetch(`${process.env.SUPABASE_URL}/rest/v1/orders`, {
      method: "POST",
      headers: sbHeaders(),
      body: JSON.stringify({
        id: orderId,
        product_title: productTitle,
        price,
        roblox_user: robloxUser,
        roblox_pass: robloxPass,
        buyer_id: buyerId,
        buyer_name: buyerName,
        buyer_handle: buyerHandle,
        status: "new",
      }),
    });
  }

  const caption =
    `🛒 <b>Yangi buyurtma #${orderId}</b>\n` +
    `💎 Tovar: <b>${productTitle}</b>\n` +
    `💰 Narx: <b>${price}</b>\n` +
    `🎮 Roblox: <code>${robloxUser}</code>\n` +
    `🔑 Parol: <code>${robloxPass}</code>\n` +
    `👤 Mijoz: ${buyerName} (${buyerHandle || "yo'q"}, ID: <code>${buyerId}</code>)`;

  const tgForm = new FormData();
  tgForm.append("chat_id", ADMIN_ID);
  tgForm.append("caption", caption);
  tgForm.append("parse_mode", "HTML");
  if (receipt && typeof receipt === "object") {
    tgForm.append("photo", receipt, receipt.name || "receipt.jpg");
  }

  const tgRes = await fetch(`${BOT_URL}/sendPhoto`, { method: "POST", body: tgForm });
  const tgData = await tgRes.json();
  return res.status(200).json({ ok: tgData.ok, orderId });
}
