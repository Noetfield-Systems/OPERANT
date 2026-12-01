// OPERANT shared deterministic capability engine. Browser and Worker compatible.
const fail = message => { throw new Error(message); };
const object = x => x && typeof x === 'object' && !Array.isArray(x);
const arr = x => Array.isArray(x) ? x : fail('Expected an array');
const str = x => typeof x === 'string' ? x : fail('Expected a string');
const num = x => typeof x === 'number' && Number.isFinite(x) ? x : fail('Expected a finite number');
const canon = x => Array.isArray(x) ? x.map(canon) : object(x) ? Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])) : x;
const stable = x => JSON.stringify(canon(x));
function csvParse(s) {
  let rows=[],row=[],field='',quoted=false,closed=false;
  const push=()=>{row.push(field);field='';closed=false;};
  const end=()=>{push();rows.push(row);row=[];};
  for(let i=0;i<s.length;i++){
    let c=s[i];
    if(quoted){if(c==='"'){if(s[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
    if(closed && c!==',' && c!=='\n' && c!=='\r')fail('Unexpected character after quoted field');
    if(c==='"'){if(field!=='')fail('Invalid quote');quoted=true;}
    else if(c===',')push();
    else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;end();}
    else field+=c;
  }
  if(quoted)fail('Unclosed quote');if(field!==''||row.length||closed)end();
  return rows;
}
const csvEncode=rows=>rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\n');
const checks={
  "json-format":x=>({formatted:JSON.stringify(JSON.parse(str(x.text)),null,2)}),
  "json-diff":x=>{const changes=[];function walk(a,b,p){if(stable(a)===stable(b))return;if(object(a)&&object(b)){for(const k of new Set([...Object.keys(a),...Object.keys(b)])){const q=p+'/'+k.replaceAll('~','~0').replaceAll('/','~1');if(!Object.hasOwn(a,k))changes.push({path:q,kind:'added',after:b[k]});else if(!Object.hasOwn(b,k))changes.push({path:q,kind:'removed',before:a[k]});else walk(a[k],b[k],q);}}else changes.push({path:p,kind:'changed',before:a,after:b});}walk(x.before,x.after,'');return {equal:changes.length===0,changes};},
  "csv-clean":x=>{const rows=csvParse(str(x.text));if(!rows.length)return{csv:'',rows:0,removed:0};const header=rows[0].map(v=>v.trim());if(new Set(header).size!==header.length||header.some(v=>!v))fail('Headers must be unique and nonempty');const seen=new Set(),out=[header];let removed=0;for(const r of rows.slice(1)){if(r.length!==header.length)fail('Unequal column count');const clean=r.map(v=>v.trim());const k=stable(clean);if(clean.every(v=>!v)||seen.has(k)){removed++;continue;}seen.add(k);out.push(clean);}return{csv:csvEncode(out),rows:out.length-1,removed};},
  "dataset-profile":x=>{const r=arr(x.records);if(!r.every(object))fail('Records must be objects');const keys=[...new Set(r.flatMap(Object.keys))].sort();return{rows:r.length,columns:keys.map(k=>({name:k,missing:r.filter(v=>!Object.hasOwn(v,k)||v[k]===null||v[k]==='').length,types:[...new Set(r.filter(v=>Object.hasOwn(v,k)).map(v=>v[k]===null?'null':Array.isArray(v[k])?'array':typeof v[k]))]})),duplicates:r.length-new Set(r.map(stable)).size};},
  "deduplicate":x=>{const r=arr(x.records),seen=new Set(),out=[];for(const v of r){let k=stable(v);if(!seen.has(k)){seen.add(k);out.push(v);}}return{records:out,removed:r.length-out.length};},
  "email-format":x=>{const s=str(x.email).trim();const valid=s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)&&!s.includes('..');return{valid,scope:'basic syntax heuristic only; not mailbox deliverability'};},
  "phone-normalize":x=>{const s=str(x.phone).trim();if(!/^\+[\d\s().-]+$/.test(s))fail('Provide international number with + and country code');const normalized='+'+s.replace(/\D/g,'');return{normalized,valid:/^\+[1-9]\d{6,14}$/.test(normalized),scope:'E.164 shape only; no carrier lookup'};},
  "invoice-check":x=>{const lines=arr(x.lines);const total=lines.reduce((a,l)=>{const q=num(l.quantity),p=num(l.unitMinor);if(!Number.isSafeInteger(q)||!Number.isSafeInteger(p)||q<0||p<0)fail('Use nonnegative integer quantities and minor currency units');return a+q*p;},0);const tax=num(x.taxMinor??0),claimed=num(x.totalMinor);if(![total,tax,claimed,total+tax].every(Number.isSafeInteger)||tax<0||claimed<0)fail('Use safe nonnegative minor currency units');return{computedMinor:total+tax,claimedMinor:claimed,differenceMinor:claimed-total-tax,valid:claimed===total+tax};},
  "text-compare":x=>{const a=str(x.before).split('\n'),b=str(x.after).split('\n');return{equal:x.before===x.after,removed:a.filter(v=>!b.includes(v)),added:b.filter(v=>!a.includes(v)),scope:'line membership comparison; not ordered diff'};},
  "url-inspect":x=>{const u=new URL(str(x.url));if(!['http:','https:'].includes(u.protocol))fail('HTTP(S) URL required');return{origin:u.origin,hostname:u.hostname,path:u.pathname,queryKeys:[...u.searchParams.keys()],secure:u.protocol==='https:',scope:'syntax only; no network request'};},
  "tool-schema-check":x=>{const s=x.schema;if(!object(s))fail('Expected schema object');let issues=[];if(s.type!=='object')issues.push('Root type must be object');if(s.properties!==undefined&&!object(s.properties))issues.push('properties must be an object');if(s.required!==undefined&&(!Array.isArray(s.required)||!s.required.every(k=>typeof k==='string'&&Object.hasOwn(s.properties??{},k))))issues.push('required must reference declared properties');return{valid:issues.length===0,issues,scope:'basic tool schema shape only; not full JSON Schema validation'};},
  "sha256":async x=>{const bytes=new TextEncoder().encode(str(x.text));const hash=await crypto.subtle.digest('SHA-256',bytes);return{sha256:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join(''),bytes:bytes.length};}
};
export const catalog=[
["json-format","JSON Formatter","Data","Format and validate JSON syntax.",{text:'{"project":"OPERANT","ready":true}'}],
["json-diff","JSON Comparison","Data","Compare structured objects.",{before:{price:10},after:{price:12}}],
["csv-clean","CSV Cleaner","Data","Trim fields and remove exact duplicate or empty rows.",{text:'name,city\n Ana , Vancouver\nAna,Vancouver'}],
["dataset-profile","Dataset Profiler","Data","Inspect missing values, types and duplicates.",{records:[{name:"Ana",score:5},{name:"Lee",score:null}]}],
["deduplicate","Record Deduplicator","Data","Remove exact duplicate JSON records.",{records:[{id:1},{id:1},{id:2}]}],
["email-format","Email Format Check","Business","Check basic email syntax, not deliverability.",{email:"hello@example.com"}],
["phone-normalize","Phone Normalizer","Business","Normalize international phone number shape.",{phone:"+1 (604) 555-0100"}],
["invoice-check","Invoice Arithmetic","Business","Check totals using integer minor currency units.",{lines:[{quantity:2,unitMinor:1500}],taxMinor:300,totalMinor:3300}],
["text-compare","Text Comparison","Documents","Compare line membership between two texts.",{before:"Draft\nOld",after:"Draft\nNew"}],
["url-inspect","URL Inspector","Web","Inspect HTTP(S) URL structure without network access.",{url:"https://example.com/docs?q=agent"}],
["tool-schema-check","Tool Schema Check","Agents","Check basic tool input schema structure.",{schema:{type:"object",properties:{url:{type:"string"}},required:["url"]}}],
["sha256","SHA-256 Fingerprint","Evidence","Compute a UTF-8 text fingerprint.",{text:"OPERANT"}]
].map(([id,name,department,description,example])=>({id,name,department,description,example,execution:"local",version:"1.0.0"}));
export async function execute(id,input){
  if(!Object.hasOwn(checks,id))fail('Unknown capability');
  if(!object(input))fail('Input must be an object');
  if(JSON.stringify(input).length>65536)fail('Input exceeds 64 KiB character limit');
  return await checks[id](input);
}
