// Serverless Cloud Web Auth Gate for CrewDeck (Runs 100% Standalone without any Computer Server)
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
          <div style="font-size:12px;color:#c8c8d0;">클라우드 웹 워크스페이스</div>
        </div>
      </div>

      <div id="fb-login-step" style="display:flex;flex-direction:column;gap:12px;">
        <button id="fb-btn-google-login" type="button"
          style="width:100%;padding:12px 14px;border-radius:10px;border:1px solid #ffffff;background:#ffffff;color:#050506;font-size:14px;font-weight:700;cursor:pointer;">
          Google 계정으로 시작하기
        </button>
        <div style="font-size:11.5px;color:#a1a1aa;text-align:center;">내 컴퓨터가 꺼져 있어도 웹에서 독립적으로 실행됩니다.</div>
        <div id="fb-auth-error" style="display:none;font-size:12px;color:#f4f4f5;background:#1b1b21;border:1px solid #52525c;padding:10px;border-radius:8px;line-height:1.45;"></div>
      </div>

      <div id="fb-loading-step" style="display:none;flex-direction:column;gap:8px;padding:8px 0;text-align:center;">
        <div style="font-size:13.5px;color:#ffffff;font-weight:600;">워크스페이스 준비 중...</div>
        <div style="font-size:11.5px;color:#a1a1aa;">클라우드 동기화 데이터를 불러오고 있습니다.</div>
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

    if (explicitBackend) {
      const token = await user.getIdToken(true);
      window.__CREWDECK_STANDALONE_MODE = false;
      window.__CREWDECK_BACKEND_URL = explicitBackend;
      window.__CREWDECK_AUTH_TOKEN = token;
    } else {
      // 100% Serverless Cloud Mode — ZERO computer server needed!
      if (typeof window.enableCrewDeckStandaloneMode === "function") {
        window.enableCrewDeckStandaloneMode();
      } else {
        window.__CREWDECK_STANDALONE_MODE = true;
        window.__CREWDECK_BACKEND_URL = "";
      }
      if (typeof window.__initCrewDeckCloudStore === "function") {
        await window.__initCrewDeckCloudStore(user);
      }
    }

    gate.style.display = "none";
    if (!appStarted && typeof window.__startCrewDeckApp === "function") {
      appStarted = true;
      await window.__startCrewDeckApp();
    }
  });
})();
