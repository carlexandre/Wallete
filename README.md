<p align="center">
  <img src="public/leque.svg" alt="Logo Wallete" width="100">
</p>

# [Wallete 2.0](https://wallete.vercel.app/)

Wallete é um aplicativo de finanças pessoais organizado por mês. Acompanhe entradas, compromissos, cartões e orçamentos no celular, tablet ou computador. Instale o PWA pelo navegador ou escolha **Explorar com dados fictícios** para testar sem criar conta.

[Guia de uso e desenvolvimento](WALLETE-2.md) · [Configurar Apple Pay](WALLETE-2.md#atalhos-no-iphone)

---

## Funcionalidades

### Gestão de Fluxo de Caixa
- Registre **Entradas** (salários, freelances, rendas extras).
- Controle **Saídas** (contas fixas, lazer, despesas variáveis).

### Recorrência Inteligente
- **Fixas**: despesas que se repetem automaticamente todos os meses.
- **Parceladas**: defina o número de parcelas (ex: 12x) e o sistema faz a contagem regressiva automaticamente.

### Categorias e Sub-itens
- Organize seus gastos por **categorias principais** (ex: Casa).
- Detalhe cada categoria com **sub-itens** (ex: Aluguel, Luz, Internet).

### Dashboard Visual
- Compare consumo e compromissos mensais, acompanhe categorias e defina limites.
- Organize a fatura por fechamento e vencimento, com pagamentos parciais e antecipações.

### Sincronização na Nuvem
- Novas contas usam e-mail confirmado. Contas anteriores continuam com o login original.
- No aparelho pessoal, habilite o modo offline para consultar dados em cache e sincronizar novos lançamentos ao reconectar.

### Apple Pay
- Configure a automação no iPhone em **Ajustes → Configurar Apple Pay**. Revise valor, loja e categoria antes de confirmar.

### Modo Escuro
- Interface moderna com **Dark Mode** e estilo **Glassmorphism**.
- Experiência visual confortável e elegante.

---

## Tecnologias Utilizadas

- **Frontend:** React, TypeScript, Vite e Recharts
- **Estilização:** Tailwind CSS
- **Backend / Database:** Firebase Firestore & Firebase Authentication
- **Ícones:** Lucide Icons

---

## Desenvolvimento local

Com Node.js 22 e npm, execute `npm ci` e `npm run dev`. Use a demonstração para trabalhar com dados fictícios. Para validar, execute `npm test`, `npm run build` e `npm run e2e` com Chrome e Playwright WebKit instalados. O build de produção fica em `dist/`.

