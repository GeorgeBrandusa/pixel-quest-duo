import { applyStateDelta } from "/state-delta.js";

const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const logicalWidth = 960;
const logicalHeight = 540;
const emptyList = [];
const previewPlatforms = [
  { x: 168, y: 420, width: 132, height: 18 },
  { x: 356, y: 346, width: 140, height: 18 },
  { x: 548, y: 420, width: 152, height: 18 },
  { x: 744, y: 334, width: 130, height: 18 },
];
const previewPlayer = { x: 65, y: 464, color: "#ef6a4b", name: "YOU", vx: 0, id: null };
const portraitGameQuery = window.matchMedia("(max-width: 540px) and (orientation: portrait)");
const backgroundPalettes = {
  meadow: { sky: "#f6dfb1", sun: "#f1bd65", cloud: "#d8bd8c", far: "#c5c58a", near: "#a5b57c", ground: "#719768", grass: "#95b87a", detail: "#648b62" },
  forest: { sky: "#dce2b2", sun: "#e8c66d", cloud: "#c0c99a", far: "#9dae79", near: "#78976b", ground: "#557d5e", grass: "#8eaa6d", detail: "#3e684e" },
  cavern: { sky: "#66777a", sun: "#e58e61", cloud: "#8b9290", far: "#536667", near: "#435755", ground: "#534b4a", grass: "#b67a5e", detail: "#373d3d" },
  coast: { sky: "#a7d2ce", sun: "#f2c56b", cloud: "#e7e0c3", far: "#72b0a5", near: "#57958f", ground: "#417b79", grass: "#d9b879", detail: "#2e6567" },
  ruins: { sky: "#e9c79d", sun: "#f1b85c", cloud: "#cba77d", far: "#b89978", near: "#8e8067", ground: "#716451", grass: "#a18c65", detail: "#554c40" },
};
const defaultControls = {
  left: "KeyA",
  right: "KeyD",
  jump: "Space",
  attack: "KeyJ",
  interact: "KeyE",
  inventory: "KeyI",
};
const resolutionOptions = [640, 960, 1280];
const performanceMode = new URLSearchParams(location.search).get("perf") === "1";
const performanceSamples = { rtt: [], updateIntervals: [], lastUpdateAt: null, lastPingAt: 0 };

function recordPerformanceSample(samples, value, limit) {
  samples.push(value);
  if (samples.length > limit) samples.shift();
}

function summarizePerformanceSamples(samples) {
  if (samples.length === 0) return "collecting";
  const sorted = [...samples].sort((a, b) => a - b);
  const percentile = (fraction) => sorted[Math.ceil(sorted.length * fraction) - 1];
  return `p50 ${percentile(0.5).toFixed(1)} / p95 ${percentile(0.95).toFixed(1)} ms (n=${samples.length})`;
}

function updatePerformancePanel() {
  if (!performanceMode || !ui.performancePanel) return;
  ui.performancePanel.textContent = [
    "PERFORMANCE BASELINE",
    `RTT: ${summarizePerformanceSamples(performanceSamples.rtt)}`,
    `State interval: ${summarizePerformanceSamples(performanceSamples.updateIntervals)}`,
  ].join("\n");
}

function loadPreferences() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem("pixel-quest-settings") ?? "null");
  } catch (error) {
    console.warn("Could not read saved game settings.", error);
    return { controls: { ...defaultControls }, resolution: 960, soundVolume: 70 };
  }

  const controls = { ...defaultControls };
  const candidateControls = saved?.controls;
  if (candidateControls && typeof candidateControls === "object") {
    for (const action of Object.keys(defaultControls)) {
      const code = candidateControls[action];
      if (typeof code === "string" && code.length <= 32) controls[action] = code;
    }
  }
  const usedCodes = Object.values(controls);
  if (new Set(usedCodes).size !== usedCodes.length) Object.assign(controls, defaultControls);
  return {
    controls,
    resolution: resolutionOptions.includes(saved?.resolution) ? saved.resolution : 960,
    soundVolume: Number.isFinite(saved?.soundVolume) ? Math.max(0, Math.min(100, saved.soundVolume)) : 70,
  };
}

const preferences = loadPreferences();
const ui = {
  performancePanel: document.querySelector("#perf-overlay"),
  status: document.querySelector("#connection-status"),
  connectionLabel: document.querySelector("#connection-label"),
  screens: {
    home: document.querySelector("#screen-home"),
    settings: document.querySelector("#screen-settings"),
    lobby: document.querySelector("#screen-lobby"),
    loading: document.querySelector("#screen-loading"),
    game: document.querySelector("#screen-game"),
  },
  canvasHosts: {
    home: document.querySelector("#home-art-frame"),
    settings: document.querySelector("#settings-art-frame"),
    lobby: document.querySelector("#lobby-art-frame"),
    loading: document.querySelector("#loading-art-frame"),
    game: document.querySelector("#game-frame"),
  },
  name: document.querySelector("#player-name"),
  difficulty: document.querySelector("#run-difficulty"),
  codeInput: document.querySelector("#room-code"),
  message: document.querySelector("#form-message"),
  create: document.querySelector("#create-room"),
  join: document.querySelector("#join-room"),
  activeCode: document.querySelector("#active-room-code"),
  copy: document.querySelector("#copy-code"),
  count: document.querySelector("#crew-count"),
  lobbyDifficulty: document.querySelector("#lobby-difficulty"),
  lobbyDifficultyDetail: document.querySelector("#lobby-difficulty-detail"),
  lobbyModeName: document.querySelector("#lobby-mode-name"),
  lobbyModeDescription: document.querySelector("#lobby-mode-description"),
  questModeControl: document.querySelector("#quest-mode-control"),
  questMode: document.querySelector("#quest-mode"),
  players: document.querySelector("#player-list"),
  start: document.querySelector("#start-quest"),
  hostNote: document.querySelector("#host-note"),
  leave: document.querySelector("#leave-room"),
  overlay: document.querySelector("#game-overlay"),
  overlayTitle: document.querySelector("#overlay-title"),
  overlayCopy: document.querySelector("#overlay-copy"),
  finishHome: document.querySelector("#finish-home"),
  gameCode: document.querySelector("#game-room-code"),
  gameCount: document.querySelector("#game-player-count"),
  gameDifficulty: document.querySelector("#game-difficulty"),
  levelIndex: document.querySelector("#game-level-index"),
  levelName: document.querySelector("#game-level-name"),
  objective: document.querySelector("#objective-label"),
  loadingLevelIndex: document.querySelector("#loading-level-index"),
  loadingLevelName: document.querySelector("#loading-level-name"),
  loadingTitle: document.querySelector("#loading-title"),
  loadingCopy: document.querySelector("#loading-copy"),
  loadingBoss: document.querySelector("#loading-boss"),
  cinematicSkip: document.querySelector("#skip-cinematic"),
  gear: document.querySelector("#gear-summary"),
  health: document.querySelector("#game-health"),
  healthFill: document.querySelector("#health-fill"),
  lives: document.querySelector("#game-lives"),
  interactPrompt: document.querySelector("#interact-prompt"),
  interactLabel: document.querySelector("#interact-label"),
  loadingCode: document.querySelector("#loading-room-code"),
  pause: document.querySelector("#pause-game"),
  pauseOverlay: document.querySelector("#pause-overlay"),
  resume: document.querySelector("#resume-game"),
  exit: document.querySelector("#exit-game"),
  openInventory: document.querySelector("#open-inventory"),
  inventoryOverlay: document.querySelector("#inventory-overlay"),
  closeInventory: document.querySelector("#close-inventory"),
  inventoryItems: document.querySelector("#inventory-items"),
  inventoryCount: document.querySelector("#inventory-item-count"),
  inventoryMessage: document.querySelector("#inventory-message"),
  tradePlayerList: document.querySelector("#trade-player-list"),
  incomingTrade: document.querySelector("#incoming-trade"),
  incomingTradeCopy: document.querySelector("#incoming-trade-copy"),
  acceptTrade: document.querySelector("#accept-trade"),
  declineTrade: document.querySelector("#decline-trade"),
  activeTrade: document.querySelector("#active-trade"),
  tradeItemSelect: document.querySelector("#trade-item-select"),
  setTradeOffer: document.querySelector("#set-trade-offer"),
  yourOffer: document.querySelector("#your-offer"),
  theirOffer: document.querySelector("#their-offer"),
  otherOfferLabel: document.querySelector("#other-offer-label"),
  yourLockStatus: document.querySelector("#your-lock-status"),
  theirLockStatus: document.querySelector("#their-lock-status"),
  lockTrade: document.querySelector("#lock-trade"),
  cancelTrade: document.querySelector("#cancel-trade"),
  openSettings: document.querySelector("#open-settings"),
  settingsBack: document.querySelector("#settings-back"),
  pauseSettings: document.querySelector("#pause-settings"),
  resetControls: document.querySelector("#reset-controls"),
  settingsFeedback: document.querySelector("#settings-feedback"),
  resolutionSetting: document.querySelector("#resolution-setting"),
  soundSetting: document.querySelector("#sound-setting"),
  soundValue: document.querySelector("#sound-value"),
  testSound: document.querySelector("#test-sound"),
  emoteFeedback: document.querySelector("#emote-feedback"),
  storyDialogue: document.querySelector("#story-dialogue"),
  storySpeaker: document.querySelector("#story-speaker"),
  storyLine: document.querySelector("#story-line"),
  radarPlayer: document.querySelector("#radar-player"),
  radarTarget: document.querySelector("#radar-target"),
  radarCopy: document.querySelector("#radar-copy"),
};
if (ui.performancePanel) ui.performancePanel.hidden = !performanceMode;
updatePerformancePanel();

function loadSession() {
  try {
    const saved = JSON.parse(sessionStorage.getItem("pixel-quest-session") ?? "null");
    return typeof saved?.token === "string" && typeof saved?.code === "string" ? saved : null;
  } catch (error) {
    console.warn("Could not read the saved game session.", error);
    return null;
  }
}

function clearSavedSession() {
  try {
    sessionStorage.removeItem("pixel-quest-session");
  } catch (error) {
    console.warn("Could not clear the saved game session.", error);
  }
}

const savedSession = loadSession();
const state = {
  socket: null,
  id: null,
  room: null,
  syncRequested: false,
  snapshots: [],
  sessionToken: savedSession?.token ?? null,
  sessionCode: savedSession?.code ?? null,
  connectionMode: null,
  reconnectTimer: null,
  reconnectDeadline: null,
  reconnectAttempt: 0,
  keys: { left: false, right: false, jump: false, attack: false, interact: false },
  pressedCodes: new Set(),
  mouseAttack: false,
  touch: { left: false, right: false, jump: false, attack: false, interact: false },
  joined: false,
  leaving: false,
  screen: "home",
  paused: false,
  levelIndex: null,
  inventoryOpen: false,
  inventorySignature: null,
  lobbyPlayersSignature: null,
  tradeInvite: null,
  trade: null,
  tradeMessage: null,
  preferences,
  settingsReturnScreen: "home",
  settingsReturnPaused: false,
  bindingAction: null,
  audioContext: null,
  quickEmotes: new Map(),
  storyBeatId: null,
  endingCinematicKey: null,
  effects: [],
  shakeUntil: 0,
  shakeMagnitude: 0,
  lastFrameTime: null,
  animationFrameId: null,
  renderRoom: null,
  interpolatedPlayers: { actors: new Map(), items: [] },
  interpolatedEnemies: { actors: new Map(), items: [] },
};

let loadingTimer = null;
let mouseAttackReleaseTimer = null;
let emoteCooldownTimer = null;
let copyFeedbackTimer = null;
let lastInputSentAt = 0;
let lastSentInput = null;
const quickEmoteTimers = new Map();
const backgroundCache = new Map();
const emptyActorMap = new Map();
const cameraLayout = { visibleWorldWidth: logicalWidth };

function setText(element, value) {
  const text = String(value);
  if (element.textContent !== text) element.textContent = text;
}

function showScreen(name) {
  state.screen = name;
  for (const [screenName, element] of Object.entries(ui.screens)) {
    const active = screenName === name;
    element.hidden = !active;
    element.classList.toggle("is-active", active);
  }
  if (ui.canvasHosts[name]) ui.canvasHosts[name].append(canvas);
  document.body.classList.toggle("game-open", name === "game");
  refreshGameCameraLayout();
}

function savePreferences() {
  try {
    localStorage.setItem("pixel-quest-settings", JSON.stringify(state.preferences));
  } catch (error) {
    console.warn("Could not save game settings.", error);
    ui.settingsFeedback.textContent = "Settings could not be saved in this browser.";
  }
}

function formatKey(code) {
  if (code === "Space") return "SPACE";
  if (code.startsWith("Key")) return code.slice(3).toUpperCase();
  if (code.startsWith("Digit")) return code.slice(5);
  if (code === "ArrowLeft") return "←";
  if (code === "ArrowRight") return "→";
  if (code === "ArrowUp") return "↑";
  if (code === "ArrowDown") return "↓";
  if (code.startsWith("Numpad")) return `NUM ${code.slice(6)}`;
  return code.toUpperCase();
}

function renderSettings() {
  for (const button of document.querySelectorAll("[data-bind]")) {
    const action = button.dataset.bind;
    button.textContent = state.bindingAction === action ? "PRESS KEY…" : formatKey(state.preferences.controls[action]);
    button.setAttribute("aria-label", `Change ${action} key, currently ${formatKey(state.preferences.controls[action])}`);
  }
  ui.resolutionSetting.value = String(state.preferences.resolution);
  ui.soundSetting.value = String(state.preferences.soundVolume);
  ui.soundValue.textContent = `${state.preferences.soundVolume}%`;
  for (const label of document.querySelectorAll("[data-control-label]")) {
    label.textContent = formatKey(state.preferences.controls[label.dataset.controlLabel]);
  }
}

function clearGameplayInput() {
  clearTimeout(mouseAttackReleaseTimer);
  mouseAttackReleaseTimer = null;
  state.keys = { left: false, right: false, jump: false, attack: false, interact: false };
  state.pressedCodes.clear();
  state.mouseAttack = false;
  state.touch = { left: false, right: false, jump: false, attack: false, interact: false };
  sendInput();
}

function openSettings() {
  if (state.screen === "settings") return;
  state.settingsReturnScreen = state.screen;
  state.settingsReturnPaused = state.paused;
  if (state.screen === "game") {
    state.paused = true;
    clearGameplayInput();
  }
  state.bindingAction = null;
  ui.settingsFeedback.textContent = "";
  renderSettings();
  showScreen("settings");
}

function closeSettings() {
  state.bindingAction = null;
  state.paused = state.settingsReturnPaused;
  showScreen(state.settingsReturnScreen);
  if (state.settingsReturnScreen === "game") ui.pauseOverlay.hidden = !state.paused;
}

function refreshKeyboardInputs() {
  for (const action of ["left", "right", "jump", "interact"]) {
    state.keys[action] = state.pressedCodes.has(state.preferences.controls[action]);
  }
  state.keys.attack = state.pressedCodes.has(state.preferences.controls.attack) || state.mouseAttack;
  sendInput();
}

function playSound(kind = "tap") {
  if (state.preferences.soundVolume <= 0 || !window.AudioContext) return;
  if (!state.audioContext) state.audioContext = new AudioContext();
  const audio = state.audioContext;
  const playTone = () => {
    const now = audio.currentTime;
    const settings = kind === "hit" ? { frequency: 150, duration: 0.15, type: "sawtooth" }
      : kind === "pickup" ? { frequency: 720, duration: 0.19, type: "sine" }
        : kind === "attack" ? { frequency: 310, duration: 0.08, type: "square" }
          : { frequency: 480, duration: 0.12, type: "sine" };
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    oscillator.type = settings.type;
    oscillator.frequency.setValueAtTime(settings.frequency, now);
    volume.gain.setValueAtTime(state.preferences.soundVolume / 100 * 0.12, now);
    volume.gain.exponentialRampToValueAtTime(0.001, now + settings.duration);
    oscillator.connect(volume);
    volume.connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + settings.duration);
  };
  if (audio.state === "suspended") {
    audio.resume().then(playTone).catch((error) => console.warn("Could not start game audio.", error));
  } else {
    playTone();
  }
}

function setConnection(label, kind = "") {
  ui.connectionLabel.textContent = label;
  ui.status.className = `connection-status ${kind}`;
}

function setMessage(message) {
  ui.message.textContent = message;
}

function triggerImpact(x, y, kind) {
  const settings = kind === "boss"
    ? { count: 28, speed: 170, life: 0.8, shake: 9, duration: 460, colors: ["#f3c45d", "#ef6a4b", "#fff4d8"] }
    : kind === "chest"
      ? { count: 14, speed: 105, life: 0.55, shake: 2, duration: 120, colors: ["#f3c45d", "#fff4d8", "#95b87a"] }
      : { count: 10, speed: 90, life: 0.42, shake: 4, duration: 180, colors: ["#ef6a4b", "#fff4d8", "#f3c45d"] };
  for (let index = 0; index < settings.count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = settings.speed * (0.35 + Math.random() * 0.65);
    state.effects.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - settings.speed * 0.25,
      life: settings.life * (0.65 + Math.random() * 0.35),
      maxLife: settings.life,
      size: 2 + Math.floor(Math.random() * 3),
      color: settings.colors[index % settings.colors.length],
    });
  }
  state.shakeMagnitude = Math.max(state.shakeMagnitude, settings.shake);
  state.shakeUntil = Math.max(state.shakeUntil, performance.now() + settings.duration);
}

function detectRoomImpacts(previousSnapshot, current) {
  for (const player of current.players) {
    const oldPlayer = previousSnapshot.playersById.get(player.id);
    if (oldPlayer && player.health < oldPlayer.health) triggerImpact(player.x + 14, player.y + 18, "hit");
  }
  for (const chest of current.chests) {
    const oldChest = previousSnapshot.chestsByPosition.get(`${chest.x}:${chest.y}`);
    if (chest.opened && oldChest && !oldChest.opened) triggerImpact(chest.x, chest.y - 12, "chest");
  }
  for (const enemy of current.enemies) {
    if (!enemy.boss || enemy.health > 0) continue;
    const oldEnemy = previousSnapshot.enemiesById.get(enemy.id);
    if (oldEnemy?.health > 0) triggerImpact(enemy.x, enemy.y + 16, "boss");
  }
}

function send(payload) {
  if (state.socket?.readyState === WebSocket.OPEN) state.socket.send(JSON.stringify(payload));
}

function sendInput(force = false) {
  if (!state.room?.started || state.room.completed || state.socket?.readyState !== WebSocket.OPEN) return;
  const input = {
    left: !state.paused && !state.inventoryOpen && (state.keys.left || state.touch.left),
    right: !state.paused && !state.inventoryOpen && (state.keys.right || state.touch.right),
    jump: !state.paused && !state.inventoryOpen && (state.keys.jump || state.touch.jump),
    attack: !state.paused && !state.inventoryOpen && (state.keys.attack || state.touch.attack),
    interact: !state.paused && !state.inventoryOpen && (state.keys.interact || state.touch.interact),
  };
  const changed = !lastSentInput
    || input.left !== lastSentInput.left
    || input.right !== lastSentInput.right
    || input.jump !== lastSentInput.jump
    || input.attack !== lastSentInput.attack
    || input.interact !== lastSentInput.interact;
  const now = performance.now();
  if (!force && !changed && now - lastInputSentAt < 1000) return;
  send({ type: "input", ...input });
  lastSentInput = input;
  lastInputSentAt = now;
}

function expireSession(message) {
  clearTimeout(state.reconnectTimer);
  state.reconnectTimer = null;
  state.reconnectDeadline = null;
  state.reconnectAttempt = 0;
  state.sessionToken = null;
  state.sessionCode = null;
  state.joined = false;
  clearSavedSession();
  resetRoom();
  setConnection("Session expired", "error");
  setMessage(message);
}

function scheduleReconnect() {
  if ((!state.joined && state.connectionMode !== "resume") || !state.sessionToken || state.reconnectTimer) return;
  if (state.reconnectDeadline === null) state.reconnectDeadline = Date.now() + 45000;
  const remaining = state.reconnectDeadline - Date.now();
  if (remaining <= 0) {
    expireSession("Your room could not be restored. Create or join a room to continue.");
    return;
  }
  const delays = [500, 1000, 2000, 4000, 5000];
  const delay = Math.min(delays[Math.min(state.reconnectAttempt, delays.length - 1)], remaining);
  state.reconnectAttempt += 1;
  setConnection("Reconnecting…", "error");
  setMessage("Connection lost. Rejoining your room…");
  if (state.room?.started) ui.objective.textContent = "Connection lost · reconnecting to your room…";
  state.reconnectTimer = setTimeout(() => {
    state.reconnectTimer = null;
    connect({ type: "resume", code: state.sessionCode, token: state.sessionToken });
  }, delay);
}

function connect(payload) {
  if (state.socket && state.socket.readyState <= WebSocket.OPEN) return;
  const isResume = payload.type === "resume";
  state.connectionMode = isResume ? "resume" : "new";
  setMessage(isResume ? "Reconnecting to your room…" : "Waking up the game server… Free-tier servers may take a little while.");
  ui.create.disabled = true;
  ui.join.disabled = true;
  setConnection(isResume ? "Reconnecting…" : "Waking server…");
  state.leaving = false;
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(`${protocol}//${location.host}`);
  state.socket = socket;
  socket.addEventListener("open", () => {
    if (state.connectionMode === "resume") setConnection("Restoring room…");
    else setConnection("Joining room…");
    socket.send(JSON.stringify({ ...payload, name: ui.name.value.trim() || "Adventurer" }));
  });
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.type === "joined") {
      const wasJoined = state.joined;
      state.joined = true;
      performanceSamples.lastUpdateAt = null;
      if (state.room?.started) {
        lastSentInput = null;
        sendInput(true);
      }
      state.id = message.id;
      state.sessionToken = message.sessionToken;
      state.sessionCode = message.code;
      state.syncRequested = false;
      state.connectionMode = null;
      state.reconnectAttempt = 0;
      state.reconnectDeadline = null;
      clearTimeout(state.reconnectTimer);
      state.reconnectTimer = null;
      try {
        sessionStorage.setItem("pixel-quest-session", JSON.stringify({ token: message.sessionToken, code: message.code }));
      } catch (error) {
        console.warn("Could not save the game session.", error);
      }
      if (!wasJoined) showScreen("lobby");
      ui.activeCode.textContent = message.code;
      ui.loadingCode.textContent = message.code;
      setConnection("Connected", "connected");
      setMessage("");
    } else if (message.type === "perf-pong") {
      if (performanceMode && Number.isFinite(message.sentAt)) {
        recordPerformanceSample(performanceSamples.rtt, performance.now() - message.sentAt, 60);
        updatePerformancePanel();
      }
    } else if (message.type === "emote") {
      state.quickEmotes.set(message.playerId, { text: message.text, expiresAt: Date.now() + 2600 });
    } else if (message.type === "state" || message.type === "state-delta") {
      const roomMessage = message.type === "state"
        ? message
        : applyStateDelta(state.room, message);
      if (!roomMessage) {
        if (!state.syncRequested && socket.readyState === WebSocket.OPEN) {
          state.syncRequested = true;
          socket.send(JSON.stringify({ type: "state-sync" }));
        }
        return;
      }
      if (performanceMode) {
        const now = performance.now();
        if (performanceSamples.lastUpdateAt !== null) {
          recordPerformanceSample(performanceSamples.updateIntervals, now - performanceSamples.lastUpdateAt, 120);
        }
        performanceSamples.lastUpdateAt = now;
        updatePerformancePanel();
      }
      if (message.type === "state") state.syncRequested = false;
      const shouldSyncInput = roomMessage.started && !state.room?.started;
      const previousSnapshot = state.snapshots.at(-1);
      if (previousSnapshot && previousSnapshot.room.levelIndex === roomMessage.levelIndex) {
        detectRoomImpacts(previousSnapshot, roomMessage);
        const previousPlayer = previousSnapshot.room.players.find((player) => player.id === state.id);
        const currentPlayer = roomMessage.players.find((player) => player.id === state.id);
        if (previousPlayer && currentPlayer && currentPlayer.health < previousPlayer.health) playSound("hit");
        if (roomMessage.lootNotice && roomMessage.lootNotice !== previousSnapshot.room.lootNotice) playSound("pickup");
      }
      if (!previousSnapshot || previousSnapshot.room.levelIndex !== roomMessage.levelIndex) {
        state.snapshots = [];
        state.interpolatedPlayers.actors.clear();
        state.interpolatedPlayers.items.length = 0;
        state.interpolatedEnemies.actors.clear();
        state.interpolatedEnemies.items.length = 0;
      }
      state.snapshots.push({
        time: performance.now(),
        room: roomMessage,
        playersById: new Map(roomMessage.players.map((player) => [player.id, player])),
        enemiesById: new Map(roomMessage.enemies.map((enemy) => [enemy.id, enemy])),
        chestsByPosition: new Map(roomMessage.chests.map((chest) => [`${chest.x}:${chest.y}`, chest])),
      });
      if (state.snapshots.length > 6) state.snapshots.shift();
      state.room = roomMessage;
      if (shouldSyncInput) {
        lastSentInput = null;
        sendInput(true);
      }
      renderRoom(roomMessage);
      if (state.inventoryOpen) renderInventory();
    } else if (message.type === "trade-invite") {
      state.tradeInvite = message;
      state.tradeMessage = `${message.fromName} wants to trade with you.`;
      openInventory();
      renderInventory(true);
    } else if (message.type === "trade-state") {
      state.trade = message;
      state.tradeInvite = null;
      state.tradeMessage = null;
      openInventory();
      renderInventory(true);
    } else if (message.type === "trade-result") {
      state.trade = null;
      state.tradeInvite = null;
      state.tradeMessage = message.message;
      renderInventory(true);
    } else if (message.type === "error") {
      if (message.scope === "emote") {
        ui.emoteFeedback.textContent = message.message;
        clearTimeout(emoteCooldownTimer);
        emoteCooldownTimer = setTimeout(() => { ui.emoteFeedback.textContent = ""; }, 1800);
        return;
      }
      if (message.scope === "resume-pending") {
        socket.close();
        return;
      }
      if (state.connectionMode === "resume") {
        socket.close();
        expireSession("Your room could not be restored. Create or join a room to continue.");
        return;
      }
      setMessage(message.message);
      if (!state.joined) {
        ui.create.disabled = false;
        ui.join.disabled = false;
        setConnection("Not connected");
        socket.close();
      }
    }
  });
  socket.addEventListener("error", () => {
    if (!state.joined && state.connectionMode !== "resume") setMessage("Couldn't reach the game server. Try again.");
    setConnection("Connection trouble", "error");
    ui.create.disabled = false;
    ui.join.disabled = false;
  });
  socket.addEventListener("close", () => {
    if (state.socket !== socket) return;
    if (state.leaving) return;
    if (state.joined || state.connectionMode === "resume") {
      clearGameplayInput();
      lastSentInput = null;
      lastInputSentAt = 0;
      state.socket = null;
      scheduleReconnect();
    } else {
      ui.create.disabled = false;
      ui.join.disabled = false;
      setConnection("Not connected");
      return;
    }
  });
}

function renderRoom(room) {
  const levelChanged = state.levelIndex !== null && state.levelIndex !== room.levelIndex;
  state.levelIndex = room.levelIndex;
  if (!["lobby", "game", "loading"].includes(state.screen)) return;
  setText(ui.activeCode, room.code);
  setText(ui.count, `${room.players.length} / 4`);
  setText(ui.gameCode, room.code);
  setText(ui.gameCount, `${room.players.length} / 4 PLAYERS`);
  setText(ui.gameDifficulty, room.difficulty.name);
  const playerLabel = room.players.length === 1 ? "player" : "players";
  setText(ui.lobbyDifficulty, room.difficulty.name);
  setText(ui.lobbyDifficultyDetail, `${room.players.length} ${playerLabel} · ${room.chests.length} chest${room.chests.length === 1 ? "" : "s"} · ${room.enemyCount} monster${room.enemyCount === 1 ? "" : "s"}`);
  const isStoryMode = room.mode === "story";
  setText(ui.lobbyModeName, isStoryMode ? "STORY CAMPAIGN" : "ENDLESS RUN");
  setText(ui.lobbyModeDescription, isStoryMode
    ? `${room.levelCount} chapters · a shared adventure`
    : `${room.levelCount} levels · survive as long as you can`);
  ui.questMode.value = room.mode;
  setText(ui.loadingCode, room.code);
  setText(ui.levelIndex, room.chapter
    ? `CH ${String(room.chapter.number).padStart(2, "0")} / ${room.chapter.count}`
    : `LVL ${String(room.levelIndex + 1).padStart(2, "0")} / ${room.levelCount}`);
  setText(ui.levelName, room.levelName);
  if (!(room.completed && isStoryMode)) {
    setText(ui.loadingLevelIndex, room.chapter
      ? `CHAPTER ${room.chapter.number} / ${room.chapter.count}`
      : `WORLD ${String(room.levelIndex + 1).padStart(2, "0")} / ${room.levelCount}`);
    setText(ui.loadingLevelName, room.levelName);
    setText(ui.loadingTitle, room.chapter?.title ?? "Opening the trail");
    setText(ui.loadingCopy, room.chapter?.intro ?? "Gathering your crew at the ridge.");
    ui.loadingBoss.hidden = !room.chapter;
    setText(ui.loadingBoss, room.chapter ? `GUARDIAN · ${room.chapter.bossName.toUpperCase()}` : "");
  }
  if (room.storyBeat) {
    if (state.storyBeatId !== room.storyBeat.id) {
      state.storyBeatId = room.storyBeat.id;
      ui.storySpeaker.textContent = room.storyBeat.speaker;
      ui.storyLine.textContent = room.storyBeat.text;
      ui.storyDialogue.classList.remove("is-visible");
      void ui.storyDialogue.offsetWidth;
      ui.storyDialogue.classList.add("is-visible");
    }
    ui.storyDialogue.hidden = false;
  } else {
    state.storyBeatId = null;
    ui.storyDialogue.hidden = true;
    ui.storyDialogue.classList.remove("is-visible");
  }
  if (state.screen === "lobby") {
    const lobbyPlayersSignature = `${room.players.map((player) => [
      player.id, player.name, player.color, player.atDoor, player.connected,
    ].join(":")).join("|")}|${room.hostId}`;
    if (lobbyPlayersSignature !== state.lobbyPlayersSignature) {
      state.lobbyPlayersSignature = lobbyPlayersSignature;
      const playerRows = document.createDocumentFragment();
      for (const player of room.players) {
        const row = document.createElement("li");
        row.className = "player-row";
        const swatch = document.createElement("span");
        swatch.className = "player-swatch";
        swatch.style.backgroundColor = player.color;
        const name = document.createElement("span");
        name.textContent = player.name + (player.atDoor ? "  ✓" : !player.connected ? "  · RECONNECTING" : "");
        const role = document.createElement("span");
        role.className = "player-role";
        role.textContent = player.id === room.hostId ? "HOST" : "PLAYER";
        row.append(swatch, name, role);
        playerRows.append(row);
      }
      if (room.players.length < 4) {
        const waiting = document.createElement("li");
        waiting.className = "player-waiting";
        waiting.textContent = "Waiting for adventurers…";
        playerRows.append(waiting);
      }
      ui.players.replaceChildren(playerRows);
    }
  }

  const isHost = state.id === room.hostId;
  ui.questModeControl.hidden = !isHost || room.started;
  ui.questMode.disabled = !isHost || room.started;
  ui.start.hidden = room.started || !isHost;
  ui.hostNote.hidden = room.started;
  ui.start.querySelector("span").textContent = isStoryMode ? "Begin the story" : "Start endless run";
  ui.hostNote.textContent = isHost
    ? "Choose a mode, then share your code to invite up to 3 friends."
    : "The host will start the quest when the crew is ready.";
  const me = room.players.find((player) => player.id === state.id);
  const radarPlayerX = me?.x ?? 0;
  const nextKey = room.keys?.find((key) => !key.collected);
  const radarTargetX = room.keyCollected ? room.doorX : nextKey?.x ?? room.keyX;
  const radarArrow = radarTargetX > radarPlayerX + 18 ? "→" : radarTargetX < radarPlayerX - 18 ? "←" : "•";
  const radarPlayerPosition = `${Math.max(0, Math.min(100, radarPlayerX / room.worldWidth * 100))}%`;
  const radarTargetPosition = `${Math.max(0, Math.min(100, radarTargetX / room.worldWidth * 100))}%`;
  if (ui.radarPlayer.style.left !== radarPlayerPosition) ui.radarPlayer.style.left = radarPlayerPosition;
  if (ui.radarTarget.style.left !== radarTargetPosition) ui.radarTarget.style.left = radarTargetPosition;
  setText(ui.radarCopy, `${room.keyCollected ? "DOOR" : "KEY"} ${radarArrow}`);
  const aliveEnemies = room.enemies.reduce((count, enemy) => count + Number(enemy.health > 0), 0);
  const remainingKeys = room.keys?.reduce((count, key) => count + Number(!key.collected), 0) ?? 0;
  const health = Math.max(0, Math.min(3, me?.health ?? 3));
  const filledHearts = Math.ceil(health);
  setText(ui.health, `${"♥ ".repeat(filledHearts).trim()}${health < 3 ? `  ${"♡ ".repeat(3 - filledHearts).trim()}` : ""}`);
  ui.health.setAttribute("aria-label", `${health.toFixed(1)} of 3 health`);
  ui.healthFill.style.width = `${health / 3 * 100}%`;
  ui.healthFill.parentElement.setAttribute("aria-valuenow", health.toFixed(1));
  const nextCheckpoint = room.nextCheckpointLevel === null
    ? "END"
    : String(room.nextCheckpointLevel).padStart(2, "0");
  setText(ui.lives, `LIVES ${me?.lives ?? 3} · CP ${String(room.checkpointLevel).padStart(2, "0")} · NEXT ${nextCheckpoint}`);
  const items = me?.inventory?.items ?? [];
  const weapon = items.find((item) => item.type === "weapon" && item.equipped);
  const armorParts = items.filter((item) => item.type === "armor" && item.equipped).map((item) => item.name);
  const armorLabel = armorParts.length ? armorParts.join(" · ").toUpperCase() : "NO ARMOR";
  const mobilityUpgrade = items.some((item) => item.type === "ability" && item.ability === "double-jump");
  setText(ui.gear, `${(weapon?.name ?? "NO WEAPON").toUpperCase()} · DMG ${weapon?.damage ?? 0} · ${armorLabel}${mobilityUpgrade ? " · DOUBLE JUMP" : ""}`);
  const isNear = (object) => Boolean(me && object
    && Math.abs(me.x + 14 - object.x) < 70
    && Math.abs(me.y + 18 - object.y) < 60);
  const nearbyDowned = room.players.find((player) => player.id !== state.id && player.lives <= 0 && isNear(player));
  const nearbySwitch = !room.switchesSolved && (room.switches ?? []).find(isNear);
  if (me?.lives === 0) {
    setText(ui.objective, `DOWN · REVIVE ${Math.floor((me.reviveProgress ?? 0) / 3 * 100)}%`);
  } else if (nearbyDowned) {
    setText(ui.objective, `Hold E to revive ${nearbyDowned.name} · ${Math.floor((nearbyDowned.reviveProgress ?? 0) / 3 * 100)}%`);
  } else if (nearbySwitch) {
    setText(ui.objective, "Two players: hold E on both switches at once.");
  } else if (!room.switchesSolved && room.switches?.length) {
    setText(ui.objective, "Find a teammate and activate both switches together.");
  } else if (remainingKeys > 1 && room.keyAvailable) {
    setText(ui.objective, `Find both keys · ${remainingKeys} remain`);
  } else if (room.lootNotice) {
    setText(ui.objective, room.lootNotice.startsWith("CHECKPOINT")
      || room.lootNotice.startsWith("Back to checkpoint")
      ? room.lootNotice
      : `Found ${room.lootNotice}!`);
  } else if (room.completed) {
    setText(ui.objective, "The whole crew made it through!");
  } else if (room.keyCollected) {
    setText(ui.objective, "Key found. Gather the living crew at the door.");
  } else if (room.bossLoot) {
    setText(ui.objective, "Boss loot dropped. Claim it to reveal the key.");
  } else if (room.keyAvailable) {
    setText(ui.objective, "The key is revealed. Find it, then reach the door.");
  } else if (room.chapter && aliveEnemies > 0) {
    setText(ui.objective, `${room.chapter.objective} · ${aliveEnemies} left`);
  } else {
    setText(ui.objective, `Defeat the monsters to find the key · ${aliveEnemies} left`);
  }
  const nearbyChest = room.chests.find((chest) => !chest.opened && isNear(chest));
  const nearbyBossLoot = !nearbyChest && isNear(room.bossLoot);
  ui.interactPrompt.hidden = !room.started || (!nearbyChest && !nearbyBossLoot && !nearbyDowned && !nearbySwitch);
  setText(ui.interactLabel, nearbyDowned ? `REVIVE ${nearbyDowned.name} · HOLD 3S`
    : nearbySwitch ? "HOLD WITH A TEAMMATE"
      : nearbyChest ? "OPEN CHEST" : "CLAIM BOSS LOOT");
  ui.overlay.hidden = !room.started || (!room.completed && !me?.atDoor);
  ui.finishHome.hidden = !room.completed;
  ui.pause.disabled = !room.started || room.completed;
  if (room.completed) {
    ui.overlayTitle.textContent = isStoryMode ? "The far trail is open!" : "The crew made it!";
    ui.overlayCopy.textContent = isStoryMode
      ? room.campaignEnding ?? "The Unbound Crown is gone, and the Clover Ward shines freely once more."
      : `All ${room.levelCount} trails crossed. One excellent team.`;
    if (isStoryMode) {
      const endingKey = `${room.code}:${room.levelIndex}`;
      if (state.endingCinematicKey !== endingKey) beginEndingCinematic(room);
    }
  } else if (me?.atDoor) {
    ui.overlayTitle.textContent = "Door unlocked!";
    ui.overlayCopy.textContent = "Waiting for the rest of the crew.";
  }
  if (room.started && (levelChanged || (state.screen !== "game" && state.screen !== "loading" && state.screen !== "settings"))) {
    state.paused = false;
    beginLoading();
  }
}

function openInventory() {
  state.inventoryOpen = true;
  clearGameplayInput();
  state.inventorySignature = null;
  ui.inventoryOverlay.hidden = false;
  renderInventory(true);
}

function closeInventory() {
  state.inventoryOpen = false;
  ui.inventoryOverlay.hidden = true;
  state.inventorySignature = null;
}

function renderInventory(force = false) {
  if (!state.inventoryOpen || !state.room) return;
  const me = state.room.players.find((player) => player.id === state.id);
  if (!me) return;
  const signature = JSON.stringify({
    items: me.inventory.items,
    players: state.room.players.map((player) => ({ id: player.id, name: player.name })),
    trade: state.trade,
    invite: state.tradeInvite,
    message: state.tradeMessage,
  });
  if (!force && signature === state.inventorySignature) return;
  state.inventorySignature = signature;
  ui.inventoryMessage.textContent = state.tradeMessage || "Equip your finds or trade with a nearby player.";
  ui.inventoryCount.textContent = `${me.inventory.items.length} ITEM${me.inventory.items.length === 1 ? "" : "S"}`;
  ui.inventoryItems.replaceChildren();
  ui.tradeItemSelect.replaceChildren();
  const noOffer = document.createElement("option");
  noOffer.value = "";
  noOffer.textContent = "No item";
  ui.tradeItemSelect.append(noOffer);

  for (const item of me.inventory.items) {
    const row = document.createElement("li");
    row.className = `inventory-item rarity-${item.rarity ?? "common"}`;
    row.dataset.role = item.role ?? "";
    const info = document.createElement("span");
    info.className = "inventory-item-info";
    const name = document.createElement("strong");
    name.textContent = item.name;
    const detail = document.createElement("span");
    const itemDetail = item.type === "weapon" ? `WEAPON · ${item.damage} DAMAGE`
      : item.type === "armor" ? `ARMOR · ${item.armor} DEFENSE`
        : "UPGRADE · DOUBLE JUMP";
    detail.textContent = `${itemDetail} · ${(item.rarity ?? "common").toUpperCase()}${item.role ? ` · ${item.role.toUpperCase()}` : ""}`;
    info.append(name, detail);
    const equipped = document.createElement("span");
    equipped.className = "inventory-item-state";
    equipped.textContent = item.type === "ability" ? "UNLOCKED" : item.equipped ? "EQUIPPED" : "STORED";
    const equip = document.createElement("button");
    equip.className = "inventory-action";
    equip.type = "button";
    equip.dataset.equipItem = item.id;
    equip.textContent = item.type === "ability" ? "PASSIVE"
      : item.type === "armor" && item.equipped ? "UNEQUIP" : item.equipped ? "ACTIVE" : "EQUIP";
    equip.disabled = item.type === "ability" || (item.type === "weapon" && item.equipped);
    row.append(info, equipped, equip);
    ui.inventoryItems.append(row);

    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = `${item.name} · ${item.rarity ?? "common"} · ${item.role ?? "general"}`;
    ui.tradeItemSelect.append(option);
  }
  if (!me.inventory.items.length) {
    const empty = document.createElement("li");
    empty.className = "inventory-empty";
    empty.textContent = "No items yet.";
    ui.inventoryItems.append(empty);
  }

  ui.tradePlayerList.replaceChildren();
  for (const player of state.room.players.filter((entry) => entry.id !== state.id)) {
    const row = document.createElement("li");
    row.className = "trade-player-row";
    const name = document.createElement("span");
    name.className = "trade-player-name";
    name.textContent = player.name;
    const trade = document.createElement("button");
    trade.className = "inventory-action";
    trade.type = "button";
    trade.dataset.tradePlayer = player.id;
    trade.textContent = !player.connected ? "RECONNECTING" : player.tradeId ? "TRADING" : "TRADE";
    trade.disabled = Boolean(!player.connected || player.tradeId || me.tradeId);
    row.append(name, trade);
    ui.tradePlayerList.append(row);
  }
  if (state.room.players.length === 1) {
    const empty = document.createElement("li");
    empty.className = "inventory-empty";
    empty.textContent = "No other players in this room.";
    ui.tradePlayerList.append(empty);
  }

  ui.incomingTrade.hidden = !state.tradeInvite;
  if (state.tradeInvite) ui.incomingTradeCopy.textContent = `${state.tradeInvite.fromName} wants to trade with you.`;
  ui.activeTrade.hidden = !state.trade;
  if (state.trade) {
    const ownOffer = state.trade.participants.find((entry) => entry.id === state.id);
    const otherOffer = state.trade.participants.find((entry) => entry.id !== state.id);
    ui.yourOffer.textContent = ownOffer.offer?.name ?? "Nothing selected";
    ui.theirOffer.textContent = otherOffer.offer?.name ?? "Nothing selected";
    ui.tradeItemSelect.value = ownOffer.offer?.id ?? "";
    ui.otherOfferLabel.textContent = `${otherOffer.name.toUpperCase()} OFFERS`;
    ui.yourLockStatus.textContent = ownOffer.locked ? "OFFER LOCKED" : "";
    ui.theirLockStatus.textContent = otherOffer.locked ? "OFFER LOCKED" : "WAITING FOR THEIR OFFER";
    ui.tradeItemSelect.disabled = ownOffer.locked;
    ui.setTradeOffer.disabled = ownOffer.locked;
    ui.lockTrade.disabled = ownOffer.locked;
    ui.lockTrade.textContent = ownOffer.locked ? "WAITING FOR PLAYER" : "LOCK MY OFFER";
  }
}

function resetRoom() {
  clearTimeout(loadingTimer);
  clearTimeout(state.reconnectTimer);
  clearTimeout(mouseAttackReleaseTimer);
  clearTimeout(emoteCooldownTimer);
  clearTimeout(copyFeedbackTimer);
  for (const [button, timer] of quickEmoteTimers) {
    clearTimeout(timer);
    button.disabled = false;
  }
  quickEmoteTimers.clear();
  mouseAttackReleaseTimer = null;
  emoteCooldownTimer = null;
  copyFeedbackTimer = null;
  ui.emoteFeedback.textContent = "";
  ui.copy.textContent = "COPY";
  state.reconnectTimer = null;
  state.reconnectDeadline = null;
  state.reconnectAttempt = 0;
  state.socket = null;
  state.room = null;
  lastSentInput = null;
  lastInputSentAt = 0;
  state.syncRequested = false;
  state.snapshots = [];
  state.id = null;
  state.joined = false;
  state.sessionToken = null;
  state.sessionCode = null;
  state.connectionMode = null;
  state.paused = false;
  clearGameplayInput();
  state.levelIndex = null;
  state.lobbyPlayersSignature = null;
  state.inventoryOpen = false;
  state.inventorySignature = null;
  state.tradeInvite = null;
  state.trade = null;
  state.tradeMessage = null;
  state.quickEmotes.clear();
  state.storyBeatId = null;
  state.endingCinematicKey = null;
  state.effects = [];
  state.shakeUntil = 0;
  clearSavedSession();
  state.settingsReturnScreen = "home";
  state.settingsReturnPaused = false;
  ui.overlay.hidden = true;
  ui.pauseOverlay.hidden = true;
  ui.inventoryOverlay.hidden = true;
  ui.screens.loading.classList.remove("ending-cinematic");
  ui.cinematicSkip.hidden = true;
  ui.create.disabled = false;
  ui.join.disabled = false;
  showScreen("home");
  setConnection("Not connected");
}

function beginLoading() {
  clearTimeout(loadingTimer);
  ui.pauseOverlay.hidden = true;
  ui.screens.loading.classList.remove("ending-cinematic");
  const isStoryCinematic = state.room?.mode === "story" && Boolean(state.room.chapter);
  ui.screens.loading.classList.toggle("story-cinematic", isStoryCinematic);
  ui.cinematicSkip.hidden = !isStoryCinematic;
  showScreen("loading");
  const cinematicDuration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1500 : 4200;
  loadingTimer = setTimeout(() => {
    loadingTimer = null;
    if (state.room?.started && state.screen === "loading") showScreen("game");
  }, isStoryCinematic ? cinematicDuration : 1450);
}

function beginEndingCinematic(room) {
  state.endingCinematicKey = `${room.code}:${room.levelIndex}`;
  clearTimeout(loadingTimer);
  setText(ui.loadingLevelIndex, "EPILOGUE");
  setText(ui.loadingLevelName, "THE CLOVER WARD");
  setText(ui.loadingTitle, "A Promise Shared");
  setText(ui.loadingCopy, room.campaignEnding ?? "The Unbound Crown is gone, and the Clover Ward shines freely once more.");
  ui.loadingBoss.hidden = true;
  ui.screens.loading.classList.add("story-cinematic", "ending-cinematic");
  ui.cinematicSkip.hidden = false;
  showScreen("loading");
  const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 5000 : 12000;
  loadingTimer = setTimeout(() => {
    loadingTimer = null;
    if (state.room?.completed && state.screen === "loading") {
      ui.cinematicSkip.hidden = true;
      ui.screens.loading.classList.remove("ending-cinematic");
      showScreen("game");
    }
  }, duration);
}

function skipCinematic() {
  if (!state.room?.started || state.screen !== "loading") return;
  clearTimeout(loadingTimer);
  loadingTimer = null;
  ui.cinematicSkip.hidden = true;
  ui.screens.loading.classList.remove("ending-cinematic");
  showScreen("game");
}

function leaveRoom() {
  state.leaving = true;
  send({ type: "leave" });
  state.socket?.close();
  resetRoom();
}

function togglePause(paused = !state.paused) {
  if (!state.room?.started) return;
  state.paused = paused;
  if (paused) clearGameplayInput();
  ui.pauseOverlay.hidden = !paused;
}

ui.create.addEventListener("click", () => connect({ type: "create", difficulty: ui.difficulty.value }));
ui.join.addEventListener("click", () => {
  const code = ui.codeInput.value.trim().toUpperCase();
  if (code.length !== 6) return setMessage("Enter the 6-letter room code.");
  connect({ type: "join", code });
});
document.querySelector(".quick-emotes").addEventListener("click", (event) => {
  const button = event.target.closest("[data-emote]");
  if (!button || !state.room?.started || button.disabled) return;
  send({ type: "emote", emote: button.dataset.emote });
  button.disabled = true;
  const timer = setTimeout(() => {
    button.disabled = false;
    quickEmoteTimers.delete(button);
  }, 1000);
  quickEmoteTimers.set(button, timer);
});
ui.codeInput.addEventListener("input", () => {
  ui.codeInput.value = ui.codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
});
ui.codeInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") ui.join.click();
});
ui.name.addEventListener("keydown", (event) => {
  if (event.key === "Enter") ui.create.click();
});
ui.start.addEventListener("click", () => send({ type: "start" }));
ui.cinematicSkip.addEventListener("click", skipCinematic);
ui.questMode.addEventListener("change", () => send({ type: "set-mode", mode: ui.questMode.value }));
ui.copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(ui.activeCode.textContent);
    ui.copy.textContent = "COPIED";
    clearTimeout(copyFeedbackTimer);
    copyFeedbackTimer = setTimeout(() => {
      copyFeedbackTimer = null;
      ui.copy.textContent = "COPY";
    }, 1200);
  } catch {
    setMessage(`Room code: ${ui.activeCode.textContent}`);
  }
});
ui.leave.addEventListener("click", leaveRoom);
ui.exit.addEventListener("click", leaveRoom);
ui.finishHome.addEventListener("click", leaveRoom);
ui.pause.addEventListener("click", () => togglePause(true));
ui.resume.addEventListener("click", () => togglePause(false));
ui.openInventory.addEventListener("click", openInventory);
ui.openSettings.addEventListener("click", openSettings);
ui.settingsBack.addEventListener("click", closeSettings);
ui.pauseSettings.addEventListener("click", openSettings);
ui.resetControls.addEventListener("click", () => {
  state.preferences.controls = { ...defaultControls };
  state.bindingAction = null;
  ui.settingsFeedback.textContent = "Controls restored to defaults.";
  savePreferences();
  renderSettings();
});
document.querySelector(".control-bindings").addEventListener("click", (event) => {
  const button = event.target.closest("[data-bind]");
  if (!button) return;
  state.bindingAction = button.dataset.bind;
  ui.settingsFeedback.textContent = `Press a key for ${button.textContent.toLowerCase()}.`;
  renderSettings();
});
ui.resolutionSetting.addEventListener("change", () => {
  state.preferences.resolution = Number(ui.resolutionSetting.value);
  applyResolution();
  savePreferences();
});
ui.soundSetting.addEventListener("input", () => {
  state.preferences.soundVolume = Number(ui.soundSetting.value);
  ui.soundValue.textContent = `${state.preferences.soundVolume}%`;
  savePreferences();
});
ui.testSound.addEventListener("click", () => playSound("pickup"));
ui.closeInventory.addEventListener("click", closeInventory);
ui.inventoryOverlay.addEventListener("click", (event) => {
  if (event.target === ui.inventoryOverlay && !state.trade) closeInventory();
});
ui.inventoryItems.addEventListener("click", (event) => {
  const button = event.target.closest("[data-equip-item]");
  if (button) send({ type: "equip-item", itemId: button.dataset.equipItem });
});
ui.tradePlayerList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-trade-player]");
  if (!button) return;
  const partnerName = button.closest("li").querySelector(".trade-player-name").textContent;
  state.tradeMessage = `Sending trade request to ${partnerName}...`;
  renderInventory(true);
  send({ type: "trade-request", targetId: button.dataset.tradePlayer });
});
ui.acceptTrade.addEventListener("click", () => {
  if (state.tradeInvite) send({ type: "trade-response", requestId: state.tradeInvite.requestId, accept: true });
});
ui.declineTrade.addEventListener("click", () => {
  if (state.tradeInvite) send({ type: "trade-response", requestId: state.tradeInvite.requestId, accept: false });
});
ui.setTradeOffer.addEventListener("click", () => {
  send({ type: "trade-offer", itemId: ui.tradeItemSelect.value || null });
});
ui.lockTrade.addEventListener("click", () => send({ type: "trade-lock" }));
ui.cancelTrade.addEventListener("click", () => send({ type: "trade-cancel" }));
document.querySelector("#brand-home").addEventListener("click", (event) => {
  event.preventDefault();
  if (state.screen === "settings") closeSettings();
  else if (state.joined) leaveRoom();
  else showScreen("home");
});

document.addEventListener("keydown", (event) => {
  if (state.bindingAction) {
    if (event.code === "Escape") {
      state.bindingAction = null;
      ui.settingsFeedback.textContent = "Key assignment cancelled.";
      renderSettings();
    } else if (!event.code.startsWith("Control") && !event.code.startsWith("Alt") && !event.code.startsWith("Shift")
      && !event.code.startsWith("Meta") && !["Tab", "Enter", "Backspace", "Delete", "CapsLock", "ContextMenu"].includes(event.code)
      && !/^F\d+$/.test(event.code) && !event.ctrlKey && !event.altKey && !event.metaKey) {
      const conflictingAction = Object.entries(state.preferences.controls)
        .find(([action, code]) => action !== state.bindingAction && code === event.code)?.[0];
      if (conflictingAction) {
        ui.settingsFeedback.textContent = `${formatKey(event.code)} is already assigned to ${conflictingAction}.`;
      } else {
        state.preferences.controls[state.bindingAction] = event.code;
        state.bindingAction = null;
        ui.settingsFeedback.textContent = "Control updated.";
        savePreferences();
        renderSettings();
      }
    } else {
      ui.settingsFeedback.textContent = "Choose a regular key without modifiers.";
    }
    event.preventDefault();
    return;
  }
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
  if (event.code === "Escape" && state.screen === "settings") {
    closeSettings();
    event.preventDefault();
    return;
  }
  if (state.screen !== "game" || !state.room?.started) return;
  if (event.key === "Escape") {
    if (state.inventoryOpen) {
      closeInventory();
      event.preventDefault();
      return;
    }
    togglePause();
    event.preventDefault();
    return;
  }
  if (state.paused) return;
  if (event.code === state.preferences.controls.inventory && !event.repeat) {
    if (state.inventoryOpen) closeInventory();
    else openInventory();
    event.preventDefault();
    return;
  }
  state.pressedCodes.add(event.code);
  refreshKeyboardInputs();
  if (event.code === state.preferences.controls.attack && !event.repeat) playSound("attack");
  if (Object.values(state.preferences.controls).includes(event.code)) event.preventDefault();
});
document.addEventListener("keyup", (event) => {
  state.pressedCodes.delete(event.code);
  refreshKeyboardInputs();
});
window.addEventListener("blur", () => {
  clearGameplayInput();
});

canvas.addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "mouse" || event.button !== 0 || state.screen !== "game"
    || !state.room?.started || state.paused || state.inventoryOpen) return;
  clearTimeout(mouseAttackReleaseTimer);
  mouseAttackReleaseTimer = null;
  canvas.setPointerCapture(event.pointerId);
  state.mouseAttack = true;
  refreshKeyboardInputs();
  playSound("attack");
});
canvas.addEventListener("pointerup", (event) => {
  if (event.pointerType !== "mouse") return;
  clearTimeout(mouseAttackReleaseTimer);
  mouseAttackReleaseTimer = setTimeout(() => {
    state.mouseAttack = false;
    refreshKeyboardInputs();
    mouseAttackReleaseTimer = null;
  }, 90);
});
canvas.addEventListener("pointercancel", () => {
  state.mouseAttack = false;
  refreshKeyboardInputs();
});
canvas.addEventListener("contextmenu", (event) => event.preventDefault());

function bindTouch(buttonId, direction) {
  const button = document.querySelector(buttonId);
  const set = (pressed) => {
    if (state.touch[direction] === pressed) return;
    state.touch[direction] = pressed;
    sendInput();
  };
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    set(true);
    if (direction === "attack") playSound("attack");
  });
  button.addEventListener("pointerup", () => set(false));
  button.addEventListener("pointercancel", () => set(false));
  button.addEventListener("lostpointercapture", () => set(false));
}
bindTouch("#touch-left", "left");
bindTouch("#touch-right", "right");
bindTouch("#touch-jump", "jump");
bindTouch("#touch-attack", "attack");
bindTouch("#touch-interact", "interact");

setInterval(() => {
  if (performanceMode && state.joined && state.socket?.readyState === WebSocket.OPEN) {
    const now = performance.now();
    if (now - performanceSamples.lastPingAt >= 1000) {
      performanceSamples.lastPingAt = now;
      send({ type: "perf-ping", sentAt: now });
    }
  }
  sendInput();
}, 1000);

function drawBackground(theme = "meadow") {
  const themeKey = backgroundPalettes[theme] ? theme : "meadow";
  if (backgroundCache.has(themeKey)) return backgroundCache.get(themeKey);
  const background = document.createElement("canvas");
  background.width = logicalWidth;
  background.height = logicalHeight;
  const context = background.getContext("2d");
  const colors = backgroundPalettes[themeKey];
  context.fillStyle = colors.sky;
  context.fillRect(0, 0, 960, 540);
  context.fillStyle = colors.sky;
  context.fillRect(0, 0, 960, 370);
  context.fillStyle = colors.sun;
  context.fillRect(772, 55, 44, 44);
  context.fillStyle = theme === "cavern" ? "#9ba09a" : "#f8e6bd";
  context.fillRect(782, 47, 26, 8);
  context.fillRect(782, 99, 26, 8);
  context.fillRect(764, 65, 8, 26);
  context.fillRect(816, 65, 8, 26);

  context.fillStyle = colors.cloud;
  context.fillRect(58, 72, 88, 14);
  context.fillRect(44, 86, 116, 14);
  context.fillRect(99, 58, 36, 14);
  context.fillRect(667, 116, 72, 12);
  context.fillRect(650, 128, 106, 12);
  context.fillRect(690, 104, 35, 12);

  context.fillStyle = colors.far;
  context.beginPath();
  context.moveTo(0, 360); context.lineTo(120, 214); context.lineTo(255, 360); context.fill();
  context.beginPath();
  context.moveTo(155, 360); context.lineTo(360, 185); context.lineTo(555, 360); context.fill();
  context.fillStyle = colors.near;
  context.beginPath();
  context.moveTo(405, 370); context.lineTo(632, 201); context.lineTo(840, 370); context.fill();
  context.beginPath();
  context.moveTo(670, 370); context.lineTo(833, 228); context.lineTo(960, 370); context.fill();

  context.fillStyle = theme === "cavern" ? "#788984" : "#f2dfaf";
  context.fillRect(348, 185, 24, 21);
  context.fillRect(329, 206, 21, 17);
  context.fillRect(371, 206, 22, 18);
  context.fillRect(628, 201, 15, 17);
  context.fillRect(613, 218, 16, 15);
  context.fillRect(643, 218, 17, 15);

  context.fillStyle = colors.ground;
  context.fillRect(0, 370, 960, 130);
  context.fillStyle = colors.ground;
  context.fillRect(0, 382, 960, 118);
  for (let x = 20; x < 960; x += 74) {
    context.fillStyle = x % 3 ? colors.grass : colors.detail;
    context.fillRect(x, 390 + (x % 4) * 7, 18, 12);
    context.fillRect(x + 13, 382 + (x % 3) * 9, 8, 19);
  }
  context.fillStyle = colors.detail;
  context.fillRect(0, 500, 960, 40);
  context.fillStyle = colors.grass;
  context.fillRect(0, 500, 960, 7);
  for (let x = 9; x < 960; x += 32) {
    context.fillStyle = x % 2 ? colors.detail : colors.grass;
    context.fillRect(x, 519 + (x % 3) * 4, 17, 3);
  }
  if (theme === "cavern") {
    context.fillStyle = "#4a5555";
    for (let x = 38; x < 960; x += 122) {
      context.fillRect(x, 370, 10, 22);
      context.fillRect(x + 10, 370, 8, 13);
    }
    context.fillStyle = "#e08a5d";
    context.fillRect(150, 496, 68, 4);
    context.fillRect(654, 496, 74, 4);
  }
  backgroundCache.set(themeKey, background);
  return background;
}

function drawPlatform(platform, theme = "meadow") {
  if (platform.y === 500) return;
  if (platform.suspended) {
    context.fillStyle = theme === "cavern" ? "#726d61" : "#8a8064";
    for (const anchorX of [platform.x + 14, platform.x + platform.width - 14]) {
      context.fillRect(anchorX, Math.max(12, platform.y - 42), 3, 42);
      context.fillRect(anchorX - 2, Math.max(12, platform.y - 32), 7, 3);
      context.fillRect(anchorX - 2, Math.max(12, platform.y - 18), 7, 3);
    }
  }
  const soil = theme === "cavern" ? "#514745" : theme === "forest" ? "#645844" : "#755e46";
  const turf = theme === "cavern" ? "#c27b5a" : theme === "forest" ? "#75956a" : theme === "coast" ? "#d9bd7a" : theme === "ruins" ? "#a58a61" : "#89a86e";
  context.fillStyle = soil;
  context.fillRect(platform.x, platform.y + 5, platform.width, platform.height - 5);
  context.fillStyle = turf;
  context.fillRect(platform.x, platform.y, platform.width, 7);
  context.fillStyle = "#a4ba79";
  context.fillRect(platform.x + 5, platform.y + 7, platform.width - 10, 4);
  context.fillStyle = "#806c4e";
  for (let x = platform.x + 12; x < platform.x + platform.width - 8; x += 27) {
    context.fillRect(x, platform.y + 12, 9, 3);
  }
  if (platform.moving || platform.falling) {
    context.fillStyle = platform.falling ? "#ef6a4b" : "#f0c66f";
    context.fillRect(platform.x + platform.width / 2 - 7, platform.y + 2, 14, 3);
  }
}

function drawHazards(hazards = emptyList) {
  for (const hazard of hazards) {
    if (hazard.type === "spikes") {
      context.fillStyle = "#55413d";
      context.fillRect(hazard.x, hazard.y + 10, hazard.width, hazard.height - 10);
      context.fillStyle = "#ded3bb";
      for (let x = hazard.x; x < hazard.x + hazard.width; x += 12) {
        context.beginPath();
        context.moveTo(x, hazard.y + 11);
        context.lineTo(x + 6, hazard.y);
        context.lineTo(x + 12, hazard.y + 11);
        context.fill();
      }
    } else {
      context.fillStyle = hazard.type === "lava" ? "#b94f3f" : "#3e98a3";
      context.fillRect(hazard.x, hazard.y, hazard.width, hazard.height);
      context.fillStyle = hazard.type === "lava" ? "#f0b057" : "#9de1dc";
      const shimmer = Math.floor(Date.now() / 180) % Math.max(1, hazard.width / 18);
      for (let x = hazard.x + shimmer * 9; x < hazard.x + hazard.width; x += 24) {
        context.fillRect(x, hazard.y + 3, 10, 3);
      }
    }
  }
}

function drawSwitches(room) {
  for (const puzzleSwitch of room?.switches ?? emptyList) {
    context.fillStyle = room.switchesSolved ? "#8fcb83" : "#35483d";
    context.fillRect(puzzleSwitch.x - 15, puzzleSwitch.y - 9, 30, 18);
    context.fillStyle = room.switchesSolved ? "#d9f0a8" : "#e4ad43";
    context.fillRect(puzzleSwitch.x - 8, puzzleSwitch.y - 5, 16, 5);
    context.fillStyle = "#fff4d8";
    context.font = "8px 'DM Mono', monospace";
    context.textAlign = "center";
    context.fillText(room.switchesSolved ? "ON" : "HOLD E", puzzleSwitch.x, puzzleSwitch.y - 14);
  }
}

function drawProjectiles(projectiles = emptyList) {
  for (const projectile of projectiles) {
    context.fillStyle = projectile.type === "ember" ? "#ef6a4b" : "#f3a267";
    context.fillRect(Math.round(projectile.x - 5), Math.round(projectile.y - 3), 10, 6);
    context.fillStyle = projectile.type === "ember" ? "#ffd46f" : "#fff1bd";
    context.fillRect(Math.round(projectile.x - 2), Math.round(projectile.y - 2), 4, 4);
  }
}

function drawBossAttacks(attacks = emptyList) {
  for (const attack of attacks) {
    const warning = attack.warning > 0;
    context.fillStyle = warning ? "#e4ad4380" : "#507b4f";
    context.fillRect(Math.round(attack.x), Math.round(attack.y), attack.width, attack.height);
    if (warning) {
      context.fillStyle = "#fff1bd";
      context.font = "bold 11px 'DM Mono', monospace";
      context.textAlign = "center";
      context.fillText("!", attack.x + attack.width / 2, attack.y - 4);
    } else {
      context.fillStyle = "#a9cf72";
      for (let x = attack.x + 5; x < attack.x + attack.width - 3; x += 10) {
        context.fillRect(Math.round(x), Math.round(attack.y - 6), 3, 10);
      }
    }
  }
}

function drawChest(chest) {
  if (!chest) return;
  const x = Math.round(chest.x - 16);
  const y = Math.round(chest.y - 27);
  const rarityColor = chest.rarity === "epic" ? "#ab74cb" : chest.rarity === "rare" ? "#68a6c4" : "#edc76c";
  context.fillStyle = "#594532";
  context.fillRect(x - 2, y + 9, 36, 27);
  context.fillStyle = "#a7673f";
  context.fillRect(x, y + 11, 32, 23);
  context.fillStyle = "#cf9951";
  context.fillRect(x + 3, y + 14, 26, 4);
  context.fillRect(x + 4, y + 28, 24, 4);
  context.fillStyle = rarityColor;
  context.fillRect(x + 14, y + 18, 5, 8);
  if (chest.opened) {
    context.fillStyle = "#624837";
    context.fillRect(x - 1, y + 2, 34, 8);
    context.fillStyle = "#d2a15c";
    context.fillRect(x + 3, y + 4, 26, 4);
    context.fillStyle = "#ffe39a";
    context.fillRect(x + 13, y - 5, 8, 7);
  } else {
    context.fillStyle = "#704a35";
    context.fillRect(x + 2, y + 3, 28, 10);
    context.fillStyle = "#c88648";
    context.fillRect(x + 5, y + 5, 22, 5);
    context.fillStyle = "#f2cf79";
    context.fillRect(x + 14, y + 13, 5, 8);
  }
}

function drawLoot(loot) {
  if (!loot) return;
  const x = Math.round(loot.x);
  const y = Math.round(loot.y);
  const shimmer = Math.floor(Date.now() / 160) % 2 === 0;
  const rarityColor = loot.rarity === "epic" ? "#ab74cb" : loot.rarity === "rare" ? "#68a6c4" : "#e4ad43";
  context.fillStyle = shimmer ? "#fff2c2" : rarityColor;
  context.fillRect(x - 13, y - 14, 26, 3);
  context.fillRect(x - 18, y - 9, 3, 7);
  context.fillRect(x + 15, y - 9, 3, 7);
  if (loot.type === "weapon") {
    context.fillStyle = "#dce4df";
    context.fillRect(x - 2, y - 10, 5, 20);
    context.fillStyle = "#f4c754";
    context.fillRect(x - 6, y + 7, 13, 4);
    context.fillRect(x - 2, y + 11, 5, 6);
  } else {
    context.fillStyle = "#9baeb0";
    context.fillRect(x - 11, y - 7, 22, 15);
    context.fillRect(x - 16, y - 3, 7, 11);
    context.fillRect(x + 9, y - 3, 7, 11);
    context.fillStyle = "#e9c779";
    context.fillRect(x - 3, y - 5, 6, 12);
  }
  context.fillStyle = "#fff5dc";
  context.font = "10px 'DM Mono', monospace";
  context.textAlign = "center";
  context.fillText(loot.name, x, y - 22);
}

function drawDoor(room) {
  const doorX = room?.doorX ?? 885;
  const unlocked = room?.keyCollected && room?.switchesSolved || room?.completed;
  context.fillStyle = "#385d4e";
  context.fillRect(doorX + 1, 424, 45, 76);
  context.fillStyle = unlocked ? "#edbd5b" : "#766f5c";
  context.fillRect(doorX + 7, 430, 33, 70);
  context.fillStyle = unlocked ? "#4e745b" : "#4b5651";
  context.fillRect(doorX + 13, 436, 21, 64);
  context.fillStyle = unlocked ? "#f4d786" : "#a8a38a";
  context.fillRect(doorX + 16, 441, 15, 48);
  context.fillStyle = unlocked ? "#ef6a4b" : "#d8ca8e";
  context.fillRect(doorX + 24, 466, 4, 4);
  context.fillStyle = "#fff3cc";
  context.fillRect(doorX + 11, 420, 26, 4);
  context.fillRect(doorX + 5, 425, 5, 6);
  context.fillRect(doorX + 38, 425, 5, 6);
}

function drawKey(room) {
  if (!room?.keyAvailable) return;
  const keys = room.keys;
  if (keys?.length) {
    for (const key of keys) if (!key.collected) drawKeyAt(key.x, key.y);
    return;
  }
  drawKeyAt(room.keyX, room.keyY);
}

function drawKeyAt(keyX, keyY) {
  const x = Math.round(keyX);
  const y = Math.round(keyY);
  context.fillStyle = "#7e5834";
  context.fillRect(x - 2, y + 11, 24, 3);
  context.fillStyle = "#f4c754";
  context.fillRect(x, y, 14, 14);
  context.fillStyle = "#ffe69a";
  context.fillRect(x + 3, y + 3, 8, 8);
  context.fillStyle = "#ae7938";
  context.fillRect(x + 5, y + 5, 4, 4);
  context.fillStyle = "#f4c754";
  context.fillRect(x + 11, y + 5, 23, 5);
  context.fillRect(x + 26, y + 9, 5, 6);
  context.fillRect(x + 33, y + 9, 5, 6);
  context.fillStyle = "#fff2c2";
  context.fillRect(x + 17, y + 2, 4, 3);
}

function drawHeart(heart) {
  const bob = Math.sin(Date.now() / 190 + heart.x) * 3;
  const x = Math.round(heart.x - 8);
  const y = Math.round(heart.y - 8 + bob);
  context.fillStyle = "#783d48";
  context.fillRect(x + 1, y + 2, 6, 5);
  context.fillRect(x + 9, y + 2, 6, 5);
  context.fillRect(x - 1, y + 5, 18, 5);
  context.fillRect(x + 2, y + 10, 12, 4);
  context.fillRect(x + 5, y + 14, 6, 3);
  context.fillStyle = "#ee7181";
  context.fillRect(x + 1, y + 3, 6, 4);
  context.fillRect(x + 9, y + 3, 6, 4);
  context.fillRect(x + 1, y + 7, 14, 4);
  context.fillRect(x + 4, y + 11, 8, 3);
  context.fillRect(x + 7, y + 14, 3, 2);
  context.fillStyle = "#ffd1b6";
  context.fillRect(x + 3, y + 3, 3, 2);
  context.fillStyle = "#fff3c9";
  context.fillRect(x + 17, y - 2, 3, 3);
  context.fillRect(x - 4, y + 5, 3, 3);
}

function drawMonster(enemy) {
  if (enemy.health <= 0) return;
  const x = Math.round(enemy.x + enemy.width / 2);
  const y = Math.round(enemy.y + 35);
  context.save();
  context.translate(x, y);
  context.scale(enemy.boss ? 1.6 : 1, enemy.boss ? 1.6 : 1);
  context.fillStyle = "#34433370";
  context.fillRect(-16, -2, 32, 4);
  context.fillStyle = "#56445b";
  context.fillRect(-12, -28, 24, 7);
  context.fillRect(-15, -20, 30, 16);
  context.fillRect(-11, -4, 7, 4);
  context.fillRect(4, -4, 7, 4);
  context.fillStyle = enemy.bossPattern === "charge" ? "#b88653"
    : enemy.bossPattern === "roots" ? "#6d9364"
      : enemy.bossPattern === "ember-volley" ? "#c95b43"
        : enemy.type === "ranged" ? "#5d96ab"
          : enemy.type === "splitter" ? "#c27b5a"
            : enemy.type === "shielded" ? "#7787a7" : "#a76b91";
  context.fillRect(-11, -22, 22, 16);
  context.fillRect(-7, -27, 14, 5);
  context.fillStyle = "#fff1d2";
  context.fillRect(enemy.direction < 0 ? -9 : 5, -17, 5, 6);
  context.fillStyle = "#2e3540";
  context.fillRect(enemy.direction < 0 ? -7 : 7, -15, 2, 3);
  context.fillRect(-3, -7, 5, 2);
  context.fillStyle = "#493c48";
  context.fillRect(-10, -35, 6, 8);
  context.fillRect(4, -35, 6, 8);
  if (enemy.flying) {
    const flap = Math.sin(Date.now() / 90 + enemy.phase) > 0 ? 1 : -1;
    context.fillStyle = "#493c58";
    context.fillRect(-25, -19 + flap * 5, 11, 6);
    context.fillRect(14, -19 + flap * 5, 11, 6);
    context.fillRect(-31, -15 + flap * 8, 8, 4);
    context.fillRect(23, -15 + flap * 8, 8, 4);
    context.fillStyle = "#c98dab";
    context.fillRect(-22, -18 + flap * 4, 6, 3);
    context.fillRect(16, -18 + flap * 4, 6, 3);
  }
  if (enemy.type === "shielded") {
    context.fillStyle = "#d9d3bb";
    context.fillRect(enemy.direction > 0 ? 11 : -19, -21, 8, 24);
    context.fillStyle = "#8b806d";
    context.fillRect(enemy.direction > 0 ? 14 : -17, -18, 3, 18);
  } else if (enemy.type === "ranged") {
    context.fillStyle = "#f0c66f";
    context.fillRect(enemy.direction > 0 ? 11 : -15, -16, 5, 15);
    context.fillRect(enemy.direction > 0 ? 13 : -18, -19, 3, 5);
  } else if (enemy.type === "splitter") {
    context.fillStyle = "#f2db8a";
    context.fillRect(-9, -24, 4, 4);
    context.fillRect(5, -24, 4, 4);
  }
  context.restore();
  const barWidth = enemy.boss ? 62 : 34;
  const barX = x - barWidth / 2;
  const barY = enemy.boss ? y - 62 : y - 43;
  context.fillStyle = "#26342e";
  context.fillRect(barX, barY, barWidth, 6);
  context.fillStyle = enemy.boss ? "#ef6a4b" : "#e4ad43";
  context.fillRect(barX + 1, barY + 1, (barWidth - 2) * enemy.health / enemy.maxHealth, 4);
  if (enemy.boss) {
    context.fillStyle = "#fff2d6";
    context.font = "8px 'DM Mono', monospace";
    context.textAlign = "center";
    context.fillText("BOSS", x, barY - 5);
    const warningLabel = enemy.bossAction === "charge-windup" ? "CHARGE!"
      : enemy.bossAction === "roots-windup" ? "ROOTS!"
        : enemy.bossAction === "ember-windup" ? "VOLLEY!" : "";
    if (warningLabel) {
      context.fillStyle = "#f0cd79";
      context.fillText(warningLabel, x, barY - 15);
    }
  }
}

function drawPlayerEquipment(player, inventory, x, y) {
  if (!inventory) return;
  const items = inventory.items ?? emptyList;
  let hasArmor = false;
  let hasEmberArmor = false;
  let hasMetalArmor = false;
  let hasHelmet = false;
  let hasBoots = false;
  let hasShield = false;
  for (const item of items) {
    if (item.type !== "armor" || !item.equipped) continue;
    hasArmor = true;
    hasEmberArmor = hasEmberArmor || /ember|cinder|basalt/i.test(item.name);
    hasMetalArmor = hasMetalArmor || /moon|steel|sunward/i.test(item.name);
    hasHelmet = hasHelmet || /helm|crown/i.test(item.name);
    hasBoots = hasBoots || /boot|greave/i.test(item.name);
    hasShield = hasShield || /shield|buckler|guard/i.test(item.name);
  }
  if (hasArmor) {
    const armorColor = hasEmberArmor ? "#bd8068"
      : hasMetalArmor ? "#bdc9c4" : "#779882";
    context.fillStyle = "#37443e";
    context.fillRect(x + 3, y + 13, 23, 16);
    context.fillStyle = armorColor;
    context.fillRect(x + 6, y + 14, 17, 14);
    context.fillRect(x + 2, y + 15, 5, 7);
    context.fillRect(x + 22, y + 15, 5, 7);
    context.fillStyle = "#ead99f";
    context.fillRect(x + 13, y + 15, 4, 12);
    context.fillRect(x + 8, y + 23, 14, 3);
    context.fillStyle = "#eef0d3";
    context.fillRect(x + 7, y + 15, 4, 3);
    context.fillRect(x + 19, y + 15, 4, 3);
    context.fillRect(x + 9, y + 27, 3, 3);
    context.fillRect(x + 18, y + 27, 3, 3);
    if (hasHelmet) {
      context.fillStyle = armorColor;
      context.fillRect(x + 5, y - 2, 19, 6);
      context.fillRect(x + 8, y - 6, 4, 5);
      context.fillRect(x + 17, y - 6, 4, 5);
      context.fillStyle = "#ead99f";
      context.fillRect(x + 13, y - 2, 4, 4);
    }
    if (hasBoots) {
      context.fillStyle = armorColor;
      context.fillRect(x + 5, y + 31, 9, 6);
      context.fillRect(x + 16, y + 31, 9, 6);
    }
    if (hasShield) {
      const shieldX = player.facing < 0 ? x + 24 : x - 5;
      context.fillStyle = "#d7bd75";
      context.fillRect(shieldX, y + 16, 7, 12);
      context.fillStyle = armorColor;
      context.fillRect(shieldX + 2, y + 18, 3, 8);
    }
  }

  let weapon = null;
  for (const item of items) {
    if (item.type === "weapon" && item.equipped) {
      weapon = item;
      break;
    }
  }
  if (!weapon) return;
  const facing = player.facing < 0 ? -1 : 1;
  const handX = facing > 0 ? x + 24 : x + 4;
  const bladeColor = weapon.damage >= 6 ? "#f0c66f"
    : weapon.damage >= 4 ? "#a8e1de" : weapon.damage >= 2 ? "#d4e4dc" : "#c3c4bd";
  context.fillStyle = "#765039";
  context.fillRect(handX - 1, y + 19, 4, 8);
  context.fillStyle = "#edc56b";
  context.fillRect(handX - 5, y + 17, 12, 4);
  context.fillRect(handX - 3, y + 16, 8, 2);
  context.fillStyle = bladeColor;
  const bladeSteps = Math.min(5, 3 + Math.floor(weapon.damage / 2));
  for (let step = 0; step < bladeSteps; step += 1) {
    const bladeX = handX + facing * step * 3;
    const bladeY = y + 13 - step * 3;
    context.fillRect(bladeX - 2, bladeY, 6, 4);
    context.fillStyle = "#fff8df";
    context.fillRect(bladeX + (facing > 0 ? 1 : -1), bladeY, 2, 2);
    context.fillStyle = bladeColor;
  }
  const tipX = handX + facing * bladeSteps * 3;
  context.fillRect(tipX - 1, y + 12 - bladeSteps * 3, 4, 4);
  if (player.attackFlash > 0) {
    context.fillStyle = "#fff4a8";
    context.fillRect(tipX - 3, y + 7 - bladeSteps * 3, 6, 6);
    context.fillStyle = bladeColor;
    context.fillRect(tipX + facing * 7, y + 5, 4, 4);
    context.fillRect(tipX + facing * 12, y + 14, 3, 3);
    context.fillRect(tipX + facing * 4, y + 24, 4, 4);
  }
}

function drawPlayer(player, index, inventory) {
  const x = Math.round(player.x);
  const y = Math.round(player.y);
  if (player.lives <= 0) {
    context.fillStyle = "#fff0cf";
    context.font = "9px 'DM Mono', monospace";
    context.textAlign = "center";
    context.fillText("DOWN", x + 14, y + 18);
    if (player.reviveProgress > 0) {
      context.fillStyle = "#24382e";
      context.fillRect(x - 2, y + 24, 32, 4);
      context.fillStyle = "#9bc982";
      context.fillRect(x - 1, y + 25, 30 * Math.min(1, player.reviveProgress / 3), 2);
    }
    return;
  }
  if (player.invulnerable > 0 && Math.floor(Date.now() / 90) % 2 === 0) return;
  context.fillStyle = "#31453640";
  context.fillRect(x - 3, y + 34, 34, 5);
  context.fillStyle = player.color;
  context.fillRect(x + 5, y + 13, 18, 20);
  context.fillStyle = "#f1c49b";
  context.fillRect(x + 6, y + 2, 17, 14);
  context.fillStyle = "#3d3936";
  context.fillRect(x + 4, y, 19, 6);
  context.fillRect(x + 3, y + 4, 5, 7);
  context.fillStyle = "#fff0cf";
  context.fillRect(x + (player.vx < 0 ? 6 : 17), y + 8, 3, 3);
  context.fillStyle = "#344c3e";
  context.fillRect(x + 6, y + 32, 7, 4);
  context.fillRect(x + 17, y + 32, 7, 4);
  drawPlayerEquipment(player, inventory, x, y);
  context.fillStyle = "#f6e8c2";
  context.font = "11px 'DM Mono', monospace";
  context.textAlign = "center";
  context.fillText(player.name, x + 14, y - 8);
  const emote = state.quickEmotes.get(player.id);
  if (emote && emote.expiresAt > Date.now()) {
    context.font = "10px 'DM Mono', monospace";
    const bubbleWidth = context.measureText(emote.text).width + 12;
    context.fillStyle = "#fff5dc";
    context.fillRect(x + 14 - bubbleWidth / 2, y - 36, bubbleWidth, 17);
    context.fillStyle = "#25372f";
    context.fillText(emote.text, x + 14, y - 24);
  } else if (emote) {
    state.quickEmotes.delete(player.id);
  }
  if (player.atDoor) {
    context.fillStyle = "#f3c45d";
    context.fillRect(x + 6, y - 19, 14, 7);
    context.fillRect(x + 9, y - 22, 8, 3);
  }
  if (player.id === state.id && index > -1) {
    context.fillStyle = "#fff4d8";
    context.fillRect(x + 12, y - 3, 4, 3);
  }
  if (player.attackFlash > 0) {
    context.fillStyle = "#fff1b1";
    const slashX = player.facing < 0 ? x - 17 : x + 24;
    context.fillRect(slashX, y + 12, 16, 4);
    context.fillRect(slashX + (player.facing < 0 ? 4 : 8), y + 7, 4, 14);
    context.fillStyle = "#ef6a4b";
    context.fillRect(slashX + (player.facing < 0 ? 1 : 12), y + 8, 4, 3);
  }
}

function getCameraX(room = state.room) {
  if (state.screen !== "game" || !room) return 0;
  const visibleWorldWidth = cameraLayout.visibleWorldWidth;
  let player = null;
  for (const entry of room.players) {
    if (entry.id === state.id) {
      player = entry;
      break;
    }
  }
  const targetX = player ? player.x + 14 : visibleWorldWidth / 2;
  const maxCameraX = Math.max(0, room.worldWidth - visibleWorldWidth);
  return Math.max(0, Math.min(maxCameraX, targetX - visibleWorldWidth * 0.42));
}

function refreshGameCameraLayout() {
  const frame = ui.canvasHosts.game;
  const width = frame.clientWidth;
  const height = frame.clientHeight;
  const scale = Math.max(0.01, height / logicalHeight);
  cameraLayout.visibleWorldWidth = width / scale;
  const portraitGame = state.screen === "game" && portraitGameQuery.matches;
  const canvasWidth = portraitGame ? `${logicalWidth * scale}px` : "";
  const canvasHeight = portraitGame ? `${logicalHeight * scale}px` : "";
  if (canvas.style.width !== canvasWidth) canvas.style.width = canvasWidth;
  if (canvas.style.height !== canvasHeight) canvas.style.height = canvasHeight;
  if (canvas.style.transform !== "") canvas.style.transform = "";
}

window.addEventListener("resize", refreshGameCameraLayout);
window.addEventListener("orientationchange", () => {
  clearGameplayInput();
  refreshGameCameraLayout();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") clearGameplayInput();
  state.lastFrameTime = null;
  refreshGameCameraLayout();
  scheduleDrawScene();
});
if (typeof ResizeObserver === "function") {
  const gameFrameResizeObserver = new ResizeObserver(refreshGameCameraLayout);
  gameFrameResizeObserver.observe(ui.canvasHosts.game);
}

function applyResolution() {
  canvas.width = state.preferences.resolution;
  canvas.height = Math.round(state.preferences.resolution * logicalHeight / logicalWidth);
  refreshGameCameraLayout();
}

function interpolateActors(newer, previousById, amount, cache) {
  cache.items.length = 0;
  for (const actor of newer) {
    let rendered = cache.actors.get(actor.id);
    if (!rendered) {
      rendered = {};
      cache.actors.set(actor.id, rendered);
    }
    Object.assign(rendered, actor);
    const previous = previousById.get(actor.id);
    if (previous) {
      rendered.x = previous.x + (actor.x - previous.x) * amount;
      rendered.y = previous.y + (actor.y - previous.y) * amount;
    }
    cache.items.push(rendered);
  }
  return cache.items;
}

function getRenderRoom() {
  const snapshots = state.snapshots;
  if (!state.room) return null;
  let older = null;
  let newer = snapshots[snapshots.length - 1] ?? null;
  let amount = 1;
  if (snapshots.length > 1) {
    const renderTime = performance.now() - 70;
    if (renderTime <= snapshots[0].time) {
      newer = snapshots[0];
    } else {
      for (let index = 0; index < snapshots.length - 1; index += 1) {
        const candidateOlder = snapshots[index];
        const candidateNewer = snapshots[index + 1];
        if (renderTime > candidateNewer.time) continue;
        older = candidateOlder;
        newer = candidateNewer;
        amount = Math.max(0, Math.min(1, (renderTime - older.time) / (newer.time - older.time)));
        break;
      }
    }
  }
  const room = newer?.room ?? state.room;
  const playersById = newer?.playersById ?? emptyActorMap;
  const enemiesById = newer?.enemiesById ?? emptyActorMap;
  const rendered = state.renderRoom ?? (state.renderRoom = {});
  Object.assign(rendered, room);
  rendered.players = interpolateActors(
    room.players,
    older?.playersById ?? emptyActorMap,
    amount,
    state.interpolatedPlayers,
  );
  rendered.enemies = interpolateActors(
    room.enemies,
    older?.enemiesById ?? emptyActorMap,
    amount,
    state.interpolatedEnemies,
  );

  const latest = snapshots[snapshots.length - 1];
  const authoritativePlayer = latest?.playersById.get(state.id) ?? playersById.get(state.id);
  const localPlayer = state.interpolatedPlayers.actors.get(state.id);
  if (authoritativePlayer && localPlayer && latest) {
    Object.assign(localPlayer, authoritativePlayer);
    const elapsed = Math.max(0, Math.min(0.05, (performance.now() - latest.time) / 1000));
    const direction = Number(state.keys.right || state.touch.right) - Number(state.keys.left || state.touch.left);
    const acceleration = direction ? 1050 : 1450;
    const velocity = direction
      ? Math.max(-270, Math.min(270, authoritativePlayer.vx + direction * acceleration * elapsed))
      : Math.sign(authoritativePlayer.vx) * Math.max(0, Math.abs(authoritativePlayer.vx) - acceleration * elapsed);
    localPlayer.x = Math.max(0, Math.min(newer.room.worldWidth - 28, authoritativePlayer.x + velocity * elapsed));
    localPlayer.vx = velocity;

    let verticalVelocity = authoritativePlayer.vy;
    if ((state.keys.jump || state.touch.jump) && authoritativePlayer.grounded) verticalVelocity = -560;
    verticalVelocity = Math.min(700, verticalVelocity + 1350 * elapsed);
    let predictedY = authoritativePlayer.y + verticalVelocity * elapsed;
    if (verticalVelocity >= 0) {
      const previousBottom = authoritativePlayer.y + 36;
      for (const platform of room.platforms) {
        const overlaps = localPlayer.x + 28 > platform.x && localPlayer.x < platform.x + platform.width;
        const crossedTop = previousBottom <= platform.y && predictedY + 36 >= platform.y;
        if (overlaps && crossedTop && (platform.fallingTimer === null || platform.fallingTimer < 0.24)) {
          predictedY = platform.y - 36;
          verticalVelocity = 0;
          break;
        }
      }
    }
    localPlayer.y = predictedY;
    localPlayer.vy = verticalVelocity;
  }
  return rendered;
}

function advanceEffects(delta) {
  let writeIndex = 0;
  for (let readIndex = 0; readIndex < state.effects.length; readIndex += 1) {
    const effect = state.effects[readIndex];
    effect.life -= delta;
    effect.x += effect.vx * delta;
    effect.y += effect.vy * delta;
    effect.vy += 260 * delta;
    if (effect.life > 0) state.effects[writeIndex++] = effect;
  }
  state.effects.length = writeIndex;
}

function drawEffects() {
  for (const effect of state.effects) {
    context.globalAlpha = Math.max(0, effect.life / effect.maxLife);
    context.fillStyle = effect.color;
    context.fillRect(Math.round(effect.x), Math.round(effect.y), effect.size, effect.size);
  }
  context.globalAlpha = 1;
}

function scheduleDrawScene() {
  if (state.animationFrameId !== null || document.visibilityState !== "visible") return;
  state.animationFrameId = requestAnimationFrame((timestamp) => {
    state.animationFrameId = null;
    drawScene(timestamp);
  });
}

function drawScene(timestamp = performance.now()) {
  const delta = state.lastFrameTime === null ? 0 : Math.min((timestamp - state.lastFrameTime) / 1000, 0.05);
  state.lastFrameTime = timestamp;
  advanceEffects(delta);
  const room = getRenderRoom();
  const cameraX = getCameraX(room);
  context.setTransform(canvas.width / logicalWidth, 0, 0, canvas.height / logicalHeight, 0, 0);
  context.imageSmoothingEnabled = false;
  context.drawImage(drawBackground(room?.theme), 0, 0, logicalWidth, logicalHeight);
  const shakeRemaining = Math.max(0, state.shakeUntil - timestamp);
  const shakeScale = state.shakeUntil > timestamp ? shakeRemaining / Math.max(1, state.shakeUntil - (timestamp - 16)) : 0;
  const shakeX = (Math.random() * 2 - 1) * state.shakeMagnitude * shakeScale;
  const shakeY = (Math.random() * 2 - 1) * state.shakeMagnitude * shakeScale;
  context.save();
  context.translate(-cameraX + shakeX, shakeY);
  for (const platform of room?.platforms ?? previewPlatforms) drawPlatform(platform, room?.theme);
  drawHazards(room?.hazards);
  drawBossAttacks(room?.bossAttacks);
  drawSwitches(room);
  drawDoor(room);
  for (const chest of room?.chests ?? emptyList) drawChest(chest);
  drawKey(room);
  for (const heart of room?.hearts ?? emptyList) drawHeart(heart);
  drawLoot(room?.bossLoot);
  drawProjectiles(room?.projectiles);
  for (const enemy of room?.enemies ?? emptyList) drawMonster(enemy);
  if (room?.players.length) {
    for (let index = 0; index < room.players.length; index += 1) {
      const player = room.players[index];
      drawPlayer(player, index, player.inventory);
    }
  } else {
    drawPlayer(previewPlayer, 0);
  }
  drawEffects();
  context.restore();
  context.textAlign = "left";
  if (shakeRemaining <= 0) state.shakeMagnitude = 0;
  scheduleDrawScene();
}

function initializeSettings() {
  renderSettings();
  applyResolution();
}

initializeSettings();
showScreen("home");
setConnection("Not connected");
drawScene();
if (state.sessionToken && state.sessionCode) {
  connect({ type: "resume", token: state.sessionToken, code: state.sessionCode });
}