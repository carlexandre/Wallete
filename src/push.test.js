import { it, expect, vi, afterEach } from "vitest";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as webpush from "web-push";
vi.mock("web-push", async (original) => ({
  ...(await original()),
  sendNotification: vi.fn(),
}));
import { jwtVerify } from "jose";
import handler from "../api/push.js";
vi.mock("jose", async (original) => ({
  ...(await original()),
  jwtVerify: vi.fn(),
}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
const request = async (body, token = false) => {
  const res = {
    setHeader() {},
    status(status) {
      this.code = status;
      return this;
    },
    json(data) {
      return { status: this.code, data };
    },
  };
  return handler(
    {
      method: body ? "POST" : "GET",
      body,
      headers: {
        "content-type": "application/json",
        authorization: token ? "Bearer teste" : undefined,
      },
    },
    res,
  );
};
it("exige login, limita o destino e entrega para o aparelho vinculado sem expor credenciais", async () => {
  const vapid = webpush.generateVAPIDKeys();
  vi.stubEnv(
    "WALLETE_WEB_PUSH",
    JSON.stringify({ ...vapid, secret: randomBytes(32).toString("base64url") }),
  );
  expect((await request()).data).toEqual({ publicKey: vapid.publicKey });
  const subscription = {
    endpoint: "https://web.push.apple.com/Qexample",
    keys: {
      p256dh: webpush.generateVAPIDKeys().publicKey,
      auth: randomBytes(16).toString("base64url"),
    },
  };
  const send = webpush.sendNotification.mockResolvedValue({});
  expect((await request({ subscription })).status).toBe(401);
  jwtVerify.mockResolvedValue({
    payload: { sub: "user-a", email: "user@wallete.local" },
  });
  expect(
    (
      await request(
        {
          subscription: {
            ...subscription,
            endpoint: "https://example.com/abc",
          },
        },
        true,
      )
    ).status,
  ).toBe(400);
  const {
    data: { code: codigo },
  } = await request({ subscription }, true);
  expect(codigo).toBeTruthy();
  const compra = "R$ 34,90;Café";
  expect((await request({ codigo: "invalido", compra })).status).toBe(401);
  expect((await request({ codigo, compra: ";" })).status).toBe(400);
  expect(send).not.toHaveBeenCalled();
  expect(
    (await request({ codigo, compra, uid: "user-b", details: true })).status,
  ).toBe(202);
  const [sub, body, opts] = send.mock.calls[0];
  expect(sub).toEqual(subscription);
  expect(JSON.parse(body)).toMatchObject({
    text: compra,
    uid: "user-a",
    test: false,
    details: false,
  });
  const packet = webpush.generateRequestDetails(sub, body, opts);
  expect(packet.body.toString()).not.toContain("Café");
  expect((await request({ codigo, teste: true })).status).toBe(202);
  expect(JSON.parse(send.mock.calls[1][1]).test).toBe(true);
  send.mockRejectedValueOnce({ statusCode: 410 });
  expect((await request({ codigo, compra })).status).toBe(410);
});
it("mostra aviso discreto e abre a revisão pelo ID, em janela nova ou existente", async () => {
  const events = {},
    openWindow = vi.fn(),
    postMessage = vi.fn(),
    showNotification = vi.fn(),
    put = vi.fn();
  const self = {
    location: { origin: "https://wallete.test" },
    registration: { showNotification },
    clients: { matchAll: vi.fn().mockResolvedValue([]), openWindow },
    addEventListener: (name, fn) => (events[name] = fn),
  };
  runInNewContext(readFileSync("public/push-worker.js", "utf8"), {
    self,
    URL,
    Response,
    caches: { open: async () => ({ keys: async () => [], put }) },
  });
  const row = {
    id: "id1",
    uid: "user-a",
    text: "34,90;Café",
    created: Date.now(),
    details: false,
  };
  let wait;
  const waitUntil = (p) => (wait = p);
  events.push({ data: { json: () => row }, waitUntil });
  await wait;
  expect(await put.mock.calls[0][1].json()).toEqual(row);
  const notice = showNotification.mock.calls[0][1];
  expect(JSON.stringify(notice)).not.toContain("Café");
  const click = () =>
    events.notificationclick({
      notification: { ...notice, close() {} },
      waitUntil,
    });
  click();
  await wait;
  expect(openWindow).toHaveBeenCalledWith("/?push=id1");
  self.clients.matchAll.mockResolvedValue([
    { url: self.location.origin + "/", focus: async () => ({ postMessage }) },
  ]);
  click();
  await wait;
  expect(postMessage).toHaveBeenCalledWith({ type: "wallete-open", id: "id1" });
});
