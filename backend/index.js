import { ChatGoogle } from "@langchain/google/node";
import dotenv from "dotenv";
import { HumanMessage, AIMessage, AIMessageChunk, SystemMessage, tool, createAgent } from "langchain";
import {tavily} from "@tavily/core";
import rl from "readline/promises";
import * as z from "zod";

dotenv.config();

const tvly = tavily({
    apiKey: process.env.TAVILY_API_KEY
});

async function getLatestInformation({ query }) {

    const response = await tvly.search(query);

    const results = response.results

    const content = results.map(result => result.content).join("\n\n\n")
    return content
}

const getLatestInformationTool = tool(
    getLatestInformation,
    {
        name: "get_latest_information",
        description: "Get the latest information about a topic.",
        schema: z.object({
            query: z.string().describe("The topic to get information about.")
        })
    }
)

const readline = rl.createInterface({
    input: process.stdin,
    output: process.stdout
});

const model = new ChatGoogle({
    model: "gemini-3.5-flash-lite",
    apiKey: process.env.GEMINI_API_KEY
});

const agent = createAgent({
    model,
    tools: [getLatestInformationTool]
});

const messages = [
    new SystemMessage(`
        You are a helpful assistant.

        Your name is alex
        You are a helpful assistant.

        current date is ${new Date().toLocaleDateString()}
    `)
]


while (true) {

    const userPrompt = await readline.question("User: ")

    messages.push(new HumanMessage(userPrompt))

    const stream = await agent.stream({
        messages,
    },
        {
            streamMode: "messages"
        })

    let aiResponse = ""

    for await (const [chunk] of stream) {

        if (chunk instanceof AIMessageChunk) {
            process.stdout.write(chunk.text)
            aiResponse += chunk.text
        }
    }

    messages.push(new AIMessage(aiResponse))
    process.stdout.write("\n");
}