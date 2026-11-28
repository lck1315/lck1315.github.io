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
    "position:fixed;inset:0;z-index:9999;background:rgba(9,11,16,0.97);backdrop-filter:blur(16px);display:flex;align-items:center;justify-content:center;padding:20px;";
  gate.innerHTML = `
    <div style="max-width:400px;width:100%;background:#11141c;border:1px solid rgba(255,255,255,0.09);border-radius:18px;padding:30px;color:#f8fafc;box-shadow:0 24px 64px rgba(0,0,0,0.65);">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:20px;">
        <div style="width:36px;height:36px;border-radius:10px;background:#4f46e5;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;letter-spacing:-0.02em;">CD</div>
        <div>
          <div style="font-size:16px;font-weight:600;letter-spacing:-0.01em;">CrewDeck</div>
          <div style="font-size:12px;color:#94a3b8;">팀 워크스페이스 로그인</div>
        </div>
      </div>

      <div id="fb-login-step" style="display:flex;flex-direction:column;gap:12px;">
        <button id="fb-btn-google-login" type="button"
          style="width:100%;padding:11px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.12);background:#f8fafc;color:#0f172a;font-size:13.5px;font-weight:600;cursor:pointer;">
          Google 계정으로 계속하기
        </button>
        <div id="fb-auth-error" style="display:none;font-size:12px;color:#fda4af;background:rgba(244,63,94,0.12);padding:10px;border-radius:10px;"></div>
      </div>

      <div id="fb-backend-step" style="display:none;flex-direction:column;gap:12px;">
        <div id="fb-user-pill" style="font-size:12px;color:#cbd5e1;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);padding:8px 12px;border-radius:10px;"></div>
        <div>
          <label style="display:block;font-size:12px;color:#94a3b8;margin-bottom:6px;">연결 주소</label>
          <input id="fb-backend-input" type="url" placeholder="https://..."
            style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.12);background:#090b10;color:#fff;font-size:13px;outline:none;" />
        </div>
        <button id="fb-btn-connect" type="button"
          style="width:100%;padding:11px;border-radius:10px;border:none;background:#4f46e5;color:#fff;font-size:13.5px;font-weight:600;cursor:pointer;">
          워크스페이스 열기
        </button>
        <button id="fb-btn-logout" type="button"
          style="width:100%;padding:8px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:transparent;color:#94a3b8;font-size:12px;cursor:pointer;">
          다른 계정으로 전환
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
