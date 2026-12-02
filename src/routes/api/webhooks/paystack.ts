import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/webhooks/paystack")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handlePaystackWebhook } = await import("@/lib/tellio-billing.server");
        return handlePaystackWebhook(request);
      },
    },
  },
});
