import test, { beforeEach, afterEach, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  deleteMemories,
  getMemories,
  saveMemory,
  searchMemories,
  updateMemory
} from "../src/memory/memory.js";

// A dummy value lets the router module initialize without exposing a real key.
process.env.OPENAI_API_KEY ??= "test-only-not-a-secret";

const apiRequests = [];
const mockApi = http.createServer((request, response) => {
  let body = "";
  request.setEncoding("utf8");
  request.on("data", chunk => {
    body += chunk;
  });
  request.on("end", () => {
    apiRequests.push(JSON.parse(body));
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({
      id: "test-completion",
      object: "chat.completion",
      created: 0,
      model: "test-model",
      choices: [{
        index: 0,
        message: { role: "assistant", content: `reply-${apiRequests.length}` },
        finish_reason: "stop"
      }]
    }));
  });
});

await new Promise(resolve => mockApi.listen(0, "127.0.0.1", resolve));
process.env.OPENAI_BASE_URL = `http://127.0.0.1:${mockApi.address().port}/v1`;

const previousCwd = process.cwd();
const routerUrl = pathToFileURL(path.resolve(previousCwd, "src/agent/router.js"));
const { routeInput } = await import(routerUrl.href);

after(() => new Promise((resolve, reject) => {
  mockApi.close(error => error ? reject(error) : resolve());
}));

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

test("saves a memory using the explicit category command syntax", async () => {
  const result = await routeInput("remember in personal: my wife's name is Gail");
  const stored = JSON.parse(fs.readFileSync("data/memory.json", "utf8"));

  assert.equal(result.response, "Memory saved.");
  assert.equal(stored[0].text, "my wife's name is Gail");
  assert.equal(stored[0].category, "personal");
});

test("preserves unscoped memories whose text starts with 'in'", async () => {
  const result = await routeInput("remember in my hometown is Ottawa");

  assert.equal(result.response, "Memory saved.");
  const stored = JSON.parse(fs.readFileSync("data/memory.json", "utf8"));
  assert.equal(stored[0].text, "in my hometown is Ottawa");
  assert.equal(stored[0].category, "general");
});

test("rejects unknown categories without writing a memory", async () => {
  const result = await routeInput("remember in secrets: API key is hidden");

  assert.match(result.response, /Unknown memory category/);
  assert.equal(fs.existsSync("data/memory.json"), false);
});

test("stores new memories in the general category by default", () => {
  saveMemory("my favorite amp is Spark 2");

  assert.equal(getMemories()[0].category, "general");
});

test("normalizes explicit memory categories to lowercase", () => {
  saveMemory("my wife's name is Gail", "PERSONAL");

  assert.equal(getMemories()[0].category, "personal");
});

test("treats legacy memories without a category as general", () => {
  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync("data/memory.json", JSON.stringify([{
    id: "legacy-memory",
    text: "my favorite guitar is PRS",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  }]));

  assert.equal(getMemories()[0].category, "general");
});

test("skips malformed legacy rows during category-scoped storage operations", () => {
  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync("data/memory.json", JSON.stringify([
    null,
    "not-a-memory",
    { id: "valid", text: "my favorite amp is Spark 2", category: "personal" }
  ]));

  assert.deepEqual(
    searchMemories("favorite amp", "personal").map(memory => memory.text),
    ["my favorite amp is Spark 2"]
  );
  assert.equal(
    updateMemory("favorite amp", "my favorite amp is Spark 3", "personal"),
    1
  );
  assert.equal(deleteMemories("favorite amp", "personal"), 1);
  assert.deepEqual(JSON.parse(fs.readFileSync("data/memory.json", "utf8")), [
    null,
    "not-a-memory"
  ]);
});

test("lists valid memories without failing on malformed legacy rows", async () => {
  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync("data/memory.json", JSON.stringify([
    null,
    "not-a-memory",
    { id: "valid", text: "my wife is Gail", category: "personal" }
  ]));

  const result = await routeInput("list memories");

  assert.equal(result.response, "Memories:\n- [personal] my wife is Gail");
});

test("recalls valid memories without failing on malformed legacy rows", async () => {
  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync("data/memory.json", JSON.stringify([
    null,
    "not-a-memory",
    { id: "valid", text: "my favorite amp is Spark 2", category: "personal" }
  ]));

  const result = await routeInput("from memory favorite amp");

  assert.equal(result.response, "I found this in memory: my favorite amp is Spark 2");
  assert.equal(JSON.parse(fs.readFileSync("data/memory.json", "utf8")).length, 3);
});

test("filters memory retrieval by a case-insensitive category", () => {
  saveMemory("my wife is Gail", "personal");
  saveMemory("JetPilot26 uses Node.js", "projects");

  assert.deepEqual(
    getMemories("PERSONAL").map(memory => memory.text),
    ["my wife is Gail"]
  );
});

test("filters memory searches by category", () => {
  saveMemory("my favorite amp is Spark 2", "preferences");
  saveMemory("the project favorite amp is Spark 3", "projects");

  assert.deepEqual(
    searchMemories("favorite amp", "projects").map(memory => memory.text),
    ["the project favorite amp is Spark 3"]
  );
});

test("updates matching memory text only inside the selected category", () => {
  saveMemory("my favorite guitar is PRS SE", "personal");
  saveMemory("my favorite guitar is PRS SE", "projects");

  assert.equal(
    updateMemory("favorite guitar", "my favorite guitar is PRS Custom 24", "personal"),
    1
  );
  assert.deepEqual(getMemories().map(memory => memory.text), [
    "my favorite guitar is PRS Custom 24",
    "my favorite guitar is PRS SE"
  ]);
});

test("forgets matching memories only from the selected category", () => {
  saveMemory("my wife's name is Gail", "personal");
  saveMemory("my wife's name is Gail", "projects");

  assert.equal(deleteMemories("wife's name", "personal"), 1);
  assert.deepEqual(getMemories().map(memory => memory.category), ["projects"]);
});

test("retrieves a saved memory by a specific topic", async () => {
  await routeInput("remember my favorite amp is Spark 2");

  const result = await routeInput("from memory favorite amp");

  assert.equal(result.response, "I found this in memory: my favorite amp is Spark 2");
});

test("scopes memory retrieval to the requested category", async () => {
  await routeInput("remember in projects: my favorite amp is Spark 3");
  await routeInput("remember in preferences: my favorite amp is Spark 2");

  const result = await routeInput("from memory in preferences: favorite amp");

  assert.match(result.response, /Spark 2/);
  assert.doesNotMatch(result.response, /Spark 3/);
});

test("lists memories in the requested category", async () => {
  await routeInput("remember in personal: my wife is Gail");
  await routeInput("remember in projects: JetPilot26 uses Node.js");

  const result = await routeInput("list memories in personal");

  assert.match(result.response, /my wife is Gail/);
  assert.doesNotMatch(result.response, /JetPilot26/);
});

test("lists all memories with their category labels when unscoped", async () => {
  await routeInput("remember in personal: my wife is Gail");
  await routeInput("remember in projects: JetPilot26 uses Node.js");

  const result = await routeInput("list memories");

  assert.match(result.response, /\[personal\] my wife is Gail/);
  assert.match(result.response, /\[projects\] JetPilot26 uses Node.js/);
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

test("updates only matching memories in the requested category", async () => {
  await routeInput("remember in personal: my favorite guitar is PRS SE");
  await routeInput("remember in projects: my favorite guitar is PRS SE");

  const result = await routeInput(
    "update in personal: favorite guitar to PRS Custom 24"
  );
  const stored = JSON.parse(fs.readFileSync("data/memory.json", "utf8"));

  assert.equal(result.response, "Updated 1 matching memory item(s).");
  assert.equal(stored[0].text, "my favorite guitar is PRS Custom 24");
  assert.equal(stored[1].text, "my favorite guitar is PRS SE");
});

test("unscoped updates continue to search across all categories", async () => {
  await routeInput("remember in personal: my favorite amp is Spark 1");
  await routeInput("remember in projects: my favorite amp is Spark 1");

  const result = await routeInput("update favorite amp to Spark 2");
  const stored = JSON.parse(fs.readFileSync("data/memory.json", "utf8"));

  assert.equal(result.response, "Updated 2 matching memory item(s).");
  assert.deepEqual(stored.map(memory => memory.text), [
    "my favorite amp is Spark 2",
    "my favorite amp is Spark 2"
  ]);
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

test("forgets only matching memories in the requested category", async () => {
  await routeInput("remember in personal: my wife's name is Gail");
  await routeInput("remember in projects: my wife's name is Gail");

  const result = await routeInput("forget in personal: wife's name");
  const stored = JSON.parse(fs.readFileSync("data/memory.json", "utf8"));

  assert.equal(result.response, "Forgot 1 matching memory item(s).");
  assert.deepEqual(stored.map(memory => memory.category), ["projects"]);
});

test("unscoped forget continues to search across all categories", async () => {
  await routeInput("remember in personal: my wife's name is Gail");
  await routeInput("remember in projects: my wife's name is Gail");

  const result = await routeInput("forget wife's name");
  const stored = JSON.parse(fs.readFileSync("data/memory.json", "utf8"));

  assert.equal(result.response, "Forgot 2 matching memory item(s).");
  assert.deepEqual(stored, []);
});

test("forwards recent conversation turns and drops older turns", async () => {
  const startIndex = apiRequests.length;

  await routeInput("First fact: Hunter likes Fortnite.");
  await routeInput("What game did I mention?");
  const secondRequest = apiRequests[startIndex + 1];

  assert.deepEqual(secondRequest.messages.slice(-3), [
    { role: "user", content: "First fact: Hunter likes Fortnite." },
    { role: "assistant", content: `reply-${startIndex + 1}` },
    { role: "user", content: "What game did I mention?" }
  ]);

  await routeInput("Turn three.");
  await routeInput("Turn four.");
  await routeInput("Turn five.");
  await routeInput("Turn six.");
  await routeInput("Turn seven.");

  const seventhRequest = apiRequests[startIndex + 6];
  const priorMessages = seventhRequest.messages.slice(1, -1);
  assert.equal(priorMessages.length, 10);
  assert.equal(priorMessages[0].content, "What game did I mention?");
  assert.equal(priorMessages.at(-1).content, `reply-${startIndex + 6}`);
  assert.equal(
    priorMessages.some(message => message.content === "First fact: Hunter likes Fortnite."),
    false
  );
});
