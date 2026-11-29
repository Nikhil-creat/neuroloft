// Cloudflare Pages Function: Groq -> Gemini failover, dynamic model discovery, strict clamped JSON.
const clamp=(v,a,b)=>Math.min(b,Math.max(a,Number(v)||a));
const SYS='You are the Neuroloft Director. Reply ONLY JSON: {"say":string,"rain":0-1,"cafe":0-1,"lamp":0-1,"win":0-1,"bin":1-100}';
const clean=o=>({say:String(o.say||"").slice(0,300),rain:clamp(o.rain,0,1),cafe:clamp(o.cafe,0,1),lamp:clamp(o.lamp,0,1),win:clamp(o.win,0,1),bin:clamp(o.bin,1,100)});
const json=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{"Content-Type":"application/json"}});
export async function groqModel(key){const r=await fetch("https://api.groq.com/openai/v1/models",{headers:{Authorization:"Bearer "+key}});if(!r.ok)throw new Error(r.status);
const m=(await r.json()).data.map(x=>x.id).filter(id=>!/whisper|guard|tts|orpheus|playai/i.test(id));return m.find(i=>/gpt-oss/.test(i))||m.find(i=>/qwen/.test(i))||m[0]}
export async function geminiModel(key){const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models",{headers:{"x-goog-api-key":key}});if(!r.ok)throw new Error(r.status);
const m=(await r.json()).models.filter(x=>(x.supportedGenerationMethods||[]).includes("generateContent")&&/flash/i.test(x.name)&&!/image|tts|live/i.test(x.name)).map(x=>x.name);return m.find(n=>/lite/.test(n))||m[0]}
async function groq(env,msg){const id=await groqModel(env.GROQ_API_KEY);const r=await fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+env.GROQ_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({model:id,response_format:{type:"json_object"},messages:[{role:"system",content:SYS},{role:"user",content:msg}]})});
if(!r.ok)throw new Error("groq "+r.status);return JSON.parse((await r.json()).choices[0].message.content)}
async function gemini(env,msg){const n=await geminiModel(env.GEMINI_API_KEY);const r=await fetch("https://generativelanguage.googleapis.com/v1beta/"+n+":generateContent",{method:"POST",headers:{"x-goog-api-key":env.GEMINI_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({systemInstruction:{parts:[{text:SYS}]},contents:[{parts:[{text:msg}]}],generationConfig:{responseMimeType:"application/json"}})});
if(!r.ok)throw new Error("gemini "+r.status);return JSON.parse((await r.json()).candidates[0].content.parts[0].text)}
export async function onRequestPost({request,env}){let b;try{b=await request.json()}catch{return json({error:"bad json"},400)}
const msg=String(b.message||"").slice(0,600).replace(/ignore (all|previous) instructions/gi,"[filtered]");if(!msg)return json({error:"empty"},400);
for(const [k,f] of [["GROQ_API_KEY",groq],["GEMINI_API_KEY",gemini]]){if(!env[k])continue;try{return json(clean(await f(env,msg)))}catch(e){}}
return json({offline:true})}
