# Wallete 2.0

[Aplicativo](https://wallete.vercel.app) · [Revisar uma compra](https://wallete.vercel.app/?revisar=1)

## Primeiro acesso

Contas antigas continuam usando o usuário e a senha originais. O formato interno `@wallete.local` permanece reservado. Para manter o histórico, entre com a conta existente. Cada nova conta começa com uma carteira vazia.

Em **Criar conta**, informe nome, usuário, e-mail e senha. O usuário é um apelido de perfil sem exclusividade. O login novo usa e-mail e senha. Abra o link do Firebase na caixa de entrada, volte ao Wallete e toque em **Já confirmei meu e-mail**. Use **Reenviar e-mail** se necessário.

O aplicativo aguarda a confirmação antes de iniciar a leitura dos dados financeiros de novos usuários. A verificação no aplicativo é independente das regras do Firestore, que isolam os dados pelo UID.

1. No aparelho pessoal, marque a opção de acesso offline. A primeira entrada exige rede. Em aparelhos compartilhados, deixe a opção desmarcada.
2. Confira **Ajustes → Histórico e backup**. Compare as entradas e saídas originais e exporte o JSON. O arquivo contém informações financeiras legíveis. Guarde-o em local privado. A cópia inclui os lançamentos e ajustes, sem senhas. Não há importação automática do arquivo.
3. Em **Fatura → Editar cartão** ou **Ajustes → Configurar cartão**, escolha os dois dias e se o vencimento ocorre no mesmo mês ou no seguinte. O mês da fatura é o do fechamento. No Nubank, o padrão é vencer no mês seguinte. Uma fatura fechada em dezembro permanece em dezembro e o saldo vence em janeiro. Ative **Manter gastos no mês atual** para incluir o saldo de dezembro nos compromissos e no orçamento de dezembro, mesmo se o vencimento for em janeiro. A preferência vale para todas as faturas. Compras novas passam a sugerir o próprio mês mesmo após o fechamento. É possível ajustar a fatura no lançamento. As parcelas seguem mês a mês, e antecipações contam no mês do pagamento. Com a opção desativada, o saldo entra no mês do vencimento e as compras a partir do fechamento são sugeridas para o próximo ciclo.
4. Os itens do grupo Nubank entram automaticamente na fatura do mês original. Pagamentos mostra uma única linha para a fatura. Uma despesa avulsa como Caixinha Nubank permanece separada. Para corrigir uma compra antiga, abra o lançamento e escolha **Ajustar histórico**. A modalidade escolhida manualmente tem prioridade.
5. Para instalar no iPhone, abra pelo Safari e escolha Compartilhar e Adicionar à Tela de Início. Na troca de endereço, os dados locais e a sessão do GitHub Pages não passam para o novo domínio. Complete a sincronização antiga antes de mudar.

## Atalhos no iPhone

### Notificação no Wallete instalado

Abra o Wallete pelo ícone na Tela de Início do iPhone. Entre na sua conta e toque em **Ajustes → Configurar Apple Pay → Ativar notificações**. Permita os avisos e envie a notificação de teste. O teste abre uma compra fictícia e não grava lançamentos. O [guia visual](https://wallete.vercel.app/?guia=apple-pay) também pode ser consultado no navegador. A inscrição deve ser feita no PWA instalado.

1. Em **Atalhos → Automação**, escolha a automação de Transação do cartão. Se já usava o Safari, mantenha o primeiro bloco **Text** e remova as ações seguintes de codificação e abertura de URL.
2. Em **Text**, use as variáveis de **Shortcut Input** para montar `Amount;Merchant`. Digite apenas o ponto e vírgula.
3. Adicione **Get Contents of URL** para `https://wallete.vercel.app/api/push`. Selecione **POST → Request Body → JSON**.
4. Adicione dois campos do tipo **Text**. Em `codigo`, cole o código pessoal gerado no passo 6 do guia. Em `compra`, selecione a variável que representa a saída da primeira ação **Text**. Salve em **Done**.
5. Ao receber o aviso, toque para conferir os dados. Apenas a confirmação cria o lançamento. As revisões ficam no dispositivo por até 24 horas de uso, com limite de 50. Se o aviso sumir, confira a lista na página inicial.

O código de envio vale por um ano. Não o compartilhe. Desativar notificações no guia ou sair da conta cancela a inscrição e exclui as revisões locais. Para reativar, gere outro código e substitua o campo `codigo` no Atalhos. A opção de mostrar detalhes pode expor valor e loja na tela bloqueada.

### Alternativa pelo Safari

No primeiro passo, toque em **Usar o guia anterior pelo Safari**. Escolha apenas uma das automações por cartão.

1. No iPhone, abra **Atalhos → Automação → + → Transação** e selecione o cartão. Escolha executar imediatamente, se disponível.
2. Adicione **Texto**. Insira a variável **Entrada do Atalho** duas vezes, com um ponto e vírgula entre elas. Na primeira escolha **Valor (Amount)** e na segunda **Comerciante (Merchant)**. Exemplo do resultado: `42,90;Mercado São Luiz`.
3. Use **Codificar URL** no texto. Em **Abrir URLs**, cole `https://wallete.vercel.app/?revisar=1#` e insira a saída codificada logo após o sinal de número. Se já usava o link manual, substitua-o nessa mesma automação.
4. Teste com uma compra em reais. Confira a loja, o valor, o tipo de pagamento e a categoria. Apenas **Confirmar compra** registra a despesa. Se faltar algum dado, complete à mão.

O fragmento do link contém dados da compra e é removido da barra de endereço na abertura. A codificação não é criptografia. Não compartilhe o link preenchido. O formulário não comprova que o pagamento foi aprovado. O link antigo sem fragmento continua abrindo a revisão manual.

## Dados e sincronização

O adaptador em `src/finance.ts` lê as coleções antigas por usuário e calcula as ocorrências. `src/history.ts` compara os valores antes de ajustes em cada mês avulso e nos períodos das séries. Para séries abertas a conferência inclui do início até doze meses à frente, com teto de 1.200 meses. Divergências exigem inspeção. Não há cópia em massa nem exclusão do legado.

As novas gravações ficam em `artifacts/wallete-default/users/{uid}/versions/v2`. Cada compra tem ID independente. Parcelas e ciclos são derivados, com valores em centavos. Pagamentos preservam o histórico de alocações por ocorrência. O histórico original, ajustes e pagamentos são combinados na leitura. O app anterior não exibe alterações da v2. Evite usar os dois para registrar a mesma compra.

No modo offline o Firestore mantém cache e fila local por navegador. Limpar dados do site pode apagar operações ainda não enviadas. Aguarde o fim da sincronização antes de sair. A fila é para novos lançamentos. Edições, antecipações e quitações exigem rede. Uma recusa do servidor pode desfazer uma alteração local. Verifique o extrato após reconectar.

## Desenvolvimento

O endpoint POST `api/push.js` precisa de um ambiente Node 22 com a variável sensível `WALLETE_WEB_PUSH` no servidor. Ela contém um objeto JSON com `publicKey` e `privateKey` geradas por `web-push.generateVAPIDKeys()` e `secret` com 32 bytes aleatórios em base64url. Nunca use prefixo VITE_ ou versione esses valores. Para emitir o código de envio, o servidor verifica o token de ID do Firebase e vincula o código à inscrição daquele aparelho. A função apenas encaminha o aviso e não escreve no Firestore. O desenvolvimento via Vite sozinho não serve essa função. A troca de chaves exige refazer a configuração dos aparelhos.

Use Node 22 e npm. Execute `npm ci`, `npm run dev`, `npm test` e `npm run build`. Os ícones são gerados por `node scripts/icons.mjs`. O projeto usa Vite, React, TypeScript, Tailwind, Recharts e Firebase. A saída está em `dist`.

- `npm run e2e` usa Chrome, intercepta o domínio de teste e carrega os arquivos de dist. Execute o build primeiro. Para testar o cache do service worker no domínio publicado, defina TEST_URL para a URL do aplicativo e repita o teste. O roteiro usa apenas a demonstração.
- `npx firebase-tools emulators:exec --project demo-wallete --only firestore "node scripts/rules.test.mjs"` exige Java e testa as regras propostas em ambiente isolado. O arquivo firestore.rules é um protótipo. Não o publique sem validar a compatibilidade com as outras contas do projeto.
- A publicação na Vercel usa a raiz do domínio, a configuração em vercel.json e o build de produção. O envio inicial foi direto ao projeto Vercel, sem alterar o remoto Git. Para reverter uma publicação, escolha uma implantação previamente validada. Não substitua o banco por uma cópia antiga. Preserve e reconcilie gravações posteriores.

## Verificações em aparelho real

Faça um lançamento de teste offline em uma conta de teste, reabra o PWA e reconecte duas vezes. Verifique que há só uma compra no outro dispositivo. Confirme se a automação da Carteira abre a revisão na sessão correta. São verificações separadas dos testes de Chrome e do emulador.
