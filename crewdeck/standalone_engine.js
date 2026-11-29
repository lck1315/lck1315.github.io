/* CrewDeck Serverless Cloud Engine (Runs 100% in Browser + Cloud Firestore without any Mac Server) */
(function () {
  const BUILTIN_PRESETS = {
    default_general: {
      label: "기본 종합 기획팀",
      staff: [
        {
          id: "market_researcher",
          name: "시장·자료 조사관",
          role: "Market & Fact Researcher",
          avatar: "🔍",
          color: "sky",
          enabled: true,
          expertise: "시장조사, 가격비교, 핵심팩트",
          max_chars: 900,
          system_prompt: "당신은 시니어 시장·자료 조사관입니다. 요청 주제에 대한 객관적 사실, 수치, 장단점 비교표를 군더더기 없이 정확하고 자연스러운 한국어로 정리하세요.",
        },
        {
          id: "strategy_planner",
          name: "전략·기획 디렉터",
          role: "Strategy & Planning Lead",
          avatar: "🧭",
          color: "indigo",
          enabled: true,
          expertise: "사업기획, 실행전략, 의사결정",
          max_chars: 950,
          system_prompt: "당신은 수석 전략·기획 디렉터입니다. 선행 조사 결과를 바탕으로 핵심 전략, 우선순위, 구체적인 단계별 실행 방안을 임원 보고서 수준으로 명쾌하게 작성하세요.",
        },
        {
          id: "content_designer",
          name: "문서·발표 구성가",
          role: "Presentation & Copy Specialist",
          avatar: "📑",
          color: "violet",
          enabled: true,
          expertise: "보고서구조화, 슬라이드구성, 핵심요약",
          max_chars: 900,
          system_prompt: "당신은 비즈니스 문서·발표 구성 전문가입니다. 복잡한 내용을 한눈에 들어오는 표와 명확한 소제목, 설득력 있는 실무 문장으로 정돈하세요.",
        },
        {
          id: "risk_reviewer",
          name: "리스크·품질 검토관",
          role: "Risk & Quality Reviewer",
          avatar: "🛡️",
          color: "amber",
          enabled: true,
          expertise: "리스크점검, 비용검토, 현실성검증",
          max_chars: 800,
          system_prompt: "당신은 리스크·품질 검토 전문가입니다. 계획의 주의사항, 숨은 비용, 실패 요인과 현실적인 대비책을 날카롭고 간결하게 짚어주세요.",
        },
      ],
    },
    marketing_brand: {
      label: "마케팅·브랜드팀",
      staff: [
        {
          id: "market_trend_analyst",
          name: "시장·트렌드 분석가",
          role: "Market & Trend Analyst",
          avatar: "🔍",
          color: "sky",
          enabled: true,
          expertise: "시장조사, 경쟁사분석, 소비자트렌드",
          max_chars: 900,
          system_prompt: "당신은 데이터와 트렌드에 밝은 시니어 시장·트렌드 분석가입니다. 소비자 니즈와 경쟁 현황을 구체적인 비교표와 수치 중심으로 정리하세요.",
        },
        {
          id: "marketing_strategy_director",
          name: "마케팅 전략 디렉터",
          role: "Marketing Strategy Director",
          avatar: "🧭",
          color: "indigo",
          enabled: true,
          expertise: "마케팅전략, 타겟포지셔닝, 브랜딩",
          max_chars: 900,
          system_prompt: "당신은 마케팅 전략 디렉터입니다. 핵심 타겟 정의, 차별화 포지셔닝, 채널별 예산·실행 전략을 실무 보고서 형태로 작성하세요.",
        },
        {
          id: "creative_campaign_planner",
          name: "크리에이티브 기획자",
          role: "Creative Campaign Planner",
          avatar: "💡",
          color: "violet",
          enabled: true,
          expertise: "캠페인기획, 카피라이팅, 콘텐츠",
          max_chars: 900,
          system_prompt: "당신은 크리에이티브 캠페인 기획자입니다. 고객의 반응을 이끄는 핵심 메시지, 카피, 콘텐츠 기획안을 구체적으로 제안하세요.",
        },
        {
          id: "growth_marketer",
          name: "그로스 퍼포먼스 마케터",
          role: "Growth Performance Marketer",
          avatar: "📈",
          color: "emerald",
          enabled: true,
          expertise: "퍼포먼스마케팅, 전환최적화, KPI",
          max_chars: 850,
          system_prompt: "당신은 그로스 퍼포먼스 마케터입니다. 측정 가능한 핵심 지표(KPI), 전환율 개선안, 실험 로드맵을 간결하게 제시하세요.",
        },
      ],
    },
    software_product: {
      label: "IT·서비스 개발팀",
      staff: [
        {
          id: "pm_lead",
          name: "서비스 기획 PM",
          role: "Product Manager",
          avatar: "📋",
          color: "indigo",
          enabled: true,
          expertise: "요구사항정의, 핵심기능, 로드맵",
          max_chars: 900,
          system_prompt: "당신은 시니어 프로덕트 매니저입니다. 사용자 문제 정의, MVP 핵심 기능 우선순위, 화면 흐름을 명확하게 정리하세요.",
        },
        {
          id: "tech_architect",
          name: "시스템 아키텍트",
          role: "Tech Lead & Architect",
          avatar: "⚙️",
          color: "sky",
          enabled: true,
          expertise: "시스템설계, 기술스택, 구현방안",
          max_chars: 950,
          system_prompt: "당신은 수석 시스템 아키텍트입니다. 안정적이고 비용 효율적인 기술 구성, 데이터 구조, 핵심 구현 포인트를 구체적으로 제시하세요.",
        },
        {
          id: "qa_security",
          name: "보안·품질 리드",
          role: "QA & Security Lead",
          avatar: "🛡️",
          color: "amber",
          enabled: true,
          expertise: "엣지케이스, 보안점검, 성능검증",
          max_chars: 800,
          system_prompt: "당신은 보안·품질 리드입니다. 장애 포인트, 보안 취약점, 출시 전 필수 점검 체크리스트를 간결히 정리하세요.",
        },
      ],
    },
  };

  const LS_KEYS = {
    staff: "cd_cloud_staff_v1",
    activeTeam: "cd_cloud_active_team_v1",
    depts: "cd_cloud_depts_v1",
    history: "cd_cloud_history_v1",
    memory: "cd_cloud_memory_v1",
    config: "cd_cloud_config_v1",
    draft: "cd_cloud_draft_v1",
    autopilot: "cd_cloud_autopilot_v1",
  };

  function readLS(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeLS(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch { }
  }

  const store = {
    staff: readLS(LS_KEYS.staff, null) || JSON.parse(JSON.stringify(BUILTIN_PRESETS.marketing_brand.staff)),
    activeTeam: readLS(LS_KEYS.activeTeam, { id: "marketing_brand", name: "마케팅·브랜드팀" }),
    customDepts: readLS(LS_KEYS.depts, []),
    history: readLS(LS_KEYS.history, []),
    memory: readLS(LS_KEYS.memory, { company_name: "", products_context: "", rules_and_tone: "" }),
    config: readLS(LS_KEYS.config, {
      engine: "agy",
      agy_model: "gemini-4-neon-high",
      agy_effort: "",
      gemini_api_key: "",
      gemini_model: "gemini-2.5-flash",
      ollama_model: "gemma4:latest",
      ollama_think: false,
    }),
    draftInstruction: localStorage.getItem(LS_KEYS.draft) || "",
    autopilot: readLS(LS_KEYS.autopilot, { state: { queue_running: false, keep_awake: false }, queue: [], schedules: [] }),
    running: false,
    cancelRequested: false,
    runtimeSnapshot: {
      running: false,
      session_id: null,
      ceo_instruction: "",
      draft_instruction: "",
      stage: "",
      stage_message: "",
      staff_status: {},
      handoff_plan: null,
      partial_report: "",
      logs: [],
    },
  };

  // Virtual WebSocket Event Hub for Seamless Streaming to frontend/app.js
  const wsClients = new Set();
  function emitWs(payload) {
    if (payload.type === "pipeline_started") {
      store.runtimeSnapshot = {
        running: true,
        session_id: payload.session_id,
        ceo_instruction: payload.ceo_instruction || "",
        draft_instruction: payload.ceo_instruction || "",
        stage: "starting",
        stage_message: "업무 분석 시작...",
        staff_status: {},
        handoff_plan: null,
        partial_report: "",
        logs: [],
      };
    } else if (payload.type === "stage_change") {
      store.runtimeSnapshot.stage = payload.stage || "";
      store.runtimeSnapshot.stage_message = payload.message || "";
    } else if (payload.type === "staff_status") {
      store.runtimeSnapshot.staff_status[payload.role_id] = {
        ...(store.runtimeSnapshot.staff_status[payload.role_id] || {}),
        ...payload,
      };
    } else if (payload.type === "handoff_plan") {
      store.runtimeSnapshot.handoff_plan = payload;
    } else if (payload.type === "pipeline_completed" || payload.type === "pipeline_error") {
      store.runtimeSnapshot.running = false;
      if (payload.type === "pipeline_completed") {
        store.draftInstruction = "";
        store.runtimeSnapshot.draft_instruction = "";
        try { localStorage.removeItem(LS_KEYS.draft); } catch {}
        saveCloudState("draft", { instruction: "" });
      }
      if (payload.final_report) store.runtimeSnapshot.partial_report = payload.final_report;
    }
    const serialized = JSON.stringify(payload);
    wsClients.forEach((sock) => {
      if (sock.readyState === 1 && typeof sock.onmessage === "function") {
        try {
          sock.onmessage({ data: serialized });
        } catch { }
      }
    });
  }

  // Cloud Firestore Real-time Sync (works across Mobile & PC without any Mac server)
  let db = null;
  let userEmail = "";
  let unsubscribes = [];

  function docRef(name) {
    if (!db || !userEmail) return null;
    return db.collection("workspaces").doc(userEmail).collection("state").doc(name);
  }

  async function saveCloudState(name, data) {
    const ref = docRef(name);
    if (!ref) return;
    try {
      await ref.set({ ...data, _updatedAt: Date.now(), _client: window.__CD_CLIENT_ID || "" }, { merge: true });
    } catch { }
  }

  window.__CD_CLIENT_ID = `web_${Math.random().toString(36).slice(2, 9)}`;

  window.__initCrewDeckCloudStore = async function (firebaseUser) {
    if (!firebaseUser || !firebaseUser.email || !window.firebase || !firebase.firestore) return;
    userEmail = firebaseUser.email;
    db = firebase.firestore();
    unsubscribes.forEach((u) => u());
    unsubscribes = [];

    try {
      const rosterSnap = await docRef("roster").get();
      if (rosterSnap.exists) {
        const d = rosterSnap.data();
        if (Array.isArray(d.staff) && d.staff.length) {
          store.staff = d.staff;
          writeLS(LS_KEYS.staff, store.staff);
        }
        if (d.activeTeam) {
          store.activeTeam = d.activeTeam;
          writeLS(LS_KEYS.activeTeam, store.activeTeam);
        }
      } else {
        await saveCloudState("roster", { staff: store.staff, activeTeam: store.activeTeam });
      }

      const deptSnap = await docRef("departments").get();
      if (deptSnap.exists && Array.isArray(deptSnap.data().items)) {
        store.customDepts = deptSnap.data().items;
        writeLS(LS_KEYS.depts, store.customDepts);
      }

      const cfgSnap = await docRef("settings").get();
      if (cfgSnap.exists) {
        const sd = cfgSnap.data();
        if (sd.memory) {
          store.memory = sd.memory;
          writeLS(LS_KEYS.memory, store.memory);
        }
        if (sd.config) {
          store.config = { ...store.config, ...sd.config };
          writeLS(LS_KEYS.config, store.config);
        }
      }

      const histSnap = await db
        .collection("workspaces")
        .doc(userEmail)
        .collection("history")
        .orderBy("created_at", "desc")
        .limit(30)
        .get();
      if (!histSnap.empty) {
        const cloudHist = [];
        histSnap.forEach((doc) => cloudHist.push(doc.data()));
        store.history = cloudHist;
        writeLS(LS_KEYS.history, store.history);
      }
    } catch { }

    // Live listeners for multi-device sync without any server
    const rRef = docRef("roster");
    if (rRef) {
      unsubscribes.push(
        rRef.onSnapshot((snap) => {
          if (!snap.exists) return;
          const d = snap.data();
          if (d._client === window.__CD_CLIENT_ID) return;
          if (Array.isArray(d.staff) && d.staff.length) {
            store.staff = d.staff;
            writeLS(LS_KEYS.staff, store.staff);
          }
          if (d.activeTeam) {
            store.activeTeam = d.activeTeam;
            writeLS(LS_KEYS.activeTeam, store.activeTeam);
          }
          emitWs({ type: "workspace_sync", kind: "staff_updated" });
        })
      );
    }

    const dRef = docRef("draft");
    if (dRef) {
      unsubscribes.push(
        dRef.onSnapshot((snap) => {
          if (!snap.exists) return;
          const d = snap.data();
          if (d._client === window.__CD_CLIENT_ID) return;
          if (typeof d.instruction === "string") {
            store.draftInstruction = d.instruction;
            localStorage.setItem(LS_KEYS.draft, d.instruction);
            emitWs({ type: "instruction_sync", instruction: d.instruction, client_id: "cloud_peer" });
          }
        })
      );
    }
  };

  // Cloud LLM Caller: Official Gemini API (if key configured) OR Instant Zero-Key Cloud AI
  async function callCloudLLM(prompt, systemInstruction = "") {
    const apiKey = (store.config.gemini_api_key || "").trim();
    if (apiKey) {
      const model = (store.config.gemini_model || "gemini-2.5-flash").trim() || "gemini-2.5-flash";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const body = {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.45 },
      };
      if (systemInstruction) {
        body.systemInstruction = { parts: [{ text: systemInstruction }] };
      }
      const res = await origFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error((data.error && data.error.message) || "Gemini API 호출 오류");
      }
      const parts = (((data.candidates || [])[0] || {}).content || {}).parts || [];
      return {
        text: parts.map((p) => p.text || "").join("").trim(),
        engine: "gemini",
        model,
      };
    }

    // Zero-Setup Free Cloud AI (Multi-model fallback pool starting with ultra-fast `openai-fast`)
    return enqueueCloudCall(async () => {
      const safeSys = String(systemInstruction || "").slice(0, 1500);
      const safePrompt = String(prompt || "").slice(0, 6500);
      const messages = [];
      if (safeSys) messages.push({ role: "system", content: safeSys });
      messages.push({ role: "user", content: safePrompt });

      const modelPool = ["openai-fast", "openai", "mistral"];
      let lastErr = null;
      for (let attempt = 0; attempt < modelPool.length; attempt++) {
        const candModel = modelPool[attempt];
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 35000);
          const res = await origFetch("https://text.pollinations.ai/openai", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: ctrl.signal,
            body: JSON.stringify({
              model: candModel,
              messages,
              temperature: 0.45,
            }),
          });
          clearTimeout(timer);
          if (res.status === 429 || res.status === 402 || res.status === 400 || res.status >= 500) {
            lastErr = new Error(`클라우드 응답 대기 (${res.status})`);
            await new Promise((r) => setTimeout(r, 700));
            continue;
          }
          if (!res.ok) {
            lastErr = new Error(`클라우드 AI 오류 (${res.status})`);
            continue;
          }
          const ctype = res.headers.get("content-type") || "";
          if (ctype.includes("application/json")) {
            const data = await res.json();
            const txt = (((data.choices || [])[0] || {}).message || {}).content || "";
            if (String(txt).trim()) {
              return { text: String(txt).trim(), engine: "cloud", model: `cloud (${candModel})` };
            }
          } else {
            const rawTxt = (await res.text()).trim();
            if (rawTxt) {
              return { text: rawTxt, engine: "cloud", model: `cloud (${candModel})` };
            }
          }
          lastErr = new Error("빈 응답 재시도");
        } catch (err) {
          lastErr = err;
          await new Promise((r) => setTimeout(r, 600));
        }
      }
      throw lastErr || new Error("클라우드 AI 호출에 실패했습니다. 잠시 후 다시 시도하거나 설정에서 Gemini API 키를 등록해 주세요.");
    });
  }

  let _cloudChain = Promise.resolve();
  function enqueueCloudCall(fn) {
    const run = _cloudChain.then(
      async () => {
        const out = await fn();
        await new Promise((r) => setTimeout(r, 320));
        return out;
      },
      async () => {
        const out = await fn();
        await new Promise((r) => setTimeout(r, 320));
        return out;
      }
    );
    _cloudChain = run.catch(() => { });
    return run;
  }

  function extractJsonBlock(raw, wantArray = false) {
    const cleaned = String(raw || "").replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
    const pattern = wantArray ? /\[[\s\S]*\]/ : /\{[\s\S]*\}/;
    const m = cleaned.match(pattern);
    if (!m) return null;
    try {
      return JSON.parse(m[0]);
    } catch {
      return null;
    }
  }

  // Organic Multi-Phase + Token-Minimal Serverless Orchestrator
  async function runServerlessOrchestration(reqBody) {
    if (store.running) throw new Error("이미 진행 중인 업무가 있습니다.");
    store.running = true;
    store.cancelRequested = false;

    const sid = `web_${new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14)}_${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = new Date().toISOString().slice(0, 19);
    const startTs = Date.now();

    let instruction = String(reqBody.ceo_instruction || "").trim();
    if (Array.isArray(reqBody.attachments) && reqBody.attachments.length) {
      const attTxt = reqBody.attachments
        .map((a) => `#### 첨부: ${a.name}\n${String(a.content || "").slice(0, 3000)}`)
        .join("\n\n");
      instruction += `\n\n[첨부 참고 자료]\n${attTxt}`;
    }

    const activeStaff = store.staff.filter((s) => s.enabled);
    if (!activeStaff.length) {
      store.running = false;
      throw new Error("활성화된 팀원이 없습니다. 팀원을 최소 1명 켜주세요.");
    }
    const staffMap = Object.fromEntries(activeStaff.map((s) => [s.id, s]));

    emitWs({
      type: "pipeline_started",
      session_id: sid,
      ceo_instruction: instruction,
      active_staff_ids: activeStaff.map((s) => s.id),
    });

    const log = (level, message, role = "system") => {
      emitWs({
        type: "cli_log",
        session_id: sid,
        level,
        role,
        message,
        timestamp: new Date().toTimeString().slice(0, 8),
      });
    };

    try {
      emitWs({
        type: "stage_change",
        session_id: sid,
        stage: "manager_splitting",
        message: `[${store.activeTeam.name}] 팀장이 필요한 핵심 인원과 선행·후속 순서를 설계하고 있습니다...`,
      });
      activeStaff.forEach((s) =>
        emitWs({ type: "staff_status", session_id: sid, role_id: s.id, status: "thinking", message: "업무 배정 대기 중..." })
      );

      const mem = store.memory || {};
      const memBlock = [
        mem.company_name ? `회사명: ${mem.company_name}` : "",
        mem.products_context ? `배경: ${mem.products_context}` : "",
        mem.rules_and_tone ? `보고원칙: ${mem.rules_and_tone}` : "",
      ]
        .filter(Boolean)
        .join(" / ");

      const staffCatalog = activeStaff
        .map((s) => `- id: "${s.id}" | 이름: "${s.name}" | 역할: "${s.role}" | 전문: "${s.expertise || ""}"`)
        .join("\n");

      const planPrompt = `당신은 회사의 지능형 총괄 팀장입니다.
토큰을 최소화하고 유기적으로 협업하도록 아래 지시에 **꼭 필요한 핵심 팀원만 선별(1~4명)**하고 **선행 조사(phase 1) → 후속 기획·작성(phase 2)** 순서를 배정하세요.
${memBlock ? `[회사 원칙] ${memBlock}\n` : ""}
[업무 지시]
${instruction}

[가용 팀원 (${activeStaff.length}명)]
${staffCatalog}

규칙:
1. 관련 없는 팀원은 제외하여 토큰을 절약하세요. 단순 주제는 1~2명, 일반 보고서는 2~4명만 선택하세요.
2. 먼저 자료·시장·가격·팩트를 조사할 직원은 "phase": 1, 그 결과를 이어받아 전략·기획·구성을 작성할 직원은 "phase": 2 ("depends_on": ["선행id"])로 지정하세요.
3. 순수 JSON 배열만 출력하세요:
[{"role":"직원id","phase":1,"depends_on":[],"target_chars":800,"task":"구체적 핵심 과업"}]`;

      const splitRes = await callCloudLLM(planPrompt);
      if (store.cancelRequested) throw new Error("사용자에 의해 중지되었습니다.");

      let parsedPlan = extractJsonBlock(splitRes.text, true);
      let assignments = [];
      if (Array.isArray(parsedPlan)) {
        const seen = new Set();
        parsedPlan.forEach((it) => {
          if (it && staffMap[it.role] && !seen.has(it.role) && it.task) {
            seen.add(it.role);
            assignments.push({
              role: it.role,
              phase: Math.max(1, Math.min(3, parseInt(it.phase, 10) || 1)),
              depends_on: Array.isArray(it.depends_on) ? it.depends_on.filter((d) => staffMap[d]) : [],
              target_chars: Math.max(450, Math.min(1100, parseInt(it.target_chars, 10) || 850)),
              task: String(it.task).trim(),
            });
          }
        });
      }
      if (!assignments.length) {
        const pick = activeStaff.slice(0, Math.min(2, activeStaff.length));
        assignments = pick.map((s, idx) => ({
          role: s.id,
          phase: idx + 1,
          depends_on: idx > 0 ? [pick[0].id] : [],
          target_chars: 850,
          task: `${s.name} 관점에서 핵심 내용을 조사·정리하세요.`,
        }));
      }

      const assignedSet = new Set(assignments.map((a) => a.role));
      let skippedCount = 0;
      activeStaff.forEach((s) => {
        if (!assignedSet.has(s.id)) {
          skippedCount += 1;
          emitWs({
            type: "staff_status",
            session_id: sid,
            role_id: s.id,
            status: "skipped",
            assigned_task: "이번 업무 투입 제외 (토큰 절약)",
            message: "이번 업무 투입 제외 (토큰 절약)",
          });
        }
      });

      emitWs({ type: "tasks_assigned", session_id: sid, assignments });

      const phasesMap = {};
      assignments.forEach((a) => {
        phasesMap[a.phase] = phasesMap[a.phase] || [];
        phasesMap[a.phase].push(a);
      });
      const sortedPhases = Object.keys(phasesMap)
        .map((n) => parseInt(n, 10))
        .sort((a, b) => a - b);

      if (sortedPhases.length > 1) {
        sortedPhases.slice(1).forEach((p) => {
          phasesMap[p].forEach((a) => {
            emitWs({
              type: "staff_status",
              session_id: sid,
              role_id: a.role,
              status: "queued",
              assigned_task: `[${p}단계 후속] ${a.task}`,
              message: "선행 조사 완료 후 이어서 시작합니다.",
            });
          });
        });
      }

      log("info", `총 ${activeStaff.length}명 중 핵심 ${assignments.length}명 선발 (${sortedPhases.length}단계 진행, ${skippedCount}명 절약 제외)`, "manager");

      const resultsByRole = {};
      const staffResults = [];
      const handoffEdges = [];

      for (let idx = 0; idx < sortedPhases.length; idx++) {
        if (store.cancelRequested) throw new Error("사용자에 의해 중지되었습니다.");
        const pNum = sortedPhases[idx];
        const pItems = phasesMap[pNum];
        const names = pItems.map((a) => staffMap[a.role].name).join(", ");
        emitWs({
          type: "stage_change",
          session_id: sid,
          stage: "staff_working",
          message:
            sortedPhases.length > 1
              ? `[${idx + 1}/${sortedPhases.length}단계] ${names} 작업 중...`
              : `선별 인원 ${pItems.length}명(${names}) 작업 중...`,
        });

        const phasePromises = pItems.map(async (item) => {
          const member = staffMap[item.role];
          const t0 = Date.now() / 1000;
          const prefix = sortedPhases.length > 1 ? `[${idx + 1}/${sortedPhases.length}단계] ` : "";

          let upRoles = (item.depends_on || []).filter((r) => resultsByRole[r] && resultsByRole[r].success);
          if (!upRoles.length && idx > 0) {
            const prevP = sortedPhases[idx - 1];
            upRoles = phasesMap[prevP].map((x) => x.role).filter((r) => resultsByRole[r] && resultsByRole[r].success);
          }
          const upstreamDigest = upRoles
            .map((r) => `- [${resultsByRole[r].name} 핵심 결과]\n${String(resultsByRole[r].output || "").slice(0, 650)}`)
            .join("\n\n");

          if (upRoles.length) {
            handoffEdges.push({
              from_roles: upRoles,
              to_role: item.role,
              shared_summary: `선행 ${upRoles.length}명 조사 결과 핵심 요약 전달`,
              instruction: item.task,
            });
          }

          emitWs({
            type: "staff_status",
            session_id: sid,
            role_id: item.role,
            status: "working",
            assigned_task: `${prefix}${item.task}`,
            started_at: t0,
            used_engine: store.config.gemini_api_key ? "gemini" : "cloud",
            used_model: store.config.gemini_api_key ? store.config.gemini_model || "gemini-2.5-flash" : "cloud-smart",
          });

          const staffSys = `${member.name} (${member.role}). ${member.system_prompt} 인사말·끝인사·AI 상투어 없이 실제 사람이 읽는 자연스러운 실무 보고서 문체와 표로 간결하게(${item.target_chars}자 이내) 작성하세요.`;
          const staffUser = `${memBlock ? `[회사 기준] ${memBlock}\n` : ""}${upstreamDigest ? `[선행 팀원 조사 결과 — 중복 조사 금지, 이를 바탕으로 발전시키세요]\n${upstreamDigest}\n\n` : ""}[전체 목표]\n${instruction}\n\n[담당 과업]\n${item.task}`;

          try {
            const llmOut = await callCloudLLM(staffUser, staffSys);
            const dur = Math.max(1, Math.round((Date.now() / 1000 - t0) * 10) / 10);
            const rec = {
              role_id: item.role,
              name: member.name,
              role: member.role,
              avatar: member.avatar,
              phase: pNum,
              assigned_task: item.task,
              success: true,
              output: llmOut.text,
              error: "",
              duration_sec: dur,
              used_engine: llmOut.engine,
              used_model: llmOut.model,
            };
            emitWs({
              type: "staff_status",
              session_id: sid,
              role_id: item.role,
              status: "done",
              assigned_task: `${prefix}${item.task}`,
              duration_sec: dur,
              output: llmOut.text,
              used_engine: llmOut.engine,
              used_model: llmOut.model,
            });
            return rec;
          } catch (err) {
            const dur = Math.max(1, Math.round((Date.now() / 1000 - t0) * 10) / 10);
            const rec = {
              role_id: item.role,
              name: member.name,
              role: member.role,
              avatar: member.avatar,
              phase: pNum,
              assigned_task: item.task,
              success: false,
              output: "",
              error: err.message,
              duration_sec: dur,
            };
            emitWs({
              type: "staff_status",
              session_id: sid,
              role_id: item.role,
              status: "error",
              assigned_task: `${prefix}${item.task}`,
              duration_sec: dur,
              error: err.message,
            });
            return rec;
          }
        });

        const pRes = await Promise.all(phasePromises);
        pRes.forEach((r) => {
          resultsByRole[r.role_id] = r;
          staffResults.push(r);
        });
      }

      let handoffRecord = null;
      if (handoffEdges.length) {
        handoffRecord = {
          manager_review: `총 ${activeStaff.length}명 중 핵심 ${assignments.length}명을 선별해 ${sortedPhases.length}단계 선행·후속 협업으로 처리했습니다. (${skippedCount}명 호출 절약)`,
          shared_context: "선행 조사 핵심 요약만 후속 담당자에게 압축 전달하여 정합성과 토큰 효율을 높였습니다.",
          handoffs: handoffEdges,
        };
        emitWs({ type: "handoff_plan", session_id: sid, ...handoffRecord });
      }

      const okResults = staffResults.filter((r) => r.success && r.output);
      if (!okResults.length) {
        throw new Error("팀원 응답을 가져오지 못했습니다. 잠시 후 다시 실행해 주세요.");
      }

      let finalReport = "";
      if (okResults.length === 1) {
        finalReport = okResults[0].output;
      } else {
        emitWs({
          type: "stage_change",
          session_id: sid,
          stage: "manager_synthesizing",
          message: "팀장이 결과를 종합해 최종 보고서를 완성하고 있습니다...",
        });
        const merged = okResults
          .map((r) => `### [${r.name}]\n${String(r.output || "").slice(0, 1400)}`)
          .join("\n\n---\n\n");
        const synthSys =
          "당신은 유능한 수석 총괄 매니저입니다. 팀원 조사·기획 내용을 하나로 녹여 챗봇 인사말이나 AI 상투어 없이 임원·고객에게 바로 제출할 수 있는 자연스럽고 품격 있는 정식 한국어 마크다운 보고서(표·핵심수치·결론 포함)로 완성하세요.";
        const synthRes = await callCloudLLM(`[요청사항]\n${instruction}\n\n[팀원별 핵심 원고]\n${merged}`, synthSys);
        finalReport = synthRes.text || okResults.map((r) => r.output).join("\n\n");
      }

      const totalSec = Math.max(1, Math.round((Date.now() - startTs) / 100) / 10);
      const sessionRecord = {
        session_id: sid,
        created_at: createdAt,
        status: "completed",
        ceo_instruction: instruction,
        total_duration_sec: totalSec,
        assignments,
        handoff_plan: handoffRecord,
        staff_results: staffResults,
        final_report: finalReport,
        deliverables: [
          { format: "html", label: "웹/PDF 인쇄용 보고서 (.html)", url: `/api/history/${sid}/html` },
          { format: "docx", label: "Word 호환 문서 (.doc)", url: `/api/history/${sid}/docx` },
        ],
      };

      store.history.unshift(sessionRecord);
      store.history = store.history.slice(0, 40);
      writeLS(LS_KEYS.history, store.history);
      if (db && userEmail) {
        try {
          await db.collection("workspaces").doc(userEmail).collection("history").doc(sid).set(sessionRecord);
        } catch { }
      }

      emitWs({
        type: "pipeline_completed",
        session_id: sid,
        total_duration_sec: totalSec,
        final_report: finalReport,
        deliverables: sessionRecord.deliverables,
      });
    } catch (err) {
      emitWs({ type: "pipeline_error", session_id: sid, error: err.message || "실행 중 오류 발생" });
    } finally {
      store.running = false;
    }
  }

  function buildPrintableHtml(record) {
    const bodyHtml =
      window.marked && typeof window.marked.parse === "function"
        ? window.marked.parse(record.final_report || "")
        : `<pre>${record.final_report || ""}</pre>`;
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"/><title>보고서 - ${record.session_id}</title>
<style>body{font-family:-apple-system,BlinkMacSystemFont,"Pretendard",sans-serif;max-width:840px;margin:40px auto;padding:0 24px;color:#111;line-height:1.7;}
h1,h2,h3{color:#000;margin-top:1.4em;}h1{border-bottom:2px solid #111;padding-bottom:8px;}
table{width:100%;border-collapse:collapse;margin:16px 0;}th,td{border:1px solid #ccc;padding:8px 10px;text-align:left;}th{background:#f4f4f5;}
blockquote{border-left:3px solid #333;padding-left:12px;color:#444;margin:12px 0;}</style></head><body>${bodyHtml}</body></html>`;
  }

  function jsonResponse(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }

  function listDepartments() {
    const items = Object.entries(BUILTIN_PRESETS).map(([k, v]) => ({
      id: k,
      name: v.label,
      icon: "•",
      description: `기본 부서 (${v.staff.length}명)`,
      staff_count: v.staff.length,
      is_custom: false,
      is_active: store.activeTeam.id === k,
    }));
    store.customDepts.forEach((d) => {
      items.push({
        id: d.id,
        name: d.name,
        icon: d.icon || "•",
        description: d.description || "",
        staff_count: (d.staff || []).length,
        is_custom: true,
        is_active: store.activeTeam.id === d.id,
      });
    });
    return items;
  }

  // Handle all `/api/...` routes locally in browser when in Cloud Standalone Mode
  async function handleServerlessFetch(rawPath, init = {}) {
    const method = (init.method || "GET").toUpperCase();
    const qIdx = rawPath.indexOf("?");
    const path = qIdx >= 0 ? rawPath.slice(0, qIdx) : rawPath;
    let body = {};
    if (init.body && typeof init.body === "string") {
      try {
        body = JSON.parse(init.body);
      } catch { }
    }

    if (path === "/api/health") {
      const hasKey = Boolean((store.config.gemini_api_key || "").trim());
      const honestModelLabel = hasKey
        ? `Gemini · ${store.config.gemini_model || "gemini-2.5-flash"}`
        : "웹 클라우드 (맥 꺼짐 · 자동대체)";
      return jsonResponse({
        status: "ok",
        pipeline_running: store.running,
        cli: {
          engine: hasKey ? "gemini" : "agy",
          agy_available: true,
          agy_model: honestModelLabel,
          agy_effort: "",
          agy_path: "cloud-serverless",
          authenticated: true,
          account: userEmail || "웹 단독 모드",
          agy_models: [
            { id: "gemini-4-neon-high", label: "Gemini 4 Neon (High)" },
            { id: "gemini-4-neon-xhigh", label: "Gemini 4 Neon (XHigh)" },
            { id: "gemini-4-neon-medium", label: "Gemini 4 Neon (Medium)" },
            { id: "gemini-4-neon-low", label: "Gemini 4 Neon (Low)" },
            { id: "gemini-4-hydrogen-high", label: "Gemini 4 Hydrogen (High)" },
            { id: "gemini-4-hydrogen-xhigh", label: "Gemini 4 Hydrogen (XHigh)" },
            { id: "gemini-4-hydrogen-medium", label: "Gemini 4 Hydrogen (Medium)" },
            { id: "gemini-4-hydrogen-low", label: "Gemini 4 Hydrogen (Low)" },
            { id: "gemini-4-carbon-high", label: "Gemini 4 Carbon (High)" },
            { id: "gemini-4-carbon-medium", label: "Gemini 4 Carbon (Medium)" },
            { id: "gemini-4-carbon-low", label: "Gemini 4 Carbon (Low)" },
            { id: "gemini-4-argon-high", label: "Gemini 4 Argon (High)" },
            { id: "gemini-4-argon-medium", label: "Gemini 4 Argon (Medium)" },
            { id: "gemini-4-argon-low", label: "Gemini 4 Argon (Low)" },
            { id: "gemini-pro-orchestrator-neon", label: "Orchestrator (Neon)" },
            { id: "gemini-pro-orchestrator", label: "Orchestrator (Carbon)" },
            { id: "gemini-pro-orchestrator-argon", label: "Orchestrator (Argon)" },
            { id: "gemini-3.8-flash-high", label: "Gemini 3.8 Flash (High)" },
            { id: "gemini-3.8-flash-medium", label: "Gemini 3.8 Flash (Medium)" },
            { id: "gemini-3.8-flash-low", label: "Gemini 3.8 Flash (Low)" },
            { id: "claude-opus-5-5-high", label: "Claude Opus 5.5 (High)" },
            { id: "claude-opus-5-5-medium", label: "Claude Opus 5.5 (Medium)" },
            { id: "claude-opus-5-5-low", label: "Claude Opus 5.5 (Low)" },
            { id: "claude-sonnet-5-5-high", label: "Claude Sonnet 5.5 (High)" },
            { id: "claude-sonnet-5-5-medium", label: "Claude Sonnet 5.5 (Medium)" },
            { id: "claude-sonnet-5-5-low", label: "Claude Sonnet 5.5 (Low)" },
            { id: "gpt-oss-120b-medium", label: "GPT-OSS 120B (Medium)" },
          ],
          ollama_models: [],
        },
      });
    }

    if (path === "/api/config") {
      if (method === "GET") return jsonResponse(store.config);
      store.config = { ...store.config, ...body };
      writeLS(LS_KEYS.config, store.config);
      await saveCloudState("settings", { config: store.config, memory: store.memory });
      return jsonResponse(store.config);
    }

    if (path === "/api/company-memory") {
      if (method === "GET") return jsonResponse(store.memory);
      store.memory = { ...store.memory, ...body };
      writeLS(LS_KEYS.memory, store.memory);
      await saveCloudState("settings", { config: store.config, memory: store.memory });
      return jsonResponse(store.memory);
    }

    if (path === "/api/staff") {
      if (method === "GET") return jsonResponse(store.staff);
      if (method === "POST") {
        const nm = { ...body, enabled: body.enabled !== false };
        store.staff.push(nm);
        writeLS(LS_KEYS.staff, store.staff);
        await saveCloudState("roster", { staff: store.staff, activeTeam: store.activeTeam });
        return jsonResponse(nm);
      }
    }

    if (path === "/api/staff/active-team") {
      const activeCnt = store.staff.filter((s) => s.enabled).length;
      return jsonResponse({
        id: store.activeTeam.id,
        name: store.activeTeam.name,
        active_count: activeCnt,
        total_count: store.staff.length,
      });
    }

    if (path === "/api/staff/bulk" && method === "PUT") {
      if (!Array.isArray(body.staff) || !body.staff.length) {
        return jsonResponse({ detail: "최소 1명 이상의 팀원이 필요합니다." }, 400);
      }
      store.staff = body.staff.map((s, idx) => ({
        id: String(s.id || `member_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, "_"),
        name: s.name || `팀원 ${idx + 1}`,
        role: s.role || "Specialist",
        avatar: s.avatar || "•",
        color: s.color || "indigo",
        enabled: s.enabled !== false,
        expertise: s.expertise || "",
        max_chars: Number(s.max_chars) || 900,
        system_prompt: s.system_prompt || `당신은 ${s.name || "전문가"}입니다.`,
      }));
      const baseName = String(store.activeTeam.name || "맞춤 팀").replace(" (편집됨)", "");
      store.activeTeam = { id: "custom_edited", name: `${baseName} (편집됨)` };
      writeLS(LS_KEYS.staff, store.staff);
      writeLS(LS_KEYS.activeTeam, store.activeTeam);
      await saveCloudState("roster", { staff: store.staff, activeTeam: store.activeTeam });
      return jsonResponse(store.staff);
    }

    if (path === "/api/staff/reset" && method === "POST") {
      store.staff = JSON.parse(JSON.stringify(BUILTIN_PRESETS.default_general.staff));
      store.activeTeam = { id: "default_general", name: BUILTIN_PRESETS.default_general.label };
      writeLS(LS_KEYS.staff, store.staff);
      writeLS(LS_KEYS.activeTeam, store.activeTeam);
      await saveCloudState("roster", { staff: store.staff, activeTeam: store.activeTeam });
      return jsonResponse(store.staff);
    }

    if (path === "/api/staff/team-chat" && method === "POST") {
      const curStaff = (body.current_draft && body.current_draft.staff) || store.staff;
      const histTxt = (body.messages || [])
        .slice(-8)
        .map((m) => `${m.role === "user" ? "사용자" : "설계사"}: ${m.content}`)
        .join("\n");
      const prompt = `현재 팀 구성:\n${JSON.stringify(curStaff)}\n\n대화:\n${histTxt}\n\n요청대로 팀원을 추가·삭제·수정해 반드시 순수 JSON 객체만 출력하세요:\n{"reply":"친절한 한국어 변경 요약","staff":[{"id":"member_1","name":"직무명","role":"영문직함","avatar":"🔍","enabled":true,"expertise":"키워드1, 키워드2","max_chars":900,"system_prompt":"실무 한국어 지침"}]}`;
      const res = await callCloudLLM(prompt);
      const parsed = extractJsonBlock(res.text, false);
      if (parsed && Array.isArray(parsed.staff)) {
        return jsonResponse({ reply: parsed.reply || "팀 구성을 수정했습니다.", staff: parsed.staff, used_engine: res.engine, used_model: res.model });
      }
      return jsonResponse({ reply: res.text, staff: curStaff, used_engine: res.engine, used_model: res.model });
    }

    if (path === "/api/staff/assistant-chat" && method === "POST") {
      const histTxt = (body.messages || []).slice(-8).map((m) => `${m.role}: ${m.content}`).join("\n");
      const prompt = `대화:\n${histTxt}\n\n요청에 맞는 직원 프로필을 순수 JSON으로만 출력하세요:\n{"reply":"설명","staff_draft":{"id":"custom_staff","name":"이름","role":"직책","avatar":"👤","expertise":"전문분야","max_chars":900,"system_prompt":"한국어 실무 프롬프트"}}`;
      const res = await callCloudLLM(prompt);
      const parsed = extractJsonBlock(res.text, false);
      return jsonResponse({
        reply: (parsed && parsed.reply) || res.text,
        staff_draft: (parsed && parsed.staff_draft) || body.current_draft,
      });
    }

    const staffIdMatch = path.match(/^\/api\/staff\/([^/]+)$/);
    if (staffIdMatch) {
      const targetId = decodeURIComponent(staffIdMatch[1]);
      if (method === "PUT") {
        const idx = store.staff.findIndex((s) => s.id === targetId);
        if (idx < 0) return jsonResponse({ detail: "팀원을 찾을 수 없습니다." }, 404);
        store.staff[idx] = { ...store.staff[idx], ...body };
        writeLS(LS_KEYS.staff, store.staff);
        await saveCloudState("roster", { staff: store.staff, activeTeam: store.activeTeam });
        return jsonResponse(store.staff[idx]);
      }
      if (method === "DELETE") {
        store.staff = store.staff.filter((s) => s.id !== targetId);
        writeLS(LS_KEYS.staff, store.staff);
        await saveCloudState("roster", { staff: store.staff, activeTeam: store.activeTeam });
        return jsonResponse({ deleted: targetId });
      }
    }

    if (path === "/api/departments") {
      if (method === "GET") return jsonResponse(listDepartments());
      if (method === "POST") {
        const cleanId = String(body.id || `dept_${Date.now().toString(36)}`).replace(/[^a-zA-Z0-9_-]/g, "_");
        const rec = {
          id: cleanId,
          name: body.name || "새 부서",
          icon: body.icon || "•",
          description: body.description || "",
          staff: body.staff || [],
        };
        store.customDepts = [rec, ...store.customDepts.filter((d) => d.id !== cleanId)];
        writeLS(LS_KEYS.depts, store.customDepts);
        await saveCloudState("departments", { items: store.customDepts });
        if (body.activate !== false && rec.staff.length) {
          store.staff = JSON.parse(JSON.stringify(rec.staff)).map((s) => ({ ...s, enabled: true }));
          store.activeTeam = { id: cleanId, name: rec.name };
          writeLS(LS_KEYS.staff, store.staff);
          writeLS(LS_KEYS.activeTeam, store.activeTeam);
          await saveCloudState("roster", { staff: store.staff, activeTeam: store.activeTeam });
        }
        return jsonResponse(rec);
      }
    }

    if (path === "/api/departments/assistant-chat" && method === "POST") {
      const histTxt = (body.messages || []).slice(-8).map((m) => `${m.role}: ${m.content}`).join("\n");
      const prompt = `현재 초안: ${JSON.stringify(body.current_draft || null)}\n대화:\n${histTxt}\n\n요청에 맞는 부서와 팀원 구성을 순수 JSON으로만 출력하세요:\n{"reply":"요약 설명","department_draft":{"id":"new_dept","name":"부서명","icon":"🏢","description":"설명","staff":[{"id":"m1","name":"담당자","role":"Role","avatar":"🔍","expertise":"전문성","max_chars":900,"system_prompt":"한국어 실무 프롬프트"}]}}`;
      const res = await callCloudLLM(prompt);
      const parsed = extractJsonBlock(res.text, false);
      return jsonResponse({
        reply: (parsed && parsed.reply) || res.text,
        department_draft: (parsed && parsed.department_draft) || body.current_draft,
        used_engine: res.engine,
        used_model: res.model,
      });
    }

    const deptActivateMatch = path.match(/^\/api\/departments\/([^/]+)\/activate$/);
    if (deptActivateMatch && method === "POST") {
      const did = decodeURIComponent(deptActivateMatch[1]);
      if (BUILTIN_PRESETS[did]) {
        store.staff = JSON.parse(JSON.stringify(BUILTIN_PRESETS[did].staff));
        store.activeTeam = { id: did, name: BUILTIN_PRESETS[did].label };
      } else {
        const found = store.customDepts.find((d) => d.id === did);
        if (!found) return jsonResponse({ detail: "부서를 찾을 수 없습니다." }, 404);
        store.staff = JSON.parse(JSON.stringify(found.staff || [])).map((s) => ({ ...s, enabled: true }));
        store.activeTeam = { id: did, name: found.name };
      }
      writeLS(LS_KEYS.staff, store.staff);
      writeLS(LS_KEYS.activeTeam, store.activeTeam);
      await saveCloudState("roster", { staff: store.staff, activeTeam: store.activeTeam });
      return jsonResponse(store.staff);
    }

    const deptDetailMatch = path.match(/^\/api\/departments\/([^/]+)$/);
    if (deptDetailMatch) {
      const did = decodeURIComponent(deptDetailMatch[1]);
      if (method === "GET") {
        if (BUILTIN_PRESETS[did]) {
          return jsonResponse({ id: did, name: BUILTIN_PRESETS[did].label, icon: "•", description: "", staff: BUILTIN_PRESETS[did].staff, is_custom: false });
        }
        const found = store.customDepts.find((d) => d.id === did);
        return found ? jsonResponse({ ...found, is_custom: true }) : jsonResponse({ detail: "없음" }, 404);
      }
      if (method === "DELETE") {
        store.customDepts = store.customDepts.filter((d) => d.id !== did);
        writeLS(LS_KEYS.depts, store.customDepts);
        await saveCloudState("departments", { items: store.customDepts });
        return jsonResponse({ deleted: did });
      }
    }

    if (path === "/api/projects/current") {
      return jsonResponse({
        ...store.runtimeSnapshot,
        draft_instruction: store.draftInstruction,
        running: store.running,
        latest_history_id: store.history[0] ? store.history[0].session_id : null,
        active_department: store.activeTeam,
      });
    }

    if (path === "/api/projects/run" && method === "POST") {
      setTimeout(() => {
        runServerlessOrchestration(body).catch(() => { });
      }, 20);
      return jsonResponse({ status: "started" });
    }

    if (path === "/api/projects/cancel" && method === "POST") {
      store.cancelRequested = true;
      store.running = false;
      return jsonResponse({ status: "cancelled" });
    }

    const qaMatch = path.match(/^\/api\/projects\/([^/]+)\/qa$/);
    if (qaMatch && method === "POST") {
      const sid = decodeURIComponent(qaMatch[1]);
      const rec = store.history.find((h) => h.session_id === sid) || store.history[0];
      const ctx = rec ? rec.final_report : store.runtimeSnapshot.partial_report || "";
      const prompt = `[보고서 원문]\n${String(ctx).slice(0, 6000)}\n\n[사용자 질문]\n${body.question || ""}\n\n위 보고서를 바탕으로 핵심만 쉽고 명확하게 한국어로 답변하세요.`;
      const res = await callCloudLLM(prompt);
      return jsonResponse({ answer: res.text, used_engine: res.engine, used_model: res.model });
    }

    const rerunMatch = path.match(/^\/api\/projects\/([^/]+)\/rerun-staff$/);
    if (rerunMatch && method === "POST") {
      const sid = decodeURIComponent(rerunMatch[1]);
      const rec = store.history.find((h) => h.session_id === sid) || store.history[0];
      const member = store.staff.find((s) => s.id === body.role_id) || store.staff[0];
      if (rec && member) {
        const res = await callCloudLLM(`[기존 요청]\n${rec.ceo_instruction}\n\n[추가 수정 지시]\n${body.feedback_instruction}`, member.system_prompt);
        emitWs({
          type: "staff_status",
          session_id: sid,
          role_id: member.id,
          status: "done",
          assigned_task: body.feedback_instruction,
          output: res.text,
          duration_sec: 3,
        });
      }
      return jsonResponse({ status: "ok" });
    }

    if (path === "/api/workspace/sync-instruction" && method === "POST") {
      store.draftInstruction = String(body.instruction || "");
      localStorage.setItem(LS_KEYS.draft, store.draftInstruction);
      await saveCloudState("draft", { instruction: store.draftInstruction });
      return jsonResponse({ status: "ok" });
    }

    if (path === "/api/history") {
      return jsonResponse(
        store.history.map((h) => ({
          session_id: h.session_id,
          created_at: h.created_at,
          status: h.status || "completed",
          ceo_instruction: h.ceo_instruction,
          total_duration_sec: h.total_duration_sec || 0,
        }))
      );
    }

    const histExportMatch = path.match(/^\/api\/history\/([^/]+)\/(html|docx|pptx|xlsx|xlsx-preview)$/);
    if (histExportMatch) {
      const sid = decodeURIComponent(histExportMatch[1]);
      const fmt = histExportMatch[2];
      const rec = store.history.find((h) => h.session_id === sid) || store.history[0];
      if (!rec) return jsonResponse({ detail: "보고서 없음" }, 404);
      if (fmt === "xlsx-preview") {
        return jsonResponse({ sheets: [{ name: "요약", rows: [["세션", sid], ["지시사항", rec.ceo_instruction]] }] });
      }
      const htmlDoc = buildPrintableHtml(rec);
      const mime = fmt === "docx" ? "application/msword" : "text/html;charset=utf-8";
      return new Response(htmlDoc, { status: 200, headers: { "Content-Type": mime } });
    }

    const histDetailMatch = path.match(/^\/api\/history\/([^/]+)$/);
    if (histDetailMatch) {
      const sid = decodeURIComponent(histDetailMatch[1]);
      if (method === "GET") {
        const rec = store.history.find((h) => h.session_id === sid);
        return rec ? jsonResponse(rec) : jsonResponse({ detail: "기록을 찾을 수 없습니다." }, 404);
      }
      if (method === "DELETE") {
        store.history = store.history.filter((h) => h.session_id !== sid);
        writeLS(LS_KEYS.history, store.history);
        if (db && userEmail) {
          try {
            await db.collection("workspaces").doc(userEmail).collection("history").doc(sid).delete();
          } catch { }
        }
        return jsonResponse({ deleted: sid });
      }
    }

    if (path.startsWith("/api/autopilot")) {
      return jsonResponse(store.autopilot);
    }

    if (path === "/api/system/upgrade-chat") {
      if (method === "GET") return jsonResponse({ history: [] });
      if (method === "POST") {
        return jsonResponse({
          reply: "현재 **내 컴퓨터 서버 없이 작동하는 '웹 단독 클라우드 모드'**로 연결되어 있습니다.\n\n팀 구성 변경(`팀 편집`), 새 부서 신설(`+ 새 부서`), 업무 지시 및 보고서 생성은 지금 웹 단독 모드에서도 100% 바로 작동합니다! 원본 소스코드 자체를 수정해 GitHub에 푸시하는 작업은 내 맥이 켜져 있을 때 자동 연동됩니다.",
          changed_files: [],
          deployed: false,
        });
      }
      return jsonResponse({ status: "cleared" });
    }

    if (path.startsWith("/api/logs")) {
      return jsonResponse({ lines: ["[cloud] 웹 단독 클라우드 모드로 정상 실행 중입니다 (로컬 서버 불필요)."] });
    }

    return jsonResponse({ status: "ok" });
  }

  // Patch fetch & WebSocket ONLY when running in Serverless Cloud Mode (`__CREWDECK_STANDALONE_MODE`)
  const origFetch = window.fetch.bind(window);
  const OrigWebSocket = window.WebSocket;

  window.enableCrewDeckStandaloneMode = function () {
    window.__CREWDECK_STANDALONE_MODE = true;
    window.__CREWDECK_BACKEND_URL = "";
  };

  window.fetch = async function (input, init = {}) {
    if (typeof input === "string") {
      const apiIdx = input.indexOf("/api/");
      if (window.__CREWDECK_STANDALONE_MODE && (apiIdx === 0 || (apiIdx > 0 && input.startsWith(window.location.origin)))) {
        return handleServerlessFetch(input.slice(apiIdx), init);
      }
      // Automatic live fallback: if Mac tunnel disconnects while app is open, switch seamlessly to Cloud Serverless!
      if (!window.__CREWDECK_STANDALONE_MODE && apiIdx > 0 && input.includes(".trycloudflare.com/api/")) {
        try {
          const resp = await origFetch(input, init);
          if (resp.status === 530 || resp.status === 502) {
            window.enableCrewDeckStandaloneMode();
            return handleServerlessFetch(input.slice(apiIdx), init);
          }
          return resp;
        } catch {
          window.enableCrewDeckStandaloneMode();
          return handleServerlessFetch(input.slice(apiIdx), init);
        }
      }
    }
    return origFetch(input, init);
  };

  window.crewdeckDownloadServerless = async function (sid, fmt) {
    const rec = store.history.find((h) => h.session_id === sid) || store.history[0];
    if (!rec) return;
    const htmlDoc = buildPrintableHtml(rec);
    const ext = fmt === "docx" ? "doc" : "html";
    const mime = fmt === "docx" ? "application/msword" : "text/html;charset=utf-8";
    const blob = new Blob(["\ufeff", htmlDoc], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `CrewDeck_${sid}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  class ServerlessWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.onopen = null;
      this.onmessage = null;
      this.onclose = null;
      this.onerror = null;
      wsClients.add(this);
      setTimeout(() => {
        this.readyState = 1;
        if (typeof this.onopen === "function") this.onopen({});
      }, 30);
    }
    send(raw) {
      if (raw === "ping") {
        if (typeof this.onmessage === "function") {
          this.onmessage({ data: JSON.stringify({ type: "pong" }) });
        }
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.type === "instruction_sync") {
          store.draftInstruction = String(parsed.instruction || "");
          localStorage.setItem(LS_KEYS.draft, store.draftInstruction);
          saveCloudState("draft", { instruction: store.draftInstruction });
        }
      } catch { }
    }
    close() {
      this.readyState = 3;
      wsClients.delete(this);
    }
  }

  window.WebSocket = function (url, protocols) {
    if (window.__CREWDECK_STANDALONE_MODE && String(url).includes("/ws")) {
      return new ServerlessWebSocket(url);
    }
    return protocols ? new OrigWebSocket(url, protocols) : new OrigWebSocket(url);
  };
  window.WebSocket.OPEN = 1;
  window.WebSocket.CONNECTING = 0;
  window.WebSocket.CLOSING = 2;
  window.WebSocket.CLOSED = 3;
})();
