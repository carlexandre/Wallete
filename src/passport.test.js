import { expect, it } from "vitest";
import { passport } from "../scripts/passport.mjs";
import { readFileText, preview } from "./imports";
import { fresh, empty } from "./finance";
it("Passport isolado só lê itens da conta autorizada e exporta sem credenciais", async () => {
  const env = {
    PLUGGY_CLIENT_ID: "client",
    PLUGGY_CLIENT_SECRET: "secret",
    PLUGGY_ITEM_ID: "owner",
    PLUGGY_ACCOUNT_ID: "personal",
    PLUGGY_MONTH: "2026-12",
  };
  const data = [
    { apiKey: "secret-key" },
    {
      results: [
        {
          id: "personal",
          itemId: "owner",
          currencyCode: "BRL",
          type: "CREDIT",
        },
      ],
    },
    {
      totalPages: 1,
      results: [
        {
          id: "t1",
          description: "Mercado, Centro",
          accountId: "personal",
          status: "POSTED",
          date: "2026-12-09",
          currencyCode: "BRL",
          type: "DEBIT",
          amount: 42.9,
        },
        { status: "PENDING" },
      ],
    },
  ];
  const { csv } = await passport(env, async () => ({
    ok: true,
    json: async () => data.shift(),
  }));
  expect(csv).not.toContain("secret");
  const rows = await preview(
    readFileText(csv),
    "card:main",
    fresh(),
    empty(),
    false,
  );
  expect(rows).toHaveLength(1);
  expect(rows[0].value).toMatchObject({
    amount: 4290,
    method: "credit",
    name: "Mercado, Centro",
  });
  await expect(passport({})).rejects.toThrow();
});
