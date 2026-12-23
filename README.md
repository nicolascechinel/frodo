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
4. No site, role até o rodapé, toque em **Área da família** e cole a chave. Quando o celular perguntar se quer salvar a senha, aceite: nas próximas vezes ele preenche sozinho.

A chave vale só para a aba aberta. Para não precisar entrar toda vez, marque **Continuar conectado neste aparelho**, e só em um aparelho seu e com bloqueio de tela. Em **Ajustes > Sair e esquecer a chave** ela é apagada do aparelho.

Para a família editar também, crie uma chave para cada pessoa do mesmo jeito e mande em particular. Quem tem a chave consegue mudar tudo, inclusive o Pix. Se uma chave vazar, apague em [Settings > Developer settings > Fine-grained tokens](https://github.com/settings/personal-access-tokens) e crie outra.

## Antes de divulgar

O modo de edição mostra no topo o que ainda falta: chave Pix, contato, custo da sessão, primeira nota e a resposta para "E se sobrar dinheiro?". Depois de cadastrar o Pix, leia o código de teste no app do banco e confira o nome de quem recebe.

Publique uma vez pelo próprio site depois que ele estiver no ar. É nessa hora que o link ganha a foto de capa no WhatsApp e no Instagram.

## Lançar um gasto pela nota

Em **Contas > Lançar gasto > Preencher pela nota**, escolha a foto ou o PDF da nota e do comprovante. O site lê o valor, a data e o tipo, sugere a descrição e a sessão, e já cobre os dados pessoais que reconhece. Confira cada campo antes de salvar: é um reconhecimento automático e pode errar, principalmente em foto torta, escura ou amassada.

A leitura acontece no próprio aparelho, e só vai para o site a versão com as tarjas. Se um PDF não abrir para ser coberto, o site avisa e pergunta antes de enviar. Na primeira nota o site baixa o leitor, uns 5 MB, e depois usa a cópia guardada. Em iPhone com iOS anterior ao 16.4 a leitura não funciona, e aí é só preencher à mão.

## Corrigir ou excluir um lançamento

No modo de edição, toque no gasto ou na doação na própria página, ou abra **Contas**: tocar no nome corrige, e a lixeira exclui. Até publicar, dá para voltar atrás em **Desfazer**. O que já tinha sido publicado sai do site, mas continua no histórico do repositório.

## Notas fiscais e privacidade

Toda foto ou PDF passa por uma tela para cobrir CPF, endereço, telefone, chave Pix, código de barras e QR code. O site sugere as tarjas, mas pode deixar passar alguma coisa. Confira e cubra **antes** de publicar: tudo o que está no site fica público, e o histórico guarda os arquivos antigos mesmo depois que eles saem da página. Em repositório privado, só quem tem acesso a ele vê esse histórico. Em repositório público, todo mundo vê.

Se um dado pessoal escapar, remover pelo site não basta. É preciso [limpar o histórico do repositório](https://docs.github.com/pt/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).

## Se o repositório for privado

O site continua aberto para todo mundo, só os arquivos do repositório ficam fechados. Isso depende do GitHub Pro: se ele acabar (o de estudante vale enquanto a matrícula estiver confirmada), o site sai do ar até o repositório virar público ou o plano voltar.

## Limites do GitHub Pages

- Botão de doação e link de vaquinha são permitidos nos termos do GitHub.
- O site pode ter até 1 GB e cerca de 100 GB de tráfego por mês. As fotos são reduzidas antes de subir, então isso dá para muita nota.
- São cerca de 10 publicações por hora. Junte as mudanças e publique de uma vez.

## Mexer no código

Não tem etapa de build. Cada parte fica em um arquivo:

| Onde | O que é |
| --- | --- |
| `site.css` | aparência |
| `site.js` | desenha a página e faz a edição |
| `nota.js` | lê as notas fiscais e sugere as tarjas |
| `lib/` | programas livres usados pelo site, com as licenças: [PDF.js](https://mozilla.github.io/pdf.js/) para abrir PDF e [Tesseract](https://github.com/naptha/tesseract.js-core) para ler foto |
| `index.html`, em `<script id="dados">` | conteúdo: textos, contas, fotos, Pix |
| `index.html`, entre `<!--cabeca-->` e `<!--/pagina-->` | gerado a cada publicação, não edite à mão |

Publicar pelo site troca só o conteúdo dentro do `index.html` e nunca mexe no estilo nem no código. Por isso dá para mudar o código sem perder o que a família publicou, e o contrário também.

O `index.html` tem uma política de segurança (`Content-Security-Policy`) que só deixa rodar código deste repositório e só deixa o site falar com a API do GitHub. Se for usar um script ou serviço de fora, é preciso liberar o endereço ali.
