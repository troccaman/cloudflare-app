function renderPage(visits) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>troccaman - hello from GitHub</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <main>
    <h1>A small test running on Cloudflare Workers.</h1>
    <p class="muted">Visited ${visits} times.</p>
    <p><a href="/time">Time</a> · <a href="/api/stats">Stats</a></p>

    <hr>

    <form id="greet-form">
      <input id="name" placeholder="Your name" aria-label="Your name" maxlength="50" required>
      <button type="submit">Send</button>
    </form>
    <p id="reply" class="muted"></p>
  </main>

  <script>
    document.getElementById("greet-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = document.getElementById("name").value;

      const response = await fetch("/api/greet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name }),
      });

      const data = await response.json();
      document.getElementById("reply").textContent = data.message || data.error;
    });
  </script>
</body>
</html>`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // API: send a name, get a greeting
    if (url.pathname === "/api/greet" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "Please send JSON." }, { status: 400 });
      }

      const name = String(body.name || "").trim();
      if (name.length === 0 || name.length > 50) {
        return Response.json({ error: "Please enter a name (1–50 characters)." }, { status: 400 });
      }

      return Response.json({ message: `Hello, ${name}.` });
    }

    // API: get the visit count
    if (url.pathname === "/api/stats") {
      const visits = parseInt((await env.COUNTER.get("visits")) || "0");
      return Response.json({ visits: visits });
    }

    if (url.pathname === "/time") {
      return Response.json({ time: new Date().toISOString() });
    }

    if (url.pathname === "/") {
      const current = parseInt((await env.COUNTER.get("visits")) || "0");
      const visits = current + 1;
      await env.COUNTER.put("visits", String(visits));

      return new Response(renderPage(visits), {
        headers: { "Content-Type": "text/html; charset=UTF-8" },
      });
    }

    return new Response("Page not found", { status: 404 });
  },
};