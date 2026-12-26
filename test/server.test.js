const fs=require('fs'),vm=require('vm'),assert=require('assert');
const props={},files=[],mail=[];let grid=[],trig=[];let me='thandi.example@gmail.com',threads={},alerts=[],n=0,failSend=false;
const blob=(d,t,nm)=>({d,t,nm,getAs(x){return blob(d,x,nm)},setName(z){this.nm=z;return this}});
const file=b=>({makeCopy(n){files.push(file(blob('c','application/pdf',n)))},nm:b.nm,b,getUrl:()=>'https://drive.google.com/x',getBlob:()=>blob(b.d,b.t,b.nm),setName(z){this.nm=z},moveTo(){}});
const folder={getId:()=>'F',getFilesByName(q){const l=files.filter(f=>f.nm===q);return{hasNext:()=>l.length>0,next:()=>l.shift()}},createFile(b){const f=file(b);files.push(f);return f}};
const shared={getFilesByName:q=>{let l=/CV|record/.test(q)?[file(blob('s','p',q))]:[];return{hasNext:()=>l.length>0,next:()=>l.shift()}}};let page={c:403,h:''};
const range=(r,c,h=1,w=1)=>({setNumberFormat(){return this},setValues(v){v.forEach((row,i)=>{grid[r-1+i]=grid[r-1+i]||[];row.forEach((x,k)=>{assert(!/^=/.test(x));grid[r-1+i][c-1+k]=x})});return this},setValue(x){grid[r-1][c-1]=x;return this},getValues(){return Array.from({length:h},(_,i)=>grid[r-1+i].slice(c-1,c-1+w))}});
const sh={setName(){return this},getMaxRows:()=>1000,getRange:range,setFrozenRows(){},getLastRow:()=>grid.length,getDataRange:()=>range(1,1,grid.length,21),insertRowAfter(){}};
const ctx={console:{log(){},warn(){}},Date,UrlFetchApp:{fetch:()=>({getResponseCode:()=>page.c,getContentText:()=>page.h})},
Session:{getEffectiveUser:()=>({getEmail:()=>me})},
PropertiesService:{getUserProperties:()=>({getProperty:k=>props[k]||null,setProperty:(k,v)=>props[k]=v})},
DriveApp:{createFolder:()=>folder,getFolderById:i=>i==='SHARED'?shared:folder,getFileById:()=>({moveTo(){}})},
SpreadsheetApp:{create:()=>({getSheets:()=>[sh],getId:()=>'S'}),openById:()=>({getSheetByName:()=>sh}),flush(){}},
ScriptApp:{getProjectTriggers:()=>trig,deleteTrigger(){},newTrigger:f=>({timeBased(){return this},everyDays(){return this},atHour(){return this},create(){trig.push({getHandlerFunction:()=>f})}}),getService:()=>({getUrl:()=>'https://script.google.com/app'})},
Utilities:{getUuid:()=>'id'+(++n),formatDate:(d,z,f)=>f==='yyyy-MM-dd'?new Date(+d+72e5).toISOString().slice(0,10):'26 December 2026',newBlob:blob,base64Decode:x=>x},
LockService:{getUserLock:()=>({waitLock(){},releaseLock(){}})},
GmailApp:{createDraft:(to,s,b,o)=>({send(){if(failSend)throw new Error('quota');mail.push({to,s,b,o});const id='T'+mail.length;threads[id]=['Thandi <'+me+'>'];return{getThread:()=>({getId:()=>id})}}}),sendEmail:(to,s,b,o)=>{if(o)assert(o.attachments.length<=10);mail.push({to,s,b})},
 search:()=>alerts.map(h=>({getMessages:()=>[{getDate:()=>new Date(),getBody:()=>h}]})),getThreadById:id=>({getMessages:()=>threads[id].map(f=>({getFrom:()=>f}))})}};
vm.createContext(ctx);for(const f of['Code.gs','Jobs.example.gs','Profile.example.gs'])vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../app',f),'utf8'),ctx);
me='someone@gmail.com';assert.equal(ctx.start().wrongAccount,me);assert.equal(files.length+grid.length,0);
me='developer.example@gmail.com';ctx.start();ctx.setResults('waiting');ctx.uploadDoc('cv','x','application/pdf');{const z=ctx.getState().jobs.find(j=>/^Harb/.test(j.firm));ctx.sendApplication(z.id,z.letter,['cv']);assert(mail.length===2&&mail.every(m=>m.to===me));}
for(const k in props)delete props[k];files.length=0;grid=[];trig=[];mail.length=0;me='thandi.example@gmail.com';
vm.runInContext("PROFILE.docsFolderId='SHARED'",ctx);ctx.start();assert.equal(files.length,2);ctx.start();assert.equal(files.length,2);assert.equal(trig.length,1);files.length=0;vm.runInContext("PROFILE.docsFolderId=''",ctx);
let s=ctx.getState();assert.equal(s.jobs.length,7);
const by=f=>ctx.getState().jobs.find(j=>j.firm.startsWith(f));
let c=by('Harbour');assert.throws(()=>ctx.sendApplication(c.id,c.letter,['cv']),/results/);
ctx.setResults('waiting');c=by('Harbour');assert(/waiting for my final results/.test(c.letter));
assert.throws(()=>ctx.sendApplication(c.id,c.letter,['cv']),/not been uploaded/);
assert.throws(()=>ctx.uploadDoc('cv','x','image/png'),/PDF/);
for(const k of['cv','record','id','reference'])ctx.uploadDoc(k,'x','application/pdf');ctx.uploadDoc('cv','y','application/pdf');
assert.equal(files.filter(f=>/^Thandi.*CV/.test(f.nm)).length,1);
failSend=true;assert.throws(()=>ctx.sendApplication(c.id,c.letter,['cv']),/quota/);assert.equal(by('Harbour').status,'todo');failSend=false;
ctx.sendApplication(c.id,c.letter,['cv']);assert.equal(by('Harbour').status,'sent');assert.equal(mail[0].o.attachments.length,2);assert(/^Applied: Harbour/.test(mail[1].s)&&mail[1].to===me);
assert.throws(()=>ctx.sendApplication(c.id,c.letter,['cv']),/already/);assert.throws(()=>ctx.setStatus(c.id,'todo'),/already/);
ctx.addJob({firm:'=HACK()',to:'careers@harbour.example.com'});let h=ctx.getState().jobs.at(-1);assert(ctx.sendApplication(h.id,h.letter,['cv']).duplicate);
assert.throws(()=>ctx.addJob({firm:'a',link:'javascript:1'}),/link/);
alerts=[`<a href="https://pnet.co.za/1?a=1&amp;b=2"><b>Candidate Attorney</b></a><br>Smith Inc<br>Pretoria <a href="https://pnet.co.za/2">Candidate Attorney</a> Jones Inc <a href="https://x/3">Senior Attorney 5 years</a> <a href="https://x/4">BCom Graduate</a> Bank<a href="https://www.google.com/url?rct=j&url=https%3A%2F%2Ffirm.co.za%2Fp&ct=1">LLB vacancy</a> <a href="https://x/5">Chef</a><a href="https://x/u">Unsubscribe</a>`];
threads.T1.push('HR <hr@harbour.example.com>');let b4=ctx.getState().jobs.length;ctx.daily();
let a=ctx.getState().jobs.slice(b4);console.log(a.map(j=>[j.role,j.note,j.link]));assert.equal(a.length,4);assert.equal(by('Harbour').status,'replied');
console.log(mail.at(-1).b);ctx.daily();assert.equal(ctx.getState().jobs.length,b4+4);
let m0=mail.length;ctx.daily();assert(!mail.slice(m0).some(m=>m.o));let r=ctx.setAuto(true);assert.equal(r.sent,1);const T=mail.filter(m=>/^Apply for these/.test(m.s));assert.equal(T.length,Math.ceil(r.told/10));assert(r.told>=9&&T.every(m=>m.to===me));console.log(r.told,'\n'+T[0].b.slice(0,1500));assert.equal(by('Stone').status,'sent');for(const f of['Birch'])assert.equal(by(f).status,'todo');m0=mail.length;ctx.addJob({firm:'New Firm',to:'a@new.co.za'});ctx.daily();ctx.daily();assert.equal(mail.slice(m0).filter(m=>m.o).length,1);assert(!mail.slice(m0).some(m=>/^Apply for these/.test(m.s)));alerts.push('<a href="https://z.co.za/9">Legal Intern</a> Zed Inc');ctx.daily();ctx.daily();assert.equal(mail.slice(m0).filter(m=>/^Apply for these/.test(m.s)).length,1);console.log(mail.find(m=>/Applied: New/.test(m.s)).b.slice(0,260));

page={c:200,h:'<a href="https://lawtutorsa.co.za/job/candidate-attorney-one/">x</a><a href="https://lawtutorsa.co.za/job/candidate-attorney-new-firm/">y</a><a href="https://lawtutorsa.co.za/job/candidate-attorney-new-firm/">y</a><a href="https://lawtutorsa.co.za/job/legal-secretary/">'};ctx.addJob({firm:'Known',link:'https://lawtutorsa.co.za/job/candidate-attorney-one/'});let q=ctx.getState().jobs.length;ctx.daily();ctx.daily();assert.equal(ctx.getState().jobs.length,q+1);console.log(ctx.getState().jobs.at(-1).role);
fs.writeFileSync(require('path').join(__dirname,'state.json'),JSON.stringify((()=>{const z=ctx.getState();z.jobs=z.jobs.slice(0,7);z.today='2099-01-08';return z})()));console.log('OK');
