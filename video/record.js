/* video/record.js — 마냉이 시연 영상 자동 녹화
 *
 * 실행: video/ 폴더에서 npm install(처음 한 번) 후 npm run record
 * 결과: video/out/maengi-demo.mp4  (1920×1080, 가운데 폰 화면 + 좌우 단계 자막, 효과음·배경음악)
 *
 * - app/을 빌드(npm run build)해 dist를 띄우고 그 화면을 녹화한다. 앱 코드는 건드리지 않는다.
 *   폰 모양 틀, 커서, 탭 효과, 자막은 녹화할 때만 페이지에 주입한다.
 * - 앱은 아직 고정 샘플 데이터라 입력해도 저장되지 않는다. 그래서 저장 결과를 보여 주는 장면은 넣지 않았다.
 * - Chrome 화면 캡처(CDP screencast)로 프레임을 받아 ffmpeg로 인코딩한다(Playwright 기본 녹화는 글자가 뭉개짐).
 * - 녹화 중 탭·키 입력·토스트·팝업 시각을 out/events.json에 기록하고, mix.js가 효과음(sfx.js)과
 *   배경음악(video/bgm.mp3, 선택)을 합친다. 소리만 바꿀 때는 다시 녹화하지 말고 npm run mix.
 * - 시나리오를 바꾸려면 아래 scenario()만 고치면 된다. 화면 문구가 바뀌면 선택자도 함께 고친다.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync, execSync } = require('child_process');
const { chromium } = require('playwright');
const ffmpeg = require('ffmpeg-static');
const { mix } = require('./mix');

const APP = path.join(__dirname, '..', 'app');
const DIST = path.join(APP, 'dist');
const OUT = path.join(__dirname, 'out');
const W = 1920, H = 1080;
const SPEED = Number(process.env.SPEED || 1);   // 1보다 크면 대기 시간이 길어진다(느리게)

/* 효과음 이벤트: 실제 시각(초)으로 기록했다가 영상 첫 프레임 기준으로 바꾼다 */
const EVENTS = [];
const ev = kind => EVENTS.push({ wall: Date.now() / 1000, kind });

/* ---------- app/dist 정적 서버 (없는 주소는 index.html → 앱 라우터가 처리) ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
function serve() {
  const srv = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]);
    let f = path.join(DIST, p);
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'index.html');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

/* ---------- 녹화용 오버레이 (폰 틀, 커서, 탭 물결, 단계 자막) ---------- */
const SAMPLE_PHOTO = path.join(__dirname, '..', 'app', 'public', 'sample', 'ingredients-photo.svg');
const STEPS = ['로그인', '냉장고 연동', '홈', '냉장고 현황', '식재료 목록', '식재료 추가', '요리 추천', '레시피 상세', '장보기', '마이페이지'];
const OVERLAY = `(() => {
  const STEPS = ${JSON.stringify(STEPS)};
  const css = \`
    html,body{height:100%;overflow:hidden}
    body{display:flex;align-items:center;justify-content:center;background:#E3EFEE!important}
    #root{width:auto;height:100%;display:flex;align-items:center}
    #root>div{height:min(900px,94vh)!important;width:430px!important;border-radius:36px;overflow:hidden;border:7px solid #fff;box-shadow:0 26px 70px rgba(20,70,70,.25)}
    #demo-cursor{position:fixed;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgba(15,80,80,.32);border:2px solid rgba(255,255,255,.95);box-shadow:0 2px 8px rgba(0,0,0,.25);pointer-events:none;z-index:99999;transition:transform .12s}
    #demo-cursor.down{transform:scale(.75)}
    .demo-ripple{position:fixed;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;border:3px solid #18A99B;pointer-events:none;z-index:99998;animation:demo-rip .6s ease-out forwards}
    @keyframes demo-rip{to{transform:scale(3.4);opacity:0}}
    #demo-cap{position:fixed;left:150px;top:50%;transform:translateY(-50%);width:520px;pointer-events:none;z-index:99997;font-family:Pretendard,'Noto Sans KR',sans-serif;color:#17393A}
    #demo-cap .n{display:inline-block;background:#0F7C74;color:#fff;font-weight:800;font-size:22px;border-radius:999px;padding:6px 18px;margin-bottom:22px}
    #demo-cap h1{font-weight:800;font-size:60px;line-height:1.2;margin:0 0 20px;white-space:pre-line;word-break:keep-all;letter-spacing:-1px}
    #demo-cap p{font-size:26px;line-height:1.6;margin:0;color:#4C6B6A;white-space:pre-line;word-break:keep-all}
    #demo-cap.fade{animation:demo-in .5s ease-out}
    @keyframes demo-in{from{opacity:0;transform:translate(-20px,-50%)}to{opacity:1;transform:translate(0,-50%)}}
    #demo-steps{position:fixed;right:150px;top:50%;transform:translateY(-50%);pointer-events:none;z-index:99997;font-family:Pretendard,'Noto Sans KR',sans-serif;list-style:none;margin:0;padding:0}
    #demo-steps li{display:flex;align-items:center;gap:16px;font-size:24px;color:#9DB5B3;margin:13px 0;font-weight:500;transition:all .3s}
    #demo-steps li i{width:34px;height:34px;border-radius:50%;border:2px solid #BFD6D3;display:grid;place-items:center;font-style:normal;font-size:16px;font-weight:800}
    #demo-steps li.done{color:#5E7D7B} #demo-steps li.done i{background:#BFD6D3;color:#fff;border-color:#BFD6D3}
    #demo-steps li.on{color:#17393A;font-weight:800;font-size:28px} #demo-steps li.on i{background:#0F7C74;border-color:#0F7C74;color:#fff}
    #demo-title{position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fff;font-family:Pretendard,'Noto Sans KR',sans-serif;color:#17393A;transition:opacity .8s}
    #demo-title img{width:300px;margin-bottom:28px}
    #demo-title p{font-size:32px;color:#4C6B6A;margin:0;font-weight:500}
    #demo-title.hide{opacity:0}\`;
  addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const c = document.createElement('div'); c.id = 'demo-cursor'; c.style.display = 'none'; document.body.appendChild(c);
    addEventListener('mousemove', e => { c.style.display = ''; c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', e => {
      c.classList.add('down');
      const r = document.createElement('div'); r.className = 'demo-ripple'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
      document.body.appendChild(r); setTimeout(() => r.remove(), 700);
    }, true);
    addEventListener('mouseup', () => c.classList.remove('down'), true);
    // 토스트(role=status)·팝업(role=dialog)이 나타나는 순간을 녹화 스크립트에 알려 효과음을 붙인다
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
      if (n.nodeType !== 1 || !window.__sfx) return;
      if (n.matches('[role=dialog]') || n.querySelector('[role=dialog]')) window.__sfx('notify');
      else if ((n.matches('[role=status]') || n.querySelector('[role=status]') || n.parentElement?.matches('[role=status]')) && n.textContent.trim()) window.__sfx('toast');
    }))).observe(document.body, { childList: true, subtree: true });
  });
  window.__demo = {
    caption(i, title, desc) {
      let cap = document.getElementById('demo-cap');
      if (!cap) { cap = document.createElement('div'); cap.id = 'demo-cap'; document.body.appendChild(cap); }
      cap.innerHTML = '<span class="n">STEP ' + (i + 1) + '</span><h1>' + title + '</h1><p>' + desc + '</p>';
      cap.classList.remove('fade'); void cap.offsetWidth; cap.classList.add('fade');
      let ul = document.getElementById('demo-steps');
      if (!ul) { ul = document.createElement('ul'); ul.id = 'demo-steps'; document.body.appendChild(ul); }
      ul.innerHTML = STEPS.map((s, k) => '<li class="' + (k < i ? 'done' : k === i ? 'on' : '') + '"><i>' + (k < i ? '✓' : k + 1) + '</i>' + s + '</li>').join('');
    },
    title(sub, logo) {
      const t = document.createElement('div'); t.id = 'demo-title';
      t.innerHTML = '<img src="' + logo + '" alt=""><p>' + sub + '</p>';
      document.body.appendChild(t); return true;
    },
    hideTitle() { const t = document.getElementById('demo-title'); if (t) { t.classList.add('hide'); setTimeout(() => t.remove(), 900); } },
    clearCaption() { ['demo-cap', 'demo-steps'].forEach(id => { const e = document.getElementById(id); if (e) e.remove(); }); }
  };
})();`;

/* ---------- 조작 도우미 ---------- */
function helpers(page) {
  const wait = ms => page.waitForTimeout(ms * SPEED);
  let cur = { x: W / 2, y: H / 2 };
  async function moveTo(x, y) {
    const d = Math.hypot(x - cur.x, y - cur.y);
    await page.mouse.move(x, y, { steps: Math.max(12, Math.min(45, Math.round(d / 12))) });
    cur = { x, y };
  }
  const loc = t => typeof t === 'string' ? page.locator(t).first() : t;
  /* 스크롤 영역(main) 밖에 있으면 부드럽게 가운데로 스크롤한 뒤 커서를 옮겨 클릭 */
  async function tap(target, { pause = 700 } = {}) {
    const l = loc(target);
    await l.waitFor({ state: 'visible' });
    const moved = await l.evaluate(el => {
      const m = el.closest('main'); if (!m) return false;
      const r = el.getBoundingClientRect(), b = m.getBoundingClientRect();
      if (r.top < b.top + 10 || r.bottom > b.bottom - 90) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); return true; }
      return false;
    });
    if (moved) await page.waitForTimeout(700);
    const b = await l.boundingBox();
    await moveTo(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(220);
    ev('tap'); await page.mouse.down(); await page.waitForTimeout(90); await page.mouse.up();
    await wait(pause);
  }
  async function type(target, text, { pause = 500 } = {}) {
    await tap(target, { pause: 250 });
    for (const ch of text) { ev('key'); await page.keyboard.type(ch); await page.waitForTimeout(110); }
    await wait(pause);
  }
  async function scroll(to, ms = 1200) {
    await page.evaluate(t => { const s = document.querySelector('main'); s.scrollTo({ top: t === 'end' ? s.scrollHeight : t, behavior: 'smooth' }); }, to);
    await wait(ms);
  }
  const caption = async (i, title, desc) => { await page.evaluate(a => window.__demo.caption(...a), [i, title, desc]); await wait(900); };
  // 버튼이나 링크 중 이름이 정확히 같은 것
  const btn = name => page.getByRole('button', { name, exact: true }).or(page.getByRole('link', { name, exact: true }));
  const tabBar = name => page.locator('nav a').filter({ hasText: name });
  const back = () => tap('button[aria-label="뒤로 가기"]', { pause: 800 });
  return { wait, tap, type, scroll, caption, moveTo, btn, tabBar, back };
}

/* ---------- 시나리오 ---------- */
async function scenario(page, logo) {
  const { wait, tap, type, scroll, caption, moveTo, btn, tabBar, back } = helpers(page);

  // 오프닝
  ev('intro'); await page.evaluate(a => window.__demo.title(...a), ['냉장고 속 재료로, 오늘 뭐 먹지?', logo]);
  await wait(2600);
  await page.evaluate(() => window.__demo.hideTitle());
  await wait(900);

  // 1. 로그인
  await caption(0, '로그인', '아이디와 비밀번호로 시작해요.\n카카오·네이버 등 SNS 로그인 버튼도\n시안대로 준비돼 있어요.');
  await type('input[placeholder="아이디를 입력해주세요"]', 'gdragonlove');
  await type('input[placeholder="비밀번호를 입력해주세요"]', 'maengi123');
  await tap(btn('로그인'), { pause: 900 });

  // 2. 홈
  await caption(1, '냉장고 연동', '처음 들어오면 홈에 연동 안내가\n떠요. 바로 연동해 볼게요.');
  await wait(1200);
  await tap(btn('연동하러 가기'), { pause: 400 });

  // 2. 냉장고 연동(체험) — 홈 팝업에서 바로 들어간다
  await caption(1, '냉장고 연동', '같은 Wi-Fi에 있는 냉장고를\n찾아 연결해요.\n(체험용 샘플 냉장고)');
  await wait(1200);
  await tap('button[aria-label="우리집 냉장고 연결"]', { pause: 1500 });
  await caption(1, '자동으로 들어와요', '연결하면 냉장고에 넣어 둔\n식재료가 앱 목록에 자동으로\n반영돼요.');
  await wait(1600);
  await tap(btn('완료'), { pause: 700 });
  await caption(2, '한눈에 보는\n내 냉장고', '냉장고 현황(연동으로 15가지),\n유통기한이 임박한 재료 3개,\n오늘의 추천 요리를 한눈에 봐요.');
  await wait(1800);
  await scroll('end', 1800);
  await scroll(0, 900);

  // 3. 냉장고 현황
  await tap('a[href$="/fridge/status"]', { pause: 600 });
  await caption(3, '냉장고 현황', '냉장·냉동·실온별로 몇 개가\n있는지, 임박한 재료가 몇 개인지\n막대로 보여 줘요.');
  await wait(2600);

  // 4. 식재료 목록
  await tap(btn('식재료 목록 보기'), { pause: 600 });
  await caption(4, '식재료 목록', '유통기한이 3일 이내면 빨간\n배지로 알려 줘요. 보관 위치별로\n골라 볼 수도 있어요.');
  await wait(1200);
  await tap(btn('냉동 4'), { pause: 1100 });
  await tap(btn('실온 2'), { pause: 1100 });
  await tap(btn('전체 15'), { pause: 900 });
  await scroll('end', 1400);
  await scroll(0, 700);

  // 5. 식재료 추가 → 저장되어 목록·홈에 반영
  await tap(page.locator('button').filter({ hasText: '식재료 추가' }).last(), { pause: 600 });
  await caption(5, '식재료 추가', '이름, 보관 위치, 수량, 단위,\n유통기한을 넣어 등록해요.');
  await type('input[autocomplete=off]', '연두부');
  await tap(btn('냉장'), { pause: 400 });
  await tap('button[aria-label="수량 늘리기"]', { pause: 600 });
  await tap(btn('팩'), { pause: 600 });
  // 유통기한: 오늘부터 2일 뒤(앱은 실제 오늘 날짜로 남은 날수를 계산한다)
  const d = new Date(Date.now() + 2 * 86400000);
  const expiry = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await tap('input[type=date]', { pause: 200 });
  ev('key'); await page.fill('input[type=date]', expiry);
  await wait(800);
  await tap(btn('추가하기'), { pause: 800 });
  await caption(5, '바로 저장돼요', '새 재료가 목록 맨 앞에 붙고\n개수와 D-day가 바로 바뀌어요.\n새로고침해도 그대로 남아요.');
  await wait(1800);

  // 사진으로 등록(체험): 앨범에서 샘플 사진을 고르면 찾은 재료를 확인하고 한 번에 추가
  await tap(page.locator('button').filter({ hasText: '식재료 추가' }).last(), { pause: 500 });
  await tap(btn('사진으로 등록'), { pause: 500 });
  await caption(5, '사진으로 등록', '사진을 찍거나 앨범에서 고르면\n찾은 재료를 골라 한 번에\n추가해요. (인식은 체험용 샘플)');
  await wait(600);
  const chooser = page.waitForEvent('filechooser');
  await tap(btn('앨범에서 선택하기'), { pause: 100 });
  await (await chooser).setFiles(SAMPLE_PHOTO);
  await wait(2300);
  await wait(1400);
  await tap(btn('3개 추가하기'), { pause: 900 });
  await wait(900);
  await tap(tabBar('홈'), { pause: 700 });
  await caption(5, '홈에도 반영', '총 19가지, 임박 재료 5개로\n홈 화면도 함께 바뀌었어요.');
  await wait(2400);

  // 6. 요리 추천
  await caption(6, '요리 추천', '가진 재료로 만들 수 있는 요리,\n임박한 재료를 쓰는 요리를\n골라 볼 수 있어요.');
  await tap(tabBar('추천'), { pause: 900 });
  await tap(btn('보유 재료로 가능'), { pause: 1300 });
  await tap(btn('유통기한 임박 재료'), { pause: 1300 });
  await tap(btn('전체'), { pause: 800 });
  await tap('button[aria-label$="찜하기"]', { pause: 1000 });

  // 7. 레시피 상세
  await tap('a[href$="/recommend/tuna-mayo"]', { pause: 900 });
  await caption(7, '레시피 상세', '필요한 재료 중 가진 것과\n부족한 것을 보여 주고,\n단계별 조리법을 안내해요.');
  await wait(1200);
  await scroll(520, 1600);
  await scroll('end', 2000);
  await scroll(0, 900);
  await back();

  // 8. 장보기
  await caption(8, '장보기', '부족한 재료를 검색하고\n쇼핑몰을 고르면 그 쇼핑몰의\n검색 결과로 바로 이동해요.');
  await tap(tabBar('장보기'), { pause: 700 });
  await type('input[aria-label="재료 이름 검색"]', '김가루', { pause: 1600 });
  await caption(8, '곧 지원 예정', '장바구니·가격 비교처럼 다음\n단계 기능은 버튼을 누르면\n안내가 떠요.');
  await tap('button[aria-label="장바구니"]', { pause: 2400 });

  // 9. 마이페이지
  await caption(9, '마이페이지', '찜한 레시피, 알림 설정,\n공지사항을 관리해요.');
  await tap(tabBar('마이페이지'), { pause: 900 });
  await tap(btn('찜한 레시피'), { pause: 600 });
  await caption(9, '찜도 저장돼요', '추천 탭에서 찜한 요리가\n여기에 모여요. 알림 설정도\n바꾸면 그대로 남아요.');
  await wait(1600);
  await back();
  await tap(btn('알림 설정'), { pause: 900 });
  await tap(page.getByRole('switch').nth(3), { pause: 700 });
  await tap(page.getByRole('switch').nth(3), { pause: 900 });
  await back();
  await tap(btn('공지사항'), { pause: 800 });
  await tap('main li button', { pause: 1800 });
  await back();
  await tap(btn('로그아웃'), { pause: 1100 });
  await tap(btn('예'), { pause: 1200 });

  // 엔딩
  await moveTo(W - 60, H - 60);
  ev('outro'); await page.evaluate(a => { window.__demo.clearCaption(); window.__demo.title(...a); }, ['내 냉장고를 가장 맛있게 쓰는 방법', logo]);
  await wait(3200);
}

/* ---------- 실행 ---------- */
(async () => {
  console.log('앱 빌드 중…');
  execSync('npm run build', { cwd: APP, stdio: 'ignore' });
  const frames = path.join(OUT, 'frames');
  fs.rmSync(frames, { recursive: true, force: true });
  fs.mkdirSync(frames, { recursive: true });
  const srv = await serve(), url = `http://127.0.0.1:${srv.address().port}/`;
  const logo = url + fs.readdirSync(path.join(DIST, 'assets')).filter(f => /^logo.*\.png$/.test(f)).map(f => 'assets/' + f)[0];

  let browser;
  try { browser = await chromium.launch(); }
  catch (e) { console.log('Playwright 크로미움이 없어 설치된 Chrome으로 녹화합니다'); browser = await chromium.launch({ channel: 'chrome' }); }

  const ctx = await browser.newContext({ viewport: { width: W, height: H }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.exposeBinding('__sfx', (src, kind) => ev(kind));
  await ctx.addInitScript(OVERLAY);
  const page = await ctx.newPage();
  await page.goto(url + 'login');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);

  // 화면이 바뀔 때만 프레임이 오므로 타임스탬프를 같이 저장해 두었다가 길이를 맞춘다
  const cdp = await ctx.newCDPSession(page), list = [];
  cdp.on('Page.screencastFrame', async f => {
    const file = path.join(frames, String(list.length).padStart(6, '0') + '.jpg');
    list.push({ file, t: f.metadata.timestamp });
    fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => { });
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: W, maxHeight: H, everyNthFrame: 1 });

  const t0 = Date.now();
  let failed = false;
  try { await scenario(page, logo); }
  catch (e) { failed = true; console.error('시나리오 실패:', e.message.split('\n')[0]); await page.screenshot({ path: path.join(OUT, 'error.png') }); process.exitCode = 1; }
  await cdp.send('Page.stopScreencast');
  const tEnd = list.length ? list[list.length - 1].t + 0.5 : 0;
  await ctx.close(); await browser.close(); srv.close();
  if (failed) return;

  console.log(`녹화 ${(Date.now() - t0) / 1000 | 0}초, 프레임 ${list.length}장 → mp4 변환 중…`);
  const concat = list.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, (i + 1 < list.length ? list[i + 1].t : tEnd) - f.t).toFixed(4)}`).join('\n')
    + `\nfile '${list[list.length - 1].file}'\n`;
  const listFile = path.join(frames, 'list.txt');
  fs.writeFileSync(listFile, concat);
  const silent = path.join(OUT, 'video-only.mp4');
  // 제출용으로 어디서나 재생되는 H.264/yuv420p, 30fps 고정
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile,
    '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-tune', 'stillimage', '-movflags', '+faststart', '-an', silent]);
  fs.rmSync(frames, { recursive: true, force: true });

  // 효과음 이벤트: 영상 첫 프레임 기준 시각. 첫 프레임보다 살짝 먼저 기록된 이벤트(오프닝)는 0초로 당긴다
  const start = list[0].t, duration = tEnd - start;
  const events = EVENTS.map(e => ({ t: +Math.max(0, e.wall - start).toFixed(3), kind: e.kind, raw: e.wall - start }))
    .filter(e => e.raw > -1 && e.t < duration).map(({ t, kind }) => ({ t, kind }));
  fs.writeFileSync(path.join(OUT, 'events.json'), JSON.stringify(events, null, 1));
  const count = events.reduce((a, e) => (a[e.kind] = (a[e.kind] || 0) + 1, a), {});
  console.log('효과음 이벤트:', JSON.stringify(count));

  mix();
})();
