import { expect, test } from "@playwright/test";
test.use({ channel: "chrome" });
for (const width of [390, 820, 1366])
  test(
    "Wallete 2.1 • cartões, revisão e duplicidade " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.route("https://wallete.test/**", (r) =>
        r.fulfill({
          path:
            "dist" +
            (new URL(r.request().url()).pathname === "/"
              ? "/index.html"
              : new URL(r.request().url()).pathname),
        }),
      );
      await page.goto("https://wallete.test/");
      const tap = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      await tap("Explorar com dados fictícios");
      await tap("Fatura");
      await tap("+ Adicionar cartão");
      await page.getByLabel("Nome do cartão").fill("Cartão teste");
      await tap("Salvar cartão");
      await expect(
        page.getByText("Total do mês", { exact: true }),
      ).toBeVisible();
      await page
        .locator("button.bank-choice")
        .filter({ hasText: "Cartão teste" })
        .click();
      await tap("Importar fatura");
      const input = page.locator("input[type=file]");
      const file = {
        name: "fatura.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          "date,title,amount\n2026-12-19,Loja Teste,42.90\n2026-12-19,Loja Teste,42.90",
        ),
      };
      await input.setInputFiles(file);
      await tap("Revisar arquivo");
      await expect(page.getByText(/1 nova/)).toBeVisible();
      expect(
        await page
          .locator("dialog")
          .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      ).toBeTruthy();
      await tap("Confirmar 1 e guardar 1 pendência");
      await tap("Início");
      await tap("Central de pendências · 1");
      await page.locator(".import-row summary").click();
      await tap("Ignorar sem lançar");
      await tap("Faturas");
      await tap("Importar fatura");
      await input.setInputFiles(file);
      await tap("Revisar arquivo");
      await expect(page.getByText(/2 já registradas/)).toBeVisible();
    },
  );
