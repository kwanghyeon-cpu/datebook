// 날짜마다 공유 미리보기 그림(Open Graph, 1200×630 PNG)을 만든다. build.mjs가 부른다.
// 외부 라이브러리 없이, 컴퓨터에 깔린 Chrome(또는 Edge)을 헤드리스로 띄워 DevTools 프로토콜로 찍는다.
// GitHub Actions의 ubuntu-latest에는 Chrome이 깔려 있다. 브라우저를 찾지 못하거나 찍다가 실패하면
// 빈 목록을 돌려주고, 날짜 페이지는 공용 그림(assets/og.png)을 쓴다. 브라우저 위치는 CHROME_PATH로 정할 수도 있다.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const CANDIDATES = [
    process.env.CHROME_PATH,
    "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].filter(Boolean);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 그림 틀. 앱의 공유 카드처럼 그래파이트 테두리에 흰 카드. render(data)로 글을 바꾸고 글꼴이 다 오면 끝난다. */
function template(starPath) {
    return `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gowun+Dodum&family=Noto+Sans+KR:wght@400;700&display=block">
<style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#24262B}
.card{position:absolute;inset:36px;background:#fff;border-radius:40px;padding:52px 64px 44px;box-sizing:border-box;display:flex;flex-direction:column;
  font-family:"Noto Sans KR",sans-serif;color:#18191C}
.main{margin:auto 0}
.kicker{font-size:30px;color:#6C6E74;margin:0}
h1{font-family:"Gowun Dodum","Noto Sans KR",sans-serif;font-weight:400;font-size:112px;line-height:1.05;margin:8px 0 18px;letter-spacing:-1px}
.names{font-size:34px;font-weight:700;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.stats{font-size:27px;color:#6C6E74;margin:10px 0 0}
.brand{display:flex;align-items:center;gap:14px;font-family:"Gowun Dodum","Noto Sans KR",sans-serif;font-size:34px}
.brand .mark{width:52px;height:52px;border-radius:13px;background:#24262B;display:grid;place-items:center}
.brand svg{width:36px;height:36px}
.brand .url{margin-left:auto;font-family:"Noto Sans KR",sans-serif;font-size:24px;color:#6C6E74}
</style></head><body><div class="card">
<div class="main"><p class="kicker" id="kicker"></p><h1 id="title"></h1><p class="names" id="names"></p><p class="stats" id="stats"></p></div>
<div class="brand"><span class="mark"><svg viewBox="0 0 24 24"><path fill="#fff" d="${starPath}"/></svg></span><span id="brand"></span><span class="url" id="url"></span></div>
</div><script>
function render(d){for(const k of ["kicker","title","names","stats","brand","url"])document.getElementById(k).textContent=d[k]||"";
document.documentElement.lang=d.lang;
// 글꼴은 쓰일 때 받으므로 이 글자들로 직접 불러 두고 찍는다.
const all=Object.values(d).join(" ");
return Promise.all(['400 112px "Gowun Dodum"','400 30px "Noto Sans KR"','700 34px "Noto Sans KR"'].map(f=>document.fonts.load(f,all)))
.then(()=>document.fonts.ready).then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))}
</script></body></html>`;
}

/** DevTools 프로토콜 한 연결. 보낸 순서대로 id를 붙이고 답을 기다린다. */
function connect(url) {
    const ws = new WebSocket(url);
    let next = 0;
    const waiting = new Map();
    const listeners = new Map();
    ws.addEventListener("message", (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id != null && waiting.has(msg.id)) {
            const { resolve, reject } = waiting.get(msg.id);
            waiting.delete(msg.id);
            msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
        } else if (msg.method && listeners.has(msg.method)) {
            listeners.get(msg.method)(msg.params);
            listeners.delete(msg.method);
        }
    });
    return new Promise((resolve, reject) => {
        ws.addEventListener("error", () => reject(new Error("DevTools 연결 실패")));
        ws.addEventListener("open", () => resolve({
            send: (method, params = {}) => new Promise((res, rej) => {
                const id = ++next;
                waiting.set(id, { resolve: res, reject: rej });
                ws.send(JSON.stringify({ id, method, params }));
            }),
            once: (method) => new Promise((res) => listeners.set(method, res)),
            close: () => ws.close(),
        }));
    });
}

/**
 * items: [{ file: "og/03-15.png", kicker, title, names, stats, brand, url, lang }] → 만든 file의 Set.
 * file은 dist 안의 경로다.
 */
export async function makeOgImages(dist, items, starPath) {
    const made = new Set();
    if (!items.length) return made;
    const browser = CANDIDATES.find((p) => existsSync(p));
    if (!browser) {
        console.warn("날짜별 공유 그림: Chrome을 찾지 못해 공용 그림을 씁니다(CHROME_PATH로 정할 수 있어요).");
        return made;
    }
    const work = mkdtempSync(join(tmpdir(), "datebook-og-"));
    const page = join(work, "og.html");
    writeFileSync(page, template(starPath));
    const child = spawn(browser, [
        "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars",
        "--remote-debugging-port=0", `--user-data-dir=${join(work, "profile")}`, "about:blank",
    ], { stdio: "ignore" });
    let cdp = null;
    try {
        // 포트 0이면 브라우저가 고른 포트를 user-data-dir/DevToolsActivePort에 적는다.
        const portFile = join(work, "profile", "DevToolsActivePort");
        for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
        const port = readFileSync(portFile, "utf8").split("\n")[0].trim();
        const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        cdp = await connect(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
        await cdp.send("Page.enable");
        await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
        const loaded = cdp.once("Page.loadEventFired");
        await cdp.send("Page.navigate", { url: pathToFileURL(page).href });
        await loaded;
        for (const item of items) {
            await cdp.send("Runtime.evaluate", { expression: `render(${JSON.stringify(item)})`, awaitPromise: true });
            const shot = await cdp.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 } });
            const out = join(dist, item.file);
            mkdirSync(dirname(out), { recursive: true });
            writeFileSync(out, Buffer.from(shot.data, "base64"));
            made.add(item.file);
        }
    } catch (e) {
        console.warn(`날짜별 공유 그림을 다 만들지 못했습니다(${made.size}/${items.length}, 나머지는 공용 그림): ${e.message}`);
    } finally {
        cdp?.close();
        child.kill();
        await sleep(300);
        try { rmSync(work, { recursive: true, force: true }); } catch { /* 브라우저가 늦게 닫히면 임시 폴더가 남는다 */ }
    }
    return made;
}
