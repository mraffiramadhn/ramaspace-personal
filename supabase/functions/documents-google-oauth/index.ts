import { createClient } from "npm:@supabase/supabase-js@2.105.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const APP_ORIGIN = "https://personal.ramaspace.my.id";
const APP_RETURN = APP_ORIGIN + "/doc/";
const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE = "https://oauth2.googleapis.com/revoke";
const SCOPES = ["https://www.googleapis.com/auth/drive.file"];

function json(data: unknown, status = 200, origin = APP_ORIGIN) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": origin,
      "Vary": "Origin",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    },
  });
}
function redirect(url: string) {
  return Response.redirect(url, 302);
}
function bytesToB64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function b64ToBytes(value: string) {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}
function randomState() {
  return bytesToB64(crypto.getRandomValues(new Uint8Array(32)))
    .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
async function sha256(value: string) {
  return bytesToB64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}
function getPublishableKey() {
  const map = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (map) {
    try { const parsed = JSON.parse(map); if (parsed.default) return parsed.default; } catch { /* fallback */ }
  }
  const legacy = Deno.env.get("SUPABASE_ANON_KEY");
  if (legacy) return legacy;
  throw new Error("Supabase publishable key is not configured.");
}
function getSecretKey() {
  const map = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (map) {
    try { const parsed = JSON.parse(map); if (parsed.default) return parsed.default; } catch { /* fallback */ }
  }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  throw new Error("Supabase backend secret key is not configured.");
}
function getAdmin() {
  return createClient(SUPABASE_URL, getSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
function getTokenEncryptionKey() {
  const raw = Deno.env.get("DOCUMENTS_TOKEN_ENCRYPTION_KEY");
  if (!raw) throw new Error("Documents token encryption key is not configured.");
  const bytes = b64ToBytes(raw);
  if (bytes.length !== 32) throw new Error("Documents token encryption key must be base64 for exactly 32 random bytes.");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function encryptRefreshToken(token: string) {
  const key = await getTokenEncryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(token));
  return { encrypted_refresh_token: bytesToB64(new Uint8Array(encrypted)), refresh_token_iv: bytesToB64(iv) };
}
async function decryptRefreshToken(ciphertext: string, ivValue: string) {
  const key = await getTokenEncryptionKey();
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b64ToBytes(ivValue) }, key, b64ToBytes(ciphertext),
  );
  return new TextDecoder().decode(plain);
}
function getGoogleConfig() {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  const redirectUri = Deno.env.get("GOOGLE_REDIRECT_URI");
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("Google OAuth credentials are not configured.");
  }
  const expected = SUPABASE_URL + "/functions/v1/documents-google-oauth/callback";
  if (redirectUri !== expected) throw new Error("GOOGLE_REDIRECT_URI does not match the Documents OAuth callback URL.");
  return { clientId, clientSecret, redirectUri };
}
async function authenticatedUser(req: Request) {
  const authorization = req.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Error("Authentication required.");
  const token = match[1];
  const client = createClient(SUPABASE_URL, getPublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: "Bearer " + token } },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw new Error("RamaSpace session is invalid or expired.");
  return data.user;
}
async function callback(req: Request) {
  const url = new URL(req.url);
  const googleError = url.searchParams.get("error");
  if (googleError) return redirect(APP_RETURN + "?google=cancelled");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || state.length > 256) return redirect(APP_RETURN + "?google=invalid");
  try {
    const stateHash = await sha256(state);
    const admin = getAdmin();
    const { data: stateRow, error: stateError } = await admin
      .from("documents_google_oauth_states")
      .delete()
      .eq("state_hash", stateHash)
      .gt("expires_at", new Date().toISOString())
      .select("user_id")
      .maybeSingle();
    if (stateError || !stateRow?.user_id) return redirect(APP_RETURN + "?google=expired");
    const { clientId, clientSecret, redirectUri } = getGoogleConfig();
    const body = new URLSearchParams({
      code, client_id: clientId, client_secret: clientSecret,
      redirect_uri: redirectUri, grant_type: "authorization_code",
    });
    const tokenResponse = await fetch(GOOGLE_TOKEN, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const tokens = await tokenResponse.json();
    if (!tokenResponse.ok || !tokens.access_token) {
      console.error("Google token exchange failed:", tokens.error || tokenResponse.status);
      return redirect(APP_RETURN + "?google=failed");
    }
    const { data: existing, error: existingError } = await admin
      .from("documents_google_tokens")
      .select("encrypted_refresh_token,refresh_token_iv,drive_folder_id")
      .eq("user_id", stateRow.user_id)
      .maybeSingle();
    if (existingError) throw existingError;
    let encrypted = existing?.encrypted_refresh_token
      ? { encrypted_refresh_token: existing.encrypted_refresh_token, refresh_token_iv: existing.refresh_token_iv }
      : null;
    if (tokens.refresh_token) encrypted = await encryptRefreshToken(tokens.refresh_token);
    if (!encrypted) return redirect(APP_RETURN + "?google=reauthorize");
    const grantedScopes = String(tokens.scope || SCOPES.join(" ")).split(" ").filter(Boolean);
    if (!SCOPES.every((scope) => grantedScopes.includes(scope))) {
      return redirect(APP_RETURN + "?google=scope");
    }
    const { error: saveError } = await admin.from("documents_google_tokens").upsert({
      user_id: stateRow.user_id,
      ...encrypted,
      token_key_version: 1,
      scopes: grantedScopes,
      drive_folder_id: existing?.drive_folder_id || null,
      connected_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if (saveError) throw saveError;
    return redirect(APP_RETURN + "?google=connected");
  } catch (error) {
    console.error("Documents Google OAuth callback error:", error);
    return redirect(APP_RETURN + "?google=failed");
  }
}


async function driveContext(userId: string) {
  const admin = getAdmin();
  const { data: tokenRow, error } = await admin.from("documents_google_tokens")
    .select("encrypted_refresh_token,refresh_token_iv,drive_folder_id")
    .eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!tokenRow) throw new Error("Google Drive belum terhubung.");
  const refreshToken = await decryptRefreshToken(tokenRow.encrypted_refresh_token, tokenRow.refresh_token_iv);
  const { clientId, clientSecret } = getGoogleConfig();
  const response = await fetch(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId, client_secret: clientSecret,
      refresh_token: refreshToken, grant_type: "refresh_token",
    }),
  });
  const tokenData = await response.json();
  if (!response.ok || !tokenData.access_token) {
    console.error("Google access-token refresh failed:", tokenData.error || response.status);
    throw new Error("Sesi Google Drive kedaluwarsa. Putuskan lalu hubungkan kembali akun Google.");
  }
  return { admin, tokenRow, accessToken: tokenData.access_token as string };
}
async function ensureDriveFolder(admin: ReturnType<typeof getAdmin>, tokenRow: any, accessToken: string) {
  if (tokenRow.drive_folder_id) return tokenRow.drive_folder_id as string;
  const response = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "RamaSpace Documents",
      mimeType: "application/vnd.google-apps.folder",
    }),
  });
  const data = await response.json();
  if (!response.ok || !data.id) throw new Error("Folder penyimpanan Google Drive gagal dibuat.");
  const { error } = await admin.from("documents_google_tokens")
    .update({ drive_folder_id: data.id, updated_at: new Date().toISOString() })
    .eq("user_id", tokenRow.user_id);
  if (error) throw error;
  return data.id as string;
}
async function uploadEncryptedDocument(userId: string, payload: any) {
  if (typeof payload.encrypted_blob !== "string" || typeof payload.encrypted_metadata !== "string" ||
      typeof payload.encrypted_metadata_iv !== "string") throw new Error("Data dokumen terenkripsi tidak lengkap.");
  if (payload.encrypted_blob.length > 14_000_000 || payload.encrypted_metadata.length > 100_000) {
    throw new Error("Ukuran dokumen melebihi batas 10 MB.");
  }
  const encryptedBytes = b64ToBytes(payload.encrypted_blob);
  if (encryptedBytes.length < 29 || encryptedBytes.length > 10 * 1024 * 1024 + 64) {
    throw new Error("Ukuran file terenkripsi tidak valid (maksimal 10 MB).");
  }
  const metadataBytes = b64ToBytes(payload.encrypted_metadata);
  const metadataIv = b64ToBytes(payload.encrypted_metadata_iv);
  if (metadataBytes.length < 16 || metadataBytes.length > 64 * 1024 || metadataIv.length !== 12) {
    throw new Error("Metadata terenkripsi tidak valid.");
  }
  const { admin, tokenRow, accessToken } = await driveContext(userId);
  const folderId = await ensureDriveFolder(admin, { ...tokenRow, user_id: userId }, accessToken);
  const boundary = "rs_" + crypto.randomUUID().replaceAll("-", "");
  const driveMetadata = JSON.stringify({
    name: "rs_" + crypto.randomUUID() + ".rsdoc",
    mimeType: "application/octet-stream",
    parents: [folderId],
  });
  const multipartBody = new Blob([
    "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n",
    driveMetadata,
    "\r\n--" + boundary + "\r\nContent-Type: application/octet-stream\r\n\r\n",
    encryptedBytes,
    "\r\n--" + boundary + "--",
  ]);
  const driveResponse = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "multipart/related; boundary=" + boundary,
    },
    body: multipartBody,
  });
  const driveData = await driveResponse.json();
  if (!driveResponse.ok || !driveData.id) {
    console.error("Encrypted Drive upload failed:", driveData.error?.status || driveResponse.status);
    throw new Error("Google Drive gagal menyimpan file terenkripsi.");
  }
  const { data: item, error } = await admin.from("documents_items").insert({
    user_id: userId,
    drive_file_id: driveData.id,
    encrypted_metadata: payload.encrypted_metadata,
    encrypted_metadata_iv: payload.encrypted_metadata_iv,
  }).select("id,drive_file_id,created_at").single();
  if (error) {
    await fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(driveData.id), {
      method: "DELETE", headers: { Authorization: "Bearer " + accessToken },
    }).catch(() => undefined);
    throw error;
  }
  return item;
}
async function downloadEncryptedDocument(userId: string, itemId: string) {
  if (typeof itemId !== "string" || itemId.length > 80) throw new Error("ID dokumen tidak valid.");
  const { admin, accessToken } = await driveContext(userId);
  const { data: item, error } = await admin.from("documents_items")
    .select("drive_file_id").eq("id", itemId).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!item?.drive_file_id) throw new Error("Dokumen tidak ditemukan pada akun ini.");
  const response = await fetch("https://www.googleapis.com/drive/v3/files/" +
    encodeURIComponent(item.drive_file_id) + "?alt=media", {
      headers: { Authorization: "Bearer " + accessToken },
    });
  if (!response.ok) throw new Error("File terenkripsi tidak dapat diunduh dari Google Drive.");
  const declaredLength = Number(response.headers.get("Content-Length") || 0);
  if (declaredLength > 10 * 1024 * 1024 + 64) throw new Error("File melebihi batas ukuran unduhan.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > 10 * 1024 * 1024 + 64) throw new Error("File melebihi batas ukuran unduhan.");
  return { encrypted_blob: bytesToB64(bytes) };
}
async function deleteEncryptedDocument(userId: string, itemId: string) {
  if (typeof itemId !== "string" || itemId.length > 80) throw new Error("ID dokumen tidak valid.");
  const { admin, accessToken } = await driveContext(userId);
  const { data: item, error } = await admin.from("documents_items")
    .select("drive_file_id").eq("id", itemId).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!item?.drive_file_id) throw new Error("Dokumen tidak ditemukan pada akun ini.");
  const response = await fetch("https://www.googleapis.com/drive/v3/files/" +
    encodeURIComponent(item.drive_file_id), {
      method: "DELETE", headers: { Authorization: "Bearer " + accessToken },
    });
  if (!response.ok && response.status !== 404) throw new Error("File di Google Drive gagal dihapus.");
  const { error: deleteError } = await admin.from("documents_items")
    .delete().eq("id", itemId).eq("user_id", userId);
  if (deleteError) throw deleteError;
  return { deleted: true };
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") {
    const origin = req.headers.get("Origin") || "";
    if (origin !== APP_ORIGIN) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": APP_ORIGIN,
        "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Origin",
      },
    });
  }
  if (url.pathname.endsWith("/callback") && req.method === "GET") return callback(req);
  const origin = req.headers.get("Origin") || "";
  if (origin !== APP_ORIGIN) return json({ error: "Origin not allowed." }, 403);
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const user = await authenticatedUser(req);
    const payload = await req.json().catch(() => ({}));
    const action = payload?.action;
    const admin = getAdmin();
    if (action === "start") {
      const { clientId, redirectUri } = getGoogleConfig();
      const state = randomState();
      const stateHash = await sha256(state);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      const { error } = await admin.from("documents_google_oauth_states").insert({
        state_hash: stateHash, user_id: user.id, expires_at: expiresAt,
      });
      if (error) throw error;
      const authUrl = new URL(GOOGLE_AUTH);
      authUrl.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: SCOPES.join(" "),
        access_type: "offline",
        include_granted_scopes: "true",
        prompt: "consent",
        state,
      }).toString();
      return json({ authorization_url: authUrl.toString(), expires_in: 600 });
    }
    if (action === "status") {
      const { data, error } = await admin.from("documents_google_tokens")
        .select("user_id,connected_at,scopes").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      let configured = true;
      try { getGoogleConfig(); await getTokenEncryptionKey(); } catch { configured = false; }
      return json({ connected: Boolean(data), configured, connected_at: data?.connected_at || null, scopes: data?.scopes || [] });
    }
    if (action === "upload") {
      const item = await uploadEncryptedDocument(user.id, payload);
      return json({ item });
    }
    if (action === "download") {
      const result = await downloadEncryptedDocument(user.id, payload.item_id);
      return json(result);
    }
    if (action === "delete") {
      const result = await deleteEncryptedDocument(user.id, payload.item_id);
      return json(result);
    }
    if (action === "disconnect") {
      const { data, error } = await admin.from("documents_google_tokens")
        .select("encrypted_refresh_token,refresh_token_iv")
        .eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      if (data) {
        try {
          const token = await decryptRefreshToken(data.encrypted_refresh_token, data.refresh_token_iv);
          await fetch(GOOGLE_REVOKE, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ token }),
          });
        } catch (revokeError) {
          console.warn("Google token revocation was not confirmed; local token will still be deleted.");
        }
      }
      const { error: deleteError } = await admin.from("documents_google_tokens").delete().eq("user_id", user.id);
      if (deleteError) throw deleteError;
      return json({ disconnected: true });
    }
    return json({ error: "Unknown action." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed.";
    const status = message.includes("Authentication") || message.includes("session") ? 401 : 400;
    console.error("Documents Google OAuth request error:", message);
    return json({ error: status === 401 ? "Silakan masuk kembali ke RamaSpace." : message }, status);
  }
});
