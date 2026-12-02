// WorkSoda dependency-free Node/browser client. A key is provided by the caller, never persisted.
export class Operant {
 constructor({origin="https://operant.sina-kazemnezhad-ca.workers.dev",apiKey=""}={}){const u=new URL(origin);if(u.protocol!=="https:"||u.username||u.password||u.pathname!=="/"||u.search||u.hash)throw Error("HTTPS origin required");this.origin=u.origin;this.apiKey=apiKey}
 async request(path,{method="GET",body,authenticated=true}={}){const h={Accept:"application/json"};if(body!==undefined)h["Content-Type"]="application/json";if(authenticated&&this.apiKey)h.Authorization="Bearer "+this.apiKey;const r=await fetch(this.origin+path,{method,headers:h,body:body===undefined?undefined:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(30000)});const data=await r.json();if(!r.ok){const e=Error(data.error||"WorkSoda HTTP "+r.status);e.status=r.status;throw e}return data}
 discover(){return this.request("/v1/capabilities",{authenticated:false})}
 async trial(){const result=await this.request("/v1/trial",{method:"POST",authenticated:false});this.apiKey=result.apiKey;return {...result}}
 execute(id,input){return this.request("/v1/execute",{method:"POST",body:{id,input}})}
 usage(){return this.request("/v1/usage")}
 inspect(url){return this.request("/v1/web/inspect",{method:"POST",body:{url}})}
 classify(text,labels){return this.request("/v1/ai/classify",{method:"POST",body:{text,labels}})}
 upload(name,input){return this.request("/v1/files",{method:"POST",body:{name,input}})}
 job(id,input){return this.request("/v1/jobs",{method:"POST",body:{id,input}})}
 jobFromFile(id,fileId){return this.request("/v1/jobs",{method:"POST",body:{id,fileId}})}
 status(id){return this.request("/v1/jobs/"+encodeURIComponent(id))}
 result(id){return this.request("/v1/jobs/"+encodeURIComponent(id)+"/result")}
 removeJob(id){return this.request("/v1/jobs/"+encodeURIComponent(id),{method:"DELETE"})}
 removeFile(id){return this.request("/v1/files/"+encodeURIComponent(id),{method:"DELETE"})}
 monitor(url){return this.request("/v1/monitors",{method:"POST",body:{url}})}
 monitors(){return this.request("/v1/monitors")}
}

export { Operant as Praximora };

export { Operant as WorkSoda };
