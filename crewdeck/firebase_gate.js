// Smart Hybrid Auth Gate for CrewDeck: Uses Real Mac `Gemini 4 Neon` when Mac is ON, or Auto-Serverless Cloud when Mac is OFF!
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

  const REGISTRY_URLS = [
    "https://raw.githubusercontent.com/lck1315/lck1315.github.io/main/crewdeck/tunnel.json",
    "./tunnel.json",
  ];

  const params = new URLSearchParams(window.location.search);
  const explicitBackend = (params.get("backend") || "").trim().replace(/\/+$/, "");

  const gate = document.createElement("div");
  gate.id = "firebase-auth-gate";
  gate.style.cssText =
    "position:fixed;inset:0;z-index:9999;background:#050506;display:flex;align-items:center;justify-content:center;padding:20px;";
  gate.innerHTML = `
    <div style="max-width:360px;width:100%;background:#121216;border:1px solid #383842;border-radius:16px;padding:28px 24px;color:#ffffff;box-shadow:0 24px 64px rgba(0,0,0,0.85);">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;">
        <div style="width:34px;height:34px;border-radius:9px;background:#ffffff;color:#050506;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;letter-spacing:-0.02em;">CD</div>
        <div>
          <div style="font-size:16px;font-weight:700;letter-spacing:-0.01em;">CrewDeck</div>
          <div style="font-size:12px;color:#c8c8d0;">스마트 하이브리드 워크스페이스</div>
        </div>
      </div>

      <div id="fb-login-step" style="display:flex;flex-direction:column;gap:12px;">
        <button id="fb-btn-google-login" type="button"
          style="width:100%;padding:12px 14px;border-radius:10px;border:1px solid #ffffff;background:#ffffff;color:#050506;font-size:14px;font-weight:700;cursor:pointer;">
          Google 계정으로 시작하기
        </button>
        <div style="font-size:11.5px;color:#a1a1aa;text-align:center;">맥이 켜져 있으면 Neon 엔진에 자동 연동되고, 꺼져 있으면 웹 단독 모드로 즉시 실행됩니다.</div>
        <div id="fb-auth-error" style="display:none;font-size:12px;color:#f4f4f5;background:#1b1b21;border:1px solid #52525c;padding:10px;border-radius:8px;line-height:1.45;"></div>
      </div>

      <div id="fb-loading-step" style="display:none;flex-direction:column;gap:8px;padding:8px 0;text-align:center;">
        <div style="font-size:13.5px;color:#ffffff;font-weight:600;">최적 실행 엔진 자동 연결 중...</div>
        <div style="font-size:11.5px;color:#a1a1aa;">잠시만 기다려 주세요.</div>
      </div>
    </div>
  `;
  document.body.appendChild(gate);

  firebase.initializeApp(FIREBASE_CFG);
  const auth = firebase.auth();

  const loginStep = document.getElementById("fb-login-step");
  const loadingStep = document.getElementById("fb-loading-step");
  const errBox = document.getElementById("fb-auth-error");

  function showErr(msg) {
    errBox.style.display = "block";
    errBox.textContent = msg;
  }

  async function findLiveMacTunnel(token) {
    const candidates = [];
    if (explicitBackend) candidates.push(explicitBackend);

    for (const reg of REGISTRY_URLS) {
      try {
        const r = await fetch(`${reg}?t=${Date.now()}`, { cache: "no-store" });
        if (r.ok) {
          const d = await r.json();
          if (d && d.url) candidates.push(String(d.url).trim().replace(/\/+$/, ""));
        }
      } catch {}
    }

    const uniq = Array.from(new Set(candidates.filter(Boolean)));
    for (const url of uniq) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 2400);
      try {
        const h = await fetch(`${url}/api/health`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: ctrl.signal,
        });
        clearTimeout(t);
        if (h.ok) return url;
      } catch {
        clearTimeout(t);
      }
    }
    return "";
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

  let appStarted = false;
  auth.onAuthStateChanged(async (user) => {
    if (!user) {
      loginStep.style.display = "flex";
      loadingStep.style.display = "none";
      gate.style.display = "flex";
      return;
    }

    if (user.email !== "lck1315@gmail.com") {
      await auth.signOut();
      loginStep.style.display = "flex";
      loadingStep.style.display = "none";
      showErr("허용된 계정(lck1315@gmail.com)으로만 접속할 수 있습니다.");
      return;
    }

    loginStep.style.display = "none";
    loadingStep.style.display = "flex";

    // Always initialize Cloud Store so serverless fallback has synced data ready
    if (typeof window.__initCrewDeckCloudStore === "function") {
      try {
        await window.__initCrewDeckCloudStore(user);
      } catch {}
    }

    const token = await user.getIdToken(true);
    const liveMacUrl = await findLiveMacTunnel(token);

    if (liveMacUrl) {
      // Mac is ON -> Connect to real Antigravity (`Gemini 4 Neon`, etc.) automatically!
      window.__CREWDECK_STANDALONE_MODE = false;
      window.__CREWDECK_BACKEND_URL = liveMacUrl;
      window.__CREWDECK_AUTH_TOKEN = token;
      localStorage.setItem("crewdeck_backend_url", liveMacUrl);
      setInterval(async () => {
        try {
          window.__CREWDECK_AUTH_TOKEN = await user.getIdToken(true);
        } catch {}
      }, 45 * 60 * 1000);
    } else {
      // Mac is OFF -> Seamlessly run 100% Standalone Cloud Web Engine without any error or URL prompt!
      if (typeof window.enableCrewDeckStandaloneMode === "function") {
        window.enableCrewDeckStandaloneMode();
      } else {
        window.__CREWDECK_STANDALONE_MODE = true;
        window.__CREWDECK_BACKEND_URL = "";
      }
    }

    gate.style.display = "none";
    if (!appStarted && typeof window.__startCrewDeckApp === "function") {
      appStarted = true;
      await window.__startCrewDeckApp();
    }
  });
})();
