// Servidor de desenvolvimento local: sobe o site (Vite) e as MESMAS funções da pasta /api que rodam na Vercel.
// Uso: npm run dev   (precisa de um arquivo .env com SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY)
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

import catalog from "./api/catalog.ts";
import store from "./api/store.ts";
import adminUsers from "./api/admin/users.ts";
import asaasCreate from "./api/asaas/create-payment.ts";
import asaasWebhook from "./api/asaas/webhook.ts";
import emailOrder from "./api/email/order.ts";
import emailStatus from "./api/email/status-update.ts";
import notifyOrder from "./api/notify/order.ts";
import pushSubscribe from "./api/push/subscribe.ts";
import instagram from "./api/instagram.ts";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "10mb" }));

  app.get("/api/health", (_req, res) => { res.json({ status: "ok" }); });

  const routes: Record<string, (req: any, res: any) => any> = {
    "/api/catalog": catalog,
    "/api/store": store,
    "/api/admin/users": adminUsers,
    "/api/asaas/create-payment": asaasCreate,
    "/api/asaas/webhook": asaasWebhook,
    "/api/email/order": emailOrder,
    "/api/email/status-update": emailStatus,
    "/api/notify/order": notifyOrder,
    "/api/push/subscribe": pushSubscribe,
    "/api/instagram": instagram,
  };
  for (const [route, handler] of Object.entries(routes)) {
    app.all(route, (req, res) => Promise.resolve(handler(req, res)).catch((e) => {
      console.error(route, e);
      if (!res.headersSent) res.status(500).json({ error: "Erro interno" });
    }));
  }

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => { res.sendFile(path.join(distPath, "index.html")); });
  }

  app.listen(PORT, "0.0.0.0", () => { console.log(`Servidor em http://localhost:${PORT}`); });
}

startServer();
