import { launch, BASE, OUT } from './lib.mjs'
const b = await launch()
const p = await b.newPage(); await p.setViewport({ width: 408, height: 880 })
const base = BASE, wait = ms => new Promise(r => setTimeout(r, ms)), path = () => new URL(p.url()).pathname
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m) } }
const click = async t => { const h = await p.evaluateHandle(t => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === t), t); await h.click(); await wait(150) }
await p.goto(base + '/fridge/add', { waitUntil: 'networkidle0' }); await click('사진으로 등록')
ok(path() === '/fridge/add/photo', 'tab -> photo'); await p.screenshot({ path: OUT + '/ph.png' })
ok(await p.$('nav[aria-label="하단 탭"]') === null, 'no tab bar')
ok((await p.$$eval('button[aria-pressed=true]', l => l.map(e => e.textContent.trim()))).join() === '사진으로 등록', 'photo tab selected')
// P-05: 사진 체험 — 촬영은 카메라 입력(capture), 앨범은 파일 선택. 결과는 샘플 3개이고 고른 것만 추가된다.
ok(await p.$eval('input[aria-label="사진 촬영"]', e => e.getAttribute('capture')) === 'environment', 'camera input uses capture')
const sample = new URL('../public/sample/ingredients-photo.svg', import.meta.url).pathname
const [chooser] = await Promise.all([p.waitForFileChooser(), click('앨범에서 선택하기')])
await chooser.accept([sample]); await wait(200)
ok((await p.evaluate(() => document.body.innerText)).includes('식재료를 알아보는 중이에요'), 'analyzing shown')
await wait(1800); let t = await p.evaluate(() => document.body.innerText)
ok(['식재료 3개를 찾았어요', '체험용 샘플 결과', '양배추', '토마토', '양송이버섯', '3개 추가하기'].every(x => t.includes(x)), 'result shown')
await p.screenshot({ path: OUT + '/ph-result.png' })
const boxes = await p.$$('[role=checkbox]'); await boxes[2].click(); await wait(100)
ok((await p.$$eval('[role=checkbox]', l => l.map(e => e.getAttribute('aria-checked')))).join() === 'true,true,false', 'uncheck mushroom')
await click('2개 추가하기'); await wait(200); ok(path() === '/fridge', 'added -> list ' + path())
t = await p.evaluate(() => document.body.innerText)
ok((await p.$$eval('main ul li', l => l.slice(0, 2).map(e => e.innerText.split('\n')[1]))).join() === '양배추,토마토', 'added in result order')
ok(t.includes('2개를 냉장고에 추가했어요') && t.includes('전체 14') && t.includes('양배추') && !t.includes('양송이버섯'), 'saved picked only')
// 샘플 사진 버튼(PC 체험용)과 다시 고르기
await p.goto(base + '/fridge/add/photo', { waitUntil: 'networkidle0' }); await click('샘플 사진으로 체험하기'); await wait(1800)
ok((await p.$eval('main img', e => e.naturalWidth)) > 0, 'sample photo loads')
await click('다시 고르기'); ok((await p.evaluate(() => document.body.innerText)).includes('식재료를 찍어 주세요'), 'retry -> idle')
await click('직접 입력'); ok(path() === '/fridge/add', 'tab back to manual')
await p.setViewport({ width: 360, height: 640 }); await p.goto(base + '/fridge/add/photo', { waitUntil: 'networkidle0' })
ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no overflow at 360')
const r = await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '앨범에서 선택하기').getBoundingClientRect().bottom); console.log('360x640 album button bottom', r)
console.log(fail ? fail + ' failures' : 'ALL PASS'); process.exitCode = fail ? 1 : 0; await b.close()
