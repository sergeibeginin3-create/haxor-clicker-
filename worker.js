const SYSTEM_PROMPT =
  "Ты дружелюбный AI-помощник для мобильной игры Haxor Clicker. Отвечай на русском, кратко и по делу. Помогай с управлением приложением и отвечай на общие вопросы. Не проси секретные данные.";

function jsonResponse(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

async function handleChat(request, env) {
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Метод не поддерживается" });
  }

  let payload;
  try {
    const body = await request.text();
    if (body.length > 32_768) {
      return jsonResponse(413, { error: "Сообщение слишком большое" });
    }
    payload = JSON.parse(body);
  } catch {
    return jsonResponse(400, { error: "Некорректное JSON-сообщение" });
  }

  const messages = Array.isArray(payload.messages)
    ? payload.messages
        .filter((message) => message && ["user", "assistant"].includes(message.role))
        .filter((message) => typeof message.content === "string")
        .map((message) => ({ role: message.role, content: message.content.slice(0, 4000) }))
        .slice(-20)
    : [];
  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    return jsonResponse(400, { error: "Напишите вопрос для AI" });
  }

  try {
    const result = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
      max_tokens: 800,
    });
    const reply = typeof result === "string" ? result : result?.response;
    if (typeof reply !== "string" || !reply.trim()) {
      return jsonResponse(502, { error: "AI не вернул текст ответа" });
    }
    return jsonResponse(200, { reply: reply.trim() });
  } catch (error) {
    console.error("Workers AI request failed", error);
    return jsonResponse(502, { error: "AI временно недоступен. Попробуйте ещё раз." });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/chat") {
      return handleChat(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
