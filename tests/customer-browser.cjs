const {chromium}=require('playwright');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname, '..');
const server=http.createServer((req,res)=>{
 let file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if (!file.startsWith(root+'/')) {res.writeHead(403).end();return;}
 const ext=path.extname(file);
 const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'}[ext]||'application/octet-stream';
 fs.readFile(file,(e,b)=>{if(e)res.writeHead(404).end(); else res.writeHead(200,{'Content-Type':mime}).end(b)});
});
const customers=[
 {id:'sample',name:'Demo Customer Long Name Test',phone:'0000000000',address:'A long fictional address for responsive wrapping',tag:'vip',createdAt:'2026-12-01',lastPaymentDate:'2026-12-02',totalAdded:3500,totalPaid:2000,totalDue:1500},
 {id:'legacy',name:'Legacy Customer',phone:12345,address:'Sample',tag:'regular',totalAdded:'100',totalPaid:'50',totalDue:'50'}
];
const ledger=[
 {id:'a',type:'credit',amount:2000,customerId:'sample',note:'Cleared old bill',createdAt:'2026-12-01T12:00:00Z',voucherNumber:'OLD-A'},
 {id:'b',type:'payment',amount:2000,customerId:'sample',note:'Cleared old payment',createdAt:'2026-12-02T12:00:00Z',voucherNumber:'OLD-B'},
 {id:'c',type:'credit',amount:1500,customerId:'sample',note:'Current bill',createdAt:'2026-12-03T12:00:00Z',voucherNumber:'NEW-C'}
];
const firestore=`
const customers=${JSON.stringify(customers)}, ledger=${JSON.stringify(ledger)};
const snap=(items)=>({forEach:callback=>items.forEach(x=>callback({id:x.id,data:()=>({...x})}))});
export const collection=(db,name)=>({name}); export const doc=(db,name,id)=>({name,id});
export const query=(ref)=>ref; export const where=()=>null; export const orderBy=()=>null; export const limit=()=>null;
export const getDocs=async ref=>snap(ref.name==='customers'?customers:ref.name==='ledger'?ledger:[]);
export const getDoc=async ref=>({exists:()=>true,data:()=>ref.name==='customers'?customers.find(x=>x.id===ref.id):{}});
export const addDoc=async()=>{throw Error('Test database is read-only')};
export const updateDoc=addDoc, deleteDoc=addDoc, setDoc=addDoc; export const serverTimestamp=()=>new Date();
`;
(async()=>{
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({args:['--no-sandbox'], ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath:process.env.CHROMIUM_EXECUTABLE} : {})});
try{
 for (const width of [320,390,1366]){
  const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block'});
  await ctx.addInitScript(() => {
    window.addEventListener('unhandledrejection', event => {
      const reason = event.reason;
      console.error('UNHANDLED REJECTION', JSON.stringify({
        type: reason?.type, message: reason?.message, stack: reason?.stack,
        tag: reason?.target?.tagName,
        source: String(reason?.target?.getAttribute?.('src') ?? '').slice(0, 100)
      }));
    });
  });
  await ctx.route('**/*',async r=>{
    const url=r.request().url();
    if(url.endsWith('/js/firebase.js'))return r.fulfill({contentType:'text/javascript',body:'export const auth={},db={};'});
    if(url.includes('firebase-auth.js'))return r.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:"export function onAuthStateChanged(auth,callback){Promise.resolve().then(()=>callback({uid:'mock'}))};export async function signOut(){}"});
    if(url.includes('firebase-firestore.js'))return r.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:firestore});
    if(url.startsWith(base))return r.continue();
    return r.abort();
  });
  const page=await ctx.newPage(); const errors=[]; page.on('console',m=>{if(m.text().startsWith('UNHANDLED REJECTION'))console.error(m.text());}); page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE ERROR:',e.message);});
  await page.goto(base+'/index.html',{waitUntil:'domcontentloaded'});
  const keys=['dashboard','customers','reports','add','collect','settings','logout'];
  const nav=page.locator('.khata-nav');
  async function checkNavigation(active) {
    assert.deepEqual(await nav.locator('.nav-item').evaluateAll(items=>items.map(x=>x.dataset.navKey)),keys);
    assert.equal(await nav.isVisible(),width<768);
    assert.equal(await nav.locator('[aria-current="page"]').count(),active?1:0);
    if(active) assert.equal(await nav.locator('[aria-current="page"]').getAttribute('data-nav-key'),active);
    if(width<768){
      const geometry=await nav.evaluate(el=>{
        const rect=el.getBoundingClientRect();
        const center=el.querySelector('[data-nav-key="add"]').getBoundingClientRect();
        return {fixed:getComputedStyle(el).position==='fixed',bottom:rect.bottom<=innerHeight+1,
          centered:Math.abs((center.left+center.right)/2-innerWidth/2)<1,
          fits:[...el.children].every(x=>x.getBoundingClientRect().left>=-1 &&
            x.getBoundingClientRect().right<=innerWidth+1 && x.scrollWidth<=x.clientWidth+1)};
      });
      assert.deepEqual(geometry,{fixed:true,bottom:true,centered:true,fits:true});
    }
  }
  await checkNavigation('dashboard');
  assert.equal(await page.locator('.quick-access').isVisible(),width>=768);

  await page.locator('#sidebarLogo').evaluate(image=>image.decode());
  await page.locator('#menuToggle[data-menu-ready="true"]').waitFor({state:'attached'});
  await page.locator('#sidebar').waitFor({state: width >= 768 ? 'visible' : 'hidden'});
  if(width < 768){
    await page.locator('#menuToggle').click();
    assert.equal(await page.locator('#menuToggle').getAttribute('aria-expanded'),'true');
    await page.locator('#sidebar').waitFor({state:'visible'});
    await page.locator('#menuCloseBtn').click();
    assert.equal(await page.locator('#menuToggle').getAttribute('aria-expanded'),'false');
    await page.locator('#menuToggle').click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#menuToggle').getAttribute('aria-expanded'),'false');
  } else assert.equal(await page.locator('#sidebar').isVisible(),true);
  if(width<768){
    // Navigate via visible tabs, not direct page loads, and preserve order across all pages.
    for(const [key,file] of [['customers','customers.html'],['reports','reports.html'],
      ['collect','collect-payment.html'],['settings','settings.html'],['dashboard','index.html']]){
      await nav.locator('[data-nav-key="'+key+'"]').click();
      await page.waitForURL(base+'/'+file);
      await checkNavigation(key);
    }
    await nav.locator('[data-nav-key="add"]').click();
    await page.locator('#customerSheet.open').waitFor();
    assert.equal(new URL(page.url()).pathname,'/customers.html');
    await checkNavigation('customers');
    await page.locator('.sheet-overlay').click({position:{x:5,y:5}});
    for(const file of ['bulk-reminder','expenses','group-khata','loyalty-points','profit-loss']){
      await page.goto(base+'/'+file+'.html',{waitUntil:'domcontentloaded'});
      await checkNavigation('');
    }
    console.log('PASS: '+width+'px stable nav, centered add, quick access hidden, tab navigation');
  }
  await page.goto(base+'/customers.html',{waitUntil:'domcontentloaded'});
  await page.locator('.customer-card').first().waitFor();
  assert.equal(await page.locator('.customer-card').count(),2);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'list overflow '+width);
  await page.locator('.customer-card').first().click();
  await page.locator('#customerActions[aria-busy="false"]').waitFor();
  await checkNavigation('customers');
  assert.equal(await page.locator('#custTag').textContent(),'VIP');
  assert.equal(await page.locator('.transaction-item').count(),3);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'detail overflow '+width);
  assert.equal(await page.locator('#transactionList').evaluate(e=>getComputedStyle(e).maxHeight),'none');
  await page.locator('#invoiceBtn').click();
  assert.equal(await page.locator('#invoiceBody').getByText('Current bill').count(),1);
  assert.equal(await page.locator('#invoiceBody').getByText('Cleared old bill').count(),0);
  assert.match(await page.locator('#invoiceTotals').textContent(),/1,500/);
  assert.equal(await page.locator('#invoiceQr').isVisible(),true);
  assert.match(await page.locator('#invoicePayBtn').getAttribute('href'),/[?&]am=1500\.00(?:&|$)/);
  if(width===390){
    const downloading=page.waitForEvent('download',{timeout:30000});
    await page.locator('#invoiceDownloadBtn').click();
    const download=await downloading;
    const pdf=fs.readFileSync(await download.path());
    assert.equal(pdf.subarray(0,4).toString(),'%PDF');
    assert.ok(pdf.length>10000,'invoice must contain rendered content');
    assert.equal(await page.locator('#invoiceSheet .invoice-head img').evaluate(img=>img.complete&&img.naturalWidth>0&&img.src.startsWith('data:image/')),true);
    console.log('PASS: invoice PDF downloads with embedded logo and dynamic QR');
  }
  await page.locator('#invoiceCloseBtn').click();
  await page.locator('#billScope').selectOption('all');
  await page.locator('#invoiceBtn').click();
  assert.equal(await page.locator('#invoiceBody').getByText('Cleared old bill').count(),1);
  assert.equal(await page.locator('#invoiceBody').getByText('Cleared old payment').count(),1);
  if(width===390){
    await page.locator('#invoiceCloseBtn').click();
    await page.locator('#billScope').selectOption('current');
    const opening=page.waitForEvent('popup');
    await page.locator('#pdfBtn').click();
    const statement=await opening;
    await statement.locator('img[alt="OK Mart logo"]').waitFor({state:'visible'});
    assert.equal(await statement.getByText('Cleared old bill').count(),0);
    assert.equal(await statement.getByText('Current bill').count(),1);
    assert.equal(await statement.locator('img[alt="Payment QR"]').count(),1);
    await statement.close();
    console.log('PASS: printable statement contains local logo, current balance QR and only current bill');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: '+width+'px customer list, details, full ledger, current/all invoice');
  await ctx.close();
 }
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
