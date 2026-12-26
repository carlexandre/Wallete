import {
  cardFor,
  cycle,
  ledger,
  month,
  suggest,
  type Book,
  type Data,
  type Imported,
  type Row,
} from "./finance";
export type Item = {
  id: string;
  value: Imported;
  matches: Row[];
  known: boolean;
  rev?: number;
};
export type Decision = {
  id: string;
  value: Imported;
  rev: number;
  guard?: number;
  paymentRev?: number;
};
export const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
function csv(text: string) {
  const head = text.split("\n")[0];
  const sep = [";", ",", "\t"].sort(
    (a, b) => head.split(b).length - head.split(a).length,
  )[0];
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? "\n";
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += c;
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === sep || c === "\n")) {
      row.push(field.trim());
      field = "";
      if (c === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted) throw Error("Aspas incompletas no CSV.");
  return rows;
}
export type Mapping = {
  date: number;
  name: number;
  amount: number;
  id: number;
};
export function readFileText(raw: string) {
  const text = raw
    .replace(/^\uFEFF/, "")
    .replace(/\r/g, "")
    .trim();
  if (/<OFX>/i.test(text)) {
    if (/<CURDEF>\s*(?!\s*BRL)[A-Z]{3}/i.test(text))
      throw Error("Selecione um extrato em reais.");
    const rows = text
      .split(/<STMTTRN>/i)
      .slice(1)
      .map((block) => {
        const get = (tag: string) =>
          block
            .match(new RegExp("<" + tag + ">([^<\\n]+)", "i"))?.[1]
            ?.trim() || "";
        return [
          get("DTPOSTED").slice(0, 8),
          get("MEMO") || get("NAME"),
          get("TRNAMT"),
          get("FITID"),
        ];
      });
    return {
      rows,
      ofx: true,
      headers: ["Data", "Descrição", "Valor", "ID"],
      map: { date: 0, name: 1, amount: 2, id: 3 },
    };
  }
  const [headers, ...rows] = csv(text);
  if (!headers?.length || headers.length > 80)
    throw Error("Cabeçalho inválido.");
  const col = (re: RegExp) => headers.findIndex((h) => re.test(norm(h)));
  return {
    headers,
    rows,
    ofx: false,
    map: {
      date: col(/^(data( da compra| de lancamento)?|date)$/),
      name: col(
        /^(descricao|historico|nome|estabelecimento|title|merchant|memo|description)$/,
      ),
      amount: col(/^(valor( \(r\$\))?|amount)$/),
      id: col(/^(fitid|identificador|id)$/),
    },
  };
}
function parseDate(raw: string) {
  const date = raw
    .replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$2-$1")
    .replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3");
  if (
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    date < "1900" ||
    date > "2200-12-31" ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    throw Error();
  return date;
}
function amount(raw: string) {
  let v = raw.replace(/R\$|\s/g, "");
  if (/^-?\d{1,3}(\.\d{3})+,\d\d$/.test(v)) v = v.replaceAll(".", "");
  if (!/^-?\d+([.,]\d{1,2})?$/.test(v)) throw Error();
  const n = Math.round(Number(v.replace(",", ".")) * 100);
  if (!Number.isSafeInteger(n) || !n) throw Error();
  return n;
}
async function digest(v: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  return Array.from(new Uint8Array(h), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export function candidates(
  v: Imported,
  d: Data,
  book: Book,
  cache = new Map<string, ReturnType<typeof ledger>>(),
) {
  const [kind, key] = v.origin.split(":");
  const rows = new Map<string, Row>();
  for (const m of new Set([month(v.date), v.first])) {
    const l = cache.get(m) || ledger(book, d, m);
    cache.set(m, l);
    for (const r of [...l.due, ...l.income, ...l.consumption]) {
      if (
        kind === "card"
          ? r.method !== "credit" || (r.cardId || "main") !== key
          : r.method === "credit" || (r.accountId || "main") !== key
      )
        continue;
      if (
        (r.amount === v.amount || r.total === v.amount) &&
        (r.date === v.date || norm(r.name) === norm(v.name) || r.estimated)
      )
        rows.set(r.id, r);
    }
  }
  return [...rows.values()];
}
export async function preview(
  file: ReturnType<typeof readFileText>,
  origin: string,
  d: Data,
  book: Book,
  negativeExpense: boolean,
) {
  const { rows, map } = file;
  if (!rows.length || rows.length > 5000)
    throw Error("Selecione entre 1 e 5.000 linhas.");
  if (
    Math.min(map.date, map.name, map.amount) < 0 ||
    new Set([map.date, map.name, map.amount]).size !== 3
  )
    throw Error("Escolha três colunas diferentes.");
  const batch = crypto.randomUUID(),
    card = origin.startsWith("card:"),
    key = origin.split(":")[1];
  const cache = new Map<string, ReturnType<typeof ledger>>();
  const ids = new Map<string, number>(),
    seen = new Set<string>(),
    items: Item[] = [];
  for (const [i, r] of rows.entries()) {
    try {
      const date = parseDate(r[map.date]),
        name = r[map.name]?.trim(),
        signed = amount(r[map.amount]);
      if (!name || name.length > 256 || r.length !== file.headers.length)
        throw Error();
      const bank = r[map.id] || "",
        signature = JSON.stringify([origin, date, norm(name), signed]);
      const n = ids.get(signature) || 0;
      ids.set(signature, n + 1);
      const id = await digest(
        bank ? JSON.stringify([origin, bank]) : signature + ":" + n,
      );
      if (seen.has(id)) throw Error();
      seen.add(id);
      const expense = signed < 0 === negativeExpense;
      const method = card
        ? "credit"
        : !expense
          ? "income"
          : /pix/i.test(name)
            ? "pix"
            : "debit";
      const special =
        /estorno|pagamento.*(fatura|cartao|recebido)|transferencia entre|reembolso/.test(
          norm(name),
        ) ||
        (card && !expense);
      const v: Imported = {
        batch,
        name,
        date,
        amount: Math.abs(signed),
        origin,
        method,
        cat: method === "income" ? "unknown" : suggest(name, d),
        first: card ? cycle(date, cardFor(d, key)) : month(date),
        status: "new",
        target: "",
        reason: "",
      };
      const existing = d.imports[id];
      if (
        existing &&
        (existing.amount !== v.amount ||
          existing.date !== date ||
          existing.method !== method)
      )
        throw Error();
      const matches = candidates(v, d, book, cache);
      if (
        special ||
        matches.length ||
        n ||
        /\b\d{1,2}\/\d{1,2}\b|parcela/i.test(name)
      ) {
        v.status = "pending";
        v.reason = special
          ? "Pagamento, transferência ou estorno"
          : matches.length || n
            ? "Possível duplicidade"
            : "Conferir parcela";
      }
      items.push({
        id,
        value: v,
        matches,
        rev: existing?.rev || 0,
        known: !!existing && existing.status !== "reverted",
      });
    } catch {
      throw Error(
        "Confira data, valor, descrição e identificador na linha " +
          (i + 2) +
          ". Nenhuma alteração foi salva.",
      );
    }
  }
  return items;
}
export function destination(d: Data, origin: string) {
  const [kind, id] = origin.split(":");
  return kind === "card"
    ? cardFor(d, id).name
    : d.accounts[id]?.name || "Conta principal";
}
