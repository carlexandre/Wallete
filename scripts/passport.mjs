import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Ferramenta pessoal executada fora do PWA. Nenhuma credencial vai no arquivo.
export async function passport(env, request = fetch) {
  const {
    PLUGGY_CLIENT_ID: clientId,
    PLUGGY_CLIENT_SECRET: clientSecret,
    PLUGGY_ITEM_ID: itemId,
    PLUGGY_ACCOUNT_ID: accountId,
    PLUGGY_MONTH: period,
  } = env;
  if (
    !clientId ||
    !clientSecret ||
    !itemId ||
    !accountId ||
    !/^\d{4}-(0[1-9]|1[012])$/.test(period)
  )
    throw Error(
      "Configure as cinco variáveis pessoais descritas em WALLETE-2.1.md.",
    );
  const api = async (path, options) => {
    const response = await request("https://api.pluggy.ai/" + path, {
      ...options,
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok)
      throw Error(
        "Acesso indisponível (" +
          response.status +
          "). Confira a autorização do Passport.",
      );
    return response.json();
  };
  const { apiKey } = await api("auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clientId, clientSecret }),
  });
  if (!apiKey) throw Error("Autorização indisponível.");
  const options = { headers: { "X-API-KEY": apiKey } };
  const accounts = await api(
    "accounts?" + new URLSearchParams({ itemId }),
    options,
  );
  const acc = accounts.results.find(
    (x) => x.id === accountId && x.itemId === itemId,
  );
  if (
    !acc ||
    acc.currencyCode !== "BRL" ||
    !["BANK", "CREDIT"].includes(acc.type)
  )
    throw Error("Confira o vínculo e a moeda da conta.");
  const [y, m] = period.split("-").map(Number);
  const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const output = ["date,title,amount,id"];
  let page = 1,
    pages = 1;
  do {
    const res = await api(
      "transactions?" +
        new URLSearchParams({
          accountId,
          from: period + "-01",
          to,
          page: String(page),
        }),
      options,
    );
    pages = res.totalPages;
    if (!Number.isInteger(pages) || pages > 100 || !Array.isArray(res.results))
      throw Error("Paginação inválida ou período muito grande.");
    for (const t of res.results) {
      if (t.status === "PENDING") continue;
      if (
        t.accountId !== accountId ||
        t.status !== "POSTED" ||
        !t.id ||
        !t.description ||
        !["DEBIT", "CREDIT"].includes(t.type) ||
        !Number.isFinite(t.amount) ||
        t.currencyCode !== "BRL"
      )
        throw Error(
          "Transação incompleta ou em outra moeda. Confira o extrato.",
        );
      const date = t.date.slice(0, 10);
      if (date.slice(0, 7) !== period) continue;
      const positive = (t.type === "DEBIT") === (acc.type === "CREDIT");
      const desc =
        (acc.type === "CREDIT" && !positive ? "Pagamento ou estorno · " : "") +
        t.description;
      const quote = (s) =>
        '"' +
        String(s)
          .replace(/^([=+@-])/, "'$1")
          .replaceAll('"', '""') +
        '"';
      output.push(
        [
          date,
          quote(desc),
          (positive ? "" : "-") + Math.abs(t.amount).toFixed(2),
          quote(t.id),
        ].join(","),
      );
    }
    page++;
  } while (page <= pages);
  return {
    csv: output.join("\n"),
    kind: acc.type === "CREDIT" ? "fatura" : "conta",
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const { csv, kind } = await passport(process.env);
    const file = "wallete-" + kind + "-" + process.env.PLUGGY_MONTH + ".csv";
    await writeFile(file, csv, { flag: "wx", mode: 0o600 });
    console.log("Confira e importe o arquivo pessoal no Wallete:", file);
  } catch (e) {
    console.error(
      e.code === "EEXIST"
        ? "Arquivo já existente. Preserve a cópia anterior."
        : e.message,
    );
    process.exitCode = 1;
  }
}
