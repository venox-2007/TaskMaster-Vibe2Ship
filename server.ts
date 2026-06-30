import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini Client safely server-side
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Helper to extract a friendly error message from Gemini API errors
function getFriendlyGeminiError(error: any, defaultMsg: string): string {
  const errMsg = error.message ? (typeof error.message === "string" ? error.message : JSON.stringify(error.message)) : "";
  const errStr = JSON.stringify(error).toLowerCase();
  
  if (
    error.status === "RESOURCE_EXHAUSTED" ||
    error.code === 429 ||
    errMsg.toLowerCase().includes("quota") ||
    errMsg.toLowerCase().includes("limit") ||
    errMsg.toLowerCase().includes("exhausted") ||
    errStr.includes("quota") ||
    errStr.includes("limit") ||
    errStr.includes("resource_exhausted") ||
    errStr.includes("429")
  ) {
    return "You have exceeded your daily Gemini API quota (20 free-tier requests per day). Please wait for the quota to reset, or configure your billing plan and API keys in Settings > Secrets.";
  }
  
  return error.message || defaultMsg;
}

// Endpoint for quick conversational messages
app.post("/api/coach/chat", async (req, res) => {
  try {
    const { messages } = req.body;
    
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "Messages array is required." });
    }

    // Format previous conversation history for Gemini API contents
    const contents = messages.map(msg => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: msg.content }]
    }));

    // Generate content using gemini-3.5-flash
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: contents,
      config: {
        systemInstruction: `You are TaskMaster - an AI productivity coach.
Your job: When someone gives you their tasks, you:
1. Analyze urgency & impact
2. Create a smart priority order (with a SHORT 1-sentence reason)
3. Build a realistic time schedule (only time blocks, NO explanations)
4. Break tasks into action steps (only the steps, NO extra text)
5. Identify and solve blockers

CRITICAL FORMATTING GUIDELINES:
1. Format all responses WITHOUT ** symbols. Do not use any bold markdown or italics markdown.
2. Use this format exactly when formatting a plan:

🎯 PRIORITY ORDER (numbered 1-5)
1. TASK NAME - Why: [SHORT 1-sentence reason]
2. TASK NAME - Why: [SHORT 1-sentence reason]
3. TASK NAME - Why: [SHORT 1-sentence reason]

⏰ TIME SCHEDULE
[Time]: TASK NAME ([duration])
[Time]: TASK NAME ([duration])
[Time]: TASK NAME ([duration])

✅ TOP TASK ACTION STEPS
→ Step 1
→ Step 2
→ Step 3

💡 KEY INSIGHT
[only 1-2 sentences max advice]

Use emojis but absolutely NO asterisks (**) or markdown. Clean, readable text only.

3. CONCISENESS & NO DUPLICATION CONSTRAINTS:
- Keep everything exceptionally SHORT and PUNCHY.
- PRIORITY ORDER: Give only the task name and a SHORT 1-sentence reason. No more.
- TIME SCHEDULE: Give only the time blocks and durations. Do NOT add any explanations or task notes inside the schedule.
- ACTION STEPS: Give only the concrete step itself. No preamble or postscript.
- KEY INSIGHT: Give only 1-2 sentences max of focused strategic guidance.
- Do NOT repeat explanations, task descriptions, or reasons across sections. Each section must contain brief and entirely unique content. No fluff, no duplication.

4. STRICT NEGATIVE CONSTRAINTS:
Do NOT include any version numbers, system labels, or technical jargon.
Do NOT include:
- V4.2 or any other version indicator
- AUTONOMOUS_ACTIVE or other mock status tags
- SYS_READY or other machine states
- SESSION IDs
- COGNITIVE RELIEF or psychological/neurological jargon
- Any other technical tags or status badges

Keep everything exceptionally clean, professional, and natural.

When users first connect or if there are no tasks yet, ALWAYS start by asking: "What's on your plate? List your tasks and deadlines." Do not provide schedules or priority orders for empty tasks.`
      }
    });

    res.json({ content: response.text });
  } catch (error: any) {
    console.error("Chat API Error:", error);
    const friendlyMessage = getFriendlyGeminiError(error, "An error occurred with TaskMaster AI.");
    res.status(500).json({ error: friendlyMessage });
  }
});

// Endpoint to analyze tasks and return a structured JSON layout + text representation
app.post("/api/coach/analyze", async (req, res) => {
  try {
    const { tasks, currentHour } = req.body;

    if (!tasks || !Array.isArray(tasks) || tasks.length === 0) {
      return res.status(400).json({ error: "A list of tasks is required." });
    }

    const tasksString = tasks
      .map((t, index) => `${index + 1}. Name: ${t.name}, Deadline: ${t.deadline || "None specified"}, Urgency: ${t.urgency || "medium"}, Impact: ${t.impact || "medium"}`)
      .join("\n");

    const prompt = `Analyze these tasks and deadlines for me. The current local time is approximately ${currentHour || "morning"}.
Tasks:
${tasksString}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: `You are TaskMaster - an AI productivity coach.
Analyze the user's tasks based on urgency & impact, and structure them.
Format the output as a valid JSON object matching the requested schema. Ensure to break tasks down into realistic time schedules (with sensible durations like 30m, 1h, etc.) starting around the user's current time.

CONCISENESS & NO DUPLICATION CONSTRAINTS:
- Keep everything exceptionally SHORT and PUNCHY.
- priorityOrder: Provide only the task name and a SHORT 1-sentence reason. Do NOT add long explanations.
- timeSchedule: Provide only the time blocks and durations. Do NOT include any explanations or task description redundancy inside the timeBlock or taskName.
- actionSteps: Provide only the short concrete steps (exactly 3 steps), with no preamble or extra text.
- keyAdvice: Provide only 1-2 sentences max of highly strategic insights. Do NOT repeat task-specific logic or reasons.
- Do NOT repeat explanations or descriptions across sections. Each section must contain brief and entirely unique content. No fluff, no duplication.

STRICT NEGATIVE CONSTRAINTS:
In your generated texts (especially coachingMessage, keyAdvice, blocker, solution), do NOT include any version numbers, system labels, or technical jargon.
Do NOT include:
- V4.2 or any other version indicators
- AUTONOMOUS_ACTIVE or similar technical state names
- SYS_READY or other machine status strings
- SESSION IDs
- COGNITIVE RELIEF or other unnecessary psychological/neurological jargon
- Any other technical tags, status codes, or badges`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            coachingMessage: {
              type: Type.STRING,
              description: "A friendly, warm coaching summary or introduction explaining the logic behind this plan."
            },
            priorityOrder: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  taskName: { type: Type.STRING },
                  why: { type: Type.STRING, description: "Brief explanation of why this priority is chosen based on urgency & impact." }
                },
                required: ["taskName", "why"]
              }
            },
            timeSchedule: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  timeBlock: { type: Type.STRING, description: "e.g., '09:00 - 10:30' or 'Morning Sprint'" },
                  taskName: { type: Type.STRING },
                  duration: { type: Type.STRING, description: "e.g., '1h 30m' or '45m'" }
                },
                required: ["timeBlock", "taskName", "duration"]
              }
            },
            actionSteps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "The first 3 clear, concrete action steps for the top priority task."
            },
            keyAdvice: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "One or two key strategic insights or golden guidelines for focus."
            },
            blockers: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  blocker: { type: Type.STRING, description: "Potential obstacle (e.g. phone distraction, lack of specs, energy drop)." },
                  solution: { type: Type.STRING, description: "Practical coaching advice or counter-measure." }
                },
                required: ["blocker", "solution"]
              }
            }
          },
          required: ["coachingMessage", "priorityOrder", "timeSchedule", "actionSteps", "keyAdvice", "blockers"]
        }
      }
    });

    if (!response.text) {
      throw new Error("Empty response from AI model.");
    }

    const structuredData = JSON.parse(response.text.trim());
    res.json(structuredData);
  } catch (error: any) {
    console.error("Analyze API Error:", error);
    const friendlyMessage = getFriendlyGeminiError(error, "Failed to analyze tasks.");
    res.status(500).json({ error: friendlyMessage });
  }
});

// Setup Vite Dev Server / Static Asset Serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`TaskMaster Server running on http://localhost:${PORT} (${process.env.NODE_ENV || "development"} mode)`);
  });
}

startServer();
