export const categories: Record<string, string> = {
  food: "Alimentação",
  home: "Casa",
  transport: "Transporte",
  leisure: "Lazer",
  health: "Saúde",
  shopping: "Compras",
  subscriptions: "Assinaturas",
  sport: "Esporte",
  investment: "Investimento",
  salary: "Salário",
  freelance: "Freelance",
  gift: "Presente",
  other: "Outros",
  unknown: "Sem categoria",
};
export const colors = [
  "#fe9a58",
  "#6995ff",
  "#ffcc55",
  "#fa78ae",
  "#40d7a8",
  "#a38aff",
  "#4ad2e8",
  "#ff716b",
  "#7290f6",
  "#32d4ad",
  "#66baff",
  "#f56c89",
  "#b594ed",
  "#969db2",
];
export const color = (cat: string) =>
  colors[Object.keys(categories).indexOf(cat)] || "#969db2";
export const money = (c: number) =>
  (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export function cents(input: string) {
  const s = input
    .trim()
    .replace(/\s|R\$/g, "")
    .replace(/\.(?=\d{3}(?:\.|,|$))/g, "")
    .replace(",", ".");
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(s))
    throw Error("Informe um valor em reais com até duas casas decimais.");
  return Math.round(Number(s) * 100);
}
export const today = () => {
  const d = new Date();
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
};
const pad = (n: number) => String(n).padStart(2, "0");
export const month = (date: string) => date.slice(0, 7);
export function move(m: string, n: number) {
  const [y, k] = m.split("-").map(Number);
  return new Date(Date.UTC(y, k - 1 + n, 1)).toISOString().slice(0, 7);
}
export function day(m: string, n: number) {
  return (
    m +
    "-" +
    pad(
      Math.min(
        n,
        new Date(Date.parse(move(m, 1) + "-01") - 86400000).getUTCDate(),
      ),
    )
  );
}
export const title = (m: string) =>
  new Date(m + "-01T12:00:00")
    .toLocaleDateString("pt-BR", { month: "long", year: "numeric" })
    .replace(" de ", " ");
export const diff = (m: string, start: string) =>
  12 * (+m.slice(0, 4) - +start.slice(0, 4)) +
  +m.slice(5, 7) -
  +start.slice(5, 7);
export const split = (sum: number, n: number, i: number) =>
  Math.floor(sum / n) + (i < sum % n ? 1 : 0);
export type Card = {
  accountId?: string;
  name: string;
  close: number;
  due: number;
  limit: number;
  dueNext?: boolean;
  keepClosingMonth?: boolean;
};
export const defaultCard: Card = {
  name: "Meu cartão",
  close: 18,
  due: 25,
  dueNext: true,
  limit: 0,
};
export function dueNext(card: Card) {
  return (
    card.dueNext ??
    (card.due <= card.close || card.name.trim().toLowerCase() === "nubank")
  );
}
export function invoiceDates(closingMonth: string, card: Card) {
  return {
    closeDate: day(closingMonth, card.close),
    dueDate: day(move(closingMonth, Number(dueNext(card))), card.due),
  };
}
// A competência da fatura é sempre o fechamento, inclusive na virada do ano.
export function cycle(date: string, card: Card) {
  if (card.keepClosingMonth) return month(date);
  return move(month(date), Number(date >= day(month(date), card.close)));
}
export const methods = {
  credit: "Crédito",
  debit: "Débito",
  pix: "Pix",
  bill: "Conta",
  income: "Entrada",
  legacy: "Histórico",
} as const;
export type Method = keyof typeof methods;
export type Entry = {
  cardId?: string;
  accountId?: string;
  name: string;
  amount: number;
  cat: string;
  date: string;
  method: Method;
  count: number;
  fixed: boolean;
  first: string;
  due: number;
  stop?: string;
  group?: string;
  estimated?: boolean;
};
export type Legacy = {
  id: string;
  name: string;
  value: number;
  category?: string;
  frequency?: string;
  startMonth?: string;
  installmentsCount?: number;
  stoppedAt?: string;
  exceptions?: string[];
  subItems?: Legacy[];
};
export type Book = {
  months: Record<string, { expenses?: Legacy[]; incomes?: Legacy[] }>;
  recurring: Legacy[];
  recurring_incomes: Legacy[];
};
export const empty = (): Book => ({
  months: {},
  recurring: [],
  recurring_incomes: [],
});
export type Row = Entry & {
  id: string;
  source: string;
  index: number;
  total: number;
  paid: number;
  originalAmount?: number;
  legacy?: boolean;
  legacySeries?: string;
  pending?: boolean;
  part?: string;
};
export type Pay = { date: string; amount: number; groupId?: string };
export type Revision = { rev: number; op: string; deleted?: boolean };
export type Imported = {
  batch: string;
  origin: string;
  name: string;
  date: string;
  amount: number;
  status:
    | "pending"
    | "new"
    | "linked"
    | "ignored"
    | "payment"
    | "conflict"
    | "reverted";
  target: string;
  reason: string;
  method: "credit" | "income" | "debit" | "pix";
  cat: string;
  first: string;
  conflict?: string;
};
export type Tables = {
  accounts: { name: string };
  imports: Imported;
  transactions: Entry;
  payments: {
    history: Pay[];
    editIndex?: number;
    legacyIndex?: number;
    legacyGroup?: string;
  };
  cards: Card;
  budgets: { amount: number };
  overrides: Partial<Entry> & { base?: string };
  categories: { name: string };
};
export type Kind = keyof Tables;
export type Data = { [K in Kind]: Record<string, Tables[K] & Revision> };
export const fresh = (): Data => ({
  accounts: {},
  imports: {},
  transactions: {},
  payments: {},
  cards: {},
  budgets: {},
  overrides: {},
  categories: {},
});
export const total = (rows: { amount: number }[]) =>
  rows.reduce((a, b) => a + b.amount, 0);
export function allocateInvoice(
  rows: Pick<Row, "id" | "date" | "amount" | "paid">[],
  amount: number,
) {
  if (!Number.isSafeInteger(amount) || amount <= 0)
    throw Error("Informe um valor maior que zero.");
  const parts = new Map<string, number>();
  let left = amount;
  for (const row of [...rows].sort((a, b) => a.date.localeCompare(b.date))) {
    const part = Math.min(left, row.amount - row.paid);
    if (part <= 0) continue;
    parts.set(row.id, part);
    left -= part;
    if (!left) break;
  }
  if (left) throw Error("O valor excede o saldo em aberto da fatura.");
  return parts;
}
export function legacy(book: Book, m: string, data?: Data) {
  const result: Row[] = [];
  for (const income of [false, true]) {
    const local = book.months[m]?.[income ? "incomes" : "expenses"] || [];
    const recurring = income ? book.recurring_incomes : book.recurring;
    for (const [isRec, items] of [
      [false, local],
      [true, recurring],
    ] as const) {
      items.forEach((p, pi) => {
        const start = p.startMonth || m;
        const active = (x: Legacy) =>
          x.frequency === "installments" &&
          !!x.startMonth &&
          diff(m, x.startMonth) >= 0 &&
          diff(m, x.startMonth) < (x.installmentsCount || 0);
        if (
          isRec &&
          (start > m ||
            p.exceptions?.includes(m) ||
            (p.stoppedAt && p.stoppedAt < m) ||
            (p.frequency !== "fixed" && !active(p)))
        )
          return;
        const group = p.name;
        [p, ...(p.subItems || [])].forEach((x, i) => {
          if (
            i &&
            isRec &&
            x.frequency &&
            x.frequency !== "fixed" &&
            (x.frequency === "once" ? x.startMonth !== m : !active(x))
          )
            return;
          if (!x.value && i === 0 && p.subItems?.length) return;
          const id = [
            "old",
            m,
            income ? "in" : "out",
            isRec ? "r" : "m",
            p.id ?? pi,
            i ? (x.id ?? i) : "parent",
          ].join("_");
          // A chave da série não depende do mês, do nome ou da categoria.
          const legacySeries =
            isRec && (!i || x.frequency !== "once")
              ? "old_series_" +
                encodeURIComponent(
                  JSON.stringify([income, p.id ?? pi, i ? (x.id ?? i) : null]),
                )
              : undefined;
          const stop = legacySeries && data?.overrides[legacySeries]?.stop;
          if (stop && m >= stop && !data?.payments[id]?.history.length) return;
          const amount = Math.round((x.value || 0) * 100);
          result.push({
            id,
            legacySeries,
            source: id,
            index: 0,
            name: x.name,
            amount,
            total: amount,
            cat: x.category || "unknown",
            date: m,
            first: m,
            due: 1,
            count: 1,
            paid: 0,
            legacy: true,
            fixed: false,
            estimated: true,
            method: income ? "income" : "legacy",
            group: i ? group : "",
            part:
              isRec && active(x)
                ? diff(m, x.startMonth!) + 1 + "/" + x.installmentsCount
                : undefined,
          });
        });
      });
    }
  }
  return result;
}
export function suggest(name: string, d: Data) {
  const prev = Object.values(d.transactions)
    .filter(
      (x) =>
        !x.deleted &&
        x.name.toLowerCase() === name.toLowerCase() &&
        x.method !== "income",
    )
    .at(-1);
  if (prev) return prev.cat;
  for (const [c, re] of Object.entries({
    transport: /uber|99pop|posto/i,
    subscriptions: /netflix|spotify|prime video/i,
    food: /mercado|ifood|lanche|padaria|restaurante|café/i,
    health: /drogasil|farm.cia|m.dico/i,
    home: /energia|aluguel|internet|enel/i,
    sport: /academia|smart fit/i,
    shopping: /amazon|shopee/i,
  }))
    if (re.test(name)) return c;
  return "unknown";
}
export function cardFor(d: Data, id = "main") {
  return d.cards[id] || defaultCard;
}
export function closingMonth(m: string, card: Card) {
  return card.keepClosingMonth ? m : move(m, -Number(dueNext(card)));
}
export function ledger(book: Book, d: Data, m: string) {
  const card = cardFor(d);
  const closingForPayment = card.keepClosingMonth
    ? m
    : move(m, -Number(dueNext(card)));
  const payable: Row[] = [];
  const due: Row[] = [],
    consumption: Row[] = [],
    commit: Row[] = [],
    income: Row[] = [];
  const add = (r: Row, consume: boolean) => {
    const card = cardFor(d, r.cardId);
    const closingForPayment = closingMonth(m, card);
    const payments = d.payments[r.id]?.history || [];
    r.paid = total(payments);
    if (r.method === "income") {
      if (r.first === m) income.push(r);
      return;
    }
    if (consume && month(r.date) === m)
      consumption.push({ ...r, originalAmount: r.amount, amount: r.total });
    if (r.first === m) due.push(r);
    const paymentMonthMatches =
      r.method === "credit" ? r.first === closingForPayment : r.first === m;
    if (r.method === "credit" && paymentMonthMatches) payable.push(r);
    const instant = ["pix", "debit"].includes(r.method);
    if (instant) r.paid = r.amount;
    // Antecipações continuam no mês em que foram pagas. A quitação posterior
    // baixa o compromisso original sem transferir o gasto para outro mês.
    const paidNow = total(
      payments.filter((p) => {
        const paidMonth = month(p.date);
        return (
          (card.keepClosingMonth && r.method === "credit" && paidMonth > r.first
            ? r.first
            : paidMonth) === m
        );
      }),
    );
    const value =
      (paymentMonthMatches ? (instant ? r.amount : r.amount - r.paid) : 0) +
      paidNow;
    if (value)
      commit.push({
        ...r,
        originalAmount: r.amount,
        amount: value,
        paid: instant ? value : paidNow,
      });
  };
  // Ajustes antigos podem deslocar o consumo ou o vencimento sem regravar o original.
  const bases = new Set([
    m,
    closingForPayment,
    ...Object.values(d.cards).map((c) => closingMonth(m, c)),
  ]);
  for (const x of Object.values(d.overrides))
    if (
      x.base &&
      (month(x.date || "") === m ||
        x.first === m ||
        (x.first && bases.has(x.first)))
    )
      bases.add(x.base);
  for (const [id, p] of Object.entries(d.payments))
    if (id.startsWith("old_") && p.history.some((x) => month(x.date) === m))
      bases.add(id.slice(4, 11));
  for (const base of bases)
    for (const row of legacy(book, base, d)) {
      const edit = d.overrides[row.id];
      if (edit?.deleted) continue;
      const r = { ...row, ...edit };
      // O grupo original identifica a fatura, sem inferir pelo nome da compra.
      // Uma modalidade escolhida explicitamente continua tendo prioridade.
      if (
        r.method === "legacy" &&
        /^(?:fatura\s+)?nubank$/i.test((row.group || row.name).trim())
      ) {
        r.method = "credit";
        r.due = d.cards.main?.due ?? defaultCard.due;
      }
      add({ ...r, total: r.amount }, true);
    }
  for (const [source, x] of Object.entries(d.transactions)) {
    if (x.deleted) continue;
    const offsets = new Set<number>([diff(m, x.first), 0]);
    if (x.fixed) {
      for (const c of Object.values(d.cards))
        offsets.add(diff(closingMonth(m, c), x.first));
      offsets.add(diff(closingForPayment, x.first));
      offsets.add(diff(m, month(x.date)));
      for (const [id, p] of Object.entries(d.payments))
        if (
          id.startsWith(source + "_") &&
          p.history.some((v) => month(v.date) === m)
        )
          offsets.add(Number(id.split("_").at(-1)));
    } else for (let i = 1; i < x.count; i++) offsets.add(i);
    for (const i of offsets) {
      if (i < 0 || (!x.fixed && i >= x.count)) continue;
      const first = move(x.first, i),
        id = source + "_" + i;
      if (
        (x.stop && first >= x.stop && !d.payments[id]?.history.length) ||
        d.overrides[id]?.deleted
      )
        continue;
      const date = x.fixed
        ? day(move(month(x.date), i), +x.date.slice(-2))
        : x.date;
      const amount = x.fixed ? x.amount : split(x.amount, x.count, i);
      const change = d.overrides[id];
      const r = {
        ...x,
        id,
        source,
        index: i,
        first,
        date,
        amount,
        total: x.amount,
        paid: 0,
        part: x.count > 1 ? i + 1 + "/" + x.count : undefined,
        ...change,
      };
      add(
        { ...r, total: x.fixed || x.count === 1 ? r.amount : x.amount },
        i === 0 || x.fixed,
      );
    }
  }
  return { due, commit, consumption, income, payable, closingForPayment };
}
export function historyMonths(b: Book, d: Data, m: string) {
  const set = new Set([...Object.keys(b.months), m]);
  for (const x of [...b.recurring, ...b.recurring_incomes])
    if (x.startMonth) set.add(x.startMonth);
  for (const x of Object.values(d.transactions))
    if (!x.deleted) {
      set.add(month(x.date));
      set.add(x.first);
    }
  return [...set].sort();
}
