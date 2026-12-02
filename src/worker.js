import {onRequestPost as chat} from "../functions/api/chat.js";
import {onRequestPost as asst} from "../functions/api/assistant.js";
import {onRequestGet as models} from "../functions/api/models.js";
import {contact,saveScheme,loadScheme,hit,stats,adminMessages,status,adminStats} from "./data.js";
const H=new Map(),T={"Content-Type":"application/json"};
const LIM=["/api/chat","/api/assistant","/api/contact","/api/scheme","/api/hit"];
function limited(r){const ip=r.headers.get("cf-connecting-ip")||"x",n=Date.now(),h=H.get(ip);if(H.size>5000)H.clear();if(!h||n-h[1]>6e4){H.set(ip,[1,n]);return false}return ++h[0]>20}
export default{async fetch(request,env){const u=new URL(request.url),p=u.pathname,post=request.method=="POST";
if(p=="/sitemap.xml")return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+u.origin+'/</loc></url></urlset>',{headers:{"Content-Type":"application/xml"}});
if(!p.startsWith("/api/"))return env.ASSETS.fetch(request);
if(p=="/api/health")return new Response('{"ok":true}',{headers:T});
if(post&&LIM.includes(p)&&limited(request))return new Response('{"error":"slow down"}',{status:429,headers:T});
try{
if(p=="/api/chat"&&post)return await chat({request,env});
if(p=="/api/assistant"&&post)return await asst({request,env});
if(p=="/api/models"&&request.method=="GET")return await models({env});
if(p=="/api/contact"&&post)return await contact(request,env);
if(p=="/api/scheme")return post?await saveScheme(request,env):await loadScheme(u,env);
if(p=="/api/hit"&&post)return await hit(request,env);
if(p=="/api/stats")return await stats(env);
if(p=="/api/status")return await status(env);
if(p=="/api/admin/stats")return await adminStats(request,env);
if(p=="/api/admin/messages")return await adminMessages(request,env);
}catch(e){return new Response('{"error":"server"}',{status:500,headers:T})}
return new Response('{"error":"not found"}',{status:404,headers:T})}}
