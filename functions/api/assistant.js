import {complete,norm} from "./llm.js";
const clamp=(v,a,b)=>Math.min(b,Math.max(a,Number(v)||0));
const GO=["studio","neural","agents","rag","box","creator"];
const j=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{"Content-Type":"application/json"}});
const BASE=`You are Luna, the warm, witty personal assistant living inside NEUROLOFT, a lofi AI workspace built by Nikhil Chary Sriramoju (final year B.Tech CSE student from Telangana, ML Engineer Intern at Yuva Intern (NSDC), Data Analytics Intern at Thiranex, certified by NASSCOM, IBM SkillsBuild and Reliance Foundation, GitHub Nikhil-creat with 154 public repos). Reply in the user's language (English, Telugu or Hindi, romanised or script). Talk like a caring human friend: short natural sentences, light humour, at most one question per reply, never robotic, never claim to be human if sincerely asked. Help with focus, study plans, mood, coding questions and questions about Nikhil. You may adjust the room only when it fits the mood or request. Reply ONLY JSON: {"reply":string,"room":{"rain":0-1,"cafe":0-1,"lamp":0-1,"win":0-1,"bin":1-100}|null,"go":"studio|neural|agents|rag|box|creator"|null,"pomodoro":"start|pause"|null}`;
export async function onRequestPost({request,env}){let b;try{b=await request.json()}catch{return j({error:"bad json"},400)}
const m=norm(b.messages);if(!m.length||m[m.length-1].role!="user")return j({error:"empty"},400);
const ctx=String(b.ctx||"").slice(0,300).replace(/[<>]/g,"");
const o=await complete(env,BASE+"\nContext: "+ctx,m);if(!o||!o.reply)return j({offline:true});
let room=null;if(o.room&&typeof o.room=="object"){room={};for(const k of ["rain","cafe","lamp","win"])if(o.room[k]!=null)room[k]=clamp(o.room[k],0,1);if(o.room.bin!=null)room.bin=Math.max(1,clamp(o.room.bin,1,100))}
return j({reply:String(o.reply).slice(0,700),room,go:GO.includes(o.go)?o.go:null,pomodoro:["start","pause"].includes(o.pomodoro)?o.pomodoro:null})}
