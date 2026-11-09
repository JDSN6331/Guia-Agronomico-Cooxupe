# Atualização da base agronômica

A fonte oficial é `Programa de Uso Geral.xlsx`, na raiz do projeto. O arquivo
`Programa de uso 2026.xlsx` é antigo e não participa da geração.

O Guia consulta `src/data/programa2026.json`, gerado a partir da fonte oficial.
`npm run dev`, `npm run build` e `npm run build:dev` executam essa geração antes
de iniciar o Vite. Assim, uma nova publicação incorpora o Excel presente no projeto.
O servidor já publicado não monitora arquivos Excel no computador do administrador.

## Atualizar para todos os usuários

1. Substitua `Programa de Uso Geral.xlsx` pelo arquivo completo atualizado.
2. Execute `npm run atualizar:programa` para gerar a base e ver as quantidades importadas.
3. Execute `npm run verificar:programa` e `npm run test:programa` para conferir a integração.
4. Execute `npm run build` e publique a nova versão pelos procedimentos habituais do projeto.

Se o servidor de desenvolvimento já estiver aberto, reinicie `npm run dev` após
substituir a planilha. A geração utiliza Node.js com `stripTypeScriptTypes`
(Node 22.13 ou mais recente; o projeto já utiliza esse recurso nos testes).

## Conteúdo importado

- **Café:** produtos, ingredientes, fornecedores, famílias, cinco estágios de dosagem,
  unidades, instruções, função/composição e intervalo de segurança.
- **Milho e Soja:** produtos, fornecedores, grupos, culturas, dosagens, instruções,
  função, composição e intervalo de segurança.
- **Nutrientes Individuais:** grupos e produtos associados.
- **Tratamento Café Adulto:** as oito janelas da aba consolidada, com as categorias,
  produtos e condições escritas nos títulos. As abas individuais são versões
  detalhadas dessas janelas; a geração utiliza a aba consolidada como fonte.
- **Café Formação:** as três janelas, suas categorias e seus produtos.

`Base Linha Foliar` não é um catálogo consumido pelas telas atuais. A geração não
inventa doses nem produtos a partir dessa aba. `Itens.xlsx` não é lido pelo gerador.

`src/data/familias-complementares.json` preserva as classificações já existentes no
Guia, associadas por catálogo, nome de produto e fornecedor. São usadas apenas
quando a família não está informada na fonte. Uma família preenchida no Excel
sempre tem prioridade. Esse complemento não fornece doses nem instruções.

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
