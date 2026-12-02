import fs from "fs";
import path from "path";

const MEMORY_DIR = "./data";
const MEMORY_FILE = path.join(MEMORY_DIR, "memory.json");

export const MEMORY_CATEGORIES = Object.freeze([
  "general",
  "personal",
  "preferences",
  "projects",
  "notes"
]);

export function normalizeMemoryCategory(category) {
  if (typeof category !== "string") {
    throw new Error("Memory category must be a string.");
  }

  const normalizedCategory = category.trim().toLowerCase();

  if (!MEMORY_CATEGORIES.includes(normalizedCategory)) {
    throw new Error(
      `Unknown memory category. Choose one of: ${MEMORY_CATEGORIES.join(", ")}.`
    );
  }

  return normalizedCategory;
}

function ensureMemoryFile() {
  if (!fs.existsSync(MEMORY_DIR)) {
    fs.mkdirSync(MEMORY_DIR, { recursive: true });
  }

  if (!fs.existsSync(MEMORY_FILE)) {
    fs.writeFileSync(MEMORY_FILE, "[]");
  }
}

export function loadMemories() {
  try {
    ensureMemoryFile();

    const data = fs.readFileSync(MEMORY_FILE, "utf8");
    const memories = JSON.parse(data);

    if (!Array.isArray(memories)) {
      return [];
    }

    return memories.map(memory => {
      if (!memory || typeof memory !== "object" || Array.isArray(memory)) {
        return memory;
      }

      return {
        ...memory,
        category: memory.category ?? "general"
      };
    });
  } catch (error) {
    console.error("Memory file is corrupted:", error.message);
    return [];
  }
}

function writeMemories(memories) {
  ensureMemoryFile();

  fs.writeFileSync(
    MEMORY_FILE,
    JSON.stringify(memories, null, 2)
  );
}

export function saveMemory(text, category = "general") {
  if (typeof text !== "string" || text.trim() === "") {
    throw new Error("Memory text must be a non-empty string.");
  }

  const normalizedCategory = normalizeMemoryCategory(category);

  const now = new Date().toISOString();
  const memories = loadMemories();

  memories.push({
    id: crypto.randomUUID(),
    text: text.trim(),
    category: normalizedCategory,
    createdAt: now,
    updatedAt: now
  });

  writeMemories(memories);
}

export function getMemories(category) {
  const memories = loadMemories();

  if (category === undefined || category === null) {
    return memories;
  }

  const normalizedCategory = normalizeMemoryCategory(category);
  return memories.filter(memory => memory?.category === normalizedCategory);
}

export function searchMemories(query, category) {
  if (typeof query !== "string" || query.trim() === "") {
    return [];
  }

  const searchText = query.toLowerCase();
  const memories = getMemories(category);

  return memories.filter(memory =>
    memory &&
    typeof memory.text === "string" &&
    memory.text.toLowerCase().includes(searchText)
  );
}

export function deleteMemories(query, category) {
  if (typeof query !== "string" || query.trim() === "") {
    return 0;
  }

  const normalizedCategory =
    category === undefined || category === null
      ? null
      : normalizeMemoryCategory(category);
  const searchText = query.toLowerCase();
  const memories = loadMemories();

  const remainingMemories = memories.filter(memory =>
    !(
      memory &&
      typeof memory.text === "string" &&
      memory.text.toLowerCase().includes(searchText) &&
      (!normalizedCategory || memory.category === normalizedCategory)
    )
  );

  writeMemories(remainingMemories);

  return memories.length - remainingMemories.length;
}

export function updateMemory(query, newText, category) {
  if (typeof query !== "string" || query.trim() === "") {
    return 0;
  }

  if (typeof newText !== "string" || newText.trim() === "") {
    throw new Error("New memory text must be a non-empty string.");
  }

  const normalizedCategory =
    category === undefined || category === null
      ? null
      : normalizeMemoryCategory(category);
  const searchText = query.toLowerCase();
  const now = new Date().toISOString();
  const memories = loadMemories();

  let updatedCount = 0;

  const updatedMemories = memories.map(memory => {
    if (
      memory &&
      typeof memory.text === "string" &&
      memory.text.toLowerCase().includes(searchText) &&
      (!normalizedCategory || memory.category === normalizedCategory)
    ) {
      updatedCount++;

      return {
        ...memory,
        text: newText.trim(),
        updatedAt: now
      };
    }

    return memory;
  });

  writeMemories(updatedMemories);

  return updatedCount;
}