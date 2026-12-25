import { test, expect, devices } from "@playwright/test";

test.use({ browserName: "webkit", channel: undefined });
for (const device of ["iPhone 13", "iPad Pro 11"]) {
  test("Cadastro e confirmação · " + device, async ({ browser }) => {
    const page = await browser.newPage({
      ...devices[device],
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    const root = process.env.TEST_URL || "https://wallete.test";
    const email = "teste@example.com";
    let verified = false,
      sent = 0,
      database = 0,
      profile = "",
      login = "";
    const token = () => {
      const now = Math.floor(Date.now() / 1000);
      return [
        "header",
        Buffer.from(
          JSON.stringify({
            sub: "demo",
            iat: now,
            exp: now + 3600,
            auth_time: now,
            email,
            email_verified: verified,
          }),
        ).toString("base64url"),
        "signature",
      ].join(".");
    };
    await page.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin === root) {
        if (process.env.TEST_URL) return route.continue();
        return route.fulfill({
          path: "dist" + (url.pathname === "/" ? "/index.html" : url.pathname),
        });
      }
      const headers = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
      };
      const reply = (json: unknown) => route.fulfill({ json, headers });
      if (req.method() === "OPTIONS") return reply({});
      if (url.hostname === "firestore.googleapis.com") database++;
      if (url.hostname === "securetoken.googleapis.com")
        return reply({
          access_token: token(),
          expires_in: "3600",
          refresh_token: "demo",
        });
      if (url.hostname !== "identitytoolkit.googleapis.com")
        return route.abort();
      const data = req.postDataJSON();
      const action = url.pathname.split(":").pop();
      if (action === "signInWithPassword") {
        login = data.email;
        return route.fulfill({
          status: 400,
          headers,
          json: { error: { message: "INVALID_LOGIN_CREDENTIALS" } },
        });
      }
      if (action === "sendOobCode") {
        if (data.requestType === "VERIFY_EMAIL") sent++;
        return reply({ email });
      }
      if (action === "update") profile = data.displayName;
      const user = {
        localId: "demo",
        email,
        emailVerified: verified,
        displayName: profile,
        passwordHash: "demo",
      };
      if (action === "lookup") return reply({ users: [user] });
      return reply({
        ...user,
        idToken: token(),
        refreshToken: "demo",
        expiresIn: "3600",
      });
    });
    const tap = (name: string) =>
      page.getByRole("button", { name, exact: true }).tap();
    await page.goto(root);
    await page.locator("[name=name]").fill("usuarioantigo");
    await page.locator("[name=pass]").fill("testonly");
    await tap("Entrar");
    await expect(page.getByRole("alert")).toBeVisible();
    expect(login).toBe("usuarioantigo@wallete.local");
    await tap("Criar conta");
    await page.locator("[name=fullName]").fill("Ana Silva");
    await page.locator("[name=handle]").fill("ana.silva");
    await page.locator("[name=email]").fill(email);
    await page.locator("[name=pass]").fill("teste1234");
    await page.screenshot({
      path: ".local/signup-" + device + ".png",
      scale: "css",
      fullPage: true,
    });
    await tap("Criar conta e enviar confirmação");
    await expect(page.getByText("Confirme seu e-mail")).toBeVisible();
    expect(profile).toBe("Ana Silva · @ana.silva");
    expect(sent).toBe(1);
    await tap("Já confirmei meu e-mail");
    await expect(page.getByRole("status")).toContainText("ainda não");
    await tap("Reenviar e-mail");
    await expect.poll(() => sent).toBe(2);
    expect(database).toBe(0);
    verified = true;
    await tap("Já confirmei meu e-mail");
    await expect(page.getByText("Confirme seu e-mail")).toHaveCount(0);
    await expect.poll(() => database).toBeGreaterThan(0);
    await page.close();
  });
}
test("Guia, simulação e link de revisão", async ({ browser }) => {
  const page = await browser.newPage({
    ...devices["iPhone 13"],
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  const root = process.env.TEST_URL || "https://wallete.test";
  if (!process.env.TEST_URL)
    await page.route("https://wallete.test/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      return route.fulfill({
        path: "dist" + (path === "/" ? "/index.html" : path),
      });
    });
  const tap = (name: string) =>
    page.getByRole("button", { name, exact: true }).tap();
  await page.goto(root);
  await tap("Explorar com dados fictícios");
  await tap("Ajustes");
  await page.getByRole("button", { name: /Configurar Apple Pay/ }).tap();
  await expect(page.getByText("Passo 1 de 7")).toBeVisible();
  await tap("Ver instruções");
  await tap("Próximo passo");
  await tap("Próximo passo");
  await expect(page.getByLabel("Copiar endereço")).toHaveValue(
    root + "/api/push",
  );
  await tap("Voltar ao início do guia");
  await tap("Usar o guia anterior pelo Safari");
  await expect(page.getByText("Passo 1 de 9")).toBeVisible();
  for (let i = 1; i < 5; i++) await tap("Próximo passo");
  await tap("Fechar");
  await page.getByRole("button", { name: /Configurar Apple Pay/ }).tap();
  await tap("Usar o guia anterior pelo Safari");
  await expect(page.getByText("Passo 5 de 9")).toBeVisible();
  await tap("Próximo passo");
  await tap("Próximo passo");
  const link = page.getByLabel("Link para o Atalhos");
  await expect(link).toHaveValue(root + "/?revisar=1#");
  await page.screenshot({ path: ".local/apple.png", scale: "css" });
  await tap("Copiar link");
  await expect(page.getByText(/Copiado|Toque e segure/)).toBeVisible();
  await tap("Próximo passo");
  await tap("Próximo passo");
  await tap("Testar sem salvar");
  await expect(page.getByLabel("Valor total")).toHaveValue("42,90");
  await tap("Débito");
  await page.getByPlaceholder("Ex. Mercado São Luiz").fill("Mercado São Luiz");
  await expect(
    page.getByRole("button", { name: "Débito", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Valor total").fill("12,34");
  await page.getByPlaceholder("Ex. Mercado São Luiz").fill("Compra de teste");
  await tap("Encerrar teste e voltar ao guia");
  await tap("Concluir guia");
  await tap("Extrato");
  await expect(page.getByText("Compra de teste")).toHaveCount(0);
  await page.goto(root + "/?revisar=1");
  await tap("Explorar com dados fictícios");
  await expect(
    page.getByRole("heading", { name: /Revisar compra/ }),
  ).toBeVisible();
  await expect(page.getByLabel("Valor total")).toHaveValue("");
  await tap("Ignorar compra");
  await expect(page.locator("dialog")).not.toBeVisible();
  const merchant = "Mercado São José & Filhos #2";
  await page.goto(
    root + "/?revisar=1#" + encodeURIComponent("R$ 1.234,56;" + merchant),
  );
  await tap("Explorar com dados fictícios");
  await expect(page.getByLabel("Valor total")).toHaveValue("1234,56");
  await expect(page.getByPlaceholder("Ex. Mercado São Luiz")).toHaveValue(
    merchant,
  );
  await expect(page.locator("dialog select").first()).toHaveValue("food");
  expect(page.url()).toBe(root + "/");
  await tap("Confirmar compra");
  await tap("Extrato");
  await expect(page.getByText(merchant, { exact: true })).toHaveCount(1);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(root + "/?guia=apple-pay");
  for (let i = 1; i <= 7; i++) {
    await expect(page.getByText("Passo " + i + " de 7")).toBeVisible();
    expect(
      await page
        .locator("dialog")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
    if (i !== 7) await tap(i === 1 ? "Ver instruções" : "Próximo passo");
  }
  await tap("Voltar ao início do guia");
  await tap("Usar o guia anterior pelo Safari");
  for (let i = 1; i <= 9; i++) {
    await expect(page.getByText("Passo " + i + " de 9")).toBeVisible();
    expect(
      await page
        .locator("dialog")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
    if (i === 5) {
      await page.reload();
      await tap("Usar o guia anterior pelo Safari");
      await expect(page.getByText("Passo 5 de 9")).toBeVisible();
      await page.screenshot({ path: ".local/guide-5.png", scale: "css" });
    }
    if (i !== 9) await tap("Próximo passo");
  }
  await tap("Recomeçar guia");
  await expect(page.getByText("Passo 1 de 9")).toBeVisible();
  await tap("Fechar");
  await expect(
    page.getByRole("button", { name: "Entrar", exact: true }),
  ).toBeVisible();
  await page.close();
});
