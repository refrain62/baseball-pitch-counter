const assert = require("node:assert/strict");
const { existsSync, readFileSync } = require("node:fs");
const test = require("node:test");
const { pathToFileURL } = require("node:url");
const vm = require("node:vm");

const root = pathToFileURL(`${__dirname}\\..\\`);

function read(relativePath) {
  return readFileSync(new URL(relativePath, root), "utf8");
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
      }
    };
    this._classes = new Set();
    this.hidden = false;
    this.disabled = false;
    this.open = false;
    this.value = "";
    this.textContent = "";
    this.style = {};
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

  find(predicate) {
    for (const child of this.children) {
      if (predicate(child)) {
        return child;
      }
      const nested = child.find?.(predicate);
      if (nested) {
        return nested;
      }
    }
    return null;
  }

  querySelector(selector) {
    if (selector === "input") {
      return this.find((child) => child.tagName === "INPUT");
    }
    return null;
  }

  querySelectorAll() {
    return [];
  }

  closest() {
    return this;
  }

  setAttribute() {}

  removeAttribute() {}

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
}

function createCounterHarness(saved = null) {
  const elements = new Map();
  const make = (id, tagName = "div") => {
    const element = new FakeElement(tagName, id);
    elements.set(id, element);
    return element;
  };
  const plusA = make("plusA", "button");
  plusA.dataset.plus = "A";
  const plusB = make("plusB", "button");
  plusB.dataset.plus = "B";
  const undoA = make("undoA", "button");
  undoA.dataset.undo = "A";
  const undoB = make("undoB", "button");
  undoB.dataset.undo = "B";
  const changeA = make("changeA", "button");
  changeA.dataset.changePlayer = "A";
  const changeB = make("changeB", "button");
  changeB.dataset.changePlayer = "B";
  const resetA = make("resetA", "button");
  resetA.dataset.reset = "A";
  const resetB = make("resetB", "button");
  resetB.dataset.reset = "B";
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
  const document = {
    getElementById: (id) => elements.get(id) || make(id),
    createElement: (tagName) => new FakeElement(tagName),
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
      if (selector === "[data-plus]") {
        return [plusA, plusB];
      }
      if (selector === "[data-undo]") {
        return [undoA, undoB];
      }
      if (selector === "[data-change-player]") {
        return [changeA, changeB];
      }
      if (selector === "[data-reset]") {
        return [resetA, resetB];
      }
      return [];
    }
  };
  const window = {
    location: { search: "" },
    navigator: { standalone: false, userAgent: "" },
    addEventListener: () => undefined,
    clearTimeout: () => undefined,
    setTimeout: () => 1,
    matchMedia: () => ({ matches: false })
  };
  const context = {
    console: { warn: () => undefined },
    document,
    localStorage: storage,
    navigator: window.navigator,
    window,
    fetch: async () => ({ ok: false }),
    URLSearchParams,
    setTimeout: window.setTimeout
  };

  const counter = read("public/counter/counter.js");
  vm.runInNewContext(
    `${counter}\n;globalThis.__state = state;`,
    context
  );

  return {
    context,
    state: context.__state,
    storage,
    element: (id) => elements.get(id),
    emitDocument: (type, event) => document.emit(type, event)
  };
}

test("security headers keep browser capabilities on the same origin", () => {
  const headers = read("public/_headers");

  assert.match(headers, /Strict-Transport-Security: max-age=31536000/);
  assert.match(headers, /X-Content-Type-Options: nosniff/);
  assert.match(headers, /X-Frame-Options: DENY/);
  assert.match(headers, /script-src 'self'/);
  assert.match(headers, /script-src-attr 'none'/);
  assert.match(headers, /worker-src 'self'/);
  assert.match(headers, /frame-ancestors 'none'/);
  assert.doesNotMatch(headers, /img-src 'self' data:/);
});

test("saved counter state is bounded and projected onto known fields", () => {
  const counter = read("public/counter/counter.js");

  assert.match(counter, /MAX_SAVED_STATE_LENGTH = 2_000_000/);
  assert.match(counter, /savedText\.length <= MAX_SAVED_STATE_LENGTH/);
  assert.match(counter, /!Array\.isArray\(saved\)/);
  assert.match(counter, /function normalizeName\(value, fallback\)/);
  assert.match(counter, /Object\.prototype\.hasOwnProperty\.call\(saved, key\)/);
  assert.doesNotMatch(counter, /state = \{ \.\.\.state, \.\.\.saved \}/);
  assert.doesNotMatch(counter, /\.innerHTML\s*=/);
});

test("malformed saved names cannot expand the persisted state shape", () => {
  const counter = read("public/counter/counter.js").replaceAll("\r\n", "\n");
  const initialization = counter.slice(
    0,
    counter.indexOf("/* ==================================================\n   保存")
  );
  const saved = {
    nameA: "  12345678901234567890  ",
    unassignedA: [1],
    unassignedB: [0],
    inningsA: [[2]],
    inningsB: [[0]],
    inning: 1,
    inningA: 1,
    inningB: 1,
    overflowA: {
      count: { toString: 1 },
      discarded: { valueOf: 1 }
    },
    unknownField: "must be dropped"
  };
  const context = {
    console,
    localStorage: {
      getItem: () => JSON.stringify(saved)
    }
  };

  vm.runInNewContext(
    `${initialization}\n;globalThis.__state = state;`,
    context
  );

  assert.equal(context.__state.nameA, "123456789012");
  assert.equal(context.__state.nameB, "3塁側");
  assert.equal(context.__state.unknownField, undefined);
});

test("count normalization rejects object coercion and accepts bounded numeric values", () => {
  const counter = read("public/counter/counter.js").replaceAll("\r\n", "\n");
  const normalizeSource = counter.slice(
    0,
    counter.indexOf("state.inning = Math.max")
  );
  const context = {
    console,
    localStorage: { getItem: () => null }
  };

  vm.runInNewContext(
    `${normalizeSource}\n;globalThis.__normalizeCount = normalizeCount;`,
    context
  );

  assert.equal(context.__normalizeCount({ toString: 1 }), 0);
  assert.equal(context.__normalizeCount(true), 0);
  assert.equal(context.__normalizeCount("12"), 12);
  assert.equal(context.__normalizeCount(2_000), 999);
});

test("pitcher reentry state keeps a stable identity and restores the referenced current pitcher", () => {
  const counter = read("public/counter/counter.js").replaceAll("\r\n", "\n");
  const initialization = counter.slice(
    0,
    counter.indexOf("/* ==================================================\n   保存")
  );
  const saved = {
    A: 0,
    B: 0,
    nameA: "1塁側",
    nameB: "3塁側",
    lapsA: [999],
    lapsB: [],
    inning: 2,
    inningA: 2,
    inningB: 1,
    unassignedA: [0, 0],
    unassignedB: [0],
    inningsA: [[999, 0], [0, 1]],
    inningsB: [[0]],
    pitcherIdsA: ["A-1", "A-2"],
    pitcherNamesA: ["田中", "10"],
    pitcherOrderA: ["A-1", "A-2", "A-1"],
    currentPitcherA: "A-1"
  };
  const context = {
    console,
    localStorage: {
      getItem: () => JSON.stringify(saved)
    }
  };

  vm.runInNewContext(
    `${initialization}\n;globalThis.__state = state;`,
    context
  );

  assert.deepEqual(Array.from(context.__state.pitcherIdsA), ["A-1", "A-2"]);
  assert.deepEqual(Array.from(context.__state.pitcherOrderA), ["A-1", "A-2", "A-1"]);
  assert.equal(context.__state.currentPitcherA, "A-1");
  assert.equal(context.__state.A, 999);
  assert.equal(context.__state.B, 0);
  assert.deepEqual(Array.from(context.__state.pitcherNamesA), ["田中", "10"]);
});

test("empty pitcher identity arrays are repaired to one safe current record", () => {
  const counter = read("public/counter/counter.js").replaceAll("\r\n", "\n");
  const initialization = counter.slice(
    0,
    counter.indexOf("/* ==================================================\n   保存")
  );
  const saved = {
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
    pitcherIdsA: [],
    pitcherIdsB: [],
    pitcherOrderA: [],
    pitcherOrderB: [],
    pitcherNamesA: [],
    pitcherNamesB: []
  };
  const context = {
    console,
    localStorage: {
      getItem: () => JSON.stringify(saved)
    }
  };

  vm.runInNewContext(
    `${initialization}\n;globalThis.__state = state;`,
    context
  );

  assert.equal(context.__state.inningsA.length, 1);
  assert.equal(context.__state.inningsB.length, 1);
  assert.equal(context.__state.A, 0);
  assert.equal(context.__state.B, 0);
  assert.equal(context.__state.currentPitcherA, "A-1");
});

test("overflow keeps the latest pitcher IDs and names aligned with displayed numbers", () => {
  const counter = read("public/counter/counter.js").replaceAll("\r\n", "\n");
  const initialization = counter.slice(
    0,
    counter.indexOf("/* ==================================================\n   保存")
  );
  const ids = Array.from({ length: 1000 }, (_, index) => `A-${index + 1}`);
  const names = Array.from({ length: 1000 }, (_, index) => `投手${index + 1}`);
  const saved = {
    A: 0,
    B: 0,
    nameA: "1塁側",
    nameB: "3塁側",
    lapsA: Array(1000).fill(0),
    lapsB: [],
    inning: 1,
    inningA: 1,
    inningB: 1,
    unassignedA: Array(1000).fill(0),
    unassignedB: [0],
    inningsA: Array.from({ length: 1000 }, () => [0]),
    inningsB: [[0]],
    pitcherIdsA: ids,
    pitcherNamesA: names,
    pitcherOrderA: ["A-1000"],
    currentPitcherA: "A-1000"
  };
  const context = {
    console,
    localStorage: {
      getItem: () => JSON.stringify(saved)
    }
  };

  vm.runInNewContext(
    `${initialization}\n;globalThis.__state = state;`,
    context
  );

  assert.equal(context.__state.pitcherIdsA.length, 100);
  assert.equal(context.__state.pitcherIdsA[0], "A-901");
  assert.equal(context.__state.pitcherNamesA[0], "投手901");
  assert.equal(context.__state.pitcherIdsA[99], "A-1000");
  assert.equal(context.__state.pitcherNamesA[99], "投手1000");
  assert.equal(context.__state.overflowA.count, 900);
  assert.equal(context.__state.overflowA.pitcherIds[0], "A-1");
  assert.equal(context.__state.overflowA.pitcherNames[0], "投手1");
  assert.equal(context.__state.overflowA.pitcherIds[899], "A-900");
  assert.equal(context.__state.overflowA.pitcherNames[899], "投手900");

  saved.A = 1;
  saved.inningsA[999] = [1];
  const harness = createCounterHarness(saved);
  harness.element("changeA").emit("click");
  const option = harness.element("playerChangeTarget").children.find(
    (candidate) => candidate.value === "A-901"
  );
  assert.ok(option);
  assert.match(option.textContent, /^901人目の投手/);
  assert.match(option.textContent, /投手901/);
});

test("pitcher reentry switches back to the same record and aggregates the selected inning", () => {
  const counter = read("public/counter/counter.js").replaceAll("\r\n", "\n");
  const executable = counter.slice(
    0,
    counter.indexOf("/* ==================================================\n   イニング選択")
  );
  const saved = {
    A: 3,
    B: 1,
    nameA: "1塁側",
    nameB: "3塁側",
    lapsA: [2],
    lapsB: [],
    inning: 1,
    inningA: 1,
    inningB: 1,
    unassignedA: [0, 0],
    unassignedB: [0],
    inningsA: [[2], [3]],
    inningsB: [[1]],
    pitcherIdsA: ["A-1", "A-2"],
    pitcherNamesA: ["先発", "継投"],
    pitcherOrderA: ["A-1", "A-2"],
    currentPitcherA: "A-2",
    pitcherIdsB: ["B-1"],
    pitcherNamesB: [""],
    pitcherOrderB: ["B-1"],
    currentPitcherB: "B-1"
  };
  const context = {
    console,
    localStorage: {
      getItem: () => JSON.stringify(saved)
    },
    window: {
      addEventListener: () => undefined,
      clearTimeout: () => undefined,
      matchMedia: () => ({ matches: false })
    },
    document: {
      addEventListener: () => undefined,
      querySelectorAll: () => [],
      getElementById: () => ({ addEventListener: () => undefined })
    }
  };

  vm.runInNewContext(
    `${executable}\n;globalThis.__switchPitcher = switchPitcher; globalThis.__state = state; globalThis.__getPitcherCounts = getPitcherCounts; globalThis.__syncSideTotals = syncSideTotals;`,
    context
  );

  assert.equal(context.__switchPitcher("A", "A-1").ok, true);
  assert.equal(context.__state.currentPitcherA, "A-1");
  assert.equal(context.__state.A, 2);

  const counts = context.__getPitcherCounts("A", 0);
  counts[0] += 4;
  context.__syncSideTotals("A");
  assert.equal(context.__state.A, 6);
  assert.deepEqual(Array.from(context.__state.inningsA[0]), [6]);
  assert.deepEqual(Array.from(context.__state.pitcherOrderA), ["A-1", "A-2", "A-1"]);
  assert.equal(context.__state.B, 1);

  context.__state.inningA = 2;
  const otherInningCounts = context.__getPitcherCounts("A", 0);
  otherInningCounts[1] += 3;
  context.__syncSideTotals("A");
  assert.equal(context.__state.A, 9);
  assert.deepEqual(Array.from(context.__state.inningsA[0]), [6, 3]);
  context.__state.inningA = 1;

  assert.equal(context.__switchPitcher("A", "__new__", "新投手").ok, true);
  assert.deepEqual(Array.from(context.__state.pitcherIdsA), ["A-1", "A-2", "A-3"]);
  assert.equal(context.__state.pitcherNamesA[2], "新投手");

  for (let number = 4; number <= 100; number += 1) {
    context.__state.pitcherIdsA.push(`A-${number}`);
    context.__state.pitcherNamesA.push("");
    context.__state.unassignedA.push(0);
    context.__state.inningsA.push([0]);
  }
  context.__state.inningsA[99][0] = 1;
  context.__state.currentPitcherA = "A-100";
  context.__state.pitcherOrderA.push("A-100");
  context.__state.A = 1;
  assert.equal(context.__switchPitcher("A", "A-1").ok, true);
  assert.equal(context.__state.currentPitcherA, "A-1");
  assert.equal(context.__switchPitcher("A", "__new__").ok, false);
  assert.equal(context.__state.B, 1);
});

test("counter events add, undo, correct, reset, and tolerate save failures", () => {
  const harness = createCounterHarness();
  const plusA = harness.element("plusA");
  const undoA = harness.element("undoA");

  plusA.emit("click");
  plusA.emit("click");
  assert.equal(harness.state.A, 2);
  assert.equal(harness.state.inningsA[0][0], 2);

  undoA.emit("click");
  assert.equal(harness.state.A, 1);
  assert.equal(harness.state.inningsA[0][0], 1);

  plusA.emit("click");
  const chip = harness.element("lapA").find(
    (element) => element.dataset.editInning === "A"
  );
  assert.ok(chip);
  harness.emitDocument("click", { target: chip });
  const editInput = harness.element("pitcherEditFields").querySelector("input");
  editInput.value = "7";
  harness.element("savePitcherEdit").emit("click");
  assert.equal(harness.state.A, 7);
  assert.equal(harness.state.inningsA[0][0], 7);

  harness.element("resetA").emit("click");
  harness.element("confirmReset").emit("click");
  assert.equal(harness.state.A, 0);
  assert.deepEqual(Array.from(harness.state.inningsA[0]), [0]);

  harness.element("plusB").emit("click");
  harness.storage.fail = true;
  assert.doesNotThrow(() => {
    harness.element("nameA").value = "保存失敗確認";
    harness.element("nameA").emit("change", { target: harness.element("nameA") });
  });

  harness.storage.fail = false;
  harness.element("allResetButton").emit("click");
  harness.element("confirmAllReset").emit("click");
  assert.equal(harness.state.A, 0);
  assert.equal(harness.state.B, 0);
  assert.deepEqual(Array.from(harness.state.pitcherIdsA), ["A-1"]);
  assert.deepEqual(Array.from(harness.state.pitcherIdsB), ["B-1"]);
});

test("plus events keep a reentered pitcher at the 999-ball limit", () => {
  const harness = createCounterHarness();
  const plusA = harness.element("plusA");
  const changeA = harness.element("changeA");
  const confirm = harness.element("confirmPlayerChange");
  const target = harness.element("playerChangeTarget");

  plusA.emit("click");
  changeA.emit("click");
  confirm.emit("click");
  plusA.emit("click");
  assert.equal(harness.state.pitcherIdsA.length, 2);

  harness.state.inningsA[0][0] = 999;
  harness.state.currentPitcherA = "A-2";
  harness.state.A = 1;
  changeA.emit("click");
  target.value = "A-1";
  target.emit("change");
  confirm.emit("click");
  assert.equal(harness.state.currentPitcherA, "A-1");
  assert.equal(harness.state.A, 999);

  plusA.emit("click");
  assert.equal(harness.state.A, 999);
  assert.equal(harness.state.inningsA[0][0], 999);
});

test("service worker caches only the declared shell and same path responses", () => {
  const serviceWorker = read("public/counter/sw.js");

  assert.match(serviceWorker, /const APP_SHELL_URLS = new Set/);
  assert.match(serviceWorker, /url\.href/);
  assert.match(serviceWorker, /url\.origin === self\.location\.origin/);
  assert.match(serviceWorker, /responseUrl\.origin === self\.location\.origin/);
  assert.match(serviceWorker, /requestUrl\.pathname !== responseUrl\.pathname/);
  assert.match(serviceWorker, /url\.pathname !== "\/counter\/"/);
  assert.match(serviceWorker, /key\.startsWith\("pitch-counter-shell-"\)/);
  assert.match(serviceWorker, /caches\.open\(CACHE_NAME\)/);
  assert.doesNotMatch(serviceWorker, /caches\.match\(/);
});

test("service worker does not let an asset navigation replace the app shell", async () => {
  const serviceWorker = read("public/counter/sw.js");
  const cacheName = serviceWorker.match(
    /const CACHE_NAME\s*=\s*["']([^"']+)["'];/
  )?.[1];
  assert.ok(cacheName);
  const handlers = {};
  const cachedRequests = [];
  const cacheEntries = new Map([
    [cacheName, new Map()],
    [
      "other-cache",
      new Map([
        ["/counter/", new Response("poison")],
        [
          "https://example.test/counter/counter.js?v=52",
          new Response("poison")
        ]
      ])
    ]
  ]);
  const cacheKey = (request) =>
    typeof request === "string" ? request : request.url;
  const namedCache = {
    match: async (request) =>
      cacheEntries.get(cacheName).get(cacheKey(request)) || null,
    put: async (request, response) => {
      const key = cacheKey(request);
      cachedRequests.push(key);
      cacheEntries.get(cacheName).set(key, response);
    }
  };
  const otherCache = {
    match: async (request) =>
      cacheEntries.get("other-cache").get(cacheKey(request)) || null
  };
  const cache = {
    match: async () => {
      throw new Error("global CacheStorage.match must not be used");
    },
    open: async (name) =>
      name === cacheName ? namedCache : otherCache,
    keys: async () => [],
    delete: async () => true
  };
  let failFetch = false;
  const responseFor = (path, body = "network") => {
    const response = new Response(body, { status: 200 });
    Object.defineProperty(response, "url", {
      value: `https://example.test${path}`
    });
    return response;
  };
  const context = {
    Response,
    Request,
    URL,
    console,
    fetch: async (request) => {
      if (failFetch) {
        throw new Error("offline");
      }

      return responseFor(new URL(request.url).pathname);
    },
    caches: cache,
    self: {
      location: { origin: "https://example.test" },
      addEventListener: (type, handler) => {
        handlers[type] = handler;
      },
      clients: { claim: async () => undefined },
      skipWaiting: async () => undefined
    }
  };

  vm.runInNewContext(serviceWorker, context);

  let assetNavigationResponse;
  handlers.fetch({
    request: {
      url: "https://example.test/assets/install-iphone-share.png",
      method: "GET",
      mode: "navigate"
    },
    respondWith: (response) => {
      assetNavigationResponse = response;
    },
    waitUntil: () => undefined
  });

  assert.equal(assetNavigationResponse, undefined);

  let tamperedAssetResponse;
  handlers.fetch({
    request: {
      url: "https://example.test/counter/counter.js?tampered=1",
      method: "GET",
      mode: "same-origin"
    },
    respondWith: (response) => {
      tamperedAssetResponse = response;
    },
    waitUntil: () => undefined
  });

  assert.equal(tamperedAssetResponse, undefined);

  let shellResponse;
  const pendingWrites = [];
  handlers.fetch({
    request: {
      url: "https://example.test/counter/",
      method: "GET",
      mode: "navigate"
    },
    respondWith: (response) => {
      shellResponse = response;
    },
    waitUntil: (promise) => {
      pendingWrites.push(promise);
    }
  });

  await shellResponse;
  await Promise.all(pendingWrites);
  assert.deepEqual(cachedRequests, ["/counter/"]);

  cacheEntries
    .get(cacheName)
    .set(
      "https://example.test/counter/counter.js?v=52",
      new Response("trusted-cache")
    );
  failFetch = true;
  let offlineAssetResponse;
  handlers.fetch({
    request: {
      url: "https://example.test/counter/counter.js?v=52",
      method: "GET",
      mode: "same-origin"
    },
    respondWith: (response) => {
      offlineAssetResponse = response;
    },
    waitUntil: () => undefined
  });

  const offlineAsset = await offlineAssetResponse;
  assert.equal(offlineAsset.status, 200);
  assert.equal(await offlineAsset.text(), "trusted-cache");
});

test("dependency metadata uses one pinned pnpm lockfile", () => {
  const packageJson = JSON.parse(read("package.json"));
  const lockfile = read("pnpm-lock.yaml");

  assert.equal(packageJson.devDependencies.wrangler, "4.171.0");
  assert.equal(packageJson.packageManager, "pnpm@10.26.0");
  assert.equal(packageJson.pnpm.overrides.undici, "7.30.1");
  assert.match(lockfile, /specifier: 4\.171\.0/);
  assert.match(lockfile, /version: 4\.171\.0/);
  assert.match(lockfile, /undici: 7\.30\.1/);
  assert.match(lockfile, /undici@7\.30\.1/);
  assert.equal(existsSync(new URL("package-lock.json", root)), false);
});
