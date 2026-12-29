import { test, expect, devices } from "@playwright/test";

test.use({ browserName: "webkit", channel: undefined });

for (const [device, width, height] of [
  ["iPhone SE", 320, 568],
  ["iPhone 13", 390, 844],
  ["iPad Pro 11", 834, 1194],
] as const) {
  test(
    "Pagamento da fatura só rola na vertical · " + device,
    async ({ browser }) => {
      const page = await browser.newPage({
        ...devices[device],
        viewport: { width, height },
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
      const tap = (name: string) =>
        page.getByRole("button", { name, exact: true }).tap();
      await tap("Explorar com dados fictícios");
      await tap("Fatura");
      await tap("Registrar pagamento");
      const paid = page.getByLabel("Valor total pago");
      await paid.fill("99999");
      await expect(page.getByText(/excede o saldo/)).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Confirmar pagamento" }),
      ).toBeDisabled();
      await paid.fill("100,01");
      await expect(
        page.getByRole("button", { name: /Confirmar R.*100,01/ }),
      ).toBeEnabled();
      await tap("Por compra");
      const modal = page.getByRole("dialog");
      await expect(modal).toBeVisible();
      const toggle = modal.getByRole("switch").first();
      const amount = modal.locator("input.short").first();
      const confirm = modal.getByRole("button", { name: /^Confirmar/ });
      const original = await amount.inputValue();
      const total = await confirm.innerText();
      await expect(toggle).toBeChecked();
      await expect(toggle).toHaveCSS("opacity", "0");
      await expect(modal.locator(".switch-track").first()).toBeVisible();
      await toggle.tap();
      await expect(toggle).not.toBeChecked();
      await expect(amount).toHaveValue("");
      await expect(confirm).not.toHaveText(total);
      await toggle.tap();
      await expect(amount).toHaveValue(original);
      await expect(confirm).toHaveText(total);
      // Simula uma lista longa, mesmo no tablet, sem gravar compras.
      await modal.evaluate((el) => {
        const row = el.querySelector("form .line")!;
        for (let i = 0; i < 15; i++) {
          const copy = row.cloneNode(true) as HTMLElement;
          copy.querySelector(".switch-option > span")!.textContent =
            "Estabelecimento".repeat(5);
          row.after(copy);
        }
      });
      const initial = await modal.boundingBox();
      const top = await page.evaluate(() => scrollY);
      await expect(modal).toHaveCSS("overflow-x", "hidden");
      await expect(modal).toHaveCSS("overflow-y", "auto");
      await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");
      if (
        await page.evaluate(() => CSS.supports("overscroll-behavior-y", "none"))
      ) {
        await expect(modal).toHaveCSS("overscroll-behavior-y", "none");
      }
      const pos = await modal.evaluate((el) => {
        el.scrollTo(150, el.scrollHeight);
        return [el.scrollLeft, el.scrollTop, el.scrollWidth - el.clientWidth];
      });
      expect(pos[0]).toBe(0);
      expect(pos[1]).toBeGreaterThan(0);
      expect(pos[2]).toBe(0);
      await expect(
        modal.getByRole("button", { name: /^Confirmar/ }),
      ).toBeInViewport();
      expect(await modal.boundingBox()).toEqual(initial);
      expect(await page.evaluate(() => scrollY)).toBe(top);
      await modal.evaluate((el) => el.scrollTo(0, 0));
      await tap("Limpar seleção");
      await tap("Pagar restante");
      await tap("Fechar");
      await expect(modal).not.toBeVisible();
      await page.close();
    },
  );
}
