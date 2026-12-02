# Atualização da base agronômica

As fontes oficiais são `Programa de Uso Geral.xlsx` (catálogos técnicos, nutrientes e
calendários) e `Família Comercial Insumos.xlsx` (hierarquia oficial de famílias comerciais em
`Grupo > Linha > Sublinha` e portfólio de itens comerciais), ambas na raiz do projeto.
O arquivo `Programa de uso 2026.xlsx` é antigo e não participa da geração.

O Guia consulta `src/data/programa2026.json`, `src/data/familias-comerciais.json` e
`src/data/familias-complementares.json`, gerados a partir das fontes oficiais.
`npm run dev`, `npm run build` e `npm run build:dev` executam essa geração antes
de iniciar o Vite. Assim, uma nova publicação incorpora as planilhas presentes no projeto.
O servidor já publicado não monitora arquivos Excel no computador do administrador.

## Atualizar para todos os usuários

1. Substitua `Programa de Uso Geral.xlsx` e/ou `Família Comercial Insumos.xlsx` pelos arquivos atualizados.
2. Execute `npm run atualizar:programa` para gerar as bases e ver as quantidades importadas.
3. Execute `npm run verificar:programa` e `npm run test:programa` para conferir a integração.
4. Execute `npm run build` e publique a nova versão pelos procedimentos habituais do projeto.

Se o servidor de desenvolvimento já estiver aberto, reinicie `npm run dev` após
substituir as planilhas. A geração utiliza Node.js com `stripTypeScriptTypes`
(Node 22.13 ou mais recente; o projeto já utiliza esse recurso nos testes).

## Conteúdo importado

- **Café:** produtos, ingredientes, fornecedores, classificação comercial (`grupo`, `linha`,
  `sublinha`, `familia`), categoria original (`categoriaOriginal`), cinco estágios de dosagem,
  unidades, instruções, função/composição e intervalo de segurança.
- **Milho e Soja:** produtos, fornecedores, classificação comercial (`grupo`, `linha`,
  `sublinha`, `familia`), categoria original (`categoriaOriginal`), culturas, dosagens,
  instruções, função, composição e intervalo de segurança.
- **Família Comercial Insumos (`aba Insumos`):** árvore completa `Grupo > Linha > Sublinha`
  com todos os itens comerciais, fornecedores, culturas/dosagens/janelas de aplicação e
  vínculos para as fichas técnicas de Café e Milho/Soja em `src/data/familias-comerciais.json`.
- **Nutrientes Individuais:** grupos e produtos associados.
- **Tratamento Café Adulto:** as oito janelas da aba consolidada, com as categorias,
  produtos e condições escritas nos títulos. As abas individuais são versões
  detalhadas dessas janelas; a geração utiliza a aba consolidada como fonte.
- **Café Formação:** as três janelas, suas categorias e seus produtos.

`Base Linha Foliar` não é um catálogo consumido pelas telas atuais. A geração não
inventa doses nem produtos a partir dessa aba. `Itens.xlsx` não é lido pelo gerador.

`src/data/familias-complementares.json` é gerado automaticamente a partir do cruzamento entre
`Programa de Uso Geral.xlsx` e `Família Comercial Insumos.xlsx`, permitindo que uploads locais
de `Programa de Uso Geral.xlsx` no navegador classifiquem os produtos no mesmo padrão
`Grupo.Linha.Sublinha` (com classificação por equivalência para referências fora do portfólio
comercial). Esse complemento não fornece doses nem instruções.

Números e faixas de dosagem recebem a unidade da coluna correspondente. Doses
que já contêm unidades ou instruções são mantidas. Campos vazios continuam vazios;
não são transformados em indicação de uso nem recebem unidades de outro estágio.
Mesclagens horizontais de doses são aplicadas aos estágios que elas abrangem.

A base registra o nome e o SHA-256 do Excel. `atualizadoEm` reflete a data de
modificação registrada internamente pelo Excel, quando disponível; a igualdade
do conteúdo é verificada pelo hash, sem depender dessa data.

## Upload na administração

O upload aceita a planilha original completa (`.xlsx`/`.xls`) e JSON completo.
Arquivos incompletos, cabeçalhos ausentes e células com erros de fórmula são
rejeitados antes de substituir a base. O Excel exportado pelo botão de catálogos
não contém nutrientes e calendários e não serve como base completa para upload.

A importação é **local ao navegador**. Ela atualiza as telas abertas e outras abas
do mesmo navegador, mas não publica mudanças para outros usuários ou dispositivos.
O histórico local registra os envios, não armazena cópias completas de cada base.

Uma nova planilha oficial publicada passa a ter prioridade sobre importações
locais feitas na versão anterior. O conteúdo antigo permanece no armazenamento,
mas não é utilizado. Para remover a sobreposição atual, use **Restaurar Padrão**.
