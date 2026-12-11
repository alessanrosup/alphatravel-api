// ATENÇÃO: Insira aqui o seu token público do Mapbox (https://account.mapbox.com)
mapboxgl.accessToken = 'pk.eyJ1Ijoic291ZXVhbGVzcyIsImEiOiJjbXZzODQ3N2YwMHlsMnhvcjltN21waG43In0.RQ-oE0Gf6dvkupTIa1s30w';

// Ajuste caso a frente da imagem PNG aponte para a direita (-90) ou esquerda (90) em vez de cima (0)
const OFFSET_ANGULO_BUS = 180;
const API_BASE_URL = 'https://alphatravel-api.onrender.com';
const AUTH_LOGIN_URL = `${API_BASE_URL}/api/auth/login`;
const AUTH_REGISTER_URL = `${API_BASE_URL}/api/auth/register`;
const ROUTES_API_URL = `${API_BASE_URL}/api/routes`;
const TOKEN_STORAGE_KEY = 'token_travelboast';
const RASCUNHO_STORAGE_KEY = 'alphatravel_rascunho_v1';

// ==========================================
// CONFIGURAÇÃO DE ZOOM AUTOMATIZADO
// Modos: 'dinamico' | 'perto' | 'panoramico'
// ==========================================
const CONFIG_ZOOM_AUTO = {
    modo: 'dinamico',
    zoomBase: 16.6,
    pitchBase: 56,
    zoomMin: 14.8,
    zoomMax: 18.0,
    suavizacao: 0.08,
    perfis: {
        dinamico: {
            destaque: { zoom: 17.55, pitch: 62 },
            curvaForte: { zoom: 17.15, pitch: 60 },
            curvaLeve: { zoom: 16.8, pitch: 58 },
            reta: { zoom: 16.35, pitch: 54 },
            trechoLongoKm: 12,
            ajusteLongo: -0.55
        },
        perto: {
            destaque: { zoom: 17.9, pitch: 64 },
            curvaForte: { zoom: 17.6, pitch: 62 },
            curvaLeve: { zoom: 17.35, pitch: 60 },
            reta: { zoom: 17.1, pitch: 58 },
            trechoLongoKm: 20,
            ajusteLongo: -0.25
        },
        panoramico: {
            destaque: { zoom: 16.4, pitch: 55 },
            curvaForte: { zoom: 15.95, pitch: 52 },
            curvaLeve: { zoom: 15.65, pitch: 50 },
            reta: { zoom: 15.3, pitch: 47 },
            trechoLongoKm: 8,
            ajusteLongo: -0.45
        }
    }
};

let map;
let pontosIda = [];
let pontosVolta = [];
let modoDesenho = 'ida';

let dadosPontosIda = [];
let dadosPontosVolta = [];

let modoRegistoTela = false;
let modoInserirEntre = false;
let animacaoAtiva = false;
let animacaoPausada = false;
let cancelarAnimacaoAtual = false;
let exportandoVideo = false;
let erroNoEncoder = false;
let usarMp4Nativo = false;
let popupsDicaAtivos = [];
let temAlteracoesNaoSalvas = false;

let coordenadasReaisIda = [];
let coordenadasReaisVolta = [];
let popupAtivo = null;
let rotaEmEdicaoId = null;
let popupSobreBus = null;

// Variáveis do Marcador 3D HTML do Autocarro (Estilo TravelBoast)
let marcadorAutocarro3D = null;
let elBus3D = null;
let elBusInner = null;

let bloqueiosRua = [];
let modoInserirBloqueio = false;
let tipoBloqueioAtual = 'cone';

// Registo global para as dicas e fotos
window.registryPontosDica = {};

function marcarAlteracaoPendente() {
    temAlteracoesNaoSalvas = true;
}

function limparAlteracaoPendente() {
    temAlteracoesNaoSalvas = false;
}

function decodificarJwtPayload(token) {
    if (!token || typeof token !== 'string') return null;
    const partes = token.split('.');
    if (partes.length !== 3) return null;

    try {
        const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
        const json = atob(base64);
        return JSON.parse(json);
    } catch {
        return null;
    }
}

function obterTokenValido() {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) return null;

    const payload = decodificarJwtPayload(token);
    if (!payload) return null;

    if (payload.exp && Date.now() >= payload.exp * 1000) {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        return null;
    }

    return token;
}

function mostrarErroTelaLogin(mensagem) {
    const elErro = document.getElementById('msgErroTelaLogin');
    if (!elErro) return;
    elErro.textContent = mensagem;
    elErro.classList.add('visivel');
    elErro.style.display = 'block';
}

function esconderErroTelaLogin() {
    const elErro = document.getElementById('msgErroTelaLogin');
    if (!elErro) return;
    elErro.textContent = '';
    elErro.classList.remove('visivel');
    elErro.style.display = 'none';
}

function atualizarEstadoAutenticacao() {
    const telaLogin = document.getElementById('telaLogin');
    const areaSessao = document.getElementById('areaSessaoSidebar');
    const token = obterTokenValido();
    const payload = token ? decodificarJwtPayload(token) : null;

    const nomeUtilizador =
        payload?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] ||
        payload?.unique_name ||
        payload?.name ||
        payload?.sub ||
        localStorage.getItem('utilizador_nome') ||
        'Utilizador';

    if (token) {
        document.body.classList.remove('bloqueado-auth');
        if (telaLogin) {
            telaLogin.classList.add('oculto');
            telaLogin.style.display = 'none';
        }
        if (areaSessao) {
            areaSessao.innerHTML = `<div style="font-size: 12px; color: #334155; font-weight: 600;">Sessão ativa: <strong>${nomeUtilizador}</strong></div>`;
        }
        if (typeof map !== 'undefined' && map && typeof map.resize === 'function') {
            setTimeout(() => map.resize(), 120);
        }
    } else {
        document.body.classList.add('bloqueado-auth');
        if (telaLogin) {
            telaLogin.classList.remove('oculto');
            telaLogin.style.display = 'flex';
        }
        if (areaSessao) {
            areaSessao.innerHTML = `<button type="button" id="btnAbrirLoginModal" class="btn-primary">Entrar / Registar</button>`;
        }
    }
}

function verificarAcessoInicial() {
    atualizarEstadoAutenticacao();
    return Boolean(obterTokenValido());
}

function fazerLogout() {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem('utilizador_nome');
    esconderErroTelaLogin();
    atualizarEstadoAutenticacao();
}

async function fetchAutenticado(endpoint, options = {}) {
    const token = obterTokenValido();
    if (!token) {
        fazerLogout();
        throw new Error('Sessão expirada. Faça login novamente.');
    }

    const url = endpoint.startsWith('http')
        ? endpoint
        : `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

    const headers = {
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`
    };

    const response = await fetch(url, {
        ...options,
        headers
    });

    if (response.status === 401) {
        fazerLogout();
        throw new Error('Não autorizado.');
    }

    return response;
}

function atualizarRotacaoBusVisual(anguloGraus) {
    if (elBusInner) {
        elBusInner.style.transform = `rotate(${anguloGraus}deg)`;
    }
}

function mostrarModalDica(dicaAtual, fotoAtual, aoSalvar) {
    $('#modalDicaCustom').remove();

    const previewHtml = fotoAtual
        ? `<img id="previewFotoDica" src="${fotoAtual}" style="width: 100%; max-height: 120px; object-fit: cover; border-radius: 6px; margin-top: 8px; border: 1px solid #cbd5e1;" />`
        : `<img id="previewFotoDica" src="" style="display: none; width: 100%; max-height: 120px; object-fit: cover; border-radius: 6px; margin-top: 8px; border: 1px solid #cbd5e1;" />`;

    const btnRemoverFotoHtml = fotoAtual
        ? `<button type="button" id="btnRemoverFotoDica" style="margin-top: 6px; padding: 4px 8px; background: #fee2e2; color: #b91c1c; border: 1px solid #fca5a5; border-radius: 4px; cursor: pointer; font-size: 11px;">🗑️ Remover Foto</button>`
        : `<button type="button" id="btnRemoverFotoDica" style="display: none; margin-top: 6px; padding: 4px 8px; background: #fee2e2; color: #b91c1c; border: 1px solid #fca5a5; border-radius: 4px; cursor: pointer; font-size: 11px;">🗑️ Remover Foto</button>`;

    const modalHtml = `
        <div id="modalDicaCustom" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.55); display: flex; justify-content: center; align-items: center; z-index: 999999; font-family: sans-serif;">
            <div id="caixaModalDica" style="background: white; padding: 22px; border-radius: 10px; width: 380px; box-shadow: 0 10px 25px rgba(0,0,0,0.35); border-top: 4px solid #dc2626;">
                <h3 style="margin-top: 0; font-size: 16px; color: #1e293b;">💡 Dica & Foto do Ponto de Paragem</h3>
                <p style="font-size: 12px; color: #64748b; margin-bottom: 8px;">Mensagem exibida ao passar por este ponto:</p>
                <textarea id="txtDicaInput" placeholder="Ex: Terminal Rodoviário / Ponto de Apoio..." style="width: 100%; height: 70px; padding: 8px; border: 1px solid #cbd5e1; border-radius: 6px; box-sizing: border-box; resize: none; font-size: 13px; outline: none; background: #fff; color: #000;">${dicaAtual || ''}</textarea>

                <div style="margin-top: 12px; padding: 10px; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 6px;">
                    <label style="font-size: 12px; font-weight: bold; color: #334155; display: block; margin-bottom: 6px;">📷 Fotografia do Local (Opcional):</label>
                    <input type="file" id="inputFotoDica" accept="image/*" style="font-size: 12px; width: 100%;" />
                    ${previewHtml}
                    ${btnRemoverFotoHtml}
                </div>

                <div style="margin-top: 16px; display: flex; justify-content: flex-end; gap: 8px;">
                    <button type="button" id="btnCancelarDica" style="padding: 7px 14px; background: #e2e8f0; color: #334155; border: none; border-radius: 5px; cursor: pointer; font-size: 12px; font-weight: 600;">Cancelar</button>
                    <button type="button" id="btnSalvarDica" style="padding: 7px 14px; background: #dc2626; color: white; border: none; border-radius: 5px; cursor: pointer; font-size: 12px; font-weight: bold;">Guardar</button>
                </div>
            </div>
        </div>
    `;
    $('body').append(modalHtml);

    let fotoBase64Temporaria = fotoAtual || '';

    const modalEl = document.getElementById('modalDicaCustom');
    ['mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'keydown', 'keypress', 'keyup', 'focusin'].forEach(evt => {
        modalEl.addEventListener(evt, e => e.stopPropagation());
    });

    $('#inputFotoDica').on('change', function(e) {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function(ev) {
            const imgTemp = new Image();
            imgTemp.onload = function() {
                const canvasResize = document.createElement('canvas');
                const maxDim = 480;
                let w = imgTemp.width;
                let h = imgTemp.height;
                if (w > maxDim || h > maxDim) {
                    if (w > h) {
                        h = Math.round(h * (maxDim / w));
                        w = maxDim;
                    } else {
                        w = Math.round(w * (maxDim / h));
                        h = maxDim;
                    }
                }
                canvasResize.width = w;
                canvasResize.height = h;
                canvasResize.getContext('2d').drawImage(imgTemp, 0, 0, w, h);
                fotoBase64Temporaria = canvasResize.toDataURL('image/jpeg', 0.82);
                $('#previewFotoDica').attr('src', fotoBase64Temporaria).show();
                $('#btnRemoverFotoDica').show();
            };
            imgTemp.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    });

    $('#btnRemoverFotoDica').on('click', function(e) {
        e.preventDefault();
        fotoBase64Temporaria = '';
        $('#inputFotoDica').val('');
        $('#previewFotoDica').attr('src', '').hide();
        $(this).hide();
    });

    setTimeout(() => {
        const txtArea = document.getElementById('txtDicaInput');
        if (txtArea) {
            txtArea.focus();
            txtArea.select();
        }
    }, 100);

    $('#btnSalvarDica').on('click', function(e) {
        e.preventDefault();
        const val = $('#txtDicaInput').val();
        $('#modalDicaCustom').remove();
        aoSalvar(val, fotoBase64Temporaria);
    });

    $('#btnCancelarDica').on('click', function(e) {
        e.preventDefault();
        $('#modalDicaCustom').remove();
    });

    $('#txtDicaInput').on('keydown', function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            $('#btnSalvarDica').click();
        }
    });
}

window.abrirPromptDicaGlobal = function(idUnico) {
    const dados = window.registryPontosDica[idUnico];
    if (!dados) return;

    mostrarModalDica(dados.itemInfo.dica, dados.itemInfo.foto, function(novaDica, novaFoto) {
        if (novaDica !== null) {
            dados.itemInfo.dica = novaDica.trim();
            dados.itemInfo.foto = novaFoto || '';
            if (dados.itemInfo.dica !== '' || dados.itemInfo.foto !== '') {
                dados.el.style.border = '2px solid #ffeb3b';
                dados.el.style.boxShadow = '0 0 8px #ffeb3b';
            } else {
                dados.el.style.border = dados.isPrimeiro ? '3px solid #111' : '2px solid white';
                dados.el.style.boxShadow = 'none';
            }
            marcarAlteracaoPendente();
            salvarRascunhoLocal();
        }
        if (popupAtivo) {
            popupAtivo.remove();
            popupAtivo = null;
        }
    });
};

function salvarRascunhoRota() {
    salvarRascunhoLocal();
}

function obterTamanhoPingo() {
    const opcao = $('#selectTamanhoCursor').val();
    if (opcao === 'pequeno') return 10;
    if (opcao === 'medio') return 16;
    return 24;
}

$(document).on('click', '#btnToggleSidebar', function(e) {
    e.preventDefault();
    $('#sidebar').addClass('collapsed');
    $('#btnAbrirSidebar').show();
    setTimeout(() => { if (map) map.resize(); }, 300);
});

$(document).on('click', '#btnAbrirSidebar', function(e) {
    e.preventDefault();
    $('#sidebar').removeClass('collapsed');
    $('#btnAbrirSidebar').hide();
    setTimeout(() => { if (map) map.resize(); }, 300);
});

$(document).on('click', '#btnFecharLoginModal', function(e) {
    e.preventDefault();
    $('#modalLogin').hide();
});

$(document).on('click', '#btnAlternarModo', function(e) {
    e.preventDefault();
    if (animacaoAtiva || exportandoVideo) return;
    if (modoDesenho === 'ida') {
        modoDesenho = 'volta';
        $('#statusModo').text('Modo Atual: Desenhando a VOLTA 🟠').css({ 'background': '#fff7ed', 'color': '#c2410c' });
        $(this).text('Ir p/ IDA 🔵');
    } else {
        modoDesenho = 'ida';
        $('#statusModo').text('Modo Atual: Desenhando a IDA 🔵').css({ 'background': '#eff6ff', 'color': '#1d4ed8' });
        $(this).text('Volta 🟠');
    }
});

async function calcularRotaNasRuas(pontos) {
    if (pontos.length < 2) return null;
    const coordsString = pontos.map(p => `${p[0]},${p[1]}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coordsString}?overview=full&geometries=geojson`;
    try {
        const response = await fetch(url);
        const data = await response.json();
        if (data.code === 'Ok' && data.routes && data.routes.length > 0) {
            return data.routes[0].geometry.coordinates;
        }
    } catch (error) {
        console.error('Erro OSRM:', error);
    }
    return null;
}

function atualizarLinhaMapbox(idSourceLayer, coordenadas, corHex, tracejado = false, largura = 5) {
    if (!map || !coordenadas || coordenadas.length < 2) return;
    const geojson = {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: coordenadas }
    };
    if (map.getSource(idSourceLayer)) {
        map.getSource(idSourceLayer).setData(geojson);
    } else {
        map.addSource(idSourceLayer, { type: 'geojson', data: geojson });
        map.addLayer({
            id: idSourceLayer,
            type: 'line',
            source: idSourceLayer,
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
                'line-color': corHex,
                'line-width': largura,
                ...(tracejado ? { 'line-dasharray': [2, 2] } : {})
            }
        });
    }
}

function criarMarcadorPonto(lng, lat, tipo, isPrimeiro = false) {
    const tamanhoPx = obterTamanhoPingo();
    const el = document.createElement('div');
    el.style.width = `${tamanhoPx}px`;
    el.style.height = `${tamanhoPx}px`;
    el.style.borderRadius = '50%';
    el.style.backgroundColor = tipo === 'ida' ? '#2563eb' : '#ea580c';
    el.style.border = isPrimeiro ? '3px solid #111' : '2px solid white';
    el.style.cursor = 'pointer';
    el.style.pointerEvents = 'auto';

    el.className = tipo === 'ida'
        ? (isPrimeiro ? 'pingo-ida pingo-primeiro' : 'pingo-ida')
        : (isPrimeiro ? 'pingo-volta pingo-primeiro' : 'pingo-volta');

    const itemInfo = { lng, lat, marker: null, dica: '', foto: '' };

    const pontoId = 'p_' + Math.random().toString(36).substr(2, 9);
    window.registryPontosDica[pontoId] = { itemInfo, isPrimeiro, el };

    const marker = new mapboxgl.Marker({ element: el, draggable: true })
        .setLngLat([lng, lat])
        .addTo(map);

    itemInfo.marker = marker;

    const abrirEditorPonto = function(e) {
        e.preventDefault();
        e.stopPropagation();
        if (animacaoAtiva || exportandoVideo) return;

        if (popupAtivo) {
            popupAtivo.remove();
            popupAtivo = null;
        }

        mostrarModalDica(itemInfo.dica, itemInfo.foto, function(novaDica, novaFoto) {
            if (novaDica !== null) {
                itemInfo.dica = novaDica.trim();
                itemInfo.foto = novaFoto || '';
                if (itemInfo.dica !== '' || itemInfo.foto !== '') {
                    el.style.border = '2px solid #ffeb3b';
                    el.style.boxShadow = '0 0 8px #ffeb3b';
                } else {
                    el.style.border = isPrimeiro ? '3px solid #111' : '2px solid white';
                    el.style.boxShadow = 'none';
                }
                marcarAlteracaoPendente();
                salvarRascunhoLocal();
            }
        });
    };

    el.addEventListener('click', abrirEditorPonto);
    el.addEventListener('contextmenu', abrirEditorPonto);

    marker.on('dragend', async function() {
        if (animacaoAtiva || exportandoVideo) return;
        const novaPos = marker.getLngLat();
        itemInfo.lng = novaPos.lng;
        itemInfo.lat = novaPos.lat;

        if (tipo === 'ida') {
            const index = dadosPontosIda.indexOf(itemInfo);
            if (index !== -1) pontosIda[index] = [novaPos.lng, novaPos.lat];
            if (pontosIda.length > 1) {
                coordenadasReaisIda = await calcularRotaNasRuas(pontosIda);
                if (coordenadasReaisIda) atualizarLinhaMapbox('linha-ida', coordenadasReaisIda, '#b0d0ff', true, 4);
            }
        } else {
            const index = dadosPontosVolta.indexOf(itemInfo);
            if (index !== -1) pontosVolta[index] = [novaPos.lng, novaPos.lat];
            if (pontosVolta.length > 1) {
                coordenadasReaisVolta = await calcularRotaNasRuas(pontosVolta);
                if (coordenadasReaisVolta) atualizarLinhaMapbox('linha-volta', coordenadasReaisVolta, '#ffe0b2', true, 4);
            }
        }
        marcarAlteracaoPendente();
        salvarRascunhoLocal();
    });

    return itemInfo;
}

$(document).on('click', '#btnDesfazer', async function(e) {
    e.preventDefault();
    if (animacaoAtiva || exportandoVideo) return;

    if (modoDesenho === 'ida') {
        if (pontosIda.length === 0) return;
        pontosIda.pop();
        const ultimoDado = dadosPontosIda.pop();
        if (ultimoDado && ultimoDado.marker) ultimoDado.marker.remove();

        if (pontosIda.length < 2) {
            coordenadasReaisIda = [];
            if (map.getLayer('linha-ida')) map.removeLayer('linha-ida');
            if (map.getSource('linha-ida')) map.removeSource('linha-ida');
        } else {
            coordenadasReaisIda = await calcularRotaNasRuas(pontosIda);
            if (coordenadasReaisIda) atualizarLinhaMapbox('linha-ida', coordenadasReaisIda, '#b0d0ff', true, 4);
        }
    } else {
        if (pontosVolta.length === 0) return;
        pontosVolta.pop();
        const ultimoDado = dadosPontosVolta.pop();
        if (ultimoDado && ultimoDado.marker) ultimoDado.marker.remove();

        if (pontosVolta.length < 2) {
            coordenadasReaisVolta = [];
            if (map.getLayer('linha-volta')) map.removeLayer('linha-volta');
            if (map.getSource('linha-volta')) map.removeSource('linha-volta');
        } else {
            coordenadasReaisVolta = await calcularRotaNasRuas(pontosVolta);
            if (coordenadasReaisVolta) atualizarLinhaMapbox('linha-volta', coordenadasReaisVolta, '#ffe0b2', true, 4);
        }
    }
    marcarAlteracaoPendente();
    salvarRascunhoLocal();
});

$(document).on('click', '#btnLimpar', function(e) {
    e.preventDefault();
    animacaoAtiva = false;
    animacaoPausada = false;
    exportandoVideo = false;
    cancelarAnimacaoAtual = true;
    rotaEmEdicaoId = null;

    $('#txtNomeRota').val('');
    $('#btnAtualizarRota').hide();
    $('#controlosAnimacao').hide();
    $('#btnIniciar').show();
    $('#btnPausar').text('⏸️ Pausar').css('background-color', '#f59e0b');
    $('#painelDicaVideo').hide();
    removerBalaoSobreAutocarro();
    if (elBus3D) elBus3D.style.display = 'none';

    pontosIda = [];
    pontosVolta = [];
    coordenadasReaisIda = [];
    coordenadasReaisVolta = [];
    modoDesenho = 'ida';

    if (popupAtivo) {
        popupAtivo.remove();
        popupAtivo = null;
    }

    $('#statusModo').text('Modo Atual: Desenhando a IDA 🔵').css({ 'background': '#eff6ff', 'color': '#1d4ed8' });
    $('#btnAlternarModo').text('Volta 🟠');

    dadosPontosIda.forEach(d => { if (d.marker) d.marker.remove(); });
    dadosPontosVolta.forEach(d => { if (d.marker) d.marker.remove(); });
    dadosPontosIda = [];
    dadosPontosVolta = [];

    if (map) {
        ['linha-ida', 'linha-volta', 'linha-progresso-ida', 'linha-progresso-volta'].forEach(id => {
            if (map.getLayer(id)) map.removeLayer(id);
            if (map.getSource(id)) map.removeSource(id);
        });
    }

    if (typeof limparBloqueiosDoMapa === 'function') {
        limparBloqueiosDoMapa();
    } else if (Array.isArray(bloqueiosRua)) {
        bloqueiosRua.forEach(b => { if (b.marker) b.marker.remove(); });
        bloqueiosRua = [];
    }

    limparAlteracaoPendente();
    salvarRascunhoLocal();
});

$(document).on('click', '#btnAbrirCarregar, #btnCarregarConta', async function(e) {
    e.preventDefault();
    if (!obterTokenValido()) {
        fazerLogout();
        mostrarErroTelaLogin('Faça login para carregar as rotas guardadas.');
        return;
    }

    $('#modalCarregar').css('display', 'flex');
    const container = $('#listaRotasContainer').length ? $('#listaRotasContainer') : $('#listaRotasConta');
    container.html('<p style="color: #777; text-align: center; margin: 8px 0;">A carregar rotas...</p>');

    try {
        const response = await fetchAutenticado('/api/routes');
        const rotas = await response.json();
        if (!Array.isArray(rotas) || rotas.length === 0) {
            container.html('<p style="color: #777; text-align: center; margin: 8px 0;">Nenhuma rota encontrada.</p>');
            return;
        }
        container.empty();
        rotas.forEach(r => {
            const idRota = r.id ?? r.Id;
            const nomeRota = r.nomeRota ?? r.NomeRota ?? `Rota #${idRota}`;

            const item = $(`
                <div class="item-rota-card" data-rota-id="${idRota}">
                    <span class="item-rota-nome" title="${nomeRota}">${nomeRota}</span>
                    <div class="item-rota-acoes">
                        <button type="button" class="btn-rota-carregar">Carregar</button>
                        <button type="button" class="btn-rota-excluir">Excluir</button>
                    </div>
                </div>
            `);

            item.find('.btn-rota-carregar').on('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                carregarRotaDaApi(idRota);
            });

            item.find('.btn-rota-excluir').on('click', async (ev) => {
                ev.preventDefault();
                ev.stopPropagation();

                try {
                    const delRes = await fetchAutenticado(`/api/routes/${idRota}`, {
                        method: 'DELETE'
                    });

                    if (!delRes.ok) {
                        const errData = await delRes.json().catch(() => ({}));
                        console.error('Erro ao excluir rota:', errData.message || `HTTP ${delRes.status}`);
                        return;
                    }

                    item.remove();

                    if (typeof rotaEmEdicaoId !== 'undefined' && String(rotaEmEdicaoId) === String(idRota)) {
                        rotaEmEdicaoId = null;
                        $('#btnAtualizarRota').hide();
                    }

                    if (!container.find('.item-rota-card').length) {
                        container.html('<p style="color: #777; text-align: center; margin: 8px 0;">Nenhuma rota encontrada.</p>');
                    }
                } catch (err) {
                    console.error('Erro ao excluir rota:', err);
                }
            });

            container.append(item);
        });
    } catch (error) {
        console.error('Erro ao carregar lista de rotas:', error);
        container.html('<p style="color: red; text-align: center; margin: 8px 0;">Erro ao carregar lista.</p>');
    }
});

$(document).on('click', '#btnFecharModalCarregar', (e) => { e.preventDefault(); $('#modalCarregar').hide(); });

$(document).on('click', '#btnInserirEntre', function(e) {
    e.preventDefault();
    if (animacaoAtiva || exportandoVideo) return;

    modoInserirEntre = !modoInserirEntre;
    if (modoInserirEntre) {
        $(this).text('✖ Cancelar Inserção').css({ 'background-color': '#fef3c7', 'color': '#92400e', 'border-color': '#f59e0b' });
        if (map && map.getCanvas()) map.getCanvas().style.cursor = 'crosshair';
    } else {
        $(this).text('➕ Inserir Entre').css({ 'background-color': '', 'color': '', 'border-color': '' });
        if (map && map.getCanvas()) map.getCanvas().style.cursor = '';
    }
});

// ==========================================
// EXPORTAR / IMPORTAR ROTAS (JSON)
// ==========================================
$(document).on('click', '#btnSalvarPc, #btnExportarJson', function(e) {
    e.preventDefault();
    if (pontosIda.length === 0 && pontosVolta.length === 0) {
        mostrarErroTelaLogin('Não há rota desenhada para exportar.');
        return;
    }

    const dadosExportacao = {
        versao: '2.0',
        dataCriacao: new Date().toISOString(),
        pontosIda: dadosPontosIda.map(p => ({ lng: p.lng, lat: p.lat, dica: p.dica, foto: p.foto || '' })),
        pontosVolta: dadosPontosVolta.map(p => ({ lng: p.lng, lat: p.lat, dica: p.dica, foto: p.foto || '' }))
    };

    try {
        const jsonString = JSON.stringify(dadosExportacao, null, 2);
        const blob = new Blob([jsonString], { type: 'application/json' });
        const url = URL.createObjectURL(blob);

        const downloadAnchor = document.createElement('a');
        downloadAnchor.href = url;
        downloadAnchor.download = `rota_alphatravel_${Date.now()}.json`;
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
        console.error('Erro ao exportar:', err);
    }
});

$(document).on('click', '#btnImportarJson', function(e) {
    e.preventDefault();
    if ($('#inputCarregarPc').length) {
        $('#inputCarregarPc').trigger('click');
    } else {
        const tempInput = $('<input type="file" accept=".json,application/json" style="display:none;">');
        tempInput.on('change', function() {
            $('#inputCarregarPc').remove();
            tempInput.attr('id', 'inputCarregarPc').trigger('change');
        });
        $('body').append(tempInput);
        tempInput.trigger('click');
    }
});

$(document).on('change', '#inputCarregarPc', async function(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async function(event) {
        try {
            const data = JSON.parse(event.target.result);
            $('#btnLimpar').trigger('click');

            if (data.pontosIda && Array.isArray(data.pontosIda)) {
                for (let i = 0; i < data.pontosIda.length; i++) {
                    modoDesenho = 'ida';
                    const p = data.pontosIda[i];
                    pontosIda.push([p.lng, p.lat]);
                    const dadosPonto = criarMarcadorPonto(p.lng, p.lat, 'ida', i === 0);
                    dadosPonto.dica = p.dica || '';
                    dadosPonto.foto = p.foto || '';
                    if (dadosPonto.dica || dadosPonto.foto) {
                        dadosPonto.marker.getElement().style.border = '2px solid #ffeb3b';
                        dadosPonto.marker.getElement().style.boxShadow = '0 0 8px #ffeb3b';
                    }
                    dadosPontosIda.push(dadosPonto);
                }
                if (pontosIda.length > 1) {
                    coordenadasReaisIda = await calcularRotaNasRuas(pontosIda);
                    if (coordenadasReaisIda) atualizarLinhaMapbox('linha-ida', coordenadasReaisIda, '#b0d0ff', true, 4);
                }
            }

            if (data.pontosVolta && Array.isArray(data.pontosVolta)) {
                for (let i = 0; i < data.pontosVolta.length; i++) {
                    modoDesenho = 'volta';
                    const p = data.pontosVolta[i];
                    pontosVolta.push([p.lng, p.lat]);
                    const dadosPonto = criarMarcadorPonto(p.lng, p.lat, 'volta', i === 0);
                    dadosPonto.dica = p.dica || '';
                    dadosPonto.foto = p.foto || '';
                    if (dadosPonto.dica || dadosPonto.foto) {
                        dadosPonto.marker.getElement().style.border = '2px solid #ffeb3b';
                        dadosPonto.marker.getElement().style.boxShadow = '0 0 8px #ffeb3b';
                    }
                    dadosPontosVolta.push(dadosPonto);
                }
                if (pontosVolta.length > 1) {
                    coordenadasReaisVolta = await calcularRotaNasRuas(pontosVolta);
                    if (coordenadasReaisVolta) atualizarLinhaMapbox('linha-volta', coordenadasReaisVolta, '#ffe0b2', true, 4);
                }
            }

            modoDesenho = 'ida';
            marcarAlteracaoPendente();
            salvarRascunhoLocal();
            $('#statusModo').text('Modo Atual: Desenhando a IDA 🔵').css({ 'background': '#eff6ff', 'color': '#1d4ed8' });
            $('#btnAlternarModo').text('Volta 🟠');
            setTimeout(() => { if (map) map.resize(); }, 150);
        } catch (err) {
            console.error('Erro ao importar JSON:', err);
        }
    };
    reader.readAsText(file);
    $(this).val('');
});

// ==========================================
// CÂMARA CINEMATOGRÁFICA & DESENHO CANVAS
// ==========================================
function calcularCameraCinematografica(coordCurrent, bearing, bearingFuturo, menorDistDestaque, contexto = {}) {
    let diffAngulo = Math.abs(bearingFuturo - bearing);
    if (diffAngulo > 180) diffAngulo = 360 - diffAngulo;

    const perfil = CONFIG_ZOOM_AUTO.perfis[CONFIG_ZOOM_AUTO.modo] || CONFIG_ZOOM_AUTO.perfis.dinamico;
    let alvo = perfil.reta;

    if (menorDistDestaque <= 0.06) {
        alvo = perfil.destaque;
    } else if (diffAngulo > 25) {
        alvo = perfil.curvaForte;
    } else if (diffAngulo > 10) {
        alvo = perfil.curvaLeve;
    }

    let zoomAlvo = alvo.zoom;
    const distanciaTotalKm = Number(contexto.distanciaTotalKm) || 0;
    if (distanciaTotalKm >= perfil.trechoLongoKm) {
        zoomAlvo += perfil.ajusteLongo;
    }

    zoomAlvo = Math.max(CONFIG_ZOOM_AUTO.zoomMin, Math.min(CONFIG_ZOOM_AUTO.zoomMax, zoomAlvo));
    const pitchAlvo = Math.max(35, Math.min(68, alvo.pitch));

    return { zoom: zoomAlvo, pitch: pitchAlvo };
}

function desenharCartaoPontoNoCanvas(ctx, width, height, dica, imgFotoObj) {
    const cardW = Math.min(420, width * 0.42);
    const hasFoto = imgFotoObj && imgFotoObj.complete && imgFotoObj.naturalWidth > 0;
    const fotoH = hasFoto ? 150 : 0;
    const textoH = dica ? 56 : 0;
    const cardH = Math.max(70, fotoH + textoH + 24);
    const x = width - cardW - 28;
    const y = 28;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 12);
    ctx.fill();

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.stroke();

    let cursorY = y + 12;

    if (hasFoto) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x + 12, cursorY, cardW - 24, fotoH - 8, 8);
        ctx.clip();
        ctx.drawImage(imgFotoObj, x + 12, cursorY, cardW - 24, fotoH - 8);
        ctx.restore();
        cursorY += fotoH;
    }

    if (dica) {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(dica.slice(0, 70), x + 14, cursorY + 4);
    }

    ctx.restore();
}

function desenharMarcaAguaAlpha(ctx, width, height) {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.beginPath();
    ctx.roundRect(24, height - 56, 210, 32, 8);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('AlphaTravel • Rota 3D', 36, height - 40);
    ctx.restore();
}

function desenharBalaoSobreBusNoCanvas(ctx, canvasWidth, canvasHeight, pontoDestaque, imgFoto, tamanhoBusPx = 52) {
    if (!ctx || !pontoDestaque) return;

    const texto = (pontoDestaque.dica || '').trim();
    const temFoto = Boolean(imgFoto && imgFoto.complete && imgFoto.naturalWidth > 0);
    if (!texto && !temFoto) return;

    const maxWidth = 350;
    const padding = 14;
    const badgeAltura = 22;
    const badgeGap = 8;
    const fotoAltura = temFoto ? 120 : 0;
    const fotoGap = (temFoto && texto) ? 10 : 0;

    ctx.save();
    ctx.font = '600 15px "Segoe UI", Tahoma, sans-serif';

    const palavras = texto ? texto.split(/\s+/) : [];
    const linhas = [];
    let linhaAtual = '';

    for (const palavra of palavras) {
        const teste = linhaAtual ? `${linhaAtual} ${palavra}` : palavra;
        if (ctx.measureText(teste).width <= maxWidth - padding * 2) {
            linhaAtual = teste;
        } else {
            if (linhaAtual) linhas.push(linhaAtual);
            linhaAtual = palavra;
        }
    }
    if (linhaAtual) linhas.push(linhaAtual);

    const alturaLinha = 21;
    const textoAltura = linhas.length * alturaLinha;
    const larguraBalao = maxWidth;
    const alturaBalao = padding * 2 + badgeAltura + badgeGap + fotoAltura + fotoGap + textoAltura;
    const setaAltura = 11;

    const centroX = canvasWidth / 2;
    const topoBusY = (canvasHeight / 2) - (tamanhoBusPx / 2) - 12;

    let x = Math.round(centroX - larguraBalao / 2);
    let y = Math.round(topoBusY - alturaBalao - setaAltura);

    x = Math.max(16, Math.min(x, canvasWidth - larguraBalao - 16));
    y = Math.max(16, y);

    const setaX = Math.max(x + 24, Math.min(centroX, x + larguraBalao - 24));
    const baseSetaY = y + alturaBalao;

    ctx.shadowColor = 'rgba(15, 23, 42, 0.45)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;

    const grad = ctx.createLinearGradient(x, y, x + larguraBalao, y + alturaBalao);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;

    const r = 14;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + larguraBalao - r, y);
    ctx.quadraticCurveTo(x + larguraBalao, y, x + larguraBalao, y + r);
    ctx.lineTo(x + larguraBalao, y + alturaBalao - r);
    ctx.quadraticCurveTo(x + larguraBalao, y + alturaBalao, x + larguraBalao - r, y + alturaBalao);
    ctx.lineTo(setaX + 11, baseSetaY);
    ctx.lineTo(setaX, baseSetaY + setaAltura);
    ctx.lineTo(setaX - 11, baseSetaY);
    ctx.lineTo(x + r, y + alturaBalao);
    ctx.quadraticCurveTo(x, y + alturaBalao, x, y + alturaBalao - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 1, larguraBalao - 4, 5, [12, 12, 0, 0]);
    ctx.fill();

    let cursorY = y + padding + 2;

    ctx.fillStyle = 'rgba(220, 38, 38, 0.25)';
    ctx.beginPath();
    ctx.roundRect(x + padding, cursorY, 132, badgeAltura, 11);
    ctx.fill();

    ctx.fillStyle = '#fca5a5';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('📍 PARAGEM ALPHA', x + padding + 10, cursorY + badgeAltura / 2);
    cursorY += badgeAltura + badgeGap;

    if (temFoto) {
        const areaImgW = larguraBalao - padding * 2;
        const areaImgH = fotoAltura;
        const escalaImg = Math.max(areaImgW / imgFoto.naturalWidth, areaImgH / imgFoto.naturalHeight);
        const drawW = imgFoto.naturalWidth * escalaImg;
        const drawH = imgFoto.naturalHeight * escalaImg;
        const drawX = x + padding + (areaImgW - drawW) / 2;
        const drawY = cursorY + (areaImgH - drawH) / 2;

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x + padding, cursorY, areaImgW, areaImgH, 8);
        ctx.clip();
        ctx.drawImage(imgFoto, drawX, drawY, drawW, drawH);
        ctx.restore();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x + padding, cursorY, areaImgW, areaImgH, 8);
        ctx.stroke();

        cursorY += fotoAltura + fotoGap;
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 15px "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    for (const linha of linhas) {
        ctx.fillText(linha, x + padding, cursorY);
        cursorY += alturaLinha;
    }

    ctx.restore();
}

// ==========================================
// BALÕES DE DICAS (POPUP NO MAPA + PAINEL DE VÍDEO)
// ==========================================
function limparPopupsDicaMapa() {
    if (Array.isArray(popupsDicaAtivos)) {
        popupsDicaAtivos.forEach(p => {
            try { p.remove(); } catch (_) {}
        });
    }
    popupsDicaAtivos = [];
}

function montarHtmlDica(ponto) {
    const dicaTexto = (ponto && ponto.dica) ? String(ponto.dica).trim() : '';
    const fotoSrc = (ponto && ponto.foto) ? String(ponto.foto).trim() : '';
    if (!dicaTexto && !fotoSrc) return '';

    const badgeHtml = `<div style="display: inline-flex; align-items: center; gap: 5px; background: rgba(220, 38, 38, 0.22); border: 1px solid rgba(248, 113, 113, 0.45); color: #fca5a5; font-size: 10px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase; padding: 2px 7px; border-radius: 999px; margin-bottom: 6px;">📍 Paragem / Destaque</div>`;

    const imgHtml = fotoSrc
        ? `<img src="${fotoSrc}" alt="Foto do ponto" style="width: 100%; max-height: 110px; border-radius: 8px; margin-bottom: 7px; display: block; object-fit: cover; border: 1px solid rgba(255,255,255,0.18);" />`
        : '';

    const txtHtml = dicaTexto
        ? `<div style="font-size: 12.5px; line-height: 1.4; color: #f8fafc; font-weight: 600;">${dicaTexto}</div>`
        : '';

    return `${badgeHtml}${imgHtml}${txtHtml}`;
}

function abrirBalaoDicaNoPonto(ponto) {
    if (!ponto || typeof map === 'undefined' || !map) return;
    const html = montarHtmlDica(ponto);
    if (!html) return;

    limparPopupsDicaMapa();

    if (typeof mapboxgl !== 'undefined' && mapboxgl.Popup) {
        const popup = new mapboxgl.Popup({
            closeButton: true,
            closeOnClick: false,
            offset: 14,
            className: 'balao-dica-alphatravel'
        })
            .setLngLat([ponto.lng, ponto.lat])
            .setHTML(html)
            .addTo(map);

        popupsDicaAtivos.push(popup);
    }

    if (typeof $ !== 'undefined' && $('#painelDicaVideo').length) {
        $('#painelDicaVideo').html(html).css('z-index', 999).show();
    }
}

function esconderBalaoDica() {
    limparPopupsDicaMapa();
    if (typeof $ !== 'undefined' && $('#painelDicaVideo').length) {
        $('#painelDicaVideo').hide();
    }
}

function atualizarBalaoSobreAutocarro(coordCurrent, pontoDestaqueAtivo, tamanhoBusPx = 52) {
    if (!pontoDestaqueAtivo || (!pontoDestaqueAtivo.dica && !pontoDestaqueAtivo.foto)) {
        removerBalaoSobreAutocarro();
        return;
    }

    const html = montarHtmlDica(pontoDestaqueAtivo);
    if (!html || typeof map === 'undefined' || !map || typeof mapboxgl === 'undefined') return;

    const offsetY = -Math.max(28, Math.round(tamanhoBusPx * 0.75));

    if (!popupSobreBus) {
        popupSobreBus = new mapboxgl.Popup({
            closeButton: false,
            closeOnClick: false,
            anchor: 'bottom',
            offset: [0, offsetY],
            className: 'balao-sobre-autocarro'
        });
    }

    popupSobreBus
        .setLngLat(coordCurrent)
        .setHTML(html)
        .addTo(map);

    if (typeof $ !== 'undefined' && $('#painelDicaVideo').length) {
        $('#painelDicaVideo').html(html).css('z-index', 999).show();
    }
}

function removerBalaoSobreAutocarro() {
    if (popupSobreBus) {
        try { popupSobreBus.remove(); } catch (_) {}
        popupSobreBus = null;
    }
    if (typeof $ !== 'undefined' && $('#painelDicaVideo').length) {
        $('#painelDicaVideo').hide();
    }
}

// ============================================================================
// EDIÇÃO DE ROTAS SALVAS & PROTEÇÃO CONTRA RECARREGAMENTO
// ============================================================================
function parsePontosSeguros(valor) {
    if (!valor) return [];
    if (Array.isArray(valor)) return valor;
    try {
        const parsed = JSON.parse(valor);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function instalarProtecaoTelaERascunho() {
    document.addEventListener('submit', function (e) {
        if (e.target && e.target.id === 'formLoginIndependente') {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        return false;
    }, true);

    document.querySelectorAll('button:not([type])').forEach(btn => {
        btn.setAttribute('type', 'button');
    });

    window.addEventListener('beforeunload', function (e) {
        const temRota = (typeof pontosIda !== 'undefined' && pontosIda.length > 0) ||
                        (typeof pontosVolta !== 'undefined' && pontosVolta.length > 0);
        if (temAlteracoesNaoSalvas && temRota && !exportandoVideo) {
            e.preventDefault();
            e.returnValue = '';
        }
    });
}

function salvarRascunhoLocal() {
    try {
        const bloqueiosLimpos = Array.isArray(bloqueiosRua)
            ? bloqueiosRua.map(b => ({
                id: b.id,
                lng: Number(b.lng),
                lat: Number(b.lat),
                tipo: b.tipo || 'cone',
                motivo: b.motivo || 'Rua fechada'
            }))
            : [];

        const estado = {
            salvoEm: Date.now(),
            pontosIda: typeof pontosIda !== 'undefined' ? pontosIda : [],
            pontosVolta: typeof pontosVolta !== 'undefined' ? pontosVolta : [],
            dadosPontosIda: (typeof dadosPontosIda !== 'undefined' ? dadosPontosIda : []).map(p => ({
                lng: p.lng,
                lat: p.lat,
                dica: p.dica || '',
                foto: p.foto || ''
            })),
            dadosPontosVolta: (typeof dadosPontosVolta !== 'undefined' ? dadosPontosVolta : []).map(p => ({
                lng: p.lng,
                lat: p.lat,
                dica: p.dica || '',
                foto: p.foto || ''
            })),
            bloqueiosRua: bloqueiosLimpos
        };
        localStorage.setItem(RASCUNHO_STORAGE_KEY, JSON.stringify(estado));
    } catch (err) {
        console.warn('Rascunho local não salvo:', err);
    }
}

async function carregarRotaDaApi(id) {
    if (!obterTokenValido()) {
        fazerLogout();
        return;
    }

    try {
        const response = await fetchAutenticado(`/api/routes/${id}`);
        if (!response.ok) {
            throw new Error('Falha ao comunicar com o servidor C#.');
        }

        const rota = await response.json();
        const idRotaCarregada = rota.id ?? rota.Id;

        $('#btnLimpar').trigger('click');
        if (typeof limparBloqueiosDoMapa === 'function') {
            limparBloqueiosDoMapa();
        }
        $('#modalCarregar').hide();

        rotaEmEdicaoId = idRotaCarregada;
        $('#txtNomeRota').val(rota.nomeRota ?? rota.NomeRota ?? '');
        $('#btnAtualizarRota').css('display', 'inline-block').show();

        const idaArray = parsePontosSeguros(rota.pontosIdaJson ?? rota.PontosIdaJson);
        for (let i = 0; i < idaArray.length; i++) {
            modoDesenho = 'ida';
            const p = idaArray[i];
            pontosIda.push([p.lng, p.lat]);
            const dadosPonto = criarMarcadorPonto(p.lng, p.lat, 'ida', i === 0);
            dadosPonto.dica = p.dica || '';
            dadosPonto.foto = p.foto || '';
            if (dadosPonto.dica || dadosPonto.foto) {
                dadosPonto.marker.getElement().style.border = '2px solid #ffeb3b';
                dadosPonto.marker.getElement().style.boxShadow = '0 0 8px #ffeb3b';
            }
            dadosPontosIda.push(dadosPonto);
        }
        if (pontosIda.length > 1) {
            coordenadasReaisIda = await calcularRotaNasRuas(pontosIda);
            if (coordenadasReaisIda) atualizarLinhaMapbox('linha-ida', coordenadasReaisIda, '#b0d0ff', true, 4);
        }

        const voltaArray = parsePontosSeguros(rota.pontosVoltaJson ?? rota.PontosVoltaJson);
        for (let i = 0; i < voltaArray.length; i++) {
            modoDesenho = 'volta';
            const p = voltaArray[i];
            pontosVolta.push([p.lng, p.lat]);
            const dadosPonto = criarMarcadorPonto(p.lng, p.lat, 'volta', i === 0);
            dadosPonto.dica = p.dica || '';
            dadosPonto.foto = p.foto || '';
            if (dadosPonto.dica || dadosPonto.foto) {
                dadosPonto.marker.getElement().style.border = '2px solid #ffeb3b';
                dadosPonto.marker.getElement().style.boxShadow = '0 0 8px #ffeb3b';
            }
            dadosPontosVolta.push(dadosPonto);
        }
        if (pontosVolta.length > 1) {
            coordenadasReaisVolta = await calcularRotaNasRuas(pontosVolta);
            if (coordenadasReaisVolta) atualizarLinhaMapbox('linha-volta', coordenadasReaisVolta, '#ffe0b2', true, 4);
        }

        const bloqueiosRaw = rota.bloqueiosJson ?? rota.BloqueiosJson ?? '[]';
        if (typeof carregarBloqueiosNaRota === 'function') {
            carregarBloqueiosNaRota(bloqueiosRaw);
        }

        modoDesenho = 'ida';
        limparAlteracaoPendente();
        salvarRascunhoLocal();
        setTimeout(() => { if (map) map.resize(); }, 150);
    } catch (error) {
        console.error('Erro ao carregar rota:', error);
    }
}

// ==========================================
// ANIMAÇÃO AO VIVO & EXPORTAÇÃO MP4
// ==========================================
$(document).on('click', '#btnIniciar', async function(e) {
    e.preventDefault();
    if (animacaoAtiva || exportandoVideo) return;

    let pontosRotaIda = coordenadasReaisIda.length > 0 ? [...coordenadasReaisIda] : (pontosIda.length >= 2 ? [...pontosIda] : []);
    if (pontosRotaIda.length < 2) {
        return;
    }
    let pontosRotaVolta = coordenadasReaisVolta.length > 0 ? [...coordenadasReaisVolta] : (pontosVolta.length >= 2 ? [...pontosVolta] : []);
    let pontosTotaisAnimacao = [...pontosRotaIda, ...pontosRotaVolta];

    animacaoAtiva = true;
    animacaoPausada = false;
    cancelarAnimacaoAtual = false;

    $('#btnIniciar').hide();
    $('#controlosAnimacao').css('display', 'grid');
    $('#btnPausar').text('⏸️ Pausar').css('background-color', '#f59e0b');

    const tamanhoBus = parseInt($('#selectTamanhoCarro').val(), 10) || 52;
    if (elBusInner) {
        elBusInner.style.width = `${tamanhoBus}px`;
        elBusInner.style.height = `${tamanhoBus}px`;
    }
    if (elBus3D) {
        elBus3D.style.display = 'flex';
    }

    const line = turf.lineString(pontosTotaisAnimacao);
    const distanceKm = turf.length(line, { units: 'kilometers' });
    const linhaIdaObj = turf.lineString(pontosRotaIda);
    const distanciaIdaMax = turf.length(linhaIdaObj, { units: 'kilometers' });
    const todosOsPontosDestaque = [...dadosPontosIda, ...dadosPontosVolta].filter(p => (p.dica && p.dica.trim() !== '') || (p.foto && p.foto !== ''));

    const duracaoSegundos = parseInt($('#selectTempoViagem').val(), 10) || 30;
    const fps = 30;
    const totalFrames = Math.max(1, duracaoSegundos * fps);
    let zoomSuavizado = CONFIG_ZOOM_AUTO.zoomBase;
    let pitchSuavizado = CONFIG_ZOOM_AUTO.pitchBase;

    const featuresDestaque = todosOsPontosDestaque.map(ponto => ({
        ponto,
        feature: turf.point([ponto.lng, ponto.lat])
    }));
    const pontosJaPausadosAoVivo = new Set();
    for (let i = 0; i < totalFrames; i++) {
        if (cancelarAnimacaoAtual || erroNoEncoder) break;

        while (animacaoPausada && !cancelarAnimacaoAtual) {
            await new Promise(r => setTimeout(r, 100));
        }
        if (cancelarAnimacaoAtual) break;

        const progresso = totalFrames > 1 ? i / (totalFrames - 1) : 1;
        const currentDist = distanceKm * progresso;
        const ptCurrent = turf.along(line, currentDist, { units: 'kilometers' });
        const coordCurrent = ptCurrent.geometry.coordinates;

        const nextDist = Math.min(distanceKm * (progresso + (1 / Math.max(1, totalFrames))), distanceKm);
        const lookAheadDist = Math.min(currentDist + 0.06, distanceKm);
        const ptNext = turf.along(line, nextDist, { units: 'kilometers' });
        const ptLookAhead = turf.along(line, lookAheadDist, { units: 'kilometers' });

        const bearing = turf.bearing(ptCurrent, ptNext);
        const bearingFuturo = turf.bearing(ptNext, ptLookAhead);

        const distAtualIda = Math.min(currentDist, distanciaIdaMax);
        if (distAtualIda > 0) {
            const subIda = turf.lineSliceAlong(line, 0, distAtualIda, { units: 'kilometers' });
            if (subIda && subIda.geometry.coordinates.length > 1) {
                atualizarLinhaMapbox('linha-progresso-ida', subIda.geometry.coordinates, '#0056b3', false, 6);
            }
        }
        if (pontosRotaVolta.length > 0 && currentDist > distanciaIdaMax) {
            const subVolta = turf.lineSliceAlong(line, distanciaIdaMax, currentDist, { units: 'kilometers' });
            if (subVolta && subVolta.geometry.coordinates.length > 1) {
                atualizarLinhaMapbox('linha-progresso-volta', subVolta.geometry.coordinates, '#e65100', false, 6);
            }
        }

        let menorDistDestaque = 999;
        let pontoDestaqueAtivo = null;
        for (const item of featuresDestaque) {
            const d = turf.distance(ptCurrent, item.feature, { units: 'kilometers' });
            if (d < menorDistDestaque) menorDistDestaque = d;
            if (d <= 0.055) pontoDestaqueAtivo = item.ponto;
        }

        const camAlvo = calcularCameraCinematografica(coordCurrent, bearing, bearingFuturo, menorDistDestaque, {
            distanciaTotalKm: distanceKm
        });
        zoomSuavizado += (camAlvo.zoom - zoomSuavizado) * CONFIG_ZOOM_AUTO.suavizacao;
        pitchSuavizado += (camAlvo.pitch - pitchSuavizado) * CONFIG_ZOOM_AUTO.suavizacao;

        map.jumpTo({
            center: coordCurrent,
            bearing: bearing,
            zoom: zoomSuavizado,
            pitch: pitchSuavizado
        });

        if (marcadorAutocarro3D) {
            marcadorAutocarro3D.setLngLat(coordCurrent);
            marcadorAutocarro3D.setRotationAlignment('viewport');
        }
        atualizarRotacaoBusVisual(OFFSET_ANGULO_BUS);

        if (pontoDestaqueAtivo && (pontoDestaqueAtivo.dica || pontoDestaqueAtivo.foto)) {
            atualizarBalaoSobreAutocarro(coordCurrent, pontoDestaqueAtivo, tamanhoBus);

            if (!pontosJaPausadosAoVivo.has(pontoDestaqueAtivo)) {
                pontosJaPausadosAoVivo.add(pontoDestaqueAtivo);
                const pausaMs = 1500;
                const inicioPausa = performance.now();
                while (performance.now() - inicioPausa < pausaMs && !cancelarAnimacaoAtual) {
                    while (animacaoPausada && !cancelarAnimacaoAtual) {
                        await new Promise(r => setTimeout(r, 100));
                    }
                    await new Promise(r => requestAnimationFrame(r));
                }
            }
        } else {
            removerBalaoSobreAutocarro();
        }

        await new Promise(r => requestAnimationFrame(r));
    }

    animacaoAtiva = false;
    animacaoPausada = false;
    $('#controlosAnimacao').hide();
    $('#btnIniciar').show();
    removerBalaoSobreAutocarro();
    if (elBus3D) elBus3D.style.display = 'none';
});

$(document).on('click', '#btnPausar', function(e) {
    e.preventDefault();
    if (!animacaoAtiva) return;
    animacaoPausada = !animacaoPausada;
    if (animacaoPausada) {
        $(this).text('▶ Retomar').css('background-color', '#16a34a');
    } else {
        $(this).text('⏸️ Pausar').css('background-color', '#f59e0b');
    }
});

$(document).on('click', '#btnParar', function(e) {
    e.preventDefault();
    cancelarAnimacaoAtual = true;
    animacaoPausada = false;
});

$(document).on('click', '#btnExportarVideo', async function(e) {
    e.preventDefault();
    e.stopImmediatePropagation();

    if (animacaoAtiva || exportandoVideo) {
        return;
    }

    let pontosRotaIda = coordenadasReaisIda.length > 0 ? [...coordenadasReaisIda] : (pontosIda.length >= 2 ? [...pontosIda] : []);
    if (pontosRotaIda.length < 2) {
        return;
    }
    let pontosRotaVolta = coordenadasReaisVolta.length > 0 ? [...coordenadasReaisVolta] : (pontosVolta.length >= 2 ? [...pontosVolta] : []);
    let pontosTotaisAnimacao = [...pontosRotaIda, ...pontosRotaVolta];

    const mapCanvas = map ? map.getCanvas() : null;
    if (!mapCanvas) {
        return;
    }

    const imgBus = new Image();
    imgBus.src = 'autocarro-alpha-3d.png';
    await new Promise((resolve) => {
        imgBus.onload = resolve;
        imgBus.onerror = resolve;
    });

    const todosOsPontosDestaque = [...dadosPontosIda, ...dadosPontosVolta].filter(p => (p.dica && p.dica.trim() !== '') || (p.foto && p.foto !== ''));
    const cacheImagensPontos = new Map();

    for (const pt of todosOsPontosDestaque) {
        if (pt.foto) {
            const imgObj = new Image();
            imgObj.src = pt.foto;
            await new Promise((res) => { imgObj.onload = res; imgObj.onerror = res; });
            cacheImagensPontos.set(pt, imgObj);
        }
    }

    exportandoVideo = true;
    cancelarAnimacaoAtual = false;
    erroNoEncoder = false;

    $('#overlayExportacaoVideo').remove();
    $('body').append(`
        <div id="overlayExportacaoVideo" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(15, 23, 42, 0.82); display: flex; flex-direction: column; justify-content: center; align-items: center; z-index: 999999; color: white; font-family: sans-serif;">
            <div style="background: #ffffff; color: #1e293b; padding: 28px 36px; border-radius: 12px; width: 380px; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,0.4); border-top: 5px solid #dc2626;">
                <h3 style="margin: 0 0 8px 0; font-size: 18px; color: #dc2626;">🎬 A Renderizar Vídeo MP4...</h3>
                <p style="font-size: 13px; color: #64748b; margin: 0 0 18px 0;">A gerar vídeo HD compatível com WhatsApp.</p>
                <div style="width: 100%; height: 12px; background: #e2e8f0; border-radius: 6px; overflow: hidden; margin-bottom: 10px;">
                    <div id="barraProgressoVideo" style="width: 0%; height: 100%; background: linear-gradient(90deg, #dc2626, #f59e0b); transition: width 0.1s;"></div>
                </div>
                <span id="textoProgressoVideo" style="font-size: 13px; font-weight: bold; color: #334155;">0% concluído</span>
                <div style="margin-top: 18px;">
                    <button type="button" id="btnCancelarExportacao" style="padding: 6px 14px; background: #ef4444; color: white; border: none; border-radius: 5px; cursor: pointer; font-size: 12px; font-weight: bold;">Cancelar Renderização</button>
                </div>
            </div>
        </div>
    `);

    $('#btnCancelarExportacao').on('click', function() {
        cancelarAnimacaoAtual = true;
    });

    dadosPontosIda.forEach(d => { if (d.marker) d.marker.getElement().style.display = 'none'; });
    dadosPontosVolta.forEach(d => { if (d.marker) d.marker.getElement().style.display = 'none'; });
    if (elBus3D) elBus3D.style.display = 'none';

    if (map.getLayer('linha-progresso-ida')) { map.removeLayer('linha-progresso-ida'); map.removeSource('linha-progresso-ida'); }
    if (map.getLayer('linha-progresso-volta')) { map.removeLayer('linha-progresso-volta'); map.removeSource('linha-progresso-volta'); }

    const videoWidth = 1280;
    const videoHeight = 720;
    const compositorCanvas = document.createElement('canvas');
    compositorCanvas.width = videoWidth;
    compositorCanvas.height = videoHeight;
    const ctx = compositorCanvas.getContext('2d', { alpha: false });

    const fps = 30;
    usarMp4Nativo = (typeof Mp4Muxer !== 'undefined' && typeof VideoEncoder !== 'undefined');
    let muxer = null;
    let videoEncoder = null;
    let blobFinal = null;

    try {
        if (usarMp4Nativo) {
            try {
                muxer = new Mp4Muxer.Muxer({
                    target: new Mp4Muxer.ArrayBufferTarget(),
                    video: {
                        codec: 'avc',
                        width: videoWidth,
                        height: videoHeight
                    },
                    fastStart: 'in-memory'
                });

                videoEncoder = new VideoEncoder({
                    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
                    error: (err) => {
                        console.error('Erro no VideoEncoder:', err);
                        erroNoEncoder = true;
                    }
                });

                videoEncoder.configure({
                    codec: 'avc1.4d002a',
                    width: videoWidth,
                    height: videoHeight,
                    bitrate: 3_500_000,
                    framerate: fps
                });
            } catch (err) {
                console.warn('Falha ao iniciar MP4 nativo:', err);
                usarMp4Nativo = false;
            }
        }

        const line = turf.lineString(pontosTotaisAnimacao);
        const distanceKm = turf.length(line, { units: 'kilometers' });
        const linhaIdaObj = turf.lineString(pontosRotaIda);
        const distanciaIdaMax = turf.length(linhaIdaObj, { units: 'kilometers' });

        const duracaoSegundos = parseInt($('#selectTempoViagem').val(), 10) || 30;
        const totalFrames = Math.max(1, duracaoSegundos * fps);
        const tamanhoBusConfig = parseInt($('#selectTamanhoCarro').val(), 10) || 52;
        const framesPausaPorDica = Math.max(1, Math.round(1.5 * fps));

        let zoomSuavizado = CONFIG_ZOOM_AUTO.zoomBase;
        let pitchSuavizado = CONFIG_ZOOM_AUTO.pitchBase;
        let frameVideoIndex = 0;

        const scaleX = videoWidth / Math.max(1, map.getContainer().clientWidth);
        const scaleY = videoHeight / Math.max(1, map.getContainer().clientHeight);
        const busSize = tamanhoBusConfig * Math.min(scaleX, scaleY);

        const RAIO_ATIVACAO_KM = 0.02;

        const featuresDestaque = todosOsPontosDestaque.map(ponto => ({
            ponto,
            feature: turf.point([ponto.lng, ponto.lat])
        }));
        const pontosJaPausadosVideo = new Set();

        for (let i = 0; i < totalFrames; i++) {
            if (cancelarAnimacaoAtual || erroNoEncoder) break;

            const progresso = totalFrames > 1 ? i / (totalFrames - 1) : 1;
            const currentDist = distanceKm * progresso;
            const ptCurrent = turf.along(line, currentDist, { units: 'kilometers' });
            const coordCurrent = ptCurrent.geometry.coordinates;

            const nextDist = Math.min(distanceKm * (progresso + (1 / Math.max(1, totalFrames))), distanceKm);
            const lookAheadDist = Math.min(currentDist + 0.06, distanceKm);
            const ptNext = turf.along(line, nextDist, { units: 'kilometers' });
            const ptLookAhead = turf.along(line, lookAheadDist, { units: 'kilometers' });

            const bearing = turf.bearing(ptCurrent, ptNext);
            const bearingFuturo = turf.bearing(ptNext, ptLookAhead);

            const distAtualIda = Math.min(currentDist, distanciaIdaMax);
            if (distAtualIda > 0) {
                const subIda = turf.lineSliceAlong(line, 0, distAtualIda, { units: 'kilometers' });
                if (subIda && subIda.geometry.coordinates.length > 1) {
                    atualizarLinhaMapbox('linha-progresso-ida', subIda.geometry.coordinates, '#0056b3', false, 6);
                }
            }
            if (pontosRotaVolta.length > 0 && currentDist > distanciaIdaMax) {
                const subVolta = turf.lineSliceAlong(line, distanciaIdaMax, currentDist, { units: 'kilometers' });
                if (subVolta && subVolta.geometry.coordinates.length > 1) {
                    atualizarLinhaMapbox('linha-progresso-volta', subVolta.geometry.coordinates, '#e65100', false, 6);
                }
            }

            let menorDistDestaque = 999;
            let pontoDestaqueProximo = null;
            for (const item of featuresDestaque) {
                const d = turf.distance(ptCurrent, item.feature, { units: 'kilometers' });
                if (d < menorDistDestaque) menorDistDestaque = d;
                if (d <= RAIO_ATIVACAO_KM && (!pontoDestaqueProximo || d < pontoDestaqueProximo.distKm)) {
                    pontoDestaqueProximo = { ponto: item.ponto, distKm: d };
                }
            }

            const camAlvo = calcularCameraCinematografica(coordCurrent, bearing, bearingFuturo, menorDistDestaque, {
                distanciaTotalKm: distanceKm
            });
            zoomSuavizado += (camAlvo.zoom - zoomSuavizado) * CONFIG_ZOOM_AUTO.suavizacao;
            pitchSuavizado += (camAlvo.pitch - pitchSuavizado) * CONFIG_ZOOM_AUTO.suavizacao;

            map.jumpTo({
                center: coordCurrent,
                bearing: bearing,
                zoom: zoomSuavizado,
                pitch: pitchSuavizado
            });

            await new Promise(r => requestAnimationFrame(r));

            const pontoCandidato = pontoDestaqueProximo ? pontoDestaqueProximo.ponto : null;
            const trechoAtual = currentDist <= distanciaIdaMax ? 'ida' : 'volta';
            const chavePonto = pontoCandidato ? obterChavePonto(pontoCandidato, trechoAtual) : null;
            const deveMostrarDica = Boolean(pontoCandidato && chavePonto && !pontosJaPausadosVideo.has(chavePonto));
            const pontoDestaqueAtivo = deveMostrarDica ? pontoCandidato : null;

            ctx.fillStyle = '#e5e7eb';
            ctx.fillRect(0, 0, videoWidth, videoHeight);
            ctx.drawImage(mapCanvas, 0, 0, videoWidth, videoHeight);

            if (Array.isArray(bloqueiosRua) && bloqueiosRua.length > 0) {
                const iconesVideo = { cone: '🚧', x: '✖️', barreira: '⛔' };
                bloqueiosRua.forEach(b => {
                    const ptTela = map.project([b.lng, b.lat]);
                    const bx = ptTela.x * scaleX;
                    const by = ptTela.y * scaleY;

                    ctx.save();
                    ctx.beginPath();
                    ctx.arc(bx, by, 18, 0, Math.PI * 2);
                    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
                    ctx.fill();
                    ctx.lineWidth = 3;
                    ctx.strokeStyle = '#dc2626';
                    ctx.stroke();

                    ctx.font = 'bold 18px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillStyle = '#ffffff';
                    ctx.fillText(iconesVideo[b.tipo] || '🚧', bx, by + 1);
                    ctx.restore();
                });
            }

            const pixelPos = map.project(coordCurrent);
            const busX = pixelPos.x * scaleX;
            const busY = pixelPos.y * scaleY;
            const anguloRad = ((OFFSET_ANGULO_BUS) * Math.PI) / 180;

            ctx.save();
            ctx.translate(busX, busY);
            ctx.rotate(anguloRad);

            ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
            ctx.shadowBlur = 8;
            ctx.shadowOffsetY = 6;

            if (imgBus.complete && imgBus.naturalWidth > 0) {
                ctx.drawImage(imgBus, -busSize / 2, -busSize / 2, busSize, busSize);
            }
            ctx.restore();

            if (pontoDestaqueAtivo) {
                const imgFotoObj = cacheImagensPontos.get(pontoDestaqueAtivo) || null;
                desenharBalaoSobreBusNoCanvas(ctx, videoWidth, videoHeight, pontoDestaqueAtivo, imgFotoObj, busSize);
            }

            desenharMarcaAguaAlpha(ctx, videoWidth, videoHeight);

            if (usarMp4Nativo && videoEncoder && videoEncoder.state === 'configured') {
                const emitirFrameNoEncoder = async () => {
                    while (videoEncoder.encodeQueueSize > 4 && !cancelarAnimacaoAtual && !erroNoEncoder) {
                        await new Promise(r => setTimeout(r, 15));
                    }
                    if (cancelarAnimacaoAtual || erroNoEncoder) return;

                    const timestampMicros = Math.round((frameVideoIndex / fps) * 1_000_000);
                    const durationMicros = Math.round((1 / fps) * 1_000_000);
                    const frame = new VideoFrame(compositorCanvas, {
                        timestamp: timestampMicros,
                        duration: durationMicros
                    });
                    videoEncoder.encode(frame, { keyFrame: frameVideoIndex % 30 === 0 });
                    frame.close();
                    frameVideoIndex++;
                };

                await emitirFrameNoEncoder();

                if (pontoDestaqueAtivo && chavePonto) {
                    pontosJaPausadosVideo.add(chavePonto);
                    for (let p = 0; p < framesPausaPorDica; p++) {
                        if (cancelarAnimacaoAtual || erroNoEncoder) break;
                        await emitirFrameNoEncoder();
                    }
                }

                if (i % 15 === 0) {
                    await new Promise(r => setTimeout(r, 5));
                }
            }

            const pct = Math.round(((i + 1) / totalFrames) * 100);
            $('#barraProgressoVideo').css('width', `${pct}%`);
            $('#textoProgressoVideo').text(`${pct}% concluído (${i + 1}/${totalFrames} frames)`);
        }

        if (usarMp4Nativo && !erroNoEncoder && videoEncoder) {
            await videoEncoder.flush();
            muxer.finalize();
            const { buffer } = muxer.target;
            blobFinal = new Blob([buffer], { type: 'video/mp4' });
        }

        if (!cancelarAnimacaoAtual && blobFinal && blobFinal.size > 1000) {
            const url = URL.createObjectURL(blobFinal);
            const a = document.createElement('a');
            a.href = url;
            a.download = `AlphaTravel_Viagem3D_${Date.now()}.mp4`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
        }
    } catch (err) {
        console.error('Erro ao exportar vídeo MP4:', err);
    } finally {
        $('#overlayExportacaoVideo').remove();
        exportandoVideo = false;
        removerBalaoSobreAutocarro();
        dadosPontosIda.forEach(d => { if (d.marker) d.marker.getElement().style.display = 'block'; });
        dadosPontosVolta.forEach(d => { if (d.marker) d.marker.getElement().style.display = 'block'; });
        if (elBus3D) elBus3D.style.display = 'none';
        if (map) {
            map.flyTo({ center: [-43.1729, -22.9068], zoom: 14, pitch: 45, bearing: 0, duration: 800 });
        }
    }
});

// ==========================================
// INICIALIZAÇÃO DO MAPBOX & EVENTOS PRINCIPAIS
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    instalarProtecaoTelaERascunho();

    if (!document.getElementById('estilo-veiculo-3d-dinamico')) {
        const styleTag = document.createElement('style');
        styleTag.id = 'estilo-veiculo-3d-dinamico';
        styleTag.innerHTML = `
            .veiculo-3d-travelboast-wrapper {
                pointer-events: none;
                z-index: 100;
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .veiculo-3d-travelboast {
                width: 56px;
                height: 56px;
                background-image: url('autocarro-alpha-3d.png');
                background-size: contain;
                background-repeat: no-repeat;
                background-position: center;
                filter: drop-shadow(0px 8px 6px rgba(0, 0, 0, 0.45));
                transform-origin: center center;
                pointer-events: none;
                will-change: transform;
            }
        `;
        document.head.appendChild(styleTag);
    }

    if (!document.getElementById('estilo-balao-alphatravel')) {
        const styleBalao = document.createElement('style');
        styleBalao.id = 'estilo-balao-alphatravel';
        styleBalao.innerHTML = `
            .balao-sobre-autocarro .mapboxgl-popup-content {
                background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
                color: #f8fafc;
                border: 2px solid #f59e0b;
                border-top: 4px solid #dc2626;
                border-radius: 14px;
                padding: 10px 12px;
                box-shadow: 0 14px 30px rgba(15, 23, 42, 0.45);
                max-width: 260px;
                font-family: 'Segoe UI', system-ui, sans-serif;
                animation: popBalaoBus 0.22s ease-out;
            }
            .balao-sobre-autocarro .mapboxgl-popup-tip {
                border-top-color: #f59e0b !important;
            }
            @keyframes popBalaoBus {
                from { opacity: 0; transform: translateY(6px) scale(0.95); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }
        `;
        document.head.appendChild(styleBalao);
    }

    atualizarEstadoAutenticacao();

    map = new mapboxgl.Map({
        container: 'map',
        style: 'mapbox://styles/mapbox/streets-v12',
        center: [-43.1729, -22.9068],
        zoom: 14,
        pitch: 45,
        bearing: 0,
        antialias: true,
        preserveDrawingBuffer: true
    });

    map.on('load', function() {
        const layers = map.getStyle().layers;
        const labelLayerId = layers.find(
            (layer) => layer.type === 'symbol' && layer.layout['text-field']
        ) ? layers.find((layer) => layer.type === 'symbol' && layer.layout['text-field']).id : undefined;

        map.addLayer(
            {
                'id': 'add-3d-buildings',
                'source': 'composite',
                'source-layer': 'building',
                'filter': ['==', 'extrude', 'true'],
                'type': 'fill-extrusion',
                'minzoom': 14,
                'paint': {
                    'fill-extrusion-color': '#aaa',
                    'fill-extrusion-height': [
                        'interpolate',
                        ['linear'],
                        ['zoom'],
                        14, 0,
                        14.05, ['coalesce', ['get', 'height'], 0]
                    ],
                    'fill-extrusion-base': [
                        'interpolate',
                        ['linear'],
                        ['zoom'],
                        14, 0,
                        14.05, ['coalesce', ['get', 'min_height'], 0]
                    ],
                    'fill-extrusion-opacity': 0.7
                }
            },
            labelLayerId
        );

        elBus3D = document.createElement('div');
        elBus3D.className = 'veiculo-3d-travelboast-wrapper';
        elBus3D.style.display = 'none';

        elBusInner = document.createElement('div');
        elBusInner.className = 'veiculo-3d-travelboast';
        elBus3D.appendChild(elBusInner);

        marcadorAutocarro3D = new mapboxgl.Marker({
            element: elBus3D,
            anchor: 'center',
            rotationAlignment: 'map',
            pitchAlignment: 'map'
        }).setLngLat([-43.1729, -22.9068]).addTo(map);

        setTimeout(() => { if (map) map.resize(); }, 200);
    });

    map.on('click', async function(e) {
        if (animacaoAtiva || exportandoVideo) return;
        const lng = e.lngLat.lng;
        const lat = e.lngLat.lat;

        if (modoInserirBloqueio) {
            const motivo = ($('#txtMotivoBloqueio').val() || 'Rua fechada').trim();
            adicionarBloqueioNoMapa(lng, lat, tipoBloqueioAtual, motivo);
            return;
        }

        if (modoInserirEntre) {
            const coordsAlvo = modoDesenho === 'ida' ? pontosIda : pontosVolta;
            if (coordsAlvo.length < 2) {
                return;
            }

            const indice = encontrarIndiceInsercaoEntrePontos(coordsAlvo, lng, lat);
            await reconstruirRotaComInsercao(modoDesenho, indice, lng, lat);

            modoInserirEntre = false;
            $('#btnInserirEntre').text('➕ Inserir Entre').css({ 'background-color': '', 'color': '', 'border-color': '' });
            if (map && map.getCanvas()) map.getCanvas().style.cursor = '';
            return;
        }

        if (modoDesenho === 'ida') {
            const isPrimeiro = pontosIda.length === 0;
            pontosIda.push([lng, lat]);
            const dadosPonto = criarMarcadorPonto(lng, lat, 'ida', isPrimeiro);
            dadosPontosIda.push(dadosPonto);

            if (pontosIda.length > 1) {
                coordenadasReaisIda = await calcularRotaNasRuas(pontosIda);
                if (coordenadasReaisIda) {
                    atualizarLinhaMapbox('linha-ida', coordenadasReaisIda, '#b0d0ff', true, 4);
                }
            }
        } else {
            const isPrimeiro = pontosVolta.length === 0;
            pontosVolta.push([lng, lat]);
            const dadosPonto = criarMarcadorPonto(lng, lat, 'volta', isPrimeiro);
            dadosPontosVolta.push(dadosPonto);

            if (pontosVolta.length > 1) {
                coordenadasReaisVolta = await calcularRotaNasRuas(pontosVolta);
                if (coordenadasReaisVolta) {
                    atualizarLinhaMapbox('linha-volta', coordenadasReaisVolta, '#ffe0b2', true, 4);
                }
            }
        }
        marcarAlteracaoPendente();
        salvarRascunhoLocal();
    });
});

function encontrarIndiceInsercaoEntrePontos(listaCoords, lng, lat) {
    if (!Array.isArray(listaCoords) || listaCoords.length < 2) {
        return Array.isArray(listaCoords) ? listaCoords.length : 0;
    }

    const ptClique = turf.point([lng, lat]);
    let melhorIndice = listaCoords.length;
    let menorDistanciaKm = Infinity;

    for (let i = 0; i < listaCoords.length - 1; i++) {
        const segmento = turf.lineString([listaCoords[i], listaCoords[i + 1]]);
        const pontoMaisProximo = turf.nearestPointOnLine(segmento, ptClique, { units: 'kilometers' });
        const distKm = pontoMaisProximo?.properties?.dist ?? Infinity;

        if (distKm < menorDistanciaKm) {
            menorDistanciaKm = distKm;
            melhorIndice = i + 1;
        }
    }

    return melhorIndice;
}

async function reconstruirRotaComInsercao(tipo, indiceInsercao, lng, lat) {
    const isIda = tipo === 'ida';
    const coordsArr = isIda ? pontosIda : pontosVolta;
    const dadosArr = isIda ? dadosPontosIda : dadosPontosVolta;

    const metadadosAtuais = dadosArr.map(d => ({
        lng: d.lng,
        lat: d.lat,
        dica: d.dica || '',
        foto: d.foto || ''
    }));

    const idxSeguro = Math.max(0, Math.min(indiceInsercao, coordsArr.length));
    coordsArr.splice(idxSeguro, 0, [lng, lat]);
    metadadosAtuais.splice(idxSeguro, 0, { lng, lat, dica: '', foto: '' });

    dadosArr.forEach(d => {
        if (d.marker) {
            try { d.marker.remove(); } catch (_) {}
        }
    });

    const novosDados = [];
    for (let i = 0; i < coordsArr.length; i++) {
        const meta = metadadosAtuais[i];
        coordsArr[i] = [meta.lng, meta.lat];
        const novoPonto = criarMarcadorPonto(meta.lng, meta.lat, tipo, i === 0);
        novoPonto.dica = meta.dica || '';
        novoPonto.foto = meta.foto || '';

        if (novoPonto.dica !== '' || novoPonto.foto !== '') {
            novoPonto.marker.getElement().style.border = '2px solid #ffeb3b';
            novoPonto.marker.getElement().style.boxShadow = '0 0 8px #ffeb3b';
        }
        novosDados.push(novoPonto);
    }

    if (isIda) {
        dadosPontosIda = novosDados;
        if (pontosIda.length > 1) {
            coordenadasReaisIda = await calcularRotaNasRuas(pontosIda);
            if (coordenadasReaisIda) {
                atualizarLinhaMapbox('linha-ida', coordenadasReaisIda, '#b0d0ff', true, 4);
            }
        }
    } else {
        dadosPontosVolta = novosDados;
        if (pontosVolta.length > 1) {
            coordenadasReaisVolta = await calcularRotaNasRuas(pontosVolta);
            if (coordenadasReaisVolta) {
                atualizarLinhaMapbox('linha-volta', coordenadasReaisVolta, '#ffe0b2', true, 4);
            }
        }
    }

    marcarAlteracaoPendente();
    salvarRascunhoLocal();
}

function obterChavePonto(ponto, trechoAtual = 'geral') {
    const idBase = ponto?.id ?? `${Number(ponto?.lng).toFixed(6)}_${Number(ponto?.lat).toFixed(6)}`;
    return `${trechoAtual}:${idBase}`;
}

function criarElementoBloqueio(tipo, motivo = 'Rua fechada') {
    const el = document.createElement('div');
    el.className = 'marcador-bloqueio-rua';
    el.title = `${motivo} (clique para remover)`;
    el.style.cssText = `
        width: 32px;
        height: 32px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 16px;
        font-weight: bold;
        background: rgba(15, 23, 42, 0.92);
        border: 2px solid #dc2626;
        box-shadow: 0 3px 10px rgba(0, 0, 0, 0.45);
        cursor: pointer;
        user-select: none;
    `;

    const icones = {
        cone: '🚧',
        x: '✖️',
        barreira: '⛔'
    };
    el.textContent = icones[tipo] || '🚧';
    return el;
}

function adicionarBloqueioNoMapa(lng, lat, tipo = 'cone', motivo = 'Rua fechada') {
    if (!map || typeof mapboxgl === 'undefined') return;

    const id = `bloq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const motivoLimpo = (motivo || 'Rua fechada').trim() || 'Rua fechada';
    const el = criarElementoBloqueio(tipo, motivoLimpo);

    const marker = new mapboxgl.Marker({ element: el })
        .setLngLat([Number(lng), Number(lat)])
        .addTo(map);

    el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        marker.remove();
        bloqueiosRua = bloqueiosRua.filter(item => item.id !== id);
        marcarAlteracaoPendente();
        if (typeof salvarRascunhoLocal === 'function') salvarRascunhoLocal();
    });

    bloqueiosRua.push({
        id,
        lng: Number(lng),
        lat: Number(lat),
        tipo,
        motivo: motivoLimpo,
        marker
    });

    marcarAlteracaoPendente();
    if (typeof salvarRascunhoLocal === 'function') salvarRascunhoLocal();
}

function limparBloqueiosDoMapa() {
    if (!Array.isArray(bloqueiosRua)) {
        bloqueiosRua = [];
        return;
    }
    bloqueiosRua.forEach(b => {
        if (b.marker) {
            try { b.marker.remove(); } catch (_) {}
        }
    });
    bloqueiosRua = [];
}

function serializarBloqueiosJson() {
    if (!Array.isArray(bloqueiosRua)) return '[]';
    return JSON.stringify(
        bloqueiosRua.map(b => ({
            id: b.id,
            lng: Number(b.lng),
            lat: Number(b.lat),
            tipo: b.tipo || 'cone',
            motivo: b.motivo || 'Rua fechada'
        }))
    );
}

function obterBloqueiosJson() {
    return serializarBloqueiosJson();
}

function carregarBloqueiosNaRota(bloqueiosJsonOuArray) {
    if (typeof limparBloqueiosDoMapa === 'function') {
        limparBloqueiosDoMapa();
    }
    const lista = typeof parsePontosSeguros === 'function'
        ? parsePontosSeguros(bloqueiosJsonOuArray)
        : (Array.isArray(bloqueiosJsonOuArray) ? bloqueiosJsonOuArray : []);

    lista.forEach(item => {
        const lng = Number(item?.lng);
        const lat = Number(item?.lat);
        if (item && Number.isFinite(lng) && Number.isFinite(lat)) {
            adicionarBloqueioNoMapa(
                lng,
                lat,
                item.tipo || 'cone',
                item.motivo || 'Rua fechada'
            );
        }
    });
}

$(document).on('click', '.btn-tipo-bloqueio', function() {
    tipoBloqueioAtual = $(this).data('tipo') || 'cone';
    $('.btn-tipo-bloqueio').css({
        border: '1px solid #cbd5e1',
        background: '#fff'
    });
    $(this).css({
        border: '2px solid #dc2626',
        background: '#fef2f2'
    });
});

$(document).on('click', '#btnModoBloqueio', function() {
    modoInserirBloqueio = !modoInserirBloqueio;
    if (modoInserirBloqueio) {
        if (typeof modoInserirEntre !== 'undefined') modoInserirEntre = false;
        $(this).text('✓ Clique no Mapa...').css({
            background: '#dc2626',
            color: '#ffffff'
        });
        if (map && map.getCanvas()) map.getCanvas().style.cursor = 'crosshair';
    } else {
        $(this).text('+ Marcar Bloqueio').css({
            background: '#f59e0b',
            color: '#0f172a'
        });
        if (map && map.getCanvas()) map.getCanvas().style.cursor = '';
    }
});

$(document).on('click', '#btnLimparBloqueios', function() {
    if (!bloqueiosRua.length) return;
    limparBloqueiosDoMapa();
    marcarAlteracaoPendente();
    if (typeof salvarRascunhoLocal === 'function') salvarRascunhoLocal();
});

function montarPayloadRota(nomeRota, id = null) {
    const payload = {
        nomeRota,
        pontosIdaJson: JSON.stringify((dadosPontosIda || []).map(p => ({
            lng: p.lng,
            lat: p.lat,
            dica: p.dica || '',
            foto: p.foto || ''
        }))),
        pontosVoltaJson: JSON.stringify((dadosPontosVolta || []).map(p => ({
            lng: p.lng,
            lat: p.lat,
            dica: p.dica || '',
            foto: p.foto || ''
        }))),
        bloqueiosJson: obterBloqueiosJson()
    };

    if (id !== null && id !== undefined) {
        payload.id = id;
    }

    return payload;
}

async function enviarNovaRota() {
    if (!obterTokenValido()) {
        fazerLogout();
        return;
    }
    if (!Array.isArray(pontosIda) || pontosIda.length < 2) {
        return;
    }

    const nomeRota = ($('#txtNomeRota').val() || '').trim() || 'Rota AlphaTravel';
    const dadosRota = montarPayloadRota(nomeRota);

    try {
        const response = await fetchAutenticado('/api/routes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dadosRota)
        });

        const data = await response.json().catch(() => ({}));
        if (response.ok) {
            const novoId = data.id ?? data.Id;
            if (novoId) {
                rotaEmEdicaoId = novoId;
                $('#btnAtualizarRota').css('display', 'inline-block').show();
            }
            limparAlteracaoPendente();
            salvarRascunhoLocal();
            $('#modalSalvar').hide();
        } else {
            console.error('Erro POST /api/routes:', response.status, data);
        }
    } catch (error) {
        console.error('Falha de rede POST /api/routes:', error);
    }
}

$(document).on('click', '#btnAbrirSalvar', function(e) {
    e.preventDefault();
    if (!obterTokenValido()) {
        fazerLogout();
        return;
    }
    if (!Array.isArray(pontosIda) || pontosIda.length < 2) {
        return;
    }
    if ($('#modalSalvar').length) {
        $('#modalSalvar').css('display', 'flex');
    } else {
        enviarNovaRota();
    }
});

$(document).on('click', '#btnSalvarConta, #btnConfirmarSalvar', async function(e) {
    e.preventDefault();
    await enviarNovaRota();
});

$(document).on('click', '#btnFecharModalSalvar', function(e) {
    e.preventDefault();
    $('#modalSalvar').hide();
});

$(document).on('click', '#btnAtualizarRota', async function(e) {
    e.preventDefault();
    if (!obterTokenValido()) {
        fazerLogout();
        return;
    }
    if (!rotaEmEdicaoId || !Array.isArray(pontosIda) || pontosIda.length < 2) {
        return;
    }

    const nomeAtualizado = ($('#txtNomeRota').val() || '').trim() || 'Rota AlphaTravel';
    const payloadAtualizacao = montarPayloadRota(nomeAtualizado, rotaEmEdicaoId);

    try {
        const response = await fetchAutenticado(`/api/routes/${rotaEmEdicaoId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payloadAtualizacao)
        });

        if (response.ok) {
            limparAlteracaoPendente();
            if (typeof salvarRascunhoLocal === 'function') {
                salvarRascunhoLocal();
            }
        } else {
            const errData = await response.json().catch(() => ({}));
            console.error('Erro PUT rota:', errData.message || 'Erro ao atualizar rota');
        }
    } catch (error) {
        console.error('Erro PUT rota:', error);
    }
});

$(document).ready(function() {
    atualizarEstadoAutenticacao();

    $(document).on('click', '#btnSairConta', function () {
        fazerLogout();
    });

    $(document).on('click', '#btnAbrirLoginModal', function () {
        document.body.classList.add('bloqueado-auth');
        $('#telaLogin').removeClass('oculto').css('display', 'flex');
        $('#txtLoginUser').trigger('focus');
    });

    $(document).on('click', '#linkAlternarTelaLogin', function (e) {
        e.preventDefault();
        esconderErroTelaLogin();
        modoRegistoTela = !modoRegistoTela;

        $('#subtituloTelaLogin').text(
            modoRegistoTela
                ? 'Crie uma nova conta para guardar as suas rotas'
                : 'Inicie sessão para aceder ao planeador de rotas'
        );
        $('#btnSubmitTelaLogin').text(modoRegistoTela ? 'Registar' : 'Entrar');
        $('#linkAlternarTelaLogin').text(
            modoRegistoTela ? 'Já tem conta? Inicie sessão aqui' : 'Não tem conta? Registe-se aqui'
        );
    });

    $(document).on('submit', '#formLoginIndependente', async function (e) {
        e.preventDefault();
        esconderErroTelaLogin();

        const username = $('#txtLoginUser').val().trim();
        const password = $('#txtLoginPass').val();

        if (!username || !password) {
            mostrarErroTelaLogin('Preencha o utilizador e a palavra-passe.');
            return;
        }

        const btn = $('#btnSubmitTelaLogin');
        const textoOriginal = btn.text();
        btn.prop('disabled', true).text(modoRegistoTela ? 'A registar...' : 'A entrar...');

        try {
            const url = modoRegistoTela ? AUTH_REGISTER_URL : AUTH_LOGIN_URL;
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    username,
                    usuario: username,
                    password,
                    senha: password
                })
            });

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                mostrarErroTelaLogin(data.message || 'Credenciais inválidas ou erro na autenticação.');
                return;
            }

            if (modoRegistoTela && !data.token && !data.Token && !data.accessToken) {
                modoRegistoTela = false;
                $('#subtituloTelaLogin').text('Conta criada! Inicie sessão para aceder ao planeador de rotas');
                $('#btnSubmitTelaLogin').text('Entrar');
                $('#linkAlternarTelaLogin').text('Não tem conta? Registe-se aqui');
                $('#txtLoginPass').val('');
                return;
            }

            const tokenRecebido = data.token || data.Token || data.accessToken || data.data?.token;
            if (!tokenRecebido) {
                mostrarErroTelaLogin('Autenticação concluída, mas nenhum token foi devolvido pela API.');
                return;
            }

            localStorage.setItem(TOKEN_STORAGE_KEY, tokenRecebido);
            localStorage.setItem('utilizador_nome', username);
            $('#txtLoginPass').val('');
            atualizarEstadoAutenticacao();
        } catch {
            mostrarErroTelaLogin(`Não foi possível ligar à API em ${API_BASE_URL}. Aguarde alguns segundos caso o servidor esteja a acordar.`);
        } finally {
            btn.prop('disabled', false).text(textoOriginal);
        }
    });
});