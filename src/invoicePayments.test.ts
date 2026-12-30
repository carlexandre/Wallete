import { expect, it } from "vitest";
import { fresh, ledger, empty, type Pay } from "./finance";
import { addPayment, invoicePayments, revisePayment } from "./invoicePayments";

function example() {
  const d = fresh(),
    date = "2026-12-12";
  for (const id of ["a", "b", "c"])
    d.transactions[id] = {
      date: "2026-12-0" + (id === "a" ? 1 : 2),
      name: id,
      cat: "other",
      method: "credit",
      first: "2026-12",
      amount: 60000,
      count: 1,
      fixed: false,
      due: 5,
      rev: 1,
      op: id,
      cardId: id === "c" ? "second" : "main",
    };
  const rows = () =>
    ledger(empty(), d, "2026-12").due.filter((r) => r.cardId === "main");
  const list = () => invoicePayments(rows(), d);
  const record = (
    id: string,
    amount: number,
    groupId?: string,
    op = crypto.randomUUID() as string,
  ) => {
    const old = d.payments[id];
    d.payments[id] = {
      ...addPayment(old, { amount, date, groupId }),
      rev: (old?.rev || 0) + 1,
      op,
    };
  };
  const change = (item: ReturnType<typeof list>[number], next: Pay | null) => {
    for (const c of revisePayment(rows(), d, item, next)) {
      if (c.kind !== "payments") throw Error();
      d.payments[c.id] = {
        ...c.value,
        rev: (d.payments[c.id]?.rev || 0) + 1,
        op: crypto.randomUUID(),
      };
    }
  };
  return { d, rows, list, record, change, date };
}
it("agrupa R$ 900 e corrige valor, data e saldo sem alterar outra baixa do mesmo dia", () => {
  const { d, rows, list, record, change, date } = example();
  record("a_0", 60000, "one");
  record("b_0", 30000, "one");
  record("b_0", 10000, "two");
  record("c_0", 90000, "other");
  const original = list()[0];
  expect(list().map((p) => p.amount)).toEqual([90000, 10000]);
  expect(() => change(original, { amount: 110001, date })).toThrow();
  change(original, { amount: 50501, date: "2026-11-15" });
  expect(rows().map((r) => r.paid)).toEqual([50501, 10000]);
  expect(() => change(original, null)).toThrow();
  change(
    list().find((p) => p.groupId === "one")!,
    { amount: 110000, date },
  );
  expect(rows().map((r) => r.paid)).toEqual([60000, 60000]);
  change(
    list().find((p) => p.groupId === "one")!,
    null,
  );
  expect(rows().map((r) => r.paid)).toEqual([0, 10000]);
  expect(d.payments.c_0.history[0].amount).toBe(90000);
  expect(list()).toHaveLength(1);
});
it("reconhece o identificador original anterior à atualização mesmo após outro pagamento", () => {
  const { list, record, change, date } = example();
  const op = crypto.randomUUID();
  record("a_0", 50000, undefined, op);
  record("b_0", 40000, undefined, op);
  record("a_0", 1000, "new");
  expect(list()[0].amount).toBe(90000);
  change(list()[0], { date, amount: 80000 });
  expect(list().map((p) => p.amount)).toEqual([80000, 1000]);
  change(list()[0], null);
  expect(list()[0].amount).toBe(1000);
});
it("preserva as compras escolhidas ao corrigir apenas a data e separa históricos sem vínculo", () => {
  const { list, record, change, rows } = example();
  record("a_0", 20000, undefined, "old");
  record("b_0", 20000, undefined, "old");
  expect(list()).toHaveLength(2);
  change(list()[1], { amount: 20000, date: "2027-01-02" });
  expect(rows().map((r) => r.paid)).toEqual([20000, 20000]);
  change(list()[0], null);
  expect(rows().map((r) => r.paid)).toEqual([20000, 0]);
});
