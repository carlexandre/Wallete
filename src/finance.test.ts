import { compare } from "./history";
import { it, expect } from "vitest";
import {
  allocateInvoice,
  cycle,
  invoiceDates,
  day,
  move,
  cents,
  ledger,
  split,
  fresh,
  empty,
  total,
  legacy,
} from "./finance";
it("abate R$ 900 por antiguidade, descontando pagamentos anteriores até o centavo", () => {
  const rows = [
    { id: "nova", date: "2026-12-20", amount: 80000, paid: 0 },
    { id: "antiga", date: "2026-12-01", amount: 60000, paid: 10001 },
    { id: "paga", date: "2026-11-30", amount: 4200, paid: 4200 },
  ];
  expect([...allocateInvoice(rows, cents("900"))]).toEqual([
    ["antiga", 49999],
    ["nova", 40001],
  ]);
  expect(allocateInvoice(rows, 129999).get("nova")).toBe(80000);
  for (const invalid of [0, -1, 1.1, 130000])
    expect(() => allocateInvoice(rows, invalid)).toThrow();
});
it("encerra somente a série antiga escolhida e preserva pagamentos", () => {
  const b = empty(),
    d = fresh();
  const item = { id: "a", name: "Débito", frequency: "fixed", value: 10 };
  b.recurring.push({
    ...item,
    id: "nu",
    value: 0,
    subItems: [
      item,
      { ...item, id: "b" },
      { ...item, id: "c", frequency: "once", startMonth: "2026-12" },
    ],
  });
  b.recurring_incomes.push(item);
  b.months["2026-12"] = { expenses: [item] };
  const rows = ledger(b, d, "2026-12").due;
  expect(rows[0].legacySeries).toBeUndefined();
  expect(rows[3].legacySeries).toBeUndefined();
  const series = rows[1].legacySeries!;
  expect(series).toBeTruthy();
  const paid = ledger(b, d, "2027-01").due[0];
  d.payments[paid.id] = {
    op: "pay",
    rev: 1,
    history: [{ amount: 500, date: "2027-01-04" }],
  };
  d.overrides[series] = { rev: 1, op: "stop", stop: "2026-12" };
  expect(ledger(b, d, "2026-11").due).toHaveLength(2);
  expect(ledger(b, d, "2026-12").due).toHaveLength(3);
  expect(ledger(b, d, "2027-01").due[0].paid).toBe(500);
  expect(ledger(b, d, "2027-02").due).toHaveLength(1);
  expect(ledger(b, d, "2027-02").income).toHaveLength(1);
  expect(legacy(b, "2027-02")).toHaveLength(3);
});
it("reclassifica histórico sem duplicar ou trocar mês de compromisso", () => {
  const b = empty(),
    d = fresh();
  b.months["2026-12"] = {
    expenses: [
      {
        id: "g",
        value: 0,
        name: "Nubank",
        subItems: [{ id: "s", value: 123.45, name: "Uber" }],
      },
    ],
  };
  const id = legacy(b, "2026-12")[0].id;
  d.overrides[id] = {
    base: "2026-12",
    rev: 1,
    op: "x",
    cat: "transport",
    date: "2026-11-30",
    estimated: false,
  };
  const dec = ledger(b, d, "2026-12");
  expect(compare(b)[0]).toMatchObject({ ok: true, expense: 12345 });
  expect(total(dec.due)).toBe(12345);
  expect(total(dec.commit)).toBe(0);
  expect(total(ledger(b, d, "2027-01").commit)).toBe(12345);
  expect(total(dec.consumption)).toBe(0);
  expect(ledger(b, d, "2026-11").consumption[0]).toMatchObject({
    cat: "transport",
    amount: 12345,
  });
});
it("agrupa Nubank por fatura, sem afetar outras contas ou parcelas futuras", () => {
  const b = empty(),
    d = fresh();
  d.cards.main = {
    name: "Nubank",
    due: 12,
    dueNext: false,
    close: 5,
    limit: 0,
    rev: 1,
    op: "card",
  };
  b.recurring.push({
    id: "n",
    name: " Nubank ",
    value: 0,
    frequency: "fixed",
    startMonth: "2026-11",
    subItems: [
      {
        id: "a",
        name: "Loja",
        value: 50,
        frequency: "installments",
        startMonth: "2026-11",
        installmentsCount: 3,
      },
      { id: "b", name: "Assinatura", value: 10, frequency: "fixed" },
    ],
  });
  b.months["2026-12"] = {
    expenses: [
      { id: "x", name: "Caixinha Nubank", value: 150 },
      {
        id: "u",
        name: "NUBANK",
        value: 0,
        subItems: [{ id: "k", name: "Uber", value: 12 }],
      },
      {
        id: "v",
        name: "Casa",
        value: 0,
        subItems: [{ id: "z", name: "Luz", value: 25 }],
      },
    ],
  };
  for (const [i, m] of ["2026-11", "2026-12", "2027-01", "2027-02"].entries()) {
    const { due, commit } = ledger(b, d, m);
    const bill = due.filter((r) => r.method === "credit");
    expect(total(bill)).toBe([6000, 7200, 6000, 1000][i]);
    expect(bill.every((r) => r.due === 12 && r.first === m)).toBe(true);
    expect(total(commit)).toBe(total(legacy(b, m)));
    if (i === 1)
      expect(
        due.filter((r) => r.method === "legacy").map((r) => r.name),
      ).toEqual(["Caixinha Nubank", "Luz"]);
  }
  const id = legacy(b, "2026-12").find((r) => r.name === "Loja")!.id;
  d.payments[id] = {
    history: [{ date: "2026-12-02", amount: 2000 }],
    op: "p",
    rev: 1,
  };
  const dec = ledger(b, d, "2026-12");
  expect(dec.due.find((r) => r.id === id)).toMatchObject({
    paid: 2000,
    part: "2/3",
    method: "credit",
  });
  expect(total(dec.commit)).toBe(24700);
});
it("navega por competência e limita dias no fim do mês", () => {
  expect(move("2026-01", 1)).toBe("2026-02");
  expect(move("2025-12", 1)).toBe("2026-01");
  expect(day("2024-02", 31)).toBe("2024-02-29");
  expect(day("2025-02", 30)).toBe("2025-02-28");
});
it("divide o resto em centavos", () => {
  expect([0, 1, 2].map((i) => split(cents("100,00"), 3, i))).toEqual([
    3334, 3333, 3333,
  ]);
  expect(cents("1.234,56")).toBe(123456);
  expect(() => cents("-5")).toThrow();
});
it("ciclo pode vencer no mês seguinte ao fechamento", () => {
  const card = { name: "Nu", limit: 0, close: 27, due: 4 };
  expect(cycle("2026-12-26", card)).toBe("2026-12");
  expect(cycle("2026-12-27", card)).toBe("2027-01");
  expect(invoiceDates("2026-12", card)).toEqual({
    closeDate: "2026-12-27",
    dueDate: "2027-01-04",
  });
  expect(
    invoiceDates("2026-12", { ...card, due: 30, dueNext: false }).dueDate,
  ).toBe("2026-12-30");
  expect(
    invoiceDates("2027-01", { ...card, due: 31, dueNext: true }).dueDate,
  ).toBe("2027-02-28");
});
it("antecipação não duplica consumo nem saldo", () => {
  const d = fresh(),
    book = empty();
  d.transactions.a = {
    amount: 30000,
    method: "credit",
    first: "2026-12",
    due: 25,
    date: "2026-12-20",
    cat: "food",
    name: "Mercado",
    count: 1,
    fixed: false,
    rev: 1,
    op: "a",
  };
  d.payments.a_0 = {
    rev: 1,
    op: "b",
    history: [{ amount: 25000, date: "2026-12-29" }],
  };
  const dec = ledger(book, d, "2026-12"),
    jan = ledger(book, d, "2027-01");
  expect(total(dec.consumption)).toBe(30000);
  expect(total(dec.due)).toBe(30000);
  expect(jan.payable[0].id).toBe(dec.due[0].id);
  expect(total(dec.commit)).toBe(25000);
  expect(total(jan.commit)).toBe(5000);
  expect(total(jan.consumption)).toBe(0);
  expect(total(jan.income) - total(jan.commit)).toBe(-5000);
});
it("mantém cada parcela no mês atual mesmo com vencimento e pagamento no mês seguinte", () => {
  const d = fresh(),
    book = empty();
  const card = (d.cards.main = {
    name: "Nubank",
    close: 27,
    due: 4,
    limit: 0,
    dueNext: true,
    keepClosingMonth: true,
    rev: 1,
    op: "card",
  });
  const date = "2026-12-29";
  const first = cycle(date, card);
  expect(first).toBe("2026-12");
  expect(invoiceDates(first, card).dueDate).toBe("2027-01-04");
  d.transactions.a = {
    name: "Mercado",
    cat: "food",
    amount: 20000,
    count: 2,
    method: "credit",
    date,
    first,
    due: 4,
    fixed: false,
    rev: 1,
    op: "a",
  };
  d.payments.a_0 = {
    rev: 1,
    op: "b",
    history: [{ amount: 6000, date: "2027-01-04" }],
  };
  const dec = ledger(book, d, first);
  expect(total(dec.commit)).toBe(10000);
  expect(dec.commit[0].paid).toBe(6000);
  expect(dec.payable[0].id).toBe("a_0");
  expect(total(ledger(book, d, "2027-01").commit)).toBe(10000);
  expect(total(ledger(book, d, "2027-02").commit)).toBe(0);
  d.payments.a_1 = {
    rev: 1,
    op: "c",
    history: [{ amount: 1500, date: "2026-12-30" }],
  };
  expect(total(ledger(book, d, first).commit)).toBe(11500);
  expect(total(ledger(book, d, "2027-01").commit)).toBe(8500);
});
it("preserva série, exceção, cópia avulsa, fim inclusivo e subitens", () => {
  const b = empty();
  b.recurring.push({
    id: "x",
    name: "Nubank",
    value: 0,
    startMonth: "2026-11",
    frequency: "fixed",
    stoppedAt: "2027-02",
    exceptions: ["2026-12"],
    subItems: [
      {
        id: "y",
        name: "Fone",
        value: 100,
        frequency: "installments",
        installmentsCount: 6,
        startMonth: "2026-11",
      },
      {
        id: "z",
        name: "Luz",
        value: 50,
        frequency: "once",
        startMonth: "2027-01",
      },
    ],
  });
  b.months["2026-12"] = { expenses: [{ id: "a", value: 90, name: "Ajuste" }] };
  expect(
    ["2026-11", "2026-12", "2027-01", "2027-02", "2027-03"].map((m) =>
      total(legacy(b, m)),
    ),
  ).toEqual([10000, 9000, 15000, 10000, 0]);
  expect(legacy(b, "2027-01")[0].part).toBe("3/6");
});
it("parcela fica na fatura e o valor cheio só na compra", () => {
  const d = fresh(),
    b = empty();
  d.transactions.x = {
    rev: 1,
    op: "x",
    name: "Fone",
    method: "credit",
    amount: 10000,
    first: "2026-12",
    due: 10,
    date: "2026-11-25",
    cat: "shopping",
    fixed: false,
    count: 3,
  };
  expect(
    ["2026-11", "2026-12", "2027-01", "2027-02", "2027-03"].map((m) =>
      total(ledger(b, d, m).commit),
    ),
  ).toEqual([0, 0, 3334, 3333, 3333]);
  expect(total(ledger(b, d, "2026-11").consumption)).toBe(10000);
});
