import { useState } from "react";
import {
  categories,
  ledger,
  month,
  move,
  type Data,
  type Book,
  type Row,
  type Imported,
} from "./finance";
import {
  candidates,
  destination,
  preview,
  readFileText,
  type Item,
  type Decision,
  type Mapping,
} from "./imports";
import { openItem, label, sourceId } from "./decisions";
type Props = {
  data: Data;
  book: Book;
  cardId: string;
  accountMode: boolean;
  queued: Set<string>;
  money: (n: number) => string;
  commit: (items: Decision[]) => Promise<void>;
  central: boolean;
};
export function Imports({
  data: d,
  book,
  cardId,
  accountMode,
  queued,
  money,
  commit,
  central,
}: Props) {
  const [origin, choose] = useState(
      accountMode ? "account:main" : "card:" + cardId,
    ),
    [negative, sign] = useState(accountMode);
  const [file, load] = useState<ReturnType<typeof readFileText>>(),
    [items, show] = useState<Item[]>([]),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const [page, turn] = useState(0),
    [history, view] = useState(false);
  const [rollback, confirmBatch] = useState("");
  const entries = Object.entries(d.imports).filter(
    ([id, v]) =>
      !queued.has(id) && (history ? v.status === "new" : openItem(v)),
  );
  const list: Item[] = central
    ? entries.map(([id, value]) => ({ id, value, matches: [], known: false }))
    : items;
  const safe = items.filter((x) => !x.known && x.value.status === "new");
  const pending = items.filter((x) => !x.known && x.value.status === "pending");
  const dates = items.map((x) => x.value.date).sort();
  const fmt = (date: string) => date.split("-").reverse().join("/");
  const keyOptions = (keys: string[], type: string) =>
    keys.map((k) => (
      <option key={k} value={type + ":" + k}>
        {type === "card" ? "Fatura" : "Conta"} ·{" "}
        {destination(d, type + ":" + k)}
      </option>
    ));
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    warn("");
    wait(true);
    try {
      await fn();
    } catch (e) {
      warn(e instanceof Error ? e.message : "Confira o arquivo.");
    } finally {
      wait(false);
    }
  }
  function decision(x: Item, status = x.value.status, target = ""): Decision {
    const source = target.slice(0, target.lastIndexOf("_"));
    return {
      id: x.id,
      value: {
        ...x.value,
        status,
        target: status === "new" ? sourceId(x.id) + "_0" : target,
      },
      rev: central ? d.imports[x.id]?.rev || 0 : x.rev || 0,
      guard: d.transactions[source]?.rev || 0,
      paymentRev: d.payments[target]?.rev || 0,
    };
  }
  function resolve(x: Item, status: Imported["status"], target = "") {
    return run(() => commit([decision(x, status, target)]));
  }
  function paymentOptions(v: Imported) {
    const options = new Map<string, Row>();
    for (const m of [v.first, move(v.first, -1), move(v.first, 1)]) {
      for (const r of ledger(book, d, m).due)
        if (
          r.method === "credit" &&
          r.amount - r.paid >= v.amount &&
          !d.overrides[r.id]
        )
          options.set(r.id, r);
    }
    return [...options.values()];
  }
  return (
    <div className="stack imports">
      <h2>{central ? "Central de pendências" : "Importar movimentações"}</h2>
      {history && (
        <details>
          <summary>Desfazer por lote</summary>
          <small>
            Somente lançamentos importados intactos serão desfeitos. Alterações
            e pagamentos vão para revisão.
          </small>
          {[...new Set(entries.map(([, v]) => v.batch))].map((batch) => {
            const rows = list.filter((x) => x.value.batch === batch);
            return (
              <div className="stack" key={batch}>
                <button className="line" onClick={() => confirmBatch(batch)}>
                  {destination(d, rows[0].value.origin)} · {rows.length} itens ·{" "}
                  {batch.slice(0, 6)}
                </button>
                {rollback === batch && (
                  <>
                    <button
                      disabled={busy}
                      className="primary"
                      onClick={() =>
                        run(() =>
                          commit(rows.map((x) => decision(x, "reverted"))),
                        )
                      }
                    >
                      Confirmar reversão de {rows.length} itens
                    </button>
                    <button className="link" onClick={() => confirmBatch("")}>
                      Cancelar
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </details>
      )}
      {central ? (
        <button
          className="link"
          onClick={() => {
            confirmBatch("");
            view(!history);
            turn(0);
          }}
        >
          {history ? "Ver pendências" : "Revisar importados e desfazer"}
        </button>
      ) : !items.length ? (
        <>
          <label>
            Destino
            <select
              value={origin}
              onChange={(e) => {
                choose(e.target.value);
                sign(e.target.value.startsWith("account:") || !!file?.ofx);
              }}
            >
              {keyOptions(
                [...new Set(["main", ...Object.keys(d.cards)])],
                "card",
              )}
              {keyOptions(
                [...new Set(["main", ...Object.keys(d.accounts)])],
                "account",
              )}
            </select>
          </label>
          <label>
            Extrato ou fatura · CSV ou OFX
            <input
              type="file"
              accept=".csv,.ofx"
              onChange={(e) => {
                const f = e.target.files?.[0];
                load(undefined);
                if (f)
                  run(async () => {
                    if (f.size > 4 * 1024 * 1024)
                      throw Error("O limite por arquivo é 4 MB.");
                    const buf = await f.arrayBuffer();
                    let text = new TextDecoder().decode(buf);
                    if (text.includes("�"))
                      text = new TextDecoder("windows-1252").decode(buf);
                    const parsed = readFileText(text);
                    load(parsed);
                    sign(parsed.ofx || origin.startsWith("account:"));
                  });
              }}
            />
          </label>
          <small>
            O arquivo é lido neste aparelho. Apenas os dados confirmados e as
            pendências serão sincronizados.
          </small>
          {file && (
            <>
              {!file.ofx &&
                (["date", "name", "amount", "id"] as (keyof Mapping)[]).map(
                  (k, i) => (
                    <label key={k}>
                      {
                        [
                          "Data",
                          "Descrição",
                          "Valor",
                          "Identificador do banco (opcional)",
                        ][i]
                      }
                      <select
                        value={file.map[k]}
                        onChange={(e) =>
                          load({
                            ...file,
                            map: { ...file.map, [k]: +e.target.value },
                          })
                        }
                      >
                        <option value={-1}>Selecionar</option>
                        {file.headers.map((h, n) => (
                          <option key={n} value={n}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </label>
                  ),
                )}
              <label>
                Como aparecem os gastos?
                <select
                  value={String(negative)}
                  onChange={(e) => sign(e.target.value === "true")}
                >
                  <option value="false">Positivos (42,90)</option>
                  <option value="true">Negativos (-42,90)</option>
                </select>
              </label>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const rows = await preview(file, origin, d, book, negative);
                    show(
                      rows.map((x) => ({
                        ...x,
                        known: x.known || queued.has(x.id),
                      })),
                    );
                    turn(0);
                  })
                }
              >
                Revisar arquivo
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <b>
            {destination(d, origin)} · {fmt(dates[0])} a {fmt(dates.at(-1)!)}
          </b>
          <small>
            {safe.length} {safe.length === 1 ? "nova" : "novas"} ·{" "}
            {items.filter((x) => x.known).length} já registradas ·{" "}
            {pending.length} para revisar ·{" "}
            {
              items.filter((x) => x.value.status === "ignored" && !x.known)
                .length
            }{" "}
            ignoradas
          </small>
          <button className="link" onClick={() => show([])}>
            Alterar configuração
          </button>
        </>
      )}
      {central && !list.length && (
        <p>
          {history
            ? "Nenhuma compra importada."
            : "Tudo em dia. Nenhuma pendência."}
        </p>
      )}
      {list.slice(page * 15, page * 15 + 15).map((x, i) => {
        const v = x.value,
          matches = central && !history ? candidates(v, d, book) : x.matches;
        const change = (patch: Partial<Imported>) =>
          show(
            items.map((y) =>
              y === x ? { ...x, value: { ...v, ...patch } } : y,
            ),
          );
        return (
          <details className="import-row" key={x.id}>
            <summary>
              <b>
                {v.name} · {money(v.amount)}
              </b>
              <small>
                {fmt(v.date)} · {destination(d, v.origin)} ·{" "}
                {queued.has(x.id)
                  ? "Aguardando sincronização"
                  : x.known
                    ? "Já registrada"
                    : label[v.status]}{" "}
                · {categories[v.cat]}
              </small>
            </summary>
            <div className="stack">
              {v.reason && <small>{v.reason}</small>}
              {!x.known &&
                !queued.has(x.id) &&
                (!central ? (
                  <>
                    <label>
                      Ação
                      <select
                        value={v.status}
                        onChange={(e) =>
                          change({
                            status: e.target.value as Imported["status"],
                          })
                        }
                      >
                        <option value="new">
                          Importar como{" "}
                          {v.method === "income" ? "entrada" : "gasto"}
                        </option>
                        <option value="pending">Revisar depois</option>
                        <option value="ignored">Ignorar</option>
                      </select>
                    </label>
                    <label>
                      Categoria
                      <select
                        value={v.cat}
                        onChange={(e) => change({ cat: e.target.value })}
                      >
                        {Object.entries(categories).map(([k, n]) => (
                          <option key={k} value={k}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                    {v.method === "credit" && (
                      <label>
                        Mês de fechamento
                        <input
                          type="month"
                          value={v.first}
                          onChange={(e) => {
                            if (e.target.value)
                              change({ first: e.target.value });
                          }}
                        />
                      </label>
                    )}
                    {matches.map((r) => (
                      <small key={r.id}>
                        No extrato · {r.name} · {fmt(r.date)} ·{" "}
                        {money(r.amount)}
                      </small>
                    ))}
                  </>
                ) : history ? (
                  <button
                    className="line"
                    disabled={busy}
                    onClick={() => resolve(x, "reverted")}
                  >
                    Desfazer esta importação
                  </button>
                ) : (
                  <>
                    {v.status === "conflict" && (
                      <button
                        className="link"
                        disabled={busy}
                        onClick={() =>
                          resolve(
                            x,
                            (v.conflict || "pending") as Imported["status"],
                            v.target,
                          )
                        }
                      >
                        Manter decisão já sincronizada
                      </button>
                    )}
                    {v.conflict !== "payment" && (
                      <>
                        {matches
                          .filter((r) => r.source !== sourceId(x.id))
                          .map((r) => (
                            <button
                              key={r.id}
                              className="line"
                              disabled={busy}
                              onClick={() => resolve(x, "linked", r.id)}
                            >
                              Vincular a {r.name} · {fmt(r.date)} ·{" "}
                              {money(r.amount)}
                            </button>
                          ))}
                        {(v.method === "debit" || v.method === "pix") && (
                          <details>
                            <summary>Registrar pagamento de fatura</summary>
                            <small>
                              Escolha a compra que recebeu este pagamento. Para
                              dividir entre compras, use a aba Fatura e ignore
                              esta linha.
                            </small>
                            {paymentOptions(v).map((r) => (
                              <button
                                key={r.id}
                                className="line"
                                disabled={busy}
                                onClick={() => resolve(x, "payment", r.id)}
                              >
                                {destination(d, "card:" + (r.cardId || "main"))}{" "}
                                · {r.first} · {r.name} ·{" "}
                                {money(r.amount - r.paid)}
                              </button>
                            ))}
                          </details>
                        )}
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() => resolve(x, "new")}
                        >
                          Registrar como{" "}
                          {v.method === "income" ? "entrada" : "novo gasto"}
                        </button>
                        <button
                          className="link"
                          disabled={busy}
                          onClick={() => resolve(x, "ignored")}
                        >
                          Ignorar sem lançar
                        </button>
                      </>
                    )}
                  </>
                ))}
            </div>
          </details>
        );
      })}
      {list.length > 15 && (
        <div className="two">
          <button
            className="line"
            disabled={!page}
            onClick={() => turn(page - 1)}
          >
            Anterior
          </button>
          <button
            className="line"
            disabled={(page + 1) * 15 >= list.length}
            onClick={() => turn(page + 1)}
          >
            Próxima
          </button>
        </div>
      )}
      {items.some(
        (x) =>
          !x.known &&
          x.value.status === "new" &&
          x.value.method === "credit" &&
          x.value.first < month(x.value.date),
      ) && (
        <p role="alert">
          Confira o mês da fatura. Ele não pode ser anterior à compra.
        </p>
      )}
      {!!items.length && (
        <button
          className="primary"
          disabled={
            busy ||
            items.every((x) => x.known) ||
            items.some(
              (x) =>
                !x.known &&
                x.value.status === "new" &&
                x.value.method === "credit" &&
                x.value.first < month(x.value.date),
            )
          }
          onClick={() =>
            run(() =>
              commit(items.filter((x) => !x.known).map((x) => decision(x))),
            )
          }
        >
          {!safe.length && !pending.length
            ? "Concluir revisão"
            : "Confirmar " +
              safe.length +
              (pending.length
                ? " e guardar " +
                  pending.length +
                  (pending.length === 1 ? " pendência" : " pendências")
                : "")}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
