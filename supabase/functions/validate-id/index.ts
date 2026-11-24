import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { inputSchema, validateInput } from "./validation.ts";

const configuredOrigin = Deno.env.get("APP_ORIGIN");
const rateLimitWindowMs = 60_000;
const rateLimit = 30;

function getCorsHeaders(requestOrigin: string | null): Record<string, string> {
  const origin = configuredOrigin
    ? requestOrigin === configuredOrigin ? configuredOrigin : "null"
    : "*";
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
    "Vary": "Origin",
  };
}

function jsonResponse(
  requestOrigin: string | null,
  body: Record<string, unknown>,
  status = 200,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(requestOrigin),
      "Content-Type": "application/json",
    },
  });
}

async function hashIp(ip: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ip));
  return Array.from(new Uint8Array(signature), (byte: number) => byte.toString(16).padStart(2, "0")).join("");
}

function getClientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")?.trim()
    || "unknown";
}

async function isRateLimited(request: Request): Promise<boolean> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) throw new Error("Server configuration unavailable");

  const ipHash = await hashIp(getClientIp(request), serviceRoleKey);
  const currentWindow = new Date(Math.floor(Date.now() / rateLimitWindowMs) * rateLimitWindowMs).toISOString();
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await supabase.rpc("increment_validation_rate_limit", {
    p_ip_hash: ipHash,
    p_window_start: currentWindow,
    p_limit: rateLimit,
  });
  if (error || typeof data !== "boolean") throw new Error("Rate limit unavailable");
  return !data;
}

Deno.serve(async (request: Request) => {
  const requestOrigin = request.headers.get("Origin");
  const corsHeaders = getCorsHeaders(requestOrigin);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const forwardedProtocol = request.headers.get("x-forwarded-proto");
    if (forwardedProtocol && forwardedProtocol !== "https") {
      return jsonResponse(requestOrigin, { error: "Secure connections are required." }, 400);
    }
    if (request.method !== "POST") {
      return jsonResponse(requestOrigin, { error: "Only POST requests are supported." }, 405);
    }
    if (configuredOrigin && requestOrigin !== configuredOrigin) {
      return jsonResponse(requestOrigin, { error: "This application origin is not allowed." }, 403);
    }
    if (await isRateLimited(request)) {
      return jsonResponse(requestOrigin, { error: "Too many requests. Please try again shortly." }, 429);
    }

    const body: unknown = await request.json();
    const parsed = inputSchema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse(requestOrigin, { error: "Please check the submitted fields." }, 400);
    }

    return jsonResponse(requestOrigin, validateInput(parsed.data));
  } catch {
    return jsonResponse(requestOrigin, { error: "Unable to process this validation request." }, 500);
  }
});
