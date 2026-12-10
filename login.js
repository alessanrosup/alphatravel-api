const API_BASE_URL = "https://alphatravel-api.onrender.com";
const AUTH_LOGIN_URL = `${API_BASE_URL}/api/auth/login`;
const AUTH_REGISTER_URL = `${API_BASE_URL}/api/auth/register`;
const TOKEN_STORAGE_KEY = "token_travelboast";

const boxLogin = document.getElementById("boxLogin");
const boxRegistro = document.getElementById("boxRegistro");

const formLogin = document.getElementById("formLogin");
const inputUsuario = document.getElementById("usuario");
const inputSenha = document.getElementById("senha");
const btnEntrar = document.getElementById("btnEntrar");
const msgErro = document.getElementById("msgErro");
const msgSucesso = document.getElementById("msgSucesso");

const formRegistro = document.getElementById("formRegistro");
const regUsuario = document.getElementById("regUsuario");
const regSenha = document.getElementById("regSenha");
const btnCadastrar = document.getElementById("btnCadastrar");
const linkIrRegistro = document.getElementById("linkIrRegistro");
const btnVoltarLogin = document.getElementById("btnVoltarLogin");
const msgErroRegistro = document.getElementById("msgErroRegistro");

function exibirErro(texto) {
  msgErro.textContent = texto;
  msgErro.style.display = "block";
}

function esconderErro() {
  msgErro.textContent = "";
  msgErro.style.display = "none";
}

function exibirSucesso(texto) {
  if (!msgSucesso) return;
  msgSucesso.textContent = texto;
  msgSucesso.style.display = "block";
}

function esconderSucesso() {
  if (!msgSucesso) return;
  msgSucesso.textContent = "";
  msgSucesso.style.display = "none";
}

function exibirErroRegistro(texto) {
  msgErroRegistro.textContent = texto;
  msgErroRegistro.style.display = "block";
}

function esconderErroRegistro() {
  msgErroRegistro.textContent = "";
  msgErroRegistro.style.display = "none";
}

function irParaRegistro() {
  esconderErro();
  esconderSucesso();
  esconderErroRegistro();
  boxLogin.style.display = "none";
  boxRegistro.style.display = "block";
  regUsuario?.focus();
}

function voltarParaLogin(usuarioPreenchido = "") {
  esconderErroRegistro();
  esconderErro();
  formRegistro?.reset();

  boxRegistro.style.display = "none";
  boxLogin.style.display = "block";

  if (usuarioPreenchido && inputUsuario) {
    inputUsuario.value = usuarioPreenchido;
    inputSenha?.focus();
  }
}

function tokenPareceValido(token) {
  if (!token || typeof token !== "string") return false;
  const partes = token.split(".");
  if (partes.length !== 3) return false;

  try {
    const payload = JSON.parse(atob(partes[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (payload.exp && Date.now() >= payload.exp * 1000) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// Se já houver um token válido salvo, vai direto para o mapa
if (tokenPareceValido(localStorage.getItem(TOKEN_STORAGE_KEY))) {
  window.location.replace("index.html");
}

linkIrRegistro?.addEventListener("click", (event) => {
  event.preventDefault();
  irParaRegistro();
});

btnVoltarLogin?.addEventListener("click", () => voltarParaLogin());

formRegistro?.addEventListener("submit", async (event) => {
  event.preventDefault();
  esconderErroRegistro();
  esconderSucesso();

  const username = regUsuario?.value.trim() || "";
  const password = regSenha?.value || "";

  if (!username || !password) {
    exibirErroRegistro("Usuário e senha são obrigatórios.");
    return;
  }

  btnCadastrar.disabled = true;
  btnCadastrar.textContent = "Cadastrando...";

  try {
    const response = await fetch(AUTH_REGISTER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ username, password })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      exibirErroRegistro(data.message || "Não foi possível criar a conta.");
      return;
    }

    voltarParaLogin(username);
    exibirSucesso(data.message || "Conta criada com sucesso! Faça login para continuar.");
  } catch {
    exibirErroRegistro(`Não foi possível conectar à API em ${API_BASE_URL}. Aguarde alguns segundos se o servidor estiver acordando.`);
  } finally {
    btnCadastrar.disabled = false;
    btnCadastrar.textContent = "Cadastrar";
  }
});

formLogin.addEventListener("submit", async (event) => {
  event.preventDefault();
  esconderErro();
  esconderSucesso();

  const username = inputUsuario.value.trim();
  const password = inputSenha.value;

  if (!username || !password) {
    exibirErro("Preencha o usuário e a senha.");
    return;
  }

  btnEntrar.disabled = true;
  btnEntrar.textContent = "Entrando...";

  try {
    const response = await fetch(AUTH_LOGIN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ username, password })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      exibirErro(data.message || "Usuário ou senha inválidos.");
      return;
    }

    const tokenRecebido = data.token || data.Token || data.accessToken || data.data?.token;
    if (!tokenRecebido) {
      exibirErro("Login realizado, mas nenhum token foi retornado pela API.");
      return;
    }

    localStorage.setItem(TOKEN_STORAGE_KEY, tokenRecebido);
    window.location.replace("index.html");
  } catch {
    exibirErro(`Não foi possível conectar à API em ${API_BASE_URL}. Aguarde alguns segundos se o servidor estiver acordando ou verifique o CORS.`);
  } finally {
    btnEntrar.disabled = false;
    btnEntrar.textContent = "Entrar";
  }
});