exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  const { description, flavor } = JSON.parse(event.body || "{}");

  if (!description) {
    return { statusCode: 400, body: JSON.stringify({ error: "No description provided" }) };
  }

  const flavorNote = flavor && flavor !== "javascript"
    ? ` Use ${flavor} regex syntax specifically.`
    : "";

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 1000,
      system: `You are a regex expert.${flavorNote} Respond ONLY with a valid JSON object — no markdown, no explanation:
{"pattern":"regex_here","breakdown":[{"token":"chunk","explanation":"what it does"}]}`,
      messages: [{ role: "user", content: description }],
    }),
  });

  const data = await response.json();

  if (data.error) {
    return { statusCode: 500, body: JSON.stringify({ error: data.error.message }) };
  }

  const text = data.content?.[0]?.text || "";
  const jsonStr = text.match(/\{[\s\S]*\}/)?.[0];

  try {
    const parsed = JSON.parse(jsonStr);
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed),
    };
  } catch {
    return { statusCode: 500, body: JSON.stringify({ error: "Failed to parse response" }) };
  }
};
