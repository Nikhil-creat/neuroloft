import {onRequestPost as chat} from "../functions/api/chat.js";
import {onRequestPost as asst} from "../functions/api/assistant.js";
import {onRequestGet as models} from "../functions/api/models.js";
const H=new Map(),T={"Content-Type":"application/json"};
function limited(r){const ip=r.headers.get("cf-connecting-ip")||"x",n=Date.now(),h=H.get(ip);if(H.size>5000)H.clear();if(!h||n-h[1]>6e4){H.set(ip,[1,n]);return false}return ++h[0]>20}
export default{async fetch(request,env){const p=new URL(request.url).pathname,post=request.method=="POST";
if(p=="/api/health")return new Response('{"ok":true}',{headers:T});
if((p=="/api/chat"||p=="/api/assistant")&&post){if(limited(request))return new Response('{"error":"slow down"}',{status:429,headers:T});return p=="/api/chat"?chat({request,env}):asst({request,env})}
if(p=="/api/models"&&request.method=="GET")return models({env});
return env.ASSETS.fetch(request)}}
