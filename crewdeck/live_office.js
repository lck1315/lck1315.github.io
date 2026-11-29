/* CrewDeck Live Animated Character Office (60fps Interactive Chibi Virtual Company + Live Inspector) */
(function () {
  const modal = document.getElementById("modal-live-office");
  const canvas = document.getElementById("live-office-canvas");
  if (!modal || !canvas) return;

  const ctx = canvas.getContext("2d");
  const btnOpenTop = document.getElementById("btn-open-live-office");
  const btnOpenInline = document.getElementById("btn-open-live-office-inline");
  const btnClose = document.getElementById("btn-close-live-office");
  const btnOverviewTab = document.getElementById("btn-lo-overview-tab");
  const btnBackOverview = document.getElementById("btn-lo-back-overview");
  const charStrip = document.getElementById("lo-char-strip");
  const teamBadge = document.getElementById("lo-team-badge");
  const teamSelect = document.getElementById("lo-team-select");
  const modelPill = document.getElementById("lo-model-pill");
  const canvasProgress = document.getElementById("lo-canvas-progress");
  const btnJumpQa = document.getElementById("btn-lo-jump-qa");
  const stageTextEl = document.getElementById("lo-stage-text");
  const instrInput = document.getElementById("lo-instruction-input");
  const btnRun = document.getElementById("btn-lo-run");

  const overviewPane = document.getElementById("lo-overview-pane");
  const memberPane = document.getElementById("lo-member-pane");
  const metricStage = document.getElementById("lo-metric-stage");
  const metricActive = document.getElementById("lo-metric-active");
  const metricFlow = document.getElementById("lo-metric-flow");
  const handoffBox = document.getElementById("lo-handoff-box");
  const handoffList = document.getElementById("lo-handoff-list");
  const overviewReport = document.getElementById("lo-overview-report");
  const reportStatus = document.getElementById("lo-report-status");

  const memAvatar = document.getElementById("lo-member-avatar");
  const memName = document.getElementById("lo-member-name");
  const memBadge = document.getElementById("lo-member-badge");
  const memRole = document.getElementById("lo-member-role");
  const memTask = document.getElementById("lo-member-task");
  const memModel = document.getElementById("lo-member-model");
  const memOutput = document.getElementById("lo-member-output");

  const OUTFIT_PALETTE = [
    { shirt: "#6366f1", hair: "#27272a", acc: "glasses" },
    { shirt: "#0ea5e9", hair: "#451a03", acc: "headset" },
    { shirt: "#10b981", hair: "#1e293b", acc: "cap" },
    { shirt: "#f59e0b", hair: "#3f2718", acc: "none" },
    { shirt: "#ec4899", hair: "#291d28", acc: "bun" },
    { shirt: "#8b5cf6", hair: "#18181b", acc: "glasses" },
    { shirt: "#14b8a6", hair: "#3b2314", acc: "headset" },
    { shirt: "#f43f5e", hair: "#1f2937", acc: "none" },
  ];

  const SKIN_TONES = ["#fde2c8", "#f9d4b4", "#fce5cd", "#f5cba7"];

  let isOpen = false;
  let rafId = null;
  let uiSyncTimer = null;
  let selectedRoleId = null; // null => Overview (Manager / Company view)
  let hoveredId = null;
  let currentStageMsg = "업무 지시 대기 중";
  let lastHandoffPlan = null;

  // Dynamic simulation state
  const actors = new Map(); // id -> actor object
  const particles = []; // floating typing sparkles / steam / flying docs
  const flyingDocs = []; // { fromX, fromY, toX, toY, progress, label }
  let layout = { w: 800, h: 600, managerDesk: { x: 400, y: 88 }, meeting: { x: 400, y: 235 }, lounge: { x: 115, y: 510 }, desks: [] };

  function getAppState() {
    return window.__crewdeckState || { staff: [], officeStatus: {}, finalReportMarkdown: "", isRunning: false };
  }

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(175, Math.floor(rect.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    computeOfficeLayout(w, h);
  }

  function computeOfficeLayout(w, h) {
    const appState = getAppState();
    const activeStaff = (appState.staff || []).filter((s) => s.enabled);
    const count = Math.max(1, activeStaff.length);
    const isCompact = h < 310;

    if (isCompact) {
      // Compact 1/3 mobile stage: Manager at top-center, Meeting middle-center, Lounge left, Staff desks cleanly aligned
      const managerDesk = { x: w * 0.5, y: 46 };
      const meeting = { x: w * 0.56, y: Math.round(h * 0.43) };
      const lounge = { x: 64, y: Math.round(h * 0.45) };

      const cols = count <= 4 ? count : Math.min(4, Math.ceil(count / 2));
      const rows = Math.ceil(count / cols);
      const startY = rows > 1 ? Math.round(h * 0.61) : Math.round(h * 0.72);
      const rowGap = rows > 1 ? Math.max(46, Math.round((h - startY - 34) / Math.max(1, rows - 0.5))) : 0;
      const padX = Math.max(46, w * 0.11);
      const usableW = Math.max(140, w - padX * 2);

      const desks = activeStaff.map((s, idx) => {
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        const itemsInRow = r === rows - 1 ? count - r * cols : cols;
        const colStep = itemsInRow > 1 ? usableW / (itemsInRow - 1) : 0;
        const rowOffset = itemsInRow === 1 ? usableW * 0.5 : c * colStep;
        return {
          id: s.id,
          name: s.name,
          avatar: s.avatar || "🤖",
          x: padX + rowOffset,
          y: startY + r * rowGap,
        };
      });

      layout = { w, h, managerDesk, meeting, lounge, desks, isCompact: true };
      return;
    }

    const managerDesk = { x: w * 0.5, y: Math.max(66, h * 0.13) };
    const meeting = { x: w * 0.5, y: Math.max(155, h * 0.31) };
    const lounge = { x: Math.max(88, w * 0.16), y: h - 68 };

    const cols = count <= 2 ? count : count <= 6 ? Math.min(3, count) : Math.min(4, count);
    const rows = Math.ceil(count / cols);
    const startY = Math.max(245, h * 0.49);
    const availH = Math.max(110, h - startY - 92);
    const rowGap = rows > 1 ? Math.min(108, availH / (rows - 0.25)) : 0;
    const padX = Math.max(76, w * 0.14);
    const usableW = Math.max(160, w - padX * 2);

    const desks = activeStaff.map((s, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const itemsInRow = r === rows - 1 ? count - r * cols : cols;
      const colStep = itemsInRow > 1 ? usableW / (itemsInRow - 1) : 0;
      const rowOffset = itemsInRow === 1 ? usableW * 0.5 : c * colStep;
      return {
        id: s.id,
        name: s.name,
        avatar: s.avatar || "🤖",
        x: padX + rowOffset,
        y: startY + r * rowGap,
      };
    });

    layout = { w, h, managerDesk, meeting, lounge, desks, isCompact: false };
  }

  function getActorModelLabel(member, st = null) {
    const appState = getAppState();
    const cfg = appState.globalConfig || {};
    const mainCliText = (document.getElementById("cli-status-text")?.textContent || "").trim();
    const rawModel =
      (st && st.used_model) ||
      (member && member.model_override) ||
      cfg.agy_model ||
      mainCliText ||
      "neon";
    const clean = String(rawModel).replace(/^gemini-4-/, "").replace(/^gemini-/, "");
    return clean.length > 14 ? clean.slice(0, 13) + "…" : clean;
  }

  function syncActorsFromState() {
    const appState = getAppState();
    const activeStaff = (appState.staff || []).filter((s) => s.enabled);

    // Ensure Manager actor exists
    if (!actors.has("__manager__")) {
      actors.set("__manager__", {
        id: "__manager__",
        isManager: true,
        name: "총괄 팀장",
        avatar: "👑",
        modelTag: getActorModelLabel(null, null),
        x: layout.managerDesk.x,
        y: layout.managerDesk.y + 18,
        tx: layout.managerDesk.x,
        ty: layout.managerDesk.y + 18,
        style: { shirt: "#f4f4f5", hair: "#18181b", acc: "glasses" },
        skin: "#fde2c8",
        phase: Math.random() * 10,
        blinkTimer: 2 + Math.random() * 3,
        status: "idle",
        bubble: "팀 지휘 대기",
      });
    }
    const mgr = actors.get("__manager__");
    mgr.modelTag = getActorModelLabel(null, null);
    if (appState.isRunning) {
      const stg = currentStageMsg || "";
      if (stg.includes("배정") || stg.includes("설계") || stg.includes("검수")) {
        mgr.tx = layout.meeting.x;
        mgr.ty = layout.meeting.y - 34;
        mgr.status = "working";
        mgr.bubble = "업무 배분·지휘 중!";
      } else if (stg.includes("종합")) {
        mgr.tx = layout.managerDesk.x;
        mgr.ty = layout.managerDesk.y + 18;
        mgr.status = "working";
        mgr.bubble = "최종 보고서 작성 중!";
      } else {
        mgr.tx = layout.managerDesk.x;
        mgr.ty = layout.managerDesk.y + 18;
        mgr.status = "thinking";
        mgr.bubble = "진행 상황 모니터링";
      }
    } else {
      mgr.tx = layout.managerDesk.x;
      mgr.ty = layout.managerDesk.y + 18;
      mgr.status = appState.finalReportMarkdown ? "done" : "idle";
      mgr.bubble = appState.finalReportMarkdown ? "보고서 완성 완료!" : "업무 지시 대기";
    }

    const validIds = new Set(["__manager__"]);
    activeStaff.forEach((s, idx) => {
      validIds.add(s.id);
      const desk = layout.desks[idx] || { x: layout.w * 0.5, y: layout.h * 0.6 };
      if (!actors.has(s.id)) {
        actors.set(s.id, {
          id: s.id,
          isManager: false,
          name: s.name,
          role: s.role,
          avatar: s.avatar || "🤖",
          x: desk.x,
          y: desk.y + 18,
          tx: desk.x,
          ty: desk.y + 18,
          wanderOffset: { x: 0, y: 0 },
          wanderTimer: Math.random() * 4,
          style: OUTFIT_PALETTE[idx % OUTFIT_PALETTE.length],
          skin: SKIN_TONES[idx % SKIN_TONES.length],
          phase: Math.random() * 10,
          blinkTimer: 1.5 + Math.random() * 3.5,
          status: "idle",
          bubble: "",
        });
      }
      const actor = actors.get(s.id);
      actor.name = s.name;
      actor.role = s.role;
      actor.avatar = s.avatar || "🤖";
      actor.deskX = desk.x;
      actor.deskY = desk.y;

      const st = (appState.officeStatus || {})[s.id] || { status: "idle" };
      actor.modelTag = getActorModelLabel(s, st);
      const prevStatus = actor.status;
      actor.status = st.status || "idle";

      // Trigger cute document delivery animation when finishing a phase!
      if (prevStatus === "working" && actor.status === "done") {
        spawnFlyingDoc(desk.x, desk.y, layout.managerDesk.x, layout.managerDesk.y);
      }

      if (actor.status === "thinking") {
        // Gather around the meeting table to listen to Team Lead!
        const angle = (idx / Math.max(1, activeStaff.length)) * Math.PI + 0.15;
        actor.tx = layout.meeting.x + Math.cos(angle) * (layout.isCompact ? 48 : 68);
        actor.ty = layout.meeting.y + Math.sin(angle) * (layout.isCompact ? 18 : 26) + 8;
        actor.bubble = "💭 생각 · 분석 중";
      } else if (actor.status === "queued") {
        // Waiting near meeting table for Phase 1 colleagues to finish!
        const side = idx % 2 === 0 ? -1 : 1;
        actor.tx = layout.meeting.x + side * ((layout.isCompact ? 34 : 52) + (idx % 3) * 14);
        actor.ty = layout.meeting.y + (layout.isCompact ? 14 : 24);
        actor.bubble = "⏳ 앞단계 대기 중";
      } else if (actor.status === "skipped") {
        // Relaxing in the Coffee Lounge to save tokens!
        actor.tx = layout.lounge.x + 20 + (idx % 3) * 26 + actor.wanderOffset.x;
        actor.ty = layout.lounge.y + (idx % 2) * 12 + actor.wanderOffset.y;
        actor.bubble = "☕ 휴식 (절약)";
      } else if (actor.status === "working") {
        actor.tx = desk.x;
        actor.ty = desk.y + 18;
        const sec = st.started_at ? Math.max(0, Math.floor(Date.now() / 1000 - st.started_at)) : 0;
        const snip = (st.partial_output || "").replace(/\s+/g, " ").trim();
        actor.bubble = snip ? `⚡ ${sec}s · ${snip.slice(-11)}` : `⚡ 작업 중 (${sec}s)`;
      } else if (actor.status === "done") {
        actor.tx = desk.x;
        actor.ty = desk.y + 18;
        actor.bubble = "작성 완료 ✓";
      } else if (actor.status === "error") {
        actor.tx = desk.x;
        actor.ty = desk.y + 18;
        actor.bubble = "확인 필요!";
      } else {
        // Idle: mostly at desk with gentle micro-movement or occasional coffee visit
        actor.tx = desk.x + actor.wanderOffset.x * 0.4;
        actor.ty = desk.y + 18 + actor.wanderOffset.y * 0.3;
        actor.bubble = "";
      }
    });

    Array.from(actors.keys()).forEach((k) => {
      if (!validIds.has(k)) actors.delete(k);
    });
  }

  function spawnFlyingDoc(fx, fy, tx, ty) {
    flyingDocs.push({ fx, fy, tx, ty, p: 0 });
  }

  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawOfficeEnvironment(nowSec) {
    const { w, h, managerDesk, meeting, lounge, desks } = layout;

    // 1. Floor background + subtle architectural tiles
    ctx.fillStyle = "#0b0d13";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(255,255,255,0.028)";
    ctx.lineWidth = 1;
    const tile = 36;
    for (let x = 0; x < w; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += tile) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Top glass wall & office plants
    ctx.fillStyle = "#121520";
    ctx.fillRect(0, 0, w, 34);
    ctx.strokeStyle = "#272b3a";
    ctx.beginPath();
    ctx.moveTo(0, 34);
    ctx.lineTo(w, 34);
    ctx.stroke();

    // Whiteboard behind Manager
    drawRoundedRect(managerDesk.x - 68, 8, 136, 22, 5);
    ctx.fillStyle = "#1c2030";
    ctx.fill();
    ctx.strokeStyle = "#3f465e";
    ctx.stroke();
    ctx.fillStyle = "#d4d4d8";
    ctx.font = "600 9.5px -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("STRATEGY BOARD", managerDesk.x, 22);

    // Potted plants in corners
    drawPlant(28, 42);
    drawPlant(w - 28, 42);

    // 2. Central Meeting Zone Rug & Conference Table
    const compact = Boolean(layout.isCompact);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(meeting.x, meeting.y + 3, compact ? 76 : 108, compact ? 26 : 42, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(99, 102, 241, 0.06)";
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.stroke();

    const tw = compact ? 88 : 116;
    const th = compact ? 24 : 32;
    drawRoundedRect(meeting.x - tw / 2, meeting.y - th / 2, tw, th, 12);
    ctx.fillStyle = "#1e2230";
    ctx.fill();
    ctx.strokeStyle = "#3b4256";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.font = compact ? "600 8.5px -apple-system, sans-serif" : "600 9.5px -apple-system, sans-serif";
    ctx.fillText("회의 · 협업", meeting.x, meeting.y + 3);
    ctx.restore();

    // 3. Break & Coffee Lounge
    ctx.save();
    const lw = compact ? 105 : 175;
    const lh = compact ? 44 : 68;
    drawRoundedRect(lounge.x - (compact ? 42 : 62), lounge.y - (compact ? 22 : 36), lw, lh, 10);
    ctx.fillStyle = "rgba(255, 255, 255, 0.025)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.stroke();

    // Coffee counter + machine
    const cxOff = compact ? 36 : 52;
    const cyOff = compact ? 16 : 28;
    drawRoundedRect(lounge.x - cxOff, lounge.y - cyOff, compact ? 30 : 42, compact ? 18 : 22, 5);
    ctx.fillStyle = "#27272a";
    ctx.fill();
    ctx.fillStyle = "#e4e4e7";
    ctx.font = compact ? "10px sans-serif" : "12px sans-serif";
    ctx.fillText("☕", lounge.x - (compact ? 21 : 31), lounge.y - (compact ? 4 : 13));

    // Rising coffee steam animation
    const steamY = (nowSec * 14) % 14;
    ctx.fillStyle = `rgba(255,255,255,${0.35 - steamY / 42})`;
    ctx.beginPath();
    ctx.arc(lounge.x - (compact ? 21 : 31) + Math.sin(nowSec * 3) * 2, lounge.y - (compact ? 18 : 30) - steamY, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#71717a";
    ctx.font = compact ? "600 8px -apple-system, sans-serif" : "600 9px -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("라운지", lounge.x - (compact ? 2 : 2), lounge.y - (compact ? 5 : 15));
    ctx.restore();

    // 4. Manager Desk
    drawWorkstation(managerDesk.x, managerDesk.y, "총괄 팀장", actors.get("__manager__")?.status || "idle", true, selectedRoleId === null, nowSec);

    // 5. Staff Workstations
    desks.forEach((d) => {
      const act = actors.get(d.id);
      const st = act ? act.status : "idle";
      drawWorkstation(d.x, d.y, d.name, st, false, selectedRoleId === d.id, nowSec);
    });
  }

  function drawPlant(x, y) {
    ctx.save();
    ctx.fillStyle = "#27272a";
    ctx.beginPath();
    ctx.arc(x, y + 6, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#10b981";
    ctx.beginPath();
    ctx.arc(x - 4, y, 6, 0, Math.PI * 2);
    ctx.arc(x + 4, y + 1, 5.5, 0, Math.PI * 2);
    ctx.arc(x, y - 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWorkstation(x, y, label, status, isManager, isSelected, nowSec) {
    ctx.save();
    const dw = isManager ? 86 : 74;
    const dh = 28;

    // Subtle glow when working or selected
    if (status === "working" || isSelected) {
      ctx.beginPath();
      ctx.ellipse(x, y + 12, dw * 0.68, 28, 0, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? "rgba(255,255,255,0.09)" : "rgba(16,185,129,0.09)";
      ctx.fill();
    }

    // Ergonomic Chair back (behind actor)
    drawRoundedRect(x - 13, y + 18, 26, 14, 6);
    ctx.fillStyle = "#1f2433";
    ctx.fill();

    // Desk surface
    drawRoundedRect(x - dw / 2, y - dh / 2, dw, dh, 7);
    ctx.fillStyle = isManager ? "#232736" : "#1a1d29";
    ctx.fill();
    ctx.strokeStyle = isSelected ? "#ffffff" : status === "working" ? "#34d399" : "#32384c";
    ctx.lineWidth = isSelected ? 1.8 : 1.1;
    ctx.stroke();

    // Monitor on desk
    const mw = isManager ? 34 : 28;
    const mh = 13;
    drawRoundedRect(x - mw / 2, y - dh / 2 - 4, mw, mh, 3);
    if (status === "working") {
      ctx.fillStyle = "#064e3b";
      ctx.fill();
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // Animated code/text lines on monitor
      ctx.fillStyle = "#6ee7b7";
      const w1 = 8 + ((Math.floor(nowSec * 8) * 5) % 14);
      ctx.fillRect(x - mw / 2 + 4, y - dh / 2, w1, 2);
      ctx.fillRect(x - mw / 2 + 4, y - dh / 2 + 4, mw - 10, 2);
    } else if (status === "done") {
      ctx.fillStyle = "#0c4a6e";
      ctx.fill();
      ctx.strokeStyle = "#7dd3fc";
      ctx.stroke();
    } else {
      ctx.fillStyle = "#0f172a";
      ctx.fill();
      ctx.strokeStyle = "#475569";
      ctx.stroke();
    }

    // Small coffee mug on desk
    ctx.fillStyle = "#e4e4e7";
    ctx.beginPath();
    ctx.arc(x + dw / 2 - 10, y - 2, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawChibiActor(actor, dt, nowSec) {
    // Smooth movement interpolation
    const dx = actor.tx - actor.x;
    const dy = actor.ty - actor.y;
    const dist = Math.hypot(dx, dy);
    const isMoving = dist > 1.8;

    if (isMoving) {
      const speed = Math.min(dist, dt * 135);
      actor.x += (dx / dist) * speed;
      actor.y += (dy / dist) * speed;
      actor.phase += dt * 14;
    } else {
      actor.phase += dt * 3.5;
      actor.wanderTimer = (actor.wanderTimer || 0) - dt;
      if (actor.wanderTimer <= 0) {
        actor.wanderTimer = 2.5 + Math.random() * 3.5;
        actor.wanderOffset = { x: (Math.random() - 0.5) * 16, y: (Math.random() - 0.5) * 10 };
      }
    }

    // Blinking eyes timer
    actor.blinkTimer -= dt;
    let isBlinking = false;
    if (actor.blinkTimer <= 0) {
      isBlinking = true;
      if (actor.blinkTimer < -0.14) {
        actor.blinkTimer = 2.4 + Math.random() * 3.2;
      }
    }

    // Emit subtle sparkle particles while working
    if (actor.status === "working" && Math.random() < dt * 4.5) {
      particles.push({
        x: actor.x + (Math.random() - 0.5) * 24,
        y: actor.y - 26,
        vy: -18 - Math.random() * 12,
        life: 1.0,
        char: Math.random() < 0.5 ? "✦" : "•",
        color: actor.isManager ? "#fde68a" : "#6ee7b7",
      });
    }

    const isSelected = (actor.isManager && selectedRoleId === null) || (!actor.isManager && selectedRoleId === actor.id);
    const isHovered = hoveredId === actor.id;

    const bobY = isMoving
      ? Math.abs(Math.sin(actor.phase)) * -3.5
      : actor.status === "working"
      ? Math.sin(nowSec * 12 + actor.phase) * 1.1
      : Math.sin(nowSec * 2.2 + actor.phase) * 0.8;

    const cx = actor.x;
    const cy = actor.y + bobY;

    ctx.save();

    // Selection / Hover ring under feet
    if (isSelected || isHovered) {
      ctx.beginPath();
      ctx.ellipse(actor.x, actor.y + 13, 19, 7.5, 0, 0, Math.PI * 2);
      ctx.strokeStyle = isSelected ? "#ffffff" : "rgba(255,255,255,0.55)";
      ctx.lineWidth = isSelected ? 2 : 1.2;
      ctx.stroke();
    }

    // Drop shadow
    ctx.beginPath();
    ctx.ellipse(actor.x, actor.y + 13, 12, 4.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.48)";
    ctx.fill();

    // Cute stepping feet
    const legSwing = isMoving ? Math.sin(actor.phase) * 4 : 0;
    ctx.fillStyle = "#18181b";
    ctx.beginPath();
    ctx.arc(cx - 4.5, actor.y + 10 + legSwing * 0.5, 3.2, 0, Math.PI * 2);
    ctx.arc(cx + 4.5, actor.y + 10 - legSwing * 0.5, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Rounded Chibi Outfit Body
    drawRoundedRect(cx - 10, cy - 4, 20, 14, 7);
    ctx.fillStyle = actor.style.shirt;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Cute white collar / tie detail
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(cx - 3, cy - 3);
    ctx.lineTo(cx + 3, cy - 3);
    ctx.lineTo(cx, cy + 2);
    ctx.closePath();
    ctx.fill();

    // Cute little hands (typing fast when working, holding coffee when resting!)
    const handJitter = actor.status === "working" ? Math.sin(nowSec * 24 + actor.phase) * 2.5 : 0;
    ctx.fillStyle = actor.skin;
    ctx.beginPath();
    ctx.arc(cx - 10.5, cy + 3 + handJitter, 3, 0, Math.PI * 2);
    ctx.arc(cx + 10.5, cy + 3 - handJitter, 3, 0, Math.PI * 2);
    ctx.fill();

    // Big Cute Chibi Head
    ctx.beginPath();
    ctx.arc(cx, cy - 13, 11.5, 0, Math.PI * 2);
    ctx.fillStyle = actor.skin;
    ctx.fill();

    // Hairstyle cap/top
    ctx.beginPath();
    ctx.arc(cx, cy - 15.5, 11.8, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fillStyle = actor.style.hair;
    ctx.fill();
    if (actor.style.acc === "bun") {
      ctx.beginPath();
      ctx.arc(cx, cy - 27, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Manager Crown badge
    if (actor.isManager) {
      ctx.font = "11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("👑", cx, cy - 26);
    }

    // Rosy cheeks
    ctx.fillStyle = "rgba(244, 114, 182, 0.38)";
    ctx.beginPath();
    ctx.arc(cx - 6.5, cy - 10.5, 2.2, 0, Math.PI * 2);
    ctx.arc(cx + 6.5, cy - 10.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Expressive Eyes
    ctx.strokeStyle = "#18181b";
    ctx.fillStyle = "#18181b";
    ctx.lineWidth = 1.5;
    if (actor.status === "done") {
      // Happy ^ ^ eyes!
      ctx.beginPath();
      ctx.arc(cx - 4.2, cy - 12.5, 2.2, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 4.2, cy - 12.5, 2.2, Math.PI, 0);
      ctx.stroke();
    } else if (isBlinking) {
      ctx.fillRect(cx - 6, cy - 13, 3.5, 1.3);
      ctx.fillRect(cx + 2.5, cy - 13, 3.5, 1.3);
    } else {
      ctx.beginPath();
      ctx.arc(cx - 4.2, cy - 13, 1.7, 0, Math.PI * 2);
      ctx.arc(cx + 4.2, cy - 13, 1.7, 0, Math.PI * 2);
      ctx.fill();
      // Tiny eye shine
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx - 4.7, cy - 13.6, 0.6, 0, Math.PI * 2);
      ctx.arc(cx + 3.7, cy - 13.6, 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glasses accessory
    if (actor.style.acc === "glasses") {
      ctx.strokeStyle = "rgba(24,24,27,0.75)";
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - 7.2, cy - 15.2, 5.4, 4.2);
      ctx.strokeRect(cx + 1.8, cy - 15.2, 5.4, 4.2);
    }

    // Cute smile
    ctx.strokeStyle = "#7c2d12";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy - 9.8, 2.2, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // Nameplate below feet + AI Model Pill
    const displayName = actor.name.length > 9 ? actor.name.slice(0, 9) + "…" : actor.name;
    ctx.font = "600 10px -apple-system, BlinkMacSystemFont, sans-serif";
    const nameW = ctx.measureText(displayName).width + 12;
    drawRoundedRect(actor.x - nameW / 2, actor.y + 17, nameW, 15, 5);
    ctx.fillStyle = isSelected ? "#ffffff" : "rgba(15, 17, 25, 0.88)";
    ctx.fill();
    ctx.strokeStyle = isSelected ? "#ffffff" : "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = isSelected ? "#050506" : "#f4f4f5";
    ctx.textAlign = "center";
    ctx.fillText(displayName, actor.x, actor.y + 27.5);

    if (actor.modelTag) {
      const mLabel = `⚡${actor.modelTag}`;
      ctx.font = "600 8px Menlo, monospace";
      const mw = ctx.measureText(mLabel).width + 8;
      drawRoundedRect(actor.x - mw / 2, actor.y + 33.5, mw, 11, 3.5);
      ctx.fillStyle = "rgba(24, 24, 32, 0.9)";
      ctx.fill();
      ctx.fillStyle = "#a1a1aa";
      ctx.fillText(mLabel, actor.x, actor.y + 41.5);
    }

    // Animated Thinking Cloud Dots (when thinking or queued!)
    if (actor.status === "thinking" || actor.status === "queued") {
      const pulse = (Math.sin(nowSec * 5 + actor.phase) + 1) * 0.5;
      ctx.fillStyle = `rgba(253, 224, 71, ${0.45 + pulse * 0.5})`;
      ctx.beginPath();
      ctx.arc(cx + 12, cy - 22 - pulse * 2, 1.8, 0, Math.PI * 2);
      ctx.arc(cx + 16, cy - 28 - pulse * 3, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active Working Progress Bar right under nameplate!
    if (actor.status === "working") {
      const barW = 36;
      const bx0 = actor.x - barW / 2;
      const by0 = actor.y + 46;
      drawRoundedRect(bx0, by0, barW, 3, 1.5);
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fill();
      const progX = ((nowSec * 48 + actor.phase * 10) % (barW - 12));
      drawRoundedRect(bx0 + progX, by0, 12, 3, 1.5);
      ctx.fillStyle = "#34d399";
      ctx.fill();
    }

    // Floating Speech Bubble when active!
    if (actor.bubble) {
      ctx.font = "600 9.5px -apple-system, BlinkMacSystemFont, sans-serif";
      const bw = Math.min(148, ctx.measureText(actor.bubble).width + 14);
      const bx = Math.max(bw / 2 + 6, Math.min(layout.w - bw / 2 - 6, cx));
      const by = cy - 44;

      drawRoundedRect(bx - bw / 2, by, bw, 17, 6);
      ctx.fillStyle =
        actor.status === "working"
          ? "#ecfdf5"
          : actor.status === "done"
          ? "#f0f9ff"
          : "#27272a";
      ctx.fill();
      ctx.strokeStyle = actor.status === "working" ? "#34d399" : actor.status === "done" ? "#7dd3fc" : "#52525b";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = actor.status === "working" || actor.status === "done" ? "#09090b" : "#f4f4f5";
      ctx.textAlign = "center";
      ctx.fillText(actor.bubble, bx, by + 11.5);
    }

    ctx.restore();
  }

  function updateAndDrawEffects(dt) {
    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.y += p.vy * dt;
      p.life -= dt * 1.1;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.font = "10px sans-serif";
      ctx.fillText(p.char, p.x, p.y);
      ctx.restore();
    }

    // Flying handoff documents
    for (let i = flyingDocs.length - 1; i >= 0; i--) {
      const d = flyingDocs[i];
      d.p += dt * 1.35;
      if (d.p >= 1) {
        flyingDocs.splice(i, 1);
        continue;
      }
      const t = d.p;
      const x = d.fx + (d.tx - d.fx) * t;
      const y = d.fy + (d.ty - d.fy) * t - Math.sin(t * Math.PI) * 32;
      ctx.save();
      ctx.font = "14px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("📄", x, y);
      ctx.restore();
    }
  }

  let lastTs = performance.now();
  function animateFrame(ts) {
    if (!isOpen) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    const nowSec = ts / 1000;

    syncActorsFromState();
    drawOfficeEnvironment(nowSec);

    // Depth-sort actors by Y coordinate so front characters overlap naturally!
    const sorted = Array.from(actors.values()).sort((a, b) => a.y - b.y);
    sorted.forEach((act) => drawChibiActor(act, dt, nowSec));
    updateAndDrawEffects(dt);

    rafId = requestAnimationFrame(animateFrame);
  }

  function statusLabelKr(status, stObj) {
    if (status === "working") {
      const sec = stObj && stObj.started_at ? Math.max(0, Math.floor(Date.now() / 1000 - stObj.started_at)) : 0;
      return `열심히 작업 중 (${sec}s)`;
    }
    if (status === "thinking") return "회의 · 업무 분석 중";
    if (status === "queued") return "선행 결과 대기 중";
    if (status === "skipped") return "휴식 중 (토큰 절약)";
    if (status === "done") return `작업 완료 ✓ (${(stObj && stObj.duration_sec) || 0}s)`;
    if (status === "error") return "확인 필요 (오류)";
    return "자리 대기 중";
  }

  function renderMarkdownInto(elNode, mdText, fallbackText) {
    if (!elNode) return;
    const clean = (mdText || "").trim();
    if (!clean) {
      elNode.innerHTML = `<p class="text-zinc-400">${fallbackText}</p>`;
      return;
    }
    if (window.marked && typeof window.marked.parse === "function") {
      elNode.innerHTML = window.marked.parse(clean);
    } else {
      elNode.textContent = clean;
    }
  }

  function refreshRightPanel() {
    if (!isOpen) return;
    const appState = getAppState();
    const activeStaff = (appState.staff || []).filter((s) => s.enabled);

    if (teamBadge) teamBadge.textContent = appState.activeTeamName || "현재 활성 팀";
    if (modelPill) {
      const mainModel = (document.getElementById("cli-status-text")?.textContent || "").trim();
      modelPill.textContent = mainModel || `⚡ ${(appState.globalConfig && appState.globalConfig.agy_model) || "gemini-4-neon-high"}`;
    }
    if (canvasProgress) {
      canvasProgress.classList.toggle("hidden", !appState.isRunning);
    }
    if (stageTextEl) {
      stageTextEl.textContent = appState.isRunning
        ? currentStageMsg
        : appState.finalReportMarkdown
        ? "모든 업무 완료 — 캐릭터를 클릭해 개별 산출물을 확인해 보세요"
        : "대기 중 — 업무를 지시하면 캐릭터들이 움직이며 협업합니다";
    }

    // Render top character quick-select strip
    if (charStrip) {
      charStrip.innerHTML = "";
      activeStaff.forEach((s) => {
        const st = (appState.officeStatus || {})[s.id] || { status: "idle" };
        const isSel = selectedRoleId === s.id;
        const dotColor =
          st.status === "working"
            ? "bg-emerald-400"
            : st.status === "done"
            ? "bg-sky-300"
            : st.status === "queued" || st.status === "thinking"
            ? "bg-amber-300"
            : "bg-zinc-500";

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition border ${
          isSel ? "bg-white text-black border-white" : "bg-[#181820] text-zinc-200 border-zinc-700 hover:border-zinc-500"
        }`;
        btn.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${dotColor}"></span><span>${s.name}</span><span class="text-[9px] font-mono opacity-65">${getActorModelLabel(s, st)}</span>`;
        btn.addEventListener("click", () => selectActor(s.id));
        charStrip.appendChild(btn);
      });
    }

    if (btnOverviewTab) {
      btnOverviewTab.className = `px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 cursor-pointer transition border ${
        selectedRoleId === null
          ? "bg-white text-black border-white"
          : "bg-[#181820] text-zinc-200 border-zinc-700 hover:border-zinc-500"
      }`;
    }

    if (selectedRoleId === null) {
      overviewPane.classList.remove("hidden");
      overviewPane.classList.add("flex");
      memberPane.classList.add("hidden");
      memberPane.classList.remove("flex");

      let workingCnt = 0;
      let waitCnt = 0;
      let restCnt = 0;
      activeStaff.forEach((s) => {
        const st = ((appState.officeStatus || {})[s.id] || {}).status || "idle";
        if (st === "working" || st === "thinking") workingCnt++;
        else if (st === "queued") waitCnt++;
        else restCnt++;
      });

      if (metricStage) metricStage.textContent = appState.isRunning ? currentStageMsg : appState.finalReportMarkdown ? "보고 완료 ✓" : "지시 대기 중";
      if (metricActive) metricActive.textContent = `작업 ${workingCnt} · 대기 ${waitCnt} · 휴식 ${restCnt}`;
      if (metricFlow) metricFlow.textContent = lastHandoffPlan ? "선행→후속 연계 가동" : "필요 인원 자동 선별";

      // Update "How AI Manager understood my command & distributed tasks" box
      const understoodBox = document.getElementById("lo-understood-box");
      const understoodRaw = document.getElementById("lo-understood-raw");
      const understoodPlan = document.getElementById("lo-understood-plan");
      const understoodStatus = document.getElementById("lo-understood-status");
      const rawCmd = (appState.lastProjectInstruction || "").trim();
      const assignedLines = [];
      activeStaff.forEach((s) => {
        const st = (appState.officeStatus || {})[s.id];
        if (st && st.assigned_task) {
          assignedLines.push(`• ${s.avatar || "🤖"} ${s.name}: ${st.assigned_task}`);
        }
      });
      if (understoodBox && (rawCmd || assignedLines.length)) {
        understoodBox.classList.remove("hidden");
        if (understoodRaw) understoodRaw.textContent = rawCmd || "(최근 실행된 명령 기준)";
        if (understoodStatus) {
          understoodStatus.textContent = appState.isRunning
            ? (assignedLines.length ? "역할 분배 완료 · 진행 중" : "명령 해석·회의 중...")
            : "분석·실행 완료";
        }
        if (understoodPlan) {
          const summaryParts = [];
          if (appState.lastPlanSummary) {
            summaryParts.push(`팀장 요약: ${appState.lastPlanSummary}`);
          }
          if (assignedLines.length) {
            summaryParts.push(assignedLines.join("\n"));
          } else if (appState.isRunning) {
            summaryParts.push("AI 팀장이 명령을 분석해 팀원별 역할을 나누는 중입니다...");
          }
          understoodPlan.textContent = summaryParts.join("\n\n") || "명령을 접수했습니다.";
        }
      } else if (understoodBox) {
        understoodBox.classList.add("hidden");
      }

      if (lastHandoffPlan && Array.isArray(lastHandoffPlan.handoffs) && lastHandoffPlan.handoffs.length) {
        handoffBox.classList.remove("hidden");
        handoffList.innerHTML = lastHandoffPlan.handoffs
          .map((h) => `<div class="rounded bg-black/40 border border-zinc-800 px-2.5 py-1.5">• <strong>${(h.from_roles || []).join(", ")}</strong> → <strong>${h.to_role}</strong>: ${h.shared_summary || h.instruction || ""}</div>`)
          .join("");
      } else {
        handoffBox.classList.add("hidden");
      }

      const mainReportDom = document.getElementById("final-report-content");
      const liveMd = appState.finalReportMarkdown || (mainReportDom && !mainReportDom.classList.contains("hidden") ? mainReportDom.innerText : "");
      if (reportStatus) reportStatus.textContent = appState.isRunning ? "실시간 작성·취합 중..." : liveMd ? "최종 보고서 완성" : "대기 중";
      renderMarkdownInto(
        overviewReport,
        appState.finalReportMarkdown,
        "아직 완성된 종합 보고서가 없습니다. 상단 입력창에서 바로 업무를 지시하거나, 왼쪽 오피스에서 일하고 있는 캐릭터를 클릭해 실시간 작업 내용을 구경해 보세요!"
      );
    } else {
      const member = activeStaff.find((s) => s.id === selectedRoleId);
      if (!member) {
        selectedRoleId = null;
        return refreshRightPanel();
      }
      overviewPane.classList.add("hidden");
      overviewPane.classList.remove("flex");
      memberPane.classList.remove("hidden");
      memberPane.classList.add("flex");

      const st = (appState.officeStatus || {})[member.id] || { status: "idle" };
      if (memAvatar) memAvatar.textContent = member.avatar || "🤖";
      if (memName) memName.textContent = member.name;
      if (memRole) memRole.textContent = `${member.role}${member.expertise ? " · " + member.expertise : ""}`;
      if (memBadge) memBadge.textContent = statusLabelKr(st.status || "idle", st);
      if (memTask) memTask.textContent = st.assigned_task || st.message || "현재 할당된 개별 과업이 없습니다 (대기 중).";
      if (memModel) memModel.textContent = st.used_model ? `${st.used_engine || ""} · ${st.used_model}` : "기본 엔진";

      // Update live thought & activity box for clicked team member
      const memThought = document.getElementById("lo-member-thought");
      const memElapsed = document.getElementById("lo-member-elapsed");
      if (memElapsed) {
        if (st.status === "working" || st.status === "thinking") {
          const sec = st.started_at ? Math.max(1, Math.floor(Date.now() / 1000 - st.started_at)) : 0;
          memElapsed.textContent = sec > 0 ? `진행 중 · ${sec}초 경과` : "진행 중...";
        } else if (st.status === "done") {
          memElapsed.textContent = `완료 (${st.duration_sec ?? 0}초)`;
        } else if (st.status === "queued") {
          memElapsed.textContent = "선행 작업 대기 중";
        } else {
          memElapsed.textContent = "대기 중";
        }
      }
      if (memThought) {
        const recentLogs = (appState.logs || [])
          .filter((l) => {
            const msg = typeof l === "string" ? l : (l.message || l.text || "");
            const role = typeof l === "object" && l ? (l.role_id || l.source || "") : "";
            return role === member.id || msg.includes(member.name) || msg.includes(member.id);
          })
          .slice(-3)
          .map((l) => (typeof l === "string" ? l : (l.message || l.text || "")).trim())
          .filter(Boolean);

        const thoughtParts = [];
        if (st.status === "working" || st.status === "thinking") {
          thoughtParts.push(`🧠 "${member.name}"이(가) 맡은 과업을 분석하고 원고를 작성하고 있습니다.`);
          if (st.message) thoughtParts.push(`• 현재 단계: ${st.message}`);
          if (recentLogs.length) thoughtParts.push(`• 최근 활동:\n${recentLogs.map((x) => `  - ${x}`).join("\n")}`);
          if (st.partial_output) {
            const tail = st.partial_output.trim().slice(-240);
            thoughtParts.push(`• 방금 작성 중인 내용:\n"${tail}${st.partial_output.length > 240 ? "..." : ""}"`);
          }
        } else if (st.status === "queued") {
          thoughtParts.push("⏳ 1단계 선행 팀원의 자료를 기다리며 전달받을 내용을 준비하고 있습니다.");
        } else if (st.status === "done") {
          thoughtParts.push(`✅ "${member.name}"의 작업이 완료되었습니다. 아래 '실시간 작업 화면 · 작성 원고'에서 전체 결과를 확인하세요.`);
          if (recentLogs.length) thoughtParts.push(`• 마무리 기록: ${recentLogs[recentLogs.length - 1]}`);
        } else if (st.status === "error") {
          thoughtParts.push(`⚠️ 작업 중 오류 발생: ${st.error || "알 수 없는 오류"}`);
        } else if (st.status === "skipped") {
          thoughtParts.push("☕ 이번 프로젝트에서는 불필요한 호출을 줄이기 위해 휴식 중입니다.");
        } else {
          thoughtParts.push("💬 새 명령이 들어오면 이곳에 현재 생각과 작업 진행 상황이 실시간으로 표시됩니다.");
        }
        memThought.textContent = thoughtParts.join("\n");
      }

      const outBody = st.output || st.partial_output || (st.error ? `**오류:** ${st.error}` : "");
      renderMarkdownInto(
        memOutput,
        outBody,
        st.status === "queued"
          ? "1단계 선행 조사 팀원의 결과가 도착하면 이어서 작성을 시작합니다."
          : st.status === "skipped"
          ? "이번 업무에서는 토큰 절약을 위해 휴게 라운지에서 쉬고 있습니다 ☕"
          : "아직 작성된 원고가 없습니다."
      );
    }
  }

  function selectActor(roleIdOrNull) {
    selectedRoleId = roleIdOrNull;
    refreshRightPanel();
  }

  function findActorAtCanvasPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const list = Array.from(actors.values()).sort((a, b) => b.y - a.y);
    for (const act of list) {
      const dx = x - act.x;
      const dy = y - (act.y - 4);
      if (Math.hypot(dx, dy) <= 28) {
        return act;
      }
    }
    // Also allow clicking workstation desks directly
    for (const d of layout.desks) {
      if (Math.abs(x - d.x) <= 38 && Math.abs(y - d.y) <= 22) {
        return actors.get(d.id) || null;
      }
    }
    if (Math.abs(x - layout.managerDesk.x) <= 44 && Math.abs(y - layout.managerDesk.y) <= 24) {
      return actors.get("__manager__") || null;
    }
    return null;
  }

  canvas.addEventListener("mousemove", (e) => {
    const hit = findActorAtCanvasPoint(e.clientX, e.clientY);
    hoveredId = hit ? hit.id : null;
  });

  canvas.addEventListener("click", (e) => {
    const hit = findActorAtCanvasPoint(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.isManager) {
      selectActor(null);
    } else {
      selectActor(hit.id);
    }
  });

  async function populateLoTeamSelect() {
    if (!teamSelect) return;
    try {
      const res = await fetch("/api/departments");
      if (!res.ok) return;
      const depts = await res.json();
      teamSelect.innerHTML = "";
      let hasActive = false;
      depts.forEach((d) => {
        const opt = document.createElement("option");
        opt.value = d.id;
        const cleanName = String(d.name || d.id).replace(/^[^\w가-힣]+/, "").trim() || d.name;
        opt.textContent = `${cleanName} (${d.staff_count}명)`;
        if (d.is_active) {
          opt.selected = true;
          hasActive = true;
        }
        teamSelect.appendChild(opt);
      });
      if (!hasActive) {
        const appState = getAppState();
        const curOpt = document.createElement("option");
        curOpt.value = "";
        curOpt.selected = true;
        curOpt.textContent = `${appState.activeTeamName || "맞춤 구성팀"} (${(appState.staff || []).filter((s) => s.enabled).length}명)`;
        teamSelect.prepend(curOpt);
      }
    } catch { }
  }

  if (teamSelect) {
    teamSelect.addEventListener("change", async () => {
      const deptId = teamSelect.value;
      if (!deptId) return;
      try {
        const res = await fetch(`/api/departments/${encodeURIComponent(deptId)}/activate`, { method: "POST" });
        if (!res.ok) throw new Error("팀 전환 실패");
        const appState = getAppState();
        const staffRes = await fetch("/api/staff");
        if (staffRes.ok) {
          appState.staff = await staffRes.json();
        }
        const activeRes = await fetch("/api/staff/active-team");
        if (activeRes.ok) {
          const td = await activeRes.json();
          appState.activeTeamName = td.name || "";
        }
        resizeCanvas();
        syncActorsFromState();
        refreshRightPanel();
        populateLoTeamSelect();
      } catch { }
    });
  }

  if (btnJumpQa) {
    btnJumpQa.addEventListener("click", () => {
      selectActor(null);
      setTimeout(() => {
        const qaBox = document.getElementById("lo-qa-box");
        const qaIn = document.getElementById("lo-qa-input");
        if (qaBox) qaBox.scrollIntoView({ behavior: "smooth", block: "end" });
        if (qaIn) qaIn.focus();
      }, 40);
    });
  }

  function openLiveOffice() {
    isOpen = true;
    modal.classList.remove("hidden");
    modal.classList.add("flex");
    populateLoTeamSelect();
    setTimeout(() => {
      resizeCanvas();
      syncActorsFromState();
      refreshRightPanel();
      lastTs = performance.now();
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(animateFrame);
    }, 20);
    clearInterval(uiSyncTimer);
    uiSyncTimer = setInterval(refreshRightPanel, 450);
  }

  function closeLiveOffice() {
    isOpen = false;
    modal.classList.add("hidden");
    modal.classList.remove("flex");
    cancelAnimationFrame(rafId);
    clearInterval(uiSyncTimer);
  }

  window.__openCrewDeckLiveOffice = openLiveOffice;
  if (btnOpenTop) btnOpenTop.addEventListener("click", openLiveOffice);
  if (btnOpenInline) btnOpenInline.addEventListener("click", openLiveOffice);
  if (btnClose) btnClose.addEventListener("click", closeLiveOffice);
  if (btnOverviewTab) btnOverviewTab.addEventListener("click", () => selectActor(null));
  if (btnBackOverview) btnBackOverview.addEventListener("click", () => selectActor(null));

  // Follow-up Q&A inside Live Office
  const loQaMsgs = document.getElementById("lo-qa-messages");
  const loQaInput = document.getElementById("lo-qa-input");
  const btnLoQaSend = document.getElementById("btn-lo-qa-send");
  const btnLoQaClear = document.getElementById("btn-lo-qa-clear");
  let loQaHistory = [];

  function renderLoQa() {
    if (!loQaMsgs) return;
    loQaMsgs.innerHTML = "";
    if (!loQaHistory.length) {
      loQaMsgs.innerHTML = '<div class="text-[11px] text-zinc-400">위 보고서 내용 중 궁금한 점이나 보완 질문을 바로 물어보세요.</div>';
      return;
    }
    loQaHistory.forEach((m) => {
      const isUser = m.role === "user";
      const wrap = document.createElement("div");
      wrap.className = `flex flex-col ${isUser ? "items-end" : "items-start"}`;
      const bubble = document.createElement("div");
      bubble.className = isUser
        ? "max-w-[85%] rounded-lg bg-white text-black font-medium px-2.5 py-1.5 text-xs whitespace-pre-wrap"
        : "max-w-[92%] rounded-lg bg-[#1c1c24] border border-zinc-700 text-zinc-100 px-3 py-2 text-xs markdown-body";
      if (isUser) {
        bubble.textContent = m.content || "";
      } else {
        renderMarkdownInto(bubble, m.content || "", "");
      }
      wrap.appendChild(bubble);
      loQaMsgs.appendChild(wrap);
    });
    loQaMsgs.scrollTop = loQaMsgs.scrollHeight;
  }

  async function sendLoQa() {
    if (!loQaInput || !btnLoQaSend) return;
    const q = (loQaInput.value || "").trim();
    if (!q || btnLoQaSend.disabled) return;
    const appState = getAppState();
    const sid = appState.currentSessionId || "latest";
    if (!appState.finalReportMarkdown && !appState.currentSessionId) {
      loQaHistory.push({ role: "assistant", content: "먼저 상단 입력창에서 업무 지시를 실행해 보고서를 만들어 주세요." });
      renderLoQa();
      return;
    }

    loQaInput.value = "";
    loQaHistory.push({ role: "user", content: q });
    renderLoQa();
    btnLoQaSend.disabled = true;
    btnLoQaSend.textContent = "답변 중...";

    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(sid)}/qa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, history: loQaHistory.slice(-6) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "질문 처리 실패");
      loQaHistory.push({ role: "assistant", content: data.answer || "답변을 생성하지 못했습니다." });
      renderLoQa();
    } catch (err) {
      loQaHistory.push({ role: "assistant", content: `오류: ${err.message}` });
      renderLoQa();
    } finally {
      btnLoQaSend.disabled = false;
      btnLoQaSend.textContent = "질문";
      loQaInput.focus();
    }
  }

  if (btnLoQaSend) btnLoQaSend.addEventListener("click", sendLoQa);
  if (loQaInput) {
    loQaInput.addEventListener("keydown", (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Enter") {
        e.preventDefault();
        sendLoQa();
      }
    });
  }
  if (btnLoQaClear) {
    btnLoQaClear.addEventListener("click", () => {
      loQaHistory = [];
      renderLoQa();
    });
  }

  window.addEventListener("resize", () => {
    if (isOpen) resizeCanvas();
  });

  // Trigger a new run directly from inside the Live Office window!
  function runFromOfficeBar() {
    const txt = (instrInput.value || "").trim();
    if (!txt) return;
    const mainBox = document.getElementById("ceo-instruction");
    const mainRunBtn = document.getElementById("btn-run-project");
    if (mainBox && mainRunBtn && !mainRunBtn.disabled) {
      mainBox.value = txt;
      instrInput.value = "";
      selectActor(null);
      mainRunBtn.click();
    }
  }

  if (btnRun) btnRun.addEventListener("click", runFromOfficeBar);
  if (instrInput) {
    instrInput.addEventListener("keydown", (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        runFromOfficeBar();
      }
    });
  }

  // Listen to live WebSocket / Serverless events for instant animations!
  window.__onCrewDeckWsEvent = function (evt) {
    if (!evt) return;
    if (evt.type === "pipeline_started") {
      currentStageMsg = "팀장이 전체 회의를 소집해 업무를 배분하고 있습니다...";
      lastHandoffPlan = null;
      if (!isOpen) openLiveOffice();
    } else if (evt.type === "stage_change" && evt.message) {
      currentStageMsg = evt.message;
    } else if (evt.type === "handoff_plan") {
      lastHandoffPlan = evt;
      // Animate flying documents between collaborating desks!
      (evt.handoffs || []).forEach((h) => {
        const toDesk = layout.desks.find((d) => d.id === h.to_role);
        (h.from_roles || []).forEach((fr) => {
          const fromDesk = layout.desks.find((d) => d.id === fr);
          if (fromDesk && toDesk) {
            spawnFlyingDoc(fromDesk.x, fromDesk.y, toDesk.x, toDesk.y);
          }
        });
      });
    } else if (evt.type === "manager_stream" && evt.partial_report && isOpen && selectedRoleId === null) {
      renderMarkdownInto(overviewReport, evt.partial_report, "");
    }
    if (isOpen) refreshRightPanel();
  };
})();
