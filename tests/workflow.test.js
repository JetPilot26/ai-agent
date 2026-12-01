import test, { beforeEach, afterEach, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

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
