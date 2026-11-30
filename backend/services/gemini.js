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

const isDev = process.env.NODE_ENV !== "production";
function devLog(label, details) {
  if (isDev) console.log(`[design] ${label}`, details);
}

const DESIGN_STYLES = new Set([
  "auto",
  "minimal",
  "editorial",
  "bold-typography",
  "playful",
  "corporate",
]);

const COLOR_ROLE_VALUES = new Set([
  "background",
  "primary",
  "secondary",
  "accent",
  "text",
]);

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function sanitizePaletteColors(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const colors = {};
  COLOR_ROLE_VALUES.forEach((role) => {
    const value = source[role];
    if (HEX_COLOR.test(value)) colors[role] = value;
  });
  return colors;
}

const designPlanSchema = {
  type: Type.OBJECT,
  properties: {
    content: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        topic: { type: Type.STRING },
        category: { type: Type.STRING },
        title: { type: Type.STRING },
        description: { type: Type.STRING },
      },
      required: ["topic", "category", "title", "description"],
    },
    templateId: { type: Type.STRING, nullable: true },
    paletteId: { type: Type.STRING, nullable: true },
    assetAssignments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          layerId: { type: Type.STRING },
          assetId: { type: Type.STRING },
        },
        required: ["layerId", "assetId"],
      },
    },
    typography: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        fontFamily: { type: Type.STRING, nullable: true },
        titleFontSize: { type: Type.INTEGER, nullable: true },
        descriptionFontSize: { type: Type.INTEGER, nullable: true },
        fontWeight: { type: Type.INTEGER, nullable: true },
      },
    },
    reasoningSummary: { type: Type.STRING },
  },
  required: [
    "content",
    "templateId",
    "paletteId",
    "assetAssignments",
    "typography",
    "reasoningSummary",
  ],
};

function cleanText(value, max = 120) {
  if (typeof value !== "string") return "";
  const cleaned = Array.from(value)
    .map((character) => {
      const code = character.codePointAt(0);
      if (code < 32 || character === "<" || character === ">") return " ";
      if (character === "`") return "";
      return character;
    })
    .join("");
  return cleaned.replace(/\s+/g, " ").trim().slice(0, max);
}

function sanitizeSettings(raw) {
  const settings = raw && typeof raw === "object" ? raw : {};
  return {
    generateContent: settings.generateContent !== false,
    selectTemplate: settings.selectTemplate !== false,
    selectAssets: settings.selectAssets !== false,
    selectPalette: settings.selectPalette !== false,
    customizeTypography: settings.customizeTypography === true,
  };
}

function sanitizeSlots(raw, max = 12) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((slot) => slot && typeof slot.id === "string" && slot.id.length <= 120)
    .slice(0, max)
    .map((slot) => ({
      id: slot.id,
      name: cleanText(slot.name, 60),
      type: cleanText(slot.type, 20),
      role: cleanText(slot.role, 40),
      contentRole: cleanText(slot.contentRole, 40),
      colorRole: COLOR_ROLE_VALUES.has(slot.colorRole) ? slot.colorRole : null,
      aiReplaceable: slot.aiReplaceable === true,
    }));
}

function sanitizeDesignRequest(raw) {
  const input = raw && typeof raw === "object" ? raw : {};
  const templates = Array.isArray(input.templates)
    ? input.templates
        .filter((item) => item && typeof item.id === "string" && item.aiEnabled === true)
        .slice(0, 12)
        .map((item) => ({
          id: cleanText(item.id, 120),
          name: cleanText(item.name, 80),
          category: cleanText(item.category, 60),
          tags: Array.isArray(item.tags)
            ? item.tags.slice(0, 8).map((tag) => cleanText(tag, 40)).filter(Boolean)
            : [],
          style: cleanText(item.style, 40),
          mood: cleanText(item.mood, 60),
          hasDocument: item.hasDocument === true,
          contentRoles: Array.isArray(item.contentRoles)
            ? item.contentRoles.slice(0, 8).map((role) => cleanText(role, 40)).filter(Boolean)
            : [],
          layerSlots: sanitizeSlots(item.layerSlots),
        }))
    : [];

  const assets = Array.isArray(input.assets)
    ? input.assets
        .filter((item) => item && typeof item.id === "string")
        .slice(0, 40)
        .map((item) => ({
          id: cleanText(item.id, 120),
          name: cleanText(item.name, 80),
          category: cleanText(item.category, 60),
          type: cleanText(item.type, 30),
          tags: Array.isArray(item.tags)
            ? item.tags.slice(0, 8).map((tag) => cleanText(tag, 40)).filter(Boolean)
            : [],
          description: cleanText(item.description, 160),
        }))
    : [];

  const palettes = Array.isArray(input.palettes)
    ? input.palettes
        .filter((item) => item && typeof item.id === "string")
        .slice(0, 12)
        .map((item) => ({
          id: cleanText(item.id, 80),
          label: cleanText(item.label, 80),
          mood: cleanText(item.mood, 80),
          tags: Array.isArray(item.tags)
            ? item.tags.slice(0, 8).map((tag) => cleanText(tag, 40)).filter(Boolean)
            : [],
          colors: sanitizePaletteColors(item.colors),
        }))
    : [];

  const currentDocument = input.document && typeof input.document === "object" ? input.document : {};
  const previous = input.previous && typeof input.previous === "object" ? input.previous : {};

  return {
    prompt: cleanText(input.prompt, 500),
    style: DESIGN_STYLES.has(input.style) ? input.style : "auto",
    settings: sanitizeSettings(input.settings),
    templates,
    assets,
    palettes,
    document: {
      paletteId: cleanText(currentDocument.paletteId, 80),
      layout: cleanText(currentDocument.layout, 40),
      layerSlots: sanitizeSlots(currentDocument.layerSlots),
    },
    previous: {
      templateId: cleanText(previous.templateId, 120) || null,
      paletteId: cleanText(previous.paletteId, 80) || null,
      assetIds: Array.isArray(previous.assetIds)
        ? previous.assetIds.slice(0, 8).map((id) => cleanText(id, 120)).filter(Boolean)
        : [],
    },
    allowedFontFamilies: Array.isArray(input.allowedFontFamilies)
      ? input.allowedFontFamilies.slice(0, 8).map((font) => cleanText(font, 80)).filter(Boolean)
      : [],
  };
}

function trimWords(text, max) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length > max ? words.slice(0, max).join(" ") : text;
}

function validateContent(raw, prompt) {
  if (!raw || typeof raw !== "object") return null;
  const category = cleanText(raw.category, 60);
  const title = trimWords(cleanText(raw.title, 120), 10);
  const description = trimWords(cleanText(raw.description, 400), 45);
  if (!category || !title || !description) return null;
  return { topic: prompt, category, title, description };
}

function validateTypography(raw, allowedFontFamilies) {
  if (!raw || typeof raw !== "object") return null;
  const fontFamily = allowedFontFamilies.includes(raw.fontFamily) ? raw.fontFamily : null;
  const titleFontSize = Number.isInteger(raw.titleFontSize)
    ? Math.min(180, Math.max(48, raw.titleFontSize))
    : null;
  const descriptionFontSize = Number.isInteger(raw.descriptionFontSize)
    ? Math.min(80, Math.max(24, raw.descriptionFontSize))
    : null;
  const fontWeight = Number.isInteger(raw.fontWeight)
    ? Math.min(800, Math.max(400, raw.fontWeight))
    : null;
  if (!fontFamily && !titleFontSize && !descriptionFontSize && !fontWeight) return null;
  return { fontFamily, titleFontSize, descriptionFontSize, fontWeight };
}

function validateDesignPlan(data, context) {
  const plan = data && typeof data === "object" ? data : {};
  const settings = context.settings;
  const templates = context.templates.filter((item) => item.hasDocument !== false);
  const allowedTemplateIds = new Set(templates.map((item) => item.id));
  const allowedPaletteIds = new Set(context.palettes.map((item) => item.id));
  const allowedAssetIds = new Set(context.assets.map((item) => item.id));
  const allowedAssetLayerIds = new Set(
    [
      ...templates.flatMap((item) => item.layerSlots || []),
      ...context.document.layerSlots,
    ]
      .filter((slot) => slot && slot.aiReplaceable === true && typeof slot.id === "string")
      .map((slot) => slot.id),
  );

  const templateId =
    settings.selectTemplate && allowedTemplateIds.has(plan.templateId) ? plan.templateId : null;
  const paletteId =
    settings.selectPalette && allowedPaletteIds.has(plan.paletteId) ? plan.paletteId : null;

  const assetAssignments = [];
  if (settings.selectAssets && Array.isArray(plan.assetAssignments)) {
    const usedLayers = new Set();
    plan.assetAssignments.slice(0, 8).forEach((assignment) => {
      if (!assignment || typeof assignment !== "object") return;
      const layerId = typeof assignment.layerId === "string" ? assignment.layerId : "";
      const assetId = typeof assignment.assetId === "string" ? assignment.assetId : "";
      if (!allowedAssetLayerIds.has(layerId) || !allowedAssetIds.has(assetId)) return;
      if (usedLayers.has(layerId)) return;
      usedLayers.add(layerId);
      assetAssignments.push({ layerId, assetId });
    });
  }

  return {
    content: settings.generateContent ? validateContent(plan.content, context.prompt) : null,
    templateId,
    paletteId,
    assetAssignments,
    typography: settings.customizeTypography
      ? validateTypography(plan.typography, context.allowedFontFamilies)
      : null,
    reasoningSummary: cleanText(plan.reasoningSummary, 300),
  };
}

function isTemporaryError(error) {
  const status = Number(error?.status);
  if (status === 408 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  return /rate limit|unavailable|overloaded|timeout|temporar/i.test(error?.message || "");
}

export async function generateDesignPlan(rawRequest) {
  if (!genAI) {
    throw fail("GEMINI_API_KEY is not configured.", 500);
  }

  const context = sanitizeDesignRequest(rawRequest);
  if (!context.prompt) {
    throw fail("A topic or prompt is required.", 400);
  }

  devLog("planner started", {
    promptLength: context.prompt.length,
    style: context.style,
    settings: context.settings,
    templates: context.templates.length,
    assets: context.assets.length,
    palettes: context.palettes.length,
  });

  const prompt = [
    "Create a design automation plan for an editable Instagram Story poster.",
    `Topic or user prompt: "${context.prompt}"`,
    `Design style preference: ${context.style}`,
    "",
    "Follow these rules exactly:",
    "- Return only one JSON object matching the response schema.",
    "- templateId must be null or exactly one id from Available templates. Use category, tags, style, mood and contentRoles to judge relevance.",
    "- paletteId must be null or exactly one id from Available palettes. Use the supplied colors, mood and tags to judge suitability and text readability.",
    "- Every assetAssignments entry must use a layerId whose aiReplaceable flag is true and an assetId from Available assets.",
    "- Choose assets by name, category, type, tags and description. Do not assign decorative or protected layers.",
    "- Keep the template composition and dynamic content roles in mind; prefer choices that leave title and description readable.",
    "- Never invent ids, coordinates, markup, executable code, URLs, file paths or image data.",
    "- If an automation setting is disabled, return null or an empty array for that field.",
    "- When Previous combination to avoid is supplied, prefer a different equally relevant template, palette or asset. Keep it only if it is clearly the best match; do not force random changes.",
    "- reasoningSummary must be one short sentence explaining the choices.",
    "",
    `Automation settings: ${JSON.stringify(context.settings)}`,
    `Available templates (AI-enabled only): ${JSON.stringify(context.templates)}`,
    `Available assets (metadata only): ${JSON.stringify(context.assets)}`,
    `Available palettes: ${JSON.stringify(context.palettes)}`,
    `Current document: ${JSON.stringify(context.document)}`,
    `Previous combination to avoid on a variation: ${JSON.stringify(context.previous)}`,
    `Allowed font families: ${JSON.stringify(context.allowedFontFamilies)}`,
  ].join("\n");

  let data = null;
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await genAI.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: designPlanSchema,
        },
      });
      const text = response.text?.trim();
      devLog("Gemini response received", {
        finishReason: response.candidates?.[0]?.finishReason || null,
        hasText: Boolean(text),
        textLength: text?.length || 0,
        attempt: attempt + 1,
      });
      if (!text) throw fail("Gemini returned an empty design plan.");
      data = JSON.parse(text);
      devLog("Gemini raw plan", {
        content:
          data?.content && typeof data.content === "object"
            ? {
                title: cleanText(data.content.title, 120),
                descriptionLength: cleanText(data.content.description, 400).length,
                descriptionWords: countWords(cleanText(data.content.description, 400)),
              }
            : null,
        templateId: typeof data?.templateId === "string" ? data.templateId : null,
        paletteId: typeof data?.paletteId === "string" ? data.paletteId : null,
        assetAssignments: Array.isArray(data?.assetAssignments)
          ? data.assetAssignments.slice(0, 8).map((item) => ({
              layerId: typeof item?.layerId === "string" ? item.layerId : null,
              assetId: typeof item?.assetId === "string" ? item.assetId : null,
            }))
          : [],
        typography:
          data?.typography && typeof data.typography === "object"
            ? {
                fontFamily: data.typography.fontFamily || null,
                titleFontSize: data.typography.titleFontSize ?? null,
                descriptionFontSize: data.typography.descriptionFontSize ?? null,
                fontWeight: data.typography.fontWeight ?? null,
              }
            : null,
        reasoningSummary: cleanText(data?.reasoningSummary, 200),
      });
      break;
    } catch (error) {
      lastError = error;
      devLog("Gemini request failed", {
        attempt: attempt + 1,
        status: error.status || null,
        message: error.message,
      });
      if (!isTemporaryError(error) || attempt === 2) break;
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }

  if (!data) {
    throw lastError || fail("Could not create a design plan.");
  }

  const validated = validateDesignPlan(data, context);
  const requestedAssetIds = Array.isArray(data?.assetAssignments)
    ? data.assetAssignments
        .map((item) => (typeof item?.assetId === "string" ? item.assetId : null))
        .filter(Boolean)
    : [];
  const acceptedAssetIds = validated.assetAssignments.map((item) => item.assetId);
  devLog("design plan validated", {
    requestedTemplateId: typeof data?.templateId === "string" ? data.templateId : null,
    requestedPaletteId: typeof data?.paletteId === "string" ? data.paletteId : null,
    requestedAssetIds,
    templateId: validated.templateId,
    paletteId: validated.paletteId,
    assetAssignments: validated.assetAssignments,
    droppedAssetAssignments: requestedAssetIds.length - acceptedAssetIds.length,
    contentApplied: Boolean(validated.content),
    typographyApplied: Boolean(validated.typography),
  });
  return validated;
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
