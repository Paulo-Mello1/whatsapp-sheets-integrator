# 📊 Integrador WhatsApp-Sheets (Automação Financeira)

Este é um sistema de integração construído em Node.js e Google Apps Script. Ele funciona como um assistente virtual que lê comandos financeiros enviados em um grupo do WhatsApp e os registra automaticamente em uma planilha do Google Sheets, organizados por mês e data.

O diferencial do projeto é o seu **algoritmo de varredura flexível**. Em vez de obrigar o usuário a digitar os dados em uma ordem rígida (ex: "venda 100 dinheiro peça"), o sistema consegue interpretar a mensagem independentemente da ordem, extraindo o valor monetário, a forma de pagamento, o tipo de serviço e a descrição.

## 🧠 O Problema e a Solução

**A Dor de Negócio:** O controle de caixa operacional em oficinas e lojas de manutenção é dinâmico. Exigir que um técnico com as mãos ocupadas digite comandos complexos ou obedeça a regras estritas de formatação gera atrito e falhas de registro. Além disso, transcrições de áudio do teclado costumam gerar textos bagunçados.

**A Solução de Engenharia:**
1. **Sanitização de Input:** O código intercepta a mensagem via WebSockets e limpa lixos de digitação ou transcrição (como "r$" ou a palavra "reais").
2. **Extração Baseada em Índices (Index Tracking):** O algoritmo quebra a frase em palavras e procura o número (valor). Depois, usa dicionários de sinônimos para procurar os métodos de pagamento (ex: pix, sumup, dinheiro) e os serviços (conserto, peça, visita).
3. **Preservação de Dados:** O que o algoritmo não identifica como comando, ele isola e remonta mantendo as letras maiúsculas e minúsculas originais para compor a descrição exata do serviço.
4. **Fila de Execução Segura:** Os dados são enviados via requisição HTTP POST para o Google Sheets. Lá, um semáforo de tranca (`LockService`) garante que, se duas mensagens chegarem no mesmo milissegundo, uma espere a outra gravar, evitando corrupção ou perda de linhas.

## 🚀 Tecnologias Utilizadas

- **Node.js**: Motor do backend local.
- **Baileys (@whiskeysockets)**: Biblioteca para comunicação direta via WebSocket com o WhatsApp (sem depender de APIs oficiais custosas).
- **Axios**: Cliente HTTP para o envio do pacote de dados (JSON) para a nuvem.
- **Google Apps Script**: Código rodando dentro da planilha para atuar como banco de dados (receber o POST e preencher as células).
- **Dotenv**: Proteção de chaves e URLs sensíveis do projeto através de variáveis de ambiente.

---

## 🛠️ Guia de Instalação e Execução

Para replicar este projeto na sua máquina, siga as etapas abaixo.

### Passo 1: Preparação da Planilha (Banco de Dados)
1. Crie uma nova planilha no Google Sheets.
2. Crie abas nomeadas com os meses do ano exatamente em letras maiúsculas (JANEIRO, FEVEREIRO, MARÇO, etc).
3. No menu superior da planilha, clique em **Extensões > Apps Script**.
4. Apague o código padrão, cole o conteúdo do arquivo `google_apps_script.js` disponível neste repositório e clique em Salvar.
5. Clique no botão azul **Implantar > Nova Implantação**.
6. Clique no ícone de engrenagem e escolha **App da Web**.
7. Na opção "Quem pode acessar", selecione **Qualquer Pessoa** e clique em Implantar (autorize os acessos na sua conta Google).
8. Copie a "URL do App da Web" gerada.

### Passo 2: Preparação do Ambiente Local
1. Clone este repositório para o seu computador.
2. Abra o terminal na raiz da pasta clonada.
3. Instale todas as dependências lendo o `package.json` através do comando:
   ```bash
   npm install
   ```

### Passo 3: Proteção de Senhas (Variáveis de Ambiente)
1. Crie um arquivo chamado exatamente `.env` na raiz da pasta do projeto.
2. Cole a URL do Google Sheets e o ID do grupo do WhatsApp que receberá o bot, seguindo este formato (mantenha as aspas):
   ```env
   GOOGLE_SHEETS_URL="https://script.google.com/macros/s/SUA_URL_COPIADA_AQUI/exec"
   WHATSAPP_GROUP_ID="ID_DO_SEU_GRUPO@g.us"
   ```

### Passo 4: Execução Inicial e Login
1. No terminal, inicie o bot com o comando:
   ```bash
   node index.js
   ```
2. Um QR Code será gerado diretamente na tela do terminal.
3. Abra o WhatsApp no celular, vá em "Aparelhos Conectados" e escaneie o código.
4. O bot criará uma pasta local chamada `auth_info_baileys` para salvar a sessão e já estará pronto para interceptar as mensagens no grupo configurado.

### Passo 5: Execução Automática (Apenas Windows)
Para que o bot inicie automaticamente sempre que o computador for ligado:
1. Crie um arquivo chamado `iniciar.vbs` na pasta do projeto.
2. Cole o código abaixo dentro dele (substitua o caminho da pasta pelo caminho real no seu computador):
   ```vbs
   Set WshShell = CreateObject("WScript.Shell")
   WshShell.CurrentDirectory = "C:\Caminho\Completo\Para\Sua\Pasta"
   WshShell.Run "cmd.exe /c node index.js", 0, false
   ```
3. Pressione a tecla `Windows + R`, digite `shell:startup` e dê Enter.
4. Crie um atalho do arquivo `iniciar.vbs` e cole dentro dessa pasta de inicialização do Windows.