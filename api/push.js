import { randomUUID } from "node:crypto";
import { sendNotification } from "web-push";
import { createRemoteJWKSet, jwtVerify, EncryptJWT, jwtDecrypt } from "jose";

const project = "wallete-73e8e";
const firebaseKeys = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);
const scope = { issuer: "wallete", audience: "apple-review" };
const providers = new Set([
  "web.push.apple.com",
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
]);
function validSubscription(sub) {
  if (typeof sub?.endpoint !== "string" || sub.endpoint.length > 1024)
    return false;
  const url = URL.parse(sub.endpoint);
  return (
    url &&
    url.protocol === "https:" &&
    providers.has(url.hostname) &&
    !url.port &&
    !url.username &&
    !url.password &&
    !url.hash &&
    /^\/[\w/-]+(:[\w-]+)?$/.test(url.pathname) &&
    !url.search &&
    /^[\w-]{87}$/.test(sub.keys?.p256dh) &&
    /^[\w-]{22}$/.test(sub.keys?.auth)
  );
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const fail = (status, error) => res.status(status).json({ error });
  if (!process.env.WALLETE_WEB_PUSH) return fail(503, "unavailable");
  const { publicKey, privateKey, secret } = JSON.parse(
    process.env.WALLETE_WEB_PUSH,
  );
  if (req.method === "GET") return res.status(200).json({ publicKey });
  if (req.method !== "POST") return fail(405, "post");
  if (!/^application\/json\b/i.test(req.headers["content-type"] || ""))
    return fail(415, "json");
  const body = req.body;
  if (!body || typeof body !== "object" || JSON.stringify(body).length > 6000)
    return fail(400, "input");
  const key = Buffer.from(secret, "base64url");
  if (body.subscription) {
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    if (!token) return fail(401, "login");
    let uid;
    try {
      const { payload } = await jwtVerify(token, firebaseKeys, {
        algorithms: ["RS256"],
        issuer: "https://securetoken.google.com/" + project,
        audience: project,
        requiredClaims: ["exp", "iat", "sub", "auth_time"],
      });
      if (
        !payload.sub ||
        payload.sub.length > 128 ||
        (!payload.email_verified &&
          !String(payload.email).endsWith("@wallete.local"))
      )
        return fail(403, "verify");
      uid = payload.sub;
    } catch {
      return fail(401, "login");
    }
    if (!validSubscription(body.subscription)) return fail(400, "device");
    const {
      endpoint,
      keys: { p256dh, auth },
    } = body.subscription;
    // Capability for this subscription only. No Firebase credentials travel to Shortcuts.
    const code = await new EncryptJWT({
      sub: uid,
      subscription: { endpoint, keys: { p256dh, auth } },
      details: body.details === true,
    })
      .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
      .setAudience(scope.audience)
      .setIssuer(scope.issuer)
      .setIssuedAt()
      .setExpirationTime("365d")
      .encrypt(key);
    return res.status(200).json({ code });
  }
  const { codigo, compra } = body;
  if (typeof codigo !== "string" || !codigo || codigo.length > 3200)
    return fail(401, "code");
  let channel;
  try {
    channel = (
      await jwtDecrypt(codigo, key, {
        ...scope,
        keyManagementAlgorithms: ["dir"],
        contentEncryptionAlgorithms: ["A256GCM"],
        requiredClaims: ["exp", "sub"],
      })
    ).payload;
  } catch {
    return fail(401, "code");
  }
  if (!validSubscription(channel.subscription)) return fail(401, "code");
  const test = body.teste === true;
  const text = test ? "42,90;Mercado São Luiz" : compra;
  if (
    typeof text !== "string" ||
    text.length > 280 ||
    !text.includes(";") ||
    !text.replace(/[;\s]/g, "")
  )
    return fail(400, "compra");
  const payload = JSON.stringify({
    id: randomUUID(),
    uid: channel.sub,
    text,
    details: channel.details,
    test,
    created: Date.now(),
  });
  try {
    await sendNotification(channel.subscription, payload, {
      TTL: 3600,
      urgency: "high",
      timeout: 8000,
      vapidDetails: {
        publicKey,
        privateKey,
        subject: "https://wallete.vercel.app/",
      },
    });
    return res.status(202).json({ ok: true });
  } catch (e) {
    return [404, 410].includes(e.statusCode)
      ? fail(410, "expired")
      : fail(502, "delivery");
  }
}
