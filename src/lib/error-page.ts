export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Tellio — Unable to load page</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font: 15px/1.6 "Plus Jakarta Sans", system-ui, -apple-system, sans-serif; background: #071114; color: #F5F8F7; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 28rem; width: 100%; text-align: center; padding: 2.25rem; background: #0d1c21; border: 1px solid #1b3138; border-radius: 1rem; }
      .badge { display: inline-block; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #00C7B7; margin-bottom: 0.75rem; }
      h1 { font-size: 1.35rem; margin: 0 0 0.5rem; font-weight: 700; }
      p { color: #94a8ac; margin: 0 0 1.5rem; font-size: 0.925rem; }
      .actions { display: flex; gap: 0.625rem; justify-content: center; flex-wrap: wrap; }
      a, button { padding: 0.625rem 1.125rem; border-radius: 0.625rem; font: inherit; font-weight: 600; font-size: 0.875rem; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
      .primary { background: #00C7B7; color: #071114; }
      .secondary { background: transparent; color: #F5F8F7; border-color: #27424a; }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="badge">TELLIO</div>
      <h1>This page couldn't load</h1>
      <p>Something unexpected happened on our end. Refresh to try again or return to the home page.</p>
      <div class="actions">
        <button class="primary" onclick="location.reload()">Try again</button>
        <a class="secondary" href="/">Back to Tellio</a>
      </div>
    </div>
  </body>
</html>`;
}
