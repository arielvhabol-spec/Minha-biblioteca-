# Minha Biblioteca

App pessoal de leitura para usar na tela inicial do iPhone. Funciona sem internet e guarda tudo no próprio aparelho.

## Publicar (uma vez só)

1. Leve os arquivos para a versão principal (`main`) do repositório.
2. No GitHub, abra **Settings** e, no menu, **Pages**.
3. Em **Source**, escolha **Deploy from a branch**. Em **Branch**, escolha **main** e **/(root)** e toque em **Save**.
4. Espere alguns minutos e abra https://arielvhabol-spec.github.io/Minha-biblioteca-/

## Instalar no iPhone

1. Abra o endereço acima no Chrome.
2. Toque em **Compartilhar** e em **Adicionar à Tela de Início**.
3. Use sempre pelo ícone. O que for cadastrado na aba do navegador não aparece no ícone.

## Seus dados

- Os livros ficam só no aparelho. **Apagar o ícone apaga os dados**: antes disso, faça um backup em **Ajustes**.
- Atualizar o app não mexe nos livros.
- Não mude o nome do repositório depois de começar a usar: o endereço muda e os livros ficam no endereço antigo. Se precisar mudar, faça um backup antes e restaure depois.

## Para quem for alterar o código

- Sem build: HTML, CSS e módulos JavaScript. Regras em `js/logica.js`, banco em `js/db.js`, buscas em `js/busca.js`, telas em `js/app.js`.
- **A cada alteração, aumente `VERSAO` em `sw.js`**; sem isso os aparelhos não recebem a atualização.
- Em `js/db.js`, nunca apague nem renomeie stores; só acrescente.
- Testes: `node --test testes/logica.test.mjs` e `node testes/navegador.cjs` (este precisa do Playwright).
