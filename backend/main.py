"""NEUROLOFT FastAPI core: LLM router (Groq -> Gemini), clamped schemas, WS telemetry, SQLite checkpoints."""
import json, os, re, sqlite3
import httpx
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

app = FastAPI(title="Neuroloft API")
DB = os.getenv("DB_PATH", "/data/workspace.db")
os.makedirs(os.path.dirname(DB), exist_ok=True)
db = sqlite3.connect(DB, check_same_thread=False)
db.execute("create table if not exists weights(id integer primary key, body text)")
SYS = 'You are the Neuroloft Director. Reply ONLY JSON: {"say":str,"rain":0-1,"cafe":0-1,"lamp":0-1,"win":0-1,"bin":1-100}'

class Params(BaseModel):
    say: str = Field("", max_length=300)
    rain: float = Field(0.5, ge=0, le=1)
    cafe: float = Field(0.3, ge=0, le=1)
    lamp: float = Field(0.5, ge=0, le=1)
    win: float = Field(0.4, ge=0, le=1)
    bin: float = Field(10, ge=1, le=100)
    kelvin: int = Field(2700, ge=1800, le=7000)

class Msg(BaseModel):
    message: str = Field(..., max_length=600)

def clamp(p: dict) -> Params:
    f = lambda k, a, b, d: min(b, max(a, float(p.get(k, d) or d)))
    return Params(say=str(p.get("say", ""))[:300], rain=f("rain", 0, 1, .5), cafe=f("cafe", 0, 1, .3),
                  lamp=f("lamp", 0, 1, .5), win=f("win", 0, 1, .4), bin=f("bin", 1, 100, 10))

async def groq(c, m):
    h = {"Authorization": "Bearer " + os.environ["GROQ_API_KEY"]}
    ids = [x["id"] for x in (await c.get("https://api.groq.com/openai/v1/models", headers=h)).json()["data"]
           if not re.search("whisper|guard|tts|orpheus", x["id"], re.I)]
    mid = next((i for i in ids if "gpt-oss" in i), next((i for i in ids if "qwen" in i), ids[0]))
    r = await c.post("https://api.groq.com/openai/v1/chat/completions", headers=h, json={"model": mid,
        "response_format": {"type": "json_object"}, "messages": [{"role": "system", "content": SYS}, {"role": "user", "content": m}]})
    r.raise_for_status(); return json.loads(r.json()["choices"][0]["message"]["content"])

async def gemini(c, m):
    h = {"x-goog-api-key": os.environ["GEMINI_API_KEY"]}
    ms = [x["name"] for x in (await c.get("https://generativelanguage.googleapis.com/v1beta/models", headers=h)).json()["models"]
          if "generateContent" in x.get("supportedGenerationMethods", []) and "flash" in x["name"] and not re.search("image|tts|live", x["name"])]
    r = await c.post(f"https://generativelanguage.googleapis.com/v1beta/{ms[0]}:generateContent", headers=h, json={
        "systemInstruction": {"parts": [{"text": SYS}]}, "contents": [{"parts": [{"text": m}]}],
        "generationConfig": {"responseMimeType": "application/json"}})
    r.raise_for_status(); return json.loads(r.json()["candidates"][0]["content"]["parts"][0]["text"])

@app.get("/api/health")
def health(): return {"ok": True}

@app.post("/api/chat")
async def chat(b: Msg):
    m = re.sub(r"ignore (all|previous) instructions", "[filtered]", b.message, flags=re.I)
    async with httpx.AsyncClient(timeout=15) as c:
        for key, fn in (("GROQ_API_KEY", groq), ("GEMINI_API_KEY", gemini)):
            if os.getenv(key):
                try: return clamp(await fn(c, m))
                except Exception: continue
    return {"offline": True}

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

@app.get("/api/models")
async def models():
    o = {"groq": None, "gemini": None}
    async with httpx.AsyncClient(timeout=10) as c:
        try:
            if os.getenv("GROQ_API_KEY"):
                ids = [x["id"] for x in (await c.get("https://api.groq.com/openai/v1/models", headers={"Authorization": "Bearer " + os.environ["GROQ_API_KEY"]})).json()["data"] if not re.search("whisper|guard|tts|orpheus", x["id"], re.I)]
                o["groq"] = next((i for i in ids if "gpt-oss" in i), next((i for i in ids if "qwen" in i), ids[0]))
        except Exception: pass
        try:
            if os.getenv("GEMINI_API_KEY"):
                ms = [x["name"] for x in (await c.get("https://generativelanguage.googleapis.com/v1beta/models", headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"]})).json()["models"] if "generateContent" in x.get("supportedGenerationMethods", []) and "flash" in x["name"] and not re.search("image|tts|live", x["name"])]
                o["gemini"] = ms[0]
        except Exception: pass
    return o
