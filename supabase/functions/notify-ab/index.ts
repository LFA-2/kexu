// Tells linked people about 1A2B: that you set today's number, or that you solved theirs.
// The player's browser calls this right after the matching RPC succeeds; the service
// role is needed because nobody may read someone else's subscriptions.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.48.1";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json" },
  });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function taipeiToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
}

type Sub = { id: number; endpoint: string; p256dh: string; auth: string };

async function send(admin: ReturnType<typeof createClient>, userIds: string[], payload: string) {
  if (userIds.length === 0) return 0;
  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("user_id", userIds);
  if (!subs?.length) return 0;

  const stale: number[] = [];
  let sent = 0;
  await Promise.all(
    (subs as Sub[]).map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
        );
        sent++;
      } catch (err) {
        // 404/410: the app was deleted or its data cleared, so drop the subscription.
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) stale.push(sub.id);
        else console.error("push failed", status, err);
      }
    }),
  );
  if (stale.length) await admin.from("push_subscriptions").delete().in("id", stale);
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const subject = Deno.env.get("VAPID_SUBJECT");
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  if (!subject || !publicKey || !privateKey) return json({ error: "vapid keys missing" }, 500);
  webpush.setVapidDetails(subject, publicKey, privateKey);

  const authorization = req.headers.get("Authorization");
  if (!authorization) return json({ error: "unauthorized" }, 401);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const { data: caller } = await admin.auth.getUser(authorization.replace(/^Bearer /, ""));
  const callerId = caller.user?.id;
  if (!callerId) return json({ error: "unauthorized" }, 401);

  let kind = "";
  let target = "";
  try {
    const body = (await req.json()) as { kind?: unknown; target?: unknown };
    kind = typeof body.kind === "string" ? body.kind : "";
    target = typeof body.target === "string" ? body.target : "";
  } catch {
    return json({ error: "bad request" }, 400);
  }
  if (kind !== "secret" && kind !== "solved") return json({ error: "bad request" }, 400);
  if (kind === "solved" && !UUID.test(target)) return json({ error: "bad request" }, 400);

  const today = taipeiToday();
  const { data: profile } = await admin.from("profiles").select("display_name").eq("id", callerId).single();
  const name = profile?.display_name?.trim() || "對方";

  if (kind === "secret") {
    const { data: secret } = await admin
      .from("daily_secrets")
      .select("user_id")
      .eq("user_id", callerId)
      .eq("day", today)
      .maybeSingle();
    if (!secret) return json({ error: "forbidden" }, 403);

    const { data: links } = await admin
      .from("links")
      .select("requester, addressee")
      .eq("status", "accepted")
      .or(`requester.eq.${callerId},addressee.eq.${callerId}`);
    const recipients = (links ?? []).map((l) => (l.requester === callerId ? l.addressee : l.requester));
    const sent = await send(
      admin,
      recipients,
      JSON.stringify({
        title: "1A2B",
        body: `${name}設定了今天的數字`,
        tag: `ab-secret-${today}-${callerId}`,
      }),
    );
    return json({ sent });
  }

  const { data: guesses } = await admin
    .from("ab_guesses")
    .select("a")
    .eq("day", today)
    .eq("guesser", callerId)
    .eq("owner", target);
  if (!guesses?.some((g) => g.a === 4)) return json({ error: "forbidden" }, 403);

  const sent = await send(
    admin,
    [target],
    JSON.stringify({
      title: "1A2B",
      body: `${name}解出了你的數字，用了 ${guesses.length} 次`,
      tag: `ab-solved-${today}-${callerId}`,
    }),
  );
  return json({ sent });
});
