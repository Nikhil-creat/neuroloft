import {complete} from "./llm.js";
const clamp=(v,a,b)=>Math.min(b,Math.max(a,Number(v)||a));
const SYS='You are the Neuroloft Director. Reply ONLY JSON: {"say":string,"rain":0-1,"cafe":0-1,"lamp":0-1,"win":0-1,"bin":1-100}';
const clean=o=>({say:String(o.say||"").slice(0,300),rain:clamp(o.rain,0,1),cafe:clamp(o.cafe,0,1),lamp:clamp(o.lamp,0,1),win:clamp(o.win,0,1),bin:clamp(o.bin,1,100)});
const json=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{"Content-Type":"application/json"}});
export async function onRequestPost({request,env}){let b;try{b=await request.json()}catch{return json({error:"bad json"},400)}
const msg=String(b.message||"").slice(0,600).replace(/ignore (all|previous) instructions/gi,"[filtered]");if(!msg)return json({error:"empty"},400);
const o=await complete(env,SYS,[{role:"user",content:msg}]);return json(o?clean(o):{offline:true})}
