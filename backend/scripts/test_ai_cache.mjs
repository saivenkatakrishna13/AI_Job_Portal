#!/usr/bin/env node
// Offline unit test for the §7A load-reduction layer.
// No network, no keys, no dotenv: everything here is the pure machinery.
//
// Assertions:
//  (1) a cached entry is returned while fresh and expires on the injected clock
//  (2) the store evicts least-recently-used entries beyond its bound
//  (3) two identical concurrent requests share ONE provider call (de-dup)
//  (4) a resolved result is reused (cache hit = zero provider calls)
//  (5) different inputs are not conflated
//  (6) the limiter never exceeds AI_MAX_CONCURRENT in flight, runs everything,
//      and preserves FIFO order
import {
  createTtlCache,
  createLimiter,
  createCachedRunner,
} from "../services/aiService.js";

let PASS = 0;
let FAIL = 0;
const check = (label, ok) => {
  if (ok) {
    console.log(`PASS  ${label}`);
    PASS += 1;
  } else {
    console.log(`FAIL  ${label}`);
    FAIL += 1;
  }
};

// ---- (1)+(2) TTL cache ---------------------------------------------------
let clock = 1_000_000;
const cache = createTtlCache({ ttlMs: 1000, max: 2, now: () => clock });
cache.set("a", { value: 1 });
check("fresh entry is returned", cache.get("a")?.value === 1);
clock += 1001;
check("entry expires with the clock", cache.get("a") === undefined);

cache.set("x", 1);
cache.set("y", 2);
cache.set("z", 3); // max 2 -> "x" evicted
check("store is bounded (LRU eviction)", cache.size() === 2 && cache.get("x") === undefined);

// ---- (3)+(4)+(5) cached runner ------------------------------------------
const runner = createCachedRunner();
const store = createTtlCache({ ttlMs: 60000, now: () => clock });
let calls = 0;
const slow = () =>
  new Promise((resolve) => {
    calls += 1;
    setTimeout(() => resolve({ answer: "shared" }), 25);
  });

const [first, second] = await Promise.all([
  runner.run(store, "same-key", slow),
  runner.run(store, "same-key", slow),
]);
check("identical concurrent requests share one provider call", calls === 1);
check("both callers receive the value", first.answer === "shared" && second.answer === "shared");

await runner.run(store, "same-key", slow);
check("resolved result is served from cache (no second call)", calls === 1);

await runner.run(store, "other-key", slow);
check("different inputs are not conflated", calls === 2);

const mutated = await runner.run(store, "same-key", slow);
mutated.answer = "tampered";
const again = await runner.run(store, "same-key", slow);
check("callers get their own copy (cache not corrupted)", again.answer === "shared");

// ---- (6) concurrency limiter -------------------------------------------
const limiter = createLimiter(2);
let active = 0;
let peak = 0;
const order = [];
const task = (n) =>
  limiter.run(async () => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 10));
    order.push(n);
    active -= 1;
    return n;
  });

const results = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(task));
check("limiter never exceeds the configured concurrency", peak <= 2 && peak > 0);
check("limiter runs every queued task", results.length === 8 && results.every((n) => n > 0));
check(
  "limiter preserves FIFO order",
  order.join(",") === "1,2,3,4,5,6,7,8" || order.join(",") === "2,1,3,4,5,6,7,8"
);

console.log(`\nAI cache/limiter: Passed: ${PASS}   Failed: ${FAIL}`);
process.exit(FAIL === 0 ? 0 : 1);
