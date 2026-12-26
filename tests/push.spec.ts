import { test, expect } from "@playwright/test";
import { build } from "esbuild";

test.use({ channel: "chrome" });
test("PWA · inscrição, teste, notificação e confirmação única", async ({
  page,
}) => {
  // O bundle de teste fica só em memória e não aponta para contas reais.
  const mocks: Record<string, string> = {
    "./Chart": "export default function Chart(){return null}",
    "firebase/auth": `export function onAuthStateChanged(auth,fn){fn(auth.currentUser)} export function signOut(){}`,
    "virtual:pwa-register": `export function registerSW(){}`,
    "./store": `
      import {empty,fresh} from "./finance";
      export const auth={currentUser:{uid:"demo",getIdToken:async()=>"mock"}};
      export const login=()=>{},needsVerification=()=>false, registerAccount=()=>{},sendConfirmation=()=>{},logout=()=>{},trusted=()=>false;
      export const demo=()=>({data:fresh(),book:empty(),name:"Demo"});
      export function subscribe(uid,update){update(demo());return []}
      export async function sendBlock(){throw Error("Unexpected import")}
      export async function write(uid,d,changes){window.writes.push(...changes)}
    `,
  };
  const result = await build({
    entryPoints: ["src/main.tsx"],
    bundle: true,
    write: false,
    jsx: "automatic",
    loader: { ".css": "empty" },
    define: { "import.meta.env.PROD": "false" },
    plugins: [
      {
        name: "fake-backend",
        setup(b) {
          b.onResolve(
            {
              filter:
                /^(firebase\/auth|virtual:pwa-register|\.\/(store|Chart))$/,
            },
            (a) =>
              a.importer.includes("node_modules")
                ? undefined
                : { namespace: "mock", path: a.path },
          );
          b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
            contents: mocks[a.path],
            resolveDir: process.cwd() + "/src",
          }));
        },
      },
    ],
  });
  await page.addInitScript(() => {
    const w = window as any;
    w.writes = [];
    w.matchMedia = () => ({ matches: true });
    w.Notification = {
      permission: "granted",
      requestPermission: async () => "granted",
    };
    const reg = {
      pushManager: {
        getSubscription: async () => w.sub,
        subscribe: async () =>
          (w.sub = { toJSON: () => ({ endpoint: "mock" }) }),
      },
      getNotifications: async () => [],
    };
    Object.defineProperty(navigator, "serviceWorker", {
      value: Object.assign(new EventTarget(), {
        ready: Promise.resolve(reg),
        getRegistration: async () => reg,
      }),
    });
  });
  let tests = 0;
  await page.route("**/*", (route) => {
    const req = route.request();
    if (req.url() === "https://wallete.test/api/push") {
      if (req.method() === "GET")
        return route.fulfill({ json: { publicKey: "ZmFrZQ" } });
      const body = req.postDataJSON();
      if (body.teste && body.codigo === "fixture") tests++;
      return route.fulfill({
        json: body.subscription ? { code: "fixture" } : { ok: true },
      });
    }
    if (req.url() === "https://wallete.test/")
      return route.fulfill({
        contentType: "text/html",
        body: '<div id="root"></div>',
      });
    return route.abort();
  });
  await page.goto("https://wallete.test/");
  await page.addScriptTag({ content: result.outputFiles[0].text });
  const tap = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await tap("Ajustes");
  await page.getByRole("button", { name: /Configurar Apple Pay/ }).click();
  await tap("Ativar notificações");
  await tap("Enviar notificação de teste");
  await expect.poll(() => tests).toBe(1);
  const notice = async (id: string, test: boolean, uid = "demo") =>
    page.evaluate(
      async ({ id, test, uid }) => {
        const cache = await caches.open("wallete-review-v1");
        await cache.put(
          "/_review/" + id,
          new Response(
            JSON.stringify({
              uid,
              id,
              test,
              text: "42,90;Mercado",
              created: Date.now(),
            }),
          ),
        );
        navigator.serviceWorker.dispatchEvent(
          new MessageEvent("message", { data: { type: "wallete-open", id } }),
        );
      },
      { id, test, uid },
    );
  await notice("one", true);
  await tap("Encerrar teste e voltar ao guia");
  await tap("Fechar");
  await notice("two", false);
  await expect(page.getByLabel("Valor total")).toHaveValue("42,90");
  await expect(page.getByPlaceholder("Ex. Mercado São Luiz")).toHaveValue(
    "Mercado",
  );
  expect(await page.evaluate(() => (window as any).writes)).toEqual([]);
  await tap("Confirmar compra");
  await expect
    .poll(() => page.evaluate(() => (window as any).writes))
    .toMatchObject([
      { id: "push-two", value: { amount: 4290, name: "Mercado", cat: "food" } },
    ]);
  await notice("other", false, "elsewhere");
  await notice("three", false);
  await tap("Ignorar compra");
  await expect(
    page.getByRole("button", { name: /Apple Pay · Revisar/ }),
  ).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).writes.length)).toBe(1);
});
