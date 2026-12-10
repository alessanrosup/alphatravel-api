const API_BASE_URL = "https://alphatravel-api.onrender.com";
const AUTH_LOGIN_URL = `${API_BASE_URL}/api/auth/login`;
const TOKEN_STORAGE_KEY = "token_travelboast";

const formLogin = document.getElementById("formLogin");
const inputUsuario = document.getElementById("usuario");
const inputSenha = document.getElementById("senha");
const btnEntrar = document.getElementById("btnEntrar");
const msgErro = document.getElementById("msgErro");

function exibirErro(texto) {
  msgErro.textContent = texto;
  msgErro.style.display = "block";
}

function esconderErro() {
  msgErro.textContent = "";
  msgErro.style.display = "none";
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

formLogin.addEventListener("submit", async (event) => {
  event.preventDefault();
  esconderErro();

  const identificador = inputUsuario.value.trim();
  const senha = inputSenha.value;

  if (!identificador || !senha) {
    exibirErro("Preencha o usuário/e-mail e a senha.");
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
      body: JSON.stringify({
        username: identificador,
        usuario: identificador,
        email: identificador,
        password: senha,
        senha: senha
      })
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