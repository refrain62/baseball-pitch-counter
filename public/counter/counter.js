"use strict";

const STORAGE_KEY = "pitch-counter-state-v3";
const MAX_COUNT = 999;
const MAX_INNING = 99;
const MAX_PITCHERS = 100;
// 通常の履歴上限とは分け、破損した保存データによる巨大ループを防ぐ。
const MAX_SAVED_PITCHERS = 1000;
const MAX_ARCHIVED_PITCHERS = MAX_SAVED_PITCHERS - MAX_PITCHERS;
const MAX_PLAYER_REGISTRY = 1000;
const MAX_SAVED_GAMES = 100;
const GAME_COUNTER_KEYS = [
  "A", "B", "nameA", "nameB", "lapsA", "lapsB", "inning", "inningA", "inningB",
  "unassignedA", "unassignedB", "inningsA", "inningsB", "overflowA", "overflowB",
  "pitcherIdsA", "pitcherIdsB", "pitcherNamesA", "pitcherNamesB", "pitcherOrderA",
  "pitcherOrderB", "currentPitcherA", "currentPitcherB", "pitcherPlayerIdsA",
  "pitcherPlayerIdsB"
];
const MAX_NAME_LENGTH = 12;
const MAX_GAME_MEMO_LENGTH = 500;
const MAX_SCORE = 9999;
const MAX_DAILY_LIMIT = 99999;
const MAX_PLAYER_ID_SEQUENCE = 1_000_000_000;
// localStorage の破損データを JSON.parse する前に入力サイズを制限する。
const MAX_SAVED_STATE_LENGTH = 2_000_000;
const $ = (id) => document.getElementById(id);

let state = {
  A: 0,
  B: 0,
  nameA: "1塁側",
  nameB: "3塁側",
  lapsA: [],
  lapsB: [],
  inning: 1,
  inningA: 1,
  inningB: 1,
  unassignedA: [],
  unassignedB: [],
  inningsA: [],
  inningsB: [],
  overflowA: null,
  overflowB: null,
  // 投手固有IDと登板順を分離し、再登板時も同じ記録へ戻せるようにする。
  pitcherIdsA: null,
  pitcherIdsB: null,
  pitcherOrderA: null,
  pitcherOrderB: null,
  currentPitcherA: null,
  currentPitcherB: null,
  pitcherNamesA: null,
  pitcherNamesB: null,
  pitcherPlayerIdsA: null,
  pitcherPlayerIdsB: null,
  playerRegistry: null,
  playerRegistrySequence: 0,
  gameMeta: null,
  activeGameId: null,
  savedGames: []
};
let stateNeedsMigration = false;
let stateLoadedFromStorage = false;
let stateDataWarning = "";

function normalizeName(value, fallback) {
  if (typeof value !== "string") {
    return fallback;
  }

  return value.trim().slice(0, MAX_NAME_LENGTH) || fallback;
}

// 保存データのオブジェクトを暗黙変換せず、数値または数値文字列だけを受け入れる。
function toNumber(value) {
  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    return Number(value);
  }

  return NaN;
}

try {
  const savedText = localStorage.getItem(STORAGE_KEY);
  const saved = savedText && savedText.length <= MAX_SAVED_STATE_LENGTH
    ? JSON.parse(savedText)
    : null;

  if (savedText && savedText.length > MAX_SAVED_STATE_LENGTH) {
    stateNeedsMigration = true;
  }

  if (saved && typeof saved === "object" && !Array.isArray(saved)) {
    stateLoadedFromStorage = true;
    const savedInning = toNumber(saved.inning);
    stateNeedsMigration = stateNeedsMigration ||
      !Array.isArray(saved.unassignedA) ||
      !Array.isArray(saved.unassignedB) ||
      !Number.isInteger(savedInning) ||
      savedInning < 1 ||
      savedInning > MAX_INNING ||
      saved.inningA === undefined ||
      saved.inningB === undefined ||
      !Number.isInteger(toNumber(saved.inningA)) ||
      toNumber(saved.inningA) < 1 ||
      toNumber(saved.inningA) > MAX_INNING ||
      !Number.isInteger(toNumber(saved.inningB)) ||
      toNumber(saved.inningB) < 1 ||
      toNumber(saved.inningB) > MAX_INNING ||
      (!Array.isArray(saved.pitcherIdsA) && Array.isArray(saved.lapsA) && saved.lapsA.length > MAX_PITCHERS - 1) ||
      (!Array.isArray(saved.pitcherIdsB) && Array.isArray(saved.lapsB) && saved.lapsB.length > MAX_PITCHERS - 1) ||
      (Array.isArray(saved.inningsA) && saved.inningsA.length > MAX_PITCHERS) ||
      (Array.isArray(saved.inningsB) && saved.inningsB.length > MAX_PITCHERS) ||
      (Array.isArray(saved.lapsA) && saved.lapsA.length > MAX_SAVED_PITCHERS - 1) ||
      (Array.isArray(saved.lapsB) && saved.lapsB.length > MAX_SAVED_PITCHERS - 1) ||
      (Array.isArray(saved.unassignedA) && saved.unassignedA.length > MAX_SAVED_PITCHERS) ||
      (Array.isArray(saved.unassignedB) && saved.unassignedB.length > MAX_SAVED_PITCHERS) ||
      (Array.isArray(saved.inningsA) && saved.inningsA.length > MAX_SAVED_PITCHERS) ||
      (Array.isArray(saved.inningsB) && saved.inningsB.length > MAX_SAVED_PITCHERS);
    const initialState = state;
    state = Object.keys(initialState).reduce((next, key) => {
      next[key] = Object.prototype.hasOwnProperty.call(saved, key)
        ? saved[key]
        : initialState[key];
      return next;
    }, {});

    const normalizedNameA = normalizeName(state.nameA, "1塁側");
    const normalizedNameB = normalizeName(state.nameB, "3塁側");
    stateNeedsMigration = stateNeedsMigration ||
      normalizedNameA !== state.nameA ||
      normalizedNameB !== state.nameB;
    state.nameA = normalizedNameA;
    state.nameB = normalizedNameB;

    // 旧形式は両側で共有していた回を、初期値として引き継ぐ。
    if (saved.inningA === undefined) {
      state.inningA = savedInning;
    }
    if (saved.inningB === undefined) {
      state.inningB = savedInning;
    }
  }
} catch (error) {
  console.warn("Saved state could not be loaded", error);
}

function normalizeCount(value) {
  const count = toNumber(value);

  if (!Number.isFinite(count)) {
    return 0;
  }

  return Math.max(0, Math.min(MAX_COUNT, Math.floor(count)));
}

state.inning = Math.max(
  1,
  Math.min(MAX_INNING, Math.floor(toNumber(state.inning) || 1))
);

// 旧形式は回を共有していたため、初回だけ同じ回を両側へ引き継ぐ。
["A", "B"].forEach((side) => {
  const key = "inning" + side;
  const savedInning = toNumber(state[key]);

  state[key] = Number.isInteger(savedInning)
    ? Math.max(1, Math.min(MAX_INNING, savedInning))
    : state.inning;
});

function getCurrentInning(side) {
  return state["inning" + side];
}

/*
  v3 の lapsA/lapsB は投手ごとの合計だけを持つため、
  イニング配列がない保存データは「イニング未設定」として読み込む。
  未設定分とイニング配列の合計を laps と現在球数へ反映し、二重管理のずれを防ぐ。
*/
function normalizeSide(side) {
  const lapsKey = "laps" + side;
  const unassignedKey = "unassigned" + side;
  const inningsKey = "innings" + side;
  const overflowKey = "overflow" + side;
  const pitcherIdsKey = "pitcherIds" + side;
  const pitcherNamesKey = "pitcherNames" + side;
  const pitcherPlayerIdsKey = "pitcherPlayerIds" + side;
  const sourceLaps = Array.isArray(state[lapsKey]) ? state[lapsKey] : [];
  const sourceUnassigned = Array.isArray(state[unassignedKey])
    ? state[unassignedKey]
    : [];
  const sourceInnings = Array.isArray(state[inningsKey])
    ? state[inningsKey]
    : [];
  const sourceIds = Array.isArray(state[pitcherIdsKey])
    ? state[pitcherIdsKey]
    : [];
  const hasPitcherIdentity = Array.isArray(state[pitcherIdsKey]);
  const sourcePlayerCount = Math.max(1, hasPitcherIdentity
    ? Math.max(sourceIds.length, sourceUnassigned.length, sourceInnings.length)
    : Math.max(
      sourceLaps.length + 1,
      sourceUnassigned.length,
      sourceInnings.length
    ));
  const retainedStart = Math.max(0, sourcePlayerCount - MAX_SAVED_PITCHERS);
  const playerCount = Math.min(sourcePlayerCount, MAX_SAVED_PITCHERS);
  let rawLaps = sourceLaps.slice(
    retainedStart,
    Math.min(sourcePlayerCount - 1, sourceLaps.length)
  );
  let rawUnassigned = sourceUnassigned.slice(
    retainedStart,
    Math.min(sourcePlayerCount, sourceUnassigned.length)
  );
  let rawInnings = sourceInnings.slice(
    retainedStart,
    Math.min(sourcePlayerCount, sourceInnings.length)
  );
  const rawPitcherIds = sourceIds.slice(
    retainedStart,
    Math.min(sourcePlayerCount, sourceIds.length)
  );
  const sourceNames = Array.isArray(state[pitcherNamesKey])
    ? state[pitcherNamesKey]
    : [];
  const rawPitcherNames = sourceNames.slice(
    retainedStart,
    Math.min(sourcePlayerCount, sourceNames.length)
  );
  const sourcePlayerIds = Array.isArray(state[pitcherPlayerIdsKey])
    ? state[pitcherPlayerIdsKey]
    : [];
  const rawPitcherPlayerIds = sourcePlayerIds.slice(
    retainedStart,
    Math.min(sourcePlayerCount, sourcePlayerIds.length)
  );
  const overflowCount = Math.max(0, playerCount - MAX_PITCHERS);
  const discardedCount = Math.max(0, sourcePlayerCount - playerCount);
  const previousOverflow = state[overflowKey] && typeof state[overflowKey] === "object"
    ? state[overflowKey]
    : null;

  if (overflowCount > 0 || discardedCount > 0) {
    state[overflowKey] = {
      count: overflowCount,
      discarded: discardedCount,
      laps: rawLaps.slice(0, overflowCount),
      unassigned: rawUnassigned.slice(0, overflowCount),
      innings: rawInnings.slice(0, overflowCount),
      pitcherIds: rawPitcherIds.slice(0, overflowCount),
      pitcherNames: rawPitcherNames.slice(0, overflowCount),
      pitcherPlayerIds: rawPitcherPlayerIds.slice(0, overflowCount)
    };
    rawLaps = rawLaps.slice(overflowCount, playerCount - 1);
    rawUnassigned = rawUnassigned.slice(overflowCount, playerCount);
    rawInnings = rawInnings.slice(overflowCount, playerCount);
    stateNeedsMigration = true;
  } else if (previousOverflow) {
    const previousLaps = Array.isArray(previousOverflow.laps)
      ? previousOverflow.laps
      : [];
    const previousUnassigned = Array.isArray(previousOverflow.unassigned)
      ? previousOverflow.unassigned
      : [];
    const previousInnings = Array.isArray(previousOverflow.innings)
      ? previousOverflow.innings
      : [];
    const previousCount = toNumber(previousOverflow.count);
    const safePreviousCount = Number.isSafeInteger(previousCount) && previousCount > 0
      ? previousCount
      : 0;
    const previousSize = Math.max(
      previousLaps.length,
      previousUnassigned.length,
      previousInnings.length,
      safePreviousCount
    );
    const previousStart = Math.max(0, previousSize - MAX_ARCHIVED_PITCHERS);
    const discardedOverflow = Math.max(
      0,
      previousSize - MAX_ARCHIVED_PITCHERS
    );

    state[overflowKey] = {
      count: Math.min(MAX_ARCHIVED_PITCHERS, previousSize),
      discarded: (Number.isSafeInteger(toNumber(previousOverflow.discarded))
        ? Math.max(0, toNumber(previousOverflow.discarded))
        : 0) + discardedOverflow,
      laps: previousLaps.slice(previousStart),
      unassigned: previousUnassigned.slice(previousStart),
      innings: previousInnings.slice(previousStart),
      pitcherIds: Array.isArray(previousOverflow.pitcherIds)
        ? previousOverflow.pitcherIds.slice(previousStart)
        : [],
      pitcherNames: Array.isArray(previousOverflow.pitcherNames)
        ? previousOverflow.pitcherNames.slice(previousStart)
        : [],
      pitcherPlayerIds: Array.isArray(previousOverflow.pitcherPlayerIds)
        ? previousOverflow.pitcherPlayerIds.slice(previousStart)
        : []
    };

    if (discardedOverflow > 0) {
      stateNeedsMigration = true;
    }
  }

  const activePlayerCount = Math.min(playerCount, MAX_PITCHERS);
  const unassigned = [];
  const innings = [];

  for (let index = 0; index < activePlayerCount; index += 1) {
    const savedCounts = rawInnings[index];
    const legacyFallback = index < rawLaps.length
      ? normalizeCount(rawLaps[index])
      : normalizeCount(state[side]);
    const hasSavedParts =
      index < rawUnassigned.length ||
      Array.isArray(savedCounts);
    const savedUnassigned = hasSavedParts
      ? normalizeCount(rawUnassigned[index])
      : legacyFallback;
    const savedInnings = Array.isArray(savedCounts)
      ? savedCounts.slice(0, MAX_INNING).map(normalizeCount)
      : [];
    let remaining = MAX_COUNT;
    const safeUnassigned = Math.min(savedUnassigned, remaining);
    remaining -= safeUnassigned;
    const safeInnings = savedInnings.map((count) => {
      const safeCount = Math.min(count, remaining);
      remaining -= safeCount;
      return safeCount;
    });

    unassigned.push(safeUnassigned);
    innings.push(safeInnings);
  }

  // 旧形式では laps を残しつつ、未設定分とイニング配列の合計を正として同期する。
  state[unassignedKey] = unassigned;
  state[inningsKey] = innings;
  state[pitcherIdsKey] = rawPitcherIds.slice(
    overflowCount,
    overflowCount + Math.min(playerCount, MAX_PITCHERS)
  );
  state[pitcherNamesKey] = rawPitcherNames.slice(
    overflowCount,
    overflowCount + Math.min(playerCount, MAX_PITCHERS)
  );
  state[pitcherPlayerIdsKey] = rawPitcherPlayerIds.slice(
    overflowCount,
    overflowCount + Math.min(playerCount, MAX_PITCHERS)
  );
  state[lapsKey] = innings
    .map((counts, index) =>
      unassigned[index] + counts.reduce((total, count) => total + count, 0)
    );
  state[side] = unassigned[unassigned.length - 1] + innings[innings.length - 1]
    .reduce((total, count) => total + count, 0);
}

normalizeSide("A");
normalizeSide("B");

function normalizePitcherId(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim().slice(0, 64);
}

function resolvePitcherReference(value, ids) {
  const text = normalizePitcherId(value);

  if (text && ids.includes(text)) {
    return text;
  }

  const index = toNumber(value);
  return Number.isSafeInteger(index) && index >= 0 && index < ids.length
    ? ids[index]
    : "";
}

function normalizePitcherName(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim().slice(0, 24);
}

/*
  投手記録の配列順は固有投手番号、pitcherOrder は登板順として保持する。
  表示番号と交代順を同じ配列で扱わないことが再登板合算の前提になる。
*/
function normalizePitcherIdentity(side) {
  const idsKey = "pitcherIds" + side;
  const orderKey = "pitcherOrder" + side;
  const currentKey = "currentPitcher" + side;
  const innings = Array.isArray(state["innings" + side])
    ? state["innings" + side]
    : [];
  const sourceIds = Array.isArray(state[idsKey])
    ? state[idsKey]
    : [];
  const sourceOrderValues = Array.isArray(state[orderKey])
    ? state[orderKey]
    : [];
  const sourceOrder = sourceOrderValues.slice(
    Math.max(0, sourceOrderValues.length - MAX_SAVED_PITCHERS)
  );
  if (sourceOrderValues.length > MAX_SAVED_PITCHERS) {
    stateNeedsMigration = true;
  }
  const ids = [];

  for (let index = 0; index < innings.length; index += 1) {
    let id = normalizePitcherId(sourceIds[index]);
    if (!id || ids.includes(id)) {
      id = `${side}-${index + 1}`;
      let suffix = 2;
      while (ids.includes(id)) {
        id = `${side}-${index + 1}-${suffix}`;
        suffix += 1;
      }
      stateNeedsMigration = true;
    }
    ids.push(id);
  }

  const order = [];
  sourceOrder.forEach((value) => {
    const id = resolvePitcherReference(value, ids);
    if (id) {
      order.push(id);
    } else if (value !== undefined && value !== null) {
      stateNeedsMigration = true;
    }
  });

  ids.forEach((id) => {
    if (!order.includes(id)) {
      order.push(id);
      stateNeedsMigration = true;
    }
  });

  if (order.length === 0 && ids.length > 0) {
    order.push(ids[ids.length - 1]);
    stateNeedsMigration = true;
  }

  const currentId = resolvePitcherReference(state[currentKey], ids) ||
    order[order.length - 1] ||
    ids[ids.length - 1] ||
    `${side}-1`;
  if (state[currentKey] !== currentId || sourceIds.length !== ids.length) {
    stateNeedsMigration = true;
  }
  if (order.length > 0 && order[order.length - 1] !== currentId) {
    order.push(currentId);
    stateNeedsMigration = true;
  }

  state[idsKey] = ids.length > 0 ? ids : [`${side}-1`];
  state[orderKey] = order.length > 0 ? order : [state[idsKey][0]];
  state[currentKey] = currentId;
}

normalizePitcherIdentity("A");
normalizePitcherIdentity("B");

["A", "B"].forEach((side) => {
  const key = "pitcherNames" + side;
  const names = Array.isArray(state[key]) ? state[key] : [];
  const count = state["pitcherIds" + side].length;
  state[key] = Array.from({ length: count }, (_, index) =>
    normalizePitcherName(names[index])
  );
  if (names.length !== count || !Array.isArray(state[key])) {
    stateNeedsMigration = true;
  }
});

// 旧v3の末尾投手前提で計算された現在球数を、復元した現在投手へ合わせ直す。
["A", "B"].forEach((side) => {
  const ids = state["pitcherIds" + side];
  const innings = state["innings" + side];
  const unassigned = state["unassigned" + side];
  const currentIndex = Math.max(0, ids.indexOf(state["currentPitcher" + side]));
  state["laps" + side] = innings.map((counts, index) =>
    normalizeCount(unassigned[index]) +
    counts.reduce((total, count) => total + normalizeCount(count), 0)
  );
  state[side] = state["laps" + side][currentIndex] || 0;
});

function normalizePlayerRegistryId(value) {
  return typeof value === "string" ? value.trim().slice(0, 64) : "";
}

function normalizePlayerRegistryName(value) {
  return typeof value === "string" ? value.trim().slice(0, 24) : "";
}

function normalizePlayerRegistryJersey(value) {
  return typeof value === "string" ? value.trim().slice(0, 8) : "";
}

function normalizeDailyLimit(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const limit = toNumber(value);
  return Number.isSafeInteger(limit) && limit > 0 && limit <= MAX_DAILY_LIMIT
    ? limit
    : null;
}

function parseDailyLimitInput(value) {
  const text = String(value ?? "").trim();
  if (!text) {
    return { ok: true, value: null, error: "" };
  }
  const limit = normalizeDailyLimit(text);
  return limit === null
    ? { ok: false, value: null, error: `日次上限は1〜${MAX_DAILY_LIMIT}の整数で入力してください。` }
    : { ok: true, value: limit, error: "" };
}

function getLocalDateString() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeGameDate(value, fallback = null) {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return fallback;
  }
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== Number(value.slice(0, 4)) ||
    parsed.getMonth() + 1 !== Number(value.slice(5, 7)) ||
    parsed.getDate() !== Number(value.slice(8, 10))
    ? fallback
    : value;
}

function normalizeOptionalScore(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const score = toNumber(value);
  return Number.isInteger(score) && score >= 0 && score <= MAX_SCORE
    ? score
    : null;
}

function normalizeGameMeta(meta, fallbackDate = null) {
  const source = meta && typeof meta === "object" && !Array.isArray(meta)
    ? meta
    : {};
  const id = typeof source.id === "string" && source.id.trim()
    ? source.id.trim().slice(0, 64)
    : "game-1";
  return {
    id,
    date: normalizeGameDate(source.date, fallbackDate),
    teamA: normalizeName(source.teamA, state.nameA),
    teamB: normalizeName(source.teamB, state.nameB),
    scoreA: normalizeOptionalScore(source.scoreA),
    scoreB: normalizeOptionalScore(source.scoreB),
    memo: typeof source.memo === "string"
      ? source.memo.trim().slice(0, MAX_GAME_MEMO_LENGTH)
      : "",
    status: source.status === "saved" ? "saved" : "draft",
    updatedAt: typeof source.updatedAt === "string"
      ? source.updatedAt.slice(0, 40)
      : null
  };
}

function createRegistryId(usedIds, targetState = state) {
  let sequence = Number.isSafeInteger(toNumber(targetState.playerRegistrySequence))
    ? Math.min(MAX_PLAYER_ID_SEQUENCE - 1, Math.max(0, toNumber(targetState.playerRegistrySequence)))
    : 0;
  for (let attempt = 0; attempt < MAX_PLAYER_ID_SEQUENCE; attempt += 1) {
    sequence = (sequence % MAX_PLAYER_ID_SEQUENCE) + 1;
    const id = `player-${sequence}`;
    if (!usedIds.has(id)) {
      targetState.playerRegistrySequence = sequence;
      return id;
    }
  }

  let suffix = usedIds.size + 1;
  let fallback = `player-local-${suffix}`;
  while (usedIds.has(fallback)) {
    suffix += 1;
    fallback = `player-local-${suffix}`;
  }
  return fallback;
}

function normalizePlayerRegistry() {
  const source = Array.isArray(state.playerRegistry)
    ? state.playerRegistry
    : [];
  const warnOnRepair = stateLoadedFromStorage || source.length > 0;
  const registry = [];
  const registryById = new Map();
  const usedIds = new Set();
  source.forEach((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      stateNeedsMigration = true;
      if (warnOnRepair) stateDataWarning = stateDataWarning || "選手登録簿の一部を読み込めませんでした。バックアップを確認してください。";
      return;
    }
    const id = normalizePlayerRegistryId(entry.id);
    if (!id || usedIds.has(id)) {
      stateNeedsMigration = true;
      if (warnOnRepair) stateDataWarning = stateDataWarning || "選手登録簿に不正または重複したIDがあります。バックアップを確認してください。";
      return;
    }
    const normalized = {
      id,
      name: normalizePlayerRegistryName(entry.name),
      jersey: normalizePlayerRegistryJersey(entry.jersey),
      dailyLimit: normalizeDailyLimit(entry.dailyLimit)
    };
    usedIds.add(id);
    registry.push(normalized);
    registryById.set(id, normalized);
  });

  const usedAcrossSides = new Set();
  ["A", "B"].forEach((side) => {
    const refsKey = "pitcherPlayerIds" + side;
    const localIds = state["pitcherIds" + side];
    const names = state["pitcherNames" + side];
    const sourceRefs = Array.isArray(state[refsKey]) ? state[refsKey] : [];
    const refs = [];
    const sideRefs = new Set();
    for (let index = 0; index < localIds.length; index += 1) {
      let ref = normalizePlayerRegistryId(sourceRefs[index]);
      const existing = registryById.get(ref);
      if (!existing || usedAcrossSides.has(ref) || sideRefs.has(ref)) {
        ref = createRegistryId(usedIds);
        const name = normalizePlayerRegistryName(names[index]) ||
          `${side === "A" ? "1塁側" : "3塁側"} ${index + 1}人目`;
        const entry = { id: ref, name, jersey: "", dailyLimit: null };
        usedIds.add(ref);
        registry.push(entry);
        registryById.set(ref, entry);
        stateNeedsMigration = true;
        if (warnOnRepair) stateDataWarning = stateDataWarning || "投手と選手登録簿の参照を修復しました。バックアップを確認してください。";
      } else if (!existing.name && names[index]) {
        existing.name = normalizePlayerRegistryName(names[index]);
      }
      refs.push(ref);
      sideRefs.add(ref);
    }
    sideRefs.forEach((ref) => usedAcrossSides.add(ref));
    state[refsKey] = refs;
  });

  state.playerRegistry = registry;
  state.playerRegistrySequence = Math.min(MAX_PLAYER_ID_SEQUENCE - 1, Math.max(
    Number.isSafeInteger(toNumber(state.playerRegistrySequence))
      ? toNumber(state.playerRegistrySequence)
      : 0,
    ...state.playerRegistry.map((entry) => {
      const match = /^player-(\d+)$/.exec(entry.id);
      return match ? Number(match[1]) : 0;
    })
  ));
}

normalizePlayerRegistry();

function getRegistryPlayer(playerId) {
  const id = normalizePlayerRegistryId(playerId);
  return Array.isArray(state.playerRegistry)
    ? state.playerRegistry.find((player) => player.id === id) || null
    : null;
}

function registerPlayer(name = "", jersey = "", dailyLimit = null, targetState = state) {
  if (!Array.isArray(targetState.playerRegistry) || targetState.playerRegistry.length >= MAX_PLAYER_REGISTRY) {
    return null;
  }
  const id = createRegistryId(
    new Set(targetState.playerRegistry.map((player) => player.id)),
    targetState
  );
  const player = {
    id,
    name: normalizePlayerRegistryName(name) || `登録選手${targetState.playerRegistry.length + 1}`,
    jersey: normalizePlayerRegistryJersey(jersey),
    dailyLimit: normalizeDailyLimit(dailyLimit)
  };
  targetState.playerRegistry.push(player);
  return player;
}

function getPitcherPlayerId(side, index) {
  const refs = state["pitcherPlayerIds" + side];
  return Array.isArray(refs) ? normalizePlayerRegistryId(refs[index]) : "";
}

/* ==================================================
   保存
   連打中は毎回 localStorage に同期書き込みせず、
   200ms 後にまとめて保存する。
================================================== */

let saveTimer = null;
let saveDirty = false;
let lastSaveError = "";

function showSaveError(message) {
  lastSaveError = message || "";
  const target = $("gameSaveError");
  if (target) {
    target.textContent = lastSaveError;
    target.hidden = !lastSaveError;
  }
}

function persistStateObject(candidate) {
  const structureError = validateBackupState(candidate);
  if (structureError) {
    return { ok: false, error: structureError };
  }
  let serialized;
  try {
    serialized = JSON.stringify(candidate);
  } catch {
    return {
      ok: false,
      error: "保存データを作成できませんでした。"
    };
  }
  if (serialized.length > MAX_SAVED_STATE_LENGTH) {
    return {
      ok: false,
      error: "保存データが容量上限を超えています。履歴またはメモを整理してください。"
    };
  }
  try {
    localStorage.setItem(STORAGE_KEY, serialized);
    return { ok: true, error: "" };
  } catch {
    return {
      ok: false,
      error: "端末へ保存できませんでした。空き容量を確認してください。"
    };
  }
}

function scheduleSave() {
  saveDirty = true;

  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
  }

  saveTimer = window.setTimeout(() => {
    flushSave();
  }, 200);
}

function flushSave() {
  if (!saveDirty) {
    return true;
  }

  const result = persistStateObject(state);
  if (!result.ok) {
    showSaveError(result.error);
    return false;
  }

  saveDirty = false;
  showSaveError("");

  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  return true;
}

window.addEventListener("pagehide", flushSave);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    flushSave();
  }
});

/* ==================================================
   カウンター表示
   DOM は最初に1回だけ作り、その後は文字だけ更新。
================================================== */

function initDigits(targetId) {
  const mount = $(targetId);

  if (!mount || mount.children.length === 3) {
    return;
  }

  mount.replaceChildren();

  for (let i = 0; i < 3; i += 1) {
    const span = document.createElement("span");
    span.className = "digit";
    span.textContent = "0";
    mount.appendChild(span);
  }
}

function updateDigits(side) {
  const mount = $("count" + side);

  if (!mount) {
    return;
  }

  const value = Math.max(
    0,
    Math.min(MAX_COUNT, normalizeCount(state[side]))
  );

  const text = String(value).padStart(3, "0");
  const digits = mount.children;

  for (let i = 0; i < 3; i += 1) {
    if (digits[i] && digits[i].textContent !== text[i]) {
      digits[i].textContent = text[i];
    }
  }

  const name =
    side === "A"
      ? state.nameA
      : state.nameB;

  mount.setAttribute(
    "aria-label",
    `${name} ${value}球`
  );
  renderDailyPitchMeta(side);
}

function renderNames() {
  $("nameA").value = state.nameA;
  $("nameB").value = state.nameB;
}

function getInnings(side) {
  const key = "innings" + side;

  return Array.isArray(state[key])
    ? state[key]
    : [];
}

function getPitcherIds(side) {
  const key = "pitcherIds" + side;

  return Array.isArray(state[key])
    ? state[key]
    : [];
}

function getPitcherNames(side) {
  const key = "pitcherNames" + side;

  return Array.isArray(state[key])
    ? state[key]
    : [];
}

function getPitcherDisplayName(side, index) {
  const name = normalizePitcherName(getPitcherNames(side)[index]) ||
    getRegistryPlayer(getPitcherPlayerId(side, index))?.name ||
    "";
  return name
    ? `（${name}）`
    : "";
}

function getCurrentPitcherId(side) {
  const ids = getPitcherIds(side);
  const currentKey = "currentPitcher" + side;
  const currentId = normalizePitcherId(state[currentKey]);

  if (currentId && ids.includes(currentId)) {
    return currentId;
  }

  const order = Array.isArray(state["pitcherOrder" + side])
    ? state["pitcherOrder" + side]
    : [];
  const lastId = order.length > 0
    ? normalizePitcherId(order[order.length - 1])
    : "";
  return ids.includes(lastId)
    ? lastId
    : ids[ids.length - 1] || "";
}

function getCurrentPitcherIndex(side) {
  const index = getPitcherIds(side).indexOf(getCurrentPitcherId(side));
  return index >= 0 ? index : 0;
}

function getPitcherCounts(side, index, ensureCurrent = true) {
  const innings = getInnings(side);

  if (!Array.isArray(innings[index])) {
    innings[index] = [];
  }

  if (ensureCurrent) {
    while (innings[index].length < getCurrentInning(side)) {
      innings[index].push(0);
    }
  }

  return innings[index];
}

function getPitcherUnassigned(side, index) {
  const key = "unassigned" + side;

  if (!Array.isArray(state[key])) {
    state[key] = [];
  }

  state[key][index] = normalizeCount(state[key][index]);
  return state[key][index];
}

function getPitcherTotal(side, index) {
  return getPitcherUnassigned(side, index) + getPitcherCounts(side, index)
    .reduce((total, count) => total + normalizeCount(count), 0);
}

function syncSideTotalsForState(targetState, side) {
  const lapsKey = "laps" + side;
  const unassignedKey = "unassigned" + side;
  const innings = Array.isArray(targetState["innings" + side])
    ? targetState["innings" + side]
    : [];

  targetState[lapsKey] = innings
    .map((counts, index) =>
      normalizeCount(targetState[unassignedKey]?.[index]) +
      counts.reduce((total, count) => total + normalizeCount(count), 0)
    );
  const currentIndex = Array.isArray(targetState["pitcherIds" + side])
    ? Math.max(0, targetState["pitcherIds" + side].indexOf(targetState["currentPitcher" + side]))
    : 0;
  targetState[side] = targetState[lapsKey][currentIndex] || 0;

  // 交代済み投手の配列長を laps と揃え、保存時の対応関係を固定する。
  targetState[unassignedKey] = innings.map((_, index) =>
    normalizeCount(targetState[unassignedKey]?.[index])
  );
}

function syncSideTotals(side) {
  syncSideTotalsForState(state, side);
}

function renderInningMeta(side) {
  const currentInning = getCurrentInning(side);
  const inningBadge = $("currentInning" + side);
  const meta = $("inningMeta" + side);
  const counts = getPitcherCounts(side, getCurrentPitcherIndex(side));
  const current = normalizeCount(counts[currentInning - 1]);
  const unassigned = getPitcherUnassigned(
    side,
    getCurrentPitcherIndex(side)
  );

  if (inningBadge) {
    inningBadge.textContent = `${currentInning}回`;
  }

  if (meta) {
    meta.textContent = unassigned > 0
      ? `${currentInning}回 ${current}球・未設定 ${unassigned}球`
      : `${currentInning}回 ${current}球をチップから訂正`;
  }
}

function getOverflowCounts(side) {
  const overflow = state["overflow" + side];
  const archivedValue = toNumber(overflow?.count);
  const discardedValue = toNumber(overflow?.discarded);

  return {
    archived: Number.isFinite(archivedValue)
      ? Math.min(MAX_ARCHIVED_PITCHERS, Math.max(0, Math.floor(archivedValue)))
      : 0,
    discarded: Number.isSafeInteger(discardedValue)
      ? Math.max(0, discardedValue)
      : 0
  };
}

function renderPitcherInningChips(side, index, mount) {
  const currentIndex = getCurrentPitcherIndex(side);
  const { archived, discarded } = getOverflowCounts(side);
  const pitcherNumber = index + 1 + archived + discarded;
  const displayName = getPitcherDisplayName(side, index);
  const pitcherLabel = index === currentIndex
    ? `現在の投手${displayName}`
    : `${pitcherNumber}人目の投手${displayName}`;
  const chips = document.createElement("div");
  chips.className = "inning-chip-list";
  const counts = getPitcherCounts(side, index, false);
  const currentInning = getCurrentInning(side);
  const inningCount = Math.min(
    MAX_INNING,
    Math.max(currentInning, counts.length)
  );
  let hasPitchCount = false;

  for (let inningIndex = 0; inningIndex < inningCount; inningIndex += 1) {
    if (normalizeCount(counts[inningIndex]) === 0) {
      continue;
    }
    hasPitchCount = true;
    const chip = document.createElement("button");
    chip.className = "inning-chip";
    const isCurrentInning = inningIndex + 1 === currentInning;
    if (isCurrentInning) {
      chip.classList.add("inning-chip-current");
      chip.setAttribute("aria-current", "true");
    }
    chip.type = "button";
    chip.dataset.editInning = side;
    chip.dataset.pitcherIndex = String(index);
    chip.dataset.inningIndex = String(inningIndex);
    chip.setAttribute(
      "aria-label",
      `${pitcherLabel} ${inningIndex + 1}回の投球数を訂正${isCurrentInning ? "（現在の回）" : ""}`
    );

    const label = document.createElement("span");
    label.textContent = `${inningIndex + 1}回`;
    const value = document.createElement("strong");
    value.className = "inning-chip-count";
    value.textContent = `${normalizeCount(counts[inningIndex])}球`;
    chip.append(label, value);
    chips.appendChild(chip);
  }

  const unassigned = getPitcherUnassigned(side, index);
  if (!hasPitchCount && unassigned === 0) {
    return;
  }
  if (unassigned > 0) {
    const chip = document.createElement("button");
    chip.className = "inning-chip inning-chip-unassigned";
    chip.type = "button";
    chip.dataset.editUnassigned = side;
    chip.dataset.pitcherIndex = String(index);
    chip.setAttribute(
      "aria-label",
      `${pitcherLabel}のイニング未設定分 ${unassigned}球を訂正`
    );

    const label = document.createElement("span");
    label.textContent = "未設定";
    const value = document.createElement("strong");
    value.textContent = `${unassigned}球`;
    chip.append(label, value);
    chips.appendChild(chip);
  }

  mount.appendChild(chips);
}

function renderLapHistory(side) {
  const mount = $("lap" + side);
  const meta = $("changeMeta" + side);

  if (!mount || !meta) {
    return;
  }

  const innings = getInnings(side);
  const currentIndex = getCurrentPitcherIndex(side);
  const visibleStart = Math.max(0, innings.length - MAX_PITCHERS);
  const { archived: archivedCount, discarded: discardedCount } =
    getOverflowCounts(side);
  const expandedIndex = mount.querySelector("details[open]")?.dataset.pitcherIndex;

  mount.replaceChildren();

  if (visibleStart > 0 || archivedCount > 0 || discardedCount > 0) {
    const note = document.createElement("p");
    note.className = "pitcher-history-overflow-note";
    const olderCount = visibleStart + archivedCount;
    note.textContent = discardedCount > 0
      ? `直近${MAX_PITCHERS}人分を表示中。以前の${olderCount}人分を保存しています。保存上限を超えた${discardedCount}人分は読み込み対象外です。`
      : `直近${MAX_PITCHERS}人分を表示中。以前の${olderCount}人分も保存されています。`;
    mount.appendChild(note);
  }

  for (let index = visibleStart; index < innings.length; index += 1) {
    const isCurrent = index === currentIndex;
    const section = document.createElement(isCurrent ? "section" : "details");
    section.className = "pitcher-section";
    section.dataset.pitcherIndex = String(index);

    const heading = document.createElement(isCurrent ? "div" : "summary");
    heading.className = "pitcher-section-heading";

    const player = document.createElement("strong");
    player.className = "lap-player";
    player.textContent =
      `${index + 1 + archivedCount + discardedCount}人目の投手${getPitcherDisplayName(side, index)}`;

    const pitches = document.createElement("strong");
    pitches.className = "lap-count";
    pitches.dataset.pitcherTotal = String(index);
    pitches.textContent = `累計 ${getPitcherTotal(side, index)}球`;
    heading.append(player, pitches);

    const badge = document.createElement("span");
    badge.className = isCurrent
      ? "current-pitcher-badge"
      : "pitcher-history-hint";
    badge.textContent = isCurrent
      ? `現在 ${getCurrentInning(side)}回`
      : "回別を見る";
    if (isCurrent) {
      badge.setAttribute("aria-live", "polite");
    }
    heading.appendChild(badge);
    section.appendChild(heading);

    if (isCurrent) {
      renderPitcherInningChips(side, index, section);
    } else {
      section.addEventListener("toggle", () => {
        if (!section.open) {
          return;
        }

        mount.querySelectorAll("details[open]").forEach((other) => {
          if (other !== section) {
            other.open = false;
          }
        });

        if (!section.dataset.chipsRendered) {
          renderPitcherInningChips(side, index, section);
          section.dataset.chipsRendered = "true";
        }
      });

      if (String(index) === expandedIndex) {
        section.open = true;
        renderPitcherInningChips(side, index, section);
        section.dataset.chipsRendered = "true";
      }
    }

    mount.appendChild(section);
  }

  meta.textContent = `${currentIndex + 1 + archivedCount + discardedCount}人目`;
}

function updateCurrentPitcherHistory(side) {
  const currentIndex = getCurrentPitcherIndex(side);
  const section = $("lap" + side)?.querySelector(
    `section[data-pitcher-index="${currentIndex}"]`
  );

  if (!section) {
    renderLapHistory(side);
    return;
  }

  const total = section.querySelector("[data-pitcher-total]");
  if (total) {
    total.textContent = `累計 ${getPitcherTotal(side, currentIndex)}球`;
  }

  const chip = section.querySelector(
    `[data-edit-inning="${side}"][data-pitcher-index="${currentIndex}"][data-inning-index="${getCurrentInning(side) - 1}"]`
  );
  const count = chip?.querySelector(".inning-chip-count");
  if (count) {
    const inningCounts = getPitcherCounts(side, currentIndex, false);
    count.textContent = `${normalizeCount(inningCounts[getCurrentInning(side) - 1])}球`;
  }
  renderLapHistory(side);
}

function renderAll() {
  updateDigits("A");
  updateDigits("B");
  renderNames();
  renderInningMeta("A");
  renderInningMeta("B");
  renderLapHistory("A");
  renderLapHistory("B");
}

function renderDailyPitchMeta(side) {
  const target = $("dailyPitchMeta" + side);
  if (!target) {
    return;
  }
  const index = getCurrentPitcherIndex(side);
  const playerId = getPitcherPlayerId(side, index);
  const player = getRegistryPlayer(playerId);
  const summary = getDailyPitchSummary(playerId);
  const gameTotal = getPitcherTotal(side, index);
  target.classList.toggle("daily-pitch-warning", summary.status === "reached" || summary.status === "exceeded");
  target.classList.toggle("daily-pitch-incomplete", summary.incomplete);
  if (summary.status === "unknown-date") {
    target.textContent = `試合合計 ${gameTotal}球・日付不明のため当日合算対象外`;
    return;
  }
  const limitText = summary.limit === null ? "なし" : `${summary.limit}球`;
  const remainingText = summary.incomplete
    ? "不明（確認できた分のみ）"
    : summary.remaining === null
      ? "∞"
      : summary.remaining < 0
        ? "0球"
        : `${summary.remaining}球`;
  const warning = summary.status === "exceeded"
    ? `・${Math.abs(summary.remaining)}球超過`
    : summary.status === "reached"
      ? "・日次上限に到達"
      : "";
  const note = summary.unknownDateExcluded
    ? "・日付不明の履歴は集計対象外"
    : summary.incomplete
      ? "・一部履歴を特定できず"
      : "";
  target.textContent = `${player?.name || "現在投手"}：試合合計 ${gameTotal}球・当日合計 ${summary.total}球・上限 ${limitText}・残り ${remainingText}${warning}${note}`;
}

/* ==================================================
   バイブ
================================================== */

function vibrate(pattern) {
  if (typeof navigator.vibrate === "function") {
    navigator.vibrate(pattern);
  }
}

/* ==================================================
   AudioContext
================================================== */

let audioContext = null;

function getAudioContext() {
  const AudioContextClass =
    window.AudioContext ||
    window.webkitAudioContext;

  if (!AudioContextClass) {
    return null;
  }

  if (!audioContext) {
    audioContext = new AudioContextClass();
  }

  if (audioContext.state === "suspended") {
    void audioContext.resume();
  }

  return audioContext;
}

/* ==================================================
   実機クリック音
   - OGG を優先
   - 失敗時は WAV
   - fetch / decode は必ず一度だけ
   - 再生時は AudioBuffer から BufferSource を生成
================================================== */

let counterClickBuffer = null;
let counterClickLoadPromise = null;

async function fetchAndDecodeAudio(ctx, url) {
  const response = await fetch(url, {
    cache: "force-cache"
  });

  if (!response.ok) {
    throw new Error(
      `Audio fetch failed (${response.status}): ${url}`
    );
  }

  const arrayBuffer =
    await response.arrayBuffer();

  return ctx.decodeAudioData(arrayBuffer);
}

function loadCounterClickSound() {
  if (counterClickBuffer) {
    return Promise.resolve(counterClickBuffer);
  }

  if (counterClickLoadPromise) {
    return counterClickLoadPromise;
  }

  const ctx = getAudioContext();

  if (!ctx) {
    return Promise.resolve(null);
  }

  counterClickLoadPromise = (async () => {
    try {
      counterClickBuffer =
        await fetchAndDecodeAudio(
          ctx,
          "/counter/audio/counter-click.ogg"
        );

      return counterClickBuffer;
    } catch (oggError) {
      try {
        counterClickBuffer =
          await fetchAndDecodeAudio(
            ctx,
            "/counter/audio/counter-click.wav"
          );

        return counterClickBuffer;
      } catch (wavError) {
        console.warn(
          "Counter click sound could not be loaded",
          {
            oggError,
            wavError
          }
        );

        return null;
      }
    }
  })();

  return counterClickLoadPromise;
}

function playCounterClick() {
  const ctx = getAudioContext();

  if (!ctx) {
    return;
  }

  if (!counterClickBuffer) {
    /*
      読み込み完了を待ってカウント処理を止めない。
      ロード自体は Promise 1本だけなので、連打しても多重 fetch しない。
    */
    void loadCounterClickSound();
    return;
  }

  const source = ctx.createBufferSource();

  source.buffer = counterClickBuffer;
  source.connect(ctx.destination);
  source.start();
}

/* ==================================================
   Undo 音
   元の低い電子音を維持。
================================================== */

function undoClick() {
  const ctx = getAudioContext();

  if (!ctx) {
    return;
  }

  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sine";

  osc.frequency.setValueAtTime(
    450,
    now
  );

  osc.frequency.exponentialRampToValueAtTime(
    220,
    now + 0.05
  );

  gain.gain.setValueAtTime(
    0.14,
    now
  );

  gain.gain.exponentialRampToValueAtTime(
    0.001,
    now + 0.06
  );

  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.065);
}

/* ==================================================
   軽量アニメーション
   offsetWidth による強制リフローを使わない。
================================================== */

const activeAnimations =
  new WeakMap();

const prefersReducedMotion =
  window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

function runAnimation(element, keyframes, options) {
  if (!element || prefersReducedMotion.matches) {
    return;
  }

  const previous =
    activeAnimations.get(element);

  if (previous) {
    previous.cancel();
  }

  const animation =
    element.animate(
      keyframes,
      options
    );

  activeAnimations.set(
    element,
    animation
  );

  animation.addEventListener(
    "finish",
    () => {
      if (
        activeAnimations.get(element) ===
        animation
      ) {
        activeAnimations.delete(element);
      }
    },
    { once: true }
  );

  animation.addEventListener(
    "cancel",
    () => {
      if (
        activeAnimations.get(element) ===
        animation
      ) {
        activeAnimations.delete(element);
      }
    },
    { once: true }
  );
}

function animateCounter(side) {
  runAnimation(
    $("count" + side),
    [
      {
        transform: "scale(1)",
        filter: "brightness(1)"
      },
      {
        transform: "scale(1.022)",
        filter: "brightness(1.14)"
      },
      {
        transform: "scale(1)",
        filter: "brightness(1)"
      }
    ],
    {
      duration: 120,
      easing: "ease-out"
    }
  );
}

function animateButton(button) {
  runAnimation(
    button,
    [
      {
        filter: "brightness(1)"
      },
      {
        filter: "brightness(.88)"
      },
      {
        filter: "brightness(1)"
      }
    ],
    {
      duration: 100,
      easing: "ease-out"
    }
  );
}

/* ==================================================
   +1
================================================== */

document
  .querySelectorAll("[data-plus]")
  .forEach((button) => {
    button.addEventListener(
      "click",
      () => {
        const side =
          button.dataset.plus;

        if (state[side] >= MAX_COUNT) {
          return;
        }

        /*
          最優先はカウンター更新。
          音や保存を待たない。
        */
        const counts = getPitcherCounts(
          side,
          getCurrentPitcherIndex(side)
        );

        const inning = getCurrentInning(side);
        counts[inning - 1] = normalizeCount(
          counts[inning - 1] + 1
        );
        syncSideTotals(side);

        updateDigits(side);
        renderInningMeta(side);
        updateCurrentPitcherHistory(side);
        scheduleSave();

        playCounterClick();

        /*
          連打時に長いバイブパターンを積み上げない。
        */
        vibrate(30);

        animateCounter(side);
        animateButton(button);
      }
    );
  });

/* ==================================================
   Undo
================================================== */

document
  .querySelectorAll("[data-undo]")
  .forEach((button) => {
    button.addEventListener(
      "click",
      () => {
        const side =
          button.dataset.undo;

        const counts = getPitcherCounts(
          side,
          getCurrentPitcherIndex(side)
        );

        if (
          state[side] <= 0 ||
          normalizeCount(counts[getCurrentInning(side) - 1]) <= 0
        ) {
          return;
        }

        const inning = getCurrentInning(side);
        counts[inning - 1] = normalizeCount(
          counts[inning - 1] - 1
        );
        syncSideTotals(side);

        updateDigits(side);
        renderInningMeta(side);
        updateCurrentPitcherHistory(side);
        scheduleSave();

        undoClick();
        vibrate(18);

        animateCounter(side);
      }
    );
  });

/* ==================================================
   選手交代 / 再登板
   交代順と固有投手記録を分離し、新規投手または同じ側の再登板先を選ぶ。
================================================== */

const playerChangeDialog =
  $("playerChangeDialog");
const playerChangeTitle =
  $("playerChangeTitle");
const playerChangePrompt =
  $("playerChangePrompt");
const playerChangeFields =
  $("playerChangeFields");
const playerChangeTargetSelect =
  $("playerChangeTarget");
const playerChangeNameInput =
  $("playerChangeNameInput");
const playerChangeError =
  $("playerChangeError");
const playerChangeLimit =
  $("playerChangeLimit");
const confirmPlayerChangeButton =
  $("confirmPlayerChange");

let playerChangeTarget =
  null;

function setPlayerChangeError(message) {
  playerChangeError.textContent = message;
  playerChangeError.hidden = !message;
}

function getNextPitcherId(side) {
  const ids = getPitcherIds(side);
  let number = ids.length + 1;
  let id = `${side}-${number}`;

  while (ids.includes(id)) {
    number += 1;
    id = `${side}-${number}`;
  }

  return id;
}

function switchPitcher(side, selectedId = "__new__", displayName = "", dailyLimit = "") {
  if (state[side] <= 0) {
    return { ok: false, error: "現在の投手が0球です。" };
  }

  syncSideTotals(side);
  let nextId = selectedId;
  const idsKey = "pitcherIds" + side;
  const namesKey = "pitcherNames" + side;
  const orderKey = "pitcherOrder" + side;

  const registeredPlayer = selectedId === "__new__"
    ? null
    : getRegistryPlayer(selectedId);
  const selectsRegisteredPlayer = Boolean(registeredPlayer &&
    !getPitcherIds(side).includes(selectedId));
  if (selectedId === "__new__" || selectsRegisteredPlayer) {
    if (getInnings(side).length >= MAX_PITCHERS) {
      return {
        ok: false,
        error: `固有投手は${MAX_PITCHERS}人までです。既存投手を選択してください。`
      };
    }

    const useCandidate = typeof cloneJson === "function" &&
      typeof commitStateCandidate === "function";
    const candidate = useCandidate ? cloneJson(state) : state;
    const candidateIds = candidate[idsKey];
    nextId = candidateIds[candidateIds.length - 1] || `${side}-1`;
    let suffix = candidateIds.length + 1;
    nextId = `${side}-${suffix}`;
    while (candidateIds.includes(nextId)) {
      suffix += 1;
      nextId = `${side}-${suffix}`;
    }
    const registeredId = selectsRegisteredPlayer ? selectedId : "";
    const usedPlayerIds = new Set([
      ...(candidate["pitcherPlayerIds" + side] || []),
      ...(candidate["pitcherPlayerIds" + (side === "A" ? "B" : "A")] || [])
    ]);
    let player = registeredId
      ? candidate.playerRegistry?.find((entry) => entry.id === registeredId)
      : null;
    if (registeredId && (!player || usedPlayerIds.has(registeredId))) {
      return { ok: false, error: "選択した登録済み選手はこの試合で使用できません。" };
    }
    if (!player) {
      const parsedLimit = parseDailyLimitInput(dailyLimit);
      if (!parsedLimit.ok) {
        return { ok: false, error: parsedLimit.error };
      }
      player = registerPlayer(displayName, "", parsedLimit.value, candidate);
    }
    if (!player) {
      return { ok: false, error: "選手登録簿が上限に達しています。" };
    }
    candidate[idsKey].push(nextId);
    candidate[namesKey].push(normalizePitcherName(displayName) || player.name);
    candidate["pitcherPlayerIds" + side].push(player.id);
    candidate["unassigned" + side].push(0);
    candidate["innings" + side].push(
      new Array(candidate["inning" + side]).fill(0)
    );
    candidate[orderKey].push(nextId);
    if (candidate[orderKey].length > MAX_SAVED_PITCHERS) {
      candidate[orderKey].splice(0, candidate[orderKey].length - MAX_SAVED_PITCHERS);
    }
    candidate["currentPitcher" + side] = nextId;
    syncSideTotalsForState(candidate, side);
    if (useCandidate && !commitStateCandidate(candidate)) {
      return { ok: false, error: lastSaveError || "選手交代を保存できませんでした。" };
    }
    return { ok: true, id: nextId, index: getCurrentPitcherIndex(side) };
  } else if (!getPitcherIds(side).includes(nextId)) {
    return { ok: false, error: "選択した投手を読み込めません。" };
  }

  state[orderKey].push(nextId);
  if (state[orderKey].length > MAX_SAVED_PITCHERS) {
    state[orderKey].splice(
      0,
      state[orderKey].length - MAX_SAVED_PITCHERS
    );
  }
  state["currentPitcher" + side] = nextId;
  syncSideTotals(side);
  return { ok: true, id: nextId, index: getCurrentPitcherIndex(side) };
}

function renderPlayerChangeOptions(side) {
  const currentId = getCurrentPitcherId(side);
  const ids = getPitcherIds(side);
  const { archived, discarded } = getOverflowCounts(side);
  playerChangeTargetSelect.replaceChildren();

  const newOption = document.createElement("option");
  newOption.value = "__new__";
  newOption.textContent = ids.length >= MAX_PITCHERS
    ? "新しい投手（100人上限）"
    : "新しい投手（0球から開始）";
  newOption.disabled = ids.length >= MAX_PITCHERS;
  playerChangeTargetSelect.appendChild(newOption);

  ids.forEach((id, index) => {
    if (id === currentId) {
      return;
    }

    const option = document.createElement("option");
    option.value = id;
    const pitcherNumber = index + 1 + archived + discarded;
    option.textContent = `${pitcherNumber}人目の投手${getPitcherDisplayName(side, index)}（累計 ${getPitcherTotal(side, index)}球）`;
    playerChangeTargetSelect.appendChild(option);
  });

  const otherSide = side === "A" ? "B" : "A";
  const usedPlayerIds = new Set([
    ...(state["pitcherPlayerIds" + side] || []),
    ...(state["pitcherPlayerIds" + otherSide] || [])
  ]);
  (state.playerRegistry || []).forEach((player) => {
    if (usedPlayerIds.has(player.id)) {
      return;
    }
    const option = document.createElement("option");
    option.value = player.id;
    option.textContent = `${ids.length + 1}人目の投手 ${player.name}${player.jersey ? `（背番号 ${player.jersey}）` : ""}（登録済み・0球）`;
    playerChangeTargetSelect.appendChild(option);
  });

  playerChangeTargetSelect.value = newOption.disabled
    ? playerChangeTargetSelect.options[1]?.value || "__new__"
    : "__new__";
  playerChangeNameInput.value = "";
  $("playerChangeDailyLimit").value = "";
  playerChangeNameInput.disabled = newOption.disabled || playerChangeTargetSelect.value !== "__new__";
  $("playerChangeDailyLimit").disabled = playerChangeNameInput.disabled;
  setPlayerChangeError("");
}

playerChangeTargetSelect.addEventListener("change", () => {
  const isNew = playerChangeTargetSelect.value === "__new__";
  playerChangeNameInput.disabled = !isNew;
  $("playerChangeDailyLimit").disabled = !isNew;
  if (!isNew) {
    playerChangeNameInput.value = "";
    $("playerChangeDailyLimit").value = "";
  }
  setPlayerChangeError("");
});

function resetPlayerChangeDialog() {
  playerChangeTarget = null;
  playerChangeTitle.textContent = "選手交代しますか？";
  playerChangePrompt.hidden = false;
  playerChangeFields.hidden = false;
  playerChangeLimit.hidden = true;
  confirmPlayerChangeButton.hidden = false;
  setPlayerChangeError("");
}

document
  .querySelectorAll("[data-change-player]")
  .forEach((button) => {
    button.addEventListener(
      "click",
      () => {
        const side =
          button.dataset.changePlayer;

        if (state[side] <= 0) {
          return;
        }

        playerChangeTitle.textContent =
          "選手交代しますか？";
        playerChangePrompt.hidden = false;
        playerChangeFields.hidden = false;
        confirmPlayerChangeButton.hidden = false;
        playerChangeTarget =
          side;

        renderPlayerChangeOptions(side);
        if (getInnings(side).length >= MAX_PITCHERS) {
          playerChangeLimit.textContent =
            `固有投手は${MAX_PITCHERS}人まで保存済みです。既存投手を選ぶ再登板は続けられます。`;
          playerChangeLimit.hidden = false;
        } else {
          playerChangeLimit.hidden = true;
        }

        const name =
          side === "A"
            ? state.nameA
            : state.nameB;

        $("playerChangeName").textContent =
          `「${name}」`;

        $("playerChangeCount").textContent =
          String(state[side]);

        playerChangeDialog.showModal();
      }
    );
  });

$("cancelPlayerChange").addEventListener(
  "click",
  () => {
    resetPlayerChangeDialog();
    playerChangeDialog.close();
  }
);

$("confirmPlayerChange").addEventListener(
  "click",
  () => {
    if (!playerChangeTarget) {
      playerChangeDialog.close();
      return;
    }

    const side =
      playerChangeTarget;

    const selectedId = playerChangeTargetSelect.value;
    const result = switchPitcher(
      side,
      selectedId,
      playerChangeNameInput.value,
      $("playerChangeDailyLimit").value
    );
    if (!result.ok) {
      setPlayerChangeError(result.error);
      return;
    }

    updateDigits(side);
    renderInningMeta(side);
    renderLapHistory(side);

    saveDirty = true;
    flushSave();

    vibrate([24, 20, 24]);
    animateCounter(side);

    playerChangeTarget = null;
    resetPlayerChangeDialog();
    playerChangeDialog.close();
  }
);

/* ==================================================
   イニング選択
   確定するまで state を変更せず、次の投球から選択回へ記録する。
================================================== */

const inningSelectDialog = $("inningSelectDialog");
const inningSelectLead = $("inningSelectLead");
const inningSelectCurrent = $("inningSelectCurrent");
const inningSelectDestination = $("inningSelectDestination");
const inningRegularOptions = $("inningRegularOptions");
const inningRegularDestination = $("inningRegularDestination");
const inningRegularStepButtons = inningSelectDialog.querySelectorAll(
  "[data-inning-step]"
);
const inningExtraInput = $("inningExtraInput");
const inningExtraError = $("inningExtraError");
const inningExtraStepButtons = inningSelectDialog.querySelectorAll(
  "[data-extension-step]"
);
let inningSelectTarget = null;
let inningSelectValue = 1;
let inningExtraInputTouched = false;

function setInningExtraError(message) {
  inningExtraError.textContent = message;
  inningExtraError.hidden = !message;
  if (message) {
    inningExtraInput.setAttribute("aria-invalid", "true");
  } else {
    inningExtraInput.removeAttribute("aria-invalid");
  }
}

function updateInningStepControls() {
  const destination = String(inningSelectValue) + "回";
  inningSelectDestination.textContent = destination;
  inningRegularDestination.textContent = destination;
  inningRegularStepButtons.forEach((button) => {
    const step = Number(button.dataset.inningStep);
    const atMinimum = step < 0 && inningSelectValue <= 1;
    const atMaximum = step > 0 && inningSelectValue >= MAX_INNING;
    button.disabled = atMinimum || atMaximum;
    button.setAttribute("aria-disabled", String(button.disabled));
  });
  const extensionValue = Math.max(10, inningSelectValue);
  inningExtraStepButtons.forEach((button) => {
    const step = Number(button.dataset.extensionStep);
    const atMinimum = step < 0 && extensionValue <= 10;
    const atMaximum = step > 0 && extensionValue >= MAX_INNING;
    button.disabled = atMinimum || atMaximum;
    button.setAttribute("aria-disabled", String(button.disabled));
  });
}

function updateInningOptionState() {
  inningSelectDialog
    .querySelectorAll("[data-inning-option]")
    .forEach((button) => {
      const selected = Number(button.dataset.inningOption) === inningSelectValue;
      button.setAttribute("aria-selected", String(selected));
    });
  inningExtraInput.value = inningSelectValue >= 10
    ? String(inningSelectValue)
    : "";
  inningExtraInput.placeholder = "10";
  inningExtraInputTouched = false;
  setInningExtraError("");
  updateInningStepControls();
}

function getInningOptionColumns() {
  const columns = getComputedStyle(inningRegularOptions)
    .gridTemplateColumns
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .length;
  return Math.max(1, columns);
}

function appendInningOptions(mount, start, end) {
  for (let inning = start; inning <= end; inning += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "inning-option";
    button.dataset.inningOption = String(inning);
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", "false");
    button.setAttribute("aria-label", `${inning}回を選択`);
    button.textContent = `${inning}回`;
    button.addEventListener("click", () => {
      inningSelectValue = inning;
      updateInningOptionState();
    });
    button.addEventListener("keydown", (event) => {
      const options = Array.from(
        inningSelectDialog.querySelectorAll("[data-inning-option]")
      );
      const currentIndex = options.indexOf(event.currentTarget);
      let nextIndex = currentIndex;

      if (event.key === "ArrowDown") {
        nextIndex = Math.min(
          options.length - 1,
          currentIndex + getInningOptionColumns()
        );
      } else if (event.key === "ArrowRight") {
        nextIndex = Math.min(options.length - 1, currentIndex + 1);
      } else if (event.key === "ArrowUp") {
        nextIndex = Math.max(
          0,
          currentIndex - getInningOptionColumns()
        );
      } else if (event.key === "ArrowLeft") {
        nextIndex = Math.max(0, currentIndex - 1);
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = options.length - 1;
      } else {
        return;
      }

      event.preventDefault();
      const nextOption = options[nextIndex];
      inningSelectValue = Number(nextOption.dataset.inningOption);
      updateInningOptionState();
      nextOption.focus();
    });
    mount.appendChild(button);
  }
}

appendInningOptions(inningRegularOptions, 1, 9);

function stepInningSelection(step) {
  inningSelectValue = Math.max(
    1,
    Math.min(MAX_INNING, inningSelectValue + step)
  );
  updateInningOptionState();
}

inningRegularStepButtons.forEach((button) => {
  button.addEventListener("click", () => {
    stepInningSelection(Number(button.dataset.inningStep) || 0);
  });
});

function setExtensionSelection(value) {
  const rawValue = String(value ?? "").trim();
  const nextValue = Number(rawValue);

  if (
    !rawValue ||
    !Number.isInteger(nextValue) ||
    nextValue < 10 ||
    nextValue > MAX_INNING
  ) {
    setInningExtraError("延長回は10〜99回の整数で入力してください。");
    inningExtraInputTouched = true;
    return false;
  }

  setInningExtraError("");
  inningSelectValue = Math.max(10, Math.min(MAX_INNING, nextValue));
  updateInningOptionState();
  return true;
}

inningExtraInput.addEventListener("input", () => {
  inningExtraInputTouched = true;
  const rawValue = inningExtraInput.value.trim();
  const nextValue = Number(rawValue);

  if (
    !rawValue ||
    !Number.isInteger(nextValue) ||
    nextValue < 10 ||
    nextValue > MAX_INNING
  ) {
    setInningExtraError("延長回は10〜99回の整数で入力してください。");
    return;
  }

  setInningExtraError("");
  inningSelectValue = Math.max(10, Math.min(MAX_INNING, nextValue));
  inningSelectDialog
    .querySelectorAll("[data-inning-option]")
    .forEach((button) => {
      button.setAttribute(
        "aria-selected",
        String(Number(button.dataset.inningOption) === inningSelectValue)
      );
    });
  updateInningStepControls();
});

inningExtraInput.addEventListener("change", () => {
  setExtensionSelection(inningExtraInput.value);
});

inningSelectDialog
  .querySelectorAll("[data-extension-step]")
  .forEach((button) => {
    button.addEventListener("click", () => {
      const step = Number(button.dataset.extensionStep) || 0;
      const currentValue = Number(inningExtraInput.value);
      const baseValue = Number.isInteger(currentValue) && currentValue >= 10
        ? currentValue
        : 10;
      setExtensionSelection(
        Math.max(10, Math.min(MAX_INNING, baseValue + step))
      );
    });
  });

function closeInningSelectDialog() {
  inningSelectTarget = null;
  inningSelectDialog.classList.remove("side-b");
  inningSelectDialog.close();
}

inningSelectDialog.addEventListener("cancel", () => {
  inningSelectTarget = null;
  inningSelectDialog.classList.remove("side-b");
});

document
  .querySelectorAll("[data-inning-select]")
  .forEach((button) => {
    button.addEventListener("click", () => {
      const side = button.dataset.inningSelect;

      if (side !== "A" && side !== "B") {
        return;
      }

      inningSelectTarget = side;
      const currentInning = getCurrentInning(side);
      inningSelectValue = currentInning;
      inningSelectDialog.classList.toggle("side-b", side === "B");
      inningSelectLead.textContent =
        `${side === "A" ? state.nameA : state.nameB}の次の投球を記録する回を選択します。`;
      inningSelectCurrent.textContent = `${currentInning}回`;
      updateInningOptionState();
      inningSelectDialog.showModal();

      const initialOption = inningSelectDialog.querySelector(
        `[data-inning-option="${inningSelectValue}"]`
      );
      (initialOption || inningExtraInput).focus();
    });
  });

$("cancelInningSelect").addEventListener("click", closeInningSelectDialog);
$("closeInningSelect").addEventListener("click", closeInningSelectDialog);

$("confirmInningSelect").addEventListener("click", () => {
  if (!inningSelectTarget) {
    closeInningSelectDialog();
    return;
  }

  // 入力欄からフォーカスを移さず確定しても、最後の値を反映する。
  if (inningExtraInputTouched) {
    if (!setExtensionSelection(inningExtraInput.value)) {
      inningExtraInput.focus();
      return;
    }
  }

  const side = inningSelectTarget;
  state["inning" + side] = inningSelectValue;
  renderInningMeta(side);
  renderLapHistory(side);
  scheduleSave();
  vibrate(18);
  closeInningSelectDialog();
});

/* ==================================================
   交代済み投手のイニング別訂正
================================================== */

const pitcherEditDialog = $("pitcherEditDialog");
const pitcherEditFields = $("pitcherEditFields");
const pitcherEditError = $("pitcherEditError");
let pitcherEditTarget = null;

function showPitcherEditError(message) {
  pitcherEditError.textContent = message;
  pitcherEditError.hidden = !message;
}

function openPitcherEdit(side, index, inningIndex, unassigned = false) {
  const innings = getInnings(side);
  const currentIndex = getCurrentPitcherIndex(side);

  if (
    index < 0 ||
    index > currentIndex ||
    (!unassigned && (
      !Number.isInteger(inningIndex) ||
      inningIndex < 0 ||
      inningIndex >= MAX_INNING
    ))
  ) {
    return;
  }

  const counts = getPitcherCounts(side, index, false);
  const currentValue = unassigned
    ? getPitcherUnassigned(side, index)
    : normalizeCount(counts[inningIndex]);
  const otherTotal = getPitcherTotal(side, index) - currentValue;
  const maximum = Math.max(0, MAX_COUNT - otherTotal);
  const { archived, discarded } = getOverflowCounts(side);
  const pitcherNumber = index + 1 + archived + discarded;
  const pitcherName = index === currentIndex
    ? "現在の投手"
    : `${pitcherNumber}人目の投手`;
  const targetLabel = unassigned
    ? "イニング未設定分"
    : `${inningIndex + 1}回`;

  pitcherEditTarget = { side, index, inningIndex, unassigned };
  pitcherEditDialog.classList.toggle("side-b", side === "B");
  $("pitcherEditTitle").textContent =
    `${pitcherName}・${targetLabel}を訂正`;
  $("pitcherEditLead").textContent =
    `${side === "A" ? state.nameA : state.nameB} / ${pitcherName} / ${targetLabel}。現在 ${currentValue}球（投手累計の上限 ${MAX_COUNT}球）`;
  pitcherEditFields.replaceChildren();
  showPitcherEditError("");

  const row = document.createElement("div");
  row.className = "pitcher-edit-row pitcher-edit-stepper";

  const label = document.createElement("label");
  const inputId = unassigned
    ? `pitcherEdit${side}${index}_unassigned`
    : `pitcherEdit${side}${index}_${inningIndex}`;
  label.htmlFor = inputId;
  label.textContent = unassigned ? "イニング未設定分" : "この回の球数";

  const controls = document.createElement("div");
  controls.className = "pitcher-edit-controls";

  const decrement = document.createElement("button");
  decrement.type = "button";
  decrement.className = "pitcher-edit-step";
  decrement.dataset.editAdjust = "-1";
  decrement.textContent = "−";
  decrement.setAttribute("aria-label", "1球減らす");

  const input = document.createElement("input");
  input.id = inputId;
  input.type = "number";
  input.inputMode = "numeric";
  input.min = "0";
  input.max = String(maximum);
  input.step = "1";
  input.value = String(currentValue);
  input.setAttribute("aria-label", `${targetLabel}の球数`);

  const increment = document.createElement("button");
  increment.type = "button";
  increment.className = "pitcher-edit-step";
  increment.dataset.editAdjust = "1";
  increment.textContent = "＋";
  increment.setAttribute("aria-label", "1球増やす");

  controls.append(decrement, input, increment);
  row.append(label, controls);
  pitcherEditFields.appendChild(row);

  pitcherEditDialog.showModal();
  $("pitcherEditTitle").focus();
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-edit-inning], [data-edit-unassigned]");

  if (!button) {
    return;
  }

  const unassigned = button.dataset.editUnassigned !== undefined;
  const side = unassigned
    ? button.dataset.editUnassigned
    : button.dataset.editInning;
  const index = Number(button.dataset.pitcherIndex);
  const inningIndex = Number(button.dataset.inningIndex);

  openPitcherEdit(side, index, inningIndex, unassigned);
});

pitcherEditFields.addEventListener("click", (event) => {
  const button = event.target.closest("[data-edit-adjust]");

  if (!button) {
    return;
  }

  const input = pitcherEditFields.querySelector("input");

  if (!input) {
    return;
  }

  const nextValue = Number(input.value) + Number(button.dataset.editAdjust);
  input.value = String(Math.max(Number(input.min), Math.min(Number(input.max), nextValue)));
  input.focus();
});

function closePitcherEditDialog() {
  pitcherEditTarget = null;
  pitcherEditDialog.classList.remove("side-b");
  pitcherEditDialog.close();
}

$("cancelPitcherEdit").addEventListener("click", closePitcherEditDialog);
$("closePitcherEdit").addEventListener("click", closePitcherEditDialog);

$("savePitcherEdit").addEventListener(
  "click",
  () => {
    if (!pitcherEditTarget) {
      pitcherEditDialog.classList.remove("side-b");
      pitcherEditDialog.close();
      return;
    }

    const input = pitcherEditFields.querySelector("input");
    const value = Number(input && input.value);

    if (!input || !Number.isInteger(value) || value < 0 || value > MAX_COUNT) {
      showPitcherEditError(`この回は0〜${MAX_COUNT}球の整数で入力してください。`);
      input?.focus();
      return;
    }

    const { side, index, inningIndex, unassigned } = pitcherEditTarget;
    const counts = getPitcherCounts(side, index, false);
    const currentValue = unassigned
      ? getPitcherUnassigned(side, index)
      : normalizeCount(counts[inningIndex]);
    const otherTotal = getPitcherTotal(side, index) - currentValue;

    if (otherTotal + value > MAX_COUNT) {
      showPitcherEditError(`投手ごとの合計は${MAX_COUNT}球以内で入力してください。`);
      return;
    }

    if (unassigned) {
      state["unassigned" + side][index] = value;
    } else {
      counts[inningIndex] = value;
    }
    syncSideTotals(side);
    updateDigits(side);
    renderInningMeta(side);
    renderLapHistory(side);
    scheduleSave();
    vibrate(24);

    pitcherEditTarget = null;
    pitcherEditDialog.classList.remove("side-b");
    pitcherEditDialog.close();
  }
);

/* ==================================================
   チーム名
================================================== */

["A", "B"].forEach((side) => {
  $("name" + side).addEventListener(
    "change",
    (event) => {
      const fallback =
        side === "A"
          ? "1塁側"
          : "3塁側";

      const value =
        event.target.value
          .trim()
          .slice(0, 12);

      state["name" + side] =
        value || fallback;

      if (state.gameMeta) {
        state.gameMeta[side === "A" ? "teamA" : "teamB"] = state["name" + side];
        state.gameMeta.updatedAt = new Date().toISOString();
      }
      renderGameInfoSummary();

      event.target.value =
        state["name" + side];

      updateDigits(side);

      /*
        名前変更は頻繁な操作ではないので
        すぐ保存してよい。
      */
      saveDirty = true;
      flushSave();
    }
  );
});

/* ==================================================
   リセット
================================================== */

const resetDialog =
  $("resetDialog");

let resetTarget = null;

document
  .querySelectorAll("[data-reset]")
  .forEach((button) => {
    button.addEventListener(
      "click",
      () => {
        resetTarget =
          button.dataset.reset;

        const name =
          resetTarget === "A"
            ? state.nameA
            : state.nameB;

        $("resetName").textContent =
          `「${name}」`;

        resetDialog.showModal();
      }
    );
  });

$("cancelReset").addEventListener(
  "click",
  () => {
    resetTarget = null;
    resetDialog.close();
  }
);

$("confirmReset").addEventListener(
  "click",
  () => {
    if (resetTarget) {
      state[resetTarget] = 0;
      const currentCounts = getPitcherCounts(
        resetTarget,
        getCurrentPitcherIndex(resetTarget)
      );

      currentCounts.fill(0);
      state["unassigned" + resetTarget][
        getCurrentPitcherIndex(resetTarget)
      ] = 0;
      syncSideTotals(resetTarget);

      updateDigits(resetTarget);
      renderInningMeta(resetTarget);
      renderLapHistory(resetTarget);

      saveDirty = true;
      flushSave();

      vibrate(35);
      animateCounter(resetTarget);
    }

    resetTarget = null;
    resetDialog.close();
  }
);

/* ==================================================
   すべてリセット
   球数とチーム名を初期状態へ戻す
================================================== */

const allResetDialog =
  $("allResetDialog");

$("allResetButton").addEventListener(
  "click",
  () => {
    allResetDialog.showModal();
  }
);

$("cancelAllReset").addEventListener(
  "click",
  () => {
    allResetDialog.close();
  }
);

$("confirmAllReset").addEventListener(
  "click",
  () => {
    const candidate = cloneJson(state);
    if (!resetCurrentForNextGame(candidate, {
      teamA: "1塁側",
      teamB: "3塁側"
    }, { preserveRegistry: true })) {
      showSaveError("選手登録簿を維持したままリセットできませんでした。");
      return;
    }
    if (!commitStateCandidate(candidate)) {
      return;
    }

    vibrate([35, 30, 35]);

    animateCounter("A");
    animateCounter("B");

    allResetDialog.close();
  }
);

/* ==================================================
   試合保存・履歴・バックアップ
================================================== */

const BACKUP_FORMAT = "pitch-counter-backup-v1";
let historyEditTarget = null;
let playerSelectTarget = null;
let historyFieldSequence = 0;

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function captureGameSnapshot(source = state) {
  return GAME_COUNTER_KEYS.reduce((snapshot, key) => {
    snapshot[key] = cloneJson(source[key]);
    return snapshot;
  }, {});
}

function getSnapshotPitcherIndex(snapshot, side) {
  const ids = Array.isArray(snapshot["pitcherIds" + side])
    ? snapshot["pitcherIds" + side]
    : [];
  const index = ids.indexOf(snapshot["currentPitcher" + side]);
  return index >= 0 ? index : Math.max(0, ids.length - 1);
}

function syncSnapshotTotals(snapshot, side) {
  const innings = snapshot["innings" + side];
  const unassigned = snapshot["unassigned" + side];
  snapshot["laps" + side] = innings.map((counts, index) =>
    normalizeCount(unassigned[index]) +
    counts.reduce((total, count) => total + normalizeCount(count), 0)
  );
  const currentIndex = getSnapshotPitcherIndex(snapshot, side);
  snapshot[side] = snapshot["laps" + side][currentIndex] || 0;
}

function getSnapshotPitcherTotal(snapshot, side, index) {
  const unassigned = snapshot["unassigned" + side]?.[index];
  const counts = snapshot["innings" + side]?.[index];
  if (!Number.isSafeInteger(unassigned) || !Array.isArray(counts)) {
    return { total: 0, valid: false };
  }
  if (unassigned < 0 || unassigned > MAX_COUNT ||
      counts.some((count) => !Number.isSafeInteger(count) || count < 0 || count > MAX_COUNT)) {
    return { total: 0, valid: false };
  }
  const total = unassigned + counts.reduce((sum, count) => sum + count, 0);
  return { total, valid: total <= MAX_COUNT };
}

function getOverflowPitcherTotal(overflow, index) {
  const unassigned = overflow?.unassigned?.[index];
  const counts = overflow?.innings?.[index];
  if (!Number.isSafeInteger(unassigned) || !Array.isArray(counts)) {
    return { total: 0, valid: false };
  }
  if (unassigned < 0 || unassigned > MAX_COUNT ||
      counts.some((count) => !Number.isSafeInteger(count) || count < 0 || count > MAX_COUNT)) {
    return { total: 0, valid: false };
  }
  const total = unassigned + counts.reduce((sum, count) => sum + count, 0);
  return { total, valid: total <= MAX_COUNT };
}

function collectDailyPitchTotals(date = state.gameMeta?.date ?? null) {
  const targetDate = date === null ? null : normalizeGameDate(date, null);
  const totals = new Map();
  const games = [];
  const seenGameIds = new Set();
  let incomplete = targetDate === null;
  let unknownDateExcluded = false;

  const addGame = (id, meta, snapshot) => {
    if (typeof id !== "string" || !id || seenGameIds.has(id)) {
      incomplete = true;
      return;
    }
    seenGameIds.add(id);
    if (meta?.date === null || normalizeGameDate(meta?.date, null) === null) {
      incomplete = true;
      unknownDateExcluded = true;
    }
    if (targetDate !== null && meta?.date === targetDate) {
      games.push(snapshot);
    }
  };

  (Array.isArray(state.savedGames) ? state.savedGames : []).forEach((game) => {
    addGame(game?.id, game?.meta, game?.snapshot);
  });
  addGame(state.activeGameId, state.gameMeta, captureGameSnapshot(state));

  const addRecord = (snapshot, side, index, ref, total, seenRefs) => {
    if (seenRefs.has(ref)) {
      incomplete = true;
      return;
    }
    seenRefs.add(ref);
    const player = getRegistryPlayer(ref);
    if (!player) {
      incomplete = true;
      return;
    }
    const current = totals.get(ref) || 0;
    totals.set(ref, current + total);
  };

  games.forEach((snapshot) => {
    if (!validatePlainObject(snapshot)) {
      incomplete = true;
      return;
    }
    const seenRefs = new Set();
    ["A", "B"].forEach((side) => {
      const refs = snapshot["pitcherPlayerIds" + side];
      const innings = snapshot["innings" + side];
      if (!Array.isArray(refs) || !Array.isArray(innings) || refs.length !== innings.length) {
        incomplete = true;
        return;
      }
      refs.forEach((ref, index) => {
        const result = getSnapshotPitcherTotal(snapshot, side, index);
        if (!result.valid) {
          incomplete = true;
          return;
        }
        addRecord(snapshot, side, index, ref, result.total, seenRefs);
      });

      const overflow = snapshot["overflow" + side];
      if (!overflow) {
        return;
      }
      if (overflow.discarded > 0) {
        incomplete = true;
      }
      const overflowRefs = Array.isArray(overflow.pitcherPlayerIds)
        ? overflow.pitcherPlayerIds
        : [];
      const overflowInnings = Array.isArray(overflow.innings)
        ? overflow.innings
        : [];
      const declaredOverflowCount = Number.isSafeInteger(overflow.count)
        ? overflow.count
        : 0;
      if (declaredOverflowCount > MAX_SAVED_PITCHERS) {
        incomplete = true;
      }
      const overflowLength = Math.min(
        MAX_SAVED_PITCHERS,
        Math.max(overflowRefs.length, overflowInnings.length, declaredOverflowCount)
      );
      for (let index = 0; index < overflowLength; index += 1) {
        const result = getOverflowPitcherTotal(overflow, index);
        if (!result.valid || typeof overflowRefs[index] !== "string") {
          incomplete = true;
          continue;
        }
        addRecord(snapshot, side, index, overflowRefs[index], result.total, seenRefs);
      }
    });
  });

  return { date: targetDate, totals, incomplete, unknownDateExcluded };
}

function getDailyPitchSummary(playerId, date = state.gameMeta?.date ?? null) {
  const result = collectDailyPitchTotals(date);
  const player = getRegistryPlayer(playerId);
  const limit = normalizeDailyLimit(player?.dailyLimit);
  const total = result.totals.get(playerId) || 0;
  if (result.date === null) {
    return { date: null, total: 0, limit, remaining: limit, status: "unknown-date", incomplete: true, unknownDateExcluded: true };
  }
  if (!player) {
    return { date: result.date, total, limit: null, remaining: null, status: "unknown-player", incomplete: true, unknownDateExcluded: result.unknownDateExcluded };
  }
  if (limit === null) {
    return { date: result.date, total, limit: null, remaining: null, status: "unlimited", incomplete: result.incomplete, unknownDateExcluded: result.unknownDateExcluded };
  }
  const remaining = limit - total;
  const status = remaining < 0 ? "exceeded" : remaining === 0 ? "reached" : "active";
  return { date: result.date, total, limit, remaining, status, incomplete: result.incomplete, unknownDateExcluded: result.unknownDateExcluded };
}

function setPlayerDailyLimit(playerId, raw) {
  const parsed = parseDailyLimitInput(raw);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }
  const candidate = cloneJson(state);
  const player = candidate.playerRegistry?.find((entry) => entry.id === playerId);
  if (!player) {
    return { ok: false, error: "選手登録簿に対象選手がありません。" };
  }
  player.dailyLimit = parsed.value;
  if (!commitStateCandidate(candidate)) {
    return { ok: false, error: lastSaveError || "日次上限を保存できませんでした。" };
  }
  return { ok: true, error: "" };
}

function validatePlainObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype;
}

function containsUnsafeBackupKey(value, depth = 0) {
  if (depth > 12 || !value || typeof value !== "object") {
    return depth > 12;
  }
  if (Array.isArray(value)) {
    return value.some((entry) => containsUnsafeBackupKey(entry, depth + 1));
  }
  return Object.keys(value).some((key) =>
    key === "__proto__" || key === "constructor" || key === "prototype" ||
    containsUnsafeBackupKey(value[key], depth + 1)
  );
}

function validateBackupState(candidate) {
  if (containsUnsafeBackupKey(candidate) ||
      !validatePlainObject(candidate) ||
      !Array.isArray(candidate.playerRegistry) ||
      !Array.isArray(candidate.savedGames) ||
      !validatePlainObject(candidate.gameMeta) ||
      candidate.playerRegistry.length > MAX_PLAYER_REGISTRY) {
    return "バックアップの基本構造が不正です。";
  }
  const expectedStateKeys = new Set([
    ...GAME_COUNTER_KEYS,
    "playerRegistry", "playerRegistrySequence", "gameMeta", "activeGameId", "savedGames"
  ]);
  if (Object.keys(candidate).some((key) => !expectedStateKeys.has(key)) ||
      typeof candidate.activeGameId !== "string" ||
      candidate.activeGameId !== candidate.gameMeta.id ||
      !Number.isSafeInteger(candidate.playerRegistrySequence) ||
      candidate.playerRegistrySequence < 0 ||
      candidate.playerRegistrySequence >= MAX_PLAYER_ID_SEQUENCE ||
      candidate.savedGames.length > MAX_SAVED_GAMES) {
    return "バックアップに未知の項目または上限外の値があります。";
  }
  const registryIds = new Set();
  for (const player of candidate.playerRegistry) {
    if (!validatePlainObject(player) ||
        Object.keys(player).some((key) => !["id", "name", "jersey", "dailyLimit"].includes(key)) ||
        typeof player.id !== "string" ||
        typeof player.name !== "string" ||
        typeof player.jersey !== "string" ||
        !player.id.trim() ||
        player.id !== player.id.trim() ||
        player.id.length > 64 ||
        player.name.length > 24 ||
        player.jersey.length > 8 ||
        (player.dailyLimit !== undefined && player.dailyLimit !== null &&
          normalizeDailyLimit(player.dailyLimit) !== player.dailyLimit) ||
        registryIds.has(player.id)) {
      return "選手登録簿に不正または重複したIDがあります。";
    }
    registryIds.add(player.id);
  }
  const validateMeta = (meta) => {
    if (!validatePlainObject(meta) ||
        Object.keys(meta).some((key) => !["id", "date", "teamA", "teamB", "scoreA", "scoreB", "memo", "status", "updatedAt"].includes(key)) ||
        typeof meta.id !== "string" || !meta.id.trim() || meta.id.length > 64 ||
        (meta.date !== null && normalizeGameDate(meta.date, null) !== meta.date) ||
        typeof meta.teamA !== "string" || meta.teamA.length > MAX_NAME_LENGTH ||
        typeof meta.teamB !== "string" || meta.teamB.length > MAX_NAME_LENGTH ||
        (meta.scoreA !== null && normalizeOptionalScore(meta.scoreA) !== meta.scoreA) ||
        (meta.scoreB !== null && normalizeOptionalScore(meta.scoreB) !== meta.scoreB) ||
        typeof meta.memo !== "string" || meta.memo.length > MAX_GAME_MEMO_LENGTH ||
        !["draft", "saved"].includes(meta.status) ||
        (meta.updatedAt !== null && typeof meta.updatedAt !== "string")) {
      return "試合情報の値が不正です。";
    }
    return "";
  };
  const activeMetaError = validateMeta(candidate.gameMeta);
  if (activeMetaError) {
    return activeMetaError;
  }
  const validateOverflow = (overflow) => {
    if (overflow === null) {
      return "";
    }
    if (!validatePlainObject(overflow) ||
        Object.keys(overflow).some((key) =>
          !["count", "discarded", "laps", "unassigned", "innings", "pitcherIds", "pitcherNames", "pitcherPlayerIds"].includes(key)
        ) ||
        !Number.isInteger(overflow.count) || overflow.count < 0 || overflow.count > MAX_ARCHIVED_PITCHERS ||
        !Number.isSafeInteger(overflow.discarded) || overflow.discarded < 0 ||
        !Array.isArray(overflow.laps) || !Array.isArray(overflow.unassigned) ||
        !Array.isArray(overflow.innings) || !Array.isArray(overflow.pitcherIds) ||
        !Array.isArray(overflow.pitcherNames) || !Array.isArray(overflow.pitcherPlayerIds) ||
        overflow.laps.length > MAX_ARCHIVED_PITCHERS ||
        overflow.unassigned.length > MAX_ARCHIVED_PITCHERS ||
        overflow.innings.length > MAX_ARCHIVED_PITCHERS ||
        overflow.pitcherIds.length > MAX_ARCHIVED_PITCHERS ||
        overflow.pitcherNames.length > MAX_ARCHIVED_PITCHERS ||
        overflow.pitcherPlayerIds.length > MAX_ARCHIVED_PITCHERS) {
      return "投手履歴のoverflow構造が不正です。";
    }
    if (overflow.laps.some((count) => !Number.isInteger(count) || count < 0 || count > MAX_COUNT) ||
        overflow.unassigned.some((count) => !Number.isInteger(count) || count < 0 || count > MAX_COUNT) ||
        overflow.innings.some((counts) => !Array.isArray(counts) || counts.length > MAX_INNING ||
          counts.some((count) => !Number.isInteger(count) || count < 0 || count > MAX_COUNT)) ||
        overflow.pitcherIds.some((id, index) =>
          typeof id !== "string" || !id.trim() || id.length > 64 || overflow.pitcherIds.indexOf(id) !== index
        ) ||
        overflow.pitcherNames.some((name) => typeof name !== "string" || name.length > 24) ||
        overflow.pitcherPlayerIds.some((ref, index) =>
          typeof ref !== "string" || !registryIds.has(ref) || overflow.pitcherPlayerIds.indexOf(ref) !== index
        )) {
      return "投手履歴のoverflow値が不正です。";
    }
    return "";
  };
  if (!Number.isInteger(candidate.inning) || candidate.inning < 1 || candidate.inning > MAX_INNING) {
    return "現在イニングの値が不正です。";
  }
  const gameIds = new Set();
  const validateSnapshot = (snapshot) => {
    if (!validatePlainObject(snapshot) ||
        Object.keys(snapshot).some((key) => !GAME_COUNTER_KEYS.includes(key)) ||
        !Number.isInteger(snapshot.inning) || snapshot.inning < 1 || snapshot.inning > MAX_INNING ||
        !Array.isArray(snapshot.pitcherPlayerIdsA) ||
        !Array.isArray(snapshot.pitcherPlayerIdsB) ||
        !Array.isArray(snapshot.pitcherNamesA) ||
        !Array.isArray(snapshot.pitcherNamesB) ||
        !Array.isArray(snapshot.pitcherOrderA) ||
        !Array.isArray(snapshot.pitcherOrderB) ||
        !Array.isArray(snapshot.inningsA) ||
        !Array.isArray(snapshot.inningsB)) {
      return "試合スナップショットの構造が不正です。";
    }
    for (const side of ["A", "B"]) {
      const refs = snapshot["pitcherPlayerIds" + side];
      const ids = snapshot["pitcherIds" + side];
      const names = snapshot["pitcherNames" + side];
      const order = snapshot["pitcherOrder" + side];
      const unassigned = snapshot["unassigned" + side];
      const innings = snapshot["innings" + side];
      const laps = snapshot["laps" + side];
      const current = snapshot[side];
      const inning = snapshot["inning" + side];
      const overflowError = validateOverflow(snapshot["overflow" + side]);
      if (overflowError) {
        return overflowError;
      }
      if (!Number.isInteger(current) || current < 0 || current > MAX_COUNT ||
          !Number.isInteger(inning) || inning < 1 || inning > MAX_INNING ||
          typeof snapshot["name" + side] !== "string" ||
          snapshot["name" + side].length > MAX_NAME_LENGTH ||
          !Array.isArray(ids) || ids.length < 1 || ids.length > MAX_PITCHERS ||
          ids.some((id, index) => typeof id !== "string" || !id.trim() || id.length > 64 || ids.indexOf(id) !== index) ||
          !Array.isArray(order) || order.length < 1 || order.length > MAX_SAVED_PITCHERS ||
          order.some((id) => typeof id !== "string" || !ids.includes(id)) ||
          !Array.isArray(unassigned) ||
          !Array.isArray(laps) ||
          !Array.isArray(names) ||
          names.some((name) => typeof name !== "string" || name.length > 24) ||
          names.length !== innings.length || laps.length !== innings.length ||
          ids.length !== innings.length || refs.length !== innings.length ||
          refs.some((ref) => typeof ref !== "string" || !registryIds.has(ref)) ||
          refs.some((ref, index) => refs.indexOf(ref) !== index) ||
          unassigned.some((count) => !Number.isInteger(count) || count < 0 || count > MAX_COUNT) ||
          unassigned.length !== innings.length ||
          innings.some((counts) => !Array.isArray(counts) || counts.length > MAX_INNING ||
            counts.some((count) => !Number.isInteger(count) || count < 0 || count > MAX_COUNT))) {
        return "試合の投手参照が選手登録簿にありません。";
      }
      if (laps.some((count) => !Number.isInteger(count) || count < 0 || count > MAX_COUNT)) {
        return "投手別球数の構造が不正です。";
      }
      if (typeof snapshot["currentPitcher" + side] !== "string" ||
          !ids.includes(snapshot["currentPitcher" + side])) {
        return "現在投手の参照が不正です。";
      }
      if (innings.some((counts, index) =>
        unassigned[index] + counts.reduce((total, count) => total + count, 0) > MAX_COUNT
      )) {
        return `投手ごとの合計は${MAX_COUNT}球以内である必要があります。`;
      }
      if (refs.length !== snapshot["innings" + side].length) {
        return "試合の投手参照と球数配列の長さが一致しません。";
      }
      const currentIndex = ids.indexOf(snapshot["currentPitcher" + side]);
      if (laps[currentIndex] !== current) {
        return "現在投手の球数が投手別記録と一致しません。";
      }
      if (laps.some((count, index) =>
        count !== unassigned[index] + innings[index].reduce((total, value) => total + value, 0)
      )) {
        return "投手別球数の合計が内訳と一致しません。";
      }
    }
    const refsA = new Set(snapshot.pitcherPlayerIdsA);
    if (snapshot.pitcherPlayerIdsB.some((ref) => refsA.has(ref))) {
      return "同じ試合の両側へ同じ選手が割り当てられています。";
    }
    return "";
  };
  for (const game of candidate.savedGames) {
    if (!validatePlainObject(game) ||
        Object.keys(game).some((key) => !["id", "meta", "snapshot"].includes(key)) ||
        typeof game.id !== "string" ||
        !game.id.trim() ||
        gameIds.has(game.id) ||
        !validatePlainObject(game.meta) ||
        !validatePlainObject(game.snapshot)) {
      return "試合履歴に不正または重複したIDがあります。";
    }
    gameIds.add(game.id);
    const metaError = validateMeta(game.meta);
    if (metaError) {
      return metaError;
    }
    const snapshot = game.snapshot;
    const snapshotError = validateSnapshot(snapshot);
    if (snapshotError) {
      return snapshotError;
    }
  }
  if (gameIds.has(candidate.activeGameId)) {
    return "現在試合と履歴のIDが重複しています。";
  }
  const activeSnapshot = GAME_COUNTER_KEYS.reduce((snapshot, key) => {
    snapshot[key] = candidate[key];
    return snapshot;
  }, {});
  const activeError = validateSnapshot(activeSnapshot);
  if (activeError) {
    return `現在試合: ${activeError}`;
  }
  return "";
}

const initialGameDate = stateLoadedFromStorage ? null : getLocalDateString();
state.gameMeta = normalizeGameMeta(state.gameMeta, initialGameDate);
state.activeGameId = state.gameMeta.id;
const rawSavedGames = Array.isArray(state.savedGames) ? state.savedGames : [];
// 履歴は表示・日次集計でsnapshotを直接参照するため、上限内へ絞ってから1件ずつ検証する。
const savedGamesToValidate = rawSavedGames.slice(0, MAX_SAVED_GAMES);
let invalidSavedGames = rawSavedGames.length > MAX_SAVED_GAMES;
const validatedSavedGames = [];
const normalizedSavedGames = savedGamesToValidate.map((game) => ({
  id: game && typeof game.id === "string" ? game.id.slice(0, 64) : "",
  meta: normalizeGameMeta(game?.meta, null),
  snapshot: game?.snapshot && typeof game.snapshot === "object"
    ? game.snapshot
    : null
}));
if (!validateBackupState({ ...state, savedGames: normalizedSavedGames })) {
  validatedSavedGames.push(...normalizedSavedGames);
} else {
  const loadedGameIds = new Set();
  normalizedSavedGames.forEach((normalized) => {
    if (!normalized.id || !validatePlainObject(normalized.snapshot) ||
        loadedGameIds.has(normalized.id) ||
        validateBackupState({ ...state, savedGames: [normalized] })) {
      invalidSavedGames = true;
      return;
    }
    loadedGameIds.add(normalized.id);
    validatedSavedGames.push(normalized);
  });
}
state.savedGames = validatedSavedGames;
if (invalidSavedGames || state.savedGames.length !== rawSavedGames.length) {
  stateNeedsMigration = true;
  stateDataWarning = "一部の試合履歴を読み込めませんでした。バックアップを確認してください。";
}

function commitStateCandidate(candidate) {
  const result = persistStateObject(candidate);
  if (!result.ok) {
    showSaveError(result.error);
    return false;
  }
  Object.keys(state).forEach((key) => delete state[key]);
  Object.assign(state, candidate);
  saveDirty = false;
  showSaveError("");
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  renderAll();
  renderGameInfoSummary();
  return true;
}

function readGameInfoFields() {
  const teamA = normalizeName($("gameTeamAInput").value, "1塁側");
  const teamB = normalizeName($("gameTeamBInput").value, "3塁側");
  const scoreA = normalizeOptionalScore($("gameScoreAInput").value);
  const scoreB = normalizeOptionalScore($("gameScoreBInput").value);
  const rawScoreA = $("gameScoreAInput").value.trim();
  const rawScoreB = $("gameScoreBInput").value.trim();
  if ((rawScoreA && scoreA === null) || (rawScoreB && scoreB === null)) {
    return { error: `スコアは0〜${MAX_SCORE}の整数で入力してください。` };
  }
  return {
    meta: {
      ...normalizeGameMeta(state.gameMeta, null),
      date: normalizeGameDate($("gameDateInput").value, null),
      teamA,
      teamB,
      scoreA,
      scoreB,
      memo: $("gameMemoInput").value.trim().slice(0, MAX_GAME_MEMO_LENGTH),
      updatedAt: new Date().toISOString()
    }
  };
}

function renderGameInfoSummary() {
  const meta = state.gameMeta || {};
  const summary = $("gameInfoSummary");
  if (!summary) {
    return;
  }
  const date = meta.date || "日付未設定";
  const score = meta.scoreA === null || meta.scoreB === null
    ? "スコア未設定"
    : `${meta.scoreA}-${meta.scoreB}`;
  summary.textContent = `${date} / ${score}`;
}

function openGameInfoDialog() {
  const meta = normalizeGameMeta(state.gameMeta, null);
  $("gameDateInput").value = meta.date || "";
  $("gameTeamAInput").value = meta.teamA;
  $("gameTeamBInput").value = meta.teamB;
  $("gameScoreAInput").value = meta.scoreA === null ? "" : String(meta.scoreA);
  $("gameScoreBInput").value = meta.scoreB === null ? "" : String(meta.scoreB);
  $("gameMemoInput").value = meta.memo;
  $("gameInfoError").hidden = true;
  $("gameInfoDialog").showModal();
}

function showGameInfoError(message) {
  const error = $("gameInfoError");
  error.textContent = message;
  error.hidden = !message;
}

function saveGameInfoOnly() {
  const result = readGameInfoFields();
  if (result.error) {
    showGameInfoError(result.error);
    return;
  }
  const candidate = cloneJson(state);
  candidate.nameA = result.meta.teamA;
  candidate.nameB = result.meta.teamB;
  candidate.gameMeta = result.meta;
  candidate.activeGameId = result.meta.id;
  if (commitStateCandidate(candidate)) {
    $("gameInfoDialog").close();
  }
}

function makeNextGameId(existingGames) {
  const used = new Set(existingGames.map((game) => game.id));
  let sequence = Date.now();
  let id = `game-${sequence}`;
  while (used.has(id)) {
    sequence += 1;
    id = `game-${sequence}`;
  }
  return id;
}

function resetCurrentForNextGame(candidate, meta, { preserveRegistry = false } = {}) {
  candidate.A = 0;
  candidate.B = 0;
  candidate.nameA = meta.teamA;
  candidate.nameB = meta.teamB;
  candidate.lapsA = [0];
  candidate.lapsB = [0];
  candidate.inning = 1;
  candidate.inningA = 1;
  candidate.inningB = 1;
  candidate.overflowA = null;
  candidate.overflowB = null;
  candidate.unassignedA = [0];
  candidate.unassignedB = [0];
  candidate.inningsA = [[0]];
  candidate.inningsB = [[0]];
  candidate.pitcherIdsA = ["A-1"];
  candidate.pitcherIdsB = ["B-1"];
  candidate.pitcherNamesA = [""];
  candidate.pitcherNamesB = [""];
  const registry = Array.isArray(candidate.playerRegistry)
    ? candidate.playerRegistry
    : [];
  const used = new Set();
  const createPlaceholder = (side) => {
    const currentRef = preserveRegistry
      ? candidate["pitcherPlayerIds" + side]?.[0]
      : "";
    const existingCurrent = registry.find((player) =>
      player.id === currentRef && !used.has(player.id)
    );
    if (existingCurrent) {
      used.add(existingCurrent.id);
      return existingCurrent.id;
    }
    const placeholderName = `${side === "A" ? "1塁側" : "3塁側"} 未選択`;
    const existingPlaceholder = preserveRegistry && registry.find((player) =>
      player.name === placeholderName && !used.has(player.id)
    );
    if (existingPlaceholder) {
      used.add(existingPlaceholder.id);
      return existingPlaceholder.id;
    }
    let sequence = 1;
    let id = `player-${sequence}`;
    while (registry.some((player) => player.id === id) || used.has(id)) {
      sequence += 1;
      id = `player-${sequence}`;
    }
    if (registry.length >= MAX_PLAYER_REGISTRY) {
      return null;
    }
    const player = { id, name: `${side === "A" ? "1塁側" : "3塁側"} 未選択`, jersey: "" };
    registry.push(player);
    used.add(id);
    return id;
  };
  const placeholderA = createPlaceholder("A");
  const placeholderB = createPlaceholder("B");
  if (!placeholderA || !placeholderB) {
    return false;
  }
  candidate.pitcherPlayerIdsA = [placeholderA];
  candidate.pitcherPlayerIdsB = [placeholderB];
  candidate.pitcherOrderA = ["A-1"];
  candidate.pitcherOrderB = ["B-1"];
  candidate.currentPitcherA = "A-1";
  candidate.currentPitcherB = "B-1";
  candidate.gameMeta = {
    id: makeNextGameId(candidate.savedGames),
    date: getLocalDateString(),
    teamA: meta.teamA,
    teamB: meta.teamB,
    scoreA: null,
    scoreB: null,
    memo: "",
    status: "draft",
    updatedAt: new Date().toISOString()
  };
  candidate.activeGameId = candidate.gameMeta.id;
  return true;
}

function saveGameAndNext() {
  const result = readGameInfoFields();
  if (result.error) {
    showGameInfoError(result.error);
    return;
  }
  const candidate = cloneJson(state);
  if (candidate.savedGames.length >= MAX_SAVED_GAMES) {
    showGameInfoError(`保存済み試合は${MAX_SAVED_GAMES}件までです。古い履歴を整理してから保存してください。`);
    return;
  }
  const savedMeta = { ...result.meta, status: "saved" };
  if (candidate.savedGames.some((game) => game.id === savedMeta.id)) {
    showGameInfoError("同じ試合IDの履歴があるため保存できません。ページを再読み込みしてください。");
    return;
  }
  candidate.nameA = savedMeta.teamA;
  candidate.nameB = savedMeta.teamB;
  candidate.gameMeta = savedMeta;
  candidate.savedGames.push({
    id: savedMeta.id,
    meta: savedMeta,
    snapshot: captureGameSnapshot(candidate)
  });
  if (!resetCurrentForNextGame(candidate, savedMeta)) {
    showGameInfoError("次の試合用の選手枠を作成できません。選手登録簿の空きを確認してください。");
    return;
  }
  if (commitStateCandidate(candidate)) {
    $("gameInfoDialog").close();
  }
}

function renderGameHistory() {
  const mount = $("gameHistoryList");
  mount.replaceChildren();
  if (!state.savedGames.length) {
    const empty = document.createElement("p");
    empty.textContent = "保存済み試合はありません。";
    mount.appendChild(empty);
    return;
  }
  state.savedGames.slice().reverse().forEach((game, reverseIndex) => {
    const index = state.savedGames.length - reverseIndex - 1;
    const item = document.createElement("article");
    item.className = "game-history-item";
    const title = document.createElement("strong");
    const meta = game.meta || {};
    title.textContent = `${meta.date || "日付未設定"} / ${meta.teamA || "1塁側"} - ${meta.teamB || "3塁側"}`;
    const detail = document.createElement("small");
    const score = meta.scoreA === null || meta.scoreB === null
      ? "スコア未設定"
      : `${meta.scoreA}-${meta.scoreB}`;
    detail.textContent = `${score}${meta.memo ? ` / ${meta.memo}` : ""}`;
    const actions = document.createElement("div");
    actions.className = "game-history-actions";
    const view = document.createElement("button");
    view.type = "button";
    view.textContent = "内容を見る";
    view.addEventListener("click", () => openHistoryEdit(index, true));
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "訂正する";
    edit.addEventListener("click", () => openHistoryEdit(index, false));
    actions.append(view, edit);
    item.append(title, detail, actions);
    mount.appendChild(item);
  });
}

function appendHistoryField(mount, labelText, value, dataset, disabled) {
  const row = document.createElement("div");
  row.className = "history-edit-row";
  const label = document.createElement("label");
  const inputId = `history-edit-field-${historyFieldSequence++}`;
  label.textContent = labelText;
  label.htmlFor = inputId;
  const input = document.createElement("input");
  input.id = inputId;
  input.value = value === null || value === undefined ? "" : String(value);
  input.disabled = disabled;
  Object.entries(dataset).forEach(([key, entry]) => {
    input.dataset[key] = String(entry);
  });
  row.append(label, input);
  mount.appendChild(row);
}

function getSnapshotPitcherLabel(snapshot, side, index) {
  const registryId = snapshot["pitcherPlayerIds" + side]?.[index];
  const registered = (state.playerRegistry || []).find((player) => player.id === registryId);
  const storedName = String(snapshot["pitcherNames" + side]?.[index] || "").trim();
  const name = storedName || String(registered?.name || "").trim() || `${index + 1}人目`;
  const jersey = String(registered?.jersey || "").trim();
  return `${index + 1}人目 ${name}${jersey ? `（背番号 ${jersey}）` : ""}`;
}

function renderHistoryEditFields(game, readOnly) {
  const mount = $("historyEditFields");
  historyFieldSequence = 0;
  mount.replaceChildren();
  const meta = game.meta;
  appendHistoryField(mount, "試合日", meta.date || "", { historyMeta: "date" }, readOnly);
  appendHistoryField(mount, "1塁側チーム", meta.teamA, { historyMeta: "teamA" }, readOnly);
  appendHistoryField(mount, "3塁側チーム", meta.teamB, { historyMeta: "teamB" }, readOnly);
  appendHistoryField(mount, "1塁側スコア", meta.scoreA, { historyMeta: "scoreA" }, readOnly);
  appendHistoryField(mount, "3塁側スコア", meta.scoreB, { historyMeta: "scoreB" }, readOnly);
  appendHistoryField(mount, "メモ", meta.memo, { historyMeta: "memo" }, readOnly);
  const snapshot = game.snapshot;
  ["A", "B"].forEach((side) => {
    const group = document.createElement("section");
    group.className = "history-edit-group";
    const sideTitle = document.createElement("strong");
    const teamName = snapshot["name" + side] || meta[side === "A" ? "teamA" : "teamB"] ||
      (side === "A" ? "1塁側" : "3塁側");
    sideTitle.textContent = `${teamName} 投手記録`;
    group.appendChild(sideTitle);
    snapshot["innings" + side].forEach((counts, index) => {
      const pitcherLabel = getSnapshotPitcherLabel(snapshot, side, index);
      appendHistoryField(
        group,
        `${pitcherLabel} 未設定分`,
        snapshot["unassigned" + side][index],
        { historyCount: "unassigned", historySide: side, pitcherIndex: index },
        readOnly
      );
      counts.forEach((count, inningIndex) => {
        appendHistoryField(
          group,
          `${pitcherLabel} ${inningIndex + 1}回`,
          count,
          { historyCount: "inning", historySide: side, pitcherIndex: index, inningIndex },
          readOnly
        );
      });
    });
    mount.appendChild(group);
  });
}

function openHistoryEdit(index, readOnly) {
  const game = state.savedGames[index];
  if (!game) {
    return;
  }
  historyEditTarget = { index, readOnly, game: cloneJson(game) };
  $("historyEditTitle").textContent = readOnly ? "試合結果" : "保存済み試合を訂正";
  $("cancelHistoryEdit").textContent = readOnly ? "閉じる" : "キャンセル";
  $("historyEditLead").textContent = readOnly
    ? "保存済み試合の結果を閲覧しています。"
    : "進行中の試合には影響しません。選択した過去試合の記録だけを更新します。";
  renderHistoryEditFields(historyEditTarget.game, readOnly);
  $("saveHistoryEdit").hidden = readOnly;
  $("historyEditError").hidden = true;
  $("historyEditDialog").showModal();
}

function saveHistoryEdit() {
  if (!historyEditTarget || historyEditTarget.readOnly) {
    return;
  }
  const draft = historyEditTarget.game;
  const fields = $("historyEditFields").querySelectorAll("input");
  fields.forEach((input) => {
    if (input.dataset.historyMeta) {
      const key = input.dataset.historyMeta;
      if (key === "date") {
        draft.meta.date = normalizeGameDate(input.value, null);
      } else if (key === "teamA" || key === "teamB") {
        draft.meta[key] = normalizeName(input.value, key === "teamA" ? "1塁側" : "3塁側");
      } else if (key === "memo") {
        draft.meta.memo = input.value.trim().slice(0, MAX_GAME_MEMO_LENGTH);
      } else {
        const score = normalizeOptionalScore(input.value);
        if (input.value.trim() && score === null) {
          throw new Error(`スコアは0〜${MAX_SCORE}の整数で入力してください。`);
        }
        draft.meta[key] = score;
      }
      return;
    }
    const value = Number(input.value);
    if (!Number.isInteger(value) || value < 0 || value > MAX_COUNT) {
      throw new Error(`球数は0〜${MAX_COUNT}の整数で入力してください。`);
    }
    const side = input.dataset.historySide;
    const index = Number(input.dataset.pitcherIndex);
    if (input.dataset.historyCount === "unassigned") {
      draft.snapshot["unassigned" + side][index] = value;
    } else {
      draft.snapshot["innings" + side][index][Number(input.dataset.inningIndex)] = value;
    }
  });
  draft.snapshot.nameA = draft.meta.teamA;
  draft.snapshot.nameB = draft.meta.teamB;
  ["A", "B"].forEach((side) => {
    draft.snapshot["innings" + side].forEach((counts, index) => {
      const total = normalizeCount(draft.snapshot["unassigned" + side][index]) +
        counts.reduce((sum, count) => sum + normalizeCount(count), 0);
      if (total > MAX_COUNT) {
        throw new Error(`投手ごとの合計は${MAX_COUNT}球以内にしてください。`);
      }
    });
    syncSnapshotTotals(draft.snapshot, side);
  });
  const candidate = cloneJson(state);
  candidate.savedGames[historyEditTarget.index] = draft;
  if (commitStateCandidate(candidate)) {
    historyEditTarget = null;
    $("historyEditDialog").close();
  }
}

function showHistoryEditError(message) {
  const error = $("historyEditError");
  error.textContent = message;
  error.hidden = !message;
}

function createBackupPayload() {
  return {
    format: BACKUP_FORMAT,
    exportedAt: new Date().toISOString(),
    state: cloneJson(state)
  };
}

function exportBackup() {
  const payload = JSON.stringify(createBackupPayload(), null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "pitch-counter-backup.json";
  link.click();
  URL.revokeObjectURL(url);
}

function importBackupText(text) {
  if (typeof text !== "string" || text.length > MAX_SAVED_STATE_LENGTH) {
    showSaveError("バックアップが容量上限を超えています。");
    return false;
  }
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    showSaveError("バックアップJSONを読み込めませんでした。");
    return false;
  }
  if (!validatePlainObject(payload) || payload.format !== BACKUP_FORMAT ||
      !validatePlainObject(payload.state)) {
    showSaveError("対応していないバックアップ形式です。");
    return false;
  }
  const error = validateBackupState(payload.state);
  if (error) {
    showSaveError(error);
    return false;
  }
  if (typeof window.confirm === "function" &&
      !window.confirm("現在の端末内データをバックアップで置き換えますか？")) {
    return false;
  }
  return commitStateCandidate(cloneJson(payload.state));
}

function openPlayerSelectDialog(side) {
  if (state[side] > 0) {
    showSaveError("投球後の投手変更は「選手交代」から行ってください。");
    return;
  }
  playerSelectTarget = side;
  const currentIndex = getCurrentPitcherIndex(side);
  const usedOtherSide = new Set(
    (state["pitcherPlayerIds" + (side === "A" ? "B" : "A")] || [])
  );
  const select = $("playerRegistrySelect");
  select.replaceChildren();
  const newOption = document.createElement("option");
  newOption.value = "__new__";
  newOption.textContent = "新しい選手を登録";
  select.appendChild(newOption);
  state.playerRegistry.forEach((player) => {
    const current = getPitcherPlayerId(side, currentIndex) === player.id;
    if (usedOtherSide.has(player.id) || (!current &&
        (state["pitcherPlayerIds" + side] || []).includes(player.id))) {
      return;
    }
    const option = document.createElement("option");
    option.value = player.id;
    option.textContent = `${player.name}${player.jersey ? `（${player.jersey}）` : ""}`;
    select.appendChild(option);
  });
  select.value = "__new__";
  $("playerRegistryName").value = "";
  $("playerRegistryJersey").value = "";
  $("playerRegistryDailyLimit").value = "";
  $("playerSelectError").hidden = true;
  $("playerSelectDialog").showModal();
}

function syncPlayerRegistryDailyLimitField() {
  const player = getRegistryPlayer($("playerRegistrySelect").value);
  $("playerRegistryDailyLimit").value = player?.dailyLimit === null || player?.dailyLimit === undefined
    ? ""
    : String(player.dailyLimit);
}

function confirmPlayerSelect() {
  if (!playerSelectTarget) {
    return;
  }
  const side = playerSelectTarget;
  const index = getCurrentPitcherIndex(side);
  const select = $("playerRegistrySelect");
  const selectedId = select.value;
  const candidate = cloneJson(state);
  const candidatePlayer = candidate.playerRegistry?.find((entry) => entry.id === selectedId);
  let player = candidatePlayer;
  const parsedLimit = parseDailyLimitInput($("playerRegistryDailyLimit").value);
  if (!parsedLimit.ok) {
    $("playerSelectError").textContent = parsedLimit.error;
    $("playerSelectError").hidden = false;
    return;
  }
  const otherSide = side === "A" ? "B" : "A";
  if (player && (candidate["pitcherPlayerIds" + otherSide] || []).includes(player.id)) {
    $("playerSelectError").textContent = "同じ試合の反対側で使用中の選手は選べません。";
    $("playerSelectError").hidden = false;
    return;
  }
  if (select.value === "__new__") {
    player = registerPlayer(
      $("playerRegistryName").value,
      $("playerRegistryJersey").value,
      parsedLimit.value,
      candidate
    );
  } else if (player) {
    // 既存選手の空欄は、選択だけで設定を消さないため現設定を維持する。
    if (String($("playerRegistryDailyLimit").value).trim()) {
      player.dailyLimit = parsedLimit.value;
    }
  }
  if (!player) {
    $("playerSelectError").textContent = "選手を登録できません。選手名を入力してください。";
    $("playerSelectError").hidden = false;
    return;
  }
  candidate["pitcherPlayerIds" + side][index] = player.id;
  candidate["pitcherNames" + side][index] = player.name;
  syncSideTotalsForState(candidate, side);
  if (!commitStateCandidate(candidate)) {
    $("playerSelectError").textContent = lastSaveError || "選手設定を保存できませんでした。";
    $("playerSelectError").hidden = false;
    return;
  }
  playerSelectTarget = null;
  $("playerSelectDialog").close();
}

let dailyLimitTarget = null;

function openDailyLimitDialog(side) {
  const playerId = getPitcherPlayerId(side, getCurrentPitcherIndex(side));
  const player = getRegistryPlayer(playerId);
  if (!player) {
    showSaveError("現在投手を選手登録簿から確認できません。");
    return;
  }
  dailyLimitTarget = playerId;
  $("dailyLimitLead").textContent = `${player.name || "現在投手"}の日次上限を設定します。空欄で上限なしになります。`;
  $("dailyLimitInput").value = player.dailyLimit === null || player.dailyLimit === undefined
    ? ""
    : String(player.dailyLimit);
  $("dailyLimitError").hidden = true;
  $("dailyLimitDialog").showModal();
}

function confirmDailyLimit() {
  if (!dailyLimitTarget) {
    return;
  }
  const result = setPlayerDailyLimit(dailyLimitTarget, $("dailyLimitInput").value);
  if (!result.ok) {
    $("dailyLimitError").textContent = result.error;
    $("dailyLimitError").hidden = false;
    return;
  }
  dailyLimitTarget = null;
  $("dailyLimitDialog").close();
}

$("gameInfoButton").addEventListener("click", openGameInfoDialog);
$("closeGameInfo").addEventListener("click", () => $("gameInfoDialog").close());
$("cancelGameInfo").addEventListener("click", () => $("gameInfoDialog").close());
$("saveGameInfo").addEventListener("click", saveGameInfoOnly);
$("saveGameAndNext").addEventListener("click", saveGameAndNext);
$("gameHistoryButton").addEventListener("click", () => {
  renderGameHistory();
  $("gameHistoryDialog").showModal();
});
$("closeGameHistory").addEventListener("click", () => $("gameHistoryDialog").close());
$("closeGameHistoryBottom").addEventListener("click", () => $("gameHistoryDialog").close());
$("cancelHistoryEdit").addEventListener("click", () => $("historyEditDialog").close());
$("closeHistoryEdit").addEventListener("click", () => $("historyEditDialog").close());
$("saveHistoryEdit").addEventListener("click", () => {
  try {
    saveHistoryEdit();
  } catch (error) {
    showHistoryEditError(error instanceof Error ? error.message : "訂正を保存できませんでした。");
  }
});
$("exportBackupButton").addEventListener("click", exportBackup);
$("importBackupButton").addEventListener("click", () => $("backupFileInput").click());
$("backupFileInput").addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (!file) {
    return;
  }
  const reader = new FileReader();
  reader.addEventListener("load", () => importBackupText(String(reader.result || "")));
  reader.addEventListener("error", () => showSaveError("バックアップファイルを読み込めませんでした。"));
  reader.readAsText(file);
  event.target.value = "";
});
document.querySelectorAll("[data-select-pitcher]").forEach((button) => {
  button.addEventListener("click", () => openPlayerSelectDialog(button.dataset.selectPitcher));
});
document.querySelectorAll("[data-daily-limit]").forEach((button) => {
  button.addEventListener("click", () => openDailyLimitDialog(button.dataset.dailyLimit));
});
$("cancelPlayerSelect").addEventListener("click", () => {
  playerSelectTarget = null;
  $("playerSelectDialog").close();
});
$("closePlayerSelect").addEventListener("click", () => {
  playerSelectTarget = null;
  $("playerSelectDialog").close();
});
$("playerRegistrySelect").addEventListener("change", syncPlayerRegistryDailyLimitField);
$("cancelDailyLimit").addEventListener("click", () => {
  dailyLimitTarget = null;
  $("dailyLimitDialog").close();
});
$("closeDailyLimit").addEventListener("click", () => {
  dailyLimitTarget = null;
  $("dailyLimitDialog").close();
});
$("confirmDailyLimit").addEventListener("click", confirmDailyLimit);
$("confirmPlayerSelect").addEventListener("click", confirmPlayerSelect);

/* ==================================================
   PWA install
================================================== */

const installButton =
  $("installButton");

const installButtonText =
  $("installButtonText");

const installDialog =
  $("installDialog");

const installHelp =
  $("installHelp");

const installTitle =
  $("installTitle");

let deferredInstallPrompt = null;

const installParams =
  new URLSearchParams(
    window.location.search
  );

const wantsInstall =
  installParams.get("install") === "1";

const isStandalone =
  window.matchMedia(
    "(display-mode: standalone)"
  ).matches ||
  window.navigator.standalone === true;

const isIOS =
  /iphone|ipad|ipod/i.test(
    navigator.userAgent
  );

const isAndroid =
  /android/i.test(
    navigator.userAgent
  );

function showInstallButton() {
  /*
    LPの「今すぐ使う」から来た場合は
    インストールUIを出さない。

    /counter/?install=1 の時だけ表示する。
  */
  if (isStandalone || !wantsInstall) {
    installButton.hidden = true;
    return;
  }

  installButtonText.textContent =
    isIOS
      ? "ホーム画面に追加（3ステップ）"
      : "このカウンターをインストール";

  installButton.hidden = false;
}

showInstallButton();

/*
  LPで「インストールして使う」を選んだiPhoneは、
  追加でもう一度ボタンを押させず、手順を自動表示する。
*/
if (
  isIOS &&
  wantsInstall &&
  !isStandalone
) {
  window.setTimeout(
    () => {
      installTitle.textContent =
        "ホーム画面に追加";

      installHelp.textContent =
        "迷いやすい2か所だけ確認してください。";

      $("iosInstallSteps").hidden =
        false;

      $("androidInstallSteps").hidden =
        true;

      if (!installDialog.open) {
        installDialog.showModal();
      }
    },
    180
  );
}

window.addEventListener(
  "beforeinstallprompt",
  (event) => {
    event.preventDefault();

    deferredInstallPrompt =
      event;

    if (wantsInstall) {
      showInstallButton();
    }
  }
);

installButton.addEventListener(
  "click",
  async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();

      await deferredInstallPrompt.userChoice;

      deferredInstallPrompt = null;
      installButton.hidden = true;

      return;
    }

    installTitle.textContent =
      "このカウンターをアプリとして使う";

    const iosSteps =
      $("iosInstallSteps");

    const androidSteps =
      $("androidInstallSteps");

    if (isIOS) {
      installTitle.textContent =
        "iPhoneのホーム画面に追加";

      installHelp.textContent =
        "迷いやすい2か所だけ確認してください。";

      iosSteps.hidden = false;
      androidSteps.hidden = true;
    } else if (isAndroid) {
      installTitle.textContent =
        "Androidにインストール";

      installHelp.textContent =
        "通常はインストールボタンだけで完了します。出ない場合だけChromeメニューを使います。";

      iosSteps.hidden = true;
      androidSteps.hidden = false;
    } else {
      installTitle.textContent =
        "このカウンターをインストール";

      installHelp.textContent =
        "ブラウザのメニューにある「インストール」または「ホーム画面に追加」を選んでください。";

      iosSteps.hidden = true;
      androidSteps.hidden = true;
    }

    installDialog.showModal();
  }
);

$("closeInstall").addEventListener(
  "click",
  () => {
    installDialog.close();
  }
);

$("closeInstallTop").addEventListener(
  "click",
  () => {
    installDialog.close();
  }
);

window.addEventListener(
  "appinstalled",
  () => {
    installButton.hidden = true;
  }
);


/* ==================================================
   Knowledge / Share
================================================== */

const SHARE_URL =
  "https://baseball-pitch-counter.refrain62.workers.dev/";

const SHARE_TITLE =
  "投球数カウンター";

const SHARE_TEXT =
  "1塁側・3塁側を同時に数えられる、シンプルな野球用の投球数カウンターです。";

const knowledgeDialog =
  $("knowledgeDialog");

const shareDialog =
  $("shareDialog");

$("knowledgeButton").addEventListener(
  "click",
  () => {
    knowledgeDialog.showModal();
  }
);

function closeKnowledgeDialog() {
  knowledgeDialog.close();
}

$("closeKnowledge").addEventListener(
  "click",
  closeKnowledgeDialog
);

$("closeKnowledgeBottom").addEventListener(
  "click",
  closeKnowledgeDialog
);

$("shareButton").addEventListener(
  "click",
  () => {
    $("copyShareStatus").textContent =
      "URLをクリップボードへコピー";

    shareDialog.showModal();
  }
);

function closeShareDialog() {
  shareDialog.close();
}

$("closeShare").addEventListener(
  "click",
  closeShareDialog
);

$("closeShareBottom").addEventListener(
  "click",
  closeShareDialog
);

$("nativeShareButton").addEventListener(
  "click",
  async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: SHARE_TITLE,
          text: SHARE_TEXT,
          url: SHARE_URL
        });
      } catch (error) {
        /*
          ユーザーが共有シートを閉じた場合もここへ来る。
          カウンター操作には影響させない。
        */
        if (error && error.name !== "AbortError") {
          console.warn(
            "Share failed",
            error
          );
        }
      }

      return;
    }

    /*
      Web Share非対応ブラウザではコピーへフォールバック。
    */
    await copyShareUrl();
  }
);

async function copyShareUrl() {
  const status =
    $("copyShareStatus");

  try {
    if (
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      await navigator.clipboard.writeText(
        SHARE_URL
      );
    } else {
      const textarea =
        document.createElement("textarea");

      textarea.value = SHARE_URL;
      textarea.setAttribute(
        "readonly",
        ""
      );
      textarea.style.position =
        "fixed";
      textarea.style.opacity =
        "0";

      document.body.appendChild(
        textarea
      );

      textarea.select();

      const copied =
        document.execCommand("copy");

      textarea.remove();

      if (!copied) {
        throw new Error(
          "Copy command failed"
        );
      }
    }

    status.textContent =
      "コピーしました";

    vibrate(18);
  } catch (error) {
    console.warn(
      "Copy failed",
      error
    );

    status.textContent =
      "コピーできませんでした";
  }
}

$("copyShareLink").addEventListener(
  "click",
  () => {
    void copyShareUrl();
  }
);

/* ==================================================
   Service Worker
================================================== */

if ("serviceWorker" in navigator) {
  window.addEventListener(
    "load",
    () => {
      navigator.serviceWorker
        .register(
          "/counter/sw.js",
          {
            scope: "/counter/"
          }
        )
        .catch((error) => {
          console.warn(
            "Service Worker registration failed",
            error
          );
        });
    }
  );
}

/* ==================================================
   初期化
================================================== */

initDigits("countA");
initDigits("countB");
renderAll();
renderGameInfoSummary();

if (stateNeedsMigration) {
  // 旧 v3 データも、初回表示時に未設定分を含む形式へ移行して保存する。
  saveDirty = true;
  flushSave();
}
if (stateDataWarning) {
  showSaveError(stateDataWarning);
}

/*
  初回ユーザー操作より前に AudioContext は開始できないため、
  pointerdown を受けたらロード開始。
  Promise は1本に固定される。
*/
document.addEventListener(
  "pointerdown",
  () => {
    void loadCounterClickSound();
  },
  {
    once: true,
    passive: true
  }
);
