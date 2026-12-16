const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const Module = require("node:module");
const test = require("node:test");

const root = join(__dirname, "..");

/*
 * PC-003で使ったVM/DOMハーネスをそのまま再利用する。PC-004の実装APIだけ
 * を追加で露出させるため、既存テストの実行本体を無効化してfactoryを読む。
 * 実装APIがまだない段階でも、テストファイル自体は読み込めるようにする。
 */
function loadCounterHarnessFactory() {
  let source = readFileSync(join(__dirname, "game-results.test.js"), "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/^test\(/gm, "void(");
  const marker = "  exportBackup\n};`";
  const replacement = `  exportBackup,
  getDailyPitchSummary: (...args) => typeof getDailyPitchSummary === "function"
    ? getDailyPitchSummary(...args)
    : undefined,
  setPlayerDailyLimit: (...args) => typeof setPlayerDailyLimit === "function"
    ? setPlayerDailyLimit(...args)
    : undefined,
  parseFixture: (text) => JSON.parse(text)
};\``;
  assert.ok(source.includes(marker), "PC-003ハーネスのAPI公開箇所が見つかりません");
  source = source.replace(marker, replacement);
  source += "\nmodule.exports = { createCounterHarness };\n";
  const loaded = new Module(join(__dirname, "game-results-harness-loader.js"), module);
  loaded.filename = join(__dirname, "game-results-harness-loader.js");
  loaded.paths = Module._nodeModulePaths(__dirname);
  loaded._compile(source, loaded.filename);
  return loaded.exports.createCounterHarness;
}

const createCounterHarness = loadCounterHarnessFactory();

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

const PLAYERS = [
  { id: "player-1", name: "同名投手", jersey: "1" },
  { id: "player-2", name: "同名投手", jersey: "2" },
  { id: "player-3", name: "第三投手", jersey: "3" }
];

function makeSide(side, playerIds, counts, order = null, overflow = null) {
  const ids = playerIds.map((_, index) => `${side}-${index + 1}`);
  const innings = counts.map((count) => [count]);
  return {
    current: counts[counts.length - 1] || 0,
    ids,
    names: counts.map(() => "同名投手"),
    refs: playerIds,
    order: order || [ids[ids.length - 1]],
    unassigned: counts.map(() => 0),
    innings,
    laps: counts.slice(),
    overflow
  };
}

function makeSnapshot({
  a = makeSide("A", ["player-1"], [0]),
  b = makeSide("B", ["player-2"], [0])
} = {}) {
  return {
    A: a.current,
    B: b.current,
    nameA: "同名チーム",
    nameB: "同名チーム",
    lapsA: a.laps,
    lapsB: b.laps,
    inning: 1,
    inningA: 1,
    inningB: 1,
    unassignedA: a.unassigned,
    unassignedB: b.unassigned,
    inningsA: a.innings,
    inningsB: b.innings,
    overflowA: a.overflow,
    overflowB: b.overflow,
    pitcherIdsA: a.ids,
    pitcherIdsB: b.ids,
    pitcherNamesA: a.names,
    pitcherNamesB: b.names,
    pitcherOrderA: a.order,
    pitcherOrderB: b.order,
    currentPitcherA: a.ids[a.ids.length - 1],
    currentPitcherB: b.ids[b.ids.length - 1],
    pitcherPlayerIdsA: a.refs,
    pitcherPlayerIdsB: b.refs
  };
}

function makeGame(id, date, options = {}) {
  return {
    id,
    meta: {
      id,
      date,
      teamA: "同名チーム",
      teamB: "同名チーム",
      scoreA: null,
      scoreB: null,
      memo: "",
      status: "saved",
      updatedAt: null
    },
    snapshot: makeSnapshot(options)
  };
}

function setupState(harness, {
  savedGames = [],
  date = "2026-12-15",
  activeA = makeSide("A", ["player-1"], [0]),
  activeB = makeSide("B", ["player-2"], [0])
} = {}) {
  const state = harness.api.getState();
  state.playerRegistry = harness.api.parseFixture(JSON.stringify(PLAYERS));
  state.playerRegistrySequence = 3;
  // まず保存可能な空履歴でVM内stateへ同期し、破損fixtureは同期後に注入する。
  state.savedGames = [];
  state.gameMeta = {
    id: "active-game",
    date,
    teamA: "同名チーム",
    teamB: "同名チーム",
    scoreA: null,
    scoreB: null,
    memo: "",
    status: "draft",
    updatedAt: null
  };
  state.activeGameId = state.gameMeta.id;
  Object.assign(
    state,
    harness.api.parseFixture(JSON.stringify(makeSnapshot({ a: activeA, b: activeB })))
  );
  // VM内JSON cloneを一度通し、savedGames/snapshotを実装側のplain objectとして扱う。
  const normalized = harness.api.setPlayerDailyLimit("player-3", "");
  assert.equal(normalized.ok, true);
  state.savedGames = harness.api.parseFixture(JSON.stringify(savedGames));
  return state;
}

function summary(harness, playerId, date) {
  const result = harness.api.getDailyPitchSummary(playerId, date);
  assert.ok(result && typeof result === "object", "日次集計APIの結果がありません");
  return result;
}

function setLimit(harness, playerId, raw) {
  const result = harness.api.setPlayerDailyLimit(playerId, raw);
  assert.ok(result && typeof result === "object", "日次上限APIの結果がありません");
  return result;
}

test("選択日が同じ全試合と進行中をplayerId別に合算し、999を越えても保持する", () => {
  const harness = createCounterHarness();
  const first = makeGame("game-1", "2026-12-15", {
    a: makeSide("A", ["player-1"], [999], ["A-1", "A-1"]),
    b: makeSide("B", ["player-2"], [10])
  });
  const second = makeGame("game-2", "2026-12-15", {
    a: makeSide("A", ["player-1"], [999]),
    b: makeSide("B", ["player-2"], [20])
  });
  const otherDate = makeGame("game-3", "2026-12-16", {
    a: makeSide("A", ["player-1"], [500]),
    b: makeSide("B", ["player-2"], [1])
  });
  const unknownDate = makeGame("game-4", null, {
    a: makeSide("A", ["player-1"], [700]),
    b: makeSide("B", ["player-2"], [2])
  });
  setupState(harness, {
    savedGames: [first, second, otherDate, unknownDate],
    activeA: makeSide("A", ["player-1"], [7]),
    activeB: makeSide("B", ["player-2"], [3])
  });
  assert.equal(setLimit(harness, "player-1", "2500").ok, true);

  const p1 = summary(harness, "player-1", "2026-12-15");
  const p2 = summary(harness, "player-2", "2026-12-15");
  const p3 = summary(harness, "player-3", "2026-12-15");

  assert.equal(p1.date, "2026-12-15");
  assert.equal(p1.total, 2005);
  assert.equal(p1.limit, 2500);
  assert.equal(p1.remaining, 495);
  assert.equal(p1.incomplete, true);
  assert.equal(p2.total, 33);
  assert.equal(p3.total, 0);
  assert.equal(summary(harness, "player-1", "2026-12-16").total, 500);
});

test("overflowは本人refがある記録だけ合算し、不明refを名前や順序から推測しない", () => {
  const knownOverflow = {
    count: 1,
    discarded: 0,
    laps: [30],
    unassigned: [0],
    innings: [[30]],
    pitcherIds: ["A-overflow"],
    pitcherNames: ["同名投手"],
    pitcherPlayerIds: ["player-2"]
  };
  const unknownOverflow = {
    ...knownOverflow,
    pitcherPlayerIds: ["legacy-unknown"],
    laps: [40],
    innings: [[40]]
  };
  const missingOverflow = {
    count: 1,
    discarded: 0,
    laps: [],
    unassigned: [],
    innings: [],
    pitcherIds: [],
    pitcherNames: [],
    pitcherPlayerIds: []
  };
  const harness = createCounterHarness();
  setupState(harness, {
    savedGames: [
      makeGame("known", "2026-12-15", {
        a: makeSide("A", ["player-1"], [5], ["A-1"], knownOverflow),
        b: makeSide("B", ["player-3"], [0])
      }),
      makeGame("unknown", "2026-12-15", {
        a: makeSide("A", ["player-1"], [6], ["A-1"], unknownOverflow),
        b: makeSide("B", ["player-3"], [0])
      }),
      makeGame("missing", "2026-12-15", {
        a: makeSide("A", ["player-1"], [1], ["A-1"], missingOverflow),
        b: makeSide("B", ["player-3"], [0])
      })
    ]
  });

  assert.equal(summary(harness, "player-2", "2026-12-15").total, 30);
  assert.equal(summary(harness, "player-3", "2026-12-15").total, 0);
  assert.equal(summary(harness, "player-1", "2026-12-15").total, 12);
  assert.equal(summary(harness, "player-1", "2026-12-15").incomplete, true);
});

test("同名選手でも左右の共通IDを混同せず、日付不明試合を選択日へ混ぜない", () => {
  const harness = createCounterHarness();
  setupState(harness, {
    savedGames: [
      makeGame("same-name", "2026-12-15", {
        a: makeSide("A", ["player-1"], [12]),
        b: makeSide("B", ["player-2"], [34])
      }),
      makeGame("unknown-date", null, {
        a: makeSide("A", ["player-1"], [56]),
        b: makeSide("B", ["player-2"], [78])
      })
    ]
  });
  assert.equal(summary(harness, "player-1", "2026-12-15").total, 12);
  assert.equal(summary(harness, "player-2", "2026-12-15").total, 34);
  assert.equal(summary(harness, "player-1", "2026-12-15").incomplete, true);
});

test("破損snapshotの999球超・非safeintegerは除外し、集計をincompleteにする", () => {
  const harness = createCounterHarness();
  setupState(harness, {
    savedGames: [
      makeGame("valid", "2026-12-15", {
        a: makeSide("A", ["player-1"], [5]),
        b: makeSide("B", ["player-2"], [0])
      }),
      makeGame("over-999", "2026-12-15", {
        a: makeSide("A", ["player-1"], [1000]),
        b: makeSide("B", ["player-2"], [0])
      }),
      makeGame("unsafe", "2026-12-15", {
        a: makeSide("A", ["player-1"], [Number.MAX_SAFE_INTEGER + 1]),
        b: makeSide("B", ["player-2"], [0])
      })
    ]
  });
  const result = summary(harness, "player-1", "2026-12-15");
  assert.equal(result.total, 5);
  assert.equal(result.incomplete, true);
});

test("未設定・正整数・到達・超過を区別し、超過後の投球記録を拒否しない", () => {
  const harness = createCounterHarness();
  setupState(harness, { activeA: makeSide("A", ["player-1"], [0]) });

  const unset = summary(harness, "player-1", "2026-12-15");
  assert.equal(unset.limit, null);
  assert.equal(unset.incomplete, false);
  for (const invalid of ["0", "-1", "1.5", "abc", "NaN", "100000"]) {
    if (invalid === "") {
      continue;
    }
    assert.equal(setLimit(harness, "player-1", invalid).ok, false, invalid);
  }
  assert.equal(setLimit(harness, "player-1", "3").ok, true);

  harness.element("plusA").emit("click");
  harness.element("plusA").emit("click");
  harness.element("plusA").emit("click");
  const reached = summary(harness, "player-1", "2026-12-15");
  assert.equal(reached.total, 3);
  assert.equal(reached.remaining, 0);
  assert.equal(reached.status, "reached");
  assert.equal(reached.incomplete, false);

  harness.element("plusA").emit("click");
  const exceeded = summary(harness, "player-1", "2026-12-15");
  assert.equal(exceeded.total, 4);
  assert.equal(exceeded.remaining, -1);
  assert.equal(exceeded.status, "exceeded");
  harness.element("undoA").emit("click");
  const cancelled = summary(harness, "player-1", "2026-12-15");
  assert.equal(cancelled.total, 3);
  assert.equal(cancelled.status, "reached");
  assert.equal(setLimit(harness, "player-1", "").ok, true);
  assert.equal(summary(harness, "player-1", "2026-12-15").status, "unlimited");
});

test("重複saved game IDは二重計上せず不完全として示す", () => {
  const harness = createCounterHarness();
  setupState(harness, {
    savedGames: [
      makeGame("duplicate", "2026-12-15", {
        a: makeSide("A", ["player-1"], [10]),
        b: makeSide("B", ["player-2"], [0])
      }),
      makeGame("duplicate", "2026-12-15", {
        a: makeSide("A", ["player-1"], [20]),
        b: makeSide("B", ["player-2"], [0])
      })
    ]
  });
  const result = summary(harness, "player-1", "2026-12-15");
  assert.equal(result.total, 10);
  assert.equal(result.incomplete, true);
});

test("試合日変更・履歴訂正・取消・リセットで日次集計を再計算する", () => {
  const harness = createCounterHarness();
  setupState(harness, {
    savedGames: [makeGame("history", "2026-12-15", {
      a: makeSide("A", ["player-1"], [100])
    })],
    activeA: makeSide("A", ["player-1"], [20])
  });
  assert.equal(setLimit(harness, "player-1", "500").ok, true);
  assert.equal(summary(harness, "player-1", "2026-12-15").total, 120);

  harness.element("gameInfoButton").emit("click");
  harness.element("gameDateInput").value = "2026-12-16";
  harness.element("saveGameInfo").emit("click");
  assert.equal(summary(harness, "player-1", "2026-12-15").total, 100);
  assert.equal(summary(harness, "player-1", "2026-12-16").total, 20);

  harness.api.openHistoryEdit(0, false);
  const dateInput = harness.element("historyEditFields").find((input) =>
    input.tagName === "INPUT" && input.dataset.historyMeta === "date"
  );
  assert.ok(dateInput);
  dateInput.value = "2026-12-16";
  harness.element("saveHistoryEdit").emit("click");
  assert.equal(summary(harness, "player-1", "2026-12-16").total, 120);

  harness.api.openHistoryEdit(0, false);
  const cancelledDate = harness.element("historyEditFields").find((input) =>
    input.tagName === "INPUT" && input.dataset.historyMeta === "date"
  );
  cancelledDate.value = "2026-12-17";
  harness.element("cancelHistoryEdit").emit("click");
  assert.equal(summary(harness, "player-1", "2026-12-16").total, 120);

  harness.element("allResetButton").emit("click");
  harness.element("confirmAllReset").emit("click");
  assert.equal(summary(harness, "player-1", "2026-12-16").total, 100);
});

test("日次上限の保存失敗は設定・メモリ・localStorageを変更しない", () => {
  const harness = createCounterHarness();
  setupState(harness);
  assert.equal(setLimit(harness, "player-1", "100").ok, true);
  const beforeState = clone(harness.api.getState());
  const beforeStorage = harness.storage.value;
  harness.storage.fail = true;
  const result = setLimit(harness, "player-1", "200");
  assert.equal(result.ok, false);
  assert.deepEqual(clone(harness.api.getState()), beforeState);
  assert.equal(harness.storage.value, beforeStorage);
});

test("初期選択で既存選手の日次上限を変更した保存失敗は無変更にする", () => {
  const existing = createCounterHarness();
  setupState(existing);
  const existingBefore = clone(existing.api.getState());
  const existingStorage = existing.storage.value;
  existing.storage.fail = true;
  existing.api.openPlayerSelectDialog("A");
  existing.element("playerRegistrySelect").value = "player-3";
  existing.element("playerRegistryDailyLimit").value = "75";
  existing.api.confirmPlayerSelect();
  existing.api.flushSave();
  assert.deepEqual(clone(existing.api.getState()), existingBefore);
  assert.equal(existing.storage.value, existingStorage);
});

test("新規選手登録と日次上限の保存失敗はregistryを無変更にする", () => {
  const created = createCounterHarness();
  setupState(created);
  const createdBefore = clone(created.api.getState());
  const createdStorage = created.storage.value;
  created.storage.fail = true;
  created.api.openPlayerSelectDialog("A");
  created.element("playerRegistrySelect").value = "__new__";
  created.element("playerRegistryName").value = "保存失敗選手";
  created.element("playerRegistryDailyLimit").value = "75";
  created.api.confirmPlayerSelect();
  created.api.flushSave();
  assert.deepEqual(clone(created.api.getState()), createdBefore);
  assert.equal(created.storage.value, createdStorage);
});

test("投手交代で選手と日次上限を変更した保存失敗は進行を無変更にする", () => {
  const changed = createCounterHarness();
  setupState(changed, { activeA: makeSide("A", ["player-1"], [1]) });
  const changedBefore = clone(changed.api.getState());
  const changedStorage = changed.storage.value;
  changed.storage.fail = true;
  changed.element("changeA").emit("click");
  changed.element("playerChangeTarget").value = "__new__";
  changed.element("playerChangeNameInput").value = "交代保存失敗";
  changed.element("playerChangeDailyLimitInput").value = "75";
  changed.element("confirmPlayerChange").emit("click");
  changed.api.flushSave();
  assert.deepEqual(clone(changed.api.getState()), changedBefore);
  assert.equal(changed.storage.value, changedStorage);
});

test("PC-003バックアップを復元でき、日次設定を含むバックアップ往復で再計算する", () => {
  const harness = createCounterHarness();
  setupState(harness, {
    savedGames: [makeGame("saved", "2026-12-15", {
      a: makeSide("A", ["player-1"], [999])
    })],
    activeA: makeSide("A", ["player-1"], [1])
  });
  assert.equal(setLimit(harness, "player-1", "1000").ok, true);
  const backup = JSON.stringify(harness.api.createBackupPayload());
  const expected = summary(harness, "player-1", "2026-12-15");

  assert.equal(setLimit(harness, "player-1", "2000").ok, true);
  assert.equal(harness.api.importBackupText(backup), true);
  const restored = summary(harness, "player-1", "2026-12-15");
  assert.equal(restored.total, expected.total);
  assert.equal(restored.limit, 1000);

  const oldPc003 = JSON.parse(backup);
  oldPc003.state.playerRegistry.forEach((player) => delete player.dailyLimit);
  assert.equal(harness.api.importBackupText(JSON.stringify(oldPc003)), true);
  assert.equal(summary(harness, "player-1", "2026-12-15").limit, null);
});

test("終了保存と次試合後も選択日を基準に一度だけ再計算する", () => {
  const harness = createCounterHarness();
  setupState(harness, {
    activeA: makeSide("A", ["player-1"], [999]),
    activeB: makeSide("B", ["player-2"], [1])
  });
  assert.equal(setLimit(harness, "player-1", "2000").ok, true);
  const selectedDate = harness.api.getState().gameMeta.date;
  harness.element("gameInfoButton").emit("click");
  harness.element("gameDateInput").value = selectedDate;
  harness.element("saveGameAndNext").emit("click");
  assert.equal(summary(harness, "player-1", selectedDate).total, 999);

  // 次試合の既定日は端末今日のため、選択日を明示的に前試合へ合わせる。
  harness.element("gameInfoButton").emit("click");
  harness.element("gameDateInput").value = selectedDate;
  harness.element("saveGameInfo").emit("click");

  selectRegistryPlayerForTest(harness, "A", "player-1");
  harness.element("plusA").emit("click");
  const total = summary(harness, "player-1", selectedDate);
  assert.equal(total.total, 1000);
  assert.equal(total.limit, 2000);
});

function selectRegistryPlayerForTest(harness, side, playerId) {
  harness.api.openPlayerSelectDialog(side);
  harness.element("playerRegistrySelect").value = playerId;
  harness.api.confirmPlayerSelect();
}
