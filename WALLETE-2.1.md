# Wallete 2.1

## Como testar sem usar o banco real

Abra a demonstração com dados fictícios. Em Ajustes → Bancos e contas, dê nome à conta principal ou crie outra. Em Fatura, configure o primeiro cartão antes de adicionar o segundo. A lista passa a mostrar o total consolidado, o saldo em aberto e os vencimentos. O cartão selecionado define a fatura em detalhe. Em cada lançamento de crédito, inclusive o do Apple Pay, confira o cartão selecionado.

Use Extrato → Importar extrato para contas e Fatura → Importar fatura para cartões. O arquivo é lido no aparelho. Confira o destino, as colunas e o sinal dos gastos. Para faturas CSV do Nubank, normalmente os gastos são positivos. Para OFX, verifique se são negativos. A prévia não grava nada. O teste abaixo usa dados fictícios.

```csv
date,title,amount
2026-12-19,Mercado Teste,42.90
2026-12-19,Mercado Teste,42.90
2026-12-20,Pagamento recebido,-25.00
```

A segunda compra e o pagamento exigem revisão. Abra cada item para ajustar a categoria ou o mês. Após confirmar, a Central de pendências aparece no Início e permanece acessível pelo Extrato e pelos Ajustes. Vincule compras já lançadas ou mantenha as duas se forem distintas. Para pagar várias compras com um único débito, use o pagamento da fatura e ignore a linha correspondente no extrato. Estornos e transferências internas exigem conferência manual. Ignorar registra a decisão sem mexer no saldo.

A importação aceita até 4 MB e 5.000 linhas, em reais, nas estruturas implementadas em src/imports.ts. Arquivos fora desse formato podem exigir ajuste de colunas ou conversão pelo próprio banco. A detecção por semelhança é uma sugestão. Arquivos sem identificador estável e com descrições diferentes precisam de revisão humana.

## Sincronização e recuperação

Ative o acesso offline apenas no seu aparelho pessoal. Mantenha o PWA aberto ou reabra com conexão para enviar as decisões. A fila do IndexedDB é separada por usuário. Evite limpar os dados do navegador ou remover o PWA com itens locais. Em aparelhos sem persistência, mantenha a página aberta até terminar. A confirmação é única na interface, mas cada bloco é independente na rede.

Em Ajustes → Histórico e backup, exporte a cópia JSON quando tudo estiver sincronizado. Guarde o arquivo fora do projeto, em local privado. Conferir cópia JSON reconstrói os registros em memória e compara os dados com a sessão atual. Não substitui o banco. Na Central, use Revisar importados e desfazer para reverter um item ou lote. Alterações posteriores e pagamentos vinculados impedem o desfazimento automático.

## Piloto

1. Rode npm test e npm run build. Rode npm run e2e com Chrome e WebKit instalados. Os testes locais usam dados fictícios. A suíte scripts/rules.test.mjs requer emulador Firestore isolado, sem credenciais de produção.
2. Antes de liberar, confira uma cópia de cada conta piloto e os totais do mês, inclusive histórico, antecipações e parcelas. Nenhuma migração em massa é necessária. Registros sem cardId continuam no cartão main.
3. Valide as regras no projeto de teste antes de atualizar o PWA. A versão nova lê accounts e imports em versions/v2. Regras antigas recusam essas leituras. Teste duas contas, reconexão e versões anteriores do PWA. Não habilite novos cartões em clientes desatualizados.
4. Libere primeiro para o titular. Monitore uso e erros sem registrar conteúdo financeiro. Em caso de divergência, suspenda importações e preserve as filas. Mantenha a leitura com uma versão compatível com múltiplos cartões. Não restaure um backup sobre dados recentes sem conciliação.

## Experimento pessoal opcional

O script scripts/passport.mjs é independente da Vercel e do PWA. Só use com as suas próprias conexões e as credenciais pessoais do [Passport](https://docs.pluggy.ai/pt/docs/guides/meu-pluggy-personal-use). Nunca compartilhe as chaves com outros usuários. Não use prefixos VITE_ nem envie credenciais por mensagem.

Configure PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET, PLUGGY_ITEM_ID, PLUGGY_ACCOUNT_ID e PLUGGY_MONTH (AAAA-MM) no ambiente privado do processo. Execute node scripts/passport.mjs a partir de uma pasta privada, informando o caminho do script quando necessário. O comando consulta a conta autorizada e gera um CSV local de transações efetivadas do mês, sem gravar no Firestore. Confira as datas e os valores no extrato do banco antes de importar. Compare as parcelas e as faturas abertas e fechadas separadamente. O script não busca limites nem reconstrói faturas bancárias automaticamente.

Para parar, remova as credenciais do ambiente e revogue o acesso pelo Passport e pelo banco conforme a autorização concedida. Não há rotina agendada. A API real depende de habilitação e cobertura da instituição. Os testes automatizados substituem as respostas da Pluggy por dados fictícios.
