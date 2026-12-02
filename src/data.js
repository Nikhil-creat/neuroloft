// D1-backed features: contact form, shareable schemes, privacy-friendly analytics.
const T={"Content-Type":"application/json"},j=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:T});
const clamp=(v,a,b)=>Math.min(b,Math.max(a,Number(v)||a));
const id8=()=>[...crypto.getRandomValues(new Uint8Array(6))].map(x=>(x%36).toString(36)).join("");
const day=()=>new Date().toISOString().slice(0,10);
const body=async r=>{try{return await r.json()}catch{return null}};
export async function contact(request,env){if(!env.DB)return j({offline:true});const b=await body(request);if(!b)return j({error:"bad json"},400);
if(b.website)return j({ok:true});
const name=String(b.name||"").trim().slice(0,80),email=String(b.email||"").trim().slice(0,120),message=String(b.message||"").trim().slice(0,1000);
if(name.length<2||message.length<5||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return j({error:"invalid"},400);
await env.DB.prepare("INSERT INTO messages(name,email,message) VALUES(?,?,?)").bind(name,email,message).run();return j({ok:true})}
export async function saveScheme(request,env){if(!env.DB)return j({offline:true});const b=await body(request);if(!b)return j({error:"bad json"},400);
const s=b.scheme||{},d={rain:clamp(s.rain,0,1),cafe:clamp(s.cafe,0,1),lamp:clamp(s.lamp,0,1),win:clamp(s.win,0,1),bin:clamp(s.bin,1,100)};
const name=String(b.name||"Shared vibe").slice(0,40).replace(/[<>]/g,""),id=id8();
await env.DB.prepare("INSERT INTO schemes(id,name,data) VALUES(?,?,?)").bind(id,name,JSON.stringify(d)).run();return j({id})}
export async function loadScheme(url,env){if(!env.DB)return j({offline:true});const id=(url.searchParams.get("id")||"").replace(/[^a-z0-9]/g,"").slice(0,12);
const r=id&&await env.DB.prepare("SELECT name,data FROM schemes WHERE id=?").bind(id).first();return r?j({name:r.name,scheme:JSON.parse(r.data)}):j({error:"not found"},404)}
export async function hit(request,env){if(!env.DB)return j({offline:true});const b=(await body(request))||{};
const path=String(b.path||"/").replace(/[^a-zA-Z0-9/_-]/g,"").slice(0,60)||"/";
await env.DB.prepare("INSERT INTO hits(day,path,count) VALUES(?,?,1) ON CONFLICT(day,path) DO UPDATE SET count=count+1").bind(day(),path).run();return j({ok:true})}
export async function stats(env){if(!env.DB)return j({offline:true});
const t=await env.DB.prepare("SELECT COALESCE(SUM(count),0) n FROM hits WHERE day=?").bind(day()).first(),w=await env.DB.prepare("SELECT COALESCE(SUM(count),0) n FROM hits WHERE day>=date('now','-6 day')").first();return j({today:t.n,week:w.n})}
export async function adminMessages(request,env){const a=request.headers.get("Authorization")||"";if(!env.ADMIN_TOKEN||!env.DB||a!=="Bearer "+env.ADMIN_TOKEN)return j({error:"unauthorized"},401);
const r=await env.DB.prepare("SELECT id,name,email,message,created_at FROM messages ORDER BY id DESC LIMIT 100").all();return j(r.results)}
export async function status(env){let db=false;try{if(env.DB){await env.DB.prepare("SELECT 1").first();db=true}}catch{}
return j({db,ai:!!env.AI,groq:!!env.GROQ_API_KEY,gemini:!!env.GEMINI_API_KEY,anthropic:!!env.ANTHROPIC_API_KEY,admin:!!env.ADMIN_TOKEN})}
export async function adminStats(request,env){const a=request.headers.get("Authorization")||"";if(!env.ADMIN_TOKEN||!env.DB||a!=="Bearer "+env.ADMIN_TOKEN)return j({error:"unauthorized"},401);
const d=await env.DB.prepare("SELECT day,SUM(count) count FROM hits WHERE day>=date('now','-13 day') GROUP BY day ORDER BY day").all(),m=await env.DB.prepare("SELECT COUNT(*) n FROM messages").first(),t=await env.DB.prepare("SELECT COALESCE(SUM(count),0) n FROM hits").first();
return j({days:d.results,messages:m.n,total:t.n})}
