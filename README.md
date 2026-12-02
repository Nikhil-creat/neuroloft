# NEUROLOFT — Neural Ambient Workspace
Built by Nikhil Chary Sriramoju.

Offline-first AI workspace: procedural rain/café/binaural audio, live 5-4-4-5 neural net with backprop, 4-agent swarm, local TF-IDF RAG with citations, Pomodoro, AI Director chat.

## Layout
- `frontend/` static site (works with zero backend, $0)
- `functions/api/` Cloudflare Pages Functions backend (`/api/chat`, `/api/models`): Groq then Gemini failover, auto model discovery, clamped JSON
- `backend/` + `docker/` + `docker-compose.yml` FastAPI core for self-hosting (`/api/chat`, `/api/weights`, `/ws`)

## Run locally (Docker)
cp .env.example .env   # add free GROQ_API_KEY / GEMINI_API_KEY (optional)
docker compose up --build   # http://localhost:8080

## Deploy: GitHub then Cloudflare Pages
1. New GitHub repo `neuroloft`, upload ALL files (keep folder structure; hidden files like .gitignore optional).
2. Cloudflare dashboard > Workers & Pages > Create > Pages > Connect to Git > pick repo.
3. Framework: None. Build command: (empty). Build output directory: `frontend`.
4. Settings > Variables and Secrets > add `GROQ_API_KEY` and `GEMINI_API_KEY` as secrets (optional). Redeploy.
5. Test: open site, Agents section, type "stormy night, deep focus".

## Keys
Space mute/unmute, 1-4 schemes, S/N/A/R jump to Studio/Neural/Agents/RAG, Z zen mode.
The 3D disc layer (three.js r128 from cdnjs) follows your scroll and cursor, and is skipped with reduced motion or no WebGL.

## Termux (phone) to GitHub
pkg update -y && pkg install -y git unzip gh
termux-setup-storage
cd ~ && unzip ~/storage/downloads/neuroloft-master.zip && cd neuroloft-master
git config --global user.name "Nikhil Chary Sriramoju"
git init -b main && git add . && git commit -m "NEUROLOFT master"
gh auth login
gh repo create neuroloft --public --source=. --push

## Keys (Cloudflare Worker: Settings > Variables and Secrets, NOT build variables)
GROQ_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY. Router order: Groq, Gemini, Claude; models are auto-discovered. Endpoints: /api/chat, /api/assistant (Luna), /api/models, /api/health. 20 requests/min per visitor.
Luna also works offline with a built-in human-style brain, and remembers your name in localStorage.

## Free AI with no keys
wrangler.toml binds Cloudflare Workers AI (`AI`). It is the last fallback after Groq, Gemini and Claude. If your deploy complains about the AI binding, delete the [ai] lines.

## Database features (Cloudflare D1: neuroloft-db)
Tables: messages, schemes, hits. Endpoints: POST /api/contact, POST/GET /api/scheme, POST /api/hit, GET /api/stats, GET /api/admin/messages.
Read messages: add a Worker secret ADMIN_TOKEN, then open /api/admin/messages with header "Authorization: Bearer <token>", or use Cloudflare dashboard > D1 > neuroloft-db > Console: SELECT * FROM messages ORDER BY id DESC;
Analytics stores only per-day page counts. No cookies, no IP addresses.

## Custom domain
Worker > Settings > Domains and Routes > Add > Custom domain (the domain must be on Cloudflare DNS).

## Admin and diagnostics
Open /admin.html on your site. The top line shows which pieces are on (database, Workers AI, each AI key, admin token). Enter your ADMIN_TOKEN to see 14-day visits and all contact messages. /sitemap.xml is generated automatically for Google Search Console.
Focus blocks, streak and sticky note are saved in the browser. Press ? for shortcuts.
