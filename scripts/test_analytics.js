'use strict';
const fs = require('node:fs');
const path = require('node:path');
function runTests(source,app,html){
 const assert=(ok,msg)=>{if(!ok)throw Error(msg);results.push(msg)};
 const results=[];
 const simulatedId='G-7WC47VRD9W';
 function harness({saved=null,valid=true,blocked=false}={}){
   let change,storage=saved, writes=[],appends=[];
   const checkbox={checked:false,disabled:false,addEventListener:(type,fn)=>{if(type==='change')change=fn}};
   const doc={getElementById:id=>id==='analytics-opt-in'?checkbox:null,createElement:()=>({}),head:{appendChild:s=>appends.push(s)}};
   const localStore={getItem:()=>{if(blocked)throw Error('blocked');return storage},setItem:(k,v)=>{if(blocked)throw Error('blocked');storage=v;writes.push([k,v])}};
   const win={location:{href:'https://dejoski.github.io/contexo/?d=private#secret'},document:doc};
   new Function('window','document','localStorage',valid?source:source.replace(simulatedId,'__CONTEXO_GA4_ID__'))(win,doc,localStore);
   const events=()=> (win.dataLayer||[]).map(a=>Array.from(a)).filter(a=>a[0]==='event');
   return {win,checkbox,appends,writes,events,flip:b=>{checkbox.checked=b;change()}};
 }
 let h=harness();assert(h.appends.length===0&&!h.win.dataLayer,'no third-party script or queue on first load');
 h.win.contexoMetrics.track('game_start');assert(h.events().length===0,'no gameplay before opt-in');
 h.flip(true);assert(h.appends.length===1&&h.appends[0].referrerPolicy==='no-referrer','one opt-in script with no-referrer');
 assert(h.events().length===1&&h.events()[0][1]==='page_view','exactly one first opt-in pageview');
 const config=h.win.dataLayer.map(a=>Array.from(a)).find(a=>a[0]==='config');assert(config[2].send_page_view===false&&config[2].allow_google_signals===false&&config[2].allow_ad_personalization_signals===false,'disable automatic pageview and ad signals');
 assert(config[2].cookie_path==='/contexo/'&&config[2].cookie_prefix==='contexo','dedicated cookie scope');
 h.win.contexoMetrics.track('guess_completed',{word:'SECRET'});h.win.contexoMetrics.track('bogus');assert(h.events().length===2&&h.events()[1][1]==='guess_completed','allowlist ignores supplied payload and arbitrary events');
 assert(h.events().every(a=>a[2].page_location==='https://dejoski.github.io/contexo/'&&a[2].page_referrer===''&&!JSON.stringify(a[2]).includes('SECRET')&&Object.keys(a[2]).length===4),'only fixed opaque page metadata and destination');
 h.flip(false);h.win.contexoMetrics.track('puzzle_solved');assert(h.events().length===2&&h.win['ga-disable-'+simulatedId]===true,'revocation stops new events and disables destination');
 h.flip(true);assert(h.appends.length===1&&h.events().length===2,'re-opt-in no duplicate script or pageview');
 const restored=harness({saved:'yes'});assert(restored.appends.length===1&&restored.events().length===1&&restored.checkbox.checked,'persisted explicit consent reload');
 const invalid=harness({saved:'yes',valid:false});invalid.flip(true);assert(invalid.appends.length===0&&invalid.events().length===0&&invalid.checkbox.disabled,'placeholder fail-closed even with saved preference');
 const lost=harness({blocked:true});assert(lost.events().length===0,'unavailable storage default off');lost.flip(true);assert(lost.events().length===1,'storage failure does not break in-session opt-in');
 // Execute exact patched functions in isolation using stubs, preserving original function code.
 const hGuess=app.slice(app.indexOf('function handleGuess('),app.indexOf('function openShare('));
 function gameplay(state,words,rankFor,vocab){
  let input={value:'',focus(){},select(){}},events=[],ticks=[];
  const run=new Function('state','puzzle','vocab','window','$','shakeInput','toast','lookupRank','saveState','render','isRealDaily','isArchive','scoreGame','archiveScoreGame','setTimeout','openShare',hGuess+'\nreturn handleGuess;');
  const fn=run(state,{secret:'secret'},new Set(vocab),{contexoMetrics:{track:(...a)=>events.push(a)}},()=>input,()=>{},()=>{},rankFor,()=>{},()=>{},()=>false,()=>false,()=>{},()=>{},f=>ticks.push(f),()=>{});
  words.forEach(w=>{input.value=w;fn({preventDefault(){}})});
  return events;
 }
 let events=gameplay({guesses:[],won:false,gaveUp:false,scored:false},['','notword','fox','fox','cat','dog'],w=>w==='cat'?1:2,['fox','cat','dog']);
 assert(JSON.stringify(events)===JSON.stringify([['game_start'],['guess_completed'],['guess_completed'],['puzzle_solved']]),'actual accepted human guess hooks: invalid/duplicate/after-win ignored');
 events=gameplay({guesses:[{w:'hint',hint:true}],won:false,gaveUp:false,scored:false},['fox'],()=>2,['fox']);
 assert(events.map(x=>x[0]).join(',')==='game_start,guess_completed','hint before first accepted human guess still counts start');
 events=gameplay({guesses:[{w:'old'}],won:false,gaveUp:false,scored:false},['fox'],()=>2,['fox']);
 assert(events.map(x=>x[0]).join(',')==='guess_completed','resumed game does not emit duplicate start');
 assert(html.indexOf('src="analytics.js"')<html.indexOf('src="app.js"')&&html.includes('id="analytics-opt-in" type="checkbox"')&&!html.includes('id="analytics-opt-in" type="checkbox" checked'),'HTML optional checkbox and adapter precedes app');
 return results;
}
const get = name => fs.readFileSync(path.join(__dirname,'..','site',name),'utf8');
const passed=runTests(get('analytics.js'),get('app.js'),get('index.html'));
for(const check of passed) console.log('PASS '+check);
console.log(passed.length+' checks passed; no browser or network requests.');
