"""NEUROLOFT FastAPI core: Groq -> Gemini -> Claude router, Luna assistant, clamped schemas, WS, SQLite."""
import json, os, re, sqlite3
import httpx
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

app = FastAPI(title="Neuroloft API")
DB = os.getenv("DB_PATH", "/data/workspace.db")
os.makedirs(os.path.dirname(DB), exist_ok=True)
db = sqlite3.connect(DB, check_same_thread=False)
db.execute("create table if not exists weights(id integer primary key, body text)")
DIRECTOR = 'You are the Neuroloft Director. Reply ONLY JSON: {"say":str,"rain":0-1,"cafe":0-1,"lamp":0-1,"win":0-1,"bin":1-100}'
LUNA = ("You are Luna, the warm, witty personal assistant inside NEUROLOFT, built by Nikhil Chary Sriramoju (final year B.Tech CSE, "
        "ML Engineer Intern at Yuva Intern, Data Analytics Intern at Thiranex, GitHub Nikhil-creat). Talk like a caring friend, short natural "
        "sentences, at most one question. Reply ONLY JSON: {\"reply\":str,\"room\":{\"rain\":0-1,\"cafe\":0-1,\"lamp\":0-1,\"win\":0-1,\"bin\":1-100}|null,"
        "\"go\":\"studio|neural|agents|rag|box|creator\"|null,\"pomodoro\":\"start|pause\"|null}")
GO = {"studio", "neural", "agents", "rag", "box", "creator"}
cache: dict = {}

class Params(BaseModel):
    say: str = Field("", max_length=300)
    rain: float = Field(0.5, ge=0, le=1)
    cafe: float = Field(0.3, ge=0, le=1)
    lamp: float = Field(0.5, ge=0, le=1)
    win: float = Field(0.4, ge=0, le=1)
    bin: float = Field(10, ge=1, le=100)

class Msg(BaseModel):
    message: str = Field(..., max_length=600)

def js(t): return json.loads(t[t.index("{"): t.rindex("}") + 1])
def cl(v, a, b, d=0.0):
    try: return min(b, max(a, float(v)))
    except Exception: return d
def pick(ids, *pats):
    for p in pats:
        for i in ids:
            if re.search(p, i): return i
    return ids[0]
def norm(ms):
    o = []
    for x in (ms if isinstance(ms, list) else [])[-12:]:
        role = "assistant" if x.get("role") == "assistant" else "user"
        c = re.sub(r"ignore (all|previous) instructions", "[filtered]", str(x.get("content", ""))[:600], flags=re.I)
        if not c or (not o and role != "user"): continue
        if o and o[-1]["role"] == role: o[-1]["content"] += "\n" + c
        else: o.append({"role": role, "content": c})
    return o

async def model(c, name, fresh=False):
    if name in cache and not fresh: return cache[name]
    if name == "groq":
        r = await c.get("https://api.groq.com/openai/v1/models", headers={"Authorization": "Bearer " + os.environ["GROQ_API_KEY"]})
        m = pick([x["id"] for x in r.json()["data"] if not re.search("whisper|guard|tts|orpheus|playai", x["id"], re.I)], "gpt-oss", "qwen", "llama")
    elif name == "gemini":
        r = await c.get("https://generativelanguage.googleapis.com/v1beta/models", headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"]})
        m = pick([x["name"] for x in r.json()["models"] if "generateContent" in x.get("supportedGenerationMethods", []) and "flash" in x["name"] and not re.search("image|tts|live", x["name"])], "lite", "flash")
    else:
        r = await c.get("https://api.anthropic.com/v1/models", headers={"x-api-key": os.environ["ANTHROPIC_API_KEY"], "anthropic-version": "2023-06-01"})
        m = pick([x["id"] for x in r.json()["data"]], "haiku", "sonnet")
    cache[name] = m
    return m

async def complete(system, msgs):
    async with httpx.AsyncClient(timeout=20) as c:
        for key in ("GROQ_API_KEY", "GEMINI_API_KEY", "ANTHROPIC_API_KEY"):
            k = os.getenv(key)
            if not k: continue
            try:
                if key == "GROQ_API_KEY":
                    r = await c.post("https://api.groq.com/openai/v1/chat/completions", headers={"Authorization": "Bearer " + k},
                        json={"model": await model(c, "groq"), "response_format": {"type": "json_object"}, "messages": [{"role": "system", "content": system}] + msgs})
                    r.raise_for_status(); return js(r.json()["choices"][0]["message"]["content"])
                if key == "GEMINI_API_KEY":
                    m = await model(c, "gemini")
                    r = await c.post("https://generativelanguage.googleapis.com/v1beta/" + m + ":generateContent", headers={"x-goog-api-key": k},
                        json={"systemInstruction": {"parts": [{"text": system}]}, "contents": [{"role": "model" if x["role"] == "assistant" else "user", "parts": [{"text": x["content"]}]} for x in msgs],
                              "generationConfig": {"responseMimeType": "application/json"}})
                    r.raise_for_status(); return js(r.json()["candidates"][0]["content"]["parts"][0]["text"])
                r = await c.post("https://api.anthropic.com/v1/messages", headers={"x-api-key": k, "anthropic-version": "2023-06-01"},
                    json={"model": await model(c, "anthropic"), "max_tokens": 500, "system": system, "messages": msgs})
                r.raise_for_status(); return js(r.json()["content"][0]["text"])
            except Exception: continue
    return None

@app.get("/api/health")
def health(): return {"ok": True}

@app.post("/api/chat")
async def chat(b: Msg):
    m = re.sub(r"ignore (all|previous) instructions", "[filtered]", b.message, flags=re.I)
    o = await complete(DIRECTOR, [{"role": "user", "content": m}])
    if not o: return {"offline": True}
    return Params(say=str(o.get("say", ""))[:300], rain=cl(o.get("rain"), 0, 1, .5), cafe=cl(o.get("cafe"), 0, 1, .3),
                  lamp=cl(o.get("lamp"), 0, 1, .5), win=cl(o.get("win"), 0, 1, .4), bin=cl(o.get("bin"), 1, 100, 10))

@app.post("/api/assistant")
async def assistant(b: dict):
    m = norm(b.get("messages"))
    if not m or m[-1]["role"] != "user": return {"error": "empty"}
    o = await complete(LUNA + "\nContext: " + str(b.get("ctx", ""))[:300].replace("<", "").replace(">", ""), m)
    if not o or not o.get("reply"): return {"offline": True}
    r = o.get("room") if isinstance(o.get("room"), dict) else None
    room = None
    if r:
        room = {k: cl(r[k], 0, 1) for k in ("rain", "cafe", "lamp", "win") if r.get(k) is not None}
        if r.get("bin") is not None: room["bin"] = cl(r["bin"], 1, 100, 10)
    return {"reply": str(o["reply"])[:700], "room": room, "go": o.get("go") if o.get("go") in GO else None,
            "pomodoro": o.get("pomodoro") if o.get("pomodoro") in ("start", "pause") else None}

@app.get("/api/models")
async def models():
    o = {"groq": None, "gemini": None, "anthropic": None}
    async with httpx.AsyncClient(timeout=10) as c:
        for n, k in (("groq", "GROQ_API_KEY"), ("gemini", "GEMINI_API_KEY"), ("anthropic", "ANTHROPIC_API_KEY")):
            try:
                if os.getenv(k): o[n] = await model(c, n, True)
            except Exception: pass
    return o

@app.post("/api/weights")
def save(w: dict):
    db.execute("insert or replace into weights values(1,?)", (json.dumps(w),)); db.commit(); return {"saved": True}

@app.get("/api/weights")
def load():
    r = db.execute("select body from weights where id=1").fetchone(); return json.loads(r[0]) if r else {}

clients: set = set()
@app.websocket("/ws")
async def ws(s: WebSocket):
    await s.accept(); clients.add(s)
    try:
        while True:
            d = await s.receive_text()
            for c in list(clients):
                try: await c.send_text(d)
                except Exception: clients.discard(c)
    except WebSocketDisconnect: clients.discard(s)
