// all turns of a hole file through a model, one cached prompt. node ev.mjs model.gguf texts.json out.json
import {getLlama, LlamaCompletion} from 'node-llama-cpp'; import fs from 'fs'; import {PROMPT, SCHEMA, wrap} from './prompt.mjs';
const [,, file, inp, outp, thr] = process.argv; const rows = JSON.parse(fs.readFileSync(inp));
const llama = await getLlama({gpu:false, build:'never', logLevel:'error', maxThreads:4}); let t0 = Date.now();
const model = await llama.loadModel({modelPath:file}); const load = Date.now()-t0;
const ctx = await model.createContext({contextSize:3072, threads:Number(thr||4)}); const seq = ctx.getSequence();
const MARK='@@TEXT@@', [pre] = wrap(file, PROMPT, MARK).split(MARK), ptoks = model.tokenize(pre, true), st = `/tmp/lm/state-${process.pid}.bin`;
t0 = Date.now(); await seq.evaluateWithoutGeneratingNewTokens(ptoks); const prime = Date.now()-t0; await seq.saveStateToFile(st);
const c = new LlamaCompletion({contextSequence:seq}), grammar = await llama.createGrammarForJsonSchema(SCHEMA), out = [];
for (const text of rows) { await seq.loadStateFromFile(st, {acceptRisk:true}); const t = Date.now(); let r;
  const all = model.tokenize(wrap(file, PROMPT, text), true);
  try { r = await c.generateCompletion(all, {grammar, temperature:0, maxTokens:900}); } catch (e) { r = 'ERR ' + e.message; }
  let j = null; try { j = JSON.parse(r); } catch {} out.push({text, ms:Date.now()-t, gen:model.tokenize(String(r)).length, out:j, ...(j?{}:{raw:String(r).slice(0,300)})}); }
const ms = out.map(o=>o.ms).sort((a,b)=>a-b);
fs.writeFileSync(outp, JSON.stringify({file, load, prime, promptTokens:ptoks.length, rss:process.memoryUsage().rss, medianMs:ms[ms.length>>1], p90:ms[Math.floor(ms.length*.9)], rows:out}, null, 1)); fs.unlinkSync(st); console.log(file, 'load', load, 'prime', prime, 'tok', ptoks.length, 'median', ms[ms.length>>1], 'p90', ms[Math.floor(ms.length*.9)], 'bad', out.filter(o=>!o.out).length, 'rss', process.memoryUsage().rss/1e6|0); process.exit(0);
