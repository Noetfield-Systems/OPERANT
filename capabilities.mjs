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
  "sha256":async x=>{const bytes=new TextEncoder().encode(str(x.text));const hash=await crypto.subtle.digest('SHA-256',bytes);return{sha256:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join(''),bytes:bytes.length};},
"csv-to-json":x=>{const r=csvParse(str(x.text));if(!r.length)return{records:[]};const h=r.shift();if(h.some(k=>!k)||new Set(h).size!==h.length||r.some(v=>v.length!==h.length))fail("Invalid headers or row width");return{records:r.map(v=>Object.fromEntries(h.map((k,i)=>[k,v[i]])))}},
"json-to-csv":x=>{const r=arr(x.records);if(!r.every(object))fail("Expected objects");const k=[...new Set(r.flatMap(Object.keys))].sort();return{csv:csvEncode([k,...r.map(v=>k.map(n=>v[n]==null?"":typeof v[n]==="object"?stable(v[n]):String(v[n])))])}},
"dataset-filter":x=>{const k=str(x.field),r=arr(x.records);if(!r.every(object))fail("Expected objects");return{records:r.filter(v=>Object.hasOwn(v,k)&&stable(v[k])===stable(x.value))}},
"dataset-project":x=>{const k=arr(x.fields).map(str),r=arr(x.records);if(!r.every(object))fail("Expected objects");return{records:r.map(v=>Object.fromEntries(k.filter(n=>Object.hasOwn(v,n)).map(n=>[n,v[n]])))}},
"dataset-sort":x=>{const k=str(x.field),r=arr(x.records);if(!r.every(object))fail("Expected objects");r.forEach(v=>num(v[k]));return{records:[...r].sort((a,b)=>(a[k]-b[k])*(x.descending===true?-1:1))}},
"dataset-group":x=>{const k=str(x.field),m=new Map();for(const v of arr(x.records)){if(!object(v))fail("Expected objects");const g=stable(v[k]??null);m.set(g,(m.get(g)||0)+1)}return{groups:[...m].map(([value,count])=>({value:JSON.parse(value),count}))}},
"dataset-join":x=>{const k=str(x.key),l=arr(x.left),r=arr(x.right),m=new Map(),out=[];for(const v of r){if(!object(v)||!Object.hasOwn(v,k))fail("Missing join key");const z=stable(v[k]);if(!m.has(z))m.set(z,[]);m.get(z).push(v)}for(const v of l){if(!object(v)||!Object.hasOwn(v,k))fail("Missing join key");for(const w of m.get(stable(v[k]))||[]){if(out.length>=1000)fail("Join output limit");out.push({left:v,right:w})}}return{records:out}},
"dataset-keys":x=>{const k=str(x.key),seen=new Map(),missing=[];arr(x.records).forEach((v,i)=>{if(!object(v))fail("Expected objects");if(!Object.hasOwn(v,k)||v[k]==null){missing.push(i);return}const z=stable(v[k]);if(!seen.has(z))seen.set(z,[]);seen.get(z).push(i)});const duplicates=[...seen].filter(([_,a])=>a.length>1).map(([k,rows])=>({key:JSON.parse(k),rows}));return{valid:!missing.length&&!duplicates.length,missing,duplicates}},
"numeric-summary":x=>{const a=arr(x.values).map(num).sort((a,b)=>a-b);if(!a.length)fail("Empty values");const sum=a.reduce((s,v)=>s+v,0);if(!Number.isFinite(sum))fail("Overflow");const n=a.length;return{count:n,min:a[0],max:a[n-1],mean:sum/n,median:n%2?a[(n-1)/2]:a[n/2-1]/2+a[n/2]/2}},
"csv-width":x=>{const r=csvParse(str(x.text)),width=r[0]?.length||0;const errors=r.flatMap((v,i)=>v.length===width?[]:[{row:i+1,columns:v.length}]);return{width,rows:r.length,valid:!errors.length,errors}},
"json-minify":x=>({text:JSON.stringify(JSON.parse(str(x.text)))}),
"json-flatten":x=>{const out=[];function visit(v,p,d){if(d>48)fail("Depth limit");if(Array.isArray(v)||object(v)){const e=Object.entries(v);if(e.length){for(const [k,w] of e)visit(w,p+"/"+k.replaceAll("~","~0").replaceAll("/","~1"),d+1);return}}out.push({path:p,value:v})}visit(x.value,"",0);return{fields:out}},
"text-stats":x=>{const t=str(x.text);return{characters:[...t].length,words:t.trim()?t.trim().split(/\s+/u).length:0,lines:t?t.split(/\r\n|\r|\n/).length:0,bytes:new TextEncoder().encode(t).length}},
"text-normalize":x=>({text:str(x.text).normalize("NFC").replace(/\r\n?/g,"\n").split("\n").map(v=>v.trimEnd()).join("\n")}),
"text-redact":x=>{let t=str(x.text),count=0;const terms=[...new Set(arr(x.terms).map(str))].sort((a,b)=>b.length-a.length);if(terms.length>100||terms.some(v=>!v))fail("Invalid terms");for(const v of terms){const a=t.split(v);count+=a.length-1;t=a.join("[REDACTED]")}return{text:t,replacements:count,scope:"exact literals only"}},
"text-lines":x=>{const a=str(x.text).split(/\r\n|\n|\r/),b=[...new Set(a)];return{text:b.join("\n"),removed:a.length-b.length}},
"markdown-links":x=>({links:[...str(x.text).matchAll(/\[([^\]\n]+)\]\(([^\s)]+)\)/g)].map(m=>({label:m[1],url:m[2]})),scope:"simple inline links only"}),
"markdown-headings":x=>{let fence=false;const headings=[];str(x.text).split(/\r?\n/).forEach((line,i)=>{if(/^\s*```/.test(line)){fence=!fence;return}if(!fence){const m=line.match(/^ {0,3}(#{1,6})\s+(.+)$/);if(m)headings.push({line:i+1,level:m[1].length,text:m[2]})}});return{headings,scope:"ATX headings, backtick fences"}},
"slugify":x=>({slug:str(x.text).normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"")}),
"url-query":x=>{const u=new URL(str(x.url));if(!["http:","https:"].includes(u.protocol))fail("HTTP(S) only");return{parameters:[...u.searchParams].map(([key,value])=>({key,value}))}},
"url-canonical":x=>{const u=new URL(str(x.url));if(!["http:","https:"].includes(u.protocol)||u.username||u.password)fail("Public HTTP(S) URL only");const removed=[];for(const k of [...u.searchParams.keys()])if(/^utm_/i.test(k)||["fbclid","gclid","msclkid"].includes(k.toLowerCase())){removed.push(k);u.searchParams.delete(k)}u.hash="";return{url:u.href,removed,scope:"tracking cleanup, not site canonical verification"}},
"link-dedup":x=>{const base=new URL(str(x.base));if(!["http:","https:"].includes(base.protocol))fail("HTTP(S) base");const out=new Set(),rejected=[];for(const v of arr(x.links)){try{const u=new URL(str(v),base);if(!["http:","https:"].includes(u.protocol)||u.username||u.password)throw Error();u.hash="";out.add(u.href)}catch{rejected.push(v)}}return{links:[...out],rejected,scope:"URL syntax only; no requests"}},
"http-header-check":x=>{if(!object(x.headers))fail("Expected headers");const h=Object.fromEntries(Object.entries(x.headers).map(([k,v])=>[k.toLowerCase(),String(v)]));return{present:["strict-transport-security","content-security-policy","x-content-type-options","referrer-policy"].filter(k=>h[k]),missing:["strict-transport-security","content-security-policy","x-content-type-options","referrer-policy"].filter(k=>!h[k]),scope:"presence only; not security certification"}},
"robots-rules":x=>{const directives=[];str(x.text).split(/\r?\n/).forEach((l,i)=>{const m=l.replace(/#.*$/,"").match(/^\s*([\w-]+)\s*:\s*(.*)$/);if(m)directives.push({line:i+1,name:m[1].toLowerCase(),value:m[2].trim()})});return{directives,scope:"directive inventory, no crawler permission decision"}},
"seo-meta-check":x=>{const title=str(x.title),description=str(x.description);return{titleLength:[...title].length,descriptionLength:[...description].length,issues:[...(!title.trim()?["Missing title"]:[]),...(!description.trim()?["Missing description"]:[]),...(title.length>70?["Title may truncate"]:[]),...(description.length>170?["Description may truncate"]:[])],scope:"heuristic, not ranking guarantee"}},
"package-inventory":x=>{if(!object(x.package))fail("Expected package");const dependencies=[];for(const group of ["dependencies","devDependencies","peerDependencies","optionalDependencies"]){const v=x.package[group]??{};if(!object(v))fail("Invalid dependency map");for(const [name,version] of Object.entries(v))dependencies.push({name,version:str(version),group})}return{dependencies,count:dependencies.length}},
"dependency-diff":x=>{if(!object(x.before)||!object(x.after))fail("Expected dependency maps");return{changes:[...new Set([...Object.keys(x.before),...Object.keys(x.after)])].filter(k=>x.before[k]!==x.after[k]).map(k=>({name:k,before:x.before[k]??null,after:x.after[k]??null}))}},
"env-inventory":x=>{const keys=[],invalid=[];str(x.text).split(/\r?\n/).forEach((l,i)=>{if(!l.trim()||/^\s*#/.test(l))return;const m=l.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);if(m)keys.push(m[1]);else invalid.push(i+1)});return{keys:[...new Set(keys)],duplicateCount:keys.length-new Set(keys).size,invalidLines:invalid,scope:"single-line assignments; values omitted"}},
"env-required":x=>{const a=new Set(arr(x.available).map(str));const missing=[...new Set(arr(x.required).map(str))].filter(k=>!a.has(k));return{valid:!missing.length,missing}},
"openapi-inventory":x=>{const d=x.document;if(!object(d)||!object(d.paths))fail("Expected OpenAPI paths");const operations=[];for(const [path,item] of Object.entries(d.paths)){if(!object(item))continue;for(const method of ["get","post","put","patch","delete","head","options","trace"])if(object(item[method]))operations.push({path,method:method.toUpperCase(),operationId:item[method].operationId??null})}return{operations,count:operations.length,scope:"inventory; not full OpenAPI validation"}},
"api-response-check":x=>{const status=num(x.status),expected=num(x.expectedStatus),required=arr(x.required).map(str);const missing=required.filter(k=>!object(x.body)||!Object.hasOwn(x.body,k));return{valid:status===expected&&!missing.length,statusMatches:status===expected,missing}},
"log-summary":x=>{const counts={error:0,warn:0,info:0,debug:0,other:0};for(const l of str(x.text).split(/\r?\n/).filter(Boolean)){const m=l.match(/\b(ERROR|WARN(?:ING)?|INFO|DEBUG)\b/i);const k=m?m[1].toLowerCase().replace("warning","warn"):"other";counts[k]++}return{counts,scope:"token heuristic; not root cause analysis"}},
"assertion-suite":x=>{const checks=arr(x.checks).map(c=>{if(!object(c)||!Object.hasOwn(c,"expected")||!Object.hasOwn(c,"actual"))fail("Missing values");return{name:str(c.name),pass:stable(c.expected)===stable(c.actual)}});return{pass:checks.length>0&&checks.every(c=>c.pass),checks,scope:"supplied observations, not independently acquired evidence"}},
"fingerprint-compare":x=>{const a=str(x.expected).toLowerCase(),b=str(x.actual).toLowerCase();if(!/^[0-9a-f]{64}$/.test(a)||!/^[0-9a-f]{64}$/.test(b))fail("Expected SHA-256 hex");return{equal:a===b,scope:"digest comparison only"}},
"price-diff":x=>{const a=num(x.beforeMinor),b=num(x.afterMinor);if(![a,b,b-a].every(Number.isSafeInteger)||a<0||b<0)fail("Nonnegative integer minor units");return{differenceMinor:b-a,percent:a?(b-a)/a*100:null}},
"catalog-check":x=>{const seen=new Set(),issues=[];arr(x.products).forEach((p,i)=>{if(!object(p))fail("Expected product objects");if(typeof p.sku!=="string"||!p.sku.trim())issues.push({row:i,issue:"missing SKU"});else if(seen.has(p.sku))issues.push({row:i,issue:"duplicate SKU"});else seen.add(p.sku);if(typeof p.title!=="string"||!p.title.trim())issues.push({row:i,issue:"missing title"});if(!Number.isSafeInteger(p.priceMinor)||p.priceMinor<0)issues.push({row:i,issue:"invalid price"})});return{valid:!issues.length,issues}},
"payment-reconcile":x=>{const i=arr(x.invoices),p=arr(x.payments),m=new Map(),seen=new Set();const amount=v=>{if(!Number.isSafeInteger(v)||v<0)fail("Invalid minor units");return v};for(const v of p){const k=str(v.invoiceId),n=(m.get(k)||0)+amount(v.amountMinor);amount(n);m.set(k,n)}const matches=i.map(v=>{const id=str(v.id);if(seen.has(id))fail("Duplicate invoice ID");seen.add(id);const expected=amount(v.amountMinor),paid=m.get(id)||0;return{id,expectedMinor:expected,paidMinor:paid,differenceMinor:paid-expected,matched:paid===expected}});return{matches,unmatchedPayments:[...m.keys()].filter(k=>!seen.has(k))}},
"agent-cost":x=>{const a=num(x.inputTokens),b=num(x.outputTokens),c=num(x.inputPerMillion),d=num(x.outputPerMillion);if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||[a,b,c,d].some(v=>v<0))fail("Invalid cost inputs");const estimatedUsd=a/1e6*c+b/1e6*d;if(!Number.isFinite(estimatedUsd))fail("Overflow");return{estimatedUsd,scope:"estimate based on supplied rates; not billed cost"}}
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
["sha256","SHA-256 Fingerprint","Evidence","Compute a UTF-8 text fingerprint.",{text:"OPERANT"}],
["csv-to-json","CSV to JSON","Data","Convert rectangular CSV to object records.",{"text":"name,score\nAna,5"}],
["json-to-csv","JSON to CSV","Data","Export scalar object records as CSV.",{"records":[{"name":"Ana","score":5}]}],
["dataset-filter","Record Filter","Data","Select records by exact field value.",{"records":[{"city":"NY"},{"city":"LA"}],"field":"city","value":"NY"}],
["dataset-project","Column Projection","Data","Keep specified columns in records.",{"records":[{"a":1,"b":2}],"fields":["a"]}],
["dataset-sort","Numeric Record Sort","Data","Sort records by a finite numeric field.",{"records":[{"v":3},{"v":1}],"field":"v"}],
["dataset-group","Group Counts","Data","Count records grouped by a field.",{"records":[{"type":"a"},{"type":"a"},{"type":"b"}],"field":"type"}],
["dataset-join","Record Inner Join","Data","Join two record sets by exact key; capped output.",{"left":[{"id":1,"a":"A"}],"right":[{"id":1,"b":"B"}],"key":"id"}],
["dataset-keys","Key Uniqueness","Data","Find duplicate or missing primary keys.",{"records":[{"id":1},{"id":1},{}],"key":"id"}],
["numeric-summary","Numeric Summary","Data","Compute count, min, max, mean and median.",{"values":[1,3,5,7]}],
["csv-width","CSV Structure Check","Data","Identify inconsistent CSV row widths.",{"text":"a,b\n1,2\n3"}],
["json-minify","JSON Minifier","Data","Parse and compact JSON.",{"text":"{ \"a\": 1 }"}],
["json-flatten","JSON Field Map","Data","Map nested JSON values to JSON Pointer paths.",{"value":{"a":{"b":1},"c":[2,3]}}],
["text-stats","Text Statistics","Documents","Count characters, words, lines and UTF-8 bytes.",{"text":"One two\nthree"}],
["text-normalize","Text Normalizer","Documents","Normalize Unicode NFC, newlines and trailing whitespace.",{"text":"A  \r\nB"}],
["text-redact","Literal Redaction","Documents","Replace supplied exact sensitive strings, not automatic PII detection.",{"text":"Ticket ABC-123","terms":["ABC-123"]}],
["text-lines","Line Deduplicator","Documents","Remove identical lines while preserving first occurrence.",{"text":"a\nb\na"}],
["markdown-links","Markdown Link Inventory","Documents","Extract simple inline Markdown links (not full Markdown parser).",{"text":"[Docs](https://example.com/docs)"}],
["markdown-headings","Markdown Outline","Documents","List ATX headings outside simple fenced code blocks.",{"text":"# Intro\n## Details"}],
["slugify","URL Slug Generator","Web","Generate an ASCII URL slug from text.",{"text":"New Product 2026"}],
["url-query","URL Query Extractor","Web","Decode URL query parameters, preserving duplicates.",{"url":"https://example.com/?a=1&a=2"}],
["url-canonical","URL Tracking Cleanup","Web","Remove known tracking parameters and URL fragments.",{"url":"https://example.com/?utm_source=x&item=2#top"}],
["link-dedup","Link Set Normalizer","Web","Resolve HTTP(S) links against a supplied base and deduplicate.",{"base":"https://example.com","links":["/a","https://example.com/a"]}],
["http-header-check","HTTP Header Assessment","Web","Assess supplied response headers, not live scans.",{"headers":{"content-type":"text/html","strict-transport-security":"max-age=31536000"}}],
["robots-rules","Robots Rule Inventory","Web","Parse groups of supplied robots.txt directives, not access authorization.",{"text":"User-agent: *\nDisallow: /private\nSitemap: https://example.com/sitemap.xml"}],
["seo-meta-check","SEO Metadata Assessment","Web","Check supplied title and description presence and lengths.",{"title":"OPERANT | Digital Operations","description":"Tools for agents and humans."}],
["package-inventory","Dependency Inventory","Engineering","Inventory dependencies in supplied package.json.",{"package":{"dependencies":{"react":"^19.0.0"},"devDependencies":{"vite":"^6.0.0"}}}],
["dependency-diff","Dependency Change Report","Engineering","Compare declared dependency versions across releases.",{"before":{"react":"18"},"after":{"react":"19","vite":"6"}}],
["env-inventory","Environment Key Inventory","Engineering","List dotenv keys without returning values.",{"text":"API_KEY=example\nPORT=3000"}],
["env-required","Environment Contract Check","Engineering","Compare required variable names with supplied available names.",{"required":["DB_URL","API_KEY"],"available":["DB_URL"]}],
["openapi-inventory","OpenAPI Operation Inventory","Engineering","List operations from a supplied parsed OpenAPI document.",{"document":{"openapi":"3.1.0","paths":{"/health":{"get":{"operationId":"health"}}}}}],
["api-response-check","API Response Contract","Engineering","Compare supplied HTTP status and required response keys.",{"status":200,"expectedStatus":200,"body":{"ok":true},"required":["ok"]}],
["log-summary","Log Severity Summary","Engineering","Count explicit severity tokens in supplied log lines.",{"text":"INFO started\nERROR failed\nWARN retry"}],
["assertion-suite","Acceptance Assertion Evaluator","Evidence","Evaluate explicit expected versus observed JSON values.",{"checks":[{"name":"status","expected":200,"actual":200}]}],
["fingerprint-compare","Fingerprint Comparison","Evidence","Compare two supplied SHA-256 digests.",{"expected":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","actual":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}],
["price-diff","Price Change Analysis","Commerce","Compute absolute and percentage change between integer minor-unit prices.",{"beforeMinor":1000,"afterMinor":1250}],
["catalog-check","Product Feed Quality","Commerce","Check required SKU, title and nonnegative minor-unit price; duplicate SKUs.",{"products":[{"sku":"A","title":"Product","priceMinor":1500}]}],
["payment-reconcile","Payment Record Matching","Business","Match supplied invoices and payments by ID and integer amount.",{"invoices":[{"id":"i1","amountMinor":1000}],"payments":[{"invoiceId":"i1","amountMinor":1000}]}],
["agent-cost","Agent Cost Calculator","Agents","Estimate input/output token cost from supplied rates.",{"inputTokens":1000,"outputTokens":500,"inputPerMillion":1,"outputPerMillion":4}]
].map(([id,name,department,description,example])=>({id,name,department,description,example,execution:"local",version:"1.0.0"}));
export async function execute(id,input){
  if(!Object.hasOwn(checks,id))fail('Unknown capability');
  if(!object(input))fail('Input must be an object');
  if(JSON.stringify(input).length>65536)fail('Input exceeds 64 KiB character limit');
  return await checks[id](input);
}
