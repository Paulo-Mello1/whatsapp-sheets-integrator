const { makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const qrcode = require('qrcode-terminal');
const axios = require('axios');
require('dotenv').config();

// Variaveis de ambiente para proteger dados sensiveis no repositorio
const URL_PLANILHA = process.env.GOOGLE_SHEETS_URL;
const ID_DO_GRUPO = process.env.WHATSAPP_GROUP_ID;

const TEXTO_MANUAL = `*Assistente Financeiro Ativo*\n\nInsira os dados da transacao. A ordem de insercao nao interfere no processamento.\n\n*Requisitos do comando:*\n1. Valor numerico\n2. Tipo de servico\n3. Forma de pagamento\n4. Descricao (opcional)\n\n*Servicos suportados:*\n• *p* ou *peca* / *venda*\n• *m* ou *maquina*\n• *c* ou *conserto*\n• *v* ou *visita*\n\n*Pagamentos suportados:*\n• *d* ou *dinheiro*\n• *p* ou *pix*\n• *s* ou *sumup*\n• *i* ou *infinite*`;

async function iniciarBot() {
    const { state, saveCreds } = await useMultiFileAuthState('./auth_info_baileys');

    const sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        markOnlineOnConnect: false
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        if (qr) {
            qrcode.generate(qr, { small: true });
            console.log("QR Code gerado para autenticacao de sessao.");
        }

        if (connection === 'close') {
            const shouldReconnect = lastDisconnect.error?.output?.statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) iniciarBot();
        } else if (connection === 'open') {
            console.log("Conexao WebSocket estabelecida com sucesso.");
            sock.sendMessage(ID_DO_GRUPO, { text: TEXTO_MANUAL });
        }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        
        // Trava de escopo para ignorar mensagens fora do grupo alvo
        if (!msg.message || msg.key.remoteJid !== ID_DO_GRUPO) return;

        let texto = msg.message.conversation || msg.message.extendedTextMessage?.text || "";
        if (!texto) return;

        // Trava anti-loop para ignorar responses do proprio sistema
        if (texto.startsWith('✅') || texto.startsWith('*Assistente') || texto.startsWith('⚠️') || texto.startsWith('❌')) return;

        const comandoAjuda = texto.toLowerCase().trim();
        if (comandoAjuda === 'ajuda' || comandoAjuda === '?') {
            await sock.sendMessage(ID_DO_GRUPO, { text: TEXTO_MANUAL });
            return;
        }

        // Sanitizacao e tokenizacao do input mantendo a formatação original
        const partesOriginais = texto.trim().split(/\s+/).filter(p => p !== '');
        const partesMinusculas = partesOriginais.map(p => p.toLowerCase());
        
        // Tracking de indices para remocao de duplicidades na descricao
        let indicesConsumidos = new Set();

        // Identificacao e extracao do valor numerico (Float)
        let valorReal = null;
        for (let i = 0; i < partesMinusculas.length; i++) {
            let termoParaValidar = partesMinusculas[i].replace(',', '.').replace('reais', '').replace('r$', '');
            if (termoParaValidar !== '' && !isNaN(termoParaValidar) && !isNaN(parseFloat(termoParaValidar))) {
                valorReal = parseFloat(termoParaValidar);
                indicesConsumidos.add(i); 
                break;
            }
        }

        if (valorReal === null) return;

        let servicoReal = null;
        let pagamentoReal = null;

        // Deteccao de unigramas e bigramas especificos
        for (let i = 0; i < partesMinusculas.length - 2; i++) {
            if (partesMinusculas[i] === 'venda' && partesMinusculas[i+1] === 'de' && (partesMinusculas[i+2] === 'máquina' || partesMinusculas[i+2] === 'maquina')) {
                indicesConsumidos.add(i).add(i+1).add(i+2);
                servicoReal = "V. MÁQUINA";
            }
        }
        
        for (let i = 0; i < partesMinusculas.length - 1; i++) {
            if (partesMinusculas[i] === 'infinite' && partesMinusculas[i+1] === 'pay') {
                indicesConsumidos.add(i).add(i+1);
                pagamentoReal = "INF";
            }
        }

        // Mapeamento de sinonimos e normalizacao de dados
        const aliasServico = {
            'p': 'VENDA', 'peça': 'VENDA', 'peca': 'VENDA', 'venda': 'VENDA', 'peças': 'VENDA', 'pecas': 'VENDA',
            'm': 'V. MÁQUINA', 'máquina': 'V. MÁQUINA', 'maquina': 'V. MÁQUINA', 'maquinas': 'V. MÁQUINA', 'máquinas': 'V. MÁQUINA', 'vm': 'V. MÁQUINA',
            'c': 'CONSERTO', 'conserto': 'CONSERTO', 'consertos': 'CONSERTO',
            'v': 'VISITA', 'visita': 'VISITA', 'visitas': 'VISITA'
        };

        const aliasPagamento = {
            'd': 'DINHEIRO', 'dinheiro': 'DINHEIRO',
            'p': 'PIX', 'pix': 'PIX',
            's': 'SUM', 'sum': 'SUM', 'sumup': 'SUM',
            'i': 'INF', 'inf': 'INF', 'infinite': 'INF', 'infinitepay': 'INF', 'infinity': 'INF', 'infinitypay': 'INF'
        };

        let indexServicoToken = -1;
        let indexPagamentoToken = -1;

        // Processamento de tokens nao-ambiguos
        for (let i = 0; i < partesMinusculas.length; i++) {
            if (indicesConsumidos.has(i)) continue;
            
            let palavra = partesMinusculas[i].replace('reais', '').replace('r$', '');
            if (palavra === 'p') continue; 

            if (aliasServico[palavra] && !servicoReal) {
                servicoReal = aliasServico[palavra];
                indexServicoToken = i;
            } else if (aliasPagamento[palavra] && !pagamentoReal) {
                pagamentoReal = aliasPagamento[palavra];
                indexPagamentoToken = i;
            }
        }

        // Resolucao de ambiguidade por inferencia
        for (let i = 0; i < partesMinusculas.length; i++) {
            if (indicesConsumidos.has(i)) continue;
            let palavra = partesMinusculas[i].replace('reais', '').replace('r$', '');
            
            if (palavra === 'p') {
                if (!servicoReal && i !== indexPagamentoToken) {
                    servicoReal = 'VENDA';
                    indexServicoToken = i;
                } else if (!pagamentoReal && i !== indexServicoToken) {
                    pagamentoReal = 'PIX';
                    indexPagamentoToken = i;
                }
            }
        }

        if (indexServicoToken !== -1) indicesConsumidos.add(indexServicoToken);
        if (indexPagamentoToken !== -1) indicesConsumidos.add(indexPagamentoToken);

        // Isolamento de stopwords
        for (let i = 0; i < partesMinusculas.length; i++) {
            if (partesMinusculas[i] === 'reais' || partesMinusculas[i] === 'r$') {
                indicesConsumidos.add(i);
            }
        }

        // Validador de escopo minimo exigido
        if (!servicoReal || !pagamentoReal) {
            const tentouComando = partesMinusculas.some((p, idx) => !indicesConsumidos.has(idx) && (aliasServico[p] || aliasPagamento[p]));
            if (tentouComando) {
                await sock.sendMessage(ID_DO_GRUPO, { 
                    text: "⚠️ Falha no parser. Insira parametros validos de servico e pagamento." 
                });
            }
            return;
        }

        // Reconstrucao do array de descricao preservando formatação original
        let blocosDescricao = [];
        for (let i = 0; i < partesOriginais.length; i++) {
            if (!indicesConsumidos.has(i)) {
                blocosDescricao.push(partesOriginais[i]);
            }
        }
        
        let descricaoFinal = blocosDescricao.join(' ').trim();
        if (!descricaoFinal) {
            descricaoFinal = (servicoReal === 'VENDA') ? "Peça" : "Não especificada";
        }

        // Construcao do payload e disparo HTTP POST
        try {
            const payload = JSON.stringify({
                servico: servicoReal,
                valor: valorReal,
                pagamento: pagamentoReal,
                descricao: descricaoFinal
            });

            await axios.post(URL_PLANILHA, payload, {
                headers: { 'Content-Type': 'text/plain' }
            });

            await sock.sendMessage(ID_DO_GRUPO, { 
                text: `✅ Sucesso!\nServiço: ${servicoReal}\nValor: R$ ${valorReal.toFixed(2)}\nPagamento: ${pagamentoReal}\nDetalhes: ${descricaoFinal}` 
            });
            console.log(`Log: Processamento efetuado - Payload enviado com sucesso.`);
        } catch (error) {
            console.error("Erro HTTP POST:", error.message);
            await sock.sendMessage(ID_DO_GRUPO, { text: "❌ Falha de comunicacao com o Endpoint do Google Sheets." });
        }
    });
}

iniciarBot();