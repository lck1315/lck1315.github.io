/* AI Company OS Frontend Controller */

function resolveInitialApiBase() {
  const params = new URLSearchParams(window.location.search);
  const queryToken = params.get('token');
  if (queryToken) {
    localStorage.setItem('crewdeck_access_token', queryToken.trim());
  }
  const queryApi = params.get('api');
  if (queryApi) {
    const clean = queryApi.trim().replace(/\/+$/, '');
    localStorage.setItem('crewdeck_api_base', clean);
    return clean;
  }
  const saved = (localStorage.getItem('crewdeck_api_base') || '').trim().replace(/\/+$/, '');
  // If running directly from local FastAPI, default to same-origin unless user explicitly set remote
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return '';
  }
  return saved;
}

const state = {
  apiBase: resolveInitialApiBase(),
  accessToken: localStorage.getItem('crewdeck_access_token') || '',
  staff: [],
  ollamaModels: [],
  officeStatus: {}, // role_id -> { status, assigned_task, started_at, duration_sec, output, error }
  currentSessionId: null,
  finalReportMarkdown: '',
  isRunning: false,
  logs: [],
  ws: null,
  wsReconnectTimer: null,
  timerInterval: null,
  modalOutputMarkdown: '',
};

function apiUrl(path) {
  return `${state.apiBase}${path}`;
}

function apiUrlWithToken(path) {
  const base = apiUrl(path);
  if (!state.accessToken) return base;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}token=${encodeURIComponent(state.accessToken)}`;
}

async function apiFetch(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (state.accessToken) {
    headers.set('X-CrewDeck-Token', state.accessToken);
  }
  const res = await fetch(apiUrl(path), { ...options, headers });
  if (res.status === 401) {
    const entered = window.prompt('🔒 원격 서버 접속 비밀번호(토큰)를 입력하세요:');
    if (entered !== null && entered.trim()) {
      state.accessToken = entered.trim();
      localStorage.setItem('crewdeck_access_token', state.accessToken);
      headers.set('X-CrewDeck-Token', state.accessToken);
      if (state.ws) state.ws.close();
      connectWebSocket();
      return fetch(apiUrl(path), { ...options, headers });
    }
  }
  return res;
}

async function autoDiscoverEndpointIfRemote() {
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return;
  }
  // Always check ./endpoint.json on GitHub Pages so newly started tunnel URLs auto-register
  try {
    const res = await fetch(`./endpoint.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (data.apiBase && typeof data.apiBase === 'string') {
      const clean = data.apiBase.trim().replace(/\/+$/, '');
      if (clean && clean !== state.apiBase) {
        state.apiBase = clean;
        localStorage.setItem('crewdeck_api_base', clean);
      }
    }
  } catch {
    // ignore
  }
}

// DOM References
const el = {
  accountBadge: document.getElementById('account-status-badge'),
  accountDot: document.getElementById('account-status-dot'),
  accountText: document.getElementById('account-status-text'),
  cliBadge: document.getElementById('cli-status-badge'),
  cliDot: document.getElementById('cli-status-dot'),
  cliText: document.getElementById('cli-status-text'),
  btnCliLogin: document.getElementById('btn-cli-login'),
  btnRemoteConnect: document.getElementById('btn-remote-connect'),
  modalRemoteConnect: document.getElementById('modal-remote-connect'),
  btnCloseRemoteModal: document.getElementById('btn-close-remote-modal'),
  btnTunnelStart: document.getElementById('btn-tunnel-start'),
  btnTunnelStop: document.getElementById('btn-tunnel-stop'),
  remoteActiveBox: document.getElementById('remote-active-box'),
  remoteQrImg: document.getElementById('remote-qr-img'),
  remoteTunnelUrl: document.getElementById('remote-tunnel-url'),
  remoteAccessPin: document.getElementById('remote-access-pin'),
  btnCopyMobileUrl: document.getElementById('btn-copy-mobile-url'),
  btnEngineSettings: document.getElementById('btn-engine-settings'),
  modalEngineSettings: document.getElementById('modal-engine-settings'),
  formEngineSettings: document.getElementById('form-engine-settings'),
  btnCloseEngineModal: document.getElementById('btn-close-engine-modal'),
  btnCancelEngine: document.getElementById('btn-cancel-engine'),
  cfgEngine: document.getElementById('cfg-engine'),
  cfgApiBase: document.getElementById('cfg-api-base'),
  cfgAccessToken: document.getElementById('cfg-access-token'),
  cfgTokenStatus: document.getElementById('cfg-token-status'),
  cfgGeminiFields: document.getElementById('cfg-gemini-fields'),
  remoteConnectBanner: document.getElementById('remote-connect-banner'),
  btnBannerConnect: document.getElementById('btn-banner-connect'),
  sectionCommand: document.getElementById('section-command'),
  sectionOffice: document.getElementById('section-office'),
  sectionReport: document.getElementById('section-report'),
  cfgOllamaFields: document.getElementById('cfg-ollama-fields'),
  cfgApiKey: document.getElementById('cfg-api-key'),
  cfgApiKeyStatus: document.getElementById('cfg-api-key-status'),
  cfgGeminiPreset: document.getElementById('cfg-gemini-preset'),
  cfgGeminiModel: document.getElementById('cfg-gemini-model'),
  cfgOllamaModel: document.getElementById('cfg-ollama-model'),
  wsDot: document.getElementById('ws-dot'),
  wsText: document.getElementById('ws-text'),
  btnNewProject: document.getElementById('btn-new-project'),
  btnOpenHistory: document.getElementById('btn-open-history'),
  historyCountBadge: document.getElementById('history-count-badge'),

  ceoInstruction: document.getElementById('ceo-instruction'),
  btnRunProject: document.getElementById('btn-run-project'),
  btnCancelProject: document.getElementById('btn-cancel-project'),
  runBtnIcon: document.getElementById('run-btn-icon'),
  runBtnLabel: document.getElementById('run-btn-label'),
  pipelineBanner: document.getElementById('pipeline-banner'),
  pipelineSpinner: document.getElementById('pipeline-spinner'),
  pipelineStageText: document.getElementById('pipeline-stage-text'),

  staffRosterList: document.getElementById('staff-roster-list'),
  btnAddStaff: document.getElementById('btn-add-staff'),
  btnResetStaff: document.getElementById('btn-reset-staff'),

  virtualOfficeGrid: document.getElementById('virtual-office-grid'),
  sessionMetaPill: document.getElementById('session-meta-pill'),
  currentSessionId: document.getElementById('current-session-id'),

  tabBtnReport: document.getElementById('tab-btn-report'),
  tabBtnLogs: document.getElementById('tab-btn-logs'),
  tabPanelReport: document.getElementById('tab-panel-report'),
  tabPanelLogs: document.getElementById('tab-panel-logs'),
  reportActions: document.getElementById('report-actions'),
  logActions: document.getElementById('log-actions'),
  btnCopyReport: document.getElementById('btn-copy-report'),
  btnDownloadReport: document.getElementById('btn-download-report'),
  btnLoadServerLogs: document.getElementById('btn-load-server-logs'),
  btnDownloadSessionLog: document.getElementById('btn-download-session-log'),
  btnClearLogs: document.getElementById('btn-clear-logs'),
  logCountBadge: document.getElementById('log-count-badge'),

  finalReportEmpty: document.getElementById('final-report-empty'),
  finalReportContent: document.getElementById('final-report-content'),
  cliLogStream: document.getElementById('cli-log-stream'),

  // Output modal
  modalStaffOutput: document.getElementById('modal-staff-output'),
  modalOutputAvatar: document.getElementById('modal-output-avatar'),
  modalOutputTitle: document.getElementById('modal-output-title'),
  modalOutputSubtitle: document.getElementById('modal-output-subtitle'),
  modalOutputTask: document.getElementById('modal-output-task'),
  modalOutputBody: document.getElementById('modal-output-body'),
  btnCopyStaffOutput: document.getElementById('btn-copy-staff-output'),
  btnCloseOutputModal: document.getElementById('btn-close-output-modal'),

  // Staff editor modal
  modalStaffEditor: document.getElementById('modal-staff-editor'),
  formStaffEditor: document.getElementById('form-staff-editor'),
  editorModalTitle: document.getElementById('editor-modal-title'),
  editorModeTabs: document.getElementById('editor-mode-tabs'),
  btnModeChat: document.getElementById('btn-mode-chat'),
  btnModeManual: document.getElementById('btn-mode-manual'),
  staffChatBuilder: document.getElementById('staff-chat-builder'),
  staffChatMessages: document.getElementById('staff-chat-messages'),
  staffChatDraftCard: document.getElementById('staff-chat-draft-card'),
  draftAvatar: document.getElementById('draft-avatar'),
  draftName: document.getElementById('draft-name'),
  draftMeta: document.getElementById('draft-meta'),
  draftPromptPreview: document.getElementById('draft-prompt-preview'),
  btnDraftToManual: document.getElementById('btn-draft-to-manual'),
  btnDraftSave: document.getElementById('btn-draft-save'),
  staffChatInput: document.getElementById('staff-chat-input'),
  btnStaffChatSend: document.getElementById('btn-staff-chat-send'),
  editorMode: document.getElementById('editor-mode'),
  editorId: document.getElementById('editor-id'),
  editorAvatar: document.getElementById('editor-avatar'),
  editorName: document.getElementById('editor-name'),
  editorRole: document.getElementById('editor-role'),
  editorExpertise: document.getElementById('editor-expertise'),
  editorMaxChars: document.getElementById('editor-max-chars'),
  editorEngineOverride: document.getElementById('editor-engine-override'),
  editorModelOverride: document.getElementById('editor-model-override'),
  editorPrompt: document.getElementById('editor-prompt'),
  btnDeleteStaff: document.getElementById('btn-delete-staff'),
  btnCloseEditorModal: document.getElementById('btn-close-editor-modal'),
  btnCancelEditor: document.getElementById('btn-cancel-editor'),

  // History drawer
  drawerHistory: document.getElementById('drawer-history'),
  drawerBackdrop: document.getElementById('drawer-backdrop'),
  btnCloseHistory: document.getElementById('btn-close-history'),
  historyListContainer: document.getElementById('history-list-container'),

  toastContainer: document.getElementById('toast-container'),
};

function showToast(message, type = 'info') {
  const colors = {
    info: 'bg-slate-800 border-slate-700 text-slate-100',
    success: 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200',
    error: 'bg-rose-950/90 border-rose-500/50 text-rose-200',
  };
  const toast = document.createElement('div');
  toast.className = `pointer-events-auto px-4 py-2.5 rounded-xl border text-xs font-medium shadow-xl transition-opacity duration-300 ${colors[type] || colors.info}`;
  toast.textContent = message;
  el.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

function renderMarkdownWithCopy(container, markdownText) {
  if (!markdownText) {
    container.innerHTML = '<p class="text-slate-500">내용이 없습니다.</p>';
    return;
  }
  if (window.marked) {
    container.innerHTML = window.marked.parse(markdownText, { breaks: true, gfm: true });
  } else {
    container.innerHTML = `<pre><code>${escapeHtml(markdownText)}</code></pre>`;
  }

  // Inject copy button into every code block
  container.querySelectorAll('pre').forEach((pre) => {
    if (pre.querySelector('.code-copy-btn')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'code-copy-btn';
    btn.textContent = '복사';
    btn.addEventListener('click', async () => {
      const codeEl = pre.querySelector('code');
      const text = codeEl ? codeEl.innerText : pre.innerText;
      await copyToClipboard(text, '코드 블록이 복사되었습니다.');
      btn.textContent = '복사됨 ✓';
      setTimeout(() => {
        btn.textContent = '복사';
      }, 1500);
    });
    pre.appendChild(btn);
  });
}

async function copyToClipboard(text, successMsg = '클립보드에 복사되었습니다.') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg, 'success');
  } catch {
    showToast('클립보드 복사에 실패했습니다.', 'error');
  }
}

// ------------------------------------------------------------------
// Health & WebSocket
// ------------------------------------------------------------------
async function checkHealth() {
  el.cliDot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse';
  el.cliText.textContent = 'CLI 확인 중...';
  try {
    const res = await apiFetch('/api/health');
    const data = await res.json();
    const cli = data.cli || {};
    state.ollamaModels = cli.ollama_models || [];
    el.remoteConnectBanner.classList.add('hidden');

    // Always show Google account login status in top bar
    if (cli.authenticated && cli.account) {
      el.accountDot.className = 'w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]';
      el.accountText.textContent = `${cli.account} (로그인됨)`;
      el.accountBadge.title = `인증 방식: ${cli.auth_type || 'Google 계정'}`;
    } else if (cli.account) {
      el.accountDot.className = 'w-2 h-2 rounded-full bg-amber-400';
      el.accountText.textContent = `${cli.account} (미인증)`;
    } else {
      el.accountDot.className = 'w-2 h-2 rounded-full bg-rose-500';
      el.accountText.textContent = '로그인 안 됨';
    }
    if (cli.engine === 'ollama') {
      if (cli.ollama_available) {
        el.cliDot.className = 'w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]';
        el.cliText.textContent = `Ollama · ${cli.ollama_model || 'local'}`;
        el.cliBadge.title = `로컬 Ollama 엔진 활성 (${(cli.ollama_models || []).join(', ')})`;
      } else {
        el.cliDot.className = 'w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]';
        el.cliText.textContent = 'Ollama 모델 없음';
      }
      el.btnCliLogin.className = 'hidden';
    } else if (cli.available && cli.authenticated) {
      el.cliDot.className = 'w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]';
      const acct = cli.account ? ` · ${cli.account}` : ' · 인증됨';
      el.cliText.textContent = `gemini ${cli.version || 'ready'}${acct}`;
      el.cliBadge.title = `경로: ${cli.path}\n인증: ${cli.auth_type || 'ok'}`;
      el.btnCliLogin.className = 'px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition cursor-pointer';
      el.btnCliLogin.textContent = '🔑 계정 전환';
    } else if (cli.available && !cli.authenticated) {
      el.cliDot.className = 'w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24] animate-pulse';
      el.cliText.textContent = `gemini ${cli.version || ''} (로그인 필요)`;
      el.cliBadge.title = `경로: ${cli.path}\n우측 'CLI 로그인' 버튼을 눌러 Google 계정을 연결하세요.`;
      el.btnCliLogin.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/25 hover:bg-amber-500/40 text-amber-200 border border-amber-400/60 transition cursor-pointer animate-pulse';
      el.btnCliLogin.textContent = '🔑 CLI 로그인 필요';
    } else {
      el.cliDot.className = 'w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]';
      el.cliText.textContent = 'gemini CLI 미연결';
      el.cliBadge.title = cli.error || 'CLI를 찾을 수 없습니다.';
    }
    setRunningState(Boolean(data.pipeline_running));
  } catch {
    el.cliDot.className = 'w-2 h-2 rounded-full bg-rose-500';
    el.cliText.textContent = '서버 연결 오류';
    if (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      el.remoteConnectBanner.classList.remove('hidden');
    }
  }
}

function connectWebSocket() {
  if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  let wsUrl;
  if (state.apiBase) {
    wsUrl = `${state.apiBase.replace(/^http/i, 'ws')}/ws`;
  } else {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    wsUrl = `${protocol}//${window.location.host}/ws`;
  }
  if (state.accessToken) {
    wsUrl += `?token=${encodeURIComponent(state.accessToken)}`;
  }
  const ws = new WebSocket(wsUrl);
  state.ws = ws;

  ws.onopen = () => {
    el.wsDot.className = 'w-1.5 h-1.5 rounded-full bg-emerald-400';
    el.wsText.textContent = 'WS 연결됨';
  };

  ws.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data);
      handleWsEvent(payload);
    } catch (err) {
      console.error('WS parse error:', err);
    }
  };

  ws.onclose = () => {
    el.wsDot.className = 'w-1.5 h-1.5 rounded-full bg-rose-500';
    el.wsText.textContent = '재연결 중...';
    clearTimeout(state.wsReconnectTimer);
    state.wsReconnectTimer = setTimeout(connectWebSocket, 2500);
  };
}

function handleWsEvent(evt) {
  switch (evt.type) {
    case 'pipeline_started':
      state.currentSessionId = evt.session_id;
      el.currentSessionId.textContent = evt.session_id;
      el.sessionMetaPill.classList.remove('hidden');
      setRunningState(true);
      resetOfficeForNewRun();
      showPipelineBanner('AI 팀장이 CEO 지시를 접수했습니다...', true);
      break;

    case 'stage_change':
      showPipelineBanner(evt.message, true);
      break;

    case 'tasks_assigned':
      (evt.assignments || []).forEach((a) => {
        const cur = state.officeStatus[a.role] || {};
        state.officeStatus[a.role] = { ...cur, assigned_task: a.task };
      });
      renderVirtualOffice();
      break;

    case 'staff_status': {
      const prev = state.officeStatus[evt.role_id] || {};
      state.officeStatus[evt.role_id] = {
        ...prev,
        status: evt.status,
        assigned_task: evt.assigned_task ?? prev.assigned_task,
        started_at: evt.started_at ?? prev.started_at,
        duration_sec: evt.duration_sec ?? prev.duration_sec,
        output: evt.output ?? prev.output,
        error: evt.error ?? prev.error,
        message: evt.message ?? prev.message,
      };
      renderVirtualOffice();
      break;
    }

    case 'cli_log':
      appendCliLog(evt);
      break;

    case 'pipeline_completed':
      setRunningState(false);
      showPipelineBanner(`모든 프로젝트 완료 (총 ${evt.total_duration_sec}초 소요)`, false);
      state.finalReportMarkdown = evt.final_report || '';
      renderFinalReport(state.finalReportMarkdown);
      loadHistoryList();
      showToast('최종 임원 보고서가 완성되었습니다!', 'success');
      break;

    case 'pipeline_error':
      setRunningState(false);
      showPipelineBanner(`오류: ${evt.error}`, false);
      showToast(evt.error || '실행 중 오류가 발생했습니다.', 'error');
      break;

    default:
      break;
  }
}

// ------------------------------------------------------------------
// Staff Management
// ------------------------------------------------------------------
async function loadStaff() {
  const res = await apiFetch('/api/staff');
  state.staff = await res.json();
  state.staff.forEach((s) => {
    if (!state.officeStatus[s.id]) {
      state.officeStatus[s.id] = { status: 'idle' };
    }
  });
  renderStaffRoster();
  renderVirtualOffice();
}

function renderStaffRoster() {
  el.staffRosterList.innerHTML = '';
  state.staff.forEach((member) => {
    const card = document.createElement('div');
    card.className = `rounded-xl border p-3 transition ${member.enabled
      ? 'bg-slate-900/70 border-slate-700/80'
      : 'bg-slate-950/50 border-slate-800/60 opacity-60'
      }`;

    card.innerHTML = `
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="text-lg shrink-0">${escapeHtml(member.avatar || '🤖')}</span>
          <div class="min-w-0">
            <div class="text-xs font-semibold text-white truncate">${escapeHtml(member.name)}</div>
            <div class="text-[11px] text-slate-400 truncate font-mono">${escapeHtml(member.id)} · ${escapeHtml(member.role)}</div>
            <div class="text-[10px] text-slate-500 truncate mt-0.5">
              ${member.expertise ? `🏷 ${escapeHtml(member.expertise)} · ` : ''}${member.max_chars || 1500}자${member.model_override ? ` · ⚡${escapeHtml(member.model_override)}` : ''}
            </div>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" data-edit-id="${escapeHtml(member.id)}"
            class="text-[11px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer">
            편집
          </button>
          <label class="relative inline-flex items-center cursor-pointer" title="활성화 토글">
            <input type="checkbox" data-toggle-id="${escapeHtml(member.id)}" class="sr-only peer" ${member.enabled ? 'checked' : ''}>
            <div class="w-8 h-4.5 bg-slate-700 rounded-full peer peer-checked:bg-indigo-600 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:after:translate-x-3.5"></div>
          </label>
        </div>
      </div>
    `;

    card.querySelector(`[data-edit-id="${member.id}"]`).addEventListener('click', () => openStaffEditor('edit', member));
    card.querySelector(`[data-toggle-id="${member.id}"]`).addEventListener('change', async (e) => {
      await toggleStaffEnabled(member.id, e.target.checked);
    });

    el.staffRosterList.appendChild(card);
  });
}

async function toggleStaffEnabled(staffId, enabled) {
  try {
    const res = await apiFetch(`/api/staff/${encodeURIComponent(staffId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    if (!res.ok) throw new Error('토글 저장 실패');
    await loadStaff();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function populateEditorModelOptions(engineOverride, currentModel = '') {
  el.editorModelOverride.innerHTML = '<option value="">전역 모델 설정 따름</option>';

  const geminiModels = [
    { value: 'gemini-2.5-pro', label: 'gemini-2.5-pro (고성능 · 심층 추론)' },
    { value: 'gemini-2.5-flash', label: 'gemini-2.5-flash (균형 · 빠른 속도)' },
    { value: 'gemini-2.5-flash-lite', label: 'gemini-2.5-flash-lite (초고속 · 경량)' },
  ];
  const ollamaList = state.ollamaModels.length ? state.ollamaModels : ['gemma4:latest', 'gemma4:e4b'];

  if (!engineOverride || engineOverride === 'gemini') {
    const grp = document.createElement('optgroup');
    grp.label = 'Google Gemini CLI';
    geminiModels.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.value;
      opt.textContent = m.label;
      grp.appendChild(opt);
    });
    el.editorModelOverride.appendChild(grp);
  }

  if (!engineOverride || engineOverride === 'ollama') {
    const grp = document.createElement('optgroup');
    grp.label = 'Ollama 로컬 모델';
    ollamaList.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = m;
      grp.appendChild(opt);
    });
    el.editorModelOverride.appendChild(grp);
  }

  if (currentModel && ![...el.editorModelOverride.options].some((o) => o.value === currentModel)) {
    const customOpt = document.createElement('option');
    customOpt.value = currentModel;
    customOpt.textContent = currentModel;
    el.editorModelOverride.appendChild(customOpt);
  }
  el.editorModelOverride.value = currentModel || '';
}

let staffChatHistory = [];
let staffChatDraft = null;

function setStaffCreateSubmode(submode) {
  const isChat = submode === 'chat';
  el.staffChatBuilder.classList.toggle('hidden', !isChat);
  el.staffChatBuilder.classList.toggle('flex', isChat);
  el.formStaffEditor.classList.toggle('hidden', isChat);
  el.formStaffEditor.classList.toggle('flex', !isChat);
  el.btnModeChat.className = isChat
    ? 'px-2.5 py-1 rounded-md text-[11px] font-semibold bg-indigo-600 text-white cursor-pointer'
    : 'px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-400 hover:text-white cursor-pointer';
  el.btnModeManual.className = !isChat
    ? 'px-2.5 py-1 rounded-md text-[11px] font-semibold bg-indigo-600 text-white cursor-pointer'
    : 'px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-400 hover:text-white cursor-pointer';
}

function renderStaffChatMessages() {
  el.staffChatMessages.innerHTML = '';
  staffChatHistory.forEach((m) => {
    const isUser = m.role === 'user';
    const bubble = document.createElement('div');
    bubble.className = `max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
      isUser
        ? 'ml-auto bg-indigo-600 text-white'
        : 'mr-auto bg-slate-800/90 border border-slate-700 text-slate-200'
    }`;
    bubble.textContent = m.content;
    el.staffChatMessages.appendChild(bubble);
  });
  el.staffChatMessages.scrollTop = el.staffChatMessages.scrollHeight;
}

function renderStaffChatDraft() {
  if (!staffChatDraft) {
    el.staffChatDraftCard.classList.add('hidden');
    return;
  }
  el.staffChatDraftCard.classList.remove('hidden');
  el.draftAvatar.textContent = staffChatDraft.avatar || '🤖';
  el.draftName.textContent = `${staffChatDraft.name || '새 비서'} (${staffChatDraft.id || 'custom'})`;
  el.draftMeta.textContent = `${staffChatDraft.role || ''} · ${staffChatDraft.expertise || ''} · ${staffChatDraft.max_chars || 1500}자`;
  el.draftPromptPreview.textContent = staffChatDraft.system_prompt || '';
}

async function sendStaffBuilderChat() {
  const text = el.staffChatInput.value.trim();
  if (!text) return;
  el.staffChatInput.value = '';
  staffChatHistory.push({ role: 'user', content: text });
  renderStaffChatMessages();

  el.btnStaffChatSend.disabled = true;
  el.btnStaffChatSend.textContent = '생성 중...';
  try {
    const res = await apiFetch('/api/staff/assistant-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: staffChatHistory,
        current_draft: staffChatDraft,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || 'AI 비서 설계 실패');
    staffChatHistory.push({ role: 'assistant', content: data.reply || '초안을 생성했습니다.' });
    if (data.staff_draft) {
      staffChatDraft = data.staff_draft;
      renderStaffChatDraft();
    }
    renderStaffChatMessages();
  } catch (err) {
    staffChatHistory.push({ role: 'assistant', content: `오류: ${err.message}` });
    renderStaffChatMessages();
  } finally {
    el.btnStaffChatSend.disabled = false;
    el.btnStaffChatSend.textContent = '전송';
    el.staffChatInput.focus();
  }
}

function openStaffEditor(mode, member = null) {
  el.editorMode.value = mode;
  if (mode === 'create') {
    el.editorModalTitle.textContent = '새 AI 비서 만들기';
    el.editorModeTabs.classList.remove('hidden');
    el.editorModeTabs.classList.add('flex');
    staffChatDraft = null;
    staffChatHistory = [
      {
        role: 'assistant',
        content: '어떤 역할의 AI 비서를 만들고 싶으신가요? 원하시는 업무, 말투, 전문 분야를 채팅으로 알려주시면 자동으로 설계해 드릴게요!',
      },
    ];
    renderStaffChatMessages();
    renderStaffChatDraft();
    setStaffCreateSubmode('chat');

    el.editorId.value = '';
    el.editorId.readOnly = false;
    el.editorAvatar.value = '🧠';
    el.editorName.value = '';
    el.editorRole.value = '';
    el.editorExpertise.value = '';
    el.editorMaxChars.value = 1500;
    el.editorEngineOverride.value = '';
    populateEditorModelOptions('', '');
    el.editorPrompt.value = '';
    el.btnDeleteStaff.classList.add('hidden');
  } else {
    el.editorModalTitle.textContent = `직원 편집 — ${member.name}`;
    el.editorModeTabs.classList.add('hidden');
    el.editorModeTabs.classList.remove('flex');
    setStaffCreateSubmode('manual');
    el.editorId.value = member.id;
    el.editorId.readOnly = true;
    el.editorAvatar.value = member.avatar || '🤖';
    el.editorName.value = member.name;
    el.editorRole.value = member.role;
    el.editorExpertise.value = member.expertise || '';
    el.editorMaxChars.value = member.max_chars || 1500;
    el.editorEngineOverride.value = member.engine_override || '';
    populateEditorModelOptions(member.engine_override || '', member.model_override || '');
    el.editorPrompt.value = member.system_prompt;
    el.btnDeleteStaff.classList.remove('hidden');
  }
  el.modalStaffEditor.classList.remove('hidden');
  el.modalStaffEditor.classList.add('flex');
}

function closeStaffEditor() {
  el.modalStaffEditor.classList.add('hidden');
  el.modalStaffEditor.classList.remove('flex');
}

el.formStaffEditor.addEventListener('submit', async (e) => {
  e.preventDefault();
  const mode = el.editorMode.value;
  const id = el.editorId.value.trim();
  const payload = {
    name: el.editorName.value.trim(),
    role: el.editorRole.value.trim(),
    avatar: el.editorAvatar.value.trim() || '🤖',
    expertise: el.editorExpertise.value.trim(),
    max_chars: parseInt(el.editorMaxChars.value, 10) || 1500,
    engine_override: el.editorEngineOverride.value,
    model_override: el.editorModelOverride.value.trim(),
    system_prompt: el.editorPrompt.value.trim(),
  };

  try {
    let res;
    if (mode === 'create') {
      res = await apiFetch('/api/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...payload, enabled: true }),
      });
    } else {
      res = await apiFetch(`/api/staff/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    }
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || '저장 실패');
    }
    closeStaffEditor();
    await loadStaff();
    showToast('직원 설정이 저장되었습니다.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

el.btnDeleteStaff.addEventListener('click', async () => {
  const id = el.editorId.value.trim();
  if (!id || !confirm(`직원 '${id}'을(를) 삭제하시겠습니까?`)) return;
  const res = await apiFetch(`/api/staff/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (res.ok) {
    delete state.officeStatus[id];
    closeStaffEditor();
    await loadStaff();
    showToast('직원이 삭제되었습니다.', 'info');
  }
});

el.btnResetStaff.addEventListener('click', async () => {
  if (!confirm('직원 명단을 기본 4명(planner, developer, designer, qa)으로 초기화할까요?')) return;
  await apiFetch('/api/staff/reset', { method: 'POST' });
  state.officeStatus = {};
  await loadStaff();
  showToast('기본 직원 명단으로 초기화되었습니다.', 'info');
});

// ------------------------------------------------------------------
// Virtual Office Cards & Real-time Timer
// ------------------------------------------------------------------
function resetOfficeForNewRun() {
  state.staff.forEach((s) => {
    state.officeStatus[s.id] = { status: 'idle' };
  });
  state.finalReportMarkdown = '';
  el.finalReportContent.classList.add('hidden');
  el.finalReportEmpty.classList.remove('hidden');
  el.btnCopyReport.disabled = true;
  el.btnDownloadReport.disabled = true;
  renderVirtualOffice();
}

function getStatusBadgeHtml(st) {
  const status = st.status || 'idle';
  switch (status) {
    case 'thinking':
      return `<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-500/20 text-sky-300 border border-sky-500/40">업무 분석 중</span>`;
    case 'working': {
      const elapsed = st.started_at ? Math.max(0, Math.floor(Date.now() / 1000 - st.started_at)) : 0;
      return `<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono" data-timer-started="${st.started_at || ''}">작업 중 ${elapsed}s</span>`;
    }
    case 'done':
      return `<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">보고 완료 ✓ (${st.duration_sec ?? 0}s)</span>`;
    case 'error':
      return `<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-500/20 text-rose-300 border border-rose-500/40">오류 발생</span>`;
    default:
      return `<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-800 text-slate-400 border border-slate-700">대기 중</span>`;
  }
}

function renderVirtualOffice() {
  el.virtualOfficeGrid.innerHTML = '';
  const visibleStaff = state.staff.filter((s) => s.enabled);

  if (visibleStaff.length === 0) {
    el.virtualOfficeGrid.innerHTML = `
      <div class="col-span-full py-8 text-center text-xs text-slate-500">
        활성화된 직원이 없습니다. 좌측 명단에서 직원을 활성화해 주세요.
      </div>`;
    return;
  }

  visibleStaff.forEach((member) => {
    const st = state.officeStatus[member.id] || { status: 'idle' };
    const status = st.status || 'idle';

    let cardBorder = 'border-slate-800 bg-card/80';
    if (status === 'thinking') cardBorder = 'border-sky-500/60 bg-slate-900/90 card-thinking';
    else if (status === 'working') cardBorder = 'border-amber-500/60 bg-slate-900/95 shadow-lg shadow-amber-500/10';
    else if (status === 'done') cardBorder = 'border-emerald-500/50 bg-slate-900/90 hover:border-emerald-400';
    else if (status === 'error') cardBorder = 'border-rose-500/50 bg-rose-950/20';

    const hasResult = Boolean(st.output || st.error);
    const card = document.createElement('div');
    card.className = `rounded-xl border p-3.5 transition flex flex-col justify-between gap-2.5 ${cardBorder} ${hasResult ? 'cursor-pointer hover:-translate-y-0.5' : ''
      }`;

    const taskPreview = st.assigned_task
      ? escapeHtml(st.assigned_task)
      : escapeHtml(st.message || 'CEO 지시 대기 중');

    card.innerHTML = `
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="text-xl shrink-0">${escapeHtml(member.avatar || '🤖')}</span>
          <div class="min-w-0">
            <div class="text-xs font-bold text-white truncate">${escapeHtml(member.name)}</div>
            <div class="text-[10px] font-mono text-slate-400 truncate">${escapeHtml(member.role)}</div>
          </div>
        </div>
        ${getStatusBadgeHtml(st)}
      </div>

      <p class="text-xs text-slate-300/90 line-clamp-2 leading-relaxed min-h-[2.2rem]">${taskPreview}</p>

      ${status === 'working'
        ? '<div class="working-progress-bar h-1.5 rounded-full w-full"></div>'
        : hasResult
          ? '<div class="text-[11px] font-medium text-indigo-300 flex items-center justify-between pt-1 border-t border-slate-800/80"><span>결과물 열람하기</span><span>→</span></div>'
          : '<div class="h-1.5 rounded-full bg-slate-800/60 w-full"></div>'
      }
    `;

    if (hasResult) {
      card.addEventListener('click', () => openStaffOutputModal(member, st));
    }

    el.virtualOfficeGrid.appendChild(card);
  });
}

// Tick working elapsed timers every second without re-rendering full cards
setInterval(() => {
  document.querySelectorAll('[data-timer-started]').forEach((badge) => {
    const startedAt = parseFloat(badge.getAttribute('data-timer-started'));
    if (!Number.isNaN(startedAt) && startedAt > 0) {
      const elapsed = Math.max(0, Math.floor(Date.now() / 1000 - startedAt));
      badge.textContent = `작업 중 ${elapsed}s`;
    }
  });
}, 1000);

function openStaffOutputModal(member, st) {
  el.modalOutputAvatar.textContent = member.avatar || '🤖';
  el.modalOutputTitle.textContent = `${member.name} 산출물`;
  el.modalOutputSubtitle.textContent = `${member.id} · 소요 ${st.duration_sec ?? 0}s`;
  el.modalOutputTask.textContent = st.assigned_task || '-';
  const content = st.output || `### 오류 발생\n\`\`\`\n${st.error || '알 수 없는 오류'}\n\`\`\``;
  state.modalOutputMarkdown = content;
  renderMarkdownWithCopy(el.modalOutputBody, content);
  el.modalStaffOutput.classList.remove('hidden');
  el.modalStaffOutput.classList.add('flex');
}

function closeStaffOutputModal() {
  el.modalStaffOutput.classList.add('hidden');
  el.modalStaffOutput.classList.remove('flex');
}

// ------------------------------------------------------------------
// Pipeline Execution, Report & CLI Logs
// ------------------------------------------------------------------
function setRunningState(running) {
  state.isRunning = running;
  el.btnRunProject.disabled = running;
  el.btnCancelProject.classList.toggle('hidden', !running);
  el.runBtnIcon.textContent = running ? '⏳' : '🚀';
  el.runBtnLabel.textContent = running ? 'AI 직원 병렬 실행 중...' : '전 직원 업무 하달 (실행)';
}

function showPipelineBanner(text, spinning) {
  el.pipelineBanner.classList.remove('hidden');
  el.pipelineStageText.textContent = text;
  el.pipelineSpinner.style.display = spinning ? 'inline-block' : 'none';
}

async function runProject() {
  const instruction = el.ceoInstruction.value.trim();
  if (!instruction) {
    showToast('CEO 지시사항을 입력해 주세요.', 'error');
    el.ceoInstruction.focus();
    return;
  }

  setRunningState(true);
  try {
    const res = await apiFetch('/api/projects/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ceo_instruction: instruction }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || '프로젝트 시작 실패');
    }
  } catch (err) {
    setRunningState(false);
    showToast(err.message, 'error');
  }
}

function renderFinalReport(markdownText) {
  if (!markdownText) return;
  el.finalReportEmpty.classList.add('hidden');
  el.finalReportContent.classList.remove('hidden');
  renderMarkdownWithCopy(el.finalReportContent, markdownText);
  el.btnCopyReport.disabled = false;
  el.btnDownloadReport.disabled = false;
}

function appendCliLog(evt) {
  state.logs.push(evt);
  el.logCountBadge.textContent = String(state.logs.length);

  const colorMap = {
    info: 'text-sky-300',
    success: 'text-emerald-300',
    warn: 'text-amber-300',
    error: 'text-rose-400',
  };
  const line = document.createElement('div');
  line.className = `leading-relaxed break-all ${colorMap[evt.level] || 'text-slate-300'}`;
  line.innerHTML = `<span class="text-slate-500 mr-2">[${escapeHtml(evt.timestamp || '')}]</span>${escapeHtml(evt.message || '')}`;
  el.cliLogStream.appendChild(line);
  el.tabPanelLogs.scrollTop = el.tabPanelLogs.scrollHeight;
}

function switchTab(tabName) {
  const isReport = tabName === 'report';
  el.tabBtnReport.classList.toggle('active', isReport);
  el.tabBtnLogs.classList.toggle('active', !isReport);
  el.tabPanelReport.classList.toggle('hidden', !isReport);
  el.tabPanelLogs.classList.toggle('hidden', isReport);
  el.reportActions.classList.toggle('hidden', !isReport);
  el.logActions.classList.toggle('hidden', isReport);
  el.logActions.classList.toggle('flex', !isReport);
}

// ------------------------------------------------------------------
// History Management
// ------------------------------------------------------------------
async function loadHistoryList() {
  try {
    const res = await apiFetch('/api/history');
    const items = await res.json();
    el.historyCountBadge.textContent = String(items.length);
    renderHistoryDrawer(items);
  } catch {
    // ignore
  }
}

function renderHistoryDrawer(items) {
  el.historyListContainer.innerHTML = '';
  if (!items.length) {
    el.historyListContainer.innerHTML = '<div class="text-center text-xs text-slate-500 py-12">저장된 프로젝트 히스토리가 없습니다.</div>';
    return;
  }

  items.forEach((item) => {
    const card = document.createElement('div');
    card.className = 'rounded-xl border border-slate-800 bg-slate-900/70 hover:border-indigo-500/50 p-3.5 transition flex flex-col gap-2 cursor-pointer';
    card.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-mono text-indigo-300">${escapeHtml(item.session_id)}</span>
        <span class="text-[11px] text-slate-500">${escapeHtml((item.created_at || '').replace('T', ' '))}</span>
      </div>
      <p class="text-xs text-slate-200 line-clamp-2 leading-relaxed">${escapeHtml(item.ceo_instruction || '')}</p>
      <div class="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
        <span>참여 직원 ${item.staff_count || 0}명 · ${item.total_duration_sec || 0}s</span>
        <button type="button" data-del-session="${escapeHtml(item.session_id)}" class="text-rose-400 hover:text-rose-300 px-1.5 py-0.5 rounded cursor-pointer">삭제</button>
      </div>
    `;

    card.querySelector('[data-del-session]').addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm('이 프로젝트 히스토리를 삭제할까요?')) return;
      await apiFetch(`/api/history/${encodeURIComponent(item.session_id)}`, { method: 'DELETE' });
      await loadHistoryList();
      showToast('히스토리가 삭제되었습니다.', 'info');
    });

    card.addEventListener('click', () => restoreHistorySession(item.session_id));
    el.historyListContainer.appendChild(card);
  });
}

async function restoreHistorySession(sessionId) {
  try {
    const res = await apiFetch(`/api/history/${encodeURIComponent(sessionId)}`);
    if (!res.ok) throw new Error('히스토리 로드 실패');
    const record = await res.json();

    state.currentSessionId = record.session_id;
    el.currentSessionId.textContent = record.session_id;
    el.sessionMetaPill.classList.remove('hidden');
    el.ceoInstruction.value = record.ceo_instruction || '';

    resetOfficeForNewRun();
    (record.staff_results || []).forEach((item) => {
      state.officeStatus[item.role_id] = {
        status: item.success ? 'done' : 'error',
        assigned_task: item.assigned_task,
        duration_sec: item.duration_sec,
        output: item.output,
        error: item.error,
      };
    });
    renderVirtualOffice();

    state.finalReportMarkdown = record.final_report || '';
    renderFinalReport(state.finalReportMarkdown);
    showPipelineBanner(`히스토리 복원됨 (${record.session_id} · ${record.total_duration_sec}s)`, false);
    closeHistoryDrawer();
    switchTab('report');
    showToast('과거 프로젝트를 불러왔습니다.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openHistoryDrawer() {
  loadHistoryList();
  el.drawerHistory.classList.remove('hidden');
}

function closeHistoryDrawer() {
  el.drawerHistory.classList.add('hidden');
}

// ------------------------------------------------------------------
// Event Listeners & Init
// ------------------------------------------------------------------
el.cliBadge.addEventListener('click', checkHealth);

function syncEngineFieldsVisibility() {
  const isOllama = el.cfgEngine.value === 'ollama';
  el.cfgGeminiFields.classList.toggle('hidden', isOllama);
  el.cfgGeminiFields.classList.toggle('flex', !isOllama);
  el.cfgOllamaFields.classList.toggle('hidden', !isOllama);
  el.cfgOllamaFields.classList.toggle('flex', isOllama);
}

async function openEngineSettings() {
  el.cfgApiBase.value = state.apiBase || '';
  el.cfgAccessToken.value = state.accessToken || '';
  try {
    const res = await apiFetch('/api/config');
    const cfg = await res.json();
    el.cfgTokenStatus.textContent = cfg.has_access_token
      ? '현재 서버에 접속 비밀번호가 설정되어 있습니다.'
      : '현재 비밀번호 미설정 (원격 접속 시 설정 권장)';
    el.cfgEngine.value = cfg.engine || 'gemini';
    const gm = cfg.gemini_model || '';
    const presetValues = ['', 'gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];
    if (presetValues.includes(gm)) {
      el.cfgGeminiPreset.value = gm;
      el.cfgGeminiModel.value = gm;
      el.cfgGeminiModel.classList.add('hidden');
    } else {
      el.cfgGeminiPreset.value = '__custom__';
      el.cfgGeminiModel.value = gm;
      el.cfgGeminiModel.classList.remove('hidden');
    }
    el.cfgApiKey.value = '';
    el.cfgApiKeyStatus.textContent = cfg.has_api_key
      ? `현재 API 키 저장됨 (${cfg.api_key_masked})`
      : '저장된 API 키 없음';

    el.cfgOllamaModel.innerHTML = '';
    const models = cfg.ollama_models || [];
    if (models.length === 0) {
      el.cfgOllamaModel.innerHTML = '<option value="">설치된 Ollama 모델 없음</option>';
    } else {
      models.forEach((m) => {
        const opt = document.createElement('option');
        opt.value = m;
        opt.textContent = m;
        if (m === cfg.ollama_model) opt.selected = true;
        el.cfgOllamaModel.appendChild(opt);
      });
    }
    syncEngineFieldsVisibility();
    el.modalEngineSettings.classList.remove('hidden');
    el.modalEngineSettings.classList.add('flex');
  } catch {
    showToast('설정을 불러오지 못했습니다.', 'error');
  }
}

function closeEngineSettings() {
  el.modalEngineSettings.classList.add('hidden');
  el.modalEngineSettings.classList.remove('flex');
}

el.cfgEngine.addEventListener('change', syncEngineFieldsVisibility);
el.cfgGeminiPreset.addEventListener('change', () => {
  const val = el.cfgGeminiPreset.value;
  if (val === '__custom__') {
    el.cfgGeminiModel.classList.remove('hidden');
    el.cfgGeminiModel.focus();
  } else {
    el.cfgGeminiModel.classList.add('hidden');
    el.cfgGeminiModel.value = val;
  }
});
el.btnEngineSettings.addEventListener('click', openEngineSettings);
el.btnCloseEngineModal.addEventListener('click', closeEngineSettings);
el.btnCancelEngine.addEventListener('click', closeEngineSettings);

el.formEngineSettings.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    engine: el.cfgEngine.value,
    gemini_model: el.cfgGeminiModel.value.trim(),
    ollama_model: el.cfgOllamaModel.value,
  };
  const newKey = el.cfgApiKey.value.trim();
  if (newKey) payload.gemini_api_key = newKey;

  const newApiBase = el.cfgApiBase.value.trim().replace(/\/+$/, '');
  const newToken = el.cfgAccessToken.value.trim();
  if (newToken) {
    state.accessToken = newToken;
    localStorage.setItem('crewdeck_access_token', newToken);
    payload.access_token = newToken;
  }
  if (newApiBase !== state.apiBase) {
    state.apiBase = newApiBase;
    if (newApiBase) localStorage.setItem('crewdeck_api_base', newApiBase);
    else localStorage.removeItem('crewdeck_api_base');
    if (state.ws) state.ws.close();
    connectWebSocket();
  }

  const res = await apiFetch('/api/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (res.ok) {
    closeEngineSettings();
    await Promise.all([checkHealth(), loadStaff(), loadHistoryList()]);
    showToast('설정이 저장되었습니다.', 'success');
  } else if (newApiBase) {
    closeEngineSettings();
    await Promise.all([checkHealth(), loadStaff(), loadHistoryList()]);
  } else {
    showToast('설정 저장에 실패했습니다.', 'error');
  }
});
el.btnCliLogin.addEventListener('click', async () => {
  try {
    const res = await apiFetch('/api/cli/login', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '터미널 실행 실패');
    showToast('터미널이 열렸습니다. Google 로그인 후 CLI 배지를 클릭해 상태를 갱신하세요!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
});
el.btnRunProject.addEventListener('click', runProject);
el.btnCancelProject.addEventListener('click', async () => {
  await apiFetch('/api/projects/cancel', { method: 'POST' });
  setRunningState(false);
  showToast('프로젝트 실행을 중지했습니다.', 'info');
});
el.ceoInstruction.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    if (!state.isRunning) runProject();
  }
});

el.btnNewProject.addEventListener('click', () => {
  if (state.isRunning) {
    showToast('현재 프로젝트가 실행 중입니다.', 'error');
    return;
  }
  state.currentSessionId = null;
  el.sessionMetaPill.classList.add('hidden');
  el.pipelineBanner.classList.add('hidden');
  el.ceoInstruction.value = '';
  resetOfficeForNewRun();
  el.ceoInstruction.focus();
});

el.btnAddStaff.addEventListener('click', () => openStaffEditor('create'));
el.btnModeChat.addEventListener('click', () => setStaffCreateSubmode('chat'));
el.btnModeManual.addEventListener('click', () => setStaffCreateSubmode('manual'));
el.btnStaffChatSend.addEventListener('click', sendStaffBuilderChat);
el.staffChatInput.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    if (!el.btnStaffChatSend.disabled) sendStaffBuilderChat();
  }
});
el.btnDraftToManual.addEventListener('click', () => {
  if (!staffChatDraft) return;
  el.editorId.value = staffChatDraft.id || '';
  el.editorAvatar.value = staffChatDraft.avatar || '🤖';
  el.editorName.value = staffChatDraft.name || '';
  el.editorRole.value = staffChatDraft.role || '';
  el.editorExpertise.value = staffChatDraft.expertise || '';
  el.editorMaxChars.value = staffChatDraft.max_chars || 1500;
  el.editorPrompt.value = staffChatDraft.system_prompt || '';
  setStaffCreateSubmode('manual');
});
el.btnDraftSave.addEventListener('click', async () => {
  if (!staffChatDraft) return;
  try {
    const res = await apiFetch('/api/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: staffChatDraft.id,
        name: staffChatDraft.name,
        role: staffChatDraft.role,
        avatar: staffChatDraft.avatar || '🤖',
        expertise: staffChatDraft.expertise || '',
        max_chars: parseInt(staffChatDraft.max_chars, 10) || 1500,
        system_prompt: staffChatDraft.system_prompt,
        enabled: true,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || '등록 실패');
    }
    closeStaffEditor();
    await loadStaff();
    showToast(`새 AI 비서 '${staffChatDraft.name}'이(가) 등록되었습니다!`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
});
el.editorEngineOverride.addEventListener('change', () => {
  populateEditorModelOptions(el.editorEngineOverride.value, el.editorModelOverride.value);
});
el.btnCloseEditorModal.addEventListener('click', closeStaffEditor);
el.btnCancelEditor.addEventListener('click', closeStaffEditor);
el.btnCloseOutputModal.addEventListener('click', closeStaffOutputModal);
el.btnCopyStaffOutput.addEventListener('click', () => copyToClipboard(state.modalOutputMarkdown, '직원 산출물이 복사되었습니다.'));

el.tabBtnReport.addEventListener('click', () => switchTab('report'));
el.tabBtnLogs.addEventListener('click', () => switchTab('logs'));

el.btnCopyReport.addEventListener('click', () => copyToClipboard(state.finalReportMarkdown, '최종 보고서가 복사되었습니다.'));
el.btnDownloadReport.addEventListener('click', () => {
  if (state.currentSessionId) {
    window.location.href = apiUrlWithToken(`/api/history/${encodeURIComponent(state.currentSessionId)}/download`);
  } else if (state.finalReportMarkdown) {
    const blob = new Blob([state.finalReportMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ai_company_report.md';
    a.click();
    URL.revokeObjectURL(url);
  }
});

el.btnClearLogs.addEventListener('click', () => {
  state.logs = [];
  el.logCountBadge.textContent = '0';
  el.cliLogStream.innerHTML = '<div class="text-slate-500">[system] 화면 로그가 초기화되었습니다. (디스크 ./logs/ 에는 계속 보관됩니다.)</div>';
});

el.btnLoadServerLogs.addEventListener('click', async () => {
  try {
    const res = await apiFetch('/api/logs/app?lines=150');
    const data = await res.json();
    const text = (data.log || '').trim();
    if (!text) {
      showToast('저장된 서버 로그가 아직 없습니다.', 'info');
      return;
    }
    el.cliLogStream.innerHTML = '';
    text.split('\n').forEach((line) => {
      const div = document.createElement('div');
      div.className = 'text-slate-300 leading-relaxed break-all';
      div.textContent = line;
      el.cliLogStream.appendChild(div);
    });
    el.tabPanelLogs.scrollTop = el.tabPanelLogs.scrollHeight;
    showToast('서버 영구 로그(./logs/app.log)를 불러왔습니다.', 'success');
  } catch {
    showToast('서버 로그를 불러오지 못했습니다.', 'error');
  }
});

el.btnDownloadSessionLog.addEventListener('click', () => {
  if (!state.currentSessionId) {
    showToast('먼저 프로젝트를 실행하거나 히스토리에서 세션을 선택해 주세요.', 'info');
    return;
  }
  window.location.href = apiUrlWithToken(`/api/logs/sessions/${encodeURIComponent(state.currentSessionId)}/download`);
});

el.btnOpenHistory.addEventListener('click', openHistoryDrawer);
el.btnCloseHistory.addEventListener('click', closeHistoryDrawer);
el.drawerBackdrop.addEventListener('click', closeHistoryDrawer);

// Bootstrap
async function restoreCurrentSnapshotIfRunning() {
  try {
    const res = await apiFetch('/api/projects/current');
    const snap = await res.json();
    if (!snap.running) return;

    state.currentSessionId = snap.session_id;
    if (snap.session_id) {
      el.currentSessionId.textContent = snap.session_id;
      el.sessionMetaPill.classList.remove('hidden');
    }
    if (snap.ceo_instruction && !el.ceoInstruction.value.trim()) {
      el.ceoInstruction.value = snap.ceo_instruction;
    }
    setRunningState(true);
    showPipelineBanner(snap.stage_message || '실행 중...', true);

    Object.entries(snap.staff_status || {}).forEach(([roleId, st]) => {
      state.officeStatus[roleId] = { ...st };
    });
    renderVirtualOffice();

    (snap.logs || []).forEach((logEvt) => appendCliLog(logEvt));
  } catch {
    // ignore
  }
}

el.btnBannerConnect.addEventListener('click', openEngineSettings);

// One-Click Remote Tunnel Modal
let currentMobileConnectUrl = '';

function renderTunnelModalState(data) {
  if (data && data.running && data.url) {
    el.btnTunnelStart.textContent = '✅ 원격 서버 실행 중';
    el.btnTunnelStart.disabled = true;
    el.remoteActiveBox.classList.remove('hidden');
    el.remoteActiveBox.classList.add('flex');
    el.remoteTunnelUrl.textContent = data.url;
    el.remoteAccessPin.textContent = data.access_token || '(없음)';
    currentMobileConnectUrl = data.mobile_url || data.url;
    el.remoteQrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(currentMobileConnectUrl)}`;
  } else {
    el.btnTunnelStart.textContent = '🚀 원클릭 원격 서버 켜기';
    el.btnTunnelStart.disabled = false;
    el.remoteActiveBox.classList.add('hidden');
    el.remoteActiveBox.classList.remove('flex');
    currentMobileConnectUrl = '';
  }
}

el.btnRemoteConnect.addEventListener('click', async () => {
  el.modalRemoteConnect.classList.remove('hidden');
  el.modalRemoteConnect.classList.add('flex');
  try {
    const res = await apiFetch('/api/tunnel/status');
    if (res.ok) renderTunnelModalState(await res.json());
  } catch {
    // ignore
  }
});

el.btnCloseRemoteModal.addEventListener('click', () => {
  el.modalRemoteConnect.classList.add('hidden');
  el.modalRemoteConnect.classList.remove('flex');
});

el.btnTunnelStart.addEventListener('click', async () => {
  el.btnTunnelStart.disabled = true;
  el.btnTunnelStart.textContent = '⏳ 터널 생성 및 자동 등록 중... (약 5초)';
  try {
    const res = await apiFetch('/api/tunnel/start', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '터널 시작 실패');
    renderTunnelModalState(data);
    showToast('원격 연결 및 GitHub Pages 자동 등록이 완료되었습니다!', 'success');
  } catch (err) {
    el.btnTunnelStart.disabled = false;
    el.btnTunnelStart.textContent = '🚀 원클릭 원격 서버 켜기';
    showToast(err.message, 'error');
  }
});

el.btnTunnelStop.addEventListener('click', async () => {
  const res = await apiFetch('/api/tunnel/stop', { method: 'POST' });
  if (res.ok) renderTunnelModalState(await res.json());
  showToast('원격 연결이 종료되었습니다.', 'info');
});

el.btnCopyMobileUrl.addEventListener('click', () => {
  if (currentMobileConnectUrl) {
    copyToClipboard(currentMobileConnectUrl, '원클릭 모바일 접속 링크가 복사되었습니다!');
  }
});

// Mobile section switcher
function switchMobileSection(target) {
  document.querySelectorAll('[data-mobile-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-mobile-tab') === target);
  });
  el.sectionCommand.classList.toggle('mobile-hidden-section', target !== 'command');
  el.sectionOffice.classList.toggle('mobile-hidden-section', target !== 'office');
  el.sectionReport.classList.toggle('mobile-hidden-section', target !== 'report');
}

document.querySelectorAll('[data-mobile-tab]').forEach((btn) => {
  btn.addEventListener('click', () => switchMobileSection(btn.getAttribute('data-mobile-tab')));
});

switchMobileSection('command');

(async function init() {
  await autoDiscoverEndpointIfRemote();
  await Promise.all([checkHealth(), loadStaff(), loadHistoryList()]);
  await restoreCurrentSnapshotIfRunning();
  connectWebSocket();
})();
