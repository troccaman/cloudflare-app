# Cloudflare Workers Starter: Visit Counter, Greet API and GitHub Deploys

A small website that runs on [Cloudflare Workers](https://developers.cloudflare.com/workers/). It shows a page with a visit counter, a form that greets you by name, and two small JSON endpoints.

Live at: https://app.troccaman.dpdns.org

The project is small on purpose. It is a working example of the main parts of a Worker: handling requests, storing data in KV, serving static files, and deploying from GitHub.

![The live site: visit counter, links, and the greet form after sending a name](docs/screenshots/site.png)

## What it does

| Path          | Method | What you get                                             |
| ------------- | ------ | -------------------------------------------------------- |
| `/`           | GET    | The HTML page. Each visit adds 1 to the counter.         |
| `/api/greet`  | POST   | Send `{"name": "Bosse"}`, get `{"message": "Hello, Bosse."}` |
| `/api/stats`  | GET    | The current visit count, for example `{"visits": 42}`    |
| `/time`       | GET    | The server time, for example `{"time": "2026-12-11T..."}` |
| `/style.css`  | GET    | The stylesheet, served from the `public/` folder         |
| anything else | any    | `404 Page not found`                                     |

## How it works

### 1. A request comes in

When someone opens the site, Cloudflare runs the code in `src/index.js` close to that person. There is no server to manage. The file exports one object with a `fetch` function:

```js
export default {
  async fetch(request, env) {
    // look at the request, return a Response
  },
};
```

- `request` is the incoming HTTP request (URL, method, body).
- `env` holds the bindings, which are the resources the Worker can use. Here that is the `COUNTER` KV namespace.

The Cloudflare dashboard shows the same setup: the custom domain sends traffic to the `app` Worker, and the Worker has one binding, `COUNTER`.

![Cloudflare dashboard: domain → app Worker → COUNTER binding](docs/screenshots/cloudflare-overview.png)

### 2. Static files are checked first

`wrangler.jsonc` sets `"assets": { "directory": "./public" }`. If the path matches a file in `public/` (like `/style.css`), Cloudflare returns that file directly and the Worker code does not run. All other paths go to `fetch`.

### 3. The code picks a route

`fetch` reads `url.pathname` and uses simple `if` checks to decide what to do. There is no router library. Each route returns a `Response`:

- `Response.json(...)` for the API routes
- `new Response(html, ...)` for the home page

### 4. The visit counter uses KV

[Workers KV](https://developers.cloudflare.com/kv/) is a key-value store. The project keeps one key, `visits`.

On `/` the Worker:

1. reads `visits` from KV (or uses `0` if it does not exist yet),
2. adds 1,
3. writes the new number back,
4. puts the number into the HTML.

`/api/stats` only reads the value.

In the dashboard (Storage & databases → Workers KV → COUNTER) you can see the reads and writes. Every visit to `/` is one read and one write, so the two numbers match.

![KV metrics for the COUNTER namespace: 24 reads, 24 writes, 1 key](docs/screenshots/cloudflare-kv.png)

> **Note:** KV is built for data that is read often and written rarely. It is "eventually consistent", so a new value can take some time to show up in other locations. Two visits at the same moment can also read the same number and overwrite each other. That is fine for a demo counter. For an exact count, use a [Durable Object](https://developers.cloudflare.com/durable-objects/) or [D1](https://developers.cloudflare.com/d1/).

### 5. The greet form

The page has a small script. When you submit the form, it sends the name to `/api/greet` as JSON and shows the reply.

The Worker checks the input before it answers:

- If the body is not valid JSON, it returns `400` with `"Please send JSON."`
- If the name is empty or longer than 50 characters, it returns `400` with an error message.
- Otherwise it returns `200` with the greeting.

The page uses `textContent` (not `innerHTML`) to show the reply, so a name with HTML in it is shown as plain text.

## Project files

```
.
├── src/index.js                 The Worker: routes, HTML page, KV logic
├── public/style.css             Styles (light and dark mode)
├── wrangler.jsonc               Worker config: name, domain, assets, KV binding
├── test/index.spec.js           Tests (Vitest)
├── vitest.config.mjs            Runs tests inside the Workers runtime
├── docs/screenshots/            Images used in this README
└── .github/workflows/deploy.yml Deploys on every push to main
```

## Run it on your computer

You need [Node.js](https://nodejs.org/) installed.

```sh
npm install
npm run dev
```

Open http://localhost:8787.

`wrangler dev` runs the Worker locally with a local copy of KV, so the counter you see here is separate from the live one.

Try the API from the terminal:

```sh
curl http://localhost:8787/api/stats

curl -X POST http://localhost:8787/api/greet \
  -H "Content-Type: application/json" \
  -d '{"name": "Bosse"}'
```

## Tests

```sh
npm test
```

Tests use [Vitest](https://vitest.dev/) with `@cloudflare/vitest-plugin`, which runs them in the same runtime as the real Worker.

> **Note:** `test/index.spec.js` still contains the starter test that expects `"Hello World!"`. It fails against the current code and needs to be updated to test the real routes.

## Deploy

### Automatic (GitHub Actions)

```
push to main → GitHub Actions deploys the Worker → the live site updates in about a minute
```

Every push to `main` runs `.github/workflows/deploy.yml`. GitHub starts a fresh machine, installs the packages and runs `wrangler deploy`. You don't need to deploy by hand.

To deploy, GitHub needs access to your Cloudflare account. It gets that from two repository secrets (GitHub → Settings → Secrets and variables → Actions):

| Secret                  | Where to find it                                                                 |
| ----------------------- | -------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | Cloudflare dashboard → Account settings → Account API tokens. Start from the "Edit Cloudflare Workers" template and limit Workers Routes to your own domain. |
| `CLOUDFLARE_ACCOUNT_ID` | Run `npx wrangler whoami`, or copy it from the Cloudflare dashboard               |           |

![Cloudflare: the github-deploy-app account API token](docs/screenshots/cloudflare-api-token.png)

![GitHub: the two repository secrets](docs/screenshots/github-secrets.png)

The token used here is limited to Workers on one domain and expires after 90 days.

Automatic deploys work only while the API token is valid. If the token expires or is deleted, pushes still reach GitHub but the deploy step fails and the live site stays on the old version. To fix it, create a new token in Cloudflare and replace the `CLOUDFLARE_API_TOKEN` secret. You can see whether each deploy worked in the repo's **Actions** tab. Each push to `main` shows up as one run:

![GitHub Actions: one successful run per push to main](docs/screenshots/github-actions.png)

Open a run to see each step of the workflow. If a deploy fails, the log of the failed step tells you why:

![The steps of one deploy run, with the Wrangler step expanded](docs/screenshots/github-deploy-log.png)

On the Cloudflare side, each deploy becomes a new version of the Worker (Workers & Pages → app → Deployments). Deploys from GitHub show "by API token". Cloudflare labels them "Manually deployed" because they come from Wrangler and not from Cloudflare's own Git integration.

![Cloudflare: the list of deployed versions](docs/screenshots/cloudflare-deployments.png)

### Manual

```sh
npx wrangler login
npm run deploy
```