import {groqModel,geminiModel} from "./chat.js";
export async function onRequestGet({env}){const o={groq:null,gemini:null};
try{if(env.GROQ_API_KEY)o.groq=await groqModel(env.GROQ_API_KEY)}catch{}
try{if(env.GEMINI_API_KEY)o.gemini=await geminiModel(env.GEMINI_API_KEY)}catch{}
return new Response(JSON.stringify(o),{headers:{"Content-Type":"application/json"}})}
