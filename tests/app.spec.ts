import { test, expect } from "@playwright/test";
test.use({ channel: "chrome" });
for (const width of [375, 820, 1366])
  test("layout " + width, async ({ page: p }) => {
    const errors: string[] = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.setViewportSize({ width, height: 900 });
    if (!process.env.TEST_URL)
      await p.route("https://wallete.test/**", (route) => {
        const path = new URL(route.request().url()).pathname;
        return route.fulfill({
          path: "dist" + (path === "/" ? "/index.html" : path),
        });
      });
    await p.goto("/");
    const btn = (name: string) => p.getByRole("button", { name, exact: true });
    await p.screenshot({ path: ".local/login" + width + ".png" });
    await btn("Explorar com dados fictícios").click();
    await expect(btn("Próximo mês")).toBeVisible();
    const payments = p
      .locator("section.panel")
      .filter({ has: p.getByRole("heading", { name: "Pagamentos" }) });
    await expect(payments.getByText("Mercado São Luiz")).toHaveCount(0);
    await payments.getByText("Fatura", { exact: true }).click();
    await expect(p.locator(".hero")).not.toContainText("Nubank");
    await expect(p.getByText("Mercado São Luiz")).toBeVisible();
    await btn("Início").click();
    await p.screenshot({
      path: ".local/home" + width + ".png",
      fullPage: true,
    });
    for (const tab of ["Início", "Fatura", "Gastos", "Extrato"]) {
      await btn(tab).click();
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    }
    await btn("Próximo mês").click();
    await btn("Mês anterior").click();
    await btn("Novo lançamento").click();
    await btn("Crédito").click();
    await p.getByLabel("Valor total").fill("1300,00");
    await p.getByPlaceholder("Ex. Mercado São Luiz").fill("Mercado teste");
    await p
      .getByLabel("Fatura", { exact: true })
      .fill(
        await p.evaluate(() =>
          new Date().toLocaleDateString("sv-SE").slice(0, 7),
        ),
      );
    await btn("Salvar lançamento").click();
    await btn("Fatura").click();
    await btn("Registrar pagamento").click();
    await btn("Por compra").click();
    await btn("Limpar seleção").click();
    await p.getByLabel("Pagamento de Mercado teste").fill("250");
    await p.getByRole("button", { name: /Confirmar R/ }).click();
    await expect(p.getByText(/Faltam R/)).toBeVisible();
    await btn("Registrar pagamento").click();
    await p.getByLabel("Valor total pago").fill("900");
    const projected = await p
      .getByText("Saldo após pagamento")
      .locator("..")
      .locator("b")
      .innerText();
    await p.getByRole("button", { name: /Confirmar R.*900,00/ }).click();
    await expect(
      p.getByText("Restante", { exact: true }).locator("..").locator("b"),
    ).toHaveText(projected);
    const history = p.locator(".payment-history");
    await expect(history.locator(".line")).toHaveCount(2);
    await history
      .getByRole("button", { name: /Editar pagamento de R.*900,00/ })
      .click();
    const editPayment = p.getByRole("dialog");
    await editPayment.getByLabel("Data do pagamento").fill("2026-12-12");
    await editPayment.getByLabel("Valor pago").fill("850,30");
    await btn("Salvar pagamento").click();
    await expect(
      history.getByRole("button", {
        name: /Editar pagamento de R.*850,30 em 12\/12\/2026/,
      }),
    ).toBeVisible();
    const removePayment = history.getByRole("button", {
      name: /Excluir pagamento de R.*850,30/,
    });
    await removePayment.click();
    await btn("Cancelar").click();
    await expect(history.locator(".line")).toHaveCount(2);
    await removePayment.click();
    await btn("Excluir pagamento").click();
    await expect(history.locator(".line")).toHaveCount(1);
    await expect(history).toContainText("250,00");
    await expect(
      p.getByText("Pago", { exact: true }).locator("..").locator("b"),
    ).toContainText("250,00");
    await btn("Gastos").click();
    await btn("Consumo").click();
    await p.screenshot({
      path: ".local/gastos" + width + ".png",
      fullPage: true,
    });
    await btn("Configurar").click();
    await p.getByLabel("Valor em reais").fill("4000");
    await btn("Salvar orçamento").click();
    await btn("Fatura").click();
    const period = p.locator(".month .cap");
    await period.click();
    await p.locator('input[name="m"]').fill("2026-12");
    await btn("Ir para o mês").click();
    await btn("Editar cartão").click();
    await p.getByLabel("Nome do cartão").fill("Cartão de teste");
    await p.getByLabel("Dia de fechamento").fill("27");
    await p.getByLabel("Dia de vencimento").fill("4");
    await p.getByLabel("Mês do vencimento").selectOption("next");
    const preview = p.locator(".cycle-preview");
    await expect(preview).toContainText("27/12/2026");
    await expect(preview).toContainText("04/01/2027");
    await btn("Salvar cartão").click();
    await expect(p.locator(".hero")).toContainText("04/01/2027");
    await btn("Próximo mês").click();
    await btn("Início").click();
    const invoice = payments.getByRole("button", { name: /^Fatura / });
    await expect(invoice.locator("b")).toHaveText("Fatura");
    await expect(invoice).toContainText("04/01/2027");
    await invoice.click();
    await expect(period).toContainText(/dezembro 2026/i);
    await btn("Editar cartão").click();
    await expect(p.getByLabel("Nome do cartão")).toHaveValue("Cartão de teste");
    const keep = p.getByRole("switch", { name: "Manter gastos no mês atual" });
    await expect(preview).toContainText(/janeiro 2027/i);
    await keep.check();
    await expect(preview).not.toContainText(/janeiro 2027/i);
    await expect(preview).toContainText("04/01/2027");
    await btn("Salvar cartão").click();
    await btn("Início").click();
    await expect(invoice).toContainText("04/01/2027");
    await expect(invoice).toContainText(/dezembro 2026/i);
    await invoice.click();
    await btn("Editar cartão").click();
    await expect(keep).toBeChecked();
    await p.getByLabel("Mês do vencimento").selectOption("same");
    await btn("Salvar cartão").click();
    await expect(p.getByRole("alert")).toContainText("antes do fechamento");
    await p.getByLabel("Dia de vencimento").fill("30");
    await btn("Salvar cartão").click();
    await expect(p.locator(".hero")).toContainText("30/12/2026");
    await btn("Alternar tema").click();
    if (process.env.TEST_URL) {
      await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await p.context().setOffline(true);
      await p.reload();
      await expect(btn("Explorar com dados fictícios")).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
