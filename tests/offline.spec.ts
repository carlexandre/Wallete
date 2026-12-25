import { test, expect, webkit, devices } from "@playwright/test";
test.use({ browserName: "webkit", channel: undefined });

for (const device of ["iPhone 13 Pro Max", "iPad Pro 11"]) {
  test("Extrato e foco das janelas em " + device, async ({ browser }) => {
    expect(devices[device]).toBeDefined();
    const page = await browser.newPage({
      ...devices[device],
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    if (!process.env.TEST_URL) {
      await page.route("https://wallete.test/**", (route) => {
        const path = new URL(route.request().url()).pathname;
        return route.fulfill({ path: "dist" + (path === "/" ? "/index.html" : path) });
      });
    }
    await page.goto(process.env.TEST_URL || "https://wallete.test/");
    const tap = (name: string) =>
      page.getByRole("button", { name, exact: true }).tap();
    const checkDialog = async () => {
      await expect(page.locator("dialog .sheet")).toBeFocused();
      await expect(page.locator("dialog .logo")).not.toBeFocused();
      await tap("Fechar");
    };
    await tap("Explorar com dados fictícios");
    await tap("Extrato");
    const filter = page.getByLabel("Modalidade");
    const search = await page.getByPlaceholder("Buscar movimentação").boundingBox();
    const box = await filter.boundingBox();
    expect(box!.height).toBe(search!.height);
    expect(box!.y).toBe(search!.y);
    await filter.selectOption("income");
    await page.getByText("Salário", { exact: true }).tap();
    await checkDialog();
    await tap("Fatura");
    await tap("Editar cartão");
    await checkDialog();
    await tap("Novo lançamento");
    await checkDialog();
    await tap("Extrato");
    await filter.selectOption("income");
    await page.getByText("Salário", { exact: true }).tap();
    await tap("Remover");
    await expect(page.getByText("Somente este mês", {exact:true})).toBeVisible();
    await tap("Este mês e os seguintes");
    const salary = page.getByText("Salário", { exact: true });
    await expect(salary).toHaveCount(0);
    await tap("Próximo mês");
    await expect(salary).toHaveCount(0);
    await tap("Mês anterior");
    await tap("Mês anterior");
    await expect(salary).toBeVisible();
    await page.close();
  });
}

test("acesso offline e repetição mensal no WebKit móvel", async () => {
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage({
      ...devices["iPhone 13"],
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    if (!process.env.TEST_URL) {
      await page.route("https://wallete.test/**", (route) => {
        const path = new URL(route.request().url()).pathname;
        return route.fulfill({
          path: "dist" + (path === "/" ? "/index.html" : path),
        });
      });
    }
    await page.goto(process.env.TEST_URL || "https://wallete.test/");
    const control = page.getByRole("switch", { name: /Manter acesso offline/ });
    for (const theme of ["dark", "light"]) {
      await expect(control).not.toBeChecked();
      await expect(control).toHaveCSS("opacity", "0");
      const area = await control.boundingBox();
      expect(area!.height).toBeGreaterThanOrEqual(44);
      await control.tap({ position: { x: 20, y: 20 } });
      await expect(control).toBeChecked();
      expect(
        await control.evaluate((el) =>
          new FormData(el.closest("form")!).has("trust"),
        ),
      ).toBe(true);
      await page.screenshot({ path: ".local/switch-" + theme + ".png" });
      await control.tap({ position: { x: area!.width - 20, y: 20 } });
      await expect(control).not.toBeChecked();
      await page.screenshot({ path: ".local/off-" + theme + ".png" });
      await control.press("Space");
      await expect(control).toBeChecked();
      await control.press("Space");
      await page.getByRole("button", { name: "Alternar tema" }).tap();
    }
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("Explorar com dados fictícios").tap();
    await button("Novo lançamento").tap();
    await button("Débito").tap();
    const repeat = page.getByRole("switch", { name: "Repetir todo mês" });
    await expect(repeat).not.toBeChecked();
    await expect(repeat).toHaveCSS("opacity", "0");
    const bounds = await repeat.boundingBox();
    expect(bounds!.height).toBeGreaterThanOrEqual(44);
    await repeat.tap({ position: { x: 20, y: 20 } });
    await expect(repeat).toBeChecked();
    await expect(page.getByText("Valor por mês (R$)")).toBeVisible();
    await page.screenshot({ path: ".local/repeat.png", scale: "css" });
    await repeat.tap({ position: { x: bounds!.width - 20, y: 20 } });
    await expect(repeat).not.toBeChecked();
    await expect(page.getByText("Valor total (R$)")).toBeVisible();
    const form = page.locator(".entry-form");
    for (const width of [320, 375, 390, 428]) {
      await page.setViewportSize({ width, height: 860 });
      for (const method of ["Débito", "Pix", "Conta", "Entrada", "Crédito"]) {
        await form.getByRole("button", { name: method, exact: true }).tap();
        const fits = await form.evaluate((el) => {
          const { left, right } = el.getBoundingClientRect();
          return el.scrollWidth <= el.clientWidth &&
            [...el.querySelectorAll("input, select, button")].every((field) => {
              const box = field.getBoundingClientRect();
              return box.left >= left - 1 && box.right <= right + 1;
            });
        });
        expect(fits, method + " " + width).toBe(true);
      }
      const count = await form.getByLabel("Parcelas").boundingBox();
      const invoice = await form.locator('[type="month"]').boundingBox();
      expect(count!.width).toBeLessThanOrEqual(88);
      expect(count!.x - invoice!.x - invoice!.width).toBeGreaterThanOrEqual(10);
      expect(count!.y).toBeCloseTo(invoice!.y, 0);
      await form.screenshot({ path: ".local/entry-" + width + ".png", scale: "css" });
    }
  } finally {
    await browser.close();
  }
});
