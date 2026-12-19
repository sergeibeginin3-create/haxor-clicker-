const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const AI_ENDPOINT = process.env.AI_ENDPOINT || "https://models.github.ai/inference/chat/completions";
const AI_MODEL = process.env.AI_MODEL || "openai/gpt-4o-mini";
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const ROOT = __dirname;

const SYSTEM_PROMPT =
  "Ты дружелюбный AI-помощник для мобильной игры Haxor Clicker. Отвечай на русском, кратко и по делу. Помогай с управлением приложением и отвечай на общие вопросы. Не выдавай токены и не проси секретные данные.";

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 32_768) {
      throw new Error("Payload too large");
    }
  }
  return body ? JSON.parse(body) : {};
}

async function handleChat(request, response) {
  if (request.method !== "POST") {
    sendJson(response, 405, { error: "Method not allowed" });
    return;
  }
  if (!GITHUB_TOKEN) {
    sendJson(response, 503, { error: "GITHUB_TOKEN не настроен на сервере" });
    return;
  }

  let payload;
  try {
    payload = await readJson(request);
  } catch {
    sendJson(response, 400, { error: "Некорректное JSON-сообщение" });
    return;
  }

  const messages = Array.isArray(payload.messages) ? payload.messages
    .filter((message) => message && ["user", "assistant"].includes(message.role))
    .filter((message) => typeof message.content === "string")
    .map((message) => ({
      role: message.role,
      content: message.content.slice(0, 4000),
    }))
    .slice(-20) : [];

  if (messages.length === 0) {
    sendJson(response, 400, { error: "Добавьте хотя бы одно сообщение" });
    return;
  }

  try {
    const aiResponse = await fetch(AI_ENDPOINT, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GITHUB_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
        temperature: 0.7,
        max_tokens: 800,
      }),
    });

    const result = await aiResponse.json();
    if (!aiResponse.ok) {
      const detail = result.error?.message || result.message || "Ошибка GitHub Models";
      sendJson(response, 502, { error: detail });
      return;
    }

    const reply = result.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      sendJson(response, 502, { error: "AI не вернул текст ответа" });
      return;
    }
    sendJson(response, 200, { reply });
  } catch (error) {
    sendJson(response, 502, { error: `Не удалось обратиться к AI: ${error.message}` });
  }
}

const server = http.createServer((request, response) => {
  if (request.url === "/api/chat") {
    handleChat(request, response).catch(() => sendJson(response, 500, { error: "Внутренняя ошибка сервера" }));
    return;
  }

  const urlPath = new URL(request.url, `http://${request.headers.host}`).pathname;
  const relativePath = urlPath === "/" ? "index.html" : decodeURIComponent(urlPath.slice(1));
  const filePath = path.resolve(ROOT, relativePath);
  if (!filePath.startsWith(`${ROOT}${path.sep}`) && filePath !== path.join(ROOT, "index.html")) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendJson(response, 404, { error: "Not found" });
      return;
    }
    const contentTypes = {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".json": "application/json; charset=utf-8",
    };
    response.writeHead(200, {
      "Content-Type": contentTypes[path.extname(filePath)] || "application/octet-stream",
    });
    response.end(content);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Haxor Clicker: http://localhost:${PORT}`);
});
