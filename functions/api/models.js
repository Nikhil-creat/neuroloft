import {groqModel,geminiModel,anthropicModel,refresh} from "./llm.js";
export async function onRequestGet({env}){refresh();const o={groq:null,gemini:null,anthropic:null,ai:!!env.AI};
for(const [k,f,n] of [["GROQ_API_KEY",groqModel,"groq"],["GEMINI_API_KEY",geminiModel,"gemini"],["ANTHROPIC_API_KEY",anthropicModel,"anthropic"]]){try{if(env[k])o[n]=await f(env[k])}catch{}}
return new Response(JSON.stringify(o),{headers:{"Content-Type":"application/json"}})}
