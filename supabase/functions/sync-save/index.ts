const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const SAVE_FIELDS = [
  "balance",
  "tapPower",
  "income",
  "tapLevel",
  "minerLevel",
  "criticalLevel",
  "superMinerLevel",
  "prestigeLevel",
  "lastDailyBonus",
  "totalTaps",
  "dailyTaskDate",
  "dailyTaskProgress",
  "dailyTaskClaimed",
  "achievements",
  "lastLoginDate",
  "loginStreak",
  "lastActiveAt",
  "updatedAt",
];
const NUMBER_FIELDS = [
  "tapPower",
  "income",
  "tapLevel",
  "minerLevel",
  "criticalLevel",
  "superMinerLevel",
  "prestigeLevel",
  "totalTaps",
  "dailyTaskProgress",
  "loginStreak",
  "lastActiveAt",
  "updatedAt",
];
const DATE_FIELDS = ["lastDailyBonus", "dailyTaskDate", "lastLoginDate"];
const MAX_AUTH_AGE_SECONDS = 7 * 24 * 60 * 60;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

async function hmacSha256(key: Uint8Array, message: string) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message)));
}

function hexToBytes(value: string) {
  if (!/^[\da-f]{64}$/i.test(value)) return null;
  return new Uint8Array(value.match(/.{2}/g)!.map((byte) => Number.parseInt(byte, 16)));
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left[index] ^ right[index];
  return difference === 0;
}

async function verifyTelegramUser(initData: string, botToken: string) {
  if (initData.length > 10_000) return null;
  const params = new URLSearchParams(initData);
  const values = [...params.entries()];
  if (new Set(values.map(([key]) => key)).size !== values.length) return null;

  const suppliedHash = hexToBytes(params.get("hash") ?? "");
  const authDate = Number(params.get("auth_date"));
  const userValue = params.get("user");
  if (!suppliedHash || !Number.isSafeInteger(authDate) || !userValue) return null;
  const ageSeconds = Math.floor(Date.now() / 1000) - authDate;
  if (ageSeconds < -60 || ageSeconds > MAX_AUTH_AGE_SECONDS) return null;

  let user: unknown;
  try {
    user = JSON.parse(userValue);
  } catch {
    return null;
  }
  if (!user || typeof user !== "object" || !("id" in user)) return null;
  const userId = String((user as { id: unknown }).id);
  if (!/^\d{1,20}$/.test(userId)) return null;

  const dataCheckString = values
    .filter(([key]) => key !== "hash")
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secretKey = await hmacSha256(new TextEncoder().encode(botToken), "WebAppData");
  const calculatedHash = await hmacSha256(secretKey, dataCheckString);
  return constantTimeEqual(suppliedHash, calculatedHash) ? userId : null;
}

function validateSave(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const save: Record<string, unknown> = {};

  if (
    typeof input.balance !== "number"
    || !Number.isFinite(input.balance)
    || input.balance < 0
    || input.balance > Number.MAX_SAFE_INTEGER
  ) return null;
  save.balance = input.balance;

  for (const field of NUMBER_FIELDS) {
    const number = input[field];
    if (typeof number !== "number" || !Number.isSafeInteger(number) || number < 0) return null;
    save[field] = number;
  }
  if ((save.criticalLevel as number) > 10) return null;
  if ((save.prestigeLevel as number) > 1000) return null;
  for (const field of DATE_FIELDS) {
    const date = input[field];
    if (typeof date !== "string" || (date !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(date))) return null;
    save[field] = date;
  }
  if (typeof input.dailyTaskClaimed !== "boolean") return null;
  if (
    !Array.isArray(input.achievements)
    || input.achievements.length > 100
    || input.achievements.some((id) => typeof id !== "string" || id.length > 64)
  ) return null;

  save.dailyTaskClaimed = input.dailyTaskClaimed;
  save.achievements = input.achievements;
  for (const field of SAVE_FIELDS) {
    if (!(field in save)) return null;
  }
  return save;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonResponse({ error: "Invalid request body" }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!botToken || !supabaseUrl || !serviceRoleKey) {
    console.error("Required Supabase or Telegram server configuration is missing");
    return jsonResponse({ error: "Server is not configured" }, 500);
  }
  if (typeof body.initData !== "string") return jsonResponse({ error: "Telegram authorization is required" }, 401);

  const userId = await verifyTelegramUser(body.initData, botToken);
  if (!userId) return jsonResponse({ error: "Telegram authorization is invalid or expired" }, 401);

  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    "Content-Type": "application/json",
  };
  const endpoint = `${supabaseUrl}/rest/v1/telegram_game_saves`;

  try {
    if (body.action === "load") {
      const query = new URLSearchParams({ select: "save_data", telegram_user_id: `eq.${userId}` });
      const response = await fetch(`${endpoint}?${query}`, { headers });
      if (!response.ok) throw new Error(`Save lookup failed with HTTP ${response.status}`);
      const rows = await response.json();
      return jsonResponse({ save: rows[0]?.save_data ?? null });
    }

    if (body.action === "save") {
      const save = validateSave(body.save);
      if (!save) return jsonResponse({ error: "Save data is invalid" }, 400);
      const response = await fetch(`${endpoint}?on_conflict=telegram_user_id`, {
        method: "POST",
        headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ telegram_user_id: userId, save_data: save }),
      });
      if (!response.ok) throw new Error(`Save write failed with HTTP ${response.status}`);
      return jsonResponse({ saved: true });
    }

    return jsonResponse({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("Cloud save request failed:", error);
    return jsonResponse({ error: "Cloud save service is unavailable" }, 502);
  }
});
