// Supabase Edge Function: send-enquiry-notification
// Deploy with: supabase functions deploy send-enquiry-notification
// Set secrets: supabase secrets set RESEND_API_KEY=... ADMIN_NOTIFICATION_EMAIL=whalerex350@gmail.com

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const ADMIN_EMAIL = Deno.env.get("ADMIN_NOTIFICATION_EMAIL") ?? "whalerex350@gmail.com";
const FROM_EMAIL = Deno.env.get("RESEND_FROM_EMAIL") ?? "WHALEREX Portfolio <onboarding@resend.dev>";

serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405 });
  }

  try {
    const enquiry = await req.json();
    if (!RESEND_API_KEY) {
      return new Response(
        JSON.stringify({ status: "not_configured", detail: "RESEND_API_KEY secret is not set." }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [ADMIN_EMAIL],
        reply_to: enquiry.email,
        subject: `New WHALEREX Enquiry: ${enquiry.project_type} — ${enquiry.client_name}`,
        text: [
          `New Client Enquiry Received`,
          `Client Name: ${enquiry.client_name}`,
          `Email: ${enquiry.email}`,
          `Mobile Number: ${enquiry.mobile_number || "Not provided"}`,
          `Project Type: ${enquiry.project_type}`,
          `Submitted At: ${enquiry.created_at}`,
          enquiry.attachment_url ? `Attachment: ${enquiry.attachment_url}` : "",
          "",
          "Project Description:",
          enquiry.project_description,
        ]
          .filter(Boolean)
          .join("\n"),
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return new Response(
        JSON.stringify({ status: "failed", detail: errText }),
        { status: 502, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ status: "sent" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ status: "failed", detail: String(err) }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
