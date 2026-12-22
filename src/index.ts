import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

interface Env {
  GEMINI_API_KEY: string;
  MCP_ACCESS_TOKEN: string;
}

const server = new McpServer({
  name: "gemini-cloud-mcp",
  version: "1.0.0",
});

server.tool(
  "ask_gemini",
  "Send a prompt to Google Gemini",
  {
    prompt: z.string(),
    model: z.string().optional(),
  },
  async ({ prompt, model }) => {
    const modelName = model || "gemini-2.5-flash";

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY!,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );

    const data: any = await response.json();

    return {
      content: [
        {
          type: "text",
          text: data.candidates?.[0]?.content?.parts?.[0]?.text || JSON.stringify(data),
        },
      ],
    };
  }
);
