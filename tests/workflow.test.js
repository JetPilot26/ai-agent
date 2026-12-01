import test, { beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

// A dummy value lets the router module initialize without exposing a real key.
process.env.OPENAI_API_KEY ??= "test-only-not-a-secret";

const previousCwd = process.cwd();
const routerUrl = pathToFileURL(path.resolve(previousCwd, "src/agent/router.js"));
const { routeInput } = await import(routerUrl.href);

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-agent-test-"));
  process.chdir(tempDir);
});

afterEach(() => {
  process.chdir(previousCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test("rejects blank input without calling the AI service", async () => {
  const result = await routeInput("   ");

  assert.deepEqual(result, {
    shouldExit: false,
    response: "Please type something."
  });
});

test("recognizes the exit command", async () => {
  const result = await routeInput("exit");

  assert.deepEqual(result, {
    shouldExit: true,
    response: "Goodbye."
  });
});

test("creates the memory file and stores trimmed memory", async () => {
  const result = await routeInput("remember  my favorite amp is Spark 2  ");

  assert.equal(result.response, "Memory saved.");
  const stored = JSON.parse(fs.readFileSync("data/memory.json", "utf8"));
  assert.equal(stored.length, 1);
  assert.equal(stored[0].text, "my favorite amp is Spark 2");
  assert.ok(stored[0].id);
  assert.ok(stored[0].createdAt);
});

test("retrieves a saved memory by a specific topic", async () => {
  await routeInput("remember my favorite amp is Spark 2");

  const result = await routeInput("from memory favorite amp");

  assert.equal(result.response, "I found this in memory: my favorite amp is Spark 2");
});

test("updates only matching memory text", async () => {
  await routeInput("remember my favorite amp is Spark 1");
  await routeInput("remember my favorite guitar is PRS");

  const result = await routeInput("update favorite amp to Spark 2");
  const stored = JSON.parse(fs.readFileSync("data/memory.json", "utf8"));

  assert.equal(result.response, "Updated 1 matching memory item(s).");
  assert.equal(stored[0].text, "my favorite amp is Spark 2");
  assert.equal(stored[1].text, "my favorite guitar is PRS");
});

test("requires a specific target before forgetting memories", async () => {
  const unsafe = await routeInput("forget everything");
  assert.match(unsafe.response, /more specific/i);

  await routeInput("remember my favorite amp is Spark 2");
  const deleted = await routeInput("forget favorite amp");
  const stored = JSON.parse(fs.readFileSync("data/memory.json", "utf8"));

  assert.equal(deleted.response, "Forgot 1 matching memory item(s).");
  assert.deepEqual(stored, []);
});
