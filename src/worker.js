import {onRequestPost} from "../functions/api/chat.js";
import {onRequestGet} from "../functions/api/models.js";
export default{async fetch(request,env){
const u=new URL(request.url);
if(u.pathname=="/api/chat"&&request.method=="POST")return onRequestPost({request,env});
if(u.pathname=="/api/models"&&request.method=="GET")return onRequestGet({env});
return env.ASSETS.fetch(request)}}
