#!/usr/bin/env node
import {Operant} from './sdk.mjs';
import {readFile} from 'node:fs/promises';
const [command,id,...rest]=process.argv.slice(2);const api=new Operant({apiKey:process.env.WORKSODA_API_KEY||process.env.PRAXIMORA_API_KEY||process.env.OPERANT_API_KEY||""});
try{let result;if(command==="discover")result=await api.discover();else if(command==="trial")result=await api.trial();else if(command==="usage")result=await api.usage();else if(command==="execute"&&id){const text=rest[0]?await readFile(rest[0],"utf8"):await readFile(0,"utf8");result=await api.execute(id,JSON.parse(text));}else if(command==="inspect"&&id)result=await api.inspect(id);else if(command==="status"&&id)result=await api.status(id);else if(command==="result"&&id)result=await api.result(id);else throw Error("Usage: node cli.mjs discover|trial|usage|execute ID [input.json]|inspect URL|status JOB|result JOB");console.log(JSON.stringify(result,null,2));}catch(e){console.error(e.message);process.exitCode=1}
