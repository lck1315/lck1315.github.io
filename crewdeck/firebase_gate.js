// Workspace Auth Gate & Seamless Connector for CrewDeck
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

  const params = new URLSearchParams(window.location.search);
  const paramBackend = params.get("backend");
  if (paramBackend) {
    localStorage.setItem("crewdeck_backend_url", paramBackend.trim().replace(/\/+$/, ""));
  }

  const gate = document.createElement("div");
  gate.id = "firebase-auth-gate";
  gate.style.cssText =
    "position:fixed;inset:0;z-index:9999;background:rgba(9,9,11,0.98);backdrop-filter:blur(16px);display:flex;align-items:center;justify-content:center;padding:20px;";
  gate.innerHTML = `
    <div style="max-width:380px;width:100%;background:#111113;border:1px solid #27272a;border-radius:14px;padding:28px;color:#f4f4f5;box-shadow:0 24px 64px rgba(0,0,0,0.75);">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;">
        <div style="width:32px;height:32px;border-radius:8px;background:#f4f4f5;color:#09090b;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;letter-spacing:-0.02em;">CD</div>
        <div>
          <div style="font-size:15px;font-weight:600;letter-spacing:-0.01em;">CrewDeck</div>
          <div style="font-size:12px;color:#71717a;">워크스페이스 접속</div>
        </div>
      </div>

      <div id="fb-login-step" style="display:flex;flex-direction:column;gap:10px;">
        <button id="fb-btn-google-login" type="button"
          style="width:100%;padding:10px 14px;border-radius:8px;border:1px solid #e4e4e7;background:#f4f4f5;color:#09090b;font-size:13px;font-weight:600;cursor:pointer;">
          계정으로 계속하기
        </button>
        <div id="fb-auth-error" style="display:none;font-size:12px;color:#d4d4d8;background:#18181b;border:1px solid #3f3f46;padding:10px;border-radius:8px;"></div>
      </div>

      <div id="fb-backend-step" style="display:none;flex-direction:column;gap:10px;">
        <div id="fb-user-pill" style="font-size:12px;color:#a1a1aa;background:#18181b;border:1px solid #27272a;padding:8px 12px;border-radius:8px;"></div>
        <div>
          <label style="display:block;font-size:11px;color:#71717a;margin-bottom:5px;">연결 주소</label>
          <input id="fb-backend-input" type="url" placeholder="https://..."
            style="width:100%;box-sizing:border-box;padding:9px 12px;border-radius:8px;border:1px solid #27272a;background:#09090b;color:#f4f4f5;font-size:13px;outline:none;" />
        </div>
        <button id="fb-btn-connect" type="button"
          style="width:100%;padding:10px;border-radius:8px;border:none;background:#f4f4f5;color:#09090b;font-size:13px;font-weight:600;cursor:pointer;">
          열기
        </button>
        <button id="fb-btn-logout" type="button"
          style="width:100%;padding:8px;border-radius:8px;border:1px solid #27272a;background:transparent;color:#71717a;font-size:12px;cursor:pointer;">
          계정 전환
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(gate);

  firebase.initializeApp(FIREBASE_CFG);
  const auth = firebase.auth();

  const loginStep = document.getElementById("fb-login-step");
  const backendStep = document.getElementById("fb-backend-step");
  const errBox = document.getElementById("fb-auth-error");
  const userPill = document.getElementById("fb-user-pill");
  const backendInput = document.getElementById("fb-backend-input");

  function showErr(msg) {
    errBox.style.display = "block";
    errBox.textContent = msg;
  }

  async function launchWithBackend(user, url) {
    const cleanUrl = (url || "").trim().replace(/\/+$/, "");
    if (!cleanUrl) return;
    localStorage.setItem("crewdeck_backend_url", cleanUrl);
    const token = await user.getIdToken(true);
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

  document.getElementById("fb-btn-google-login").addEventListener("click", async () => {
    errBox.style.display = "none";
    try {
      const provider = new firebase.auth.GoogleAuthProvider();
      await auth.signInWithPopup(provider);
    } catch (e) {
      showErr(e.message || "로그인에 실패했습니다. 다시 시도해 주세요.");
    }
  });

  document.getElementById("fb-btn-logout").addEventListener("click", async () => {
    await auth.signOut();
  });

  document.getElementById("fb-btn-connect").addEventListener("click", async () => {
    const user = auth.currentUser;
    if (user) await launchWithBackend(user, backendInput.value);
  });

  auth.onAuthStateChanged(async (user) => {
    if (!user) {
      loginStep.style.display = "flex";
      backendStep.style.display = "none";
      gate.style.display = "flex";
      return;
    }
    loginStep.style.display = "none";
    backendStep.style.display = "flex";
    userPill.textContent = `계정: ${user.email}`;
    const saved = localStorage.getItem("crewdeck_backend_url") || "";
    backendInput.value = saved;
    if (paramBackend && saved) {
      await launchWithBackend(user, saved);
    }
  });
})();
