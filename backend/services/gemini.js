import { GoogleGenAI, Type } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY?.trim();
const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
console.log("Gemini model:", model);
const genAI = apiKey ? new GoogleGenAI({ apiKey }) : null;

const storySchema = {
  type: Type.OBJECT,
  properties: {
    topic: {
      type: Type.STRING,
      description: "The exact topic supplied by the user.",
    },
    category: {
      type: Type.STRING,
      description:
        "A short category such as Science, Technology, History or Nature.",
    },
    title: {
      type: Type.STRING,
      description: "A catchy Instagram Story title of no more than 8 words.",
    },
    description: {
      type: Type.STRING,
      description:
        "One interesting, factually accurate sentence of 15 to 35 words.",
    },
  },
  required: ["topic", "category", "title", "description"],
};

function countWords(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function fail(message, status = 502) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export async function generateStoryContent(topic) {
  if (!genAI) {
    throw fail("GEMINI_API_KEY is not configured.", 500);
  }

  const prompt = [
    "Create one interesting, concise piece of content for an Instagram Story poster.",
    `Topic: "${topic}"`,
    "",
    "Follow these rules exactly:",
    "- category: a short factual category for the topic.",
    "- title: catchy, no more than 8 words.",
    "- description: exactly one factually accurate sentence of 15 to 35 words.",
    "- No speculation, hashtags, emoji or markdown.",
    "- Return only the single JSON object described by the schema.",
  ].join("\n");

  const response = await genAI.models.generateContent({
    model,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: storySchema,
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw fail("Gemini returned an empty response.");
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw fail("Gemini returned invalid JSON.");
  }

  const title = typeof data.title === "string" ? data.title.trim() : "";
  const description =
    typeof data.description === "string" ? data.description.trim() : "";
  const category =
    typeof data.category === "string" ? data.category.trim() : "";

  if (!title || !description || !category) {
    throw fail("Gemini returned incomplete content.");
  }
  if (countWords(title) > 8) {
    throw fail("Gemini returned a title longer than 8 words.");
  }
  if (countWords(description) < 15 || countWords(description) > 35) {
    throw fail(
      "Gemini returned a description outside the 15 to 35 word range.",
    );
  }

  return { topic, category, title, description };
}
