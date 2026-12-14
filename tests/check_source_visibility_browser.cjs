/* Optional browser regression for explanation-only public surfaces. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.argv[3]||'playwright');

async function checkPublicText(page) {
  assert.equal(await page.locator('.node-code, .code-name').count(),0,'Legacy standalone code-name display stays removed');
  const surface=await page.evaluate(()=>[
    document.body.innerText,
    ...[...document.querySelectorAll('[title], [aria-label]')].map(node=>[node.title,node.getAttribute('aria-label')].join(' '))
  ].join('\n'));
  for(const privateText of ['def check(shipped):','return "manual_review"','return "cancelled"']) {
    assert(!surface.includes(privateText),'Source text must not appear in visible text, tooltips or accessible labels: '+privateText);
  }
  const data=await page.locator('#s2s-data').textContent();
  assert(!data.includes('anchorText'));
  assert(!data.includes('def check(shipped):'),'Private anchors cannot remain in the embedded payload');
}

async function checkInspector(page, language, width) {
  await page.locator('.node[data-id="node-main"]').click();
  // AC 1: Primary source location bar is visible immediately (without expanding <details>)
  const locBar=page.locator('#panel .node-source-location');
  assert.equal(await locBar.count(),1,'Implementation node exposes one primary source location bar outside collapsed details');
  assert.equal(await locBar.getAttribute('data-status'),'passed');
  const locText=await locBar.innerText();
  assert(locText.includes('example.py'),'Primary location bar displays file path');
  assert(locText.includes('check'),'Primary location bar displays verified symbol');
  assert(locText.includes('L1–L4'),'Primary location bar displays line range');
  assert(locText.includes(language==='ko'?'위치 일치':'Location matches'),'Primary location bar preserves localized status');
  await locBar.locator('.node-location-copy-path').click();
  assert.equal(await page.evaluate(()=>window.copiedLocation),'example.py:1-4','Primary path copy copies file:start-end');
  await locBar.locator('.node-location-copy-symbol').click();
  assert.equal(await page.evaluate(()=>window.copiedLocation),'example.py:1-4 · check','Copy with symbol copies file:start-end · symbol');

  // Keyboard activation parity on copy actions
  await page.evaluate(()=>{window.copiedLocation='';});
  await locBar.locator('.node-location-copy-path').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>window.copiedLocation),'example.py:1-4','Keyboard Enter triggers path copy');
  await locBar.locator('.node-location-copy-symbol').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>window.copiedLocation),'example.py:1-4 · check','Keyboard Enter triggers copy with symbol');

  // Mobile 44px touch-target contract check
  if(width<=900) {
    const buttons=locBar.locator('.node-location-actions button');
    const count=await buttons.count();
    assert(count>=2,'Mobile location bar renders both copy actions on verified nodes');
    for(let i=0;i<count;i++) {
      const box=await buttons.nth(i).boundingBox();
      assert(box&&box.height>=44,`Mobile location action button height (${box?.height}) must be >= 44px`);
    }
  }

  // Collapsible evidence section remains functional and backward-compatible
  await page.locator('#panel .node-reference:has(> .evidence-item) > summary').click();
  const evidence=page.locator('#panel .evidence-item').first();
  assert((await evidence.innerText()).includes('example.py'));
  assert((await evidence.innerText()).includes('1–4'),'Evidence retains the reviewed line range');
  await evidence.locator('button').click();
  assert.equal(await page.evaluate(()=>window.copiedLocation),'example.py:1-4','Copy action only copies the source location');

  // Mobile/desktop horizontal overflow guard with location bar open
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2);
  assert.equal(overflow,false,'Inspector location bar causes no horizontal overflow');

  // AC 3: Context-only node must never display a source location bar
  const caller=page.locator('.node[data-id="node-caller"]');
  if(await caller.count()) {
    await caller.click();
    assert.equal(await page.locator('#panel .node-source-location').count(),0,'Context-only node omits source location bar');
  }
  await checkPublicText(page);
}

async function checkFailedLocation(page, language) {
  await page.locator('.node[data-id="node-main"]').click();
  const locBar=page.locator('#panel .node-source-location');
  assert.equal(await locBar.count(),1,'Failed code evidence still renders a location bar with failure status even when documentation evidence passed');
  assert.equal(await locBar.getAttribute('data-status'),'failed');
  assert(await locBar.evaluate(el=>el.classList.contains('is-failed')));
  const locText=await locBar.innerText();
  assert(locText.includes('example.py'),'Failed location bar retains code file path');
  assert(locText.includes('L1–L4'),'Failed location bar retains code line range');
  assert(locText.includes(language==='ko'?'위치 미확인':'Location unverified'),'Failed location bar surfaces failure badge');
  assert(!locText.includes('CONTRIBUTING.md'),'Passed documentation evidence must never mask failed code evidence');
  assert(!locText.includes('Cancellation convention'),'Passed documentation symbol must not appear as source implementation location');
  // AC 2: Symbol must NOT be displayed as confirmed and Copy with symbol must be withheld
  assert.equal(await locBar.locator('.node-location-symbol').count(),0,'Failed verification withholds confirmed symbol display');
  assert.equal(await locBar.locator('.node-location-copy-symbol').count(),0,'Failed verification withholds copy-with-symbol button');
  await locBar.locator('.node-location-copy-path').click();
  assert.equal(await page.evaluate(()=>window.copiedLocation),'example.py:1-4','Path copy still works for manual inspection');
  // Documentation evidence remains accessible inside collapsible details
  await page.locator('#panel .node-reference:has(> .evidence-item) > summary').click();
  assert((await page.locator('#panel .node-reference:has(> .evidence-item)').innerText()).includes('CONTRIBUTING.md'),
    'Documentation evidence remains available in detailed evidence list');

  // Documentation-only node must NOT render a source implementation location card
  await page.locator('.node[data-id="node-doc-only"]').click();
  assert.equal(await page.locator('#panel .node-source-location').count(),0,'Documentation-only node omits source implementation location card');
  await page.locator('#panel .node-reference:has(> .evidence-item) > summary').click();
  assert((await page.locator('#panel .node-reference:has(> .evidence-item)').innerText()).includes('CONTRIBUTING.md'),
    'Documentation-only node still exposes its documentation evidence inside collapsed details');
  await checkPublicText(page);
}

async function checkNoSymbolLocation(page, language) {
  await page.locator('.node[data-id="node-main"]').click();
  const locBar=page.locator('#panel .node-source-location');
  assert.equal(await locBar.count(),1,'Passed code evidence without symbolOrKey still displays file and line range');
  assert.equal(await locBar.getAttribute('data-status'),'passed');
  const locText=await locBar.innerText();
  assert(locText.includes('example.py'),'Shows file path');
  assert(locText.includes('L1–L4'),'Shows line range');
  assert(locText.includes(language==='ko'?'위치 일치':'Location matches'),'Shows verified status');
  assert(!locText.includes('CancellationService.check'),'Must never borrow node.codeName when evidence.symbolOrKey is absent');
  assert.equal(await locBar.locator('.node-location-symbol').count(),0,'No symbol span rendered when evidence.symbolOrKey is blank');
  assert.equal(await locBar.locator('.node-location-copy-symbol').count(),0,'Copy-with-symbol button hidden when evidence.symbolOrKey is blank');
  await locBar.locator('.node-location-copy-path').click();
  assert.equal(await page.evaluate(()=>window.copiedLocation),'example.py:1-4','Path copy copies only file:start-end');

  // Single-line formatting (L1 instead of L1–L1) + suppressing redundant symbol === file
  await page.locator('.node[data-id="node-single-line"]').click();
  const singleBar=page.locator('#panel .node-source-location');
  assert.equal(await singleBar.count(),1,'Single-line node renders location bar');
  assert.equal(await singleBar.locator('.node-location-lines').innerText(),'L1','Single-line range formats as L1 without duplicating end line');
  assert.equal(await singleBar.locator('.node-location-symbol').count(),0,'Symbol identical to file path is not duplicated');
  assert.equal(await singleBar.locator('.node-location-copy-symbol').count(),0,'Copy-with-symbol is omitted when symbol duplicates file path');

  // Mixed passed + failed sibling code evidence exposes unverified sibling count
  await page.locator('.node[data-id="node-mixed-code"]').click();
  const mixedBar=page.locator('#panel .node-source-location');
  assert.equal(await mixedBar.count(),1,'Mixed code node renders primary verified location bar');
  assert.equal(await mixedBar.getAttribute('data-status'),'passed');
  const more=mixedBar.locator('.node-location-more.has-failed');
  assert.equal(await more.count(),1,'Sibling failed evidence applies warning modifier to extra-evidence indicator');
  const moreText=await more.innerText();
  assert.equal(moreText,language==='ko'?'외 1건 · 미확인 1':'+1 more · 1 unverified','Exposes localized unverified sibling count');
  await checkPublicText(page);
}

(async()=>{
  const root=path.resolve(process.argv[2]);
  const browser=await chromium.launch({headless:true,...(process.env.S2S_CHROMIUM_EXECUTABLE?{executablePath:process.env.S2S_CHROMIUM_EXECUTABLE}:{})});
  let checks=0;
  try {
    for(const language of ['ko','en'])for(const width of [1440,390])for(const theme of ['light','dark']) {
      const context=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce'});
      await context.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedLocation=text;}}}));
      const page=await context.newPage(),errors=[],network=[];
      page.on('pageerror',error=>errors.push(error.message));
      page.on('request',request=>{if(/^https?:/.test(request.url()))network.push(request.url());});
      const open=async name=>{
        await page.goto(pathToFileURL(path.join(root,language,name+'.html')).href);
        await page.waitForSelector('html[data-ready=true]');
        if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('#theme-toggle').click();
        await checkPublicText(page);
      };
      await open('project');
      await page.locator('#entry-palette-open').click();
      await page.locator('#entry-palette-input').fill('CancellationService.check');
      assert.equal(await page.locator('#entry-palette-results button').count(),1,'An implementation identifier remains useful for locating its plain-language component');
      await checkPublicText(page);
      await page.locator('#entry-palette-results button').click();
      await page.waitForFunction(()=>!document.querySelector('.camera-moving'));
      await checkInspector(page, language, width);
      await open('behavior');
      await checkInspector(page, language, width);
      await open('behavior-failed-location');
      await checkFailedLocation(page, language);
      await open('behavior-no-symbol');
      await checkNoSymbolLocation(page, language);
      await open('logic');
      await page.locator('.authored-evidence > summary').click();
      await page.locator('.rule-evidence > summary').first().click();
      assert((await page.locator('.rule-locations').first().innerText()).includes('example.py'));
      await checkPublicText(page);
      assert.deepEqual(errors,[]);
      assert.deepEqual(network,[]);
      await context.close();
      checks++;
    }
    for(const language of ['ko','en']) {
      const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
      const page=await context.newPage();
      await page.goto(pathToFileURL(path.join(root,language,'logic.html')).href);
      await page.locator('.authored-evidence > summary').click();
      await page.locator('.rule-evidence > summary').first().click();
      assert((await page.locator('.rule-locations').first().innerText()).includes('example.py'));
      await checkPublicText(page);
      await context.close();
      checks++;
    }
    console.log(`${checks} source-visibility browser scenarios passed: search, atlas/behavior inspectors, rule evidence, location copying, tooltips and static lessons.`);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
