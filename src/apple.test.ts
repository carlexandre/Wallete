import { expect, it } from "vitest";
import { applePurchase } from "./apple";
it("aceita reais e mantém símbolos no nome da loja", () => {
  for (const price of [
    "R$ 1.234,56",
    "BRL 1234.56",
    "1234,56 BRL",
    "1,234.56",
  ]) {
    const name = "Café & Chá; X+Y #3";
    expect(applePurchase("#" + encodeURIComponent(price + ";" + name))).toEqual(
      { amount: 123456, name },
    );
  }
});
it("pede os campos ausentes ou inválidos sem presumir valor ou moeda", () => {
  for (const price of ["USD 20", "-8", "1.999", "1e5", "", "Valor"]) {
    expect(applePurchase("#" + price + ";Loja")).toEqual({
      amount: 0,
      name: "Loja",
    });
  }
  expect(applePurchase("#50;")).toEqual({ amount: 5000, name: "" });
  expect(applePurchase("#%xx")).toEqual({ amount: 0, name: "" });
});
