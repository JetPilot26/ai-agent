import OpenAI from "openai";
import dotenv from "dotenv";
import { sendDailyTip } from "./src/email/sender.js";
import { fetchDailyNews } from "./src/news/daily-news.js";
import { renderDailyEmail } from "./src/email/daily-brief.js";

dotenv.config();

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function generateMessage() {
  const response = await client.responses.create({
    model: "gpt-4.1-mini",
    input: "Give me a short, practical daily health tip for a 65+ year old man trying to reduce visceral fat.",
  });

  return response.output_text;
}

export async function runDaily({ emailDelivery = false, generate = generateMessage, deliver = sendDailyTip, logger = console, loadNews = fetchDailyNews } = {}) {
  const healthTip = await generate();

  if (emailDelivery) {
    const now = new Date();
    const news = await loadNews({ now });
    const email = renderDailyEmail({ healthTip, aiNews: news.ai, aiError: news.aiError, stockNews: news.stocks, stockErrors: news.stockErrors, now });
    await deliver(email);
    logger.log("Daily brief emailed successfully.");
  } else {
    logger.log("Daily Insight:");
    logger.log(healthTip);
  }

  return healthTip;
}

async function main() {
  try {
    await runDaily({ emailDelivery: process.argv.includes("--email") });
  } catch (error) {
    console.error(`Daily health tip failed: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === new URL(`file:///${process.argv[1].replaceAll("\\", "/")}`).href) {
  await main();
}