
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

interface Env {
  GEMINI_API_KEY: string;
  MCP_ACCESS_TOKEN: string;
}

const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function callGemini(
  env: Env,
  prompt: string,
  model: string
) {
  const retryable = [429, 500, 502, 503, 504];

  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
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

    const data: any = await response.json();

    if (response.ok) {
      const answer = data.candidates?.[0]?.content?.parts
        ?.map((p: any) => p.text || "")
        .join("");

      return answer || "Gemini returned an empty response.";
    }

    if (!retryable.includes(response.status) || attempt === 2) {
      throw new Error(
        `Gemini API Error (${response.status}): ${
          data.error?.message || "Unknown error"
        }`
      );
    }

    const retryAfter = Number(response.headers.get("Retry-After"));
    const delay = Number.isFinite(retryAfter) && retryAfter > 0
      ? Math.min(retryAfter * 1000, 10000)
      : 1000 * Math.pow(2, attempt);

    await sleep(delay);
  }

  throw new Error("Gemini request failed after retries.");
}

function createServer(env: Env) {
  const server = new McpServer({
    name: "gemini-cloud-mcp",
    version: "1.1.0",
  });

  server.registerTool(
    "ask_gemini",
    {
      description:
        "Ask Google Gemini a question with automatic retry for temporary server errors.",
      inputSchema: z.object({
        prompt: z.string().min(1),
        model: z.string().optional(),
      }),
    },
    async ({ prompt, model }) => {
      try {
        const answer = await callGemini(
          env,
          prompt,
          model || "gemini-3.5-flash-lite"
        );

        return {
          content: [{ type: "text", text: answer }],
        };
      } catch (error) {
        return {
          content: [{
            type: "text",
            text: error instanceof Error
              ? error.message
              : "Unknown Gemini error",
          }],
          isError: true,
        };
      }
    }
  );

  return server;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    if (url.pathname === "/") {
      return Response.json({
        status: "online",
        service: "Gemini MCP",
      });
    }

    if (
      request.headers.get("Authorization") !==
      `Bearer ${env.MCP_ACCESS_TOKEN}`
    ) {
      return new Response("Unauthorized", { status: 401 });
    }

    return createMcpHandler(() => createServer(env))(
      request,
      env,
      ctx
    );
  },
};
