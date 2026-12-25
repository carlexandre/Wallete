import { useRef, useState } from "react";
import { Toggle } from "./Toggle";
import {
  ArrowRight,
  Bell,
  Check,
  ChevronLeft,
  Copy as CopyIcon,
  FileText,
  Globe,
  Wallet,
} from "lucide-react";
import {
  activate,
  detailsEnabled,
  disconnect,
  endpoint,
  installed,
  issue,
  registered,
  supported,
  testPush,
} from "./push";

function Copy({
  label,
  value,
  secret = false,
}: {
  label: string;
  value: string;
  secret?: boolean;
}) {
  const [status, set] = useState("");
  return (
    <>
      <button
        className="link"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            set("Copiado");
          } catch {
            set("Selecione e copie o campo abaixo.");
          }
        }}
      >
        {status === "Copiado" ? <Check /> : <CopyIcon />}
        {status === "Copiado" ? "Copiado" : label}
      </button>
      {status.startsWith("Selecione") && <small>{status}</small>}
      {(!secret || status.startsWith("Selecione")) && (
        <input
          aria-label={label}
          readOnly
          value={value}
          onFocus={(e) => e.target.select()}
        />
      )}
    </>
  );
}

export function PushGuide({
  uid,
  card,
  close,
  safari,
}: {
  uid: string;
  card: string;
  close: () => void;
  safari: () => void;
}) {
  const enabled = !!uid && installed() && supported();
  const [active, setActive] = useState(() => enabled && registered(uid));
  const [details, setDetails] = useState(active && detailsEnabled());
  const [code, setCode] = useState("");
  const [busy, wait] = useState(false);
  const [status, msg] = useState("");
  const [confirm, setConfirm] = useState(false);
  const host = useRef<HTMLElement>(null);
  const key = "wallete-apple-post-v1";
  const [step, select] = useState(() => {
    const n = Number(localStorage.getItem(key));
    return active && Number.isInteger(n) && n >= 0 && n <= 6 ? n : 0;
  });
  function go(n: number) {
    msg("");
    setConfirm(false);
    select(n);
    if (enabled) localStorage.setItem(key, String(n));
    host.current?.closest("dialog")?.scrollTo(0, 0);
  }
  async function run(fn: () => Promise<void>) {
    wait(true);
    msg("");
    try {
      await fn();
    } catch (e) {
      msg(
        e instanceof Error &&
          !(e instanceof DOMException) &&
          !(e instanceof TypeError)
          ? e.message
          : "Não foi possível conectar. Confira se o Wallete está atualizado, com internet e permissão para notificações.",
      );
    } finally {
      wait(false);
    }
  }
  const steps = [
    {
      title: "Receba no Wallete",
      text: (
        <>
          Ao pagar, toque na notificação para abrir este app e revisar a compra.
          Só a sua confirmação salva o lançamento.
        </>
      ),
      visual: (
        <div>
          <Bell />
          Wallete · Nova compra
        </div>
      ),
      action: !enabled ? (
        <div className="apple-note">
          <b>Configure no iPhone pelo ícone do Wallete.</b>
          <p>
            No Safari, abra wallete.vercel.app e toque em Compartilhar →
            Adicionar à Tela de Início. Abra pelo ícone, entre na sua conta e
            volte a Ajustes → Configurar Apple Pay.
          </p>
          <small>
            É preciso iOS 16.4 ou posterior para notificações e a opção
            Transação no Atalhos. A demonstração não ativa avisos.
          </small>
        </div>
      ) : active ? (
        <>
          <b className="green">Notificações ativadas neste aparelho</b>
          <button
            className="link"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await testPush(uid);
                msg(
                  "Teste enviado. Toque na notificação para ver a simulação sem salvar.",
                );
              })
            }
          >
            Enviar notificação de teste
          </button>
          <button
            className="link"
            disabled={busy}
            onClick={() => setConfirm(!confirm)}
          >
            {confirm ? "Cancelar" : "Desativar notificações"}
          </button>
          {confirm && (
            <button
              className="line red"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await disconnect();
                  setActive(false);
                  setCode("");
                  go(0);
                  window.dispatchEvent(new Event("wallete-inbox"));
                })
              }
            >
              Desativar e apagar revisões pendentes
            </button>
          )}
        </>
      ) : (
        <>
          <Toggle
            label="Mostrar valor e loja na notificação, inclusive na tela bloqueada"
            disabled={busy}
            checked={details}
            onChange={(e) => setDetails(e.target.checked)}
          />
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await activate(uid, details);
                setActive(true);
                msg("Agora envie um teste antes de configurar o Atalhos.");
              })
            }
          >
            <Bell />
            Ativar notificações
          </button>
        </>
      ),
      hint: "As revisões ficam neste aparelho e expiram em 24 horas. Se sair da conta, será preciso vincular o Atalhos de novo.",
    },
    {
      title: "Abra sua automação",
      text: (
        <>
          No app <b>Shortcuts → Automation</b>, abra a automação do seu cartão.
          Se já montou o bloco Text, mantenha esse bloco. Remova{" "}
          <b>URL Encode</b>, o segundo <b>Text</b>, <b>URL</b> e{" "}
          <b>Open URLs</b>, se existirem.
        </>
      ),
      visual: (
        <div>
          <Wallet />
          {card} · Receive transaction as input
        </div>
      ),
      action: (
        <a className="link" href="shortcuts://">
          Abrir Atalhos ↗
        </a>
      ),
      hint: "Começando do zero? Toque em + → Transaction → selecione o cartão → Run Immediately → Next → New Blank Automation. Não crie duas automações para o mesmo cartão.",
    },
    {
      title: "Confira o primeiro Text",
      text: (
        <>
          Na ação <b>Text</b>, insira <b>Shortcut Input</b> e toque na etiqueta
          para escolher <b>Amount</b>. Digite um ponto e vírgula e insira outro{" "}
          <b>Shortcut Input</b> com <b>Merchant</b>.
        </>
      ),
      visual: (
        <>
          <div>
            <FileText />
            Text
          </div>
          <div className="tokens">
            <span>Amount</span>;<span>Merchant</span>
          </div>
        </>
      ),
      hint: "Se ainda estiver escrito 42,90;Mercado São Luiz, troque o exemplo pelas duas variáveis azuis antes de usar o cartão.",
    },
    {
      title: "Adicione Get Contents of URL",
      text: (
        <>
          Em <b>Search Actions</b>, procure <b>Get Contents of URL</b> (Obter
          Conteúdo de URL). Adicione abaixo de Text. No campo URL, apague a
          variável que aparecer e cole este endereço.
        </>
      ),
      visual: (
        <div>
          <Globe />
          Get Contents of URL
        </div>
      ),
      action: <Copy label="Copiar endereço" value={endpoint} />,
      hint: "Use somente o endereço acima. Não acrescente webapp://, # ou outras variáveis.",
    },
    {
      title: "Selecione POST e JSON",
      text: (
        <>
          Toque na seta para expandir a ação. Em <b>Method</b>, mude GET para{" "}
          <b>POST</b>. Em <b>Request Body</b>, escolha <b>JSON</b>.
        </>
      ),
      visual: (
        <>
          <div>
            Method<span>POST</span>
          </div>
          <div>
            Request Body<span>JSON</span>
          </div>
        </>
      ),
      hint: "Deixe Headers vazio. Você vai criar dois campos de texto dentro de Request Body.",
    },
    {
      title: "Vincule seu aparelho",
      text: (
        <>
          Toque em <b>Add new field → Text</b>. Em Key, digite <b>codigo</b> sem
          acento. No campo de valor, cole o código pessoal copiado abaixo.
        </>
      ),
      visual: (
        <div>
          codigo<span>Seu código pessoal</span>
        </div>
      ),
      action:
        !enabled || !active ? (
          <button className="link" onClick={() => go(0)}>
            Voltar para ativar
          </button>
        ) : code ? (
          <Copy label="Copiar código pessoal" value={code} secret />
        ) : (
          <button
            className="link"
            disabled={busy}
            onClick={() => run(async () => setCode(await issue(uid)))}
          >
            Gerar código pessoal
          </button>
        ),
      hint: "O código é longo, vale por um ano e só permite enviar avisos. Não compartilhe nem envie capturas dele. Para revogar, desative os avisos no primeiro passo.",
    },
    {
      title: "Conecte a compra",
      text: (
        <>
          Toque de novo em <b>Add new field → Text</b>. Em Key, digite{" "}
          <b>compra</b>. Segure o campo de valor, toque em{" "}
          <b>Select Variable</b> e escolha a saída do primeiro bloco <b>Text</b>
          . Salve em <b>Done</b>.
        </>
      ),
      visual: (
        <>
          <div>
            codigo<span>••••••••</span>
          </div>
          <div>
            compra
            <span>
              <FileText /> Text
            </span>
          </div>
        </>
      ),
      hint: "Para testar a automação, use texto fictício no primeiro bloco e toque em ▶. Ao receber o aviso, escolha Ignorar compra. Depois restaure Amount;Merchant. Se o aviso sumir, abra a lista de revisões no início do Wallete.",
    },
  ];
  const current = steps[step];
  return (
    <section className="apple-guide stack" ref={host}>
      <div className="spread">
        <span className="eyebrow">APPLE PAY · PWA</span>
        <small>Passo {step + 1} de 7</small>
      </div>
      <div className="guide-meter" aria-hidden="true">
        {steps.map((s, i) => (
          <i key={s.title} className={i <= step ? "filled" : ""} />
        ))}
      </div>
      <div key={step} className="guide-page">
        <h2 aria-live="polite">{current.title}</h2>
        <p>{current.text}</p>
        <div className="guide-example">{current.visual}</div>
        {current.action}
        {busy && <small role="status">Aguarde…</small>}
        {status && <p role="status">{status}</p>}
        <small>{current.hint}</small>
      </div>
      <div className="guide-nav">
        {step > 0 && (
          <button disabled={busy} onClick={() => go(step - 1)}>
            <ChevronLeft />
            Voltar
          </button>
        )}
        <button
          className="primary"
          disabled={busy || (enabled && !active)}
          onClick={() => {
            if (step === 6) {
              go(0);
              close();
            } else go(step + 1);
          }}
        >
          {step === 6
            ? "Concluir guia"
            : !enabled && step === 0
              ? "Ver instruções"
              : "Próximo passo"}{" "}
          <ArrowRight />
        </button>
      </div>
      {step > 0 ? (
        <button className="link" onClick={() => go(0)}>
          Voltar ao início do guia
        </button>
      ) : (
        <button className="link" onClick={safari}>
          Usar o guia anterior pelo Safari
        </button>
      )}
    </section>
  );
}
