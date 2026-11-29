/* CrewDeck (AI Company OS) — Local Mac Desktop + Firebase Remote Web Controller */

(function setupRemoteBackendBridge() {
  const origFetch = window.fetch.bind(window);
  window.getCrewDeckBaseUrl = () => (window.__CREWDECK_BACKEND_URL || '').replace(/\/+$/, '');
  window.getCrewDeckToken = () => window.__CREWDECK_AUTH_TOKEN || '';
  window.crewdeckApiUrl = (path) => {
    const base = window.getCrewDeckBaseUrl();
    const token = window.getCrewDeckToken();
    let full = path.startsWith('http') ? path : `${base}${path}`;
    if (token && path.startsWith('/api/')) {
      full += (full.includes('?') ? '&' : '?') + `token=${encodeURIComponent(token)}`;
    }
    return full;
  };
  window.fetch = (input, init = {}) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      const base = window.getCrewDeckBaseUrl();
      const token = window.getCrewDeckToken();
      const url = `${base}${input}`;
      const headers = new Headers(init.headers || {});
      if (token) headers.set('Authorization', `Bearer ${token}`);
      return origFetch(url, { ...init, headers });
    }
    return origFetch(input, init);
  };
})();

const CLIENT_ID = `cli_${Math.random().toString(36).slice(2, 10)}`;

async function refreshRemoteTunnelUrlIfNeeded() {
  if (!window.__CREWDECK_WAIT_FOR_FIREBASE_AUTH) return false;
  try {
    const regRes = await fetch(
      `https://raw.githubusercontent.com/lck1315/lck1315.github.io/main/crewdeck/tunnel.json?t=${Date.now()}`,
      { cache: 'no-store' }
    );
    if (!regRes.ok) return false;
    const regData = await regRes.json();
    const nextUrl = String((regData && regData.url) || '').trim().replace(/\/+$/, '');
    if (nextUrl && nextUrl !== window.getCrewDeckBaseUrl()) {
      window.__CREWDECK_BACKEND_URL = nextUrl;
      localStorage.setItem('crewdeck_backend_url', nextUrl);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

const state = {
  staff: [],
  agyModels: [],
  ollamaModels: [],
  globalConfig: { engine: 'agy', agy_model: 'gemini-4-neon-medium', ollama_model: 'gemma4:latest', gemini_model: '' },
  officeStatus: {}, // role_id -> { status, assigned_task, started_at, duration_sec, output, partial_output, error, used_engine, used_model }
  currentSessionId: null,
  projectRound: 0,
  lastProjectInstruction: '',
  lastAssignments: [],
  lastPlanSummary: '',
  finalReportMarkdown: '',
  isRunning: false,
  logs: [],
  ws: null,
  wsReconnectTimer: null,
  timerInterval: null,
  modalOutputMarkdown: '',
  activeOutputRoleId: null,
  attachedFiles: [], // [{ name, content }]
  slides: [],
  currentSlideIndex: 0,
};
window.__crewdeckState = state;

const el = {
  accountBadge: document.getElementById('account-status-badge'),
  accountDot: document.getElementById('account-status-dot'),
  accountText: document.getElementById('account-status-text'),
  cliBadge: document.getElementById('cli-status-badge'),
  cliDot: document.getElementById('cli-status-dot'),
  cliText: document.getElementById('cli-status-text'),
  btnCliLogin: document.getElementById('btn-cli-login'),
  btnCompanyMemory: document.getElementById('btn-company-memory'),
  btnOpenAutopilot: document.getElementById('btn-open-autopilot'),
  autopilotBadge: document.getElementById('autopilot-badge'),
  globalDropOverlay: document.getElementById('global-drop-overlay'),
  fileDropZone: document.getElementById('file-drop-zone'),
  modalAutopilot: document.getElementById('modal-autopilot'),
  btnCloseAutopilot: document.getElementById('btn-close-autopilot'),
  chkKeepAwake: document.getElementById('chk-keep-awake'),
  btnToggleQueueRunner: document.getElementById('btn-toggle-queue-runner'),
  btnClearDoneQueue: document.getElementById('btn-clear-done-queue'),
  formAddQueue: document.getElementById('form-add-queue'),
  queueInstructionInput: document.getElementById('queue-instruction-input'),
  queueDeptSelect: document.getElementById('queue-dept-select'),
  autopilotQueueList: document.getElementById('autopilot-queue-list'),
  formAddSchedule: document.getElementById('form-add-schedule'),
  schedNameInput: document.getElementById('sched-name-input'),
  schedTypeSelect: document.getElementById('sched-type-select'),
  schedWeekdaySelect: document.getElementById('sched-weekday-select'),
  schedTimeInput: document.getElementById('sched-time-input'),
  schedIntervalInput: document.getElementById('sched-interval-input'),
  schedDeptSelect: document.getElementById('sched-dept-select'),
  schedInstructionInput: document.getElementById('sched-instruction-input'),
  autopilotSchedulesList: document.getElementById('autopilot-schedules-list'),
  chkLaunchAgent: document.getElementById('chk-launch-agent'),
  chkInboxWatch: document.getElementById('chk-inbox-watch'),
  btnOpenInboxFolder: document.getElementById('btn-open-inbox-folder'),
  inboxDirHint: document.getElementById('inbox-dir-hint'),
  inputAutopilotWebhook: document.getElementById('input-autopilot-webhook'),
  btnSaveAutopilotSettings: document.getElementById('btn-save-autopilot-settings'),
  modalCompanyMemory: document.getElementById('modal-company-memory'),
  formCompanyMemory: document.getElementById('form-company-memory'),
  btnCloseMemoryModal: document.getElementById('btn-close-memory-modal'),
  btnCancelMemory: document.getElementById('btn-cancel-memory'),
  memCompanyName: document.getElementById('mem-company-name'),
  memProductsContext: document.getElementById('mem-products-context'),
  memRulesTone: document.getElementById('mem-rules-tone'),
  btnEngineSettings: document.getElementById('btn-engine-settings'),
  modalEngineSettings: document.getElementById('modal-engine-settings'),
  formEngineSettings: document.getElementById('form-engine-settings'),
  btnCloseEngineModal: document.getElementById('btn-close-engine-modal'),
  btnCancelEngine: document.getElementById('btn-cancel-engine'),
  cfgEngine: document.getElementById('cfg-engine'),
  cfgAgyFields: document.getElementById('cfg-agy-fields'),
  cfgAgyModel: document.getElementById('cfg-agy-model'),
  cfgAgyEffort: document.getElementById('cfg-agy-effort'),
  btnAgyUpdate: document.getElementById('btn-agy-update'),
  cfgGeminiFields: document.getElementById('cfg-gemini-fields'),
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
  fileInputAttach: document.getElementById('file-input-attach'),
  btnAttachFiles: document.getElementById('btn-attach-files'),
  attachedFilesList: document.getElementById('attached-files-list'),
  chkMeetingMode: document.getElementById('chk-meeting-mode'),
  chkEnterRun: document.getElementById('chk-enter-run'),
  btnRunProject: document.getElementById('btn-run-project'),
  btnCancelProject: document.getElementById('btn-cancel-project'),
  runBtnIcon: document.getElementById('run-btn-icon'),
  runBtnLabel: document.getElementById('run-btn-label'),
  pipelineBanner: document.getElementById('pipeline-banner'),
  pipelineSpinner: document.getElementById('pipeline-spinner'),
  pipelineStageText: document.getElementById('pipeline-stage-text'),
  qaModelSelect: document.getElementById('qa-model-select'),
  btnQaClear: document.getElementById('btn-qa-clear'),
  qaChatMessages: document.getElementById('qa-chat-messages'),
  qaChatInput: document.getElementById('qa-chat-input'),
  btnQaSend: document.getElementById('btn-qa-send'),
  mobTabCommand: document.getElementById('mob-tab-command'),
  mobTabReport: document.getElementById('mob-tab-report'),
  sectionCommand: document.getElementById('section-command'),
  sectionReportCol: document.getElementById('section-report-col'),
  btnSavePanelLayout: document.getElementById('btn-save-panel-layout'),
  btnResetPanelLayout: document.getElementById('btn-reset-panel-layout'),

  staffCountBadge: document.getElementById('staff-count-badge'),
  officeActiveCountBadge: document.getElementById('office-active-count-badge'),
  departmentList: document.getElementById('department-list'),
  btnCreateDept: document.getElementById('btn-create-dept'),
  btnEditTeamChat: document.getElementById('btn-edit-team-chat'),
  modalDeptBuilder: document.getElementById('modal-dept-builder'),
  deptModalIcon: document.getElementById('dept-modal-icon'),
  deptModalTitle: document.getElementById('dept-modal-title'),
  deptModalSubtitle: document.getElementById('dept-modal-subtitle'),
  deptDraftMetaRow: document.getElementById('dept-draft-meta-row'),
  teamDraftMetaBadge: document.getElementById('team-draft-meta-badge'),
  teamChatQuickPrompts: document.getElementById('team-chat-quick-prompts'),
  btnCloseDeptModal: document.getElementById('btn-close-dept-modal'),
  deptChatMessages: document.getElementById('dept-chat-messages'),
  deptDraftCard: document.getElementById('dept-draft-card'),
  deptDraftIconInput: document.getElementById('dept-draft-icon-input'),
  deptDraftNameInput: document.getElementById('dept-draft-name-input'),
  deptDraftDescInput: document.getElementById('dept-draft-desc-input'),
  deptDraftCountLabel: document.getElementById('dept-draft-count-label'),
  btnDeptAddMember: document.getElementById('btn-dept-add-member'),
  deptDraftStaffList: document.getElementById('dept-draft-staff-list'),
  btnDeptSaveActivate: document.getElementById('btn-dept-save-activate'),
  deptChatInput: document.getElementById('dept-chat-input'),
  btnDeptChatSend: document.getElementById('btn-dept-chat-send'),
  deptBuilderModel: document.getElementById('dept-builder-model'),
  deptApplyModelStaff: document.getElementById('dept-apply-model-staff'),
  deptActiveModelStatus: document.getElementById('dept-active-model-status'),
  deptActiveModelText: document.getElementById('dept-active-model-text'),
  selectTeamPreset: document.getElementById('select-team-preset'),
  staffRosterList: document.getElementById('staff-roster-list'),
  btnAddStaff: document.getElementById('btn-add-staff'),
  btnResetStaff: document.getElementById('btn-reset-staff'),
  cmdActiveTeamBadge: document.getElementById('cmd-active-team-badge'),
  cmdActiveTeamName: document.getElementById('cmd-active-team-name'),
  officeActiveTeamBadge: document.getElementById('office-active-team-badge'),

  virtualOfficeGrid: document.getElementById('virtual-office-grid'),
  handoffPlanBoard: document.getElementById('handoff-plan-board'),
  handoffManagerReview: document.getElementById('handoff-manager-review'),
  handoffSharedContext: document.getElementById('handoff-shared-context'),
  handoffRoutesList: document.getElementById('handoff-routes-list'),
  sessionMetaPill: document.getElementById('session-meta-pill'),
  currentSessionId: document.getElementById('current-session-id'),

  tabBtnReport: document.getElementById('tab-btn-report'),
  tabBtnLogs: document.getElementById('tab-btn-logs'),
  tabPanelReport: document.getElementById('tab-panel-report'),
  tabPanelLogs: document.getElementById('tab-panel-logs'),
  reportActions: document.getElementById('report-actions'),
  logActions: document.getElementById('log-actions'),
  btnSlideReport: document.getElementById('btn-slide-report'),
  btnMediaStudio: document.getElementById('btn-media-studio'),
  modalMediaStudio: document.getElementById('modal-media-studio'),
  btnCloseMediaStudio: document.getElementById('btn-close-media-studio'),
  mediaStudioLoading: document.getElementById('media-studio-loading'),
  mediaStudioBody: document.getElementById('media-studio-body'),
  btnCopyNlmPrompt: document.getElementById('btn-copy-nlm-prompt'),
  btnOpenNotebookLm: document.getElementById('btn-open-notebooklm'),
  nlmPromptPreview: document.getElementById('nlm-prompt-preview'),
  btnGenerateVideo: document.getElementById('btn-generate-video'),
  btnDownloadVideo: document.getElementById('btn-download-video'),
  mediaVideoPlayerWrap: document.getElementById('media-video-player-wrap'),
  mediaVideoPlayer: document.getElementById('media-video-player'),
  mediaSlidesCount: document.getElementById('media-slides-count'),
  mediaSlidesGrid: document.getElementById('media-slides-grid'),
  mediaImagePrompts: document.getElementById('media-image-prompts'),
  mediaVideoPrompts: document.getElementById('media-video-prompts'),
  studioFeatureStage: document.getElementById('studio-feature-stage'),
  btnStudioRegenerate: document.getElementById('btn-studio-regenerate'),
  btnOpenFolder: document.getElementById('btn-open-folder'),
  btnCopyReport: document.getElementById('btn-copy-report'),
  btnDownloadPptx: document.getElementById('btn-download-pptx'),
  btnDownloadDocx: document.getElementById('btn-download-docx'),
  btnDownloadXlsx: document.getElementById('btn-download-xlsx'),
  btnDownloadHtml: document.getElementById('btn-download-html'),
  btnDownloadReport: document.getElementById('btn-download-report'),
  btnLoadServerLogs: document.getElementById('btn-load-server-logs'),
  btnDownloadSessionLog: document.getElementById('btn-download-session-log'),
  btnClearLogs: document.getElementById('btn-clear-logs'),
  logCountBadge: document.getElementById('log-count-badge'),

  finalReportEmpty: document.getElementById('final-report-empty'),
  finalReportContent: document.getElementById('final-report-content'),
  deliverableArtifactsBar: document.getElementById('deliverable-artifacts-bar'),
  deliverableCardsGrid: document.getElementById('deliverable-cards-grid'),
  artifactInlinePreview: document.getElementById('artifact-inline-preview'),
  artifactPreviewTitle: document.getElementById('artifact-preview-title'),
  artifactPreviewDownload: document.getElementById('artifact-preview-download'),
  btnCloseArtifactPreview: document.getElementById('btn-close-artifact-preview'),
  artifactPreviewBody: document.getElementById('artifact-preview-body'),
  reportPolishBar: document.getElementById('report-polish-bar'),
  cliLogStream: document.getElementById('cli-log-stream'),

  // Output modal
  modalStaffOutput: document.getElementById('modal-staff-output'),
  modalOutputAvatar: document.getElementById('modal-output-avatar'),
  modalOutputTitle: document.getElementById('modal-output-title'),
  modalOutputSubtitle: document.getElementById('modal-output-subtitle'),
  modalOutputTask: document.getElementById('modal-output-task'),
  modalOutputBody: document.getElementById('modal-output-body'),
  btnSlideStaffOutput: document.getElementById('btn-slide-staff-output'),
  btnCopyStaffOutput: document.getElementById('btn-copy-staff-output'),
  btnCloseOutputModal: document.getElementById('btn-close-output-modal'),
  inputStaffFeedback: document.getElementById('input-staff-feedback'),
  btnRerunStaff: document.getElementById('btn-rerun-staff'),

  // Slide viewer modal
  modalSlideViewer: document.getElementById('modal-slide-viewer'),
  slideDeckTitle: document.getElementById('slide-deck-title'),
  slideCounter: document.getElementById('slide-counter'),
  slideBody: document.getElementById('slide-body'),
  btnCloseSlideModal: document.getElementById('btn-close-slide-modal'),
  btnSlidePrev: document.getElementById('btn-slide-prev'),
  btnSlideNext: document.getElementById('btn-slide-next'),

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
  editorEffortOverride: document.getElementById('editor-effort-override'),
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

  container.querySelectorAll('pre').forEach((pre) => {
    const codeEl = pre.querySelector('code');
    if (codeEl && codeEl.classList.contains('language-mermaid') && window.mermaid) {
      const graphCode = codeEl.innerText;
      const wrapper = document.createElement('div');
      wrapper.className = 'mermaid my-3 p-4 rounded-xl bg-slate-950/90 border border-slate-800 overflow-x-auto flex justify-center';
      wrapper.textContent = graphCode;
      pre.replaceWith(wrapper);
      return;
    }
    if (pre.querySelector('.code-copy-btn')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'code-copy-btn';
    btn.textContent = '복사';
    btn.addEventListener('click', async () => {
      const text = codeEl ? codeEl.innerText : pre.innerText;
      await copyToClipboard(text, '코드 블록이 복사되었습니다.');
      btn.textContent = '복사됨 ✓';
      setTimeout(() => {
        btn.textContent = '복사';
      }, 1500);
    });
    pre.appendChild(btn);
  });

  if (window.mermaid && container.querySelector('.mermaid')) {
    try {
      window.mermaid.initialize({ startOnLoad: false, theme: 'dark', securityLevel: 'loose' });
      window.mermaid.run({ nodes: container.querySelectorAll('.mermaid') });
    } catch {
      // ignore invalid mermaid syntax
    }
  }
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
    const res = await fetch('/api/health');
    const data = await res.json();
    const cli = data.cli || {};
    state.agyModels = cli.agy_models || [];
    state.ollamaModels = cli.ollama_models || [];
    state.globalConfig = {
      engine: cli.engine || 'agy',
      agy_model: cli.agy_model || 'gemini-4-neon-medium',
      ollama_model: cli.ollama_model || 'gemma4:latest',
      gemini_model: cli.gemini_model || '',
    };
    if (state.staff.length) {
      renderStaffRoster();
      renderVirtualOffice();
    }
    populateQaModelOptions();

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

    if (cli.engine === 'agy') {
      if (cli.agy_available) {
        el.cliDot.className = 'w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]';
        const eff = cli.agy_effort ? ` (${cli.agy_effort})` : '';
        el.cliText.textContent = `⚡ ${cli.agy_model || 'gemini-4-neon-medium'}${eff}`;
        el.cliBadge.title = `Google Antigravity CLI 활성 (${cli.agy_path})\n사용 가능 모델 ${state.agyModels.length}개`;
      } else {
        el.cliDot.className = 'w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]';
        el.cliText.textContent = 'Antigravity CLI 미연결';
      }
      el.btnCliLogin.className = 'hidden';
    } else if (cli.engine === 'ollama') {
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
      el.cliBadge.title = `경로: ${cli.path}\n우측 '로그인' 버튼을 눌러 Google 계정을 연결하세요.`;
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
    el.cliText.textContent = '재연결 확인 중...';
    const switched = await refreshRemoteTunnelUrlIfNeeded();
    if (switched) {
      setTimeout(() => {
        Promise.all([checkHealth(), loadDepartments(), loadStaff(), loadHistoryList()]);
      }, 300);
    }
  }
}

function connectWebSocket() {
  if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  const base = window.getCrewDeckBaseUrl ? window.getCrewDeckBaseUrl() : '';
  const token = window.getCrewDeckToken ? window.getCrewDeckToken() : '';
  let wsUrl;
  if (base) {
    wsUrl = `${base.replace(/^http/, 'ws')}/ws${token ? `?token=${encodeURIComponent(token)}` : ''}`;
  } else {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    wsUrl = `${protocol}//${window.location.host}/ws`;
  }
  const ws = new WebSocket(wsUrl);
  state.ws = ws;

  ws.onopen = () => {
    el.wsDot.className = 'w-2 h-2 rounded-full bg-white';
    el.wsText.textContent = 'WS 연결됨';
  };

  ws.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data);
      handleWsEvent(payload);
      if (typeof window.__onCrewDeckWsEvent === 'function') {
        try { window.__onCrewDeckWsEvent(payload); } catch {}
      }
    } catch (err) {
      console.error('WS parse error:', err);
    }
  };

  ws.onclose = async () => {
    el.wsDot.className = 'w-2 h-2 rounded-full bg-zinc-600';
    el.wsText.textContent = '재연결 중...';
    const switched = await refreshRemoteTunnelUrlIfNeeded();
    if (switched) checkHealth();
    clearTimeout(state.wsReconnectTimer);
    state.wsReconnectTimer = setTimeout(connectWebSocket, 2500);
  };
}

function handleWsEvent(evt) {
  switch (evt.type) {
    case 'pipeline_started': {
      const isContinuingProject = Boolean(state.finalReportMarkdown) || state.projectRound > 1;
      state.currentSessionId = evt.session_id;
      el.currentSessionId.textContent = evt.session_id;
      el.sessionMetaPill.classList.remove('hidden');
      const incomingInstr = String(evt.ceo_instruction || '');
      if (
        incomingInstr &&
        !incomingInstr.startsWith('[회의 재소집') &&
        el.ceoInstruction &&
        document.activeElement !== el.ceoInstruction &&
        !el.ceoInstruction.value.trim()
      ) {
        // Keep user's live input box clean when voice/continuation is active
      }
      setRunningState(true);
      if (isContinuingProject) {
        // Keep previous report & staff outputs visible on screen while improving/adding!
        state.staff.forEach((s) => {
          const prev = state.officeStatus[s.id] || {};
          state.officeStatus[s.id] = {
            ...prev,
            status: 'idle',
            partial_output: '',
            error: '',
          };
        });
        renderVirtualOffice();
        showPipelineBanner(`[${state.activeTeamName || '선택된 팀'}] 기존 내용을 유지한 채 추가 지시를 반영해 회의를 재소집 중입니다...`, true);
      } else {
        resetOfficeForNewRun();
        showPipelineBanner(`[${state.activeTeamName || '선택된 팀'}] 업무 지시를 분석하고 있습니다...`, true);
      }
      break;
    }

    case 'instruction_sync':
      if (evt.client_id !== CLIENT_ID && el.ceoInstruction && typeof evt.instruction === 'string') {
        if (el.ceoInstruction.value !== evt.instruction) {
          el.ceoInstruction.value = evt.instruction;
        }
      }
      break;

    case 'workspace_sync':
      if (evt.kind === 'departments_updated' || evt.kind === 'staff_updated') {
        loadDepartments();
        loadStaff();
      } else if (evt.kind === 'history_updated') {
        loadHistoryList();
      }
      break;

    case 'upgrade_progress': {
      const pBar = document.getElementById('upgrade-progress-bar');
      const pTxt = document.getElementById('upgrade-progress-text');
      if (pBar && pTxt && evt.message) {
        pBar.classList.remove('hidden');
        pTxt.textContent = evt.message;
      }
      break;
    }

    case 'web_upgraded': {
      const rBanner = document.getElementById('upgrade-reload-banner');
      if (rBanner) {
        rBanner.classList.remove('hidden');
        rBanner.classList.add('flex');
      }
      showToast('새 웹 버전 배포가 완료되었습니다! 새로고침하면 적용됩니다.', 'success');
      break;
    }

    case 'stage_change':
      showPipelineBanner(evt.message, true);
      break;

    case 'tasks_assigned':
      state.lastAssignments = evt.assignments || [];
      (evt.assignments || []).forEach((a) => {
        const cur = state.officeStatus[a.role] || {};
        state.officeStatus[a.role] = { ...cur, assigned_task: a.task };
      });
      renderVirtualOffice();
      break;

    case 'handoff_plan':
      state.lastPlanSummary = evt.manager_review || evt.project_summary || state.lastPlanSummary;
      renderHandoffPlan(evt);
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
        partial_output: evt.output ? '' : prev.partial_output,
        error: evt.error ?? prev.error,
        message: evt.message ?? prev.message,
        used_engine: evt.used_engine ?? prev.used_engine,
        used_model: evt.used_model ?? prev.used_model,
      };
      renderVirtualOffice();
      if (state.activeOutputRoleId === evt.role_id) {
        refreshActiveOutputModal();
      }
      break;
    }

    case 'staff_stream': {
      const prev = state.officeStatus[evt.role_id] || {};
      state.officeStatus[evt.role_id] = {
        ...prev,
        partial_output: evt.partial_output || '',
      };
      updateCardLivePreview(evt.role_id, evt.partial_output || '');
      if (state.activeOutputRoleId === evt.role_id) {
        refreshActiveOutputModal();
      }
      break;
    }

    case 'manager_stream': {
      const partial = evt.partial_report || '';
      if (partial) {
        renderFinalReport(`${partial}\n\n---\n*⏳ AI 팀장이 최종 임원 보고서를 실시간 작성 중입니다...*`);
      }
      break;
    }

    case 'cli_log':
      appendCliLog(evt);
      break;

    case 'pipeline_completed':
      setRunningState(false);
      showPipelineBanner(`${state.projectRound || 1}차 작업 완료 (총 ${evt.total_duration_sec}초) — 계속 추가 지시하거나 '프로젝트 완료'를 누르세요`, false);
      state.finalReportMarkdown = evt.final_report || state.finalReportMarkdown || '';
      renderFinalReport(state.finalReportMarkdown, evt.generated_artifacts || evt.deliverables || null);
      loadHistoryList();
      if (el.ceoInstruction && document.activeElement !== el.ceoInstruction) {
        el.ceoInstruction.value = '';
        el.ceoInstruction.dataset.restoredDraft = '';
      }
      updateProjectModeUI();
      if (window.innerWidth < 1024) {
        switchMobileSection('report');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      showToast('보고서가 완성되었습니다! 계속 추가 지시하거나 "프로젝트 완료"로 종결하세요.', 'success');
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
function updateStaffCountBadges() {
  const totalCount = state.staff.length;
  const activeCount = state.staff.filter((s) => s.enabled).length;
  if (el.staffCountBadge) {
    el.staffCountBadge.textContent = `활성 ${activeCount} / 총 ${totalCount}명`;
  }
  if (el.officeActiveCountBadge) {
    el.officeActiveCountBadge.textContent = `투입 ${activeCount}명`;
  }
  const teamLabel = state.activeTeamName || '기본 종합팀';
  if (el.cmdActiveTeamName) {
    el.cmdActiveTeamName.textContent = `선택 팀: ${teamLabel} (${activeCount}명)`;
  }
  if (el.officeActiveTeamBadge) {
    el.officeActiveTeamBadge.textContent = teamLabel;
  }
  if (!state.isRunning && el.runBtnLabel) {
    el.runBtnLabel.textContent = `업무 실행 (${activeCount}명)`;
  }
}

async function loadStaff() {
  const [staffRes, teamRes] = await Promise.all([
    fetch('/api/staff'),
    fetch('/api/staff/active-team').catch(() => null),
  ]);
  state.staff = await staffRes.json();
  if (teamRes && teamRes.ok) {
    try {
      const teamData = await teamRes.json();
      if (teamData && teamData.name) state.activeTeamName = teamData.name;
    } catch { }
  }
  state.staff.forEach((s) => {
    if (!state.officeStatus[s.id]) {
      state.officeStatus[s.id] = { status: 'idle' };
    }
  });
  updateStaffCountBadges();
  renderStaffRoster();
  renderVirtualOffice();
}

function getEffectiveModelInfo(member, st = null) {
  const cfg = state.globalConfig || {};
  const engine = (st && st.used_engine) || (member && member.engine_override) || cfg.engine || 'agy';
  let model = (st && st.used_model) || (member && member.model_override) || '';
  if (!model) {
    if (engine === 'agy') model = cfg.agy_model || 'gemini-4-neon-medium';
    else if (engine === 'ollama') model = cfg.ollama_model || 'gemma4:latest';
    else model = cfg.gemini_model || 'gemini-cli';
  }
  const isCustom = Boolean(member && (member.engine_override || member.model_override));
  const icon = engine === 'ollama' ? '💻' : engine === 'gemini' ? '🔑' : '⚡';
  return { engine, model, icon, isCustom };
}

function renderStaffRoster() {
  el.staffRosterList.innerHTML = '';
  state.staff.forEach((member) => {
    const mInfo = getEffectiveModelInfo(member);
    const card = document.createElement('div');
    card.className = `rounded-lg border px-3 py-2.5 transition ${member.enabled
      ? 'bg-[#1a1a20] border-zinc-700 hover:border-zinc-500'
      : 'bg-[#0d0d10] border-zinc-800 opacity-60'
      }`;

    card.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="text-base shrink-0">${escapeHtml(member.avatar || '•')}</span>
          <div class="min-w-0">
            <div class="text-xs font-bold text-white truncate">${escapeHtml(member.name)}</div>
            <div class="text-[10px] text-zinc-300 truncate font-mono">${escapeHtml(mInfo.model)}</div>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" data-edit-id="${escapeHtml(member.id)}"
            class="text-[11px] px-2.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-600 font-medium cursor-pointer">
            편집
          </button>
          <label class="relative inline-flex items-center cursor-pointer" title="활성화 토글">
            <input type="checkbox" data-toggle-id="${escapeHtml(member.id)}" class="sr-only peer" ${member.enabled ? 'checked' : ''}>
            <div class="w-8 h-4 bg-zinc-700 rounded-full peer peer-checked:bg-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-zinc-300 peer-checked:after:bg-black after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:after:translate-x-4"></div>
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
    const res = await fetch(`/api/staff/${encodeURIComponent(staffId)}`, {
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

  const agyList = state.agyModels.length
    ? state.agyModels
    : [
      { id: 'gemini-4-neon-xhigh', label: 'Gemini 4 Neon (XHigh)' },
      { id: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)' },
      { id: 'gemini-4-neon-medium', label: 'Gemini 4 Neon (Medium)' },
      { id: 'gemini-4-neon-low', label: 'Gemini 4 Neon (Low)' },
      { id: 'gemini-4-carbon-high', label: 'Gemini 4 Carbon (High)' },
      { id: 'gemini-4-argon-high', label: 'Gemini 4 Argon (High)' },
      { id: 'gemini-3.8-flash-high', label: 'Gemini 3.8 Flash (High)' },
    ];
  const geminiModels = [
    { value: 'gemini-2.5-pro', label: 'gemini-2.5-pro (고성능 · 심층 추론)' },
    { value: 'gemini-2.5-flash', label: 'gemini-2.5-flash (균형 · 빠른 속도)' },
    { value: 'gemini-2.5-flash-lite', label: 'gemini-2.5-flash-lite (초고속 · 경량)' },
  ];
  const ollamaList = state.ollamaModels.length ? state.ollamaModels : ['gemma4:latest', 'gemma4:e4b'];

  if (!engineOverride || engineOverride === 'agy') {
    const grp = document.createElement('optgroup');
    grp.label = '⚡ Google Antigravity (내 계정 · API 키 불필요)';
    agyList.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `${m.label} [${m.id}]`;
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

  if (!engineOverride || engineOverride === 'gemini') {
    const grp = document.createElement('optgroup');
    grp.label = 'Google Gemini CLI (API 키)';
    geminiModels.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.value;
      opt.textContent = m.label;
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
    bubble.className = `max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${isUser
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
  el.draftMeta.textContent = `${staffChatDraft.role || ''} · ${staffChatDraft.expertise || ''} · ${staffChatDraft.max_chars || 1200}자`;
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
    const res = await fetch('/api/staff/assistant-chat', {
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
        content: '어떤 역할의 AI 비서를 추가하고 싶으신가요? 추가된 인원은 다음 작업부터 즉시 병렬 실무에 함께 투입됩니다!',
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
    el.editorMaxChars.value = 1000;
    el.editorEngineOverride.value = '';
    populateEditorModelOptions('', '');
    el.editorEffortOverride.value = '';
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
    el.editorMaxChars.value = member.max_chars || 1000;
    el.editorEngineOverride.value = member.engine_override || '';
    populateEditorModelOptions(member.engine_override || '', member.model_override || '');
    el.editorEffortOverride.value = member.effort_override || '';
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
    max_chars: parseInt(el.editorMaxChars.value, 10) || 1000,
    engine_override: el.editorEngineOverride.value,
    model_override: el.editorModelOverride.value.trim(),
    effort_override: el.editorEffortOverride.value,
    system_prompt: el.editorPrompt.value.trim(),
  };

  try {
    let res;
    if (mode === 'create') {
      res = await fetch('/api/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...payload, enabled: true }),
      });
    } else {
      res = await fetch(`/api/staff/${encodeURIComponent(id)}`, {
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
  const res = await fetch(`/api/staff/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (res.ok) {
    delete state.officeStatus[id];
    closeStaffEditor();
    await loadStaff();
    showToast('직원이 삭제되었습니다.', 'info');
  }
});

el.btnResetStaff.addEventListener('click', async () => {
  if (!confirm('직원 명단을 기본 4명(planner, developer, designer, qa)으로 초기화할까요?')) return;
  await fetch('/api/staff/reset', { method: 'POST' });
  state.officeStatus = {};
  await loadStaff();
  showToast('기본 직원 명단으로 초기화되었습니다.', 'info');
});

el.selectTeamPreset.addEventListener('change', async () => {
  const presetId = el.selectTeamPreset.value;
  if (!presetId) return;
  try {
    const res = await fetch(`/api/staff/preset/${encodeURIComponent(presetId)}`, { method: 'POST' });
    if (!res.ok) throw new Error('프리셋 적용 실패');
    state.officeStatus = {};
    await loadStaff();
    const label = el.selectTeamPreset.options[el.selectTeamPreset.selectedIndex].text;
    showToast(`'${label}' 조직 구성으로 전환되었습니다!`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.selectTeamPreset.value = '';
  }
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
  const ttsBtnOff = document.getElementById('btn-tts-report');
  if (ttsBtnOff) ttsBtnOff.disabled = true;
  el.btnDownloadReport.disabled = true;
  el.btnDownloadPptx.disabled = true;
  el.btnDownloadDocx.disabled = true;
  el.btnDownloadXlsx.disabled = true;
  el.btnDownloadHtml.disabled = true;
  el.btnSlideReport.disabled = true;
  el.btnMediaStudio.disabled = true;
  el.btnOpenFolder.disabled = !state.currentSessionId;
  if (el.handoffPlanBoard) {
    el.handoffPlanBoard.classList.add('hidden');
    el.handoffRoutesList.innerHTML = '';
  }
  if (el.deliverableArtifactsBar) el.deliverableArtifactsBar.classList.add('hidden');
  if (el.artifactInlinePreview) el.artifactInlinePreview.classList.add('hidden');
  if (el.reportPolishBar) el.reportPolishBar.classList.add('hidden');
  renderVirtualOffice();
}

function getStaffDisplayName(roleId) {
  const m = state.staff.find((s) => s.id === roleId);
  return m ? `${m.avatar || '🤖'} ${m.name}` : roleId;
}

function renderHandoffPlan(plan) {
  if (!el.handoffPlanBoard) return;
  if (!plan || (!plan.manager_review && !plan.shared_context && !(plan.handoffs && plan.handoffs.length))) {
    el.handoffPlanBoard.classList.add('hidden');
    return;
  }
  el.handoffPlanBoard.classList.remove('hidden');
  el.handoffManagerReview.textContent = plan.manager_review || '1차 보고서 검수 완료';
  el.handoffSharedContext.textContent = plan.shared_context || '부서 간 공통 방향이 공유되었습니다.';
  el.handoffRoutesList.innerHTML = '';

  const handoffs = Array.isArray(plan.handoffs) ? plan.handoffs : [];
  handoffs.forEach((h) => {
    const fromRoles = Array.isArray(h.from_roles) ? h.from_roles : [];
    const fromLabel = fromRoles.length
      ? fromRoles.map((r) => getStaffDisplayName(r)).join(', ')
      : '👔 AI 팀장';
    const toLabel = getStaffDisplayName(h.to_role || '');

    const card = document.createElement('div');
    card.className = 'rounded-lg bg-slate-900/90 border border-indigo-500/25 p-2.5 flex flex-col gap-1.5 text-xs';
    card.innerHTML = `
      <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
        <span class="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700">${escapeHtml(fromLabel)}</span>
        <span class="text-indigo-400">→</span>
        <span class="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-200 border border-indigo-500/40">${escapeHtml(toLabel)}</span>
      </div>
      ${h.shared_summary ? `<div class="text-[11px] text-slate-300 leading-relaxed"><span class="text-sky-300 font-semibold">공유 내용:</span> ${escapeHtml(h.shared_summary)}</div>` : ''}
      ${h.instruction ? `<div class="text-[11px] text-amber-200/90 leading-relaxed"><span class="text-amber-300 font-semibold">2차 지시:</span> ${escapeHtml(h.instruction)}</div>` : ''}
    `;
    el.handoffRoutesList.appendChild(card);
  });
}

function getStatusBadgeHtml(st) {
  const status = st.status || 'idle';
  switch (status) {
    case 'thinking':
      return `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-zinc-800 text-white border border-zinc-500">배정 중</span>`;
    case 'queued':
      return `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-zinc-900 text-zinc-200 border border-dashed border-zinc-500">후속 대기</span>`;
    case 'skipped':
      return `<span class="px-2 py-0.5 rounded text-[10px] font-mono bg-zinc-950 text-zinc-400 border border-zinc-800">절약 제외</span>`;
    case 'working': {
      const elapsed = st.started_at ? Math.max(0, Math.floor(Date.now() / 1000 - st.started_at)) : 0;
      return `<span class="px-2 py-0.5 rounded text-[10px] font-mono bg-white text-black font-bold" data-timer-started="${st.started_at || ''}">작성 ${elapsed}s</span>`;
    }
    case 'done':
      return `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-zinc-800 text-white border border-zinc-600">완료 ✓</span>`;
    case 'error':
      return `<span class="px-2 py-0.5 rounded text-[10px] font-mono bg-zinc-900 text-zinc-200 border border-zinc-600">오류</span>`;
    default:
      return `<span class="px-2 py-0.5 rounded text-[10px] font-mono bg-zinc-900 text-zinc-300 border border-zinc-700">대기</span>`;
  }
}

function renderVirtualOffice() {
  el.virtualOfficeGrid.innerHTML = '';
  const visibleStaff = state.staff.filter((s) => s.enabled);

  if (visibleStaff.length === 0) {
    el.virtualOfficeGrid.innerHTML = `
      <div class="col-span-full py-6 text-center text-xs text-zinc-300">
        활성화된 팀원이 없습니다.
      </div>`;
    return;
  }

  visibleStaff.forEach((member) => {
    const st = state.officeStatus[member.id] || { status: 'idle' };
    const status = st.status || 'idle';

    let cardBorder = 'border-zinc-700 bg-[#1a1a20]';
    if (status === 'thinking') cardBorder = 'border-zinc-400 bg-[#202028] card-thinking';
    else if (status === 'queued') cardBorder = 'border-dashed border-zinc-500 bg-[#15151a]';
    else if (status === 'skipped') cardBorder = 'border-zinc-800 bg-[#0d0d10] opacity-55';
    else if (status === 'working') cardBorder = 'border-white bg-[#202028]';
    else if (status === 'done') cardBorder = 'border-zinc-500 bg-[#1a1a20] hover:border-white';
    else if (status === 'error') cardBorder = 'border-zinc-600 bg-[#1a1a20]';

    const canInspect = Boolean(st.output || st.partial_output || st.error) && status !== 'skipped';
    const card = document.createElement('div');
    card.className = `rounded-lg border p-3 transition flex flex-col justify-between gap-2 ${cardBorder} ${canInspect ? 'cursor-pointer' : ''}`;

    const taskPreview = st.assigned_task
      ? escapeHtml(st.assigned_task)
      : escapeHtml(st.message || '업무 지시 대기 중');

    const liveSnippet = st.partial_output
      ? escapeHtml(st.partial_output.replace(/\s+/g, ' ').slice(-90))
      : '';

    card.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 min-w-0">
          <span class="text-sm shrink-0">${escapeHtml(member.avatar || '•')}</span>
          <span class="text-xs font-bold text-white truncate">${escapeHtml(member.name)}</span>
        </div>
        ${getStatusBadgeHtml(st)}
      </div>

      <p class="text-[11px] text-zinc-200 line-clamp-2 leading-relaxed min-h-[1.9rem]">${taskPreview}</p>

      ${status === 'working'
        ? `<div class="flex flex-col gap-1">
               <div data-live-preview="${escapeHtml(member.id)}" class="text-[10px] font-mono text-white bg-[#070709] border border-zinc-700 rounded px-2 py-1 truncate">${liveSnippet || '작성 중...'}</div>
               <div class="working-progress-bar h-1 rounded-full w-full"></div>
             </div>`
        : canInspect
          ? '<div class="text-[10px] font-semibold text-zinc-200 hover:text-white flex items-center justify-between pt-1.5 border-t border-zinc-700"><span>결과 보기</span><span>→</span></div>'
          : ''
      }
    `;

    if (canInspect) {
      card.addEventListener('click', () => openStaffOutputModal(member, st));
    }

    el.virtualOfficeGrid.appendChild(card);
  });
}

setInterval(() => {
  document.querySelectorAll('[data-timer-started]').forEach((badge) => {
    const startedAt = parseFloat(badge.getAttribute('data-timer-started'));
    if (!Number.isNaN(startedAt) && startedAt > 0) {
      const elapsed = Math.max(0, Math.floor(Date.now() / 1000 - startedAt));
      badge.textContent = `작업 중 ${elapsed}s`;
    }
  });
}, 1000);

function updateCardLivePreview(roleId, partialText) {
  const box = document.querySelector(`[data-live-preview="${roleId}"]`);
  if (!box) return;
  const snippet = (partialText || '').replace(/\s+/g, ' ').slice(-120);
  box.textContent = snippet || 'AI가 내용을 작성하고 있습니다...';
}

function refreshActiveOutputModal() {
  if (!state.activeOutputRoleId) return;
  const member = state.staff.find((s) => s.id === state.activeOutputRoleId);
  const st = state.officeStatus[state.activeOutputRoleId] || {};
  if (!member) return;

  el.modalOutputAvatar.textContent = member.avatar || '🤖';
  el.modalOutputTitle.textContent = `${member.name} — 실시간 작업 & 상세 내용`;
  const statusLabel = st.status === 'working'
    ? '✍️ 실시간 작성 중...'
    : st.status === 'thinking'
      ? '🧠 업무 분석 중...'
      : st.status === 'done'
        ? `✅ 보고 완료 (${st.duration_sec ?? 0}s)`
        : st.status === 'error'
          ? '❌ 오류 발생'
          : '대기 중';
  const mInfo = getEffectiveModelInfo(member, st);
  el.modalOutputSubtitle.textContent = `${mInfo.icon} ${mInfo.model} · ${statusLabel}`;
  el.modalOutputTask.textContent = st.assigned_task || st.message || '-';

  let content = '';
  if (st.output) {
    content = st.output;
  } else if (st.partial_output) {
    content = `${st.partial_output}\n\n---\n*⏳ 계속 작성 중입니다...*`;
  } else if (st.error) {
    content = `### 오류 발생\n\`\`\`\n${st.error}\n\`\`\``;
  } else if (st.status === 'thinking') {
    content = '### 🧠 업무 분석 중\n팀장이 배정한 업무를 바탕으로 작업 순서를 준비하고 있습니다. 곧 실시간 작성 내용이 표시됩니다.';
  } else {
    content = '### ⏳ 작업 준비 중\n곧 실시간 작성 내용이 표시됩니다.';
  }

  state.modalOutputMarkdown = content;
  renderMarkdownWithCopy(el.modalOutputBody, content);
}

function openStaffOutputModal(member, st) {
  state.activeOutputRoleId = member.id;
  refreshActiveOutputModal();
  el.modalStaffOutput.classList.remove('hidden');
  el.modalStaffOutput.classList.add('flex');
}

function closeStaffOutputModal() {
  state.activeOutputRoleId = null;
  el.modalStaffOutput.classList.add('hidden');
  el.modalStaffOutput.classList.remove('flex');
}

// ------------------------------------------------------------------
// Pipeline Execution, Report & CLI Logs
// ------------------------------------------------------------------
function updateProjectModeUI() {
  const hasActive = Boolean(state.currentSessionId);
  const activeCount = state.staff.filter((s) => s.enabled).length || 4;
  const btnCompleteMain = document.getElementById('btn-complete-project');
  const btnCompleteLo = document.getElementById('btn-lo-complete-project');
  const loInput = document.getElementById('lo-instruction-input');
  const loRun = document.getElementById('btn-lo-run');

  if (btnCompleteMain) {
    btnCompleteMain.classList.toggle('hidden', !hasActive || state.isRunning);
  }
  if (btnCompleteLo) {
    btnCompleteLo.classList.toggle('hidden', !hasActive || state.isRunning);
  }
  if (el.runBtnLabel) {
    el.runBtnLabel.textContent = state.isRunning
      ? `추가 지시 재소집 (${activeCount}명)`
      : hasActive
        ? `추가 지시 실행 (${activeCount}명)`
        : `업무 실행 (${activeCount}명)`;
  }
  if (loRun) {
    loRun.textContent = state.isRunning ? '재소집' : hasActive ? '추가 실행' : '지시 실행';
  }
  if (loInput) {
    loInput.placeholder = state.isRunning
      ? '실행 중 추가 지시 입력 (회의 재소집)...'
      : hasActive
        ? '현재 프로젝트에 추가 지시 입력...'
        : '오피스에서 바로 새 업무 지시하기...';
  }
}

function setRunningState(running) {
  state.isRunning = running;
  // Keep run button enabled so CEO can submit additional instructions to reconvene the meeting anytime
  el.btnRunProject.disabled = false;
  el.btnCancelProject.classList.toggle('hidden', !running);
  el.runBtnIcon.textContent = '';
  updateProjectModeUI();
}

function showPipelineBanner(text, spinning) {
  el.pipelineBanner.classList.remove('hidden');
  el.pipelineStageText.textContent = text;
  el.pipelineSpinner.style.display = spinning ? 'inline-block' : 'none';
}

function buildStaffProgressSummary() {
  const lines = [];
  for (const member of state.staff || []) {
    if (!member.enabled) continue;
    const st = state.officeStatus[member.id];
    if (!st) continue;
    const snippet = (st.output || st.partial_output || '').trim().replace(/\s+/g, ' ').slice(0, 320);
    if (st.assigned_task || snippet) {
      lines.push(`- ${member.name}(${member.role}, 상태:${st.status}): 과업="${st.assigned_task || ''}" | 진행내용="${snippet || '진행 중'}"`);
    }
  }
  return lines.join('\n');
}

async function runProject() {
  const instruction = el.ceoInstruction.value.trim();
  if (!instruction) {
    showToast('CEO 지시사항을 입력해 주세요.', 'error');
    el.ceoInstruction.focus();
    return;
  }

  const wasRunning = Boolean(state.isRunning);
  const isContinuation = wasRunning || Boolean(state.currentSessionId) || Boolean(state.finalReportMarkdown);
  state.projectRound = isContinuation ? (state.projectRound || 1) + 1 : 1;
  const prevInstruction = state.lastProjectInstruction || '';
  state.lastProjectInstruction = isContinuation && prevInstruction
    ? `${prevInstruction}\n+ ${instruction}`
    : instruction;

  let effectiveInstruction = instruction;
  if (isContinuation) {
    const progressText = buildStaffProgressSummary();
    const prevReportText = (state.finalReportMarkdown || '').slice(0, 4000).trim();
    effectiveInstruction = `[회의 재소집 · ${state.projectRound}차 추가 지시 반영]
- 기존 누적 CEO 지시:
${prevInstruction || '(이전 지시 이어서 진행)'}
${prevReportText ? `- 기존 완성 보고서 (삭제 금지 · 아래 내용에 통합 개선):\n${prevReportText}\n` : ''}${progressText ? `- 현재까지 팀원 진행/완료 현황:\n${progressText}\n` : ''}
[이번 CEO 추가 지시]
${instruction}

[팀장 및 팀원 판단 규칙]
1. 팀장은 위 기존 지시와 이번 추가 지시를 통합해 회의를 다시 소집하고, 각 팀원에게 역할을 다시 분배하세요.
2. 각 팀원은 자신의 기존 진행/완료 내용과 추가 지시를 비교하여, 방향이 달라졌거나 다시 해야 하는 부분은 새로 다시 진행하고, 기존 진행과 같거나 이어서 발전시킬 수 있는 부분은 기존 내용에 이어서 보완·확장하세요.
3. [기존 보고서 유지 및 통합 개선 필수]: 최종 보고서 작성 시 기존 보고서의 핵심 내용을 절대 삭제하지 말고, 기존 보고서에 이번 추가 지시 내용을 자연스럽게 통합·보완·개선한 완전한 최신 누적본을 작성하세요.`;
  }

  // Clear input immediately so voice/text can continue accumulating new instructions
  el.ceoInstruction.value = '';
  el.ceoInstruction.dataset.restoredDraft = '';
  const loInput = document.getElementById('lo-instruction-input');
  if (loInput) loInput.value = '';
  if (typeof broadcastInstructionDraft === 'function') broadcastInstructionDraft('');

  setRunningState(true);
  if (isContinuation) {
    showToast(
      wasRunning
        ? '추가 지시 접수! 팀장 회의를 다시 소집해 팀원들에게 재분배합니다.'
        : '추가 지시를 반영해 회의를 재소집합니다!',
      'info',
    );
  }
  try {
    const res = await fetch('/api/projects/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ceo_instruction: effectiveInstruction,
        attachments: state.attachedFiles,
        meeting_mode: Boolean((el.chkMeetingMode && el.chkMeetingMode.checked) || isContinuation),
        interrupt_and_replan: wasRunning,
      }),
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

function renderFinalReport(markdownText, artifacts = null) {
  if (!markdownText) return;
  el.finalReportEmpty.classList.add('hidden');
  el.finalReportContent.classList.remove('hidden');
  renderMarkdownWithCopy(el.finalReportContent, markdownText);
  el.btnCopyReport.disabled = false;
  const ttsBtnOn = document.getElementById('btn-tts-report');
  if (ttsBtnOn) ttsBtnOn.disabled = false;
  el.btnDownloadReport.disabled = false;
  el.btnDownloadPptx.disabled = !state.currentSessionId;
  el.btnDownloadDocx.disabled = !state.currentSessionId;
  el.btnDownloadXlsx.disabled = !state.currentSessionId;
  el.btnDownloadHtml.disabled = !state.currentSessionId;
  el.btnSlideReport.disabled = false;
  el.btnMediaStudio.disabled = !state.currentSessionId;
  el.btnOpenFolder.disabled = !state.currentSessionId;
  if (el.reportPolishBar && state.currentSessionId) {
    el.reportPolishBar.classList.remove('hidden');
    el.reportPolishBar.classList.add('flex');
  }
  if (state.currentSessionId) {
    renderDeliverableCards(artifacts);
  }
  updateProjectModeUI();
}

function renderDeliverableCards(artifacts = null) {
  if (!el.deliverableArtifactsBar || !el.deliverableCardsGrid || !state.currentSessionId) return;
  const sid = state.currentSessionId;
  const items = Array.isArray(artifacts) && artifacts.length
    ? artifacts
    : [
      { type: 'pptx', label: 'PowerPoint (.pptx)', download_url: `/api/history/${sid}/pptx` },
      { type: 'xlsx', label: 'Excel 시트 (.xlsx)', download_url: `/api/history/${sid}/xlsx` },
      { type: 'docx', label: 'Word 보고서 (.docx)', download_url: `/api/history/${sid}/docx` },
      { type: 'html', label: '인쇄·PDF (.html)', download_url: `/api/history/${sid}/html` },
    ];

  const badgeMap = {
    pptx: { icon: '📊', tag: 'PPTX', cls: 'border-amber-400/25 bg-amber-500/10 text-amber-200' },
    xlsx: { icon: '📈', tag: 'XLSX', cls: 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200' },
    docx: { icon: '📝', tag: 'DOCX', cls: 'border-sky-400/25 bg-sky-500/10 text-sky-200' },
    html: { icon: '🌐', tag: 'PDF/HTML', cls: 'border-indigo-400/25 bg-indigo-500/10 text-indigo-200' },
  };

  el.deliverableArtifactsBar.classList.remove('hidden');
  el.deliverableArtifactsBar.classList.add('flex');
  el.deliverableCardsGrid.innerHTML = '';

  items.forEach((item) => {
    const meta = badgeMap[item.type] || badgeMap.docx;
    const dlUrl = window.crewdeckApiUrl ? window.crewdeckApiUrl(item.download_url) : item.download_url;
    const card = document.createElement('div');
    card.className = 'rounded-xl border border-white/[0.08] bg-card/80 p-3 flex flex-col gap-2 justify-between';
    card.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-semibold text-white truncate">${meta.icon} ${escapeHtml(item.label || meta.tag)}</span>
        <span class="px-1.5 py-0.5 rounded text-[10px] font-mono border ${meta.cls}">${meta.tag}</span>
      </div>
      <div class="flex items-center gap-1.5">
        <button type="button" data-preview-type="${escapeHtml(item.type)}"
          class="flex-1 py-1 rounded-lg text-[11px] font-medium bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 cursor-pointer">
          미리보기
        </button>
        <a href="${dlUrl}" download
          class="flex-1 py-1 rounded-lg text-[11px] font-medium text-center bg-indigo-600/80 hover:bg-indigo-500 text-white">
          다운로드
        </a>
      </div>
    `;
    card.querySelector('[data-preview-type]').addEventListener('click', () => openInlineArtifactPreview(item.type, dlUrl));
    el.deliverableCardsGrid.appendChild(card);
  });
}

async function openInlineArtifactPreview(type, downloadUrl) {
  if (!state.currentSessionId || !el.artifactInlinePreview) return;
  const sid = encodeURIComponent(state.currentSessionId);
  el.artifactInlinePreview.classList.remove('hidden');
  el.artifactInlinePreview.classList.add('flex');
  el.artifactPreviewDownload.href = downloadUrl;
  el.artifactPreviewBody.innerHTML = '<div class="py-6 text-center text-xs text-slate-400">미리보기를 준비하고 있습니다...</div>';

  if (type === 'pptx') {
    el.artifactPreviewTitle.textContent = 'PowerPoint 슬라이드 미리보기';
    try {
      const res = await fetch(`/api/history/${sid}/studio/generate/slide_deck`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || '슬라이드 미리보기 실패');
      const slides = data.slides || [];
      let curIdx = 0;
      const renderSlideBox = () => {
        const s = slides[curIdx];
        const imgUrl = window.crewdeckApiUrl
          ? window.crewdeckApiUrl(`/api/history/${sid}/media/file/${encodeURIComponent(s.filename)}`)
          : `/api/history/${sid}/media/file/${encodeURIComponent(s.filename)}`;
        el.artifactPreviewBody.innerHTML = `
          <div class="flex flex-col gap-2.5">
            <img src="${imgUrl}" alt="${escapeHtml(s.title)}" class="w-full rounded-xl border border-white/[0.08] aspect-video object-contain bg-black" />
            <div class="flex items-center justify-between gap-2 text-xs">
              <button type="button" id="inline-slide-prev" class="px-3 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white cursor-pointer" ${curIdx === 0 ? 'disabled style="opacity:0.4"' : ''}>◀ 이전</button>
              <span class="font-mono text-slate-300">${curIdx + 1} / ${slides.length} · ${escapeHtml(s.title)}</span>
              <button type="button" id="inline-slide-next" class="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer" ${curIdx === slides.length - 1 ? 'disabled style="opacity:0.4"' : ''}>다음 ▶</button>
            </div>
          </div>
        `;
        const pBtn = document.getElementById('inline-slide-prev');
        const nBtn = document.getElementById('inline-slide-next');
        if (pBtn) pBtn.addEventListener('click', () => { if (curIdx > 0) { curIdx -= 1; renderSlideBox(); } });
        if (nBtn) nBtn.addEventListener('click', () => { if (curIdx < slides.length - 1) { curIdx += 1; renderSlideBox(); } });
      };
      if (slides.length) renderSlideBox();
    } catch (err) {
      el.artifactPreviewBody.innerHTML = `<div class="py-4 text-xs text-rose-300">${escapeHtml(err.message)}</div>`;
    }
    return;
  }

  if (type === 'xlsx') {
    el.artifactPreviewTitle.textContent = 'Excel 시트 미리보기';
    try {
      const res = await fetch(`/api/history/${sid}/xlsx-preview`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Excel 미리보기 실패');
      const sheets = data.sheets || [];
      let activeSheet = 0;
      const renderSheet = () => {
        const sh = sheets[activeSheet] || { name: 'Sheet1', rows: [] };
        const tabsHtml = sheets
          .map((s, idx) => `<button type="button" data-sheet-idx="${idx}" class="px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer ${idx === activeSheet ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30' : 'bg-white/[0.04] text-slate-400'}">${escapeHtml(s.name)}</button>`)
          .join('');
        const rowsHtml = (sh.rows || [])
          .map((r, rIdx) => `<tr>${r.map((cell) => rIdx === 0 ? `<th class="border border-white/[0.08] bg-white/[0.06] px-2.5 py-1.5 text-left font-semibold text-white whitespace-nowrap">${escapeHtml(cell)}</th>` : `<td class="border border-white/[0.06] px-2.5 py-1.5 text-slate-300 align-top max-w-[320px] break-words">${escapeHtml(cell)}</td>`).join('')}</tr>`)
          .join('');
        el.artifactPreviewBody.innerHTML = `
          <div class="flex flex-col gap-2.5">
            <div class="flex flex-wrap gap-1.5">${tabsHtml}</div>
            <div class="overflow-auto max-h-[340px] rounded-xl border border-white/[0.08]">
              <table class="w-full border-collapse text-[11px]">${rowsHtml}</table>
            </div>
          </div>
        `;
        el.artifactPreviewBody.querySelectorAll('[data-sheet-idx]').forEach((b) => {
          b.addEventListener('click', () => {
            activeSheet = parseInt(b.getAttribute('data-sheet-idx'), 10) || 0;
            renderSheet();
          });
        });
      };
      renderSheet();
    } catch (err) {
      el.artifactPreviewBody.innerHTML = `<div class="py-4 text-xs text-rose-300">${escapeHtml(err.message)}</div>`;
    }
    return;
  }

  if (type === 'html') {
    el.artifactPreviewTitle.textContent = '인쇄·PDF 문서 미리보기';
    el.artifactPreviewBody.innerHTML = `<iframe src="${downloadUrl}" class="w-full h-[380px] rounded-xl bg-white border border-white/[0.1]"></iframe>`;
    return;
  }

  el.artifactPreviewTitle.textContent = 'Word 문서 미리보기';
  el.artifactPreviewBody.innerHTML = '<div class="text-xs text-slate-300 leading-relaxed">아래 보고서 본문이 Word(.docx) 양식과 표 그대로 깔끔하게 저장됩니다. 우측 상단 <strong>다운로드</strong> 버튼을 눌러 바로 받으세요.</div>';
}

if (el.btnCloseArtifactPreview) {
  el.btnCloseArtifactPreview.addEventListener('click', () => {
    el.artifactInlinePreview.classList.add('hidden');
  });
}

document.querySelectorAll('[data-polish-prompt]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = btn.getAttribute('data-polish-prompt') || '';
    if (!p || !el.qaChatInput) return;
    el.qaChatInput.value = p;
    sendQuickQa();
    if (window.innerWidth < 1024) switchMobileSection('command');
  });
});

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
    const res = await fetch('/api/history');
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
      await fetch(`/api/history/${encodeURIComponent(item.session_id)}`, { method: 'DELETE' });
      await loadHistoryList();
      showToast('히스토리가 삭제되었습니다.', 'info');
    });

    card.addEventListener('click', () => restoreHistorySession(item.session_id, true));
    el.historyListContainer.appendChild(card);
  });
}

async function restoreHistorySession(sessionId, notify = false) {
  try {
    const res = await fetch(`/api/history/${encodeURIComponent(sessionId)}`);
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
        used_engine: item.used_engine,
        used_model: item.used_model,
      };
    });
    renderVirtualOffice();
    if (record.handoff_plan) {
      renderHandoffPlan(record.handoff_plan);
    }

    state.finalReportMarkdown = record.final_report || '';
    renderFinalReport(state.finalReportMarkdown, record.generated_artifacts || null);
    showPipelineBanner(`최근 완료 보고서 (${record.session_id} · 총 ${record.total_duration_sec}s)`, false);
    closeHistoryDrawer();
    switchTab('report');
    if (notify) showToast('과거 프로젝트를 불러왔습니다.', 'success');
  } catch (err) {
    if (notify) showToast(err.message, 'error');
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
  const eng = el.cfgEngine.value;
  el.cfgAgyFields.classList.toggle('hidden', eng !== 'agy');
  el.cfgAgyFields.classList.toggle('flex', eng === 'agy');
  el.cfgGeminiFields.classList.toggle('hidden', eng !== 'gemini');
  el.cfgGeminiFields.classList.toggle('flex', eng === 'gemini');
  el.cfgOllamaFields.classList.toggle('hidden', eng !== 'ollama');
  el.cfgOllamaFields.classList.toggle('flex', eng === 'ollama');
}

async function openEngineSettings() {
  try {
    const res = await fetch('/api/config');
    const cfg = await res.json();
    el.cfgEngine.value = cfg.engine || 'agy';
    el.cfgAgyEffort.value = cfg.agy_effort || '';

    const agyModels = cfg.agy_models || state.agyModels || [];
    state.agyModels = agyModels;
    el.cfgAgyModel.innerHTML = '';
    if (!agyModels.length) {
      el.cfgAgyModel.innerHTML = '<option value="gemini-4-neon-medium">Gemini 4 Neon (Medium)</option>';
    } else {
      agyModels.forEach((m) => {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = `${m.label} (${m.id})`;
        if (m.id === cfg.agy_model) opt.selected = true;
        el.cfgAgyModel.appendChild(opt);
      });
    }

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
el.btnAgyUpdate.addEventListener('click', async () => {
  el.btnAgyUpdate.disabled = true;
  el.btnAgyUpdate.textContent = '⏳ 업데이트 중...';
  try {
    const res = await fetch('/api/agy/update', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      await openEngineSettings();
      await checkHealth();
      showToast(`Antigravity CLI 최신 업데이트 완료! (모델 ${data.models_count || 0}개 동기화)`, 'success');
    } else {
      showToast(data.error || data.output || '업데이트 확인 완료', 'info');
    }
  } catch {
    showToast('업데이트 확인 중 오류가 발생했습니다.', 'error');
  } finally {
    el.btnAgyUpdate.disabled = false;
    el.btnAgyUpdate.textContent = '🔄 최신 업데이트';
  }
});

document.querySelectorAll('[data-quick-prompt]').forEach((btn) => {
  btn.addEventListener('click', () => {
    el.ceoInstruction.value = btn.getAttribute('data-quick-prompt') || '';
    el.ceoInstruction.focus();
  });
});
el.btnCloseEngineModal.addEventListener('click', closeEngineSettings);
el.btnCancelEngine.addEventListener('click', closeEngineSettings);

el.formEngineSettings.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    engine: el.cfgEngine.value,
    agy_model: el.cfgAgyModel.value,
    agy_effort: el.cfgAgyEffort.value,
    gemini_model: el.cfgGeminiModel.value.trim(),
    ollama_model: el.cfgOllamaModel.value,
  };
  const newKey = el.cfgApiKey.value.trim();
  if (newKey) payload.gemini_api_key = newKey;

  const res = await fetch('/api/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (res.ok) {
    closeEngineSettings();
    await Promise.all([checkHealth(), loadStaff(), loadHistoryList()]);
    showToast('설정이 저장되었습니다.', 'success');
  } else {
    showToast('설정 저장에 실패했습니다.', 'error');
  }
});

el.btnCliLogin.addEventListener('click', async () => {
  try {
    const res = await fetch('/api/cli/login', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '터미널 실행 실패');
    showToast('터미널이 열렸습니다. Google 로그인 후 CLI 배지를 클릭해 상태를 갱신하세요!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

el.btnRunProject.addEventListener('click', runProject);
el.btnCancelProject.addEventListener('click', async () => {
  await fetch('/api/projects/cancel', { method: 'POST' });
  setRunningState(false);
  showToast('프로젝트 실행을 중지했습니다.', 'info');
});

if (el.chkEnterRun) {
  const savedEnter = localStorage.getItem('crewdeck_enter_run');
  if (savedEnter !== null) {
    el.chkEnterRun.checked = savedEnter === 'true';
  }
  el.chkEnterRun.addEventListener('change', () => {
    localStorage.setItem('crewdeck_enter_run', String(el.chkEnterRun.checked));
    showToast(el.chkEnterRun.checked ? 'Enter 키로 바로 실행합니다.' : 'Enter는 줄바꿈, Cmd/Ctrl+Enter로 실행합니다.', 'info');
  });
}

el.ceoInstruction.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  const enterEnabled = !el.chkEnterRun || el.chkEnterRun.checked;
  const isCmdEnter = e.key === 'Enter' && (e.metaKey || e.ctrlKey);
  const isPlainEnter = e.key === 'Enter' && !e.shiftKey && enterEnabled;
  if (isCmdEnter || isPlainEnter) {
    e.preventDefault();
    if (!state.isRunning) runProject();
  }
});

function completeCurrentProject(fromVoice = false) {
  if (state.isRunning) {
    showToast('현재 프로젝트가 실행 중입니다. 완료 또는 중지 후 종결해 주세요.', 'error');
    return false;
  }
  state.currentSessionId = null;
  state.projectRound = 0;
  state.lastProjectInstruction = '';
  state.lastAssignments = [];
  state.lastPlanSummary = '';
  state.finalReportMarkdown = '';
  el.sessionMetaPill.classList.add('hidden');
  el.pipelineBanner.classList.add('hidden');
  if (el.deliverableArtifactsBar) el.deliverableArtifactsBar.classList.add('hidden');
  if (el.reportPolishBar) el.reportPolishBar.classList.add('hidden');
  el.ceoInstruction.value = '';
  el.ceoInstruction.dataset.restoredDraft = '';
  const loInput = document.getElementById('lo-instruction-input');
  if (loInput) loInput.value = '';
  broadcastInstructionDraft('');
  resetOfficeForNewRun();
  updateProjectModeUI();
  el.ceoInstruction.focus();
  showToast(
    fromVoice
      ? '음성 명령 확인! 프로젝트를 완료(종결)했습니다. 이제 새로운 명령을 말씀해 주세요.'
      : '프로젝트를 완료(종결)했습니다! 이제 새로운 명령을 지시해 주세요.',
    'success',
  );
  return true;
}

el.btnNewProject.addEventListener('click', () => completeCurrentProject(false));
document.getElementById('btn-complete-project')?.addEventListener('click', () => completeCurrentProject(false));
document.getElementById('btn-lo-complete-project')?.addEventListener('click', () => completeCurrentProject(false));

let _instructionSyncTimer = null;
function broadcastInstructionDraft(text) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    try {
      state.ws.send(JSON.stringify({ type: 'instruction_sync', instruction: text, client_id: CLIENT_ID }));
      return;
    } catch { }
  }
  fetch('/api/workspace/sync-instruction', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ instruction: text, client_id: CLIENT_ID }),
  }).catch(() => { });
}

if (el.ceoInstruction) {
  el.ceoInstruction.addEventListener('input', () => {
    clearTimeout(_instructionSyncTimer);
    const val = el.ceoInstruction.value;
    _instructionSyncTimer = setTimeout(() => broadcastInstructionDraft(val), 220);
  });
}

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
  el.editorMaxChars.value = staffChatDraft.max_chars || 1000;
  el.editorPrompt.value = staffChatDraft.system_prompt || '';
  setStaffCreateSubmode('manual');
});
el.btnDraftSave.addEventListener('click', async () => {
  if (!staffChatDraft) return;
  try {
    const res = await fetch('/api/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: staffChatDraft.id,
        name: staffChatDraft.name,
        role: staffChatDraft.role,
        avatar: staffChatDraft.avatar || '🤖',
        expertise: staffChatDraft.expertise || '',
        max_chars: parseInt(staffChatDraft.max_chars, 10) || 1000,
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
el.btnDownloadPptx.addEventListener('click', () => {
  if (!state.currentSessionId) {
    showToast('세션 ID가 있는 완료 보고서에서 PPTX 다운로드가 가능합니다.', 'info');
    return;
  }
  if (window.__CREWDECK_STANDALONE_MODE && window.crewdeckDownloadServerless) {
    window.crewdeckDownloadServerless(state.currentSessionId, 'html');
    showToast('발표·인쇄용 보고서 파일 다운로드를 시작합니다!', 'success');
    return;
  }
  window.location.href = window.crewdeckApiUrl(`/api/history/${encodeURIComponent(state.currentSessionId)}/pptx`);
  showToast('PowerPoint(.pptx) 파일 생성 및 다운로드를 시작합니다!', 'success');
});
el.btnDownloadDocx.addEventListener('click', () => {
  if (!state.currentSessionId) {
    showToast('세션 ID가 있는 완료 보고서에서 Word(.docx) 다운로드가 가능합니다.', 'info');
    return;
  }
  if (window.__CREWDECK_STANDALONE_MODE && window.crewdeckDownloadServerless) {
    window.crewdeckDownloadServerless(state.currentSessionId, 'docx');
    showToast('Word 문서 다운로드를 시작합니다!', 'success');
    return;
  }
  window.location.href = window.crewdeckApiUrl(`/api/history/${encodeURIComponent(state.currentSessionId)}/docx`);
  showToast('Word(.docx) 보고서 생성 및 다운로드를 시작합니다!', 'success');
});
el.btnDownloadXlsx.addEventListener('click', () => {
  if (!state.currentSessionId) {
    showToast('세션 ID가 있는 완료 보고서에서 Excel(.xlsx) 다운로드가 가능합니다.', 'info');
    return;
  }
  if (window.__CREWDECK_STANDALONE_MODE && window.crewdeckDownloadServerless) {
    window.crewdeckDownloadServerless(state.currentSessionId, 'html');
    showToast('보고서 표 문서 다운로드를 시작합니다!', 'success');
    return;
  }
  window.location.href = window.crewdeckApiUrl(`/api/history/${encodeURIComponent(state.currentSessionId)}/xlsx`);
  showToast('Excel(.xlsx) 통합 워크북 생성 및 다운로드를 시작합니다!', 'success');
});
el.btnDownloadHtml.addEventListener('click', () => {
  if (!state.currentSessionId) {
    showToast('세션 ID가 있는 완료 보고서에서 HTML/PDF 문서 다운로드가 가능합니다.', 'info');
    return;
  }
  if (window.__CREWDECK_STANDALONE_MODE && window.crewdeckDownloadServerless) {
    window.crewdeckDownloadServerless(state.currentSessionId, 'html');
    showToast('인쇄·PDF 저장용 HTML 보고서 다운로드를 시작합니다!', 'success');
    return;
  }
  window.location.href = window.crewdeckApiUrl(`/api/history/${encodeURIComponent(state.currentSessionId)}/html`);
  showToast('인쇄·PDF 저장용 HTML 보고서 다운로드를 시작합니다!', 'success');
});
el.btnDownloadReport.addEventListener('click', () => {
  if (state.finalReportMarkdown && window.__CREWDECK_STANDALONE_MODE) {
    const blob = new Blob([state.finalReportMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CrewDeck_${state.currentSessionId || 'report'}.md`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  if (state.currentSessionId) {
    window.location.href = window.crewdeckApiUrl(`/api/history/${encodeURIComponent(state.currentSessionId)}/download`);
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
    const res = await fetch('/api/logs/app?lines=150');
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
  window.location.href = `/api/logs/sessions/${encodeURIComponent(state.currentSessionId)}/download`;
});

el.btnOpenHistory.addEventListener('click', openHistoryDrawer);
el.btnCloseHistory.addEventListener('click', closeHistoryDrawer);
el.drawerBackdrop.addEventListener('click', closeHistoryDrawer);

// ------------------------------------------------------------------
// 1. Local File Attachments
// ------------------------------------------------------------------
function renderAttachedFiles() {
  el.attachedFilesList.innerHTML = '';
  if (!state.attachedFiles.length) {
    el.attachedFilesList.classList.add('hidden');
    el.attachedFilesList.classList.remove('flex');
    return;
  }
  el.attachedFilesList.classList.remove('hidden');
  el.attachedFilesList.classList.add('flex');
  state.attachedFiles.forEach((f, idx) => {
    const chip = document.createElement('span');
    chip.className = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-200 border border-indigo-500/30 text-[11px] font-mono';
    chip.innerHTML = `<span>📄 ${escapeHtml(f.name)}</span><button type="button" class="text-slate-400 hover:text-white cursor-pointer">✕</button>`;
    chip.querySelector('button').addEventListener('click', () => {
      state.attachedFiles.splice(idx, 1);
      renderAttachedFiles();
    });
    el.attachedFilesList.appendChild(chip);
  });
}

async function handleFileList(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  let added = 0;
  for (const file of files) {
    if (file.size > 20 * 1024 * 1024) {
      showToast(`'${file.name}' 파일이 20MB를 초과합니다.`, 'error');
      continue;
    }
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/files/parse', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || '문서 분석 실패');
      state.attachedFiles = state.attachedFiles.filter((x) => x.name !== data.name);
      state.attachedFiles.push({
        name: data.name,
        content: data.content,
        doc_type: data.doc_type,
        char_count: data.char_count,
      });
      added += 1;
    } catch (err) {
      showToast(`'${file.name}': ${err.message}`, 'error');
    }
  }
  renderAttachedFiles();
  if (added > 0) {
    showToast(`${added}개 문서 분석·첨부 완료! AI 전 부서가 내용을 바로 읽고 처리합니다.`, 'success');
  }
}

el.btnAttachFiles.addEventListener('click', () => el.fileInputAttach.click());
el.fileInputAttach.addEventListener('change', async (e) => {
  await handleFileList(e.target.files);
  el.fileInputAttach.value = '';
});

// Full-window & Drop-zone Drag-and-Drop support (ignore internal panel reordering drags)
let globalDragCounter = 0;
let isDraggingPanel = false;
window.addEventListener('dragenter', (e) => {
  if (isDraggingPanel) return;
  if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
    e.preventDefault();
    globalDragCounter += 1;
    if (el.globalDropOverlay) {
      el.globalDropOverlay.classList.remove('hidden');
      el.globalDropOverlay.classList.add('flex');
    }
  }
});
window.addEventListener('dragover', (e) => {
  if (isDraggingPanel) return;
  if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
    e.preventDefault();
  }
});
window.addEventListener('dragleave', (e) => {
  if (isDraggingPanel) return;
  if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
    globalDragCounter = Math.max(0, globalDragCounter - 1);
    if (globalDragCounter === 0 && el.globalDropOverlay) {
      el.globalDropOverlay.classList.add('hidden');
      el.globalDropOverlay.classList.remove('flex');
    }
  }
});
window.addEventListener('drop', async (e) => {
  if (isDraggingPanel) return;
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
    e.preventDefault();
    globalDragCounter = 0;
    if (el.globalDropOverlay) {
      el.globalDropOverlay.classList.add('hidden');
      el.globalDropOverlay.classList.remove('flex');
    }
    await handleFileList(e.dataTransfer.files);
  }
});

// ------------------------------------------------------------------
// 2. Company Memory (Shared Knowledge & Rules)
// ------------------------------------------------------------------
async function openCompanyMemoryModal() {
  try {
    const res = await fetch('/api/company-memory');
    const data = await res.json();
    el.memCompanyName.value = data.company_name || '';
    el.memProductsContext.value = data.products_context || '';
    el.memRulesTone.value = data.rules_and_tone || '';
    el.modalCompanyMemory.classList.remove('hidden');
    el.modalCompanyMemory.classList.add('flex');
  } catch {
    showToast('회사 지식 설정을 불러오지 못했습니다.', 'error');
  }
}

function closeCompanyMemoryModal() {
  el.modalCompanyMemory.classList.add('hidden');
  el.modalCompanyMemory.classList.remove('flex');
}

el.btnCompanyMemory.addEventListener('click', openCompanyMemoryModal);
el.btnCloseMemoryModal.addEventListener('click', closeCompanyMemoryModal);
el.btnCancelMemory.addEventListener('click', closeCompanyMemoryModal);
el.formCompanyMemory.addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/company-memory', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      company_name: el.memCompanyName.value.trim(),
      products_context: el.memProductsContext.value.trim(),
      rules_and_tone: el.memRulesTone.value.trim(),
    }),
  });
  if (res.ok) {
    closeCompanyMemoryModal();
    showToast('우리 회사 공통 지식 및 보고 규칙이 저장되었습니다!', 'success');
  } else {
    showToast('저장에 실패했습니다.', 'error');
  }
});

// ------------------------------------------------------------------
// 3. Single-Staff 1:1 Feedback & Rerun
// ------------------------------------------------------------------
async function triggerSingleStaffRerun() {
  if (!state.activeOutputRoleId) return;
  if (!state.currentSessionId) {
    showToast('먼저 프로젝트를 실행하거나 세션을 선택해 주세요.', 'error');
    return;
  }
  const feedback = el.inputStaffFeedback.value.trim();
  if (!feedback) {
    showToast('추가/수정 지시사항을 입력해 주세요.', 'error');
    el.inputStaffFeedback.focus();
    return;
  }

  el.btnRerunStaff.disabled = true;
  el.btnRerunStaff.textContent = '⏳ 재작업 중...';
  try {
    const res = await fetch(`/api/projects/${encodeURIComponent(state.currentSessionId)}/rerun-staff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role_id: state.activeOutputRoleId,
        feedback_instruction: feedback,
        resynthesize_report: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '재작업 요청 실패');
    el.inputStaffFeedback.value = '';
    setRunningState(true);
    showToast('1:1 수정 지시가 전달되었습니다. 실시간으로 반영됩니다!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.btnRerunStaff.disabled = false;
    el.btnRerunStaff.textContent = '🔄 단독 재작업';
  }
}

el.btnRerunStaff.addEventListener('click', triggerSingleStaffRerun);
el.inputStaffFeedback.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    triggerSingleStaffRerun();
  }
});

// ------------------------------------------------------------------
// 4. Presentation Slide Deck Viewer & Finder Folder Opener
// ------------------------------------------------------------------
function parseMarkdownToSlides(markdownText) {
  const cleaned = (markdownText || '').trim();
  if (!cleaned) return ['내용이 없습니다.'];
  // Split by horizontal rules (---) or top/second level headings
  let chunks = cleaned.split(/\n---+\n/);
  if (chunks.length <= 1) {
    chunks = cleaned.split(/\n(?=##?\s+)/);
  }
  return chunks.map((c) => c.trim()).filter(Boolean);
}

function renderCurrentSlide() {
  if (!state.slides.length) return;
  const idx = Math.max(0, Math.min(state.currentSlideIndex, state.slides.length - 1));
  state.currentSlideIndex = idx;
  el.slideCounter.textContent = `${idx + 1} / ${state.slides.length}`;
  renderMarkdownWithCopy(el.slideBody, state.slides[idx]);
  el.btnSlidePrev.disabled = idx === 0;
  el.btnSlideNext.disabled = idx === state.slides.length - 1;
}

function openSlideViewer(title, markdownText) {
  state.slides = parseMarkdownToSlides(markdownText);
  state.currentSlideIndex = 0;
  el.slideDeckTitle.textContent = title || '프레젠테이션 슬라이드 뷰어';
  renderCurrentSlide();
  el.modalSlideViewer.classList.remove('hidden');
  el.modalSlideViewer.classList.add('flex');
}

function closeSlideViewer() {
  el.modalSlideViewer.classList.add('hidden');
  el.modalSlideViewer.classList.remove('flex');
}

el.btnSlideReport.addEventListener('click', () => {
  openSlideViewer('최종 임원 보고서 — 슬라이드 쇼', state.finalReportMarkdown);
});
el.btnSlideStaffOutput.addEventListener('click', () => {
  openSlideViewer(el.modalOutputTitle.textContent, state.modalOutputMarkdown);
});
el.btnCloseSlideModal.addEventListener('click', closeSlideViewer);
el.btnSlidePrev.addEventListener('click', () => {
  if (state.currentSlideIndex > 0) {
    state.currentSlideIndex -= 1;
    renderCurrentSlide();
  }
});
el.btnSlideNext.addEventListener('click', () => {
  if (state.currentSlideIndex < state.slides.length - 1) {
    state.currentSlideIndex += 1;
    renderCurrentSlide();
  }
});
window.addEventListener('keydown', (e) => {
  if (el.modalSlideViewer.classList.contains('hidden')) return;
  if (e.key === 'ArrowLeft' && state.currentSlideIndex > 0) {
    state.currentSlideIndex -= 1;
    renderCurrentSlide();
  } else if (e.key === 'ArrowRight' && state.currentSlideIndex < state.slides.length - 1) {
    state.currentSlideIndex += 1;
    renderCurrentSlide();
  } else if (e.key === 'Escape') {
    closeSlideViewer();
  }
});

el.btnOpenFolder.addEventListener('click', async () => {
  const sid = state.currentSessionId || 'latest';
  await fetch(`/api/projects/${encodeURIComponent(sid)}/open-folder`, { method: 'POST' });
  showToast('Finder에서 프로젝트 폴더를 열었습니다.', 'info');
});

// ------------------------------------------------------------------
// 5. Multimedia & Google Creative Studio Hub
// ------------------------------------------------------------------
let currentMediaBundle = null;
let activeStudioFeature = null;

async function runStudioFeature(feature, regenerate = false) {
  if (!state.currentSessionId) return;
  activeStudioFeature = feature;
  document.querySelectorAll('[data-studio-feature]').forEach((b) => {
    const isAct = b.getAttribute('data-studio-feature') === feature;
    b.classList.toggle('ring-2', isAct);
    b.classList.toggle('ring-indigo-400/70', isAct);
  });

  el.studioFeatureStage.classList.remove('hidden');
  el.btnStudioRegenerate.classList.remove('hidden');
  el.studioFeatureStage.innerHTML = `<div class="py-8 text-center text-xs text-slate-400">⏳ AI가 선택한 스튜디오 콘텐츠를 자동 생성하고 있습니다...</div>`;

  try {
    const url = `/api/history/${encodeURIComponent(state.currentSessionId)}/studio/generate/${encodeURIComponent(feature)}${regenerate ? '?regenerate=true' : ''}`;
    const res = await fetch(url, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '스튜디오 생성 실패');
    renderStudioFeatureResult(data);
  } catch (err) {
    el.studioFeatureStage.innerHTML = `<div class="py-6 text-center text-xs text-rose-300">오류: ${escapeHtml(err.message)}</div>`;
  }
}

function renderStudioFeatureResult(data) {
  const sid = encodeURIComponent(state.currentSessionId);
  const feat = data.feature;

  if (feat === 'audio_overview') {
    const audioUrl = data.audio_filename
      ? `/api/history/${sid}/media/file/${encodeURIComponent(data.audio_filename)}?t=${Date.now()}`
      : '';
    const turnsHtml = (data.dialogue || [])
      .map(
        (t, i) => `
      <div class="rounded-lg p-2.5 text-xs ${i % 2 === 0 ? 'bg-indigo-500/10 border border-indigo-400/20' : 'bg-white/[0.04] border border-white/[0.06]'}">
        <span class="font-semibold ${i % 2 === 0 ? 'text-indigo-300' : 'text-sky-300'} mr-2">${escapeHtml(t.speaker || '진행자')}</span>
        <span class="text-slate-200 leading-relaxed">${escapeHtml(t.text || '')}</span>
      </div>`
      )
      .join('');
    el.studioFeatureStage.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h5 class="text-sm font-semibold text-white">🎙️ ${escapeHtml(data.title || 'AI 오디오 오버뷰')}</h5>
          <p class="text-xs text-slate-400 mt-0.5">${escapeHtml(data.summary || '')}</p>
        </div>
        ${audioUrl ? `<a href="${audioUrl}" download="${escapeHtml(data.audio_filename)}" class="px-2.5 py-1 rounded-lg text-xs bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">⬇️ 오디오 다운로드</a>` : ''}
      </div>
      ${audioUrl ? `<audio controls src="${audioUrl}" class="w-full"></audio>` : ''}
      <div class="flex flex-col gap-2 max-h-[260px] overflow-y-auto pr-1">${turnsHtml}</div>
    `;
    return;
  }

  if (feat === 'slide_deck') {
    const cards = (data.slides || [])
      .map((s) => {
        const u = `/api/history/${sid}/media/file/${encodeURIComponent(s.filename)}?t=${Date.now()}`;
        return `<a href="${u}" download="${escapeHtml(s.filename)}" class="rounded-lg overflow-hidden border border-white/[0.08] bg-card hover:border-indigo-400/50 transition"><img src="${u}" class="w-full aspect-video object-cover" /><div class="px-2 py-1 text-[11px] text-slate-300 truncate">${s.index}. ${escapeHtml(s.title)}</div></a>`;
      })
      .join('');
    el.studioFeatureStage.innerHTML = `
      <div class="flex items-center justify-between">
        <h5 class="text-sm font-semibold text-white">🎞️ ${escapeHtml(data.title || '슬라이드 자료')} (${(data.slides || []).length}장)</h5>
        <a href="/api/history/${sid}/pptx" class="px-3 py-1 rounded-lg text-xs font-medium bg-amber-500/20 text-amber-200 border border-amber-400/30">📊 .pptx 다운로드</a>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">${cards}</div>
    `;
    return;
  }

  if (feat === 'video_overview') {
    const vUrl = `/api/history/${sid}/media/file/${encodeURIComponent(data.filename)}?t=${Date.now()}`;
    el.studioFeatureStage.innerHTML = `
      <div class="flex items-center justify-between">
        <h5 class="text-sm font-semibold text-white">🎬 ${escapeHtml(data.title || '동영상 개요')} (1080p 한국어 음성)</h5>
        <a href="${vUrl}" download="${escapeHtml(data.filename)}" class="px-3 py-1 rounded-lg text-xs font-medium bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">⬇️ MP4 다운로드</a>
      </div>
      <video controls src="${vUrl}" class="w-full max-h-[340px] rounded-xl bg-black border border-white/[0.08]"></video>
    `;
    return;
  }

  if (feat === 'mindmap') {
    el.studioFeatureStage.innerHTML = `
      <div class="flex items-center justify-between">
        <h5 class="text-sm font-semibold text-white">🧠 ${escapeHtml(data.title || '마인드맵')}</h5>
        <button type="button" id="btn-copy-mindmap-src" class="px-2.5 py-1 rounded-lg text-xs bg-white/[0.06] text-slate-200 cursor-pointer">코드 복사</button>
      </div>
      <div id="studio-mindmap-canvas" class="mermaid p-4 rounded-xl bg-card border border-white/[0.07] overflow-x-auto flex justify-center"></div>
    `;
    const canvas = document.getElementById('studio-mindmap-canvas');
    canvas.textContent = data.mermaid || '';
    document.getElementById('btn-copy-mindmap-src').addEventListener('click', () => copyToClipboard(data.mermaid || '', '마인드맵 코드가 복사되었습니다.'));
    if (window.mermaid) {
      try {
        window.mermaid.initialize({ startOnLoad: false, theme: 'dark', securityLevel: 'loose' });
        window.mermaid.run({ nodes: [canvas] });
      } catch { }
    }
    return;
  }

  if (feat === 'report') {
    el.studioFeatureStage.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h5 class="text-sm font-semibold text-white">📑 ${escapeHtml(data.title || '보고서')}</h5>
        <div class="flex items-center gap-1.5">
          <a href="/api/history/${sid}/docx" class="px-2.5 py-1 rounded-lg text-xs bg-sky-500/20 text-sky-200 border border-sky-400/30">📝 DOCX</a>
          <a href="/api/history/${sid}/html" class="px-2.5 py-1 rounded-lg text-xs bg-white/[0.06] text-slate-200 border border-white/[0.08]">🌐 PDF/HTML</a>
        </div>
      </div>
      <div id="studio-report-md" class="markdown-body max-h-[340px] overflow-y-auto p-3 rounded-xl bg-card border border-white/[0.07]"></div>
    `;
    renderMarkdownWithCopy(document.getElementById('studio-report-md'), data.markdown || '');
    return;
  }

  if (feat === 'flashcards') {
    const cards = data.cards || [];
    el.studioFeatureStage.innerHTML = `
      <div class="flex items-center justify-between">
        <h5 class="text-sm font-semibold text-white">🃏 ${escapeHtml(data.title || '플래시카드')} (${cards.length}장 · 클릭하여 뒤집기)</h5>
      </div>
      <div id="studio-flashcards-grid" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
    `;
    const grid = document.getElementById('studio-flashcards-grid');
    cards.forEach((c, idx) => {
      let flipped = false;
      const cardEl = document.createElement('div');
      cardEl.className = 'rounded-xl p-4 border border-white/[0.08] bg-card hover:border-amber-400/40 transition cursor-pointer flex flex-col gap-2 min-h-[110px] justify-between';
      const renderFace = () => {
        cardEl.innerHTML = `
          <div class="flex items-center justify-between text-[10px] font-mono">
            <span class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">${escapeHtml(c.tag || `카드 ${idx + 1}`)}</span>
            <span class="text-slate-500">${flipped ? '정답 (클릭해 질문 보기)' : '질문 (클릭해 정답 보기)'}</span>
          </div>
          <p class="text-xs leading-relaxed ${flipped ? 'text-emerald-200' : 'text-white font-medium'}">${escapeHtml(flipped ? c.back : c.front)}</p>
        `;
      };
      renderFace();
      cardEl.addEventListener('click', () => {
        flipped = !flipped;
        renderFace();
      });
      grid.appendChild(cardEl);
    });
    return;
  }

  if (feat === 'quiz') {
    const questions = data.questions || [];
    el.studioFeatureStage.innerHTML = `
      <h5 class="text-sm font-semibold text-white">❓ ${escapeHtml(data.title || '이해도 점검 퀴즈')} (${questions.length}문항)</h5>
      <div id="studio-quiz-list" class="flex flex-col gap-3 max-h-[380px] overflow-y-auto pr-1"></div>
    `;
    const qList = document.getElementById('studio-quiz-list');
    questions.forEach((q, qi) => {
      const qBox = document.createElement('div');
      qBox.className = 'rounded-xl p-3.5 border border-white/[0.08] bg-card flex flex-col gap-2';
      qBox.innerHTML = `<div class="text-xs font-semibold text-white">Q${qi + 1}. ${escapeHtml(q.question || '')}</div>`;
      const optWrap = document.createElement('div');
      optWrap.className = 'grid grid-cols-1 sm:grid-cols-2 gap-1.5';
      const feedbackEl = document.createElement('div');
      feedbackEl.className = 'hidden text-xs rounded-lg p-2 mt-1';

      (q.options || []).forEach((opt, oi) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'text-left px-3 py-2 rounded-lg text-xs bg-obsidian/70 hover:bg-white/[0.08] border border-white/[0.08] text-slate-200 transition cursor-pointer';
        btn.textContent = `${oi + 1}. ${opt}`;
        btn.addEventListener('click', () => {
          const correct = oi === q.answer_index;
          feedbackEl.classList.remove('hidden');
          feedbackEl.className = `text-xs rounded-lg p-2.5 mt-1 ${correct ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-400/30' : 'bg-rose-500/15 text-rose-200 border border-rose-400/30'}`;
          feedbackEl.textContent = `${correct ? '✅ 정답입니다!' : `❌ 아쉽습니다! 정답은 ${(q.answer_index ?? 0) + 1}번입니다.`} ${q.explanation || ''}`;
        });
        optWrap.appendChild(btn);
      });
      qBox.appendChild(optWrap);
      qBox.appendChild(feedbackEl);
      qList.appendChild(qBox);
    });
    return;
  }

  if (feat === 'infographic') {
    const imgUrl = `/api/history/${sid}/media/file/${encodeURIComponent(data.filename)}?t=${Date.now()}`;
    el.studioFeatureStage.innerHTML = `
      <div class="flex items-center justify-between">
        <h5 class="text-sm font-semibold text-white">📊 ${escapeHtml(data.title || '인포그래픽')} (1600×1200 PNG)</h5>
        <a href="${imgUrl}" download="${escapeHtml(data.filename)}" class="px-3 py-1 rounded-lg text-xs font-medium bg-orange-500/20 text-orange-200 border border-orange-400/30">⬇️ 인포그래픽 다운로드</a>
      </div>
      <img src="${imgUrl}" alt="Infographic" class="w-full rounded-xl border border-white/[0.08]" />
    `;
  }
}

document.querySelectorAll('[data-studio-feature]').forEach((btn) => {
  btn.addEventListener('click', () => {
    runStudioFeature(btn.getAttribute('data-studio-feature'), false);
  });
});

el.btnStudioRegenerate.addEventListener('click', () => {
  if (activeStudioFeature) runStudioFeature(activeStudioFeature, true);
});

function closeMediaStudio() {
  el.modalMediaStudio.classList.add('hidden');
  el.modalMediaStudio.classList.remove('flex');
}

function renderMediaBundle(bundle) {
  currentMediaBundle = bundle;
  const sid = encodeURIComponent(bundle.session_id);

  // NotebookLM
  el.nlmPromptPreview.textContent = (bundle.notebooklm && bundle.notebooklm.audio_overview_prompt) || '-';

  // Existing MP4 video
  if (bundle.video && bundle.video.filename) {
    const vUrl = `/api/history/${sid}/media/file/${encodeURIComponent(bundle.video.filename)}?t=${Date.now()}`;
    el.mediaVideoPlayer.src = vUrl;
    el.mediaVideoPlayerWrap.classList.remove('hidden');
    el.btnDownloadVideo.href = vUrl;
    el.btnDownloadVideo.download = bundle.video.filename;
    el.btnDownloadVideo.classList.remove('hidden');
    el.btnGenerateVideo.textContent = '🔄 MP4 영상 다시 제작';
  } else {
    el.mediaVideoPlayerWrap.classList.add('hidden');
    el.btnDownloadVideo.classList.add('hidden');
    el.btnGenerateVideo.textContent = '🎬 MP4 영상 제작 시작';
  }

  // Rendered PNG slides
  const slides = bundle.slides || [];
  el.mediaSlidesCount.textContent = `${slides.length}장 (1920×1080)`;
  el.mediaSlidesGrid.innerHTML = '';
  slides.forEach((s) => {
    const imgUrl = `/api/history/${sid}/media/file/${encodeURIComponent(s.filename)}?t=${Date.now()}`;
    const card = document.createElement('a');
    card.href = imgUrl;
    card.download = s.filename;
    card.className = 'group rounded-lg overflow-hidden border border-white/[0.08] bg-obsidian/80 hover:border-indigo-400/50 transition flex flex-col';
    card.innerHTML = `
      <img src="${imgUrl}" alt="${escapeHtml(s.title)}" class="w-full aspect-video object-cover" loading="lazy" />
      <div class="px-2 py-1.5 text-[10px] text-slate-300 truncate flex items-center justify-between">
        <span class="truncate">${s.index}. ${escapeHtml(s.title)}</span>
        <span class="text-indigo-300 shrink-0 ml-1">⬇</span>
      </div>
    `;
    el.mediaSlidesGrid.appendChild(card);
  });

  // Google Image Prompts
  el.mediaImagePrompts.innerHTML = '';
  (bundle.image_prompts || []).forEach((item) => {
    const box = document.createElement('div');
    box.className = 'rounded-lg bg-obsidian/70 border border-white/[0.06] p-2.5 flex flex-col gap-1.5';
    box.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-semibold text-slate-200 truncate">슬라이드 ${item.slide_index}. ${escapeHtml(item.slide_title)}</span>
        <button type="button" class="text-[10px] px-2 py-0.5 rounded bg-white/[0.06] hover:bg-indigo-500/30 text-indigo-200 cursor-pointer shrink-0">프롬프트 복사</button>
      </div>
      <p class="text-[11px] text-slate-400 leading-relaxed">${escapeHtml(item.prompt_en)}</p>
    `;
    box.querySelector('button').addEventListener('click', () => {
      copyToClipboard(item.prompt_en, 'Google 이미지 프롬프트가 복사되었습니다!');
    });
    el.mediaImagePrompts.appendChild(box);
  });

  // Google Video Prompts (Flow / Veo)
  el.mediaVideoPrompts.innerHTML = '';
  (bundle.video_prompts || []).forEach((item) => {
    const box = document.createElement('div');
    box.className = 'rounded-lg bg-obsidian/70 border border-white/[0.06] p-2.5 flex flex-col gap-1.5';
    box.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-semibold text-slate-200 truncate">${escapeHtml(item.scene)}</span>
        <button type="button" class="text-[10px] px-2 py-0.5 rounded bg-white/[0.06] hover:bg-violet-500/30 text-violet-200 cursor-pointer shrink-0">프롬프트 복사</button>
      </div>
      <p class="text-[11px] text-slate-400 leading-relaxed">${escapeHtml(item.prompt)}</p>
    `;
    box.querySelector('button').addEventListener('click', () => {
      copyToClipboard(item.prompt, 'Google Flow/Veo 영상 프롬프트가 복사되었습니다!');
    });
    el.mediaVideoPrompts.appendChild(box);
  });
}

async function openMediaStudio() {
  if (!state.currentSessionId) {
    showToast('완료된 보고서에서 미디어 스튜디오를 열 수 있습니다.', 'info');
    return;
  }
  el.modalMediaStudio.classList.remove('hidden');
  el.modalMediaStudio.classList.add('flex');
  el.mediaStudioLoading.classList.remove('hidden');
  el.mediaStudioBody.classList.add('hidden');

  try {
    const res = await fetch(`/api/history/${encodeURIComponent(state.currentSessionId)}/media/bundle`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '미디어 패키지 생성 실패');
    renderMediaBundle(data);
    el.mediaStudioLoading.classList.add('hidden');
    el.mediaStudioBody.classList.remove('hidden');
  } catch (err) {
    closeMediaStudio();
    showToast(err.message, 'error');
  }
}

el.btnMediaStudio.addEventListener('click', openMediaStudio);
el.btnCloseMediaStudio.addEventListener('click', closeMediaStudio);

el.btnCopyNlmPrompt.addEventListener('click', () => {
  const txt = currentMediaBundle && currentMediaBundle.notebooklm ? currentMediaBundle.notebooklm.audio_overview_prompt : '';
  if (txt) copyToClipboard(txt, 'NotebookLM 오디오 오버뷰 프롬프트가 복사되었습니다!');
});

el.btnOpenNotebookLm.addEventListener('click', async () => {
  if (!state.currentSessionId) return;
  const txt = currentMediaBundle && currentMediaBundle.notebooklm ? currentMediaBundle.notebooklm.audio_overview_prompt : '';
  if (txt) {
    try { await navigator.clipboard.writeText(txt); } catch { }
  }
  await fetch(`/api/history/${encodeURIComponent(state.currentSessionId)}/media/open-external`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ studio: 'notebooklm', reveal_media_dir: true }),
  });
  showToast('NotebookLM과 소스 폴더를 열었습니다! notebooklm_source.md를 드래그해 올리세요.', 'success');
});

document.querySelectorAll('[data-open-studio]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    if (!state.currentSessionId) return;
    const studio = btn.getAttribute('data-open-studio');
    await fetch(`/api/history/${encodeURIComponent(state.currentSessionId)}/media/open-external`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studio, reveal_media_dir: false }),
    });
    showToast(`Google ${studio.toUpperCase()} 스튜디오를 브라우저에서 열었습니다!`, 'info');
  });
});

el.btnGenerateVideo.addEventListener('click', async () => {
  if (!state.currentSessionId) return;
  el.btnGenerateVideo.disabled = true;
  el.btnGenerateVideo.textContent = '⏳ 한국어 음성 + 1080p MP4 합성 중...';
  try {
    const res = await fetch(`/api/history/${encodeURIComponent(state.currentSessionId)}/media/video`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || 'MP4 영상 생성 실패');
    const sid = encodeURIComponent(state.currentSessionId);
    const vUrl = `/api/history/${sid}/media/file/${encodeURIComponent(data.filename)}?t=${Date.now()}`;
    el.mediaVideoPlayer.src = vUrl;
    el.mediaVideoPlayerWrap.classList.remove('hidden');
    el.btnDownloadVideo.href = vUrl;
    el.btnDownloadVideo.download = data.filename;
    el.btnDownloadVideo.classList.remove('hidden');
    showToast(`1080p 한국어 음성 브리핑 영상(${data.slide_count}장) 완성!`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.btnGenerateVideo.disabled = false;
    el.btnGenerateVideo.textContent = '🔄 MP4 영상 다시 제작';
  }
});

// ------------------------------------------------------------------
// 6. Work Departments & AI Chat Department Builder
// ------------------------------------------------------------------
let departmentsList = [];
let deptChatHistory = [];
let deptChatDraft = null;
let teamEditMode = false;

async function loadDepartments() {
  try {
    const res = await fetch('/api/departments');
    departmentsList = await res.json();
    renderDepartmentList();
  } catch {
    // ignore
  }
}

function renderDepartmentList() {
  if (!el.departmentList) return;
  el.departmentList.innerHTML = '';
  departmentsList.forEach((dept) => {
    const isActive = Boolean(dept.is_active);
    const chip = document.createElement('div');
    chip.className = `inline-flex items-center gap-1 rounded-md border text-[11px] transition ${isActive
      ? 'bg-white border-white text-black font-bold shadow-sm'
      : 'bg-[#1a1a20] border-zinc-700 text-zinc-100 hover:bg-zinc-800 hover:border-zinc-500 font-medium'
      }`;

    const labelBtn = document.createElement('button');
    labelBtn.type = 'button';
    labelBtn.className = 'px-2.5 py-1 flex items-center gap-1 cursor-pointer';
    labelBtn.title = dept.description || dept.name;
    const cleanName = String(dept.name || '').replace(/^[^\w가-힣]+/, '').trim() || dept.name;
    labelBtn.innerHTML = `${isActive ? '<span>✓</span>' : ''}<span>${escapeHtml(cleanName)}</span><span class="text-[10px] font-mono ${isActive ? 'text-zinc-700' : 'text-zinc-400'}">(${dept.staff_count})</span>`;
    labelBtn.addEventListener('click', async () => {
      try {
        const res = await fetch(`/api/departments/${encodeURIComponent(dept.id)}/activate`, { method: 'POST' });
        if (!res.ok) throw new Error('부서 전환 실패');
        await Promise.all([loadStaff(), loadDepartments()]);
        showToast(`'${cleanName}' 팀으로 전환되었습니다!`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
    chip.appendChild(labelBtn);

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = `px-1.5 py-1 cursor-pointer ${isActive ? 'text-zinc-700 hover:text-black' : 'text-zinc-400 hover:text-white'}`;
    editBtn.title = '이 부서 구성 수정';
    editBtn.textContent = '✎';
    editBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        const res = await fetch(`/api/departments/${encodeURIComponent(dept.id)}`);
        if (!res.ok) throw new Error('부서 정보를 불러오지 못했습니다.');
        const detail = await res.json();
        openDeptBuilder(detail);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
    chip.appendChild(editBtn);

    if (dept.is_custom) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'pr-2 text-slate-400 hover:text-rose-300 cursor-pointer';
      delBtn.title = '커스텀 부서 삭제';
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!confirm(`'${dept.name}' 부서를 삭제할까요?`)) return;
        await fetch(`/api/departments/${encodeURIComponent(dept.id)}`, { method: 'DELETE' });
        await loadDepartments();
        showToast('부서가 삭제되었습니다.', 'info');
      });
      chip.appendChild(delBtn);
    }

    el.departmentList.appendChild(chip);
  });
}

function renderDeptChatMessages() {
  el.deptChatMessages.innerHTML = '';
  deptChatHistory.forEach((m) => {
    const isUser = m.role === 'user';
    const bubble = document.createElement('div');
    bubble.className = `max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${isUser
      ? 'ml-auto bg-indigo-500 text-white'
      : 'mr-auto bg-card border border-white/[0.08] text-slate-200'
      }`;
    bubble.textContent = m.content;
    el.deptChatMessages.appendChild(bubble);
  });
  el.deptChatMessages.scrollTop = el.deptChatMessages.scrollHeight;
}

function renderDeptDraft() {
  if (!deptChatDraft || !Array.isArray(deptChatDraft.staff) || !deptChatDraft.staff.length) {
    el.deptDraftCard.classList.add('hidden');
    return;
  }
  el.deptDraftCard.classList.remove('hidden');
  if (el.deptDraftIconInput) el.deptDraftIconInput.value = deptChatDraft.icon || '🏛️';
  if (el.deptDraftNameInput) el.deptDraftNameInput.value = deptChatDraft.name || '새 업무 부서';
  if (el.deptDraftDescInput) el.deptDraftDescInput.value = deptChatDraft.description || '';
  if (el.deptDraftCountLabel) el.deptDraftCountLabel.textContent = `구성 인원: ${deptChatDraft.staff.length}명 (제한 없음)`;
  el.deptDraftStaffList.innerHTML = '';
  deptChatDraft.staff.forEach((s, idx) => {
    const item = document.createElement('div');
    item.className = 'rounded-lg bg-obsidian/70 border border-white/[0.07] px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2';
    item.innerHTML = `
      <div class="flex items-center gap-2 min-w-0">
        <span>${escapeHtml(s.avatar || '🤖')}</span>
        <div class="min-w-0">
          <div class="font-semibold text-slate-100 truncate">${escapeHtml(s.name || s.id)}</div>
          <div class="text-[10px] text-slate-400 truncate">${escapeHtml(s.expertise || s.role || '')}</div>
        </div>
      </div>
      <button type="button" data-del-draft-member="${idx}" title="이 팀원 빼기"
        class="text-slate-500 hover:text-rose-300 px-1 cursor-pointer shrink-0">✕</button>
    `;
    item.querySelector('[data-del-draft-member]').addEventListener('click', () => {
      if (deptChatDraft.staff.length <= 1) {
        showToast('부서에는 최소 1명의 팀원이 필요합니다.', 'info');
        return;
      }
      deptChatDraft.staff.splice(idx, 1);
      renderDeptDraft();
    });
    el.deptDraftStaffList.appendChild(item);
  });
}

function populateDeptBuilderModelOptions() {
  if (!el.deptBuilderModel) return;
  const cfg = state.globalConfig || {};
  const defaultLabel = cfg.engine === 'ollama' ? `💻 ${cfg.ollama_model}` : `⚡ ${cfg.agy_model || 'gemini-4-neon-medium'}`;
  el.deptBuilderModel.innerHTML = `<option value="">전역 기본 모델 (${defaultLabel})</option>`;

  const agyList = state.agyModels.length
    ? state.agyModels
    : [
      { id: 'gemini-4-neon-xhigh', label: 'Gemini 4 Neon (XHigh)' },
      { id: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)' },
      { id: 'gemini-4-neon-medium', label: 'Gemini 4 Neon (Medium)' },
      { id: 'gemini-4-carbon-high', label: 'Gemini 4 Carbon (High)' },
      { id: 'gemini-3.8-flash-high', label: 'Gemini 3.8 Flash (High)' },
    ];
  const agyGrp = document.createElement('optgroup');
  agyGrp.label = '⚡ Google Antigravity (API 키 불필요)';
  agyList.forEach((m) => {
    const opt = document.createElement('option');
    opt.value = `agy::${m.id}`;
    opt.textContent = `⚡ ${m.label} (${m.id})`;
    agyGrp.appendChild(opt);
  });
  el.deptBuilderModel.appendChild(agyGrp);

  const ollamaList = state.ollamaModels.length ? state.ollamaModels : ['gemma4:latest'];
  const olGrp = document.createElement('optgroup');
  olGrp.label = '💻 Ollama 로컬 (무료·오프라인)';
  ollamaList.forEach((m) => {
    const opt = document.createElement('option');
    opt.value = `ollama::${m}`;
    opt.textContent = `💻 ${m}`;
    olGrp.appendChild(opt);
  });
  el.deptBuilderModel.appendChild(olGrp);
}

function getSelectedDeptModelChoice() {
  const raw = (el.deptBuilderModel && el.deptBuilderModel.value) || '';
  if (raw.includes('::')) {
    const [engine, model] = raw.split('::');
    return { engine, model, label: `${engine === 'ollama' ? '💻' : '⚡'} ${model}` };
  }
  const cfg = state.globalConfig || {};
  const engine = cfg.engine || 'agy';
  const model = engine === 'ollama' ? (cfg.ollama_model || 'gemma4:latest') : (cfg.agy_model || 'gemini-4-neon-medium');
  return { engine: '', model: '', label: `${engine === 'ollama' ? '💻' : '⚡'} ${model}` };
}

function syncDeptModalModeUI() {
  if (teamEditMode) {
    if (el.deptModalIcon) el.deptModalIcon.textContent = '✨';
    if (el.deptModalTitle) el.deptModalTitle.textContent = '전체 팀 구성 · 채팅식 편집기';
    if (el.deptModalSubtitle) el.deptModalSubtitle.textContent = '현재 팀원들의 인원 수, 역할, 말투, 모델을 채팅으로 한 번에 재구성할 수 있습니다.';
    if (el.deptDraftMetaRow) el.deptDraftMetaRow.classList.add('hidden');
    if (el.teamDraftMetaBadge) {
      el.teamDraftMetaBadge.classList.remove('hidden');
      el.teamDraftMetaBadge.classList.add('flex');
    }
    if (el.teamChatQuickPrompts) {
      el.teamChatQuickPrompts.classList.remove('hidden');
      el.teamChatQuickPrompts.classList.add('flex');
    }
    if (el.btnDeptSaveActivate) el.btnDeptSaveActivate.textContent = '✅ 변경된 팀 구성 바로 적용';
    if (el.deptChatInput) el.deptChatInput.placeholder = '예: 유튜브 쇼츠 전문 PD 1명 추가하고, 기존 마케터는 데이터 분석 중심으로 바꿔줘';
  } else {
    if (el.deptModalIcon) el.deptModalIcon.textContent = '🏛️';
    if (el.deptModalTitle) el.deptModalTitle.textContent = '업무 부서 만들기';
    if (el.deptModalSubtitle) el.deptModalSubtitle.textContent = '원하는 업무와 인원 수(제한 없음)를 입력하면 부서와 팀원이 자동 구성됩니다.';
    if (el.deptDraftMetaRow) el.deptDraftMetaRow.classList.remove('hidden');
    if (el.teamDraftMetaBadge) {
      el.teamDraftMetaBadge.classList.add('hidden');
      el.teamDraftMetaBadge.classList.remove('flex');
    }
    if (el.teamChatQuickPrompts) {
      el.teamChatQuickPrompts.classList.add('hidden');
      el.teamChatQuickPrompts.classList.remove('flex');
    }
    if (el.btnDeptSaveActivate) el.btnDeptSaveActivate.textContent = '✅ 부서 저장 & 즉시 투입';
    if (el.deptChatInput) el.deptChatInput.placeholder = '예: 유튜브 쇼츠 기획·대본·썸네일·편집 가이드를 만드는 부서 구성해줘';
  }
}

function openTeamChatEditor() {
  teamEditMode = true;
  populateDeptBuilderModelOptions();
  if (el.deptApplyModelStaff) el.deptApplyModelStaff.checked = false;
  el.deptActiveModelStatus.classList.add('hidden');
  syncDeptModalModeUI();

  const currentStaff = JSON.parse(JSON.stringify(state.staff || []));
  deptChatDraft = {
    id: 'active_team',
    name: '현재 활성 팀',
    icon: '👥',
    description: '',
    staff: currentStaff,
  };
  const summaryNames = currentStaff.map((s, i) => `${i + 1}. ${s.avatar || '🤖'} ${s.name}`).join('\n');
  deptChatHistory = [
    {
      role: 'assistant',
      content: `현재 활성 팀(${currentStaff.length}명)을 불러왔습니다! ✏️\n\n${summaryNames || '(등록된 팀원 없음)'}\n\n원하시는 변경 사항을 채팅으로 편하게 말씀해 주세요.\n예: "1번 빼고 법무 검토자 넣어줘", "전체 팀을 6명으로 늘리고 역할 다시 짜줘", "보고서 톤을 더 실무적으로 바꿔줘"`,
    },
  ];
  renderDeptChatMessages();
  renderDeptDraft();
  el.modalDeptBuilder.classList.remove('hidden');
  el.modalDeptBuilder.classList.add('flex');
  el.deptChatInput.focus();
}

function openDeptBuilder(existingDept = null) {
  teamEditMode = false;
  populateDeptBuilderModelOptions();
  if (el.deptApplyModelStaff) el.deptApplyModelStaff.checked = true;
  el.deptActiveModelStatus.classList.add('hidden');
  syncDeptModalModeUI();
  if (existingDept) {
    deptChatDraft = {
      id: existingDept.id || '',
      name: existingDept.name || '',
      icon: existingDept.icon || '🏛️',
      description: existingDept.description || '',
      staff: existingDept.staff || [],
    };
    deptChatHistory = [
      {
        role: 'assistant',
        content: `'${existingDept.name}' 부서를 수정 중입니다! ✏️\n채팅으로 "직원 1명 더 추가해줘", "특정 직원 역할을 바꿔줘"라고 요청하거나, 아래에서 부서 이름·설명·모델을 바로 수정해 저장할 수 있습니다.`,
      },
    ];
  } else {
    deptChatDraft = null;
    deptChatHistory = [
      {
        role: 'assistant',
        content: '어떤 업무를 전담할 부서를 새로 만들고 싶으신가요? 😊\n예: "유튜브 쇼츠 기획·대본·썸네일 부서 만들어줘", "부동산 투자 분석 및 리포트 부서 구성해줘"',
      },
    ];
  }
  renderDeptChatMessages();
  renderDeptDraft();
  el.modalDeptBuilder.classList.remove('hidden');
  el.modalDeptBuilder.classList.add('flex');
  el.deptChatInput.focus();
}

function closeDeptBuilder() {
  el.modalDeptBuilder.classList.add('hidden');
  el.modalDeptBuilder.classList.remove('flex');
}

async function sendDeptBuilderChat() {
  const text = el.deptChatInput.value.trim();
  if (!text) return;
  el.deptChatInput.value = '';
  deptChatHistory.push({ role: 'user', content: text });
  renderDeptChatMessages();

  const choice = getSelectedDeptModelChoice();
  el.btnDeptChatSend.disabled = true;
  el.btnDeptChatSend.textContent = '설계 중...';
  el.deptActiveModelStatus.classList.remove('hidden');
  el.deptActiveModelText.textContent = teamEditMode
    ? `현재 [${choice.label}] 모델이 팀 구성과 역할 변경안을 정리하고 있습니다...`
    : `현재 [${choice.label}] 모델이 부서 구성을 분석·설계하고 있습니다...`;

  try {
    const endpoint = teamEditMode ? '/api/staff/team-chat' : '/api/departments/assistant-chat';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: deptChatHistory,
        current_draft: deptChatDraft,
        engine_override: choice.engine || null,
        model_override: choice.model || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || (teamEditMode ? 'AI 팀 편집 실패' : 'AI 부서 설계 실패'));
    const usedTag = data.used_model ? `[${data.used_engine === 'ollama' ? '💻' : '⚡'} ${data.used_model}] ` : '';
    deptChatHistory.push({ role: 'assistant', content: `${usedTag}${data.reply || (teamEditMode ? '팀 구성을 수정했습니다!' : '부서 초안을 구성했습니다!')}` });
    if (teamEditMode && Array.isArray(data.staff)) {
      deptChatDraft = { ...(deptChatDraft || { id: 'active_team', name: '현재 활성 팀', icon: '👥', description: '' }), staff: data.staff };
      renderDeptDraft();
    } else if (data.department_draft) {
      deptChatDraft = data.department_draft;
      renderDeptDraft();
    }
    renderDeptChatMessages();
  } catch (err) {
    deptChatHistory.push({ role: 'assistant', content: `오류: ${err.message}` });
    renderDeptChatMessages();
  } finally {
    el.btnDeptChatSend.disabled = false;
    el.btnDeptChatSend.textContent = '전송';
    el.deptActiveModelStatus.classList.add('hidden');
    el.deptChatInput.focus();
  }
}

el.btnCreateDept.addEventListener('click', () => openDeptBuilder(null));
if (el.btnEditTeamChat) {
  el.btnEditTeamChat.addEventListener('click', () => openTeamChatEditor());
}
if (el.cmdActiveTeamBadge) {
  el.cmdActiveTeamBadge.addEventListener('click', () => openTeamChatEditor());
}
if (el.teamChatQuickPrompts) {
  el.teamChatQuickPrompts.querySelectorAll('[data-team-prompt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (el.btnDeptChatSend.disabled) return;
      el.deptChatInput.value = btn.getAttribute('data-team-prompt') || '';
      sendDeptBuilderChat();
    });
  });
}
if (el.btnDeptAddMember) {
  el.btnDeptAddMember.addEventListener('click', () => {
    if (!deptChatDraft) {
      deptChatDraft = { id: '', name: '새 업무 부서', icon: '🏛️', description: '', staff: [] };
    }
    const name = prompt('추가할 팀원의 직무명을 입력하세요 (예: 가격 비교 전문가, 데이터 분석가)');
    if (!name || !name.trim()) return;
    const rolePrompt = prompt(`'${name.trim()}' 팀원이 맡을 구체적인 역할을 입력하세요`, `${name.trim()} 관점에서 핵심 자료를 조사하고 정리하세요.`) || '';
    const idx = (deptChatDraft.staff || []).length + 1;
    deptChatDraft.staff.push({
      id: `member_${idx}`,
      name: name.trim(),
      role: name.trim(),
      avatar: '👤',
      color: 'indigo',
      expertise: name.trim(),
      max_chars: 1000,
      system_prompt: rolePrompt.trim() || `당신은 ${name.trim()}입니다. 맡은 업무를 정확하고 자연스러운 한국어로 정리하세요.`,
    });
    renderDeptDraft();
  });
}
el.btnCloseDeptModal.addEventListener('click', closeDeptBuilder);
el.btnDeptChatSend.addEventListener('click', sendDeptBuilderChat);
el.deptChatInput.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    if (!el.btnDeptChatSend.disabled) sendDeptBuilderChat();
  }
});

el.btnDeptSaveActivate.addEventListener('click', async () => {
  if (!deptChatDraft) return;
  el.btnDeptSaveActivate.disabled = true;
  try {
    const choice = getSelectedDeptModelChoice();
    const applyToStaff = Boolean(el.deptApplyModelStaff && el.deptApplyModelStaff.checked && choice.model);
    const staffPayload = (deptChatDraft.staff || []).map((s) => ({
      ...s,
      engine_override: applyToStaff ? choice.engine : (s.engine_override || ''),
      model_override: applyToStaff ? choice.model : (s.model_override || ''),
    }));
    if (teamEditMode) {
      const res = await fetch('/api/staff/bulk', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ staff: staffPayload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || '팀 구성 저장 실패');
      closeDeptBuilder();
      await loadStaff();
      showToast(`전체 팀 구성(${data.length}명)이 업데이트되었습니다!`, 'success');
      return;
    }
    const editedPayload = {
      ...deptChatDraft,
      icon: (el.deptDraftIconInput && el.deptDraftIconInput.value.trim()) || deptChatDraft.icon || '🏛️',
      name: (el.deptDraftNameInput && el.deptDraftNameInput.value.trim()) || deptChatDraft.name || '새 업무 부서',
      description: (el.deptDraftDescInput && el.deptDraftDescInput.value.trim()) || deptChatDraft.description || '',
      staff: staffPayload,
      activate: true,
    };
    const res = await fetch('/api/departments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editedPayload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '부서 저장 실패');
    closeDeptBuilder();
    await Promise.all([loadDepartments(), loadStaff()]);
    showToast(`'${data.name}' 부서가 신설되어 즉시 투입되었습니다!`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.btnDeptSaveActivate.disabled = false;
  }
});

// ------------------------------------------------------------------
// 7. Overnight Queue & Autonomous Autopilot Scheduler
// ------------------------------------------------------------------
let autopilotData = { state: {}, queue: [], schedules: [] };
const WEEKDAY_KR = ['월', '화', '수', '목', '금', '토', '일'];

function populateAutopilotDeptSelects() {
  [el.queueDeptSelect, el.schedDeptSelect].forEach((sel) => {
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = '<option value="">현재 부서 사용</option>';
    departmentsList.forEach((d) => {
      const opt = document.createElement('option');
      opt.value = d.id;
      opt.textContent = d.is_custom ? `${d.icon || '🏛️'} ${d.name}` : d.name;
      sel.appendChild(opt);
    });
    if (prev) sel.value = prev;
  });
}

function renderAutopilotModal() {
  const st = autopilotData.state || {};
  const queue = autopilotData.queue || [];
  const schedules = autopilotData.schedules || [];

  const activeSchedCount = schedules.filter((s) => s.enabled).length;
  const pendingQueueCount = queue.filter((q) => q.status === 'pending' || q.status === 'running').length;
  const isActive = Boolean(st.queue_runner_enabled || st.inbox_watch_enabled || activeSchedCount > 0);
  if (el.autopilotBadge) {
    el.autopilotBadge.classList.toggle('hidden', !isActive);
    el.autopilotBadge.textContent = st.queue_runner_enabled
      ? `야간 ${pendingQueueCount}`
      : st.inbox_watch_enabled
        ? '인박스 ON'
        : `정기 ${activeSchedCount}`;
  }

  if (el.chkKeepAwake) el.chkKeepAwake.checked = st.keep_mac_awake !== false;
  if (el.chkLaunchAgent) el.chkLaunchAgent.checked = Boolean(autopilotData.launch_agent_enabled);
  if (el.chkInboxWatch) el.chkInboxWatch.checked = Boolean(st.inbox_watch_enabled);
  if (el.inboxDirHint) el.inboxDirHint.textContent = st.inbox_dir || autopilotData.default_inbox_dir || './inbox/';
  if (el.inputAutopilotWebhook) el.inputAutopilotWebhook.value = st.webhook_url || '';
  const activeFmts = new Set(st.auto_export_formats || ['pptx', 'docx']);
  document.querySelectorAll('.chk-auto-fmt').forEach((chk) => {
    chk.checked = activeFmts.has(chk.value);
  });
  if (el.btnToggleQueueRunner) {
    el.btnToggleQueueRunner.textContent = st.queue_runner_enabled
      ? '⏹ 야간 가동 중지'
      : '🌙 야간 자율 가동 시작';
    el.btnToggleQueueRunner.className = st.queue_runner_enabled
      ? 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer'
      : 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-500 hover:bg-indigo-400 text-white cursor-pointer';
  }

  // Queue list
  if (el.autopilotQueueList) {
    el.autopilotQueueList.innerHTML = '';
    if (!queue.length) {
      el.autopilotQueueList.innerHTML = '<div class="text-center text-xs text-slate-500 py-4">대기열에 등록된 작업이 없습니다. 퇴근 전 할 일을 추가해 보세요!</div>';
    } else {
      queue.forEach((q) => {
        const badgeMap = {
          pending: 'bg-white/[0.06] text-slate-300',
          running: 'bg-amber-500/20 text-amber-200 animate-pulse',
          done: 'bg-emerald-500/20 text-emerald-200',
          error: 'bg-rose-500/20 text-rose-200',
        };
        const labelMap = { pending: '대기', running: '진행 중', done: '완료 ✓', error: '오류' };
        const row = document.createElement('div');
        row.className = 'rounded-lg bg-obsidian/70 border border-white/[0.07] px-3 py-2 flex items-center justify-between gap-2 text-xs';
        row.innerHTML = `
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <span class="px-1.5 py-0.5 rounded text-[10px] font-mono ${badgeMap[q.status] || ''}">${labelMap[q.status] || q.status}</span>
              <span class="text-slate-100 truncate">${escapeHtml(q.instruction)}</span>
            </div>
            ${q.session_id ? `<div class="text-[10px] text-emerald-300 font-mono mt-0.5">완료 보고서: ${escapeHtml(q.session_id)} (PPTX/DOCX 자동 저장됨)</div>` : ''}
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            ${q.session_id ? `<button type="button" data-open-sid="${escapeHtml(q.session_id)}" class="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-200 text-[10px] cursor-pointer">열기</button>` : ''}
            <button type="button" data-del-q="${escapeHtml(q.id)}" class="text-slate-400 hover:text-rose-300 px-1 cursor-pointer">✕</button>
          </div>
        `;
        const openBtn = row.querySelector('[data-open-sid]');
        if (openBtn) {
          openBtn.addEventListener('click', () => {
            closeAutopilotModal();
            restoreHistorySession(q.session_id, true);
          });
        }
        row.querySelector('[data-del-q]').addEventListener('click', async () => {
          await fetch(`/api/autopilot/queue/${encodeURIComponent(q.id)}`, { method: 'DELETE' });
          await loadAutopilot();
        });
        el.autopilotQueueList.appendChild(row);
      });
    }
  }

  // Schedules list
  if (el.autopilotSchedulesList) {
    el.autopilotSchedulesList.innerHTML = '';
    if (!schedules.length) {
      el.autopilotSchedulesList.innerHTML = '<div class="text-center text-xs text-slate-500 py-4">등록된 정기 스케줄이 없습니다.</div>';
    } else {
      schedules.forEach((sc) => {
        const timing =
          sc.schedule_type === 'weekly'
            ? `매주 ${WEEKDAY_KR[sc.weekday || 0]}요일 ${sc.time_hhmm}`
            : sc.schedule_type === 'interval'
              ? `매 ${sc.interval_min}분마다`
              : `매일 ${sc.time_hhmm}`;
        const row = document.createElement('div');
        row.className = 'rounded-lg bg-obsidian/70 border border-white/[0.07] px-3 py-2.5 flex items-center justify-between gap-2 text-xs';
        row.innerHTML = `
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <span class="px-1.5 py-0.5 rounded text-[10px] font-mono bg-indigo-500/20 text-indigo-200">${escapeHtml(timing)}</span>
              <span class="font-semibold text-white truncate">${escapeHtml(sc.name)}</span>
            </div>
            <div class="text-[11px] text-slate-400 truncate mt-0.5">${escapeHtml(sc.instruction)}</div>
            ${sc.last_run_at ? `<div class="text-[10px] text-emerald-300/80 font-mono mt-0.5">최근 실행: ${escapeHtml(sc.last_run_at)}</div>` : ''}
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <label class="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" data-toggle-sc="${escapeHtml(sc.id)}" class="sr-only peer" ${sc.enabled ? 'checked' : ''}>
              <div class="w-9 h-5 bg-slate-700 rounded-full peer peer-checked:bg-emerald-500 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4"></div>
            </label>
            <button type="button" data-del-sc="${escapeHtml(sc.id)}" class="text-slate-400 hover:text-rose-300 px-1 cursor-pointer">✕</button>
          </div>
        `;
        row.querySelector('[data-toggle-sc]').addEventListener('change', async (e) => {
          await fetch(`/api/autopilot/schedules/${encodeURIComponent(sc.id)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled: e.target.checked }),
          });
          await loadAutopilot();
        });
        row.querySelector('[data-del-sc]').addEventListener('click', async () => {
          await fetch(`/api/autopilot/schedules/${encodeURIComponent(sc.id)}`, { method: 'DELETE' });
          await loadAutopilot();
          showToast('정기 스케줄이 삭제되었습니다.', 'info');
        });
        el.autopilotSchedulesList.appendChild(row);
      });
    }
  }
}

async function loadAutopilot() {
  try {
    const res = await fetch('/api/autopilot');
    autopilotData = await res.json();
    renderAutopilotModal();
  } catch {
    // ignore
  }
}

function openAutopilotModal() {
  populateAutopilotDeptSelects();
  loadAutopilot();
  el.modalAutopilot.classList.remove('hidden');
  el.modalAutopilot.classList.add('flex');
}

function closeAutopilotModal() {
  el.modalAutopilot.classList.add('hidden');
  el.modalAutopilot.classList.remove('flex');
}

el.btnOpenAutopilot.addEventListener('click', openAutopilotModal);
el.btnCloseAutopilot.addEventListener('click', closeAutopilotModal);

el.chkKeepAwake.addEventListener('change', async () => {
  await fetch('/api/autopilot/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keep_mac_awake: el.chkKeepAwake.checked }),
  });
  await loadAutopilot();
});

el.btnToggleQueueRunner.addEventListener('click', async () => {
  const nextOn = !(autopilotData.state && autopilotData.state.queue_runner_enabled);
  await fetch('/api/autopilot/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ queue_runner_enabled: nextOn, keep_mac_awake: el.chkKeepAwake.checked }),
  });
  await loadAutopilot();
  showToast(nextOn ? '🌙 야간 자율 근무가 시작되었습니다! 대기열 작업을 밤새 순차 처리합니다.' : '야간 자율 근무를 중지했습니다.', nextOn ? 'success' : 'info');
});

el.btnClearDoneQueue.addEventListener('click', async () => {
  await fetch('/api/autopilot/queue/clear-done', { method: 'POST' });
  await loadAutopilot();
});

el.formAddQueue.addEventListener('submit', async (e) => {
  e.preventDefault();
  const instruction = el.queueInstructionInput.value.trim();
  if (!instruction) return;
  await fetch('/api/autopilot/queue', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      instruction,
      department_id: el.queueDeptSelect.value,
      meeting_mode: true,
      auto_export: ['pptx', 'docx', 'xlsx'],
    }),
  });
  el.queueInstructionInput.value = '';
  await loadAutopilot();
  showToast('야간 대기열에 작업이 추가되었습니다!', 'success');
});

el.schedTypeSelect.addEventListener('change', () => {
  const t = el.schedTypeSelect.value;
  el.schedWeekdaySelect.classList.toggle('hidden', t !== 'weekly');
  el.schedTimeInput.classList.toggle('hidden', t === 'interval');
  el.schedIntervalInput.classList.toggle('hidden', t !== 'interval');
});

el.formAddSchedule.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = el.schedNameInput.value.trim();
  const instruction = el.schedInstructionInput.value.trim();
  if (!name || !instruction) return;
  await fetch('/api/autopilot/schedules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      instruction,
      schedule_type: el.schedTypeSelect.value,
      time_hhmm: el.schedTimeInput.value || '08:00',
      weekday: parseInt(el.schedWeekdaySelect.value, 10) || 0,
      interval_min: parseInt(el.schedIntervalInput.value, 10) || 120,
      department_id: el.schedDeptSelect.value,
      meeting_mode: true,
      auto_export: ['pptx', 'docx'],
    }),
  });
  el.schedNameInput.value = '';
  el.schedInstructionInput.value = '';
  await loadAutopilot();
  showToast(`⏰ 정기 스케줄 '${name}'이(가) 등록되었습니다!`, 'success');
});

if (el.chkLaunchAgent) {
  el.chkLaunchAgent.addEventListener('change', async () => {
    try {
      const res = await fetch('/api/autopilot/launch-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: el.chkLaunchAgent.checked }),
      });
      if (!res.ok) throw new Error('자동 시작 설정 실패');
      showToast(
        el.chkLaunchAgent.checked
          ? '🖥️ 맥 로그인 시 CrewDeck 백그라운드 자동 출근이 활성화되었습니다!'
          : '맥 자동 출근이 해제되었습니다.',
        el.chkLaunchAgent.checked ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

if (el.btnOpenInboxFolder) {
  el.btnOpenInboxFolder.addEventListener('click', async () => {
    await fetch('/api/autopilot/inbox/open', { method: 'POST' });
    showToast('Finder에서 무인 문서 수신함(inbox) 폴더를 열었습니다!', 'info');
  });
}

if (el.btnSaveAutopilotSettings) {
  el.btnSaveAutopilotSettings.addEventListener('click', async () => {
    const formats = Array.from(document.querySelectorAll('.chk-auto-fmt'))
      .filter((c) => c.checked)
      .map((c) => c.value);
    await fetch('/api/autopilot/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inbox_watch_enabled: Boolean(el.chkInboxWatch && el.chkInboxWatch.checked),
        auto_export_formats: formats.length ? formats : ['pptx', 'docx'],
        webhook_url: (el.inputAutopilotWebhook && el.inputAutopilotWebhook.value.trim()) || '',
      }),
    });
    await loadAutopilot();
    showToast('무인 자율 회사 설정이 저장되었습니다!', 'success');
  });
}

// ------------------------------------------------------------------
// 8. Quick Report Q&A Chat (Grounded in current analyzed report)
// ------------------------------------------------------------------
let qaHistory = [];

function populateQaModelOptions() {
  if (!el.qaModelSelect) return;
  const prev = el.qaModelSelect.value;
  const cfg = state.globalConfig || {};
  const defModel = cfg.engine === 'ollama' ? (cfg.ollama_model || 'gemma4:latest') : (cfg.agy_model || 'gemini-4-neon-medium');
  el.qaModelSelect.innerHTML = `<option value="">기본 (${defModel})</option>`;

  const agyList = state.agyModels.length
    ? state.agyModels
    : [
      { id: 'gemini-4-neon-medium', label: 'Neon Medium' },
      { id: 'gemini-4-neon-high', label: 'Neon High' },
      { id: 'gemini-3.8-flash-high', label: 'Flash High' },
    ];
  agyList.forEach((m) => {
    const opt = document.createElement('option');
    opt.value = `agy::${m.id}`;
    opt.textContent = `⚡ ${m.id}`;
    el.qaModelSelect.appendChild(opt);
  });

  (state.ollamaModels.length ? state.ollamaModels : ['gemma4:latest']).forEach((m) => {
    const opt = document.createElement('option');
    opt.value = `ollama::${m}`;
    opt.textContent = `💻 ${m}`;
    el.qaModelSelect.appendChild(opt);
  });
  if (prev) el.qaModelSelect.value = prev;
}

function renderQaMessages() {
  if (!el.qaChatMessages) return;
  if (!qaHistory.length) {
    el.qaChatMessages.innerHTML =
      '<div class="text-[11px] text-slate-400 leading-relaxed">오른쪽 보고서 내용 중 궁금한 점을 바로 질문해 보세요.</div>';
    return;
  }
  el.qaChatMessages.innerHTML = '';
  qaHistory.forEach((m) => {
    const isUser = m.role === 'user';
    const bubble = document.createElement('div');
    bubble.className = `rounded-xl px-3 py-2 leading-relaxed ${isUser
      ? 'ml-6 bg-indigo-500 text-white text-xs'
      : 'mr-2 bg-card border border-white/[0.08] text-slate-200 text-xs'
      }`;
    if (isUser) {
      bubble.textContent = m.content;
    } else {
      const modelTag = m.used_model ? `<div class="text-[10px] font-mono text-indigo-300 mb-1">${escapeHtml(m.used_model)}</div>` : '';
      const bodyDiv = document.createElement('div');
      bodyDiv.className = 'markdown-body text-xs';
      if (window.marked) {
        bodyDiv.innerHTML = window.marked.parse(m.content || '', { breaks: true, gfm: true });
      } else {
        bodyDiv.textContent = m.content || '';
      }
      bubble.innerHTML = modelTag;
      bubble.appendChild(bodyDiv);
    }
    el.qaChatMessages.appendChild(bubble);
  });
  el.qaChatMessages.scrollTop = el.qaChatMessages.scrollHeight;
}

async function sendQuickQa() {
  const q = (el.qaChatInput && el.qaChatInput.value.trim()) || '';
  if (!q) return;
  if (!state.currentSessionId && !state.finalReportMarkdown) {
    showToast('먼저 프로젝트를 실행하거나 히스토리에서 보고서를 열어주세요.', 'info');
    return;
  }

  el.qaChatInput.value = '';
  qaHistory.push({ role: 'user', content: q });
  renderQaMessages();

  const rawSel = (el.qaModelSelect && el.qaModelSelect.value) || '';
  let engineOverride = null;
  let modelOverride = null;
  if (rawSel.includes('::')) {
    const parts = rawSel.split('::');
    engineOverride = parts[0];
    modelOverride = parts[1];
  }

  el.btnQaSend.disabled = true;
  el.btnQaSend.textContent = '답변 중...';
  try {
    const sid = state.currentSessionId || 'current';
    const res = await fetch(`/api/projects/${encodeURIComponent(sid)}/qa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: q,
        history: qaHistory.slice(-8).map((x) => ({ role: x.role, content: x.content })),
        report_context: state.finalReportMarkdown || '',
        engine_override: engineOverride,
        model_override: modelOverride,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || '질문 답변 실패');
    const icon = data.used_engine === 'ollama' ? '💻' : '⚡';
    qaHistory.push({
      role: 'assistant',
      content: data.answer || '',
      used_model: data.used_model ? `${icon} ${data.used_model}` : '',
    });
    renderQaMessages();
  } catch (err) {
    qaHistory.push({ role: 'assistant', content: `오류: ${err.message}` });
    renderQaMessages();
  } finally {
    el.btnQaSend.disabled = false;
    el.btnQaSend.textContent = '질문';
    el.qaChatInput.focus();
  }
}

if (el.btnQaSend) el.btnQaSend.addEventListener('click', sendQuickQa);
if (el.qaChatInput) {
  el.qaChatInput.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!el.btnQaSend.disabled) sendQuickQa();
    }
  });
}
if (el.btnQaClear) {
  el.btnQaClear.addEventListener('click', () => {
    qaHistory = [];
    renderQaMessages();
  });
}

function switchMobileSection(target) {
  if (!el.sectionCommand || !el.sectionReportCol) return;
  const isCmd = target === 'command';
  el.sectionCommand.classList.toggle('mobile-hidden-section', !isCmd);
  el.sectionReportCol.classList.toggle('mobile-hidden-section', isCmd);
  if (el.mobTabCommand) el.mobTabCommand.classList.toggle('active', isCmd);
  if (el.mobTabReport) el.mobTabReport.classList.toggle('active', !isCmd);
  const readyDot = document.getElementById('mob-report-ready-dot');
  if (!isCmd && readyDot) readyDot.classList.add('hidden');
}

if (el.mobTabCommand) el.mobTabCommand.addEventListener('click', () => switchMobileSection('command'));
if (el.mobTabReport) el.mobTabReport.addEventListener('click', () => switchMobileSection('report'));

// ------------------------------------------------------------------
// 9. Resizable Q&A Box & Drag-and-Drop Left Panel Reordering + Save
// ------------------------------------------------------------------
const DEFAULT_LEFT_PANEL_ORDER = ['command', 'qa', 'departments', 'office', 'staff'];

function setupQaResizePersistence() {
  if (!el.qaChatMessages) return;
  const savedH = localStorage.getItem('crewdeck_qa_height');
  if (savedH) {
    const px = parseInt(savedH, 10);
    if (!Number.isNaN(px) && px >= 84 && px <= 520) {
      el.qaChatMessages.style.height = `${px}px`;
    }
  }
  el.qaChatMessages.addEventListener('mouseup', () => {
    const h = el.qaChatMessages.offsetHeight;
    if (h >= 84) localStorage.setItem('crewdeck_qa_height', String(h));
  });
}

function applyLeftPanelOrder(orderArr) {
  if (!el.sectionCommand || !Array.isArray(orderArr)) return;
  const cardMap = {};
  el.sectionCommand.querySelectorAll('.left-panel-card[data-panel-id]').forEach((card) => {
    cardMap[card.getAttribute('data-panel-id')] = card;
  });
  orderArr.forEach((id) => {
    if (cardMap[id]) el.sectionCommand.appendChild(cardMap[id]);
  });
  Object.keys(cardMap).forEach((id) => {
    if (!orderArr.includes(id)) el.sectionCommand.appendChild(cardMap[id]);
  });
}

function getCurrentLeftPanelOrder() {
  if (!el.sectionCommand) return DEFAULT_LEFT_PANEL_ORDER;
  return Array.from(el.sectionCommand.querySelectorAll('.left-panel-card[data-panel-id]')).map((c) =>
    c.getAttribute('data-panel-id')
  );
}

function setupLeftPanelDragAndDrop() {
  if (!el.sectionCommand) return;
  try {
    const saved = JSON.parse(localStorage.getItem('crewdeck_left_panel_order') || 'null');
    if (Array.isArray(saved) && saved.length) applyLeftPanelOrder(saved);
  } catch { }

  let draggedCard = null;
  let dropTargetCard = null;
  let dropInsertAfter = false;

  const dropIndicator = document.createElement('div');
  dropIndicator.id = 'left-panel-drop-indicator';
  dropIndicator.className = 'relative my-1 h-0.5 w-full rounded-full bg-zinc-200 pointer-events-none transition-all duration-75 flex items-center justify-center';
  dropIndicator.innerHTML = '<span class="px-2 py-0.5 rounded bg-zinc-100 text-[10px] font-semibold text-zinc-950 shadow whitespace-nowrap">여기에 배치</span>';

  const clearDropIndicator = () => {
    if (dropIndicator.parentNode) dropIndicator.parentNode.removeChild(dropIndicator);
    el.sectionCommand.querySelectorAll('.left-panel-card').forEach((c) => c.classList.remove('border-indigo-400/60'));
  };

  el.sectionCommand.addEventListener('dragover', (e) => {
    if (!draggedCard) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  });

  el.sectionCommand.addEventListener('drop', (e) => {
    if (!draggedCard || !dropTargetCard || dropTargetCard === draggedCard) {
      clearDropIndicator();
      return;
    }
    e.preventDefault();
    if (dropInsertAfter) {
      dropTargetCard.after(draggedCard);
    } else {
      dropTargetCard.before(draggedCard);
    }
    clearDropIndicator();
    dropTargetCard = null;
    localStorage.setItem('crewdeck_left_panel_order', JSON.stringify(getCurrentLeftPanelOrder()));
  });

  el.sectionCommand.querySelectorAll('.left-panel-card[data-panel-id]').forEach((card) => {
    const handle = card.querySelector('.panel-drag-handle');
    if (handle) {
      handle.addEventListener('mousedown', () => { card.setAttribute('draggable', 'true'); });
      handle.addEventListener('mouseup', () => { card.removeAttribute('draggable'); });
    }
    card.addEventListener('dragstart', (e) => {
      isDraggingPanel = true;
      draggedCard = card;
      dropTargetCard = null;
      card.classList.add('opacity-40', 'ring-2', 'ring-indigo-400/60');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/panel-id', card.getAttribute('data-panel-id') || '');
      }
    });
    card.addEventListener('dragend', () => {
      isDraggingPanel = false;
      card.removeAttribute('draggable');
      card.classList.remove('opacity-40', 'ring-2', 'ring-indigo-400/60');
      clearDropIndicator();
      draggedCard = null;
      dropTargetCard = null;
      localStorage.setItem('crewdeck_left_panel_order', JSON.stringify(getCurrentLeftPanelOrder()));
    });
    card.addEventListener('dragover', (e) => {
      if (!draggedCard || draggedCard === card) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      const rect = card.getBoundingClientRect();
      const after = e.clientY - rect.top > rect.height / 2;
      dropTargetCard = card;
      dropInsertAfter = after;
      el.sectionCommand.querySelectorAll('.left-panel-card').forEach((c) => c.classList.remove('border-indigo-400/60'));
      card.classList.add('border-indigo-400/60');
      if (after) {
        if (card.nextSibling !== dropIndicator) card.after(dropIndicator);
      } else {
        if (card.previousSibling !== dropIndicator) card.before(dropIndicator);
      }
    });
  });

  if (el.btnSavePanelLayout) {
    el.btnSavePanelLayout.addEventListener('click', () => {
      localStorage.setItem('crewdeck_left_panel_order', JSON.stringify(getCurrentLeftPanelOrder()));
      if (el.qaChatMessages && el.qaChatMessages.offsetHeight >= 84) {
        localStorage.setItem('crewdeck_qa_height', String(el.qaChatMessages.offsetHeight));
      }
      showToast('현재 왼쪽 화면 배치와 크기가 저장되었습니다!', 'success');
    });
  }
  if (el.btnResetPanelLayout) {
    el.btnResetPanelLayout.addEventListener('click', () => {
      localStorage.removeItem('crewdeck_left_panel_order');
      localStorage.removeItem('crewdeck_qa_height');
      applyLeftPanelOrder(DEFAULT_LEFT_PANEL_ORDER);
      if (el.qaChatMessages) el.qaChatMessages.style.height = '135px';
      showToast('기본 배치와 크기로 복원되었습니다.', 'info');
    });
  }
}

setupQaResizePersistence();
setupLeftPanelDragAndDrop();

// Bootstrap
async function restoreCurrentSnapshotOrLatest() {
  try {
    const res = await fetch('/api/projects/current');
    const snap = await res.json();
    if (snap.running) {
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
      if (snap.handoff_plan) {
        renderHandoffPlan(snap.handoff_plan);
      }

      if (snap.partial_report) {
        renderFinalReport(`${snap.partial_report}\n\n---\n*⏳ AI 팀장이 최종 임원 보고서를 실시간 작성 중입니다...*`);
      }

      (snap.logs || []).forEach((logEvt) => appendCliLog(logEvt));
      return;
    }

    // If not running, automatically load the most recent completed report so results are immediately visible
    if (snap.latest_history_id) {
      await restoreHistorySession(snap.latest_history_id, false);
    }
    if (typeof snap.draft_instruction === 'string' && snap.draft_instruction.trim() && !el.ceoInstruction.value.trim()) {
      el.ceoInstruction.value = snap.draft_instruction;
      el.ceoInstruction.dataset.restoredDraft = '1';
    }
  } catch {
    // ignore
  }
}

// ------------------------------------------------------------------
// 9. Live Web Self-Upgrade Chat Modal (Antigravity `agy` Agent Bridge)
// ------------------------------------------------------------------
(function setupWebUpgradeModal() {
  const btnOpen = document.getElementById('btn-web-upgrade');
  const modal = document.getElementById('modal-web-upgrade');
  const btnClose = document.getElementById('btn-close-upgrade-modal');
  const btnDeploy = document.getElementById('btn-upgrade-deploy');
  const btnRestart = document.getElementById('btn-upgrade-restart');
  const btnClear = document.getElementById('btn-upgrade-clear');
  const modelSel = document.getElementById('upgrade-model-select');
  const chkAutoDeploy = document.getElementById('chk-upgrade-autodeploy');
  const progressBar = document.getElementById('upgrade-progress-bar');
  const progressText = document.getElementById('upgrade-progress-text');
  const reloadBanner = document.getElementById('upgrade-reload-banner');
  const btnReloadNow = document.getElementById('btn-upgrade-reload-now');
  const chatBox = document.getElementById('upgrade-chat-messages');
  const chatInput = document.getElementById('upgrade-chat-input');
  const btnSend = document.getElementById('btn-upgrade-send');

  if (!btnOpen || !modal) return;

  let upgradeHistory = [];

  function populateUpgradeModels() {
    if (!modelSel) return;
    const prev = modelSel.value;
    const cfg = state.globalConfig || {};
    const defModel = cfg.agy_model || 'gemini-4-neon-medium';
    modelSel.innerHTML = `<option value="">기본 모델 (${escapeHtml(defModel)})</option>`;
    (state.agyModels || []).forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `${m.label || m.id} (${m.id})`;
      modelSel.appendChild(opt);
    });
    if (prev && Array.from(modelSel.options).some((o) => o.value === prev)) {
      modelSel.value = prev;
    }
  }

  function renderUpgradeMessages() {
    if (!chatBox) return;
    chatBox.innerHTML = '';
    if (!upgradeHistory.length) {
      const welcome = document.createElement('div');
      welcome.className = 'rounded-xl border border-zinc-700 bg-[#121216] p-3.5 text-xs text-zinc-200 leading-relaxed';
      welcome.innerHTML = `<strong class="text-white">웹 자체 업그레이드 센터</strong><br/>현재 보고 계신 웹 화면의 디자인, 버튼 위치, 글씨 크기, 새로운 기능을 채팅으로 편하게 요청해 보세요.<br/>내 맥의 안티그래비티 에이전트가 원본 코드를 직접 수정하고 문법 검증 후 <strong>GitHub Pages 및 웹 호스팅에 자동 배포</strong>합니다.`;
      chatBox.appendChild(welcome);
      return;
    }
    upgradeHistory.forEach((m) => {
      const isUser = m.role === 'user';
      const wrap = document.createElement('div');
      wrap.className = `flex flex-col ${isUser ? 'items-end' : 'items-start'}`;
      const bubble = document.createElement('div');
      bubble.className = isUser
        ? 'max-w-[85%] rounded-xl bg-white text-black font-medium px-3.5 py-2.5 text-xs whitespace-pre-wrap leading-relaxed'
        : 'max-w-[92%] rounded-xl bg-[#16161c] border border-zinc-700 text-zinc-100 px-3.5 py-2.5 text-xs leading-relaxed markdown-body';
      if (isUser) {
        bubble.textContent = m.content || '';
      } else if (window.marked && typeof window.marked.parse === 'function') {
        bubble.innerHTML = window.marked.parse(m.content || '');
      } else {
        bubble.textContent = m.content || '';
      }
      wrap.appendChild(bubble);
      if (!isUser && Array.isArray(m.changed_files) && m.changed_files.length) {
        const meta = document.createElement('div');
        meta.className = 'text-[10px] font-mono text-zinc-400 mt-1 px-1';
        meta.textContent = `수정 파일: ${m.changed_files.join(', ')}`;
        wrap.appendChild(meta);
      }
      chatBox.appendChild(wrap);
    });
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  async function loadUpgradeHistory() {
    try {
      const res = await fetch('/api/system/upgrade-chat');
      if (res.ok) {
        const data = await res.json();
        upgradeHistory = Array.isArray(data.history) ? data.history : [];
      }
    } catch { }
    renderUpgradeMessages();
  }

  async function sendUpgradeRequest() {
    const text = (chatInput.value || '').trim();
    if (!text || btnSend.disabled) return;
    chatInput.value = '';
    upgradeHistory.push({ role: 'user', content: text });
    renderUpgradeMessages();

    btnSend.disabled = true;
    btnSend.textContent = '작업 중...';
    if (progressBar && progressText) {
      progressBar.classList.remove('hidden');
      progressText.textContent = '요청 사항 분석 및 코드 수정 중... (약 20~60초 소요)';
    }

    try {
      const res = await fetch('/api/system/upgrade-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          model_override: modelSel ? modelSel.value || null : null,
          auto_deploy: chkAutoDeploy ? chkAutoDeploy.checked : true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || '웹 업그레이드 실패');
      if (Array.isArray(data.history)) {
        upgradeHistory = data.history;
      } else {
        upgradeHistory.push({ role: 'assistant', content: data.reply || '적용 완료되었습니다.' });
      }
      renderUpgradeMessages();
      if (data.deployed && reloadBanner) {
        reloadBanner.classList.remove('hidden');
        reloadBanner.classList.add('flex');
      }
    } catch (err) {
      upgradeHistory.push({ role: 'assistant', content: `오류: ${err.message}` });
      renderUpgradeMessages();
    } finally {
      btnSend.disabled = false;
      btnSend.textContent = '적용 요청';
      if (progressBar) progressBar.classList.add('hidden');
      chatInput.focus();
    }
  }

  btnOpen.addEventListener('click', async () => {
    populateUpgradeModels();
    await loadUpgradeHistory();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    chatInput.focus();
  });

  if (btnClose) {
    btnClose.addEventListener('click', () => {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    });
  }

  if (btnSend) btnSend.addEventListener('click', sendUpgradeRequest);
  if (chatInput) {
    chatInput.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        sendUpgradeRequest();
      }
    });
  }

  modal.querySelectorAll('[data-upgrade-prompt]').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (btnSend.disabled) return;
      chatInput.value = chip.getAttribute('data-upgrade-prompt') || '';
      sendUpgradeRequest();
    });
  });

  if (btnDeploy) {
    btnDeploy.addEventListener('click', async () => {
      btnDeploy.disabled = true;
      btnDeploy.textContent = '배포 중...';
      if (progressBar && progressText) {
        progressBar.classList.remove('hidden');
        progressText.textContent = '현재 코드를 GitHub Pages 및 웹 호스팅에 배포하고 있습니다...';
      }
      try {
        const res = await fetch('/api/system/deploy-web', { method: 'POST' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || '배포 실패');
        showToast(`웹 배포 완료 (${data.version})!`, 'success');
        if (reloadBanner) {
          reloadBanner.classList.remove('hidden');
          reloadBanner.classList.add('flex');
        }
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btnDeploy.disabled = false;
        btnDeploy.textContent = '지금 웹 배포';
        if (progressBar) progressBar.classList.add('hidden');
      }
    });
  }

  if (btnRestart) {
    btnRestart.addEventListener('click', async () => {
      if (!confirm('로컬 CrewDeck 백엔드 서버를 재시작할까요? (약 3초 후 자동 재연결됩니다)')) return;
      try {
        await fetch('/api/system/restart-backend', { method: 'POST' });
        showToast('백엔드 서버를 재시작 중입니다. 잠시 후 자동 재연결됩니다.', 'info');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  if (btnClear) {
    btnClear.addEventListener('click', async () => {
      await fetch('/api/system/upgrade-chat', { method: 'DELETE' });
      upgradeHistory = [];
      renderUpgradeMessages();
    });
  }

  if (btnReloadNow) {
    btnReloadNow.addEventListener('click', () => {
      const base = window.location.origin + window.location.pathname;
      window.location.href = `${base}?v=${Date.now()}`;
    });
  }
})();

// ------------------------------------------------------------------
// 10. Continuous Multi-Turn Voice Command & Voice Briefing (TTS)
// ------------------------------------------------------------------
(function setupContinuousVoiceCommand() {
  const btnVoice = document.getElementById('btn-voice-cmd');
  const btnVoiceLabel = document.getElementById('btn-voice-label');
  const btnLoVoice = document.getElementById('btn-lo-voice');
  const voiceBar = document.getElementById('voice-live-bar');
  const voiceStatusLabel = document.getElementById('voice-status-label');
  const voiceChunkBadge = document.getElementById('voice-chunk-badge');
  const voiceInterim = document.getElementById('voice-interim-text');
  const btnTts = document.getElementById('btn-tts-report');

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let isVoiceListening = false;
  let accumulatedChunks = [];
  let isSpeaking = false;

  function speakBrief(text) {
    if (!('speechSynthesis' in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ko-KR';
      utter.rate = 1.05;
      utter.onend = () => {
        isSpeaking = false;
        if (btnTts) btnTts.textContent = '🔊 듣기';
      };
      isSpeaking = true;
      window.speechSynthesis.speak(utter);
    } catch { }
  }

  function toggleReportTts() {
    if (!('speechSynthesis' in window)) {
      showToast('이 브라우저는 음성 읽기를 지원하지 않습니다.', 'error');
      return;
    }
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      isSpeaking = false;
      if (btnTts) btnTts.textContent = '🔊 듣기';
      return;
    }
    const cleanText = (state.finalReportMarkdown || '')
      .replace(/```[\s\S]*?```/g, ' 코드 블록 생략. ')
      .replace(/[#>*`|_-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800);
    if (!cleanText) {
      showToast('읽어드릴 보고서 내용이 없습니다.', 'info');
      return;
    }
    if (btnTts) btnTts.textContent = '⏹ 정지';
    speakBrief(cleanText);
  }

  if (btnTts) {
    btnTts.addEventListener('click', toggleReportTts);
  }

  function updateVoiceUI() {
    if (btnVoice) {
      btnVoice.className = isVoiceListening
        ? 'px-2.5 py-2 rounded-lg text-xs font-bold bg-white text-black border border-white transition cursor-pointer shrink-0 flex items-center gap-1'
        : 'px-2.5 py-2 rounded-lg text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-600 transition cursor-pointer shrink-0 flex items-center gap-1';
    }
    if (btnVoiceLabel) {
      btnVoiceLabel.textContent = isVoiceListening ? '음성 듣는 중' : '음성 지시';
    }
    if (btnLoVoice) {
      btnLoVoice.className = isVoiceListening
        ? 'px-2.5 py-1.5 rounded-lg bg-white text-black border border-white text-xs font-bold cursor-pointer shrink-0 animate-pulse'
        : 'px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-600 text-xs cursor-pointer shrink-0';
      btnLoVoice.textContent = isVoiceListening ? '🎤 ON' : '🎤';
    }
    if (voiceBar) {
      voiceBar.classList.toggle('hidden', !isVoiceListening);
    }
    if (voiceChunkBadge) {
      voiceChunkBadge.textContent = `${accumulatedChunks.length}문장 누적`;
    }
  }

  function appendSpokenText(chunk) {
    const clean = chunk.trim();
    if (!clean) return;
    accumulatedChunks.push(clean);
    const cur = (el.ceoInstruction.value || '').trim();
    const nextVal = cur ? `${cur}\n${clean}` : clean;
    el.ceoInstruction.value = nextVal;
    if (typeof broadcastInstructionDraft === 'function') {
      broadcastInstructionDraft(nextVal);
    }
    const loInput = document.getElementById('lo-instruction-input');
    if (loInput && !document.getElementById('modal-live-office').classList.contains('hidden')) {
      loInput.value = nextVal;
      loInput.scrollTop = loInput.scrollHeight;
    }
    updateVoiceUI();
  }

  function hasNativeMacVoice() {
    return Boolean(window.pywebview && window.pywebview.api && typeof window.pywebview.api.start_native_voice === 'function');
  }

  window.__crewdeckNativeVoiceInterim = (txt) => {
    if (voiceInterim) {
      const clean = (txt || '').trim();
      voiceInterim.textContent = clean
        ? `🎙️ 인식 중: "${clean}"`
        : '말씀하시면 위에 계속 이어 붙습니다. 끝나면 "실행해"라고 말하세요.';
    }
  };
  window.__crewdeckNativeVoiceFinal = (txt) => {
    handleFinalTranscript(txt);
    if (voiceInterim) {
      voiceInterim.textContent = '말씀하시면 위에 계속 이어 붙습니다. 끝나면 "실행해"라고 말하세요.';
    }
  };
  window.__crewdeckNativeVoiceError = (msg) => {
    showToast(msg || '맥 네이티브 음성 인식 중 오류가 발생했습니다.', 'error');
    stopVoiceListening(true);
  };

  function stopVoiceListening(silent = false) {
    isVoiceListening = false;
    if (hasNativeMacVoice()) {
      try {
        window.pywebview.api.stop_native_voice();
      } catch { }
    }
    if (recognition) {
      try { recognition.onend = null; recognition.stop(); } catch { }
      recognition = null;
    }
    updateVoiceUI();
    if (!silent) showToast('음성 누적 입력을 종료했습니다.', 'info');
  }

  function handleFinalTranscript(rawText) {
    const text = (rawText || '').trim();
    if (!text) return;
    const normalized = text.replace(/[.!?~]+$/g, '').trim();

    // 1. Voice Cancel / Stop Mic
    if (/^(마이크\s*꺼|음성\s*종료|음성\s*꺼|그만\s*듣기)$/i.test(normalized)) {
      stopVoiceListening(true);
      showToast('음성 입력을 껐습니다.', 'info');
      return;
    }

    // 1.5. Voice Project Complete / Close ("프로젝트 완료", "프로젝트 종료", "작업 완료") — keep mic open until explicit off
    const completeRegex = /(?:^|\s)(프로젝트\s*완료해줘|프로젝트\s*완료해|프로젝트\s*완료|프로젝트\s*종료해줘|프로젝트\s*종료해|프로젝트\s*종료|프로젝트\s*끝내줘|프로젝트\s*끝내|프로젝트\s*끝|작업\s*완료해|작업\s*완료|작업\s*종료)$/;
    if (completeRegex.test(normalized)) {
      accumulatedChunks = [];
      updateVoiceUI();
      completeCurrentProject(true);
      return;
    }

    // 2. Voice Clear All
    if (/^(전부\s*지워|다\s*지워|전체\s*지워|내용\s*초기화|초기화해)$/i.test(normalized)) {
      accumulatedChunks = [];
      el.ceoInstruction.value = '';
      const loInput = document.getElementById('lo-instruction-input');
      if (loInput) loInput.value = '';
      if (typeof broadcastInstructionDraft === 'function') broadcastInstructionDraft('');
      updateVoiceUI();
      showToast('누적된 지시 내용을 모두 지웠습니다.', 'info');
      return;
    }

    // 3. Voice Undo Last Sentence
    if (/^(마지막\s*지워|방금\s*거\s*지워|방금\s*지워|방금\s*거\s*취소|한\s*줄\s*지워)$/i.test(normalized)) {
      accumulatedChunks.pop();
      const lines = (el.ceoInstruction.value || '').split('\n').map((l) => l.trim()).filter(Boolean);
      lines.pop();
      const nextVal = lines.join('\n');
      el.ceoInstruction.value = nextVal;
      if (typeof broadcastInstructionDraft === 'function') broadcastInstructionDraft(nextVal);
      updateVoiceUI();
      showToast('방금 말한 문장을 지웠습니다.', 'info');
      return;
    }

    // 4. Voice TTS Summary Readout
    if (/^(보고서\s*읽어줘|요약\s*읽어줘|읽어줘|내용\s*읽어줘)$/i.test(normalized)) {
      toggleReportTts();
      return;
    }

    // 5. Voice Execute Trigger ("... 실행해", "... 업무 시작", "실행") — keep mic OPEN until user turns it off!
    const execRegex = /(?:^|\s)(지금\s*실행해줘|지금\s*실행해|바로\s*실행해줘|바로\s*실행해|바로\s*진행해줘|바로\s*진행해|업무\s*시작해줘|업무\s*시작해|업무\s*시작|실행해\s*줘|실행해줘|실행해|시작해\s*줘|시작해줘|시작해|진행해\s*줘|진행해줘|진행해|실행)$/;
    if (execRegex.test(normalized)) {
      const remainder = normalized.replace(execRegex, '').trim();
      if (remainder) {
        appendSpokenText(remainder);
      }
      const finalInstruction = (el.ceoInstruction.value || '').trim();
      if (!finalInstruction) {
        showToast('실행할 지시 내용이 비어 있습니다. 먼저 내용을 말씀해 주세요.', 'error');
        return;
      }
      accumulatedChunks = [];
      updateVoiceUI();
      showToast('음성 명령 실행! 마이크는 계속 열려 있어 추가 지시가 가능합니다.', 'success');
      runProject();
      return;
    }

    // Normal sentence -> accumulate without executing yet!
    appendSpokenText(text);
  }

  function startVoiceListening(clearExisting = false) {
    const useNative = hasNativeMacVoice();
    if (!useNative && !SpeechRec) {
      showToast('현재 브라우저에서는 음성 인식을 지원하지 않습니다. (Chrome·Safari 권장)', 'error');
      return;
    }
    if (isVoiceListening) {
      stopVoiceListening();
      return;
    }

    if (clearExisting || (el.ceoInstruction && el.ceoInstruction.dataset.restoredDraft === '1')) {
      if (el.ceoInstruction) {
        el.ceoInstruction.value = '';
        el.ceoInstruction.dataset.restoredDraft = '';
      }
      const loInput = document.getElementById('lo-instruction-input');
      if (loInput) loInput.value = '';
      if (typeof broadcastInstructionDraft === 'function') broadcastInstructionDraft('');
    }

    isVoiceListening = true;
    accumulatedChunks = (el.ceoInstruction.value || '').trim() ? (el.ceoInstruction.value || '').split('\n').filter(Boolean) : [];
    updateVoiceUI();

    if (useNative) {
      window.pywebview.api.start_native_voice().then((res) => {
        if (!res || !res.ok) {
          showToast((res && res.error) || '맥 마이크 권한이 필요합니다.', 'error');
          stopVoiceListening(true);
          return;
        }
        showToast('맥 네이티브 음성 지시 시작! 여러 번 말한 뒤 "실행해"라고 말하세요.', 'info');
      }).catch((err) => {
        showToast(`음성 인식 시작 실패: ${err && err.message ? err.message : err}`, 'error');
        stopVoiceListening(true);
      });
      return;
    }

    showToast('연속 음성 지시 시작! 여러 번 말한 뒤 "실행해"라고 말하세요.', 'info');

    const spawnRec = () => {
      if (!isVoiceListening) return;
      const rec = new SpeechRec();
      rec.lang = 'ko-KR';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        let interimTxt = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const transcript = (res[0] && res[0].transcript) || '';
          if (res.isFinal) {
            handleFinalTranscript(transcript);
          } else {
            interimTxt += transcript;
          }
        }
        if (voiceInterim) {
          voiceInterim.textContent = interimTxt.trim()
            ? `🎙️ 인식 중: "${interimTxt.trim()}"`
            : '말씀하시면 위에 계속 이어 붙습니다. 끝나면 "실행해"라고 말하세요.';
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          showToast('마이크 권한이 거부되었습니다. 브라우저 설정에서 마이크를 허용해 주세요.', 'error');
          stopVoiceListening(true);
        }
      };

      // Mobile Safari/Chrome automatically stops after a pause — seamlessly restart while active!
      rec.onend = () => {
        if (isVoiceListening) {
          setTimeout(() => {
            if (isVoiceListening) spawnRec();
          }, 200);
        }
      };

      recognition = rec;
      try {
        rec.start();
      } catch {
        // ignore double-start race
      }
    };

    spawnRec();
  }

  if (btnVoice) btnVoice.addEventListener('click', () => startVoiceListening(false));
  if (btnLoVoice) btnLoVoice.addEventListener('click', () => startVoiceListening(true));
})();

(async function init() {
  if (window.__CREWDECK_WAIT_FOR_FIREBASE_AUTH) {
    window.__startCrewDeckApp = async () => {
      await Promise.all([checkHealth(), loadDepartments(), loadStaff(), loadHistoryList(), loadAutopilot()]);
      await restoreCurrentSnapshotOrLatest();
      connectWebSocket();
      if (typeof window.__openCrewDeckLiveOffice === 'function') window.__openCrewDeckLiveOffice();
    };
    return;
  }
  await Promise.all([checkHealth(), loadDepartments(), loadStaff(), loadHistoryList(), loadAutopilot()]);
  await restoreCurrentSnapshotOrLatest();
  connectWebSocket();
  if (typeof window.__openCrewDeckLiveOffice === 'function') window.__openCrewDeckLiveOffice();
})();
