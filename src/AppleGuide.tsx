import { useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  CirclePlus,
  Copy,
  CreditCard,
  FileText,
  Link2,
  Search,
  Smartphone,
  Wallet,
} from "lucide-react";

const key = "wallete-apple-step-v1";
const url = location.origin + "/?revisar=1#";

function CopyButton({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState<"ready" | "done" | "manual">("ready");
  const field = useRef<HTMLInputElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("done");
    } catch {
      setStatus("manual");
      field.current?.focus();
      field.current?.select();
    }
  }
  return (
    <div className="guide-copy">
      <input
        readOnly
        ref={field}
        aria-label={value === url ? "Link para o Atalhos" : "Separador"}
        hidden={status !== "manual" && value !== url}
        value={value}
        onFocus={(e) => e.target.select()}
      />
      <button className="link" onClick={copy}>
        {status === "done" ? <Check /> : <Copy />}
        <span aria-live="polite">{status === "done" ? "Copiado" : label}</span>
      </button>
      {status === "manual" && (
        <small role="status">
          Toque e segure o campo acima e escolha Copiar.
        </small>
      )}
    </div>
  );
}

export function AppleGuide({
  card,
  preview,
  close,
}: {
  card: string;
  preview: () => void;
  close: () => void;
}) {
  const host = useRef<HTMLElement>(null);
  const steps = [
    {
      title: "Abra o app Atalhos",
      text: (
        <>
          No iPhone, toque em <b>Automação</b> na parte de baixo. Toque em{" "}
          <b>+</b> ou <b>Nova Automação</b> e procure <b>Transação</b>.
        </>
      ),
      visual: (
        <>
          <div>
            Automação <CirclePlus />
          </div>
          <div>
            <Wallet />
            Transação <ArrowRight />
          </div>
        </>
      ),
      hint: "Já tem uma automação para o Wallete? Edite a existente em vez de duplicar. Substitua a ação antiga de abrir o link pelas ações das próximas etapas.",
      action: (
        <a className="link" href="shortcuts://">
          Abrir Atalhos no iPhone ↗
        </a>
      ),
    },
    {
      title: "Selecione o cartão",
      text: (
        <>
          Em <b>Quando eu aproximar</b>, marque o cartão {card} da Carteira. Se
          aparecer, escolha <b>Executar Imediatamente</b>. Toque em{" "}
          <b>Seguinte</b>.
        </>
      ),
      visual: (
        <>
          <div>
            <CreditCard />
            {card}
            <Check />
          </div>
          <div>
            Executar Imediatamente
            <Check />
          </div>
        </>
      ),
      hint: "Se não aparecer Transação, confira se o cartão está na Carteira. Essa opção requer iOS 17 ou posterior e pode variar por dispositivo.",
    },
    {
      title: "Adicione a ação Texto",
      text: (
        <>
          Toque em <b>Nova Automação em Branco</b>. Na busca de ações, digite{" "}
          <b>Texto</b> e escolha a ação com esse nome.
        </>
      ),
      visual: (
        <>
          <div>
            <Search />
            Buscar Ações
          </div>
          <div>
            <FileText />
            Texto
            <CirclePlus />
          </div>
        </>
      ),
      hint: "Deixe o campo de texto vazio por enquanto. É nele que você vai inserir o valor e a loja.",
    },
    {
      title: "Insira o valor da compra",
      text: (
        <>
          Toque e segure dentro do campo <b>Texto</b>. Escolha{" "}
          <b>Selecionar Variável → Entrada do Atalho</b>. Toque na etiqueta
          inserida e escolha <b>Valor</b> (Amount).
        </>
      ),
      visual: (
        <>
          <div>
            <FileText />
            Texto
          </div>
          <div>
            <span>Valor</span>
          </div>
        </>
      ),
      hint: "Procure também na barra acima do teclado. Valor deve aparecer como uma etiqueta colorida. Não digite a palavra nem um preço.",
    },
    {
      title: "Acrescente a loja",
      text: (
        <>
          Logo após Valor, digite <b>;</b> na mesma linha. Insira outra{" "}
          <b>Entrada do Atalho</b>. Toque nela e escolha <b>Comerciante</b> ou{" "}
          <b>Estabelecimento</b> (Merchant).
        </>
      ),
      visual: (
        <>
          <div>
            <FileText />
            Texto
          </div>
          <div className="tokens">
            <span>Valor</span>;<span>Comerciante</span>
          </div>
        </>
      ),
      hint: "Só o ponto e vírgula é digitado. As duas etiquetas vêm da transação.",
      action: <CopyButton value=";" label="Copiar ponto e vírgula" />,
    },
    {
      title: "Prepare o texto para o link",
      text: (
        <>
          Na busca de ações, procure <b>Codificar URL</b> e adicione abaixo de
          Texto. Mantenha <b>Codificar</b> e selecione o resultado da ação{" "}
          <b>Texto</b> como entrada.
        </>
      ),
      visual: (
        <>
          <div>
            <FileText />
            Texto
          </div>
          <div>
            <Link2 />
            Codificar URL <span>Texto</span>
          </div>
        </>
      ),
      hint: "Isso mantém espaços, acentos e símbolos no nome da loja. Se Texto já aparece selecionado, pode avançar.",
    },
    {
      title: "Cole o link do Wallete",
      text: (
        <>
          Copie o link abaixo. No Atalhos, adicione a ação <b>Abrir URLs</b>.
          Toque no campo URL, substitua o conteúdo pelo link e deixe o cursor
          depois do <b>#</b>.
        </>
      ),
      visual: (
        <div>
          <Link2 />
          Abrir URLs
        </div>
      ),
      action: <CopyButton value={url} label="Copiar link" />,
      hint: "Ainda falta inserir o resultado da ação anterior. Não salve agora.",
    },
    {
      title: "Conecte as ações",
      text: (
        <>
          Depois do <b>#</b>, sem espaço, toque em <b>Selecionar Variável</b>.
          Escolha o resultado de <b>Codificar URL</b>. Confira o exemplo e toque
          em <b>OK</b> ou <b>Concluído</b>.
        </>
      ),
      visual: (
        <>
          <div>
            <Link2 />
            Abrir URLs
          </div>
          <div className="tokens">
            {url}
            <span>Texto codificado</span>
          </div>
        </>
      ),
      hint: "O nome da etiqueta pode variar. Se o campo não aceitar texto e variável juntos, monte essa linha em uma nova ação Texto e use o resultado em Abrir URLs.",
    },
    {
      title: "Confira como vai ficar",
      text: (
        <>
          Após uma compra por aproximação, confira o valor, a loja, a categoria
          e se pagou no crédito ou débito. Toque em <b>Confirmar compra</b> para
          registrar.
        </>
      ),
      visual: (
        <>
          <div>
            <Wallet />
            Mercado São Luiz<b>R$ 42,90</b>
          </div>
          <div>
            Categoria<span>Alimentação</span>
          </div>
        </>
      ),
      hint: "O teste usa uma compra fictícia. Só uma compra real confirma se o iPhone enviou os dados. Se faltar algum campo, complete no Wallete. Use apenas para compras em reais.",
      action: (
        <button className="link" onClick={preview}>
          <Smartphone />
          Testar sem salvar
        </button>
      ),
    },
  ];
  const [index, setIndex] = useState(() => {
    const saved = Number(localStorage.getItem(key));
    return Number.isInteger(saved) && steps[saved] ? saved : 0;
  });
  function go(i: number) {
    localStorage.setItem(key, String(i));
    setIndex(i);
    host.current?.closest("dialog")?.scrollTo(0, 0);
  }
  const step = steps[index];
  const last = index === steps.length - 1;
  return (
    <section className="apple-guide stack" ref={host}>
      <div className="spread">
        <span className="eyebrow">APPLE PAY · IPHONE</span>
        <small>
          Passo {index + 1} de {steps.length}
        </small>
      </div>
      <div className="guide-meter" aria-hidden="true">
        {steps.map((s, i) => (
          <i key={s.title} className={i <= index ? "filled" : ""} />
        ))}
      </div>
      <div key={index} className="guide-page">
        <h2 aria-live="polite">{step.title}</h2>
        <p>{step.text}</p>
        <div className="guide-example" aria-hidden="true">
          <small>Exemplo</small>
          {step.visual}
        </div>
        {step.action}
        <small>{step.hint}</small>
      </div>
      <div className="guide-nav">
        {index > 0 && (
          <button onClick={() => go(index - 1)}>
            <ChevronLeft />
            Voltar
          </button>
        )}
        <button
          className="primary"
          onClick={() => {
            if (last) {
              localStorage.removeItem(key);
              close();
            } else go(index + 1);
          }}
        >
          {last ? (
            <>
              Concluir guia <Check />
            </>
          ) : (
            <>
              Próximo passo <ArrowRight />
            </>
          )}
        </button>
      </div>
      {index > 0 && (
        <button className="link" onClick={() => go(0)}>
          Recomeçar guia
        </button>
      )}
      {index === 0 && (
        <small>
          Volte ao Wallete após cada etapa. O progresso fica salvo neste
          navegador.
        </small>
      )}
    </section>
  );
}
