import {
  useState,
  useEffect,
  useRef,
  lazy,
  Suspense,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { MailCheck, Copy, Smartphone } from "lucide-react";
import { registerSW } from "virtual:pwa-register";
import {
  ChartPie,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  House,
  ReceiptText,
  CreditCard,
  Settings2,
  Sun,
  Moon,
  Eye,
  EyeOff,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  WifiOff,
  X,
  Check,
  ArrowRight,
  Download,
  LogOut,
  ShoppingBag,
  Car,
  Utensils,
  Heart,
  Music,
  Tag,
  Landmark,
  CalendarDays,
  Clock3,
  AlertCircle,
  Search,
  Layers,
  Trash2,
  Pencil,
  RefreshCw,
} from "lucide-react";
import {
  ledger,
  move,
  month,
  today,
  title,
  money,
  cents,
  cycle,
  dueNext,
  invoiceDates,
  type Card,
  categories,
  methods,
  defaultCard,
  total,
  suggest,
  color,
  legacy,
  type Row,
  type Entry,
  type Method,
  type Data,
} from "./finance";
import {
  auth,
  login,
  needsVerification,
  registerAccount,
  sendConfirmation,
  logout,
  demo,
  write,
  subscribe,
  trusted,
  type Write,
  type State,
} from "./store";
import "./style.css";
import { compare } from "./history";
import { appleDefaults, applePurchase, previousPurchase } from "./apple";
const Chart = lazy(() => import("./Chart"));
const tabs = ["Início", "Fatura", "Gastos", "Extrato", "Ajustes"];
const icons = [House, CreditCard, ChartPie, ReceiptText, Settings2];
const review = new URLSearchParams(location.search).has("revisar");
let incoming = review ? applePurchase(location.hash) : null;
if (review && location.hash) history.replaceState(null, "", "/?revisar=1");
const now = () => month(today());
const number = (n: number) => (n / 100).toFixed(2).replace(".", ",");
const pretty = (s: string) => s.split("-").reverse().join("/");
const error = (e: unknown) =>
  e instanceof Error && !e.message.includes("Firebase")
    ? e.message
    : "Não foi possível concluir. Confira a conexão e tente de novo.";
function Toggle({
  label,
  ...props
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="switch-option">
      <span>{label}</span>
      <input {...props} type="checkbox" role="switch" />
      <span className="switch-track" aria-hidden="true" />
    </label>
  );
}

function Logo() {
  const [k, set] = useState(0);
  return (
    <button
      className="logo"
      onClick={() => set(k + 1)}
      aria-label="Animar Wallete"
    >
      <svg key={k} viewBox="0 0 64 64" width="43" aria-hidden="true">
        <rect
          x="17"
          y="10"
          width="30"
          height="43"
          rx="6"
          fill="#ffb62f"
          transform="rotate(-26 32 49)"
        />
        <rect x="17" y="7" width="30" height="43" rx="6" fill="#fc508d" />
        <rect
          x="17"
          y="10"
          width="30"
          height="43"
          rx="6"
          fill="#8952ff"
          transform="rotate(26 32 49)"
        />
        <path
          d="M5 33Q32 45 59 33V49Q59 57 51 57H13Q5 57 5 49Z"
          fill="#3b83ff"
        />
        <path d="M32 39L38 46 32 53 26 46Z" fill="#fff" />
      </svg>
      Wallete
    </button>
  );
}
function CycleFields({ card, selected }: { card: Card; selected: string }) {
  const [close, setClose] = useState(String(card.close));
  const [due, setDue] = useState(String(card.due));
  const [next, setNext] = useState(dueNext(card));
  const [keep, setKeep] = useState(!!card.keepClosingMonth);
  const valid = [close, due].every(
    (v) => Number.isInteger(+v) && +v >= 1 && +v <= 31,
  );
  const preview = valid
    ? invoiceDates(selected, {
        ...card,
        close: +close,
        due: +due,
        dueNext: next,
      })
    : null;
  return (
    <>
      <div className="two">
        <label>
          Dia de fechamento
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max="31"
            required
            name="close"
            value={close}
            onChange={(e) => setClose(e.target.value)}
          />
        </label>
        <label>
          Dia de vencimento
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max="31"
            required
            name="due"
            value={due}
            onChange={(e) => setDue(e.target.value)}
          />
        </label>
      </div>
      <label>
        Mês do vencimento
        <select
          name="period"
          value={next ? "next" : "same"}
          onChange={(e) => setNext(e.target.value === "next")}
        >
          <option value="same">Mesmo mês do fechamento</option>
          <option value="next">Mês seguinte ao fechamento</option>
        </select>
      </label>
      <Toggle
        label="Manter gastos no mês atual"
        name="keepClosingMonth"
        checked={keep}
        onChange={(e) => setKeep(e.target.checked)}
        aria-describedby="month-help"
      />
      <small id="month-help">
        {keep
          ? "As compras ficam no mês da compra, mesmo após o fechamento. Cada parcela entra no orçamento do mês correspondente."
          : "O saldo da fatura entra nos compromissos e no orçamento do mês do vencimento."}
      </small>
      {preview && (
        <div className="cycle-preview" aria-live="polite">
          <b>Fatura de {title(selected)}</b>
          <div className="spread">
            <span>Gasto de</span>
            <strong>{title(keep ? selected : month(preview.dueDate))}</strong>
          </div>
          <div className="spread">
            <span>Fecha em</span>
            <strong>{pretty(preview.closeDate)}</strong>
          </div>
          <div className="spread">
            <span>Vence em</span>
            <strong>{pretty(preview.dueDate)}</strong>
          </div>
        </div>
      )}
    </>
  );
}
function Confirmation({
  user,
  onVerified,
  notice,
}: {
  user: User;
  onVerified: () => void;
  notice: string;
}) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [cooldown, setCooldown] = useState(false);
  useEffect(() => {
    if (!cooldown) return;
    const id = window.setTimeout(() => setCooldown(false), 60000);
    return () => clearTimeout(id);
  }, [cooldown]);
  async function check(resend = false) {
    setBusy(true);
    try {
      await user.reload();
      if (auth.currentUser?.uid !== user.uid) return;
      if (user.emailVerified) {
        await user.getIdToken(true);
        onVerified();
      } else if (resend) {
        await sendConfirmation(user);
        setMessage("E-mail reenviado. Confira também a pasta de spam.");
        setCooldown(true);
      } else
        setMessage(
          "A confirmação ainda não chegou. Abra o link do e-mail e tente novamente.",
        );
    } catch {
      setMessage(
        "Não foi possível concluir. Verifique a conexão e aguarde um minuto antes de tentar de novo.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel stack account-panel">
      <span className="tile purple">
        <MailCheck />
      </span>
      <h2>Confirme seu e-mail</h2>
      <p>
        Abra o link enviado para <strong>{user.email}</strong> e volte aqui para
        liberar sua carteira.
      </p>
      <small>Se a mensagem não aparecer, confira a pasta de spam.</small>
      {(message || notice) && <p role="status">{message || notice}</p>}
      <button className="primary" disabled={busy} onClick={() => check()}>
        Já confirmei meu e-mail
      </button>
      <button
        className="link"
        disabled={busy || cooldown}
        onClick={() => check(true)}
      >
        {cooldown ? "Reenvio disponível em um minuto" : "Reenviar e-mail"}
      </button>
      <button
        disabled={busy}
        onClick={async () => {
          await signOut(auth);
          localStorage.removeItem("wallete-private");
        }}
      >
        Voltar para entrar
      </button>
    </section>
  );
}
function Root() {
  const [signup, setSignup] = useState(false);
  const [pendingUser, setPendingUser] = useState<User | null>(null);
  const [uid, setUid] = useState<string | null>(null),
    [sample, setSample] = useState(false),
    [message, msg] = useState(""),
    [busy, wait] = useState(false);
  const [light, theme] = useState(localStorage.theme === "light"),
    [update, refresh] = useState(false);
  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        const pending = u && needsVerification(u) ? u : null;
        setPendingUser(pending);
        setUid(pending ? "" : u?.uid || "");
        if (!u) {
          setSignup(false);
          msg("");
        }
      }),
    [],
  );
  useEffect(() => {
    if (import.meta.env.PROD)
      registerSW({
        onNeedRefresh() {
          refresh(true);
        },
      });
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
    localStorage.theme = light ? "light" : "dark";
  }, [light]);
  const toggle = (
    <button
      className="circle"
      aria-label="Alternar tema"
      onClick={() => theme(!light)}
    >
      {light ? <Moon /> : <Sun />}
    </button>
  );
  async function enter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    wait(true);
    msg("");
    try {
      if (signup) await registerAccount(fd);
      else
        await login(
          String(fd.get("name")),
          String(fd.get("pass")),
          fd.has("trust"),
        );
    } catch (e) {
      const code = (e as { code?: string }).code;
      msg(
        !signup
          ? "Não foi possível entrar. Confira seu usuário ou e-mail, senha e conexão."
          : auth.currentUser
            ? "A conta foi criada, mas o cadastro não foi concluído. Use Reenviar e-mail."
            : code === "auth/email-already-in-use"
              ? "Este e-mail já tem uma conta. Escolha Entrar."
              : code === "auth/weak-password" ||
                  code === "auth/password-does-not-meet-requirements"
                ? "Escolha uma senha mais forte, com letras, números e símbolos."
                : "Não foi possível criar a conta. Confira os dados e a conexão.",
      );
    } finally {
      wait(false);
    }
  }
  if (uid === null)
    return (
      <div className="center">
        <Logo />
      </div>
    );
  if (uid || (sample && !pendingUser))
    return (
      <Workspace
        key={uid || "sample"}
        uid={uid}
        exit={() => setSample(false)}
        toggle={toggle}
        update={update}
      />
    );
  return (
    <main className="center login">
      <div className="top">
        <Logo />
        {toggle}
      </div>
      <section
        className={signup || pendingUser ? "welcome onboarding" : "welcome"}
      >
        <div className="intro">
          <span className="eyebrow">FINANÇAS PESSOAIS</span>
          <h1>
            Seu mês,
            <br />
            carta por carta<span>.</span>
          </h1>
          <p>Compras, faturas e orçamento em uma só carteira.</p>
          <img src="/valete.svg" alt="Valete de ouros na carteira" />
        </div>
        {pendingUser && !busy ? (
          <Confirmation
            user={pendingUser}
            notice={message}
            onVerified={() => {
              setUid(pendingUser.uid);
              setPendingUser(null);
            }}
          />
        ) : (
          <form
            key={String(signup)}
            className="panel stack account-panel"
            onSubmit={enter}
          >
            <h2>{signup ? "Criar conta" : "Entrar no Wallete"}</h2>
            {review && !signup && (
              <p className="apple-note">
                Apple Pay · Entre para revisar sua compra. Nada será salvo até
                você confirmar.
              </p>
            )}
            {signup ? (
              <>
                <label>
                  Nome
                  <input
                    name="fullName"
                    autoComplete="name"
                    placeholder="Como você se chama?"
                    required
                    pattern=".*\S.*"
                    maxLength={60}
                  />
                </label>
                <label>
                  Usuário
                  <input
                    name="handle"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    pattern="[a-zA-Z0-9_.]{3,24}"
                    maxLength={24}
                    title="Use de 3 a 24 letras sem acento, números, ponto ou sublinhado."
                    placeholder="Seu apelido, sem @"
                  />
                </label>
                <label>
                  E-mail
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="voce@exemplo.com"
                    pattern=".+@.+\..+"
                  />
                  <small>
                    Use seu e-mail para confirmar a conta e entrar. O usuário é
                    seu apelido no perfil.
                  </small>
                </label>
              </>
            ) : (
              <label>
                Usuário ou e-mail
                <input
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  name="name"
                  placeholder="Seu usuário ou e-mail"
                  required
                />
              </label>
            )}
            <label>
              Senha
              <input
                type="password"
                name="pass"
                autoComplete={signup ? "new-password" : "current-password"}
                minLength={signup ? 8 : undefined}
                placeholder={signup ? "Pelo menos 8 caracteres" : "Sua senha"}
                required
              />
            </label>
            <Toggle
              label="Manter acesso offline neste aparelho pessoal"
              name="trust"
              aria-describedby="offline-help"
            />
            <small id="offline-help">
              Ao ativar, dados financeiros ficam armazenados neste navegador.
            </small>
            {message && <p role="alert">{message}</p>}
            <button disabled={busy} className="primary">
              {busy
                ? "Aguarde…"
                : signup
                  ? "Criar conta e enviar confirmação"
                  : "Entrar"}
              <ArrowRight />
            </button>
            <button
              type="button"
              className="link account-change"
              disabled={busy}
              onClick={() => {
                setSignup(!signup);
                msg("");
              }}
            >
              {signup ? "Já tenho conta · Entrar" : "Criar conta"}
            </button>
            {!signup && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setSample(true)}
                className="link"
              >
                Explorar com dados fictícios
              </button>
            )}
          </form>
        )}
      </section>
    </main>
  );
}
function AppleGuide({ card, preview }: { card: string; preview: () => void }) {
  const url = location.origin + "/?revisar=1#";
  const [copy, setCopy] = useState<"ready" | "done" | "manual">("ready");
  const link = useRef<HTMLInputElement>(null);
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopy("done");
    } catch {
      link.current?.focus();
      link.current?.select();
      setCopy("manual");
    }
  }
  return (
    <section className="stack apple-guide">
      <div>
        <span className="eyebrow">APPLE PAY · IPHONE</span>
        <h2>Do pagamento ao registro</h2>
        <p>
          Receba o valor e a loja da Carteira, confira a categoria sugerida e
          confirme a compra.
        </p>
      </div>
      <ol>
        <li>
          <div>
            <b>Copie o início do link, incluindo o #</b>
            <input
              ref={link}
              aria-label="Link para o Atalhos"
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <button className="primary" onClick={copyLink}>
              {copy === "done" ? <Check /> : <Copy />}
              <span aria-live="polite">
                {copy === "done" ? "Link copiado" : "Copiar link"}
              </span>
            </button>
            {copy === "manual" && (
              <small role="status">
                Toque e segure o link e escolha Copiar.
              </small>
            )}
          </div>
        </li>
        <li>
          <div>
            <b>Escolha o cartão no iPhone</b>
            <p>
              Abra <strong>Atalhos → Automação → +</strong> e escolha{" "}
              <strong>Transação</strong>. Se for a primeira vez, toque em Nova
              Automação.
            </p>
            <p>
              Selecione o cartão {card} da Carteira para acionar ao aproximar.
              Marque <strong>Executar Imediatamente</strong> se disponível e
              toque em Seguinte.
            </p>
          </div>
        </li>
        <li>
          <div>
            <b>Monte a ação Texto</b>
            <p>
              Em Nova Automação em Branco, adicione <strong>Texto</strong>.
              Insira duas variáveis de <strong>Entrada do Atalho</strong>{" "}
              separadas por um ponto e vírgula.
            </p>
            <div className="apple-tokens">
              <span>Valor</span>;<span>Estabelecimento</span>
            </div>
            <p>
              Toque em cada variável para escolher a propriedade. Use{" "}
              <strong>Valor (Amount)</strong> na primeira e{" "}
              <strong>Comerciante (Merchant)</strong> na segunda. Digite apenas
              o separador.
            </p>
          </div>
        </li>
        <li>
          <div>
            <b>Codifique o texto e abra o link</b>
            <p>
              Adicione <strong>Codificar URL</strong> usando o Texto anterior.
              Depois, em <strong>Abrir URLs</strong>, cole o início do link e
              insira o resultado codificado logo após o #, sem espaço. Salve.
            </p>
            <div className="apple-tokens">
              …/?revisar=1#<span>Texto codificado</span>
            </div>
          </div>
        </li>
      </ol>
      <div className="apple-note">
        <b>O que acontece depois?</b>
        <p>
          Confira valor, loja, crédito ou débito e categoria. Se o iPhone não
          enviar algum dado, complete o campo. Use apenas compras em reais.
        </p>
        <small>
          Pode ser preciso desbloquear o iPhone e entrar no navegador, mesmo com
          o app instalado.
        </small>
      </div>
      <button className="primary" onClick={preview}>
        <Smartphone /> Testar sem salvar
      </button>
      <details>
        <summary>Não encontrei Transação</summary>
        <p>
          Confira se o cartão está na Carteira do iPhone e se há atualizações do
          iOS. Se a opção não aparecer, use a revisão manual em Ajustes.
        </p>
        <a
          className="link"
          href="https://support.apple.com/pt-br/guide/shortcuts/apd65c67538a/ios"
          target="_blank"
          rel="noreferrer"
        >
          Ajuda da Apple ↗
        </a>
      </details>
    </section>
  );
}
type Modal =
  | "appleGuide"
  | "appleTest"
  | "new"
  | "edit"
  | "pay"
  | "card"
  | "budget"
  | "detail"
  | "suggest"
  | "remove"
  | "shortcut"
  | "signout"
  | "archive"
  | "override"
  | "month"
  | "group"
  | "update";
function Workspace({
  uid,
  exit,
  toggle,
  update,
}: {
  uid: string;
  exit: () => void;
  toggle: ReactNode;
  update: boolean;
}) {
  const [state, setState] = useState<State | null>(() => (uid ? null : demo())),
    [fatal, fail] = useState("");
  const [online, net] = useState(navigator.onLine),
    [tab, go] = useState(0),
    [m, select] = useState(now()),
    [hidden, conceal] = useState(false);
  const [modal, open] = useState<Modal | null>(null),
    [row, pick] = useState<Row>(),
    [paidRows, choose] = useState<Row[]>([]),
    [category, filter] = useState("all");
  const [consumption, view] = useState(false),
    [q, query] = useState(""),
    [method, by] = useState("all"),
    [err, msg] = useState(""),
    [busy, wait] = useState(false),
    [notice, toast] = useState("");
  const [edit, set] = useState<Entry>(() => blank()),
    [manual, manualCycle] = useState(false),
    [selectedMethod, selectMethod] = useState(false),
    [tagged, tag] = useState(false),
    [payValues, allocate] = useState<Record<string, string>>({});
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!uid) return;
    const subs = subscribe(uid, setState, fail);
    return () => subs.forEach((fn) => fn());
  }, [uid]);
  useEffect(() => {
    const f = () => net(navigator.onLine);
    window.addEventListener("online", f);
    window.addEventListener("offline", f);
    return () => {
      window.removeEventListener("online", f);
      window.removeEventListener("offline", f);
    };
  }, []);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => toast(""), 5000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  useEffect(() => {
    msg("");
    if (modal && state) {
      dialog.current?.showModal();
      dialog.current
        ?.querySelector<HTMLElement>(".sheet")
        ?.focus({ preventScroll: true });
      dialog.current?.scrollTo(0, 0);
    } else dialog.current?.close();
  }, [modal, !!state]);
  const card = state?.data.cards.main || defaultCard;
  function blank(): Entry {
    return {
      name: "",
      amount: 0,
      date: today(),
      method: "debit",
      first: now(),
      cat: "unknown",
      due: 1,
      fixed: false,
      count: 1,
    };
  }
  useEffect(() => {
    if (incoming && state) {
      startApple(false, incoming);
      incoming = null;
      history.replaceState(null, "", "/");
    }
  }, [!!state]);
  if (fatal || !state)
    return (
      <div className="center stack">
        <Logo />
        <p>{fatal || "Carregando sua carteira…"}</p>
        <button onClick={() => location.reload()}>Recarregar</button>
      </div>
    );
  const { book, data: d, pending, cached } = state;
  const {
    income,
    due,
    commit,
    consumption: buys,
    payable,
    closingForPayment,
  } = ledger(book, d, m);
  const bill = due.filter((x) => x.method === "credit"),
    remaining = (r: Row) => r.amount - r.paid;
  const paid = commit.reduce((n, x) => n + x.paid, 0),
    expenses = total(commit),
    dueTotal = expenses - paid;
  const incomeTotal = total(income),
    billTotal = total(bill),
    billDue = bill.reduce((n, r) => n + remaining(r), 0);
  const { dueDate, closeDate } = invoiceDates(m, card);
  const paymentBalance = payable.reduce((sum, r) => sum + remaining(r), 0);
  const paymentDate = invoiceDates(closingForPayment, card).dueDate;
  const budget = d.budgets[m + "_all"]?.amount || 0;
  const value = (x: number) => (hidden ? "••••" : money(x));
  const sorted = [...buys, ...income].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const report = consumption ? buys : commit;
  const grouped = (rows: Row[]) =>
    Object.keys(categories)
      .map((cat) => ({ cat, amount: total(rows.filter((r) => r.cat === cat)) }))
      .filter((x) => x.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  const groups = grouped(report);
  const old = legacy(book, m, d).filter(
    (r) =>
      r.method !== "income" &&
      r.cat === "unknown" &&
      !d.overrides[r.id]?.cat &&
      !d.overrides[r.id]?.deleted,
  );
  const amountDue = (r: Row) =>
    r.method === "credit" ? invoiceDates(r.first, card).dueDate : r.date;
  const items = due
    .filter((r) => !["credit", "pix", "debit"].includes(r.method))
    .sort((a, b) => amountDue(a).localeCompare(amountDue(b)));
  function start(p: Modal = "new") {
    pick(undefined);
    manualCycle(false);
    tag(false);
    const date = m === now() ? today() : m + "-01";
    set({ ...blank(), date, first: m });
    open(p);
  }
  function startApple(
    test = false,
    purchase = applePurchase(test ? "#42,90;Mercado São Luiz" : ""),
  ) {
    pick(undefined);
    selectMethod(false);
    manualCycle(false);
    tag(false);
    const defaults = appleDefaults(purchase.name, d);
    set({
      ...blank(),
      ...purchase,
      ...defaults,
      first: defaults.method === "credit" ? cycle(today(), card) : now(),
      due: card.due,
    });
    open(test ? "appleTest" : "shortcut");
  }
  function details(r: Row) {
    pick({ ...r, amount: r.originalAmount ?? r.amount });
    open("detail");
  }
  function payment(rows: Row[]) {
    const left = rows.filter((x) => remaining(x) > 0);
    choose(left);
    allocate(Object.fromEntries(left.map((r) => [r.id, number(remaining(r))])));
    open("pay");
  }
  function changeMonth(next: string) {
    if (!/^\d{4}-\d\d$/.test(next) || next < "1900-01" || next > "2200-12")
      return;
    document.documentElement.style.setProperty(
      "--slide",
      next < m ? "-18px" : "18px",
    );
    select(next);
    filter("all");
    open(null);
  }
  async function save(changes: Write[], text = "Alterações salvas") {
    if (busy || !changes.length) return;
    msg("");
    wait(true);
    try {
      if (uid) await write(uid, d, changes, toast);
      else {
        const data = structuredClone(d);
        for (const c of changes)
          Object.assign(data[c.kind], {
            [c.id]: {
              ...c.value,
              op: crypto.randomUUID(),
              rev: (data[c.kind][c.id]?.rev || 0) + 1,
              deleted: !!c.remove,
            },
          });
        setState({ ...state!, data });
      }
      open(null);
      toast(uid ? text : "Demonstração · " + text);
    } catch (e) {
      msg(error(e));
    } finally {
      wait(false);
    }
  }
  function form(fn: (fd: FormData) => void) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      msg("");
      try {
        fn(new FormData(e.currentTarget));
      } catch (e) {
        msg(error(e));
      }
    };
  }
  function nav(i: number) {
    go(i);
    filter("all");
    query("");
    by("all");
    window.scrollTo(0, 0);
  }
  function navButton(i: number) {
    const Icon = icons[i];
    return (
      <button
        key={i}
        aria-current={tab === i ? "page" : undefined}
        onClick={() => nav(i)}
      >
        <Icon />
        {tabs[i]}
      </button>
    );
  }
  function line(r: Row, mode: "bill" | "commit" | "normal" = "normal") {
    const Icon =
      (
        {
          food: Utensils,
          transport: Car,
          home: House,
          leisure: Music,
          health: Heart,
          shopping: ShoppingBag,
        } as Record<string, typeof Tag>
      )[r.cat] || (r.method === "income" ? Landmark : Tag);
    const note =
      mode === "bill"
        ? remaining(r) === 0
          ? "Pago"
          : r.paid
            ? "Faltam " + value(remaining(r))
            : "Em aberto"
        : mode === "commit"
          ? remaining(r) === 0
            ? "Pago"
            : r.estimated
              ? "Sem vencimento"
              : (amountDue(r) < today() ? "Atrasado · " : "Vence ") +
                pretty(amountDue(r))
          : r.estimated
            ? "Mês estimado"
            : pretty(r.date);
    return (
      <button key={r.id} className="line" onClick={() => details(r)}>
        <span className="tile" style={{ color: color(r.cat) }}>
          <Icon />
        </span>
        <span className="grow">
          <b>
            {r.name}
            {r.part ? " · " + r.part : ""}
          </b>
          <small>
            {r.group || methods[r.method]} · {note}
          </small>
        </span>
        <strong className={r.method === "income" ? "green" : ""}>
          {value(r.amount)}
        </strong>
        <ChevronRight size={15} />
      </button>
    );
  }
  function list(rows: Row[], mode?: "bill" | "commit" | "normal") {
    return rows.length ? (
      rows.map((x) => line(x, mode))
    ) : (
      <div className="empty">
        <Layers />
        <span>Nenhum lançamento neste período.</span>
      </div>
    );
  }
  function progress(n: number, max: number) {
    return (
      <div className="meter">
        <i
          style={{
            width: (max ? Math.min(100, (100 * n) / max) : 0) + "%",
            background: n > max ? "var(--red)" : undefined,
          }}
        />
      </div>
    );
  }
  function budgetLine(id: string, amount: number, limit: number) {
    return (
      <button
        className="budget"
        key={id}
        onClick={() => {
          filter(id);
          open("budget");
        }}
      >
        <span className="spread">
          <b>{id === "all" ? "Limite geral" : categories[id]}</b>
          <small>
            {value(amount)} de {value(limit)}
          </small>
        </span>
        {progress(amount, limit)}
        <small>
          {value(Math.abs(limit - amount))}{" "}
          {amount > limit ? "acima do limite" : "disponíveis"}
        </small>
      </button>
    );
  }
  const header = (label: string, action?: ReactNode) => (
    <div className="spread heading">
      <h2>{label}</h2>
      {action}
    </div>
  );
  const paymentButton = (rows: Row[]) => (
    <button
      className="primary"
      disabled={!online || !rows.some((r) => remaining(r) > 0)}
      onClick={() => payment(rows)}
    >
      <Check /> {!online ? "Conecte-se para pagar" : "Registrar pagamento"}
    </button>
  );
  const hero = (
    <section className="hero">
      <div className="heroCopy">
        <span>Saldo previsto</span>
        <h1>{value(incomeTotal - expenses)}</h1>
      </div>
      <img src="/valete.svg" alt="" />
      <div className="metrics">
        <div>
          <small>
            <ArrowDownLeft />
            Entradas
          </small>
          <b>{value(incomeTotal)}</b>
        </div>
        <div>
          <small>
            <ArrowUpRight />
            Compromissos
          </small>
          <b>{value(expenses)}</b>
        </div>
      </div>
    </section>
  );
  const billing = (
    <button
      className="line"
      onClick={() => {
        if (payable.length) changeMonth(closingForPayment);
        nav(1);
      }}
    >
      <span className="tile purple">
        <CreditCard />
      </span>
      <span className="grow">
        <b>Fatura {card.name}</b>
        <small>
          {payable.length
            ? title(closingForPayment) +
              " · " +
              (!paymentBalance
                ? "Paga"
                : d.cards.main
                  ? "Vence " + pretty(paymentDate)
                  : "Configurar vencimento")
            : !d.cards.main
              ? "Configurar fatura"
              : "Sem fatura neste mês"}
        </small>
      </span>
      <strong>{value(paymentBalance)}</strong>
      <ChevronRight size={16} />
    </button>
  );
  const budgetPanel = (
    <section className="panel">
      {header(
        "Orçamentos",
        <button
          className="link"
          onClick={() => {
            filter("all");
            open("budget");
          }}
        >
          Configurar
        </button>,
      )}
      {budget ? (
        budgetLine("all", expenses, budget)
      ) : (
        <p>Defina um limite mensal para acompanhar quanto ainda pode gastar.</p>
      )}
      {Object.keys(categories).map((c) =>
        d.budgets[m + "_" + c]?.amount
          ? budgetLine(
              c,
              total(commit.filter((x) => x.cat === c)),
              d.budgets[m + "_" + c].amount,
            )
          : null,
      )}
    </section>
  );
  const home = (
    <>
      <div className="stack">
        {hero}
        <section className="panel">
          {header(
            "Pagamentos",
            <span className="tag">
              {expenses ? Math.round((paid / expenses) * 100) : 0}% pagos
            </span>,
          )}
          {progress(paid, expenses)}
          <div className="metrics">
            <div>
              <small>Já pago</small>
              <b className="green">{value(paid)}</b>
            </div>
            <div>
              <small>A pagar</small>
              <b>{value(dueTotal)}</b>
            </div>
          </div>
          {billing}
          {items.map((r) => line(r, "commit"))}
        </section>
      </div>
      <div className="stack">
        <section className="panel">
          {header(
            "Movimentações",
            <button className="link" onClick={() => nav(3)}>
              Ver extrato
            </button>,
          )}
          {list(sorted.slice(0, 5))}
        </section>
        {budgetPanel}
      </div>
    </>
  );
  const invoice = (
    <>
      <div className="stack">
        <section className="hero violet">
          <span>
            {card.name} ·{" "}
            {!billTotal
              ? "Sem compras"
              : !billDue
                ? "Paga"
                : !d.cards.main
                  ? "Em aberto"
                  : today() > dueDate
                    ? "Vencida"
                    : billDue < billTotal
                      ? "Parcialmente paga"
                      : today() >= closeDate
                        ? "Fechada"
                        : "Aberta"}
          </span>
          <h1>{value(billTotal)}</h1>
          <img src="/valete.svg" alt="" />
          <div className="metrics">
            <div>
              <small>Fechamento</small>
              <b>{d.cards.main ? pretty(closeDate) : title(m)}</b>
            </div>
            <div>
              <small>Vencimento</small>
              <b>{d.cards.main ? pretty(dueDate) : title(month(dueDate))}</b>
            </div>
          </div>
        </section>
        <section className="panel stack">
          {header(
            "Saldo da fatura",
            <button className="link" onClick={() => open("card")}>
              {d.cards.main ? "Editar cartão" : "Configurar cartão"}
            </button>,
          )}
          {!d.cards.main && (
            <p>Configure os dias de fechamento e vencimento do seu cartão.</p>
          )}
          {card.limit > 0 && (
            <small>Limite contratado · {value(card.limit)}</small>
          )}
          {progress(billTotal - billDue, billTotal)}
          <div className="metrics">
            <div>
              <small>Pago</small>
              <b className="green">{value(billTotal - billDue)}</b>
            </div>
            <div>
              <small>Restante</small>
              <b>{value(billDue)}</b>
            </div>
          </div>
          {paymentButton(bill)}
        </section>
      </div>
      <div className="stack">
        <section className="panel">
          {header("Compras na fatura")}
          {list(bill, "bill")}
        </section>
        <section className="panel">
          {header("Próximas faturas")}
          {[1, 2, 3].map((n) => {
            const next = move(m, n);
            return (
              <button
                key={n}
                className="line"
                onClick={() => changeMonth(next)}
              >
                <CalendarDays />
                <span className="grow cap">{title(next)}</span>
                <b>
                  {value(
                    ledger(book, d, next)
                      .due.filter((r) => r.method === "credit")
                      .reduce((a, r) => a + remaining(r), 0),
                  )}
                </b>
                <ChevronRight />
              </button>
            );
          })}
        </section>
      </div>
    </>
  );
  const points = Array.from({ length: 6 }, (_, i) => {
    const next = move(m, i - 5),
      stats = ledger(book, d, next);
    return {
      name: title(next).slice(0, 3),
      value: total(consumption ? stats.consumption : stats.commit),
    };
  });
  let pos = 0;
  const stops = groups
    .map((g) => {
      const start = pos;
      pos += (g.amount / total(report)) * 100;
      return color(g.cat) + " " + start + "% " + pos + "%";
    })
    .join(",");
  const reports = (
    <>
      <div className="stack">
        <section className="panel stack">
          <div className="segment">
            {["Compromissos", "Consumo"].map((n, i) => (
              <button
                key={i}
                aria-pressed={consumption === !!i}
                onClick={() => view(!!i)}
              >
                {n}
              </button>
            ))}
          </div>
          <div
            className="donut"
            key={String(consumption)}
            style={{
              background: stops
                ? "conic-gradient(" + stops + ")"
                : "var(--line)",
            }}
          >
            <div>
              <small>{consumption ? "Consumo" : "Compromissos"}</small>
              <h2>{value(total(report))}</h2>
            </div>
          </div>
          {report.some((x) => x.estimated) && (
            <small>Inclui histórico com mês estimado.</small>
          )}
          {groups.map((g) => (
            <button
              className="spread"
              key={g.cat}
              onClick={() => {
                filter(g.cat);
                open("group");
              }}
            >
              <span>
                <i className="dot" style={{ background: color(g.cat) }} />
                {categories[g.cat]}
              </span>
              <b>{value(g.amount)}　›</b>
            </button>
          ))}
          {old.length > 0 && (
            <button className="link" onClick={() => open("suggest")}>
              Revisar {old.length} sem categoria
            </button>
          )}
        </section>
      </div>
      <div className="stack">
        <section className="panel stack">
          {header("Últimos seis meses")}
          {!hidden && (
            <Suspense fallback="Carregando…">
              <Chart points={points} />
            </Suspense>
          )}
          {Object.entries(methods).map(([k, n]) => {
            const amount = total(report.filter((x) => x.method === k));
            return amount ? (
              <div key={k} className="spread">
                <span>{n}</span>
                <b>{value(amount)}</b>
              </div>
            ) : null;
          })}
        </section>
        {budgetPanel}
      </div>
    </>
  );
  const extract = (
    <section className="panel wide stack">
      {header(
        "Extrato",
        <button className="link" onClick={() => open("suggest")}>
          Categorizar histórico
        </button>,
      )}
      <div className="search">
        <Search />
        <input
          aria-label="Buscar"
          value={q}
          onChange={(e) => query(e.target.value)}
          placeholder="Buscar movimentação"
        />
        <div className="method-filter">
          <select
            aria-label="Modalidade"
            value={method}
            onChange={(e) => by(e.target.value)}
          >
            <option value="all">Todas</option>
            {Object.entries(methods).map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </div>
      </div>
      <div>
        {list(
          sorted.filter(
            (r) =>
              (method === "all" || r.method === method) &&
              r.name.toLowerCase().includes(q.toLowerCase()),
          ),
        )}
      </div>
    </section>
  );
  const settings = (
    <section className="panel stack wide">
      {header(state.name || "Minha carteira")}
      <button className="line" onClick={() => open("card")}>
        <CreditCard />
        Configurar cartão e vencimento
      </button>
      <button className="line" onClick={() => open("archive")}>
        <Download />
        Histórico e backup
      </button>
      <div className="apple-card">
        <button className="line" onClick={() => open("appleGuide")}>
          <span className="tile purple">
            <Wallet />
          </span>
          <span className="grow">
            <b>Configurar Apple Pay</b>
            <small>Valor e loja pelo Atalhos em 4 passos</small>
          </span>
          <ChevronRight />
        </button>
        <button className="link" onClick={() => startApple()}>
          Revisar compra manualmente
        </button>
      </div>
      <small>
        {trusted()
          ? "Uso offline habilitado neste aparelho."
          : "O modo offline pode ser ativado ao entrar."}
      </small>
      <button className="line" onClick={() => open("signout")}>
        <LogOut />
        Sair
      </button>
    </section>
  );
  const pages = [home, invoice, reports, extract, settings];
  return (
    <div className="shell">
      <aside>
        <Logo key={tab} />
        <nav>{tabs.map((_, i) => navButton(i))}</nav>
        <button className="primary" onClick={() => start()}>
          <Plus />
          Novo lançamento
        </button>
      </aside>
      <main>
        <header>
          <div className="mobile">
            <Logo key={tab} />
          </div>
          <h2 className="desktop">{tabs[tab]}</h2>
          <div className="controls">
            <button
              className="circle"
              aria-label="Ocultar valores"
              onClick={() => conceal(!hidden)}
            >
              {hidden ? <EyeOff /> : <Eye />}
            </button>
            {toggle}
            <button
              className="mobile circle"
              aria-label="Ajustes"
              onClick={() => nav(4)}
            >
              <Settings2 />
            </button>
          </div>
        </header>
        {!uid && (
          <div className="banner">
            Dados fictícios · Não serão salvos
            <button onClick={exit}>Sair da demo</button>
          </div>
        )}
        {uid && (!online || pending > 0 || cached) && (
          <div className="banner">
            {!online ? <WifiOff /> : <RefreshCw />}
            {!online
              ? "Sem internet · Dados locais"
              : cached
                ? "Conferindo dados…"
                : "Sincronizando"}{" "}
            {pending > 0 && pending + " pendente(s)"}
            {cached && !sorted.length && " · Mês sem dados locais"}
          </div>
        )}
        {update && (
          <button className="link" onClick={() => open("update")}>
            Atualização disponível
          </button>
        )}
        <div className="month">
          <button
            aria-label="Mês anterior"
            onClick={() => changeMonth(move(m, -1))}
          >
            <ChevronLeft />
          </button>
          <button className="cap" onClick={() => open("month")}>
            {title(m)}
            <ChevronDown size={16} />
          </button>
          <button
            aria-label="Próximo mês"
            onClick={() => changeMonth(move(m, 1))}
          >
            <ChevronRight />
          </button>
        </div>
        {uid &&
        cached &&
        !sorted.length &&
        !commit.length &&
        !bill.length &&
        tab !== 4 ? (
          <div className="panel">
            <p>
              O mês ainda não foi carregado neste aparelho. Conecte-se para
              conferir os valores.
            </p>
          </div>
        ) : (
          <div className="gridPage" key={tab + m}>
            {pages[tab]}
          </div>
        )}
      </main>
      <nav className="bottom">
        {navButton(0)}
        {navButton(1)}
        <button
          className="plus"
          aria-label="Novo lançamento"
          onClick={() => start()}
        >
          <Plus />
        </button>
        {navButton(2)}
        {navButton(3)}
      </nav>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      <dialog
        ref={dialog}
        onCancel={() => open(null)}
        onClick={(e) => {
          if (e.target === dialog.current && !busy) open(null);
        }}
      >
        <div className="sheet stack" key={modal} tabIndex={-1}>
          <div className="spread">
            <Logo />
            <button
              className="circle"
              aria-label="Fechar"
              disabled={busy}
              onClick={() => open(null)}
            >
              <X />
            </button>
          </div>
          {modal && renderForm(modal)}
          {err && (
            <div role="alert">
              <AlertCircle />
              {err}
            </div>
          )}
        </div>
      </dialog>
    </div>
  );
  function renderForm(k: Modal): ReactNode {
    if (k === "appleGuide")
      return <AppleGuide card={card.name} preview={() => startApple(true)} />;
    const apple = k === "shortcut" || k === "appleTest";
    const primary = (label: string) => (
      <button disabled={busy} className="primary">
        {busy ? "Aguarde…" : label}
      </button>
    );
    const catOptions = Object.entries(categories).map(([id, name]) => (
      <option key={id} value={id}>
        {name}
      </option>
    ));
    const dateField = (label: string, date: string) => (
      <label>
        {label}
        <input
          type="date"
          name="date"
          min="1900-01-01"
          max="2200-12-31"
          required
          defaultValue={date}
        />
      </label>
    );
    const field = (name: string, label: string, val = 0) => (
      <label>
        {label}
        <input
          name={name}
          inputMode="decimal"
          placeholder="0,00"
          defaultValue={val ? number(val) : ""}
          required
        />
      </label>
    );
    if (k === "month")
      return (
        <form
          className="stack"
          onSubmit={form((f) => changeMonth(String(f.get("m"))))}
        >
          <h2>Escolher mês</h2>
          <input type="month" name="m" required defaultValue={m} />
          {primary("Ir para o mês")}
          <button type="button" onClick={() => changeMonth(now())}>
            Voltar ao mês atual
          </button>
        </form>
      );
    if (k === "group")
      return (
        <>
          <h2>{categories[category]}</h2>
          {list(report.filter((r) => r.cat === category))}
        </>
      );
    if (k === "card")
      return (
        <form
          className="stack"
          onSubmit={form((f) => {
            const next = f.get("period") === "next";
            if (!next && Number(f.get("due")) < Number(f.get("close"))) {
              throw Error(
                "O vencimento não pode vir antes do fechamento. Escolha o mês seguinte ou ajuste os dias.",
              );
            }
            save([
              {
                kind: "cards",
                id: "main",
                value: {
                  name: String(f.get("name")).trim(),
                  limit: cents(String(f.get("limit") || 0)),
                  close: Number(f.get("close")),
                  due: Number(f.get("due")),
                  dueNext: next,
                  keepClosingMonth: f.has("keepClosingMonth"),
                },
              },
            ]);
          })}
        >
          <h2>Meu cartão</h2>
          <label>
            Nome
            <input required name="name" defaultValue={card.name} />
          </label>
          <CycleFields card={card} selected={m} />
          <label>
            Limite do cartão (opcional)
            <input
              name="limit"
              inputMode="decimal"
              defaultValue={number(card.limit)}
            />
          </label>
          <p>
            A regra vale para todas as faturas deste cartão. As datas dos
            pagamentos são preservadas. Antecipações contam no mês em que foram
            pagas.
          </p>
          {primary("Salvar cartão")}
        </form>
      );
    if (k === "budget")
      return (
        <form
          className="stack"
          onSubmit={form((f) => {
            const amount = cents(String(f.get("amount")));
            const repeats = Number(f.get("n"));
            save(
              Array.from({ length: repeats }, (_, i) => ({
                kind: "budgets",
                id: move(m, i) + "_" + category,
                value: { amount },
              })),
            );
          })}
        >
          <h2>Orçamento de {title(m)}</h2>
          <label>
            Limite
            <select value={category} onChange={(e) => filter(e.target.value)}>
              <option value="all">Geral</option>
              {catOptions}
            </select>
          </label>
          <div key={category}>
            {field(
              "amount",
              "Valor em reais",
              d.budgets[m + "_" + category]?.amount,
            )}
          </div>
          <small>Use zero para desativar o limite.</small>
          <label>
            Aplicar a
            <select name="n">
              <option value="1">Este mês</option>
              <option value="3">Este e os próximos 2 meses</option>
              <option value="12">12 meses consecutivos</option>
            </select>
          </label>
          {primary("Salvar orçamento")}
        </form>
      );
    if (k === "pay") {
      const sum = paidRows.reduce((s, r) => {
        try {
          return s + cents(payValues[r.id] || "0");
        } catch {
          return s;
        }
      }, 0);
      return (
        <form
          className="stack"
          onSubmit={form((f) => {
            const date = String(f.get("date"));
            const writes: Write[] = [];
            for (const r of paidRows) {
              const amount = cents(payValues[r.id] || "0");
              if (!amount) continue;
              const freshRow = ledger(book, d, r.first).due.find(
                (v) => v.id === r.id,
              );
              if (
                !freshRow ||
                freshRow.amount !== r.amount ||
                freshRow.paid !== r.paid
              )
                throw Error(
                  "O saldo mudou. Feche e abra a fatura para conferir.",
                );
              if (amount > remaining(r))
                throw Error("O valor supera o saldo de " + r.name + ".");
              writes.push({
                kind: "payments",
                id: r.id,
                value: {
                  history: [
                    ...(d.payments[r.id]?.history || []),
                    { date, amount },
                  ],
                },
              });
            }
            if (!writes.length) throw Error("Selecione ao menos um valor.");
            if (writes.length > 150)
              throw Error("Selecione até 150 compras por vez.");
            save(writes, "Pagamento registrado");
          })}
        >
          <h2>Registrar pagamento</h2>
          {dateField("Data do pagamento", today())}{" "}
          <small>
            O registro atualiza seu orçamento. O pagamento é feito no banco.
          </small>
          <div className="spread">
            <button type="button" className="link" onClick={() => allocate({})}>
              Limpar seleção
            </button>
            <button
              type="button"
              className="link"
              onClick={() =>
                allocate(
                  Object.fromEntries(
                    paidRows.map((r) => [r.id, number(remaining(r))]),
                  ),
                )
              }
            >
              Pagar restante
            </button>
          </div>
          {paidRows.map((r) => (
            <div className="line" key={r.id}>
              <input
                type="checkbox"
                aria-label={"Selecionar " + r.name}
                checked={!!payValues[r.id]}
                onChange={(e) =>
                  allocate({
                    ...payValues,
                    [r.id]: e.target.checked ? number(remaining(r)) : "",
                  })
                }
              />
              <span className="grow">
                {r.name}
                <small>Até {money(remaining(r))}</small>
              </span>
              <input
                className="short"
                inputMode="decimal"
                aria-label={"Pagamento de " + r.name}
                placeholder="0,00"
                value={payValues[r.id] || ""}
                onChange={(e) =>
                  allocate({ ...payValues, [r.id]: e.target.value })
                }
              />
            </div>
          ))}
          {primary("Confirmar " + money(sum))}
        </form>
      );
    }
    if (k === "suggest")
      return (
        <form
          className="stack"
          onSubmit={form((f) => {
            const changes: Write[] = [];
            for (const x of old) {
              const cat = String(f.get(x.id));
              if (cat !== "unknown" && f.has("ok" + x.id))
                changes.push({
                  kind: "overrides",
                  id: x.id,
                  value: { ...d.overrides[x.id], cat, base: m },
                });
            }
            if (!changes.length)
              throw Error("Selecione itens com categoria definida.");
            save(changes);
          })}
        >
          <h2>Categorizar histórico</h2>
          <p>
            {old.length
              ? "Selecione as sugestões que deseja aplicar neste mês."
              : "Nenhum item antigo sem categoria neste mês."}
          </p>
          {old.map((x) => (
            <div className="line" key={x.id}>
              <input
                aria-label={"Aceitar " + x.name}
                type="checkbox"
                name={"ok" + x.id}
                defaultChecked={suggest(x.name, d) !== "unknown"}
              />
              <span className="grow">{x.name}</span>
              <select
                style={{ width: "46%" }}
                aria-label={"Categoria " + x.name}
                name={x.id}
                defaultValue={suggest(x.name, d)}
              >
                {catOptions}
              </select>
            </div>
          ))}
          {!!old.length && primary("Aplicar selecionadas")}
        </form>
      );
    if (k === "archive") {
      const snapshot = compare(book),
        issues = snapshot.filter((s) => !s.ok);
      return (
        <>
          <h2>Histórico e backup</h2>
          <p>
            {cached
              ? "Dados locais. Conecte-se para conferir o histórico completo."
              : snapshot.length
                ? snapshot.length +
                  " meses conferidos na leitura dos dados originais."
                : "Sem registros da versão anterior."}
          </p>
          {issues.length > 0 && (
            <div role="alert">
              Confira divergências em {issues.map((x) => title(x.m)).join(", ")}{" "}
              antes de editar.
            </div>
          )}
          {snapshot.length > 0 && (
            <details>
              <summary>Entradas e saídas originais por mês</summary>
              {snapshot.map((x) => (
                <div className="line" key={x.m}>
                  <b className="grow">{x.m}</b>
                  <span>
                    {value(x.income)} / {value(x.expense)}
                  </span>
                  {x.ok ? <Check /> : <AlertCircle />}
                </div>
              ))}
            </details>
          )}
          <p>
            Os registros antigos continuam no formato original. Ajustes feitos
            aqui são salvos separadamente.
          </p>
          <p>
            {Object.keys(book.months).length} meses com dados avulsos ·{" "}
            {book.recurring.length + book.recurring_incomes.length} séries
          </p>
          <p>
            O arquivo contém seus dados financeiros em texto legível. Guarde em
            local privado.
          </p>
          <button
            disabled={!!pending || cached || !uid}
            className="primary"
            onClick={() => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(
                new Blob(
                  [
                    JSON.stringify({
                      schema: 2,
                      created: today(),
                      book,
                      data: d,
                    }),
                  ],
                  { type: "application/json" },
                ),
              );
              a.download = "wallete-" + today() + ".json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            }}
          >
            Exportar cópia JSON
          </button>
          <button className="link" onClick={() => open("suggest")}>
            Revisar categorias do mês
          </button>
        </>
      );
    }
    if (k === "signout" || k === "update")
      return (
        <>
          <h2>
            {k === "signout" ? "Sair deste aparelho?" : "Atualizar aplicativo?"}
          </h2>
          <p>
            {pending
              ? "Aguarde o envio de todas as compras."
              : k === "signout"
                ? "A cópia offline será removida. Feche as outras abas antes de sair."
                : "O Wallete será recarregado."}
          </p>
          <button
            className="primary"
            disabled={!!pending}
            onClick={async () => {
              if (k === "update") {
                const reg = await navigator.serviceWorker.getRegistration();
                reg?.waiting?.postMessage({ type: "SKIP_WAITING" });
                setTimeout(() => location.reload(), 800);
              } else if (uid) {
                try {
                  await logout();
                } catch {
                  msg("Feche as outras abas e tente novamente.");
                }
              } else exit();
            }}
          >
            Confirmar
          </button>
        </>
      );
    if (row && (k === "detail" || k === "remove")) {
      const r = row,
        src = d.transactions[r.source],
        history = d.payments[r.id]?.history || [];
      const locked = Object.keys(d.payments).some(
        (id) => id === r.id || id.startsWith(r.source + "_"),
      );
      const series = r.legacy ? !!r.legacySeries : src.fixed || src.count > 1;
      const stop = r.legacy ? r.id.slice(4, 11) : move(src.first, r.index);
      const canStop = series && !history.length;
      const removeButton = (
        <button className="line red" onClick={() => open("remove")}>
          <Trash2 />
          Remover
        </button>
      );
      if (k === "remove")
        return (
          <>
            <h2>Remover {r.name}?</h2>
            <p>
              {canStop
                ? `Mês selecionado: ${title(stop)}. A opção “Este mês e os seguintes” preserva os meses anteriores e os lançamentos com pagamentos registrados.`
                : "Os registros originais do histórico são preservados."}
            </p>
            {!history.length && (series || r.legacy) && (
              <button
                className="primary"
                onClick={() =>
                  save(
                    [{ kind: "overrides", id: r.id, value: {}, remove: true }],
                    "Ocorrência removida",
                  )
                }
              >
                Somente este mês
              </button>
            )}
            {canStop && (
              <button
                className="line red"
                disabled={busy}
                onClick={() =>
                  save(
                    [
                      r.legacySeries
                        ? {
                            kind: "overrides",
                            id: r.legacySeries,
                            value: { stop },
                          }
                        : {
                            kind: "transactions",
                            id: r.source,
                            value: { ...src, stop },
                          },
                    ],
                    "Série encerrada a partir de " + title(stop),
                  )
                }
              >
                <Trash2 />
                Este mês e os seguintes
              </button>
            )}
            {!r.legacy && !locked && (
              <button
                className="link"
                onClick={() =>
                  save(
                    [
                      {
                        kind: "transactions",
                        id: r.source,
                        value: src,
                        remove: true,
                      },
                    ],
                    "Removido",
                  )
                }
              >
                {r.fixed ? "Excluir série inteira" : "Excluir compra inteira"}
              </button>
            )}
          </>
        );
      return (
        <>
          <h2>{r.name}</h2>
          <h1>{value(r.amount)}</h1>
          <p>
            {r.group} {methods[r.method]} · {categories[r.cat]} ·{" "}
            {r.estimated
              ? "Mês estimado " + title(month(r.date))
              : pretty(r.date)}
          </p>
          {r.method === "credit" && (
            <p>
              Fatura de {title(r.first)} {r.part && " · " + r.part}
            </p>
          )}
          {history.map((h, i) => (
            <div key={i} className="spread">
              <span>Pago em {pretty(h.date)}</span>
              <b>{value(h.amount)}</b>
            </div>
          ))}
          {["credit", "bill", "legacy"].includes(r.method) &&
            remaining(r) > 0 &&
            paymentButton([r])}
          {locked ? (
            <>
              <small>
                {canStop
                  ? "Os meses com pagamentos registrados serão preservados."
                  : "Pagamento registrado. Alterações na compra estão bloqueadas para preservar os saldos."}
              </small>
              {canStop && removeButton}
            </>
          ) : (
            <>
              <button
                className="line"
                onClick={() => {
                  tag(true);
                  manualCycle(true);
                  set(
                    r.legacy
                      ? {
                          ...blank(),
                          name: r.name,
                          date: r.date,
                          cat: r.cat,
                          amount: r.amount,
                          first: r.first,
                          method: r.method,
                          due: card.due,
                          estimated: r.estimated,
                        }
                      : src,
                  );
                  open("edit");
                }}
              >
                <Pencil />
                {r.legacy
                  ? "Ajustar histórico"
                  : r.fixed
                    ? "Editar série"
                    : "Editar compra"}
              </button>
              {r.fixed && (
                <button
                  className="line"
                  onClick={() => {
                    set({ ...src, amount: r.amount, name: r.name, cat: r.cat });
                    open("override");
                  }}
                >
                  Editar somente este mês
                </button>
              )}
              {removeButton}
            </>
          )}
        </>
      );
    }
    if (k === "override" && row)
      return (
        <form
          className="stack"
          onSubmit={form((f) =>
            save([
              {
                kind: "overrides",
                id: row.id,
                value: {
                  name: String(f.get("name")),
                  cat: String(f.get("cat")),
                  amount: cents(String(f.get("amount"))),
                },
              },
            ]),
          )}
        >
          <h2>Apenas {title(row.first)}</h2>
          <label>
            Descrição
            <input name="name" defaultValue={edit.name} required />
          </label>
          {field("amount", "Valor", edit.amount)}
          <label>
            Categoria
            <select name="cat" defaultValue={edit.cat}>
              {catOptions}
            </select>
          </label>
          {primary("Salvar")}
        </form>
      );
    const original = k === "edit" && row?.legacy;
    const credit = edit.method === "credit";
    return (
      <form
        className="stack entry-form"
        noValidate={k === "appleTest"}
        onSubmit={form((f) => {
          if (k === "appleTest") {
            open("appleGuide");
            return;
          }
          const amount = cents(String(f.get("amount"))),
            name = edit.name.trim();
          if (credit && edit.first < month(edit.date) && !original)
            throw Error("A fatura não pode fechar antes do mês da compra.");
          if (!name || !amount || amount < edit.count)
            throw Error("Confira a descrição, o valor e as parcelas.");
          const date = edit.date,
            estimated = date.length === 7;
          const first = credit
            ? edit.first
            : original && edit.method === "legacy"
              ? row!.first
              : month(date);
          const value: Entry = {
            ...edit,
            name,
            amount,
            first,
            due: credit ? edit.due : estimated ? 1 : +date.slice(-2),
            estimated,
          };
          if (original)
            save([
              {
                kind: "overrides",
                id: row!.id,
                value: { ...value, base: row!.id.slice(4, 11) },
              },
            ]);
          else
            save(
              [
                {
                  kind: "transactions",
                  id: k === "edit" ? row!.source : crypto.randomUUID(),
                  value,
                },
              ],
              uid && trusted()
                ? "Lançamento registrado localmente"
                : "Lançamento salvo",
            );
        })}
      >
        <h2>
          {k === "edit"
            ? "Editar lançamento"
            : apple
              ? "Revisar compra · Apple Pay"
              : "Novo lançamento"}
        </h2>
        {apple && (
          <p className="apple-note">
            {k === "appleTest" && <b>Teste · Nada será salvo. </b>}
            Confira o valor em reais, a loja e a categoria. Verifique se usou
            crédito ou débito no {card.name}.
          </p>
        )}
        <div className="choices">
          {Object.entries(methods)
            .filter(([key]) =>
              apple
                ? ["credit", "debit"].includes(key)
                : original || key !== "legacy",
            )
            .map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={key === edit.method}
                onClick={() => {
                  const isCredit = key === "credit";
                  if (apple) selectMethod(true);
                  set({
                    ...edit,
                    method: key as Method,
                    count: 1,
                    due: card.due,
                    first:
                      isCredit && edit.date.length > 7
                        ? cycle(edit.date, card)
                        : month(edit.date),
                    cat:
                      key === "income"
                        ? "salary"
                        : edit.cat === "salary"
                          ? "unknown"
                          : edit.cat,
                  });
                  manualCycle(false);
                }}
              >
                {label}
              </button>
            ))}
        </div>
        {field(
          "amount",
          edit.fixed ? "Valor por mês (R$)" : "Valor total (R$)",
          edit.amount,
        )}
        <label>
          Descrição
          <input
            required
            maxLength={120}
            placeholder="Ex. Mercado São Luiz"
            value={edit.name}
            onChange={(e) => {
              const name = e.target.value;
              const last =
                !selectedMethod && !manual && !tagged && !original && apple
                  ? previousPurchase(name, d)
                  : null;
              set({
                ...edit,
                ...(last
                  ? {
                      method: last.method,
                      first:
                        last.method === "credit"
                          ? cycle(edit.date, card)
                          : month(edit.date),
                    }
                  : {}),
                name,
                cat:
                  tagged || edit.method === "income"
                    ? edit.cat
                    : suggest(name, d),
              });
            }}
          />
        </label>
        <div className="two">
          <label>
            Categoria
            <select
              value={edit.cat}
              onChange={(e) => {
                tag(true);
                set({ ...edit, cat: e.target.value });
              }}
            >
              {catOptions}
            </select>
          </label>
          <label>
            {edit.method === "bill"
              ? "Vencimento"
              : original
                ? "Data (opcional)"
                : "Data"}
            <input
              type="date"
              required={!original}
              value={edit.date.length === 10 ? edit.date : ""}
              onChange={(e) => {
                const date =
                  e.target.value || (original ? row!.date.slice(0, 7) : "");
                set({
                  ...edit,
                  date,
                  first:
                    credit && date.length === 10 && !manual
                      ? cycle(date, card)
                      : edit.first,
                });
              }}
            />
          </label>
        </div>
        {credit && (
          <>
            <div className="two invoice-fields">
              <label>
                Fatura · {card.name}
                <input
                  type="month"
                  required
                  value={edit.first}
                  onChange={(e) => {
                    manualCycle(true);
                    set({ ...edit, first: e.target.value });
                  }}
                />
              </label>
              {!original && (
                <label>
                  Parcelas
                  <input
                    type="number"
                    inputMode="numeric"
                    value={edit.count || ""}
                    min="1"
                    max="120"
                    disabled={edit.fixed}
                    required
                    onChange={(e) => set({ ...edit, count: +e.target.value })}
                  />
                </label>
              )}
            </div>
            {d.cards.main && edit.first && (
              <small>
                Fecha em {pretty(invoiceDates(edit.first, card).closeDate)} ·
                Vence em {pretty(invoiceDates(edit.first, card).dueDate)}
              </small>
            )}
            {!d.cards.main && (
              <small>
                Datas de exemplo. Confira a fatura ou configure o cartão em
                Ajustes.
              </small>
            )}
          </>
        )}
        {!original && (
          <Toggle
            label="Repetir todo mês"
            checked={edit.fixed}
            onChange={(e) =>
              set({ ...edit, fixed: e.target.checked, count: 1 })
            }
          />
        )}
        {primary(
          k === "edit"
            ? "Salvar alterações"
            : k === "appleTest"
              ? "Encerrar teste e voltar ao guia"
              : k === "shortcut"
                ? "Confirmar compra"
                : "Salvar lançamento",
        )}
        {k === "shortcut" && (
          <button type="button" onClick={() => open(null)}>
            Ignorar compra
          </button>
        )}
      </form>
    );
  }
}
createRoot(document.getElementById("root")!).render(<Root />);
