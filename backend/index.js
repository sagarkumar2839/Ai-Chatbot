import express from "express";
import { ChatGoogle } from "@langchain/google/node";
import dotenv from "dotenv";
import { HumanMessage, AIMessage, AIMessageChunk, SystemMessage, tool, createAgent } from "langchain";
import { tavily } from "@tavily/core";
import * as z from "zod";

dotenv.config();

const tvly = tavily({ apiKey: process.env.TAVILY_API_KEY });

const getLatestInformationTool = tool(
  async ({ query }) => {
    const response = await tvly.search(query);
    return response.results.map((r) => r.content).join("\n\n\n");
  },
  {
    name: "get_latest_information",
    description: "Get the latest information about a topic.",
    schema: z.object({
      query: z.string().describe("The topic to get information about."),
    }),
  }
);

const model = new ChatGoogle({
  model: "gemini-3.5-flash-lite",
  apiKey: process.env.GEMINI_API_KEY,
});

const agent = createAgent({ model, tools: [getLatestInformationTool] });

const app = express();
app.use(express.json());

app.post("/api/chat", async (req, res) => {
  const { messages = [] } = req.body;

  const history = messages.map((m) =>
    m.role === "user" ? new HumanMessage(m.content) : new AIMessage(m.content)
  );

  const system = new SystemMessage(
    `You are a helpful assistant named Alex. Current date is ${new Date().toLocaleDateString()}.`
  );

  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");

  try {
    const stream = await agent.stream(
      { messages: [system, ...history] },
      { streamMode: "messages" }
    );

    for await (const [chunk] of stream) {
      if (chunk instanceof AIMessageChunk && chunk.text) res.write(chunk.text);
    }
    res.end();
  } catch (err) {
    console.error(err);
    if (!res.headersSent) return res.status(500).json({ error: "Something went wrong." });
    res.end();
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
