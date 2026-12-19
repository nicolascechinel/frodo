# Site do Frodo

Site de doações do Frodo, com edição na própria página. Roda de graça no GitHub Pages, sem servidor e sem banco de dados: cada vez que alguém publica uma mudança, o site grava um commit neste repositório.

## Ligar o site (uma vez só)

1. Neste repositório, abra **Settings > Pages**.
2. Em **Source**, escolha **Deploy from a branch**, depois `main` e `/ (root)`, e clique em **Save**.
3. Em um ou dois minutos o site abre em <https://nicolascechinel.github.io/frodo/>.

## Criar a chave de quem vai editar

1. Abra [este link](https://github.com/settings/personal-access-tokens/new?name=Site%20do%20Frodo&description=Editar%20o%20site%20da%20campanha&expires_in=366&contents=write) com a conta dona do repositório. O nome, a validade de 366 dias e a permissão de escrita já vêm preenchidos.
2. Em **Repository access**, marque **Only select repositories** e escolha só este repositório.
3. Confira se **Contents** está em **Read and write**, clique em **Generate token** e copie a chave.
4. No site, role até o rodapé, toque em **Área da família** e cole a chave. É uma vez por aparelho.

Para a família editar também, crie uma chave para cada pessoa do mesmo jeito e mande em particular. Quem tem a chave consegue mudar tudo, inclusive o Pix. Se uma chave vazar, apague em [Settings > Developer settings > Fine-grained tokens](https://github.com/settings/personal-access-tokens) e crie outra.

## Antes de divulgar

O modo de edição mostra no topo o que ainda falta: chave Pix, contato, custo da sessão, primeira nota e a resposta para "E se sobrar dinheiro?". Depois de cadastrar o Pix, leia o código de teste no app do banco e confira o nome de quem recebe.

Publique uma vez pelo próprio site depois que ele estiver no ar. É nessa hora que o link ganha a foto de capa no WhatsApp e no Instagram.

## Notas fiscais e privacidade

Toda foto ou PDF passa por uma tela para cobrir CPF, endereço, telefone e código de barras. Cubra **antes** de publicar: tudo o que está no site fica público, e o histórico guarda os arquivos antigos mesmo depois que eles saem da página. Em repositório privado, só quem tem acesso a ele vê esse histórico. Em repositório público, todo mundo vê.

Se um dado pessoal escapar, remover pelo site não basta. É preciso [limpar o histórico do repositório](https://docs.github.com/pt/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).

## Se o repositório for privado

O site continua aberto para todo mundo, só os arquivos do repositório ficam fechados. Isso depende do GitHub Pro: se ele acabar (o de estudante vale enquanto a matrícula estiver confirmada), o site sai do ar até o repositório virar público ou o plano voltar.

## Limites do GitHub Pages

- Botão de doação e link de vaquinha são permitidos nos termos do GitHub.
- O site pode ter até 1 GB e cerca de 100 GB de tráfego por mês. As fotos são reduzidas antes de subir, então isso dá para muita nota.
- São cerca de 10 publicações por hora. Junte as mudanças e publique de uma vez.

## Mexer no código

Tudo está em `index.html`, sem etapa de build:

| Parte | O que é |
| --- | --- |
| `<style id="css">` | aparência |
| `<script id="app">` | desenha a página e faz a edição |
| `<script id="dados">` | conteúdo: textos, contas, fotos, Pix |
| entre `<!--cabeca-->` e `<!--pagina-->` | gerado a cada publicação, não edite à mão |

Publicar pelo site troca só o conteúdo e nunca mexe no estilo nem no código. A pasta `lib` tem o [PDF.js](https://mozilla.github.io/pdf.js/) (licença Apache 2.0), usado para abrir notas em PDF.
