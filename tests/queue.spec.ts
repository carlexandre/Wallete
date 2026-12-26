import { test, expect } from "@playwright/test";
import { build } from "esbuild";
test.use({ channel: "chrome" });
test("fila local por usuário sobrevive à reabertura offline e retoma em blocos", async ({
  page,
}) => {
  const result = await build({
    stdin: {
      contents: `
 import {createRoot} from 'react-dom/client'
 import {useQueue} from './useQueue'
 import {useState} from 'react'
 function App(){
 const [online,set]=useState(false)
 const q=useQueue(location.search.slice(1),online)
 return <><button onClick={()=>q.enqueue(Array.from({length:451},(_,i)=>({id:String(i),rev:0,value:{status:'new',origin:'account:main',method:'debit'}})))}>Salvar</button><button onClick={()=>set(true)}>Retomar</button><div>{q.queued.size}</div></>
 }
 createRoot(document.querySelector('main')).render(<App/>)
 `,
      loader: "tsx",
      resolveDir: process.cwd() + "/src",
    },
    write: false,
    bundle: true,
    jsx: "automatic",
    plugins: [
      {
        name: "mock",
        setup(b) {
          b.onResolve({ filter: /^\.\/store$/ }, () => ({
            path: "store",
            namespace: "mock",
          }));
          b.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
            contents:
              "export const trusted=()=>true;export async function sendBlock(uid,items){window.sent.push(...items.map(i=>uid+i.id))}",
          }));
        },
      },
    ],
  });
  await page.route("https://wallete.test/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body:
        "<main></main><script>window.sent=[];" +
        result.outputFiles[0].text +
        "</script>",
    }),
  );
  await page.goto("https://wallete.test/?A");
  await page.getByText("Salvar").click();
  await expect(page.locator("div")).toHaveText("451");
  await page.goto("https://wallete.test/?B");
  await page.getByText("Retomar").click();
  await expect(page.locator("div")).toHaveText("0");
  await page.goto("https://wallete.test/?A");
  await expect(page.locator("div")).toHaveText("451");
  await page.getByText("Retomar").click();
  await expect(page.locator("div")).toHaveText("0");
  expect(await page.evaluate(() => (window as any).sent)).toEqual(
    Array.from({ length: 451 }, (_, i) => "A" + i),
  );
  await page.reload();
  await expect(page.locator("div")).toHaveText("0");
});
