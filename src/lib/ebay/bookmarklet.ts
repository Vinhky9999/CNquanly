import { CLIPBOARD_MARK } from "@/lib/ebay/page";
import { EBAY_SUFFIXES } from "@/lib/ebay/url";

// The "Lấy sang CardNest" bookmark button. It runs inside the eBay listing page the owner has open, in his own browser.
//
// 1. Opened from CardNest ("Mở trang eBay" button, so the tab has an opener): it sends the page to that CardNest tab, which
//    fills the card form (or updates the card) by itself. CardNest answers with an acknowledgement; the button then keeps the
//    listing followed: about every minute it re-reads this same page (a same-site request from the owner's own logged-in
//    browser, like pressing refresh) and sends it again, so CardNest keeps the price / bids / end time current while both tabs
//    stay open. It stops when CardNest says so (auction ended, card finished), when eBay answers with anything but the page
//    (it never works around a block), after 12 hours, or when the owner clicks the little badge.
// 2. Opened any other way, or when CardNest does not answer: it copies the page to the clipboard (page link, time, source) and the
//    owner pastes it in CardNest with Ctrl+V.
//
// Nothing is sent anywhere except to the CardNest address that was baked into the button when it was made.

const HOSTS = EBAY_SUFFIXES.map((s) => s.replace(/\./g, "\\.")).join("|");

/** How often a followed listing is re-read, and how long the button follows it at most. */
export const LIVE_EVERY_MS = 60_000;
export const LIVE_MAX_MS = 12 * 3600 * 1000;

function sourceLines(appOrigin: string): string[] {
  return [
    "(function(){",
    `var APP=${JSON.stringify(appOrigin)},MARK="${CLIPBOARD_MARK}",EVERY=${LIVE_EVERY_MS},MAXMS=${LIVE_MAX_MS},ACKWAIT=2500;`,
    "var prev=window.__cardnestLive;if(prev&&prev.stop)prev.stop(true);",
    "function badge(msg,kind,onclick){",
    "try{",
    'var old=document.getElementById("cardnest-toast");',
    "if(old&&old.parentNode)old.parentNode.removeChild(old);",
    'var box=document.createElement("div");',
    'box.id="cardnest-toast";',
    "box.textContent=msg;",
    'box.style.cssText="position:fixed;z-index:2147483647;top:16px;right:16px;max-width:340px;padding:12px 16px;border-radius:10px;font:14px/1.4 system-ui,sans-serif;color:#fff;box-shadow:0 6px 24px rgba(0,0,0,.35);background:"+(kind==="bad"?"#b91c1c":kind==="live"?"#1d4ed8":"#047857")+(onclick?";cursor:pointer":"");',
    "if(onclick)box.onclick=onclick;",
    "document.body.appendChild(box);",
    'if(!onclick)setTimeout(function(){if(box.parentNode)box.parentNode.removeChild(box)},7000);',
    "}catch(e){alert(msg)}",
    "}",
    "function clock(){var d=new Date(),p=function(n){return(n<10?\"0\":\"\")+n};return p(d.getHours())+\":\"+p(d.getMinutes())+\":\"+p(d.getSeconds())}",
    "try{",
    String.raw`if(!/^(?:[a-z0-9-]+\.)*ebay\.(?:${HOSTS})$/i.test(location.hostname)){badge("Hãy mở trang sản phẩm eBay rồi bấm lại nút này.","bad");return}`,
    // ---- clipboard path ----
    "function copyPage(){",
    'var text=MARK+"\\n"+location.href+"\\n"+new Date().toISOString()+"\\n"+document.documentElement.outerHTML;',
    "var legacy=function(){",
    'var area=document.createElement("textarea");',
    "area.value=text;",
    'area.style.cssText="position:fixed;top:0;left:0;opacity:0";',
    "document.body.appendChild(area);",
    "area.focus();area.select();",
    "var ok=false;",
    'try{ok=document.execCommand("copy")}catch(e){}',
    "if(area.parentNode)area.parentNode.removeChild(area);",
    "return ok;",
    "};",
    "var finish=function(ok){",
    'badge(ok?"Đã sao chép trang eBay. Quay lại CardNest và nhấn Ctrl+V.":"Không sao chép được. Hãy dùng cách dán mã nguồn trang (Ctrl+U) trong CardNest.",ok?"ok":"bad");',
    "};",
    "if(navigator.clipboard&&navigator.clipboard.writeText){",
    "navigator.clipboard.writeText(text).then(function(){finish(true)},function(){finish(legacy())});",
    "}else finish(legacy());",
    "}",
    // ---- live path ----
    "var opener=null;",
    "try{if(window.opener&&!window.opener.closed&&typeof window.opener.postMessage===\"function\")opener=window.opener}catch(e){}",
    "if(!opener){copyPage();return}",
    "var stopped=false,acked=false,timer=null,started=Date.now();",
    "function send(html,live){opener.postMessage({cardnest:\"ebay-page\",v:1,url:location.href,capturedAt:new Date().toISOString(),html:html,live:live},APP)}",
    "function stop(quiet,msg,bad){",
    "if(stopped)return;stopped=true;clearInterval(timer);window.removeEventListener(\"message\",onMsg);window.__cardnestLive=null;",
    "if(!quiet)badge(msg||\"Đã dừng theo dõi.\",bad?\"bad\":\"ok\");",
    "}",
    "function onMsg(ev){",
    "if(ev.origin!==APP||!ev.data)return;",
    'if(ev.data.cardnest==="ebay-ack"&&!acked){acked=true;live();}',
    'else if(ev.data.cardnest==="ebay-stop"){stop(false,ev.data.reason||"CardNest đã dừng theo dõi.",false)}',
    "}",
    "function live(){",
    'badge("CardNest đang theo dõi trang này · "+clock()+" · bấm vào đây để dừng","live",function(){stop(false,"Đã dừng theo dõi.",false)});',
    "timer=setInterval(function(){",
    'if(stopped)return;',
    'if(Date.now()-started>MAXMS){stop(false,"Đã theo dõi 12 giờ nên tự dừng. Bấm lại dấu trang để tiếp tục.",false);return}',
    'try{if(opener.closed){stop(false,"Tab CardNest đã đóng nên dừng theo dõi.",true);return}}catch(e){}',
    'fetch(location.href,{credentials:"same-origin",cache:"no-store"}).then(function(r){',
    'if(!r.ok)throw new Error("eBay trả lỗi "+r.status);',
    "return r.text();",
    "}).then(function(t){",
    "if(stopped)return;",
    'if(t.length<5000||t.indexOf("ebay")<0)throw new Error("eBay không trả trang sản phẩm");',
    "send(t,true);",
    'badge("CardNest đang theo dõi trang này · "+clock()+" · bấm vào đây để dừng","live",function(){stop(false,"Đã dừng theo dõi.",false)});',
    "}).catch(function(e){stop(false,\"Dừng theo dõi: \"+(e&&e.message?e.message:e)+\". CardNest không vượt chặn của eBay.\",true)});",
    "},EVERY);",
    "}",
    "window.addEventListener(\"message\",onMsg);",
    "window.__cardnestLive={stop:stop};",
    "send(document.documentElement.outerHTML,true);",
    // No answer: the opener is not CardNest (or the browser cut the link): fall back to the clipboard.
    "setTimeout(function(){if(!acked&&!stopped){stop(true);copyPage()}},ACKWAIT);",
    '}catch(e){badge("CardNest: "+(e&&e.message?e.message:e),"bad")}',
    "})();",
  ];
}

/** The bookmark's JavaScript, one line, for the CardNest address `appOrigin` (e.g. https://cardnest.example.com). */
export function bookmarkletSource(appOrigin: string): string {
  return sourceLines(appOrigin).join("");
}

/** What goes into the bookmark's address field. */
export function bookmarkletHref(appOrigin: string): string {
  return `javascript:${encodeURIComponent(bookmarkletSource(appOrigin))}`;
}
