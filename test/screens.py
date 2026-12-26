import json,os
from playwright.sync_api import sync_playwright
R=os.path.dirname(os.path.abspath(__file__));APP=os.environ.get('APP',R+'/../app/App.html')
st=json.load(open(R+'/state.json'));st.update(results='',auto=False,autoAsked=False,testing=False)
have={'degree','reference','id'}
for d in st['docs']: d['have']=d['key'] in have; d['url']='https://drive.google.com/x' if d['have'] else ''
for j in st['jobs']: j['status']='todo';j['sentAt']=''
mock="""<script>window.__s=%s;window.__calls=[];window.google={script:{get run(){let ok=()=>{},bad=()=>{};const p=new Proxy({},{get(_,k){if(k==='withSuccessHandler')return f=>(ok=f,p);if(k==='withFailureHandler')return f=>(bad=f,p);return(...a)=>{__calls.push([k,a]);setTimeout(()=>{const J=i=>__s.jobs.find(j=>j.id===i),S=j=>{j.status='sent';j.sentAt='2099-01-08'};
if(k==='setAuto'){__s.auto=a[0];__s.autoAsked=true;let n=0;if(a[0])__s.jobs.forEach(j=>{if(j.auto&&j.status==='todo'){S(j);n++}});ok({state:__s,sent:n,told:5})}
else if(k==='sendApplication'){if(!a[3]&&window.__dup)return ok({duplicate:true});S(J(a[0]));ok({state:__s})}
else if(k==='setStatus'){J(a[0]).status=a[1];J(a[0]).sentAt='2099-01-08';ok(__s)}
else if(k==='uploadDoc'){const d=__s.docs.find(d=>d.key===a[0]);d.have=true;d.url='https://drive.google.com/x';ok(__s)}
else if(k==='deleteMyData')ok(true);
else if(k==='addJob')bad({message:'Error: Type the name of the firm.'});else{if(k==='setResults')__s.results=a[0];ok(__s)}},20)}}});return p}}};</script>"""%json.dumps(st).replace('</','<\\/')
html=open(APP).read().replace('<script>',mock+'<script>',1)
import glob
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1.5)
    if os.path.exists(R+'/font.css'):
        pg.route('**/fonts.googleapis.com/**',lambda r:r.fulfill(body=open(R+'/font.css').read(),content_type='text/css'))
    else: pg.route('**/fonts.googleapis.com/**',lambda r:r.abort())
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));n=[0]
    def shot(full=False):
        pg.wait_for_timeout(250);n[0]+=1;pg.screenshot(path=f'{R}/s{n[0]}.png',full_page=full)
        assert pg.evaluate('document.documentElement.scrollWidth')<=390,n[0]
    pg.set_content(html);shot()
    pg.click('text=No, I am still waiting');pg.wait_for_timeout(100);shot()
    for k in ('CV','Academic record'):
        pg.set_input_files(f'input[type=file][aria-label="{k}"]',{'name':'a.pdf','mimeType':'application/pdf','buffer':b'%PDF-1'});pg.wait_for_timeout(200)
    pg.evaluate("document.getElementById('msg').hidden=true");shot()
    pg.click('text=Yes, apply for me');pg.wait_for_timeout(200);pg.evaluate("document.getElementById('msg').hidden=true");shot()
    pg.click('text=Start this application');shot(True)
    pg.click('text=Read or change the letter');pg.click('text=Copy letter');pg.wait_for_timeout(100);assert 'copied' in pg.inner_text('#msg');assert pg.locator('.num svg').count()==1;shot()
    pg.click('text=I have applied');pg.wait_for_timeout(100)
    pg.click('text=Check and send');pg.wait_for_timeout(100);assert pg.locator('text=Send my application').is_disabled()
    shot(True);pg.locator('label:has-text("Matric")').click();pg.evaluate('window.__dup=1');pg.click('text=Send my application');pg.wait_for_timeout(100);pg.click('text=Send this one too')
    pg.click('nav >> text=Applied');shot()
    pg.click('text=My files');shot()
    pg.click('nav >> text=My jobs');pg.click('text=Add a job I found');pg.click('text=Add this job');pg.wait_for_timeout(100);assert pg.evaluate('document.activeElement.id')=='f_firm';shot(True)
    pg.set_viewport_size({'width':1280,'height':800});pg.click('nav >> text=My jobs');pg.wait_for_timeout(200);pg.screenshot(path=R+'/desktop.png')
    pg.set_viewport_size({'width':390,'height':844});pg.click('text=My files');pg.click('text=Delete my data');shot(True);pg.click('text=Yes, delete everything');pg.wait_for_timeout(100);assert 'deleted' in pg.inner_text('h1')
    print('screens',n[0],'errors',errs);b.close()
