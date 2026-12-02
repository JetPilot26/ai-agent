import { askAI } from "../ai/openai.js";
import {
  saveMemory,
  getMemories,
  deleteMemories,
  updateMemory,
  normalizeMemoryCategory
} from "../memory/memory.js";

const conversationHistory = [];
const MAX_HISTORY_MESSAGES = 10;

function addToConversationHistory(role, content) {
  if (!content || typeof content !== "string") {
    return;
  }

  conversationHistory.push({
    role,
    content: content.trim()
  });

  while (conversationHistory.length > MAX_HISTORY_MESSAGES) {
    conversationHistory.shift();
  }
}

const UNSAFE_FORGET_WORDS = [
  "",
  "my",
  "the",
  "a",
  "an",
  "favorite",
  "memory",
  "memories",
  "everything",
  "all"
];

function isUnsafeQuery(query) {
  if (typeof query !== "string") {
    return true;
  }

  const cleanedQuery = query.trim().toLowerCase();

  return (
    cleanedQuery.length < 3 ||
    UNSAFE_FORGET_WORDS.includes(cleanedQuery)
  );
}

function cleanInput(input) {
  if (typeof input !== "string") {
    return "";
  }

  return input.trim();
}

function parseCategoryPrefix(value) {
  const content = value.trim();

  if (!/^in(?:\s|$)/i.test(content)) {
    return { category: undefined, content };
  }

  const match = content.match(/^in\s+([^:]+):\s*([\s\S]*)$/i);

  if (!match) {
    return { category: undefined, content };
  }

  try {
    return {
      category: normalizeMemoryCategory(match[1]),
      content: match[2].trim()
    };
  } catch (error) {
    return { error: error.message };
  }
}

function parseListCategory(input) {
  const match = input.match(/^list memories(?:\s+in\s+(.+))?$/i);

  if (!match) {
    return { error: "Use format: list memories [in <category>]." };
  }

  if (!match[1]) {
    return { category: undefined };
  }

  try {
    return { category: normalizeMemoryCategory(match[1]) };
  } catch (error) {
    return { error: error.message };
  }
}

export async function routeInput(input) {
  const userInput = cleanInput(input);

  if (!userInput) {
    return {
      shouldExit: false,
      response: "Please type something."
    };
  }

  const lowerInput = userInput.toLowerCase();
  
  if (lowerInput === "exit") {
    return {
      shouldExit: true,
      response: "Goodbye."
    };
  }

  if (lowerInput.startsWith("list memories")) {
    const parsedList = parseListCategory(userInput);

    if (parsedList.error) {
      return { shouldExit: false, response: parsedList.error };
    }

    const memories = getMemories(parsedList.category).filter(
      memory => memory && typeof memory.text === "string"
    );

    if (memories.length === 0) {
      const scope = parsedList.category ? ` in ${parsedList.category}` : "";
      return { shouldExit: false, response: `No memories found${scope}.` };
    }

    const lines = memories.map(memory => {
      const label = parsedList.category ? "" : `[${memory.category}] `;
      return `- ${label}${memory.text}`;
    });
    const heading = parsedList.category
      ? `Memories in ${parsedList.category}:`
      : "Memories:";

    return { shouldExit: false, response: `${heading}\n${lines.join("\n")}` };
  }

  if (lowerInput.startsWith("remember ")) {
    const memoryText = userInput.substring("remember".length).trim();
    const parsedMemory = parseCategoryPrefix(memoryText);

    if (parsedMemory.error) {
      return { shouldExit: false, response: parsedMemory.error };
    }

    if (!parsedMemory.content) {
      return {
        shouldExit: false,
        response:
          "Please tell me what to remember. Example: remember my favorite amp is the Spark 2"
      };
    }

    try {
      saveMemory(parsedMemory.content, parsedMemory.category);

      return {
        shouldExit: false,
        response: "Memory saved."
      };
    } catch (error) {
      return {
        shouldExit: false,
        response: `I could not save that memory: ${error.message}`
      };
    }
  }

  if (lowerInput.startsWith("forget ")) {
    const forgetText = userInput.substring("forget".length).trim();
    const parsedForget = parseCategoryPrefix(forgetText);

    if (parsedForget.error) {
      return { shouldExit: false, response: parsedForget.error };
    }

    const query = parsedForget.content;

    if (isUnsafeQuery(query)) {
      return {
        shouldExit: false,
        response:
          "Please be more specific about what to forget. Example: forget favorite amp"
      };
    }

    try {
      const deletedCount = deleteMemories(query, parsedForget.category);

      if (deletedCount === 0) {
        return {
          shouldExit: false,
          response: "I did not find any matching memories to forget."
        };
      }

      return {
        shouldExit: false,
        response: `Forgot ${deletedCount} matching memory item(s).`
      };
    } catch (error) {
      return {
        shouldExit: false,
        response: `I could not forget that memory: ${error.message}`
      };
    }
  }

  if (lowerInput.startsWith("update ")) {
    const updateText = userInput.substring("update".length).trim();
    const parsedUpdate = parseCategoryPrefix(updateText);

    if (parsedUpdate.error) {
      return { shouldExit: false, response: parsedUpdate.error };
    }

    const updateContent = parsedUpdate.content;

    if (!updateContent) {
      return {
        shouldExit: false,
        response:
          "Please tell me what to update. Example: update my favorite amp to the Spark 2"
      };
    }

    if (!updateContent.includes(" to ")) {
      return {
        shouldExit: false,
        response: "Use format: update my favorite amp to the Spark 2"
      };
    }

    const parts = updateContent.split(" to ");

    if (parts.length < 2) {
      return {
        shouldExit: false,
        response: "Use format: update my favorite amp to the Spark 2"
      };
    }

    const query = parts[0].replace(/^my\s+/i, "").trim();
    const newValue = parts.slice(1).join(" to ").trim();

    if (isUnsafeQuery(query) || !newValue) {
      return {
        shouldExit: false,
        response: "Use format: update my favorite amp to the Spark 2"
      };
    }

    try {
      const updatedCount = updateMemory(
        query,
        `my ${query} is ${newValue}`,
        parsedUpdate.category
      );

      if (updatedCount === 0) {
        return {
          shouldExit: false,
          response: "I did not find a matching memory to update."
        };
      }

      return {
        shouldExit: false,
        response: `Updated ${updatedCount} matching memory item(s).`
      };
    } catch (error) {
      return {
        shouldExit: false,
        response: `I could not update that memory: ${error.message}`
      };
    }
  }

  
  if (
    lowerInput.includes("do you remember") ||
    lowerInput.includes("from memory")
  ) {
    const lookupInput = lowerInput
      .replace("what is my", "")
      .replace("what's my", "")
      .replace("what do i", "")
      .replace("what did i", "")
      .replace("do you remember", "")
      .replace("from memory", "")
      .replace("?", "")
      .trim();
    const parsedLookup = parseCategoryPrefix(lookupInput);

    if (parsedLookup.error) {
      return { shouldExit: false, response: parsedLookup.error };
    }

    const words = parsedLookup.content
      .toLowerCase()
      .split(" ")
      .filter(
        word =>
          word.length > 2 &&
          ![
            "my",
            "the",
            "is",
            "are",
            "do",
            "did",
            "what",
            "favorite"
          ].includes(word)
      );

    if (words.length === 0) {
      return {
        shouldExit: false,
        response: "Please be more specific about what memory you want me to look up."
      };
    }

    try {
      const memories = getMemories(parsedLookup.category);

      const results = memories.filter(memory =>
        memory &&
        typeof memory.text === "string" &&
        words.some(word =>
          memory.text.toLowerCase().includes(word)
        )
      );

      if (results.length > 0) {
        return {
          shouldExit: false,
          response: `I found this in memory: ${results[0].text}`
        };
      }

      return {
        shouldExit: false,
        response: "I do not have a memory about that yet."
      };
    } catch (error) {
      return {
        shouldExit: false,
        response: `I could not search memory: ${error.message}`
      };
    }
  }

  try {
    const aiResponse = await askAI(userInput, conversationHistory);

    addToConversationHistory("user", userInput);
    addToConversationHistory("assistant", aiResponse);

    return {
      shouldExit: false,
      response: aiResponse
    };
  } catch (error) {
    return {
      shouldExit: false,
      response: `I had trouble contacting the AI service: ${error.message}`
    };
  }
}