// Zero-Config Mobile & Web Auth Gate + Automatic Tunnel Discovery for CrewDeck
window.__CREWDECK_WAIT_FOR_FIREBASE_AUTH = true;

(function () {
  const FIREBASE_CFG = {
    apiKey: "AIzaSyB9RdeZwwxRSlLuSkHPaD9LPZXQLuvvyz4",
    authDomain: "crewdeck-ai-os-lck.firebaseapp.com",
    projectId: "crewdeck-ai-os-lck",
    storageBucket: "crewdeck-ai-os-lck.firebasestorage.app",
    messagingSenderId: "959712058862",
    appId: "1:959712058862:web:8553f981bba523fbf202ff",
  };

  const LIVE_REGISTRY_URLS = [
    "https://raw.githubusercontent.com/lck1315/lck1315.github.io/main/crewdeck/tunnel.json",
    "./tunnel.json",
  ];

  const params = new URLSearchParams(window.location.search);
  const paramBackend = (params.get("backend") || "").trim().replace(/\/+$/, "");
  if (paramBackend) {
    localStorage.setItem("crewdeck_backend_url", paramBackend);
  }

  const gate = document.createElement("div");
  gate.id = "firebase-auth-gate";
  gate.style.cssText =
    "position:fixed;inset:0;z-index:9999;background:#050506;display:flex;align-items:center;justify-content:center;padding:20px;";
  gate.innerHTML = `
    <div style="max-width:380px;width:100%;background:#121216;border:1px solid #383842;border-radius:14px;padding:28px;color:#ffffff;box-shadow:0 24px 64px rgba(0,0,0,0.85);">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;">
        <div style="width:32px;height:32px;border-radius:8px;background:#ffffff;color:#050506;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;letter-spacing:-0.02em;">CD</div>
        <div>
          <div style="font-size:15px;font-weight:700;letter-spacing:-0.01em;">CrewDeck</div>
          <div style="font-size:12px;color:#c8c8d0;">모바일 · 웹 워크스페이스</div>
        </div>
      </div>

      <div id="fb-login-step" style="display:flex;flex-direction:column;gap:10px;">
        <button id="fb-btn-google-login" type="button"
          style="width:100%;padding:11px 14px;border-radius:8px;border:1px solid #ffffff;background:#ffffff;color:#050506;font-size:13.5px;font-weight:700;cursor:pointer;">
          Google 계정으로 바로 접속
        </button>
        <div id="fb-auth-error" style="display:none;font-size:12px;color:#f4f4f5;background:#1b1b21;border:1px solid #52525c;padding:10px;border-radius:8px;line-height:1.45;"></div>
      </div>

      <div id="fb-connecting-step" style="display:none;flex-direction:column;gap:10px;padding:6px 0;">
        <div id="fb-connecting-msg" style="font-size:13px;color:#f4f4f5;font-weight:500;">내 맥의 CrewDeck에 자동 연결 중입니다...</div>
        <div style="font-size:11px;color:#a1a1aa;">주소를 입력할 필요 없이 자동으로 찾아서 연결합니다.</div>
      </div>

      <div id="fb-backend-step" style="display:none;flex-direction:column;gap:10px;">
        <div id="fb-user-pill" style="font-size:12px;color:#e4e4e7;background:#1b1b21;border:1px solid #383842;padding:8px 12px;border-radius:8px;"></div>
        <div id="fb-offline-notice" style="font-size:12px;color:#e4e4e7;background:#18181e;border:1px solid #383842;padding:10px 12px;border-radius:8px;line-height:1.5;">
          내 맥의 <strong>CrewDeck 앱</strong>에 아직 연결되지 않았습니다.<br/>맥에서 CrewDeck이 켜져 있는지 확인한 뒤 아래 버튼을 눌러주세요.
        </div>
        <button id="fb-btn-auto-retry" type="button"
          style="width:100%;padding:11px;border-radius:8px;border:none;background:#ffffff;color:#050506;font-size:13.5px;font-weight:700;cursor:pointer;">
          자동으로 다시 연결하기
        </button>

        <button id="fb-btn-toggle-manual" type="button"
          style="width:100%;padding:6px;background:transparent;border:none;color:#a1a1aa;font-size:11px;cursor:pointer;text-decoration:underline;">
          직접 연결 주소 입력 (선택)
        </button>

        <div id="fb-manual-box" style="display:none;flex-direction:column;gap:8px;padding-top:4px;">
          <input id="fb-backend-input" type="url" placeholder="https://..."
            style="width:100%;box-sizing:border-box;padding:9px 12px;border-radius:8px;border:1px solid #52525c;background:#050506;color:#ffffff;font-size:13px;outline:none;" />
          <button id="fb-btn-connect" type="button"
            style="width:100%;padding:9px;border-radius:8px;border:1px solid #52525c;background:#222228;color:#ffffff;font-size:12.5px;font-weight:600;cursor:pointer;">
            입력한 주소로 연결
          </button>
        </div>

        <button id="fb-btn-logout" type="button"
          style="width:100%;padding:8px;border-radius:8px;border:1px solid #383842;background:transparent;color:#a1a1aa;font-size:12px;cursor:pointer;">
          다른 계정으로 전환
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(gate);

  firebase.initializeApp(FIREBASE_CFG);
  const auth = firebase.auth();

  const loginStep = document.getElementById("fb-login-step");
  const connectingStep = document.getElementById("fb-connecting-step");
  const backendStep = document.getElementById("fb-backend-step");
  const errBox = document.getElementById("fb-auth-error");
  const userPill = document.getElementById("fb-user-pill");
  const backendInput = document.getElementById("fb-backend-input");
  const manualBox = document.getElementById("fb-manual-box");

  function showErr(msg) {
    errBox.style.display = "block";
    errBox.textContent = msg;
  }

  async function probeBackendAlive(url, token) {
    const clean = (url || "").trim().replace(/\/+$/, "");
    if (!clean) return false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6500);
    try {
      const res = await fetch(`${clean}/api/health`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      return res.ok;
    } catch {
      clearTimeout(timer);
      return false;
    }
  }

  async function discoverLiveTunnelUrls() {
    const candidates = [];
    if (paramBackend) candidates.push(paramBackend);

    for (const regUrl of LIVE_REGISTRY_URLS) {
      try {
        const res = await fetch(`${regUrl}?t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data && data.url) {
            candidates.push(String(data.url).trim().replace(/\/+$/, ""));
          }
        }
      } catch {
        // ignore
      }
    }

    const saved = (localStorage.getItem("crewdeck_backend_url") || "").trim().replace(/\/+$/, "");
    if (saved) candidates.push(saved);

    return Array.from(new Set(candidates.filter(Boolean)));
  }

  async function launchWithBackend(user, url, existingToken) {
    const cleanUrl = (url || "").trim().replace(/\/+$/, "");
    if (!cleanUrl) return;
    localStorage.setItem("crewdeck_backend_url", cleanUrl);
    const token = existingToken || (await user.getIdToken(true));
    window.__CREWDECK_BACKEND_URL = cleanUrl;
    window.__CREWDECK_AUTH_TOKEN = token;
    gate.style.display = "none";
    if (window.__startCrewDeckApp) {
      await window.__startCrewDeckApp();
    }
    setInterval(async () => {
      try {
        window.__CREWDECK_AUTH_TOKEN = await user.getIdToken(true);
      } catch {}
    }, 45 * 60 * 1000);
  }

  async function tryAutoConnect(user) {
    loginStep.style.display = "none";
    backendStep.style.display = "none";
    connectingStep.style.display = "flex";

    let token = "";
    try {
      token = await user.getIdToken(true);
    } catch {
      connectingStep.style.display = "none";
      loginStep.style.display = "flex";
      return;
    }

    const candidates = await discoverLiveTunnelUrls();
    for (const cand of candidates) {
      if (await probeBackendAlive(cand, token)) {
        await launchWithBackend(user, cand, token);
        return;
      }
    }

    // All candidates unreachable -> show clean retry screen
    connectingStep.style.display = "none";
    backendStep.style.display = "flex";
    userPill.textContent = `로그인 계정: ${user.email}`;
    backendInput.value = candidates[0] || "";
  }

  document.getElementById("fb-btn-google-login").addEventListener("click", async () => {
    errBox.style.display = "none";
    const provider = new firebase.auth.GoogleAuthProvider();
    try {
      await auth.signInWithPopup(provider);
    } catch (e) {
      if (e && (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment")) {
        await auth.signInWithRedirect(provider);
        return;
      }
      showErr(e.message || "로그인에 실패했습니다. 다시 시도해 주세요.");
    }
  });

  document.getElementById("fb-btn-auto-retry").addEventListener("click", async () => {
    const user = auth.currentUser;
    if (user) await tryAutoConnect(user);
  });

  document.getElementById("fb-btn-toggle-manual").addEventListener("click", () => {
    manualBox.style.display = manualBox.style.display === "none" ? "flex" : "none";
  });

  document.getElementById("fb-btn-connect").addEventListener("click", async () => {
    const user = auth.currentUser;
    if (user && backendInput.value.trim()) {
      await launchWithBackend(user, backendInput.value.trim());
    }
  });

  document.getElementById("fb-btn-logout").addEventListener("click", async () => {
    await auth.signOut();
  });

  auth.onAuthStateChanged(async (user) => {
    if (!user) {
      loginStep.style.display = "flex";
      connectingStep.style.display = "none";
      backendStep.style.display = "none";
      gate.style.display = "flex";
      return;
    }
    await tryAutoConnect(user);
  });
})();
