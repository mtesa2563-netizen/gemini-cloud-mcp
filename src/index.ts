
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

interface Env {
  GEMINI_API_KEY: string;
  MCP_ACCESS_TOKEN: string;
}

function createServer(env: Env) {
  const server = new McpServer({
    name: "gemini-cloud-mcp",
    version: "1.0.0",
  });

  server.registerTool(
    "ask_gemini",
    {
      description: "Send a prompt to Google Gemini",
      inputSchema: z.object({
        prompt: z.string().min(1),
        model: z.string().optional(),
      }),
    },
    async ({ prompt, model }) => {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model || "gemini-flash-latest"}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        }
      );

      const data = await response.json() as any;

      if (!response.ok) {
        return {
          content: [{ type: "text", text: data.error?.message || "Gemini API error" }],
          isError: true,
        };
      }

      return {
        content: [{
          type: "text",
          text: data.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join("") || "No response",
        }],
      };
    }
  );

  return server;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    if (new URL(request.url).pathname === "/") {
      return Response.json({ status: "online", service: "Gemini MCP" });
    }

    if (request.headers.get("Authorization") !== `Bearer ${env.MCP_ACCESS_TOKEN}`) {
      return new Response("Unauthorized", { status: 401 });
    }

    return createMcpHandler(() => createServer(env))(request, env, ctx);
  },
};
