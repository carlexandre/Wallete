import { rehearseBackup } from "./recovery";
import { it, expect } from "vitest";
import { ledger, empty, fresh, defaultCard, total } from "./finance";
import { preview, readFileText, type Decision } from "./imports";
import { applyLocal, blocks, sourceId } from "./decisions";
const csv = 'date,title,amount\n2026-12-19,"Mercado, Centro",42.90';
const make = async () => {
  const [x] = await preview(
    readFileText(csv),
    "card:main",
    fresh(),
    empty(),
    false,
  );
  return {
    id: x.id,
    value: { ...x.value, target: sourceId(x.id) + "_0" },
    rev: 0,
  };
};
it("conserva a conta original e separa cartões na virada do ano", () => {
  const d = fresh(),
    book = empty();
  d.cards.main = { ...defaultCard, keepClosingMonth: true, rev: 1, op: "a" };
  d.transactions.a = {
    date: "2026-12-19",
    first: "2026-12",
    amount: 125000,
    name: "A",
    method: "credit",
    cat: "other",
    count: 1,
    fixed: false,
    due: 5,
    rev: 1,
    op: "b",
  };
  const old = ledger(book, d, "2026-12");
  d.cards.second = { ...defaultCard, dueNext: true, rev: 1, op: "c" };
  expect(ledger(book, d, "2026-12")).toEqual(old);
  d.transactions.b = { ...d.transactions.a, amount: 45000, cardId: "second" };
  d.payments.a_0 = {
    rev: 1,
    op: "p",
    history: [{ amount: 30000, date: "2027-01-05" }],
  };
  const dec = ledger(book, d, "2026-12");
  expect(total(dec.due)).toBe(170000);
  expect(dec.due.reduce((n, r) => n + r.amount - r.paid, 0)).toBe(140000);
  expect(total(ledger(book, d, "2027-01").payable)).toBe(45000);
  expect(total(dec.payable)).toBe(125000);
});
it("lê CSV brasileiro e OFX e rejeita data inexistente", async () => {
  const read = (s: string) =>
    preview(readFileText(s), "account:main", fresh(), empty(), true);
  const [a] = await read("Data;Descrição;Valor\n01/02/2026;Pix Ana;-1.234,56");
  expect(a.value).toMatchObject({
    date: "2026-02-01",
    amount: 123456,
    method: "pix",
  });
  const [b] = await read(
    "<OFX><CURDEF>BRL<STMTTRN><DTPOSTED>20261219000000<TRNAMT>40.23<FITID>12<NAME>TESTE</STMTTRN></OFX>",
  );
  expect(b.value).toMatchObject({ method: "income", amount: 4023 });
  await expect(
    read("Data;Descrição;Valor\n31/02/2026;Teste;-2"),
  ).rejects.toThrow();
});
it("separa repetições legítimas e protege reimportações", async () => {
  const d = fresh(),
    book = empty(),
    file = readFileText(csv + '\n2026-12-19,"Mercado, Centro",42.90');
  const [a, b] = await preview(file, "card:main", d, book, false);
  expect(a.id).not.toBe(b.id);
  expect(b.value.status).toBe("pending");
  for (const x of [a, b]) applyLocal(d, { ...x, rev: 0 }, "op");
  expect(Object.keys(d.transactions)).toHaveLength(1);
  expect(
    (await preview(file, "card:main", d, book, false)).every((i) => i.known),
  ).toBe(true);
});
it("encaminha decisão divergente à central sem novo gasto", async () => {
  const d = fresh(),
    a = await make();
  applyLocal(d, a, "one");
  applyLocal(d, { ...a, value: { ...a.value, status: "ignored" } }, "two");
  expect(d.imports[a.id].status).toBe("conflict");
  expect(Object.keys(d.transactions)).toHaveLength(1);
});
it.each([449, 450, 451, 1000])(
  "retoma %i decisões e reconcilia após perda da resposta",
  async (n) => {
    const d = fresh(),
      a = await make();
    const jobs: Decision[] = Array.from({ length: n }, (_, i) => ({
      ...a,
      id: String(i),
      value: { ...a.value, target: sourceId(String(i)) + "_0" },
    }));
    const groups = blocks(jobs);
    expect(groups.length).toBeGreaterThan(1);
    for (const group of [groups[0], ...groups])
      for (const item of group) applyLocal(d, item, "repeat");
    expect(Object.keys(d.transactions)).toHaveLength(n);
    expect(Object.values(d.transactions).every((x) => x.rev === 1)).toBe(true);
    expect(total(ledger(empty(), d, a.value.first).due)).toBe(n * 4290);
  },
);

it("ensaia restauração sem sobrescrever o histórico e bloqueia reversão com pagamento", async () => {
  const d = fresh(),
    book = empty(),
    a = await make();
  applyLocal(d, a, "batch");
  const raw = JSON.stringify({ schema: 2, data: d, book });
  expect(rehearseBackup(raw, book, d, "2026-12").exact).toBe(true);
  d.payments[a.value.target] = {
    history: [{ date: "2027-01-03", amount: 50 }],
    op: "pay",
    rev: 1,
  };
  expect(rehearseBackup(raw, book, d, "2026-12").exact).toBe(false);
  applyLocal(
    d,
    { ...a, rev: 1, value: { ...a.value, status: "reverted" } },
    "rollback",
  );
  expect(d.imports[a.id].status).toBe("conflict");
  expect(d.transactions[sourceId(a.id)].deleted).toBe(false);
  expect(d.payments[a.value.target].history).toHaveLength(1);
});
