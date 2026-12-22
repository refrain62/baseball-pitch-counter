const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const counterSource = readFileSync(
  join(__dirname, "..", "public", "counter", "counter.js"),
  "utf8"
);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

class FakeElement {
  constructor(tagName = "div", id = "") {
    this.tagName = tagName.toUpperCase();
    this.id = id;
    this.dataset = {};
    this.children = [];
    this.listeners = new Map();
    this.classList = {
      add: (...names) => names.forEach((name) => this._classes.add(name)),
      remove: (...names) => names.forEach((name) => this._classes.delete(name)),
      toggle: (name, force) => {
        const next = force === undefined ? !this._classes.has(name) : force;
        if (next) {
          this._classes.add(name);
        } else {
          this._classes.delete(name);
        }
        return next;
      },
      contains: (name) => this._classes.has(name)
    };
    this._classes = new Set();
    this.hidden = false;
    this.disabled = false;
    this.open = false;
    this.value = "";
    this.textContent = "";
    this.style = {};
    this.clicked = false;
  }

  get options() {
    return this.children;
  }

  addEventListener(type, handler) {
    const handlers = this.listeners.get(type) || [];
    handlers.push(handler);
    this.listeners.set(type, handlers);
  }

  emit(type, event = {}) {
    const nextEvent = {
      target: this,
      currentTarget: this,
      preventDefault: () => undefined,
      ...event
    };
    (this.listeners.get(type) || []).forEach((handler) => {
      handler(nextEvent);
    });
  }

  click() {
    this.clicked = true;
    this.emit("click");
  }

  appendChild(child) {
    this.children.push(child);
    return child;
  }

  append(...children) {
    children.forEach((child) => this.appendChild(child));
  }

  replaceChildren(...children) {
    this.children = [];
    this.append(...children);
  }

  findAll(predicate) {
    const result = [];
    for (const child of this.children) {
      if (predicate(child)) {
        result.push(child);
      }
      if (typeof child.findAll === "function") {
        result.push(...child.findAll(predicate));
      }
    }
    return result;
  }

  find(predicate) {
    return this.findAll(predicate)[0] || null;
  }

  querySelectorAll(selector) {
    if (selector === "input") {
      return this.findAll((child) => child.tagName === "INPUT");
    }
    if (selector === "details[open]") {
      return this.findAll((child) => child.tagName === "DETAILS" && child.open);
    }
    if (selector === "[data-pitcher-total]") {
      return this.findAll((child) => child.dataset.pitcherTotal !== undefined);
    }
    if (selector === ".inning-chip-count") {
      return this.findAll((child) => child._classes.has("inning-chip-count"));
    }
    const classMatch = /^\.([\w-]+)$/.exec(selector);
    if (classMatch) {
      return this.findAll((child) => child._classes.has(classMatch[1]));
    }
    const dataMatch = /^\[data-([\w-]+)(?:="([^"]*)")?\]$/.exec(selector);
    if (dataMatch) {
      const key = dataMatch[1].replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
      return this.findAll((child) =>
        child.dataset[key] !== undefined &&
        (dataMatch[2] === undefined || String(child.dataset[key]) === dataMatch[2])
      );
    }
    return [];
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  closest() {
    return this;
  }

  setAttribute(name, value) {
    this[name] = String(value);
  }

  removeAttribute(name) {
    delete this[name];
  }

  focus() {}

  showModal() {
    this.open = true;
  }

  close() {
    this.open = false;
  }

  animate() {
    return {
      cancel() {},
      addEventListener() {}
    };
  }

  remove() {
    this.removed = true;
  }
}

function createCounterHarness(saved = null, options = {}) {
  const elements = new Map();
  const make = (id, tagName = "div") => {
    const existing = elements.get(id);
    if (existing) {
      return existing;
    }
    const element = new FakeElement(tagName, id);
    elements.set(id, element);
    return element;
  };

  const dataButton = (id, dataKey, value) => {
    const button = make(id, "button");
    button.dataset[dataKey] = value;
    return button;
  };
  const plusA = dataButton("plusA", "plus", "A");
  const plusB = dataButton("plusB", "plus", "B");
  const undoA = dataButton("undoA", "undo", "A");
  const undoB = dataButton("undoB", "undo", "B");
  const changeA = dataButton("changeA", "changePlayer", "A");
  const changeB = dataButton("changeB", "changePlayer", "B");
  const resetA = dataButton("resetA", "reset", "A");
  const resetB = dataButton("resetB", "reset", "B");
  const selectA = dataButton("selectA", "selectPitcher", "A");
  const selectB = dataButton("selectB", "selectPitcher", "B");
  const inningSelectA = dataButton("inningSelectA", "inningSelect", "A");
  const inningSelectB = dataButton("inningSelectB", "inningSelect", "B");
  const inningMinus = dataButton("inningMinus", "inningStep", "-1");
  const inningPlus = dataButton("inningPlus", "inningStep", "1");
  const extensionMinus = dataButton("extensionMinus", "extensionStep", "-1");
  const extensionPlus = dataButton("extensionPlus", "extensionStep", "1");

  const storage = {
    value: saved ? JSON.stringify(saved) : null,
    fail: false,
    getItem: () => storage.value,
    setItem: (_key, value) => {
      if (storage.fail) {
        throw new Error("storage unavailable");
      }
      storage.value = value;
    }
  };
  const documentListeners = new Map();
  const windowListeners = new Map();
  const body = new FakeElement("body");
  const downloads = [];
  let nextTimer = 1;
  const timers = new Map();
  const navigator = {
    standalone: false,
    userAgent: "",
    vibrate: () => undefined,
    serviceWorker: undefined,
    clipboard: undefined
  };
  const window = {
    location: { search: "" },
    navigator,
    addEventListener: (type, handler) => {
      const handlers = windowListeners.get(type) || [];
      handlers.push(handler);
      windowListeners.set(type, handlers);
    },
    emit: (type, event = {}) => {
      (windowListeners.get(type) || []).forEach((handler) => handler(event));
    },
    clearTimeout: (id) => timers.delete(id),
    setTimeout: (handler) => {
      const id = nextTimer++;
      timers.set(id, handler);
      return id;
    },
    matchMedia: () => ({ matches: false }),
    confirm: () => options.confirm !== false
  };
  const document = {
    visibilityState: "visible",
    body,
    getElementById: (id) => elements.get(id) || make(id),
    createElement: (tagName) => {
      const element = new FakeElement(tagName);
      if (tagName.toLowerCase() === "a") {
        Object.defineProperty(element, "click", {
          value: () => {
            element.clicked = true;
            downloads.push(element);
          }
        });
      }
      return element;
    },
    addEventListener: (type, handler) => {
      const handlers = documentListeners.get(type) || [];
      handlers.push(handler);
      documentListeners.set(type, handlers);
    },
    emit: (type, event = {}) => {
      (documentListeners.get(type) || []).forEach((handler) => {
        handler({ preventDefault: () => undefined, ...event });
      });
    },
    querySelectorAll: (selector) => {
      const bySelector = {
        "[data-plus]": [plusA, plusB],
        "[data-undo]": [undoA, undoB],
        "[data-change-player]": [changeA, changeB],
        "[data-reset]": [resetA, resetB],
        "[data-select-pitcher]": [selectA, selectB],
        "[data-inning-select]": [inningSelectA, inningSelectB],
        "[data-inning-step]": [inningMinus, inningPlus],
        "[data-extension-step]": [extensionMinus, extensionPlus]
      };
      return bySelector[selector] || [];
    }
  };
  const urlApi = {
    createObjectURL: () => "blob:game-results-test",
    revokeObjectURL: () => undefined
  };
  class FakeFileReader {
    addEventListener() {}
    readAsText() {}
  }
  const context = {
    console: { warn: () => undefined },
    document,
    localStorage: storage,
    navigator,
    window,
    fetch: async () => ({ ok: false, status: 404 }),
    URLSearchParams,
    setTimeout: window.setTimeout,
    Blob,
    URL: urlApi,
    FileReader: FakeFileReader
  };
  const executable = `${counterSource}
;globalThis.__test = {
  getState: () => state,
  getLastSaveError: () => lastSaveError,
  registerPlayer,
  createRegistryId,
  normalizePlayerRegistry,
  persistStateObject,
  flushSave,
  createBackupPayload,
  importBackupText,
  validateBackupState: (candidate) => validateBackupState(JSON.parse(JSON.stringify(candidate))),
  saveGameInfoOnly,
  saveGameAndNext,
  openPlayerSelectDialog,
  confirmPlayerSelect,
  openHistoryEdit,
  saveHistoryEdit,
  switchPitcher,
  captureGameSnapshot,
  exportBackup
};`;
  vm.runInNewContext(executable, context);

  const runTimers = () => {
    const callbacks = [...timers.values()];
    timers.clear();
    callbacks.forEach((callback) => callback());
  };

  return {
    context,
    storage,
    window,
    downloads,
    element: (id) => elements.get(id) || make(id),
    emitDocument: (type, event) => document.emit(type, event),
    runTimers,
    get api() {
      return context.__test;
    }
  };
}

function legacyState(overrides = {}) {
  return {
    A: 0,
    B: 0,
    nameA: "1塁側",
    nameB: "3塁側",
    lapsA: [0],
    lapsB: [0],
    inning: 1,
    inningA: 1,
    inningB: 1,
    unassignedA: [0],
    unassignedB: [0],
    inningsA: [[0]],
    inningsB: [[0]],
    pitcherIdsA: ["A-1"],
    pitcherIdsB: ["B-1"],
    pitcherOrderA: ["A-1"],
    pitcherOrderB: ["B-1"],
    currentPitcherA: "A-1",
    currentPitcherB: "B-1",
    pitcherNamesA: [""],
    pitcherNamesB: [""],
    ...overrides
  };
}

function setGameInfo(harness, values = {}) {
  harness.element("gameDateInput").value = values.date ?? "2026-12-15";
  harness.element("gameTeamAInput").value = values.teamA ?? "青空高校";
  harness.element("gameTeamBInput").value = values.teamB ?? "河川敷高校";
  harness.element("gameScoreAInput").value = values.scoreA ?? "3";
  harness.element("gameScoreBInput").value = values.scoreB ?? "2";
  harness.element("gameMemoInput").value = values.memo ?? "練習試合";
}

function selectRegistryPlayer(harness, side, playerId) {
  harness.api.openPlayerSelectDialog(side);
  harness.element("playerRegistrySelect").value = playerId;
  harness.api.confirmPlayerSelect();
}

function fullBackupState(harness) {
  return clone(harness.api.createBackupPayload().state);
}

test("試合情報を保存し、終了保存で独立スナップショットと次試合を作る", () => {
  const harness = createCounterHarness();
  harness.element("gameInfoButton").emit("click");
  setGameInfo(harness);
  harness.element("saveGameInfo").emit("click");
  harness.element("plusA").emit("click");
  harness.element("plusA").emit("click");
  harness.api.flushSave();

  const beforeFinish = clone(harness.api.getState());
  assert.equal(beforeFinish.gameMeta.teamA, "青空高校");
  assert.equal(beforeFinish.gameMeta.scoreA, 3);
  assert.equal(beforeFinish.A, 2);

  setGameInfo(harness);
  harness.element("saveGameAndNext").emit("click");
  const afterFinish = harness.api.getState();
  assert.equal(afterFinish.savedGames.length, 1);
  assert.equal(afterFinish.savedGames[0].meta.status, "saved");
  assert.equal(afterFinish.savedGames[0].snapshot.A, 2);
  assert.equal(afterFinish.savedGames[0].snapshot.gameMeta, undefined);
  assert.equal(afterFinish.A, 0);
  assert.equal(afterFinish.B, 0);
  assert.notEqual(afterFinish.activeGameId, afterFinish.savedGames[0].id);
  assert.ok(afterFinish.playerRegistry.length >= 2);
  assert.equal(JSON.parse(harness.storage.value).savedGames.length, 1);
});

test("履歴の閲覧は読み取り専用で、明示訂正は進行中試合を保持する", () => {
  const harness = createCounterHarness();
  harness.element("plusA").emit("click");
  harness.element("plusA").emit("click");
  harness.element("gameInfoButton").emit("click");
  setGameInfo(harness, { memo: "保存前" });
  harness.element("saveGameAndNext").emit("click");
  harness.element("plusB").emit("click");
  harness.element("plusB").emit("click");
  const progressBeforeEdit = clone(harness.api.getState());

  harness.element("gameHistoryButton").emit("click");
  const historyItem = harness.element("gameHistoryList").children[0];
  assert.ok(historyItem);
  const historyButtons = historyItem.findAll((child) => child.tagName === "BUTTON");
  assert.equal(historyButtons.length, 2);
  historyButtons[0].emit("click");
  assert.equal(harness.element("saveHistoryEdit").hidden, true);
  assert.equal(
    harness.element("historyEditFields").querySelectorAll("input").every((input) => input.disabled),
    true
  );
  harness.element("closeHistoryEdit").emit("click");

  historyButtons[1].emit("click");
  const countInput = harness.element("historyEditFields").find((input) =>
    input.tagName === "INPUT" &&
    input.dataset.historySide === "A" &&
    input.dataset.historyCount === "inning"
  );
  assert.ok(countInput);
  countInput.value = "7";
  harness.element("saveHistoryEdit").emit("click");

  const afterEdit = harness.api.getState();
  assert.equal(afterEdit.savedGames[0].snapshot.inningsA[0][0], 7);
  assert.equal(afterEdit.savedGames[0].snapshot.A, 7);
  assert.equal(afterEdit.B, progressBeforeEdit.B);
  assert.equal(afterEdit.gameMeta.id, progressBeforeEdit.gameMeta.id);
  assert.deepEqual(clone(afterEdit.inningsB), progressBeforeEdit.inningsB);
});

test("共通選手IDを試合間で再利用し、同一試合の両側・同側重複を拒否する", () => {
  const harness = createCounterHarness();
  harness.element("selectA").emit("click");
  harness.element("playerRegistryName").value = "共通投手";
  harness.element("playerRegistryJersey").value = "18";
  harness.element("playerRegistrySelect").value = "__new__";
  harness.element("confirmPlayerSelect").emit("click");
  harness.element("plusA").emit("click");
  const firstGame = harness.api.getState();
  const sharedId = firstGame.pitcherPlayerIdsA[0];
  assert.equal(firstGame.playerRegistry.find((player) => player.id === sharedId).name, "共通投手");

  harness.element("gameInfoButton").emit("click");
  setGameInfo(harness, { teamA: "Aチーム", teamB: "Bチーム" });
  harness.element("saveGameAndNext").emit("click");
  const nextGame = harness.api.getState();
  assert.equal(nextGame.savedGames[0].snapshot.pitcherPlayerIdsA[0], sharedId);

  selectRegistryPlayer(harness, "A", "player-1");
  selectRegistryPlayer(harness, "B", sharedId);
  assert.equal(harness.api.getState().pitcherPlayerIdsB[0], sharedId);

  harness.element("plusA").emit("click");
  harness.element("changeA").emit("click");
  harness.element("playerChangeTarget").value = "__new__";
  harness.element("playerChangeNameInput").value = "別投手";
  harness.element("confirmPlayerChange").emit("click");
  const current = harness.api.getState();
  const secondAIndex = current.pitcherPlayerIdsA.length - 1;
  harness.api.openPlayerSelectDialog("A");
  harness.element("playerRegistrySelect").value = sharedId;
  harness.element("confirmPlayerSelect").emit("click");
  assert.notEqual(current.pitcherPlayerIdsA[secondAIndex], sharedId);
  assert.match(harness.element("playerSelectError").textContent, /同じ試合/);

  harness.api.openPlayerSelectDialog("A");
  assert.equal(
    harness.element("playerRegistrySelect").children.some((option) => option.value === sharedId),
    false
  );
});

test("保存済みの2人目投手を次試合の交代先へ共通IDで再利用できる", () => {
  const harness = createCounterHarness();
  harness.element("plusA").emit("click");
  harness.element("changeA").emit("click");
  harness.element("playerChangeTarget").value = "__new__";
  harness.element("playerChangeNameInput").value = "保存済みP2";
  harness.element("confirmPlayerChange").emit("click");
  const firstGameState = harness.api.getState();
  const p1Id = firstGameState.pitcherPlayerIdsA[0];
  const p2Id = firstGameState.pitcherPlayerIdsA[1];

  harness.element("gameInfoButton").emit("click");
  setGameInfo(harness, { teamA: "第1試合A", teamB: "第1試合B" });
  harness.element("saveGameAndNext").emit("click");

  // 終了保存直後は前試合の現在投手が引き継がれるため、先発を明示的に選び直す。
  selectRegistryPlayer(harness, "A", p1Id);
  harness.element("plusA").emit("click");
  harness.element("changeA").emit("click");
  const candidateOptions = harness.element("playerChangeTarget").children;
  assert.equal(
    candidateOptions.some((option) => option.value === p2Id),
    true,
    "保存済みregistry選手を交代候補へ表示する"
  );
  harness.element("playerChangeTarget").value = p2Id;
  harness.element("confirmPlayerChange").emit("click");

  const secondGameState = harness.api.getState();
  assert.equal(secondGameState.pitcherPlayerIdsA[0], p1Id);
  assert.equal(secondGameState.pitcherPlayerIdsA[1], p2Id);
});

test("次試合でA/Bを入れ替えても既存registryの共通選手IDを再利用できる", () => {
  const harness = createCounterHarness();
  harness.element("selectA").emit("click");
  harness.element("playerRegistryName").value = "P1";
  harness.element("playerRegistrySelect").value = "__new__";
  harness.element("confirmPlayerSelect").emit("click");
  const p1Id = harness.api.getState().pitcherPlayerIdsA[0];

  harness.element("selectB").emit("click");
  harness.element("playerRegistryName").value = "Q1";
  harness.element("playerRegistrySelect").value = "__new__";
  harness.element("confirmPlayerSelect").emit("click");
  const q1Id = harness.api.getState().pitcherPlayerIdsB[0];

  harness.element("gameInfoButton").emit("click");
  setGameInfo(harness, { teamA: "第1試合A", teamB: "第1試合B" });
  harness.element("saveGameAndNext").emit("click");
  const nextGame = harness.api.getState();
  assert.equal(nextGame.savedGames[0].snapshot.pitcherPlayerIdsA[0], p1Id);
  assert.equal(nextGame.savedGames[0].snapshot.pitcherPlayerIdsB[0], q1Id);
  assert.notEqual(nextGame.pitcherPlayerIdsA[0], p1Id);
  assert.notEqual(nextGame.pitcherPlayerIdsB[0], q1Id);

  selectRegistryPlayer(harness, "A", q1Id);
  selectRegistryPlayer(harness, "B", p1Id);
  assert.equal(harness.api.getState().pitcherPlayerIdsA[0], q1Id);
  assert.equal(harness.api.getState().pitcherPlayerIdsB[0], p1Id);
});

test("旧v3で日付がない試合はnullを維持し、時刻から推定しない", () => {
  const harness = createCounterHarness(legacyState());
  const meta = harness.api.getState().gameMeta;
  assert.equal(meta.date, null);
  assert.equal(meta.status, "draft");
  assert.equal(harness.api.getState().activeGameId, meta.id);
});

test("ID採番は破損したMAX_SAFE_INTEGERから安全な範囲へ復帰する", () => {
  const harness = createCounterHarness(legacyState({
    playerRegistry: [{ id: "player-1000000000", name: "既存", jersey: "" }],
    playerRegistrySequence: Number.MAX_SAFE_INTEGER,
    pitcherPlayerIdsA: ["player-1000000000"],
    pitcherPlayerIdsB: ["player-1000000000"]
  }));
  const state = harness.api.getState();
  assert.notEqual(state.pitcherPlayerIdsB[0], state.pitcherPlayerIdsA[0]);
  const player = harness.api.registerPlayer("新規", "1");
  assert.ok(player);
  assert.match(player.id, /^player-\d+$/);
  assert.ok(Number.isSafeInteger(Number(player.id.slice("player-".length))));
  assert.ok(Number(player.id.slice("player-".length)) <= 1_000_000_000);
  assert.equal(new Set(state.playerRegistry.map((entry) => entry.id)).size, state.playerRegistry.length);
});

test("100人上限のoverflowでも投手IDと共通選手参照の切出し位置をそろえる", () => {
  const registry = Array.from({ length: 1001 }, (_, index) => ({
    id: `registry-${index + 1}`,
    name: `選手${index + 1}`,
    jersey: ""
  }));
  const harness = createCounterHarness(legacyState({
    playerRegistry: registry,
    pitcherIdsA: Array.from({ length: 1000 }, (_, index) => `A-${index + 1}`),
    pitcherNamesA: Array.from({ length: 1000 }, (_, index) => `投手${index + 1}`),
    pitcherPlayerIdsA: Array.from({ length: 1000 }, (_, index) => `registry-${index + 1}`),
    pitcherOrderA: ["A-1000"],
    currentPitcherA: "A-1000",
    lapsA: Array(1000).fill(0),
    unassignedA: Array(1000).fill(0),
    inningsA: Array.from({ length: 1000 }, () => [0]),
    pitcherPlayerIdsB: ["registry-1001"]
  }));
  const state = harness.api.getState();
  assert.equal(state.pitcherIdsA.length, 100);
  assert.equal(state.pitcherIdsA[0], "A-901");
  assert.equal(state.pitcherPlayerIdsA[0], "registry-901");
  assert.equal(state.pitcherPlayerIdsA[99], "registry-1000");
  assert.equal(state.overflowA.pitcherIds[0], "A-1");
  assert.equal(state.overflowA.pitcherPlayerIds[0], "registry-1");
  assert.equal(state.overflowA.pitcherPlayerIds[899], "registry-900");
});

test("バックアップ往復は履歴・登録簿・進行中状態を復元し、壊れたJSONは無変更で拒否する", () => {
  const harness = createCounterHarness();
  harness.element("plusA").emit("click");
  harness.element("gameInfoButton").emit("click");
  setGameInfo(harness, { memo: "バックアップ対象" });
  harness.element("saveGameAndNext").emit("click");
  harness.element("plusB").emit("click");
  const backupText = JSON.stringify(harness.api.createBackupPayload());
  const before = clone(harness.api.getState());

  harness.element("plusB").emit("click");
  assert.equal(harness.api.importBackupText(backupText), true);
  assert.deepEqual(clone(harness.api.getState()), before);

  const storageBeforeBroken = harness.storage.value;
  const stateBeforeBroken = clone(harness.api.getState());
  assert.equal(harness.api.importBackupText("{not-json"), false);
  assert.deepEqual(clone(harness.api.getState()), stateBeforeBroken);
  assert.equal(harness.storage.value, storageBeforeBroken);

  harness.element("exportBackupButton").emit("click");
  assert.equal(harness.downloads.length, 1);
  assert.equal(harness.downloads[0].download, "pitch-counter-backup.json");
});

test("最小構造や不正なactive/saved snapshotを復元せず既存データを保護する", () => {
  const harness = createCounterHarness();
  harness.element("plusA").emit("click");
  const before = clone(harness.api.getState());
  const storageBefore = harness.storage.value;
  const minimal = {
    format: "pitch-counter-backup-v1",
    state: { playerRegistry: [], savedGames: [], gameMeta: {} }
  };
  assert.equal(harness.api.importBackupText(JSON.stringify(minimal)), false);
  assert.deepEqual(clone(harness.api.getState()), before);
  assert.equal(harness.storage.value, storageBefore);

  const activeMissing = fullBackupState(harness);
  delete activeMissing.pitcherPlayerIdsA;
  assert.equal(harness.api.importBackupText(JSON.stringify({ format: "pitch-counter-backup-v1", state: activeMissing })), false);

  const activeUnknownRef = fullBackupState(harness);
  activeUnknownRef.pitcherPlayerIdsA[0] = "missing-player";
  assert.equal(harness.api.importBackupText(JSON.stringify({ format: "pitch-counter-backup-v1", state: activeUnknownRef })), false);

  const valid = fullBackupState(harness);
  const baseSnapshot = clone(harness.api.captureGameSnapshot(harness.api.getState()));
  valid.savedGames = [{
    id: "saved-1",
    meta: { ...clone(valid.gameMeta), id: "saved-1", status: "saved" },
    snapshot: baseSnapshot
  }];
  const savedMissingArrays = clone(valid);
  delete savedMissingArrays.savedGames[0].snapshot.inningsA;
  assert.equal(harness.api.importBackupText(JSON.stringify({ format: "pitch-counter-backup-v1", state: savedMissingArrays })), false);

  const savedDuplicateSide = clone(valid);
  const sameId = savedDuplicateSide.savedGames[0].snapshot.pitcherPlayerIdsA[0];
  savedDuplicateSide.savedGames[0].snapshot.pitcherPlayerIdsA.push(sameId);
  assert.equal(harness.api.importBackupText(JSON.stringify({ format: "pitch-counter-backup-v1", state: savedDuplicateSide })), false);

  const savedBadCount = clone(valid);
  savedBadCount.savedGames[0].snapshot.inningsA[0][0] = 1000;
  assert.equal(harness.api.importBackupText(JSON.stringify({ format: "pitch-counter-backup-v1", state: savedBadCount })), false);

  const savedBadDate = clone(valid);
  savedBadDate.gameMeta.date = "2026-02-30";
  assert.equal(harness.api.importBackupText(JSON.stringify({ format: "pitch-counter-backup-v1", state: savedBadDate })), false);
  assert.deepEqual(clone(harness.api.getState()), before);
  assert.equal(harness.storage.value, storageBefore);
});

test("起動時は不正な保存済みsnapshotを除外し、正常な履歴を維持する", () => {
  const source = createCounterHarness();
  const base = fullBackupState(source);
  const snapshot = clone(source.api.captureGameSnapshot(source.api.getState()));
  const saved = {
    ...base,
    savedGames: [
      {
        id: "saved-valid",
        meta: { ...clone(base.gameMeta), id: "saved-valid", status: "saved" },
        snapshot
      },
      {
        id: "saved-invalid",
        meta: { ...clone(base.gameMeta), id: "saved-invalid", status: "saved" },
        snapshot: { ...snapshot, inningsA: [null] }
      }
    ]
  };

  const harness = createCounterHarness(saved);
  assert.deepEqual(
    clone(harness.api.getState().savedGames.map((game) => game.id)),
    ["saved-valid"]
  );
  assert.deepEqual(
    JSON.parse(harness.storage.value).savedGames.map((game) => game.id),
    ["saved-valid"]
  );
  assert.doesNotThrow(() => {
    harness.element("gameHistoryButton").emit("click");
    const buttons = harness.element("gameHistoryList").children[0]
      .findAll((child) => child.tagName === "BUTTON");
    buttons[0].emit("click");
  });
});

test("起動時の保存済み試合はMAX_SAVED_GAMES件を超えて読み込まない", () => {
  const source = createCounterHarness();
  const base = fullBackupState(source);
  const snapshot = clone(source.api.captureGameSnapshot(source.api.getState()));
  const saved = {
    ...base,
    savedGames: Array.from({ length: 101 }, (_, index) => ({
      id: `saved-${index + 1}`,
      meta: { ...clone(base.gameMeta), id: `saved-${index + 1}`, status: "saved" },
      snapshot: clone(snapshot)
    }))
  };

  const harness = createCounterHarness(saved);
  assert.equal(harness.api.getState().savedGames.length, 100);
  assert.equal(harness.api.getState().savedGames[99].id, "saved-100");
  assert.equal(JSON.parse(harness.storage.value).savedGames.length, 100);
});

test("バックアップ検証は危険な回数・配列不整合・参照不整合をimport前に拒否する", () => {
  const harness = createCounterHarness();
  const valid = fullBackupState(harness);
  assert.equal(harness.api.validateBackupState(valid), "");

  const expectInvalid = (candidate, label) => {
    const error = harness.api.validateBackupState(candidate);
    assert.notEqual(error, "", label);
  };

  const hugeActiveInning = clone(valid);
  hugeActiveInning.inningA = 1_000_000_000;
  expectInvalid(hugeActiveInning, "active inningA の巨大値を拒否する");

  const mismatchedUnassigned = clone(valid);
  mismatchedUnassigned.unassignedA = [];
  mismatchedUnassigned.inningsA = [[999]];
  expectInvalid(mismatchedUnassigned, "未設定分と回別配列の長さ不一致を拒否する");

  const duplicateIds = clone(valid);
  duplicateIds.pitcherIdsA = ["A-1", "A-1"];
  duplicateIds.pitcherNamesA = ["", ""];
  duplicateIds.pitcherPlayerIdsA = ["player-1", "player-2"];
  duplicateIds.pitcherOrderA = ["A-1", "A-1"];
  duplicateIds.unassignedA = [0, 0];
  duplicateIds.inningsA = [[0], [0]];
  expectInvalid(duplicateIds, "同側の投手ID重複を拒否する");

  const nonStringId = clone(valid);
  nonStringId.pitcherIdsA = ["A-1", 42];
  nonStringId.pitcherNamesA = ["", ""];
  nonStringId.pitcherPlayerIdsA = ["player-1", "player-2"];
  nonStringId.pitcherOrderA = ["A-1", 42];
  nonStringId.unassignedA = [0, 0];
  nonStringId.inningsA = [[0], [0]];
  expectInvalid(nonStringId, "非文字列の投手IDを拒否する");

  const emptyId = clone(valid);
  emptyId.pitcherIdsA = [""];
  emptyId.pitcherPlayerIdsA = ["player-1"];
  emptyId.currentPitcherA = "";
  expectInvalid(emptyId, "空の投手IDを拒否する");

  const invalidOrder = clone(valid);
  invalidOrder.pitcherOrderA = ["missing-pitcher"];
  expectInvalid(invalidOrder, "存在しない投手を登板順へ指定する値を拒否する");

  const mismatchedActiveGame = clone(valid);
  mismatchedActiveGame.activeGameId = "different-game";
  expectInvalid(mismatchedActiveGame, "activeGameId と gameMeta.id の不一致を拒否する");

  const withSavedGame = clone(valid);
  const savedSnapshot = clone(harness.api.captureGameSnapshot(harness.api.getState()));
  withSavedGame.savedGames = [{
    id: "saved-1",
    meta: { ...clone(withSavedGame.gameMeta), id: "saved-1", status: "saved" },
    snapshot: savedSnapshot
  }];
  withSavedGame.savedGames[0].snapshot.inningA = 1_000_000_000;
  expectInvalid(withSavedGame, "保存済みsnapshotの巨大なinningAを拒否する");

  const unknownTopKey = clone(valid);
  unknownTopKey.unexpected = "must not be projected into state";
  expectInvalid(unknownTopKey, "未知のトップレベルキーを拒否する");

  const oversizedRegistryField = clone(valid);
  oversizedRegistryField.playerRegistry[0].id = ` ${"x".repeat(64)} `;
  expectInvalid(oversizedRegistryField, "選手IDの空白と長さ超過を拒否する");

  const oversizedRegistryName = clone(valid);
  oversizedRegistryName.playerRegistry[0].name = "x".repeat(25);
  expectInvalid(oversizedRegistryName, "選手名の長さ超過を拒否する");

  const unsafeTopKey = clone(valid);
  Object.defineProperty(unsafeTopKey, "__proto__", {
    configurable: true,
    enumerable: true,
    value: { polluted: true },
    writable: true
  });
  expectInvalid(unsafeTopKey, "__proto__ を拒否する");
});

test("容量不足ではメモリ状態・保存状態を変更せず終了保存と次試合遷移を中止する", () => {
  const harness = createCounterHarness();
  harness.element("plusA").emit("click");
  setGameInfo(harness);
  const storageBefore = harness.storage.value;
  harness.storage.fail = true;
  const before = clone(harness.api.getState());
  assert.doesNotThrow(() => harness.element("saveGameAndNext").emit("click"));
  assert.deepEqual(clone(harness.api.getState()), before);
  assert.equal(harness.api.getLastSaveError(), "端末へ保存できませんでした。空き容量を確認してください。");
  assert.equal(harness.storage.value, storageBefore);

  harness.storage.fail = false;
  const oversized = { ...clone(harness.api.getState()), payload: "x".repeat(2_000_001) };
  const result = harness.api.persistStateObject(oversized);
  assert.equal(result.ok, false);
  assert.equal(harness.storage.value, storageBefore);
  assert.equal(harness.api.getState().savedGames.length, 0);
});

test("全リセットは履歴と選手登録簿を保持し、現在試合の情報だけを初期化する", () => {
  const harness = createCounterHarness();
  harness.element("selectA").emit("click");
  harness.element("playerRegistryName").value = "履歴選手";
  harness.element("playerRegistrySelect").value = "__new__";
  harness.element("confirmPlayerSelect").emit("click");
  harness.element("plusA").emit("click");
  const registeredId = harness.api.getState().pitcherPlayerIdsA[0];
  harness.element("gameInfoButton").emit("click");
  setGameInfo(harness, { teamA: "保存チームA", memo: "保存メモ" });
  harness.element("saveGameAndNext").emit("click");
  const historyCount = harness.api.getState().savedGames.length;
  const registryBefore = clone(harness.api.getState().playerRegistry);
  const savedId = harness.api.getState().savedGames[0].id;

  harness.element("plusB").emit("click");
  harness.element("allResetButton").emit("click");
  harness.element("confirmAllReset").emit("click");
  const state = harness.api.getState();
  assert.equal(state.A, 0);
  assert.equal(state.B, 0);
  assert.equal(state.nameA, "1塁側");
  assert.equal(state.nameB, "3塁側");
  assert.equal(state.gameMeta.status, "draft");
  assert.equal(state.gameMeta.scoreA, null);
  assert.equal(state.gameMeta.scoreB, null);
  assert.equal(state.gameMeta.memo, "");
  assert.notEqual(state.gameMeta.id, savedId);
  assert.equal(state.savedGames.length, historyCount);
  assert.deepEqual(clone(state.playerRegistry), registryBefore);
  assert.ok(state.playerRegistry.some((player) => player.id === registeredId));
});

test("登録簿上限で選手を黙って捨てず、登録を拒否する", () => {
  const registry = Array.from({ length: 1000 }, (_, index) => ({
    id: `registry-${index + 1}`,
    name: `選手${index + 1}`,
    jersey: ""
  }));
  const harness = createCounterHarness(legacyState({
    playerRegistry: registry,
    playerRegistrySequence: 1000,
    pitcherPlayerIdsA: ["registry-1"],
    pitcherPlayerIdsB: ["registry-2"]
  }));
  const state = harness.api.getState();
  const newPlayer = harness.api.registerPlayer("上限超過");
  assert.equal(newPlayer, null);
  assert.equal(state.playerRegistry.length, 1000);
});

test("履歴上限で古い試合を黙って捨てず、終了保存と遷移を拒否する", () => {
  const harness = createCounterHarness();
  const state = harness.api.getState();

  const validSnapshot = harness.api.captureGameSnapshot(state);
  state.savedGames = Array.from({ length: 100 }, (_, index) => ({
    id: `saved-${index + 1}`,
    meta: { ...clone(state.gameMeta), id: `saved-${index + 1}`, status: "saved" },
    snapshot: clone(validSnapshot)
  }));
  const before = clone(state);
  harness.element("plusA").emit("click");
  setGameInfo(harness);
  harness.element("saveGameAndNext").emit("click");
  assert.deepEqual(clone(harness.api.getState().savedGames), before.savedGames);
  assert.equal(harness.api.getState().A, before.A + 1);
  assert.equal(harness.element("gameInfoError").hidden, false);
  assert.match(harness.element("gameInfoError").textContent, /試合|上限/);
});
