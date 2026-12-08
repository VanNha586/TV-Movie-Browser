'use strict';

/**
 * TV Movie Browser — Local Background HTTP Proxy & Source Relay Service
 * Compatible with BOTH:
 *  1) Samsung Tizen TV <tizen:service> embedded runtime (Node.js 4.4.3+ through modern Node)
 *  2) Windows/macOS/Linux PC via `node service/proxy-service.js` (Node 12/18/20/26+)
 *
 * Capabilities:
 *  - GET /health             -> Health check JSON
 *  - ALL /raw?url=...        -> CORS-enabled raw HTTP/HTTPS relay with custom Referer/Origin support
 *  - GET /proxy?url=...      -> HTML Reverse Proxy that strips X-Frame-Options & CSP frame-ancestors,
 *                               neutralizes HTTP->HTTPS localhost suicide redirects (e.g. tv360.vn),
 *                               patches History pushState/replaceState for Next.js/React SPAs with <base href>,
 *                               injects XHR/fetch/iframe proxy hooks, and Virtual TV Cursor + Embed Player bridge
 *  - ALL /<catch-all>        -> Automatically proxies root-relative SPA assets/API calls using Referer/active origin
 */

var http = require('http');
var https = require('https');
var urlMod = require('url');
var zlib = require('zlib');
var vm = require('vm');

var DEFAULT_PORT = 8123;
var DEFAULT_UA = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) 108.0.5359.1/8.0 TV Safari/537.36';
var MAX_HTML_BUFFER_BYTES = 8 * 1024 * 1024;
var MAX_REQ_BODY_BYTES = 2 * 1024 * 1024;

var serverInstance = null;
var lastActiveTargetOrigin = '';
var oauthPendingTokens = {};
var activeOtaServiceDelegate = null;
var activeOtaServiceVersion = '';

function cleanupExpiredOauthTokens() {
    var now = Date.now();
    var keys = Object.keys(oauthPendingTokens);
    for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (!oauthPendingTokens[k] || (now - oauthPendingTokens[k].ts) > 120000) {
            delete oauthPendingTokens[k];
        }
    }
}

function buildOauthCallbackHtml() {
    return (
        '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8" />' +
        '<title>Đăng nhập Google — TV Movie Browser</title>' +
        '<style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#05070E;color:#F8FAFC;font-family:"Segoe UI",sans-serif;text-align:center;}' +
        '.box{max-width:460px;padding:32px;border-radius:20px;background:#101528;border:1px solid rgba(148,163,184,0.3);box-shadow:0 20px 50px rgba(0,0,0,0.6);}' +
        'h2{margin:0 0 10px;font-size:22px;}p{margin:0;color:#CBD5E1;font-size:15px;line-height:1.5;}</style></head>' +
        '<body><div class="box"><h2 id="st-title">Đang xác thực tài khoản Google...</h2><p id="st-desc">Vui lòng đợi trong giây lát.</p></div>' +
        '<script>(function(){' +
        'function parseParams(str){var out={};var clean=String(str||"").replace(/^[#?]/,"");if(!clean)return out;var parts=clean.split("&");' +
        'for(var i=0;i<parts.length;i++){var kv=parts[i].split("=");if(!kv[0])continue;try{out[decodeURIComponent(kv[0])]=decodeURIComponent((kv[1]||"").replace(/\\+/g," "));}catch(e){out[kv[0]]=kv[1]||"";}}return out;}' +
        'var hp=parseParams(window.location.hash);var qp=parseParams(window.location.search);' +
        'var state=hp.state||qp.state||"";var token=hp.access_token||"";var expires=parseInt(hp.expires_in||"3600",10)||3600;var err=hp.error||qp.error||"";' +
        'var payload=JSON.stringify({state:state,accessToken:token,expiresIn:expires,error:err});' +
        'try{if(window.opener){window.opener.postMessage({type:"tv-google-oauth-callback",state:state,accessToken:token,expiresIn:expires,error:err},"*");}}catch(e){}' +
        'var xhr=new XMLHttpRequest();xhr.open("POST","/oauth/token-relay",true);xhr.setRequestHeader("Content-Type","application/json;charset=UTF-8");' +
        'xhr.onreadystatechange=function(){if(xhr.readyState===4){' +
        'var tEl=document.getElementById("st-title");var dEl=document.getElementById("st-desc");' +
        'if(token){tEl.textContent="Đăng nhập Google thành công!";dEl.textContent="Đã kết nối với TV Movie Browser. Cửa sổ này sẽ tự đóng...";setTimeout(function(){try{window.close();}catch(e){}},1200);}' +
        'else{tEl.textContent="Đăng nhập chưa hoàn tất";dEl.textContent=err?("Google trả về: "+err):"Không nhận được mã truy cập OAuth 2.0.";}' +
        '}};xhr.send(payload);' +
        '})();</script></body></html>'
    );
}

function cloneOptionsWith(base, overrides) {
    var out = {};
    var i;
    var k;
    var bKeys = Object.keys(base || {});
    for (i = 0; i < bKeys.length; i++) {
        k = bKeys[i];
        out[k] = base[k];
    }
    var oKeys = Object.keys(overrides || {});
    for (i = 0; i < oKeys.length; i++) {
        k = oKeys[i];
        out[k] = overrides[k];
    }
    return out;
}

function parseHttpUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    var p;
    try {
        p = urlMod.parse(rawUrl, true);
    } catch (e) {
        return null;
    }
    if (!p || (p.protocol !== 'http:' && p.protocol !== 'https:') || !p.hostname) {
        return null;
    }
    var origin = p.protocol + '//' + p.host;
    var pathname = p.pathname || '/';
    var search = p.search || '';
    return {
        protocol: p.protocol,
        hostname: p.hostname,
        host: p.host,
        port: p.port ? parseInt(p.port, 10) : (p.protocol === 'https:' ? 443 : 80),
        pathname: pathname,
        search: search,
        path: pathname + search,
        origin: origin,
        href: origin + pathname + search,
        query: p.query || {}
    };
}

function setCorsHeaders(res, reqOrigin, reqAccessHeaders) {
    var hasExplicitOrigin = !!(reqOrigin && reqOrigin !== 'null');
    res.setHeader('Access-Control-Allow-Origin', hasExplicitOrigin ? reqOrigin : '*');
    if (hasExplicitOrigin) {
        res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD');
    var allowHdrs = reqAccessHeaders
        ? String(reqAccessHeaders)
        : 'Authorization, Content-Type, Accept, Origin, X-Requested-With, Range, Cache-Control, Pragma, If-None-Match, If-Modified-Since';
    res.setHeader('Access-Control-Allow-Headers', allowHdrs);
    res.setHeader('Access-Control-Expose-Headers', '*');
}

function extractForwardableClientHeaders(inHeaders) {
    var out = {};
    if (!inHeaders || typeof inHeaders !== 'object') return out;
    var skipMap = {
        'host': true,
        'connection': true,
        'keep-alive': true,
        'proxy-authenticate': true,
        'proxy-authorization': true,
        'proxy-connection': true,
        'te': true,
        'trailer': true,
        'transfer-encoding': true,
        'upgrade': true,
        'origin': true,
        'referer': true,
        'user-agent': true,
        'accept-encoding': true,
        'content-length': true,
        'cookie': true,
        'accept': true,
        'content-type': true,
        'upgrade-insecure-requests': true
    };
    var keys = Object.keys(inHeaders);
    for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var lower = k.toLowerCase();
        if (skipMap[lower] || lower.indexOf('sec-') === 0) continue;
        if (inHeaders[k] !== undefined && inHeaders[k] !== null) {
            out[k] = inHeaders[k];
        }
    }
    return out;
}

function isSelfProxyTarget(targetUrl, proxyPort) {
    var parsed = parseHttpUrl(targetUrl);
    if (!parsed) return false;
    var hostLower = String(parsed.hostname || '').toLowerCase();
    var isLoopback = (hostLower === '127.0.0.1' || hostLower === 'localhost' || hostLower === '::1' || hostLower === '[::1]');
    return isLoopback && parsed.port === proxyPort;
}

function isGoogleAccountsUrl(targetUrl) {
    var parsed = parseHttpUrl(targetUrl);
    if (!parsed) return false;
    return String(parsed.hostname || '').toLowerCase() === 'accounts.google.com';
}

function buildExternalGoogleAuthInterceptHtml(siteUrl, authUrl) {
    var safeSite = JSON.stringify(String(siteUrl || ''));
    var safeAuth = JSON.stringify(String(authUrl || ''));
    return (
        '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8" />' +
        '<title>Đăng nhập Google OAuth 2.0</title>' +
        '<style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#05070E;color:#F8FAFC;font-family:"Segoe UI",sans-serif;text-align:center;}' +
        '.card{max-width:520px;padding:32px;border-radius:20px;background:#101528;border:1px solid rgba(56,189,248,0.4);}</style></head>' +
        '<body><div class="card"><h2>Đang chuyển sang chế độ Đăng nhập Google an toàn...</h2>' +
        '<p style="color:#CBD5E1;line-height:1.5;">Google OAuth 2.0 yêu cầu xác thực trực tiếp trên tên miền HTTPS gốc thay vì qua Local Proxy (127.0.0.1).</p></div>' +
        '<script>(function(){try{if(window.parent&&window.parent!==window){window.parent.postMessage({type:"tv-site-google-login-intercepted",siteUrl:' + safeSite + ',authUrl:' + safeAuth + '},"*");}}catch(e){}})();</script>' +
        '</body></html>'
    );
}

function sanitizeSetCookie(cookieVal) {
    function cleanOne(c) {
        return String(c || '')
            .replace(/;\s*Domain=[^;]*/gi, '')
            .replace(/;\s*Secure/gi, '')
            .replace(/;\s*SameSite=None/gi, '; SameSite=Lax');
    }
    if (Array.isArray(cookieVal)) {
        var arr = [];
        for (var i = 0; i < cookieVal.length; i++) {
            arr.push(cleanOne(cookieVal[i]));
        }
        return arr;
    }
    return cleanOne(cookieVal);
}

function stripFrameBlockingHeaders(headers) {
    var clean = {};
    var keys = Object.keys(headers || {});
    for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var lower = k.toLowerCase();
        if (
            lower === 'x-frame-options' ||
            lower === 'content-security-policy' ||
            lower === 'content-security-policy-report-only' ||
            lower === 'x-content-security-policy' ||
            lower === 'x-webkit-csp' ||
            lower === 'cross-origin-embedder-policy' ||
            lower === 'cross-origin-opener-policy' ||
            lower === 'cross-origin-resource-policy' ||
            lower === 'strict-transport-security' ||
            lower === 'content-encoding' ||
            lower === 'content-length' ||
            lower === 'transfer-encoding' ||
            lower === 'connection' ||
            lower === 'alt-svc'
        ) {
            continue;
        }
        if (lower === 'set-cookie') {
            clean[k] = sanitizeSetCookie(headers[k]);
            continue;
        }
        clean[k] = headers[k];
    }
    return clean;
}

function buildInjectedBridgeScript(targetUrl, proxyOrigin) {
    var safeTarget = JSON.stringify(targetUrl);
    var safeProxy = JSON.stringify(proxyOrigin);

    return (
        '<script data-tv-proxy-bridge="1">(function(){' +
        'var TARGET_URL=' + safeTarget + ';' +
        'var PROXY_ORIGIN=' + safeProxy + ';' +
        'var TARGET_ORIGIN="";' +
        'try{var tu=new URL(TARGET_URL);TARGET_ORIGIN=tu.origin;}catch(e){}' +
        'function isAlreadyProxied(s){' +
            'return s.indexOf(PROXY_ORIGIN+"/raw?")===0||s.indexOf(PROXY_ORIGIN+"/proxy?")===0||s.indexOf(PROXY_ORIGIN+"/health")===0;' +
        '}' +
        'function toAbs(u){' +
            'if(!u)return u;' +
            'var s=String(u);' +
            'if(isAlreadyProxied(s))return s;' +
            'if(s.indexOf(PROXY_ORIGIN+"/")===0&&TARGET_ORIGIN){' +
                'return TARGET_ORIGIN+s.slice(PROXY_ORIGIN.length);' +
            '}' +
            'if(/^https?:\\/\\/127\\.0\\.0\\.1:\\d+\\//i.test(s)&&TARGET_ORIGIN){' +
                'return s.replace(/^https?:\\/\\/127\\.0\\.0\\.1:\\d+/i,TARGET_ORIGIN);' +
            '}' +
            'try{return new URL(s,TARGET_URL).href;}catch(e){return s;}' +
        '}' +
        'function shouldRawProxy(abs){' +
            'if(!abs||!/^https?:\\/\\//i.test(abs))return false;' +
            'if(isAlreadyProxied(abs))return false;' +
            'if(/\\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|eot|css)(\\?|$)/i.test(abs))return false;' +
            'return true;' +
        '}' +
        'function wrapRaw(u){' +
            'var abs=toAbs(u);' +
            'if(!shouldRawProxy(abs))return abs;' +
            'return PROXY_ORIGIN+"/raw?url="+encodeURIComponent(abs)+"&referer="+encodeURIComponent(TARGET_URL);' +
        '}' +
        'function isGoogleAuthEndpoint(u){' +
            'if(!u)return false;' +
            'return /^https?:\\/\\/accounts\\.google\\.com\\/(o\\/oauth2|gsi\\/|signin|ServiceLogin|v3\\/signin)/i.test(String(u));' +
        '}' +
        'function wrapFrame(u){' +
            'var abs=toAbs(u);' +
            'if(!abs||!/^https?:\\/\\//i.test(abs)||isAlreadyProxied(abs)||isGoogleAuthEndpoint(abs))return u;' +
            'return PROXY_ORIGIN+"/proxy?url="+encodeURIComponent(abs)+"&referer="+encodeURIComponent(TARGET_URL);' +
        '}' +
        // Intercept third-party website Google OAuth popups (which Google blocks on 127.0.0.1 with Error 400: origin_mismatch)
        // and delegate cleanly to parent TV App so user can open the authentic HTTPS domain directly!
        'if(window.open){' +
            'var origWinOpen=window.open;' +
            'window.open=function(u,name,specs){' +
                'var absOpen=toAbs(u);' +
                'if(isGoogleAuthEndpoint(absOpen)){' +
                    'try{window.parent.postMessage({type:"tv-site-google-login-intercepted",siteUrl:TARGET_URL,authUrl:absOpen},"*");}catch(e){}' +
                    'return {closed:false,close:function(){this.closed=true;},focus:function(){},postMessage:function(){}};' +
                '}' +
                'return origWinOpen.apply(this,arguments);' +
            '};' +
        '}' +
        // 0. Patch History pushState & replaceState so Next.js / React / Vue SPAs (e.g. tv360.vn) never throw cross-origin SecurityError due to <base href>!
        'if(window.history){' +
            '["pushState","replaceState"].forEach(function(fn){' +
                'var orig=window.history[fn];' +
                'if(typeof orig!=="function")return;' +
                'window.history[fn]=function(state,title,url){' +
                    'var safeUrl=PROXY_ORIGIN+window.location.pathname+window.location.search;' +
                    'if(url!==undefined&&url!==null&&String(url)!==""){' +
                        'var rawStr=String(url);' +
                        'if(isAlreadyProxied(rawStr)){' +
                            'safeUrl=rawStr;' +
                        '}else{' +
                            'var abs=toAbs(rawStr);' +
                            'if(abs&&/^https?:\\/\\//i.test(abs)){' +
                                'TARGET_URL=abs;' +
                                'safeUrl=PROXY_ORIGIN+"/proxy?url="+encodeURIComponent(abs)+"&referer="+encodeURIComponent(TARGET_ORIGIN+"/");' +
                                'try{window.parent.postMessage({type:"tv-proxy-navigated",url:abs},"*");}catch(e){}' +
                            '}' +
                        '}' +
                    '}' +
                    'try{return orig.call(this,state,title,safeUrl);}catch(err){return;}' +
                '};' +
            '});' +
        '}' +
        // 1. Hook fetch() so cross-origin AJAX (Halim player.php, StreamFree, TV360 API, Next.js _next/data) avoids CORS
        'if(window.fetch){' +
            'var origFetch=window.fetch;' +
            'window.fetch=function(input,init){' +
                'try{' +
                    'if(typeof input==="string"){input=wrapRaw(input);}' +
                    'else if(input&&input.url){input=new Request(wrapRaw(input.url),input);}' +
                '}catch(e){}' +
                'return origFetch.call(this,input,init);' +
            '};' +
        '}' +
        // 2. Hook XMLHttpRequest.open (jQuery.ajax, Axios, HLS/JWPlayer XHR loaders)
        'if(window.XMLHttpRequest){' +
            'var origOpen=XMLHttpRequest.prototype.open;' +
            'XMLHttpRequest.prototype.open=function(method,url){' +
                'var args=Array.prototype.slice.call(arguments);' +
                'try{if(typeof url==="string"){args[1]=wrapRaw(url);}}catch(e){}' +
                'return origOpen.apply(this,args);' +
            '};' +
        '}' +
        // 3. Rewrite child <iframe src="..."> dynamically (e.g. embed video frames with Referer requirement)
        //    and guard Google Identity Services (accounts.google.com/gsi/) button iframes from 127.0.0.1 origin_mismatch popups
        'function findGuardedGsiIframeAt(x,y,targetEl){' +
            'var gFrames=document.querySelectorAll("iframe[data-tv-gsi-guarded=\\"1\\"]");' +
            'for(var i=0;i<gFrames.length;i++){' +
                'var gf=gFrames[i];' +
                'if(targetEl&&targetEl.querySelector&&targetEl.querySelector("iframe[data-tv-gsi-guarded=\\"1\\"]")===gf)return gf;' +
                'var r=gf.getBoundingClientRect();' +
                'if(r.width>0&&r.height>0&&x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom)return gf;' +
            '}' +
            'return null;' +
        '}' +
        'function patchIframes(root){' +
            'if(!root||!root.querySelectorAll)return;' +
            'var frames=root.querySelectorAll("iframe[src]");' +
            'for(var i=0;i<frames.length;i++){' +
                'var s=frames[i].getAttribute("src");' +
                'if(!s||s==="about:blank"||/^javascript:/i.test(s)||/^blob:/i.test(s))continue;' +
                'var absSrc=toAbs(s);' +
                'if(isGoogleAuthEndpoint(absSrc)){' +
                    'if(/^https?:\\/\\/accounts\\.google\\.com\\/gsi\\/button/i.test(absSrc)&&frames[i].getAttribute("data-tv-gsi-guarded")!=="1"){' +
                        'frames[i].setAttribute("data-tv-gsi-guarded","1");' +
                        'try{frames[i].style.pointerEvents="none";if(frames[i].parentElement)frames[i].parentElement.style.cursor="pointer";}catch(e){}' +
                    '}' +
                    'continue;' +
                '}' +
                'if(!isAlreadyProxied(s)){' +
                    'frames[i].setAttribute("src",wrapFrame(s));' +
                '}' +
            '}' +
        '}' +
        'if(window.MutationObserver){' +
            'var mo=new MutationObserver(function(){patchIframes(document);});' +
            'mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["src"]});' +
        '}' +
        'document.addEventListener("DOMContentLoaded",function(){patchIframes(document);});' +
        // 4. Intercept clicks on guarded Google Sign-In buttons or plain links
        'document.addEventListener("click",function(e){' +
            'var gsiHit=findGuardedGsiIframeAt(e.clientX||0,e.clientY||0,e.target);' +
            'if(gsiHit){' +
                'e.preventDefault();if(e.stopPropagation)e.stopPropagation();' +
                'try{window.parent.postMessage({type:"tv-site-google-login-intercepted",siteUrl:TARGET_URL,authUrl:gsiHit.getAttribute("src")||""},"*");}catch(err){}' +
                'return;' +
            '}' +
            'var a=e.target&&e.target.closest?e.target.closest("a[href]"):null;' +
            'if(!a)return;' +
            'var href=a.getAttribute("href");' +
            'if(!href||href.charAt(0)==="#"||/^javascript:/i.test(href))return;' +
            'var abs=toAbs(href);' +
            'if(isGoogleAuthEndpoint(abs)){' +
                'e.preventDefault();' +
                'try{window.parent.postMessage({type:"tv-site-google-login-intercepted",siteUrl:TARGET_URL,authUrl:abs},"*");}catch(err){}' +
                'return;' +
            '}' +
            'if(/^https?:\\/\\//i.test(abs)){' +
                'e.preventDefault();' +
                'var nextProxy=wrapFrame(abs);' +
                'try{window.parent.postMessage({type:"tv-proxy-navigated",url:abs},"*");}catch(err){}' +
                'window.location.assign(nextProxy);' +
            '}' +
        '},true);' +
        // 4b. Intercept GET <form> submissions & programmatic window.location / Navigation API escapes
        //     so <base href="https://..."> never kicks the iframe out to unproxied X-Frame-Options: DENY pages (e.g. www.dailymotion.com)!
        'document.addEventListener("submit",function(e){' +
            'var f=e.target;' +
            'if(!f||f.tagName!=="FORM")return;' +
            'var method=String(f.getAttribute("method")||"GET").toUpperCase();' +
            'if(method!=="GET")return;' +
            'var rawAct=f.getAttribute("action")||TARGET_URL;' +
            'if(/^javascript:/i.test(rawAct))return;' +
            'var absAct=toAbs(rawAct);' +
            'if(!absAct||!/^https?:\\/\\//i.test(absAct)||isAlreadyProxied(absAct))return;' +
            'e.preventDefault();' +
            'var pairs=[];' +
            'var els=f.elements||[];' +
            'for(var i=0;i<els.length;i++){' +
                'var el=els[i];' +
                'if(!el||!el.name||el.disabled)continue;' +
                'var t=(el.type||"").toLowerCase();' +
                'if((t==="checkbox"||t==="radio")&&!el.checked)continue;' +
                'pairs.push(encodeURIComponent(el.name)+"="+encodeURIComponent(el.value||""));' +
            '}' +
            'var dest=absAct+(pairs.length>0?((absAct.indexOf("?")===-1?"?":"&")+pairs.join("&")):"");' +
            'try{window.parent.postMessage({type:"tv-proxy-navigated",url:dest},"*");}catch(err){}' +
            'window.location.assign(wrapFrame(dest));' +
        '},true);' +
        'if(window.navigation&&typeof window.navigation.addEventListener==="function"){' +
            'window.navigation.addEventListener("navigate",function(ev){' +
                'try{' +
                    'if(!ev||!ev.cancelable||ev.hashChange||ev.downloadRequest!==null)return;' +
                    'var destUrl=(ev.destination&&ev.destination.url)?String(ev.destination.url):"";' +
                    'if(!destUrl||isAlreadyProxied(destUrl)||destUrl.indexOf(PROXY_ORIGIN+"/oauth/")===0)return;' +
                    'if(/^(javascript|about|blob|data):/i.test(destUrl))return;' +
                    'if(isGoogleAuthEndpoint(destUrl)){' +
                        'ev.preventDefault();' +
                        'try{window.parent.postMessage({type:"tv-site-google-login-intercepted",siteUrl:TARGET_URL,authUrl:destUrl},"*");}catch(e){}' +
                        'return;' +
                    '}' +
                    'var accidentalProxy=destUrl.match(/^https?:\\/\\/[^\\/]+(\\/(?:proxy|raw)\\?url=[\\s\\S]+)$/i);' +
                    'if(accidentalProxy){' +
                        'ev.preventDefault();' +
                        'window.location.replace(PROXY_ORIGIN+accidentalProxy[1]);' +
                        'return;' +
                    '}' +
                    'if(/^https?:\\/\\//i.test(destUrl)&&destUrl.indexOf(PROXY_ORIGIN+"/")!==0){' +
                        'ev.preventDefault();' +
                        'var proxiedDest=wrapFrame(destUrl);' +
                        'try{window.parent.postMessage({type:"tv-proxy-navigated",url:destUrl},"*");}catch(e){}' +
                        'window.location.replace(proxiedDest);' +
                    '}' +
                '}catch(err){}' +
            '});' +
        '}' +
        // 5. Virtual TV Remote Cursor & Scroll commands from parent TV App
        'var lastHoverEl=null;' +
        'window.addEventListener("message",function(e){' +
            'var d=e&&e.data;' +
            'if(!d||!d.type)return;' +
            'if(d.type==="tv-cursor-scroll"){' +
                'try{window.scrollBy({top:d.dy||0,left:d.dx||0,behavior:"smooth"});}catch(err){window.scrollBy(d.dx||0,d.dy||0);}' +
            '}else if(d.type==="tv-cursor-move"){' +
                'var el=document.elementFromPoint(d.x,d.y);' +
                'if(el!==lastHoverEl){' +
                    'if(lastHoverEl&&lastHoverEl.style){try{lastHoverEl.style.outline="";}catch(err){}}' +
                    'lastHoverEl=el;' +
                    'var clickable=el&&el.closest?el.closest("a,button,input,[role=button],[onclick],.halim-btn,.get-eps,video"):null;' +
                    'if(clickable&&clickable.style){lastHoverEl=clickable;try{clickable.style.outline="2px solid #E11D48";}catch(err){}}' +
                '}' +
            '}else if(d.type==="tv-cursor-click"){' +
                'var gsiCursorHit=findGuardedGsiIframeAt(d.x,d.y,null);' +
                'if(gsiCursorHit){' +
                    'try{window.parent.postMessage({type:"tv-site-google-login-intercepted",siteUrl:TARGET_URL,authUrl:gsiCursorHit.getAttribute("src")||""},"*");}catch(err){}' +
                    'return;' +
                '}' +
                'var target=document.elementFromPoint(d.x,d.y);' +
                'if(!target)return;' +
                'if(target.tagName==="IFRAME"){' +
                    'var tSrc=toAbs(target.getAttribute("src")||"");' +
                    'if(isGoogleAuthEndpoint(tSrc)){' +
                        'try{window.parent.postMessage({type:"tv-site-google-login-intercepted",siteUrl:TARGET_URL,authUrl:tSrc},"*");}catch(err){}' +
                        'return;' +
                    '}' +
                    'try{' +
                        'var r=target.getBoundingClientRect();' +
                        'target.contentWindow.postMessage({type:"tv-cursor-click",x:d.x-r.left,y:d.y-r.top},"*");' +
                    '}catch(err){}' +
                    'return;' +
                '}' +
                'var actionEl=(target.closest&&target.closest("a,button,input,select,textarea,[role=button],.halim-btn,.get-eps"))||target;' +
                'try{actionEl.focus();}catch(err){}' +
                '["mousedown","mouseup","click"].forEach(function(evName){' +
                    'try{actionEl.dispatchEvent(new MouseEvent(evName,{bubbles:true,cancelable:true,clientX:d.x,clientY:d.y}));}catch(err){}' +
                '});' +
                'if(actionEl.tagName==="VIDEO"){try{actionEl.paused?actionEl.play():actionEl.pause();}catch(err){}}' +
            '}else if(d.type==="tv-insite-search"&&d.query){' +
                'var qStr=String(d.query);' +
                'var sInput=document.querySelector("form input[type=search],form input[name=s],form input[name=q],form input[name=keyword],form input[name=k],form input[name=search],form input[name=tu-khoa],input[type=search]");' +
                'if(sInput){' +
                    'var sForm=sInput.form||(sInput.closest?sInput.closest("form"):null);' +
                    'if(sForm&&sInput.name){' +
                        'var rawAct=sForm.getAttribute("action")||window.location.pathname||"/";' +
                        'var absAct=toAbs(rawAct);' +
                        'var sep=absAct.indexOf("?")===-1?"?":"&";' +
                        'var targetSearchUrl=absAct+sep+encodeURIComponent(sInput.name)+"="+encodeURIComponent(qStr);' +
                        'try{window.parent.postMessage({type:"tv-insite-search-handled",reqId:d.reqId,url:targetSearchUrl},"*");}catch(err){}' +
                        'window.location.assign(wrapFrame(targetSearchUrl));' +
                        'return;' +
                    '}' +
                '}' +
                'try{window.parent.postMessage({type:"tv-insite-search-miss",reqId:d.reqId},"*");}catch(err){}' +
            '}else if(d.type==="tv-embed-cmd"){' +
                'var vid=document.querySelector("video");' +
                'var jw=(window.jwplayer&&typeof window.jwplayer==="function")?window.jwplayer():null;' +
                'if(d.cmd==="togglePlay"){' +
                    'if(vid){vid.paused?vid.play():vid.pause();}' +
                    'else if(jw&&jw.getState){jw.getState()==="playing"?jw.pause():jw.play();}' +
                '}else if(d.cmd==="play"){' +
                    'if(vid){vid.play();}else if(jw&&jw.play){jw.play();}' +
                '}else if(d.cmd==="pause"){' +
                    'if(vid){vid.pause();}else if(jw&&jw.pause){jw.pause();}' +
                '}else if(d.cmd==="seekTo"&&typeof d.value==="number"){' +
                    'if(vid){vid.currentTime=d.value;}else if(jw&&jw.seek){jw.seek(d.value);}' +
                '}else if(d.cmd==="seekBy"&&typeof d.value==="number"){' +
                    'if(vid&&isFinite(vid.duration)){vid.currentTime=Math.max(0,Math.min(vid.duration-1,(vid.currentTime||0)+d.value));}' +
                    'else if(jw&&jw.getPosition&&jw.seek){jw.seek(Math.max(0,jw.getPosition()+d.value));}' +
                '}else if(d.cmd==="setVolume"&&typeof d.value==="number"){' +
                    'if(vid){vid.muted=(d.value<=0);vid.volume=Math.max(0,Math.min(1,d.value/100));}' +
                    'else if(jw&&jw.setVolume){jw.setVolume(d.value);}' +
                '}else if(d.cmd==="setSpeed"&&typeof d.value==="number"){' +
                    'if(vid){vid.playbackRate=d.value;}' +
                '}else if(d.cmd==="setQuality"&&typeof d.value==="number"){' +
                    'if(jw&&jw.getQualityLevels&&jw.setCurrentQuality){' +
                        'var qls=jw.getQualityLevels()||[];var pick=-1;var bestH=-1;var lowIdx=0;var lowH=99999;' +
                        'for(var qi=0;qi<qls.length;qi++){' +
                            'var qh=qls[qi].height||parseInt(qls[qi].label,10)||0;' +
                            'if(qh>0&&qh<lowH){lowH=qh;lowIdx=qi;}' +
                            'if(qh>0&&qh<=d.value&&qh>bestH){bestH=qh;pick=qi;}' +
                        '}' +
                        'if(qls.length>1){jw.setCurrentQuality(pick!==-1?pick:lowIdx);}' +
                    '}' +
                '}' +
            '}' +
        '});' +
        // 6. Sync HTML5 <video> / JWPlayer state & auto-start when mounted inside TV Embed Player
        'var hookedVid=null;' +
        'setInterval(function(){' +
            'var v=document.querySelector("video");' +
            'if(v&&v!==hookedVid){' +
                'hookedVid=v;' +
                'v.addEventListener("ended",function(){try{window.parent.postMessage({type:"tv-embed-ended"},"*");}catch(e){}});' +
                'try{if(v.paused){var p=v.play();if(p&&p.catch)p.catch(function(){});}}catch(e){}' +
            '}' +
            'if(!v&&window.jwplayer&&typeof window.jwplayer==="function"){' +
                'try{var j=window.jwplayer();if(j&&j.getState&&j.getState()==="idle"&&j.play){j.play();}}catch(e){}' +
            '}' +
            'if(v){' +
                'try{window.parent.postMessage({type:"tv-embed-time",currentTime:v.currentTime||0,duration:isFinite(v.duration)?v.duration:0,paused:!!v.paused},"*");}catch(e){}' +
                'var s=v.currentSrc||v.src;' +
                'if(s&&/^https?:\\/\\//i.test(s)){' +
                    'try{window.parent.postMessage({type:"tv-proxy-video-found",url:s},"*");}catch(err){}' +
                '}' +
            '}' +
        '},1000);' +
        '})();</script>'
    );
}

function normalizeBaseHref(targetUrl) {
    var p = parseHttpUrl(targetUrl);
    if (!p) return targetUrl;
    return p.href;
}

function rewriteProxiedHtml(html, finalTargetUrl, proxyOrigin) {
    var normalizedBase = normalizeBaseHref(finalTargetUrl);
    var baseTag = '<base href="' + normalizedBase.replace(/"/g, '&quot;') + '" />';
    var bridge = buildInjectedBridgeScript(normalizedBase, proxyOrigin);

    // 1. Neutralize anti-iframe top checks (`window.top !== window.self`)
    // 2. Neutralize HTTP -> HTTPS force-upgrade checks (`window.location.protocol === "http:"` used by tv360.vn!)
    //    so pages served from http://127.0.0.1:8123 never redirect to https://127.0.0.1:8123 (ERR_SSL_PROTOCOL_ERROR)
    // 3. Strip inline <meta http-equiv="Content-Security-Policy"> & <meta http-equiv="X-Frame-Options"> tags
    var adjusted = String(html)
        .replace(/<meta[^>]+http-equiv=(["'])(?:content-security-policy|x-frame-options)\1[^>]*>/gi, '')
        .replace(/(<meta[^>]+http-equiv=(["'])refresh\2[^>]+content=(["'])[^"']*?\burl=)(https?:\/\/[^"'\s>]+)/gi, function (full, prefix, q1, q2, refreshUrl) {
            return prefix + proxyOrigin + '/proxy?url=' + encodeURIComponent(refreshUrl) + '&referer=' + encodeURIComponent(normalizedBase);
        })
        .replace(/window\.top\s*!==?\s*window\.self/g, 'false')
        .replace(/top\s*!==?\s*self/g, 'false')
        .replace(/self\s*!==?\s*top/g, 'false')
        .replace(/(?:window\.|document\.)?location\.protocol\s*===?\s*(["'])http:\1/g, 'false')
        .replace(/(["'])http:\1\s*===?\s*(?:window\.|document\.)?location\.protocol/g, 'false')
        .replace(/(?:window\.|document\.)?location\.protocol\s*!==?\s*(["'])https:\1/g, 'false')
        .replace(/(["'])https:\1\s*!==?\s*(?:window\.|document\.)?location\.protocol/g, 'false');

    // Rewrite static `<iframe src="https://...">` attributes already in server HTML (excluding Google Auth frames)
    adjusted = adjusted.replace(/<iframe([^>]*?)\ssrc=(["'])(https?:\/\/[^"']+)\2/gi, function (full, attrs, quote, srcUrl) {
        if (/^https?:\/\/accounts\.google\.com\//i.test(srcUrl)) {
            return full;
        }
        var wrapped = proxyOrigin + '/proxy?url=' + encodeURIComponent(srcUrl) + '&referer=' + encodeURIComponent(normalizedBase);
        return '<iframe' + attrs + ' src=' + quote + wrapped + quote;
    });

    var injection = baseTag + bridge;
    if (/<head[^>]*>/i.test(adjusted)) {
        return adjusted.replace(/<head[^>]*>/i, function (m) {
            return m + injection;
        });
    }
    return injection + adjusted;
}

function fetchUpstream(targetUrl, options, redirectCount, callback) {
    if (redirectCount > 5) {
        callback(new Error('Too many redirects'));
        return;
    }

    var parsed = parseHttpUrl(targetUrl);
    if (!parsed) {
        callback(new Error('Invalid target URL: ' + targetUrl));
        return;
    }

    var isHttps = parsed.protocol === 'https:';
    var transport = isHttps ? https : http;

    var refererToUse = options.referer || (parsed.origin + '/');
    var parsedRef = parseHttpUrl(refererToUse);
    var originToUse = parsedRef ? parsedRef.origin : parsed.origin;

    var reqHeaders = {
        'Host': parsed.host,
        'User-Agent': options.userAgent || DEFAULT_UA,
        'Accept': options.accept || '*/*',
        'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
        'Accept-Encoding': 'gzip, deflate',
        'Referer': refererToUse
    };

    var extraHdrs = options.extraHeaders || {};
    var extraKeys = Object.keys(extraHdrs);
    for (var eh = 0; eh < extraKeys.length; eh++) {
        reqHeaders[extraKeys[eh]] = extraHdrs[extraKeys[eh]];
    }

    if (options.sendOrigin || (options.method && options.method !== 'GET' && options.method !== 'HEAD')) {
        reqHeaders['Origin'] = originToUse;
    }
    if (options.method && options.method !== 'GET' && options.method !== 'HEAD') {
        if (options.contentType) {
            reqHeaders['Content-Type'] = options.contentType;
        }
    }
    if (options.body && options.body.length > 0) {
        reqHeaders['Content-Length'] = options.body.length;
    }
    if (options.cookie) {
        reqHeaders['Cookie'] = options.cookie;
    }

    var reqOpts = {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        servername: parsed.hostname,
        port: parsed.port,
        path: parsed.path,
        method: options.method || 'GET',
        headers: reqHeaders,
        rejectUnauthorized: false
    };

    var finished = false;
    function doneOnce(err, res, finalUrl) {
        if (finished) return;
        finished = true;
        callback(err, res, finalUrl);
    }

    var upstreamReq = transport.request(reqOpts, function (upstreamRes) {
        var status = upstreamRes.statusCode || 200;
        var loc = upstreamRes.headers && upstreamRes.headers.location;
        if ([301, 302, 303, 307, 308].indexOf(status) !== -1 && loc) {
            upstreamRes.resume();
            var redirectedUrl;
            try {
                redirectedUrl = urlMod.resolve(parsed.href, loc);
            } catch (e) {
                redirectedUrl = loc;
            }
            var nextMethod = status === 303 ? 'GET' : (options.method || 'GET');
            var nextOpts = cloneOptionsWith(options, {
                method: nextMethod,
                body: status === 303 ? null : options.body
            });
            finished = true;
            fetchUpstream(redirectedUrl, nextOpts, redirectCount + 1, callback);
            return;
        }

        doneOnce(null, upstreamRes, parsed.href);
    });

    if (typeof upstreamReq.setTimeout === 'function') {
        upstreamReq.setTimeout(18000, function () {
            if (typeof upstreamReq.abort === 'function') {
                upstreamReq.abort();
            } else if (typeof upstreamReq.destroy === 'function') {
                upstreamReq.destroy();
            }
            doneOnce(new Error('Upstream request timed out'));
        });
    }

    upstreamReq.on('error', function (err) {
        doneOnce(err);
    });

    if (options.body && options.body.length > 0) {
        upstreamReq.write(options.body);
    }
    upstreamReq.end();
}

function readDecompressedBuffer(upstreamRes, callback) {
    var encoding = String((upstreamRes.headers && upstreamRes.headers['content-encoding']) || '').toLowerCase();
    var stream = upstreamRes;
    if (encoding.indexOf('gzip') !== -1) {
        stream = upstreamRes.pipe(zlib.createGunzip());
    } else if (encoding.indexOf('deflate') !== -1) {
        stream = upstreamRes.pipe(zlib.createInflate());
    }

    var chunks = [];
    var totalBytes = 0;
    var done = false;
    stream.on('data', function (chunk) {
        if (done) return;
        totalBytes += chunk.length;
        if (totalBytes > MAX_HTML_BUFFER_BYTES) {
            done = true;
            try {
                if (typeof upstreamRes.destroy === 'function') upstreamRes.destroy();
            } catch (e) {}
            callback(new Error('Upstream HTML exceeded maximum safe TV memory buffer (8MB)'));
            return;
        }
        chunks.push(chunk);
    });
    stream.on('end', function () {
        if (done) return;
        done = true;
        callback(null, Buffer.concat(chunks));
    });
    stream.on('error', function (err) {
        if (done) return;
        done = true;
        callback(err);
    });
}

function collectRequestBody(req, callback) {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
        callback(null, null);
        return;
    }
    var chunks = [];
    var totalBytes = 0;
    var done = false;
    req.on('data', function (c) {
        if (done) return;
        totalBytes += c.length;
        if (totalBytes > MAX_REQ_BODY_BYTES) {
            done = true;
            callback(new Error('Request payload too large'));
            return;
        }
        chunks.push(c);
    });
    req.on('end', function () {
        if (done) return;
        done = true;
        callback(null, chunks.length > 0 ? Buffer.concat(chunks) : null);
    });
    req.on('error', function (err) {
        if (done) return;
        done = true;
        callback(err);
    });
}

function inferCatchAllUpstreamOrigin(req) {
    var ref = req.headers && req.headers['referer'];
    if (ref) {
        try {
            var parsedRef = urlMod.parse(ref, true);
            if (parsedRef && parsedRef.query && parsedRef.query.url) {
                var inner = parseHttpUrl(String(parsedRef.query.url));
                if (inner) return inner.origin;
            }
        } catch (e) {}
    }
    return lastActiveTargetOrigin || '';
}

function findMpegTsSyncOffset(buf) {
    if (!buf || buf.length < 188) return 0;
    if (buf[0] === 0x47 && (buf.length < 189 || buf[188] === 0x47)) {
        return 0;
    }
    if (buf.length >= 8) {
        var boxTag = String.fromCharCode(buf[4], buf[5], buf[6], buf[7]);
        if (
            boxTag === 'ftyp' ||
            boxTag === 'styp' ||
            boxTag === 'moof' ||
            boxTag === 'sidx' ||
            boxTag === 'mdat' ||
            boxTag === 'emsg'
        ) {
            return 0;
        }
    }
    var maxScan = Math.min(buf.length - 188, 8192);
    for (var i = 1; i <= maxScan; i++) {
        if (buf[i] !== 0x47) continue;
        if (i + 376 < buf.length) {
            if (buf[i + 188] === 0x47 && buf[i + 376] === 0x47) {
                return i;
            }
        } else if (i + 188 < buf.length) {
            if (buf[i + 188] === 0x47) {
                return i;
            }
        }
    }
    return 0;
}

function resolveHlsUriAgainstBase(basePlaylistUrl, rawUri) {
    var trimmed = String(rawUri || '').trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    try {
        return urlMod.resolve(basePlaylistUrl, trimmed);
    } catch (e) {
        return trimmed;
    }
}

function buildHlsProxyEndpoint(proxyOrigin, routePath, targetUrl, refererToPreserve) {
    var out = proxyOrigin + routePath + '?url=' + encodeURIComponent(targetUrl);
    if (refererToPreserve) {
        out += '&referer=' + encodeURIComponent(refererToPreserve);
    }
    return out;
}

function rewriteHlsPlaylist(m3u8Text, basePlaylistUrl, proxyOrigin, refererToPreserve) {
    if (!m3u8Text || typeof m3u8Text !== 'string') return '';
    var lines = m3u8Text.split(/\r?\n/);
    var outLines = [];
    var expectVariantPlaylist = false;

    for (var i = 0; i < lines.length; i++) {
        var rawLine = lines[i];
        var trimmed = rawLine.trim();
        if (!trimmed) {
            outLines.push(rawLine);
            continue;
        }

        if (trimmed.charAt(0) === '#') {
            var upperTag = trimmed.toUpperCase();
            if (upperTag.indexOf('#EXT-X-STREAM-INF') === 0) {
                expectVariantPlaylist = true;
            }

            if (trimmed.indexOf('URI="') !== -1) {
                var isKeyOrMap = (upperTag.indexOf('#EXT-X-KEY') === 0 || upperTag.indexOf('#EXT-X-MAP') === 0);
                var isSubMedia = (upperTag.indexOf('#EXT-X-MEDIA') === 0 && upperTag.indexOf('TYPE=SUBTITLES') !== -1);
                var rewrittenTag = trimmed.replace(/URI="([^"]+)"/gi, function (fullMatch, uriVal) {
                    var absAttrUri = resolveHlsUriAgainstBase(basePlaylistUrl, uriVal);
                    if (!/^https?:\/\//i.test(absAttrUri)) return fullMatch;
                    var attrRoute = '/hls.m3u8';
                    if (isKeyOrMap || (isSubMedia && /\.vtt(\?|#|$)/i.test(absAttrUri))) {
                        attrRoute = '/raw';
                    }
                    return 'URI="' + buildHlsProxyEndpoint(proxyOrigin, attrRoute, absAttrUri, refererToPreserve) + '"';
                });
                outLines.push(rewrittenTag);
            } else {
                outLines.push(trimmed);
            }
            continue;
        }

        var absUri = resolveHlsUriAgainstBase(basePlaylistUrl, trimmed);
        var isPlaylistUri = expectVariantPlaylist || /\.m3u8(\?|#|$)/i.test(absUri);
        expectVariantPlaylist = false;

        if (!/^https?:\/\//i.test(absUri)) {
            outLines.push(trimmed);
            continue;
        }

        var route = isPlaylistUri ? '/hls.m3u8' : '/hls-seg.ts';
        outLines.push(buildHlsProxyEndpoint(proxyOrigin, route, absUri, refererToPreserve));
    }

    return outLines.join('\n');
}

function handleHlsPlaylistRequest(req, res, targetUrl, customReferer, proxyOrigin) {
    var parsedTarget = parseHttpUrl(targetUrl);
    var effectiveRef = customReferer || (parsedTarget ? (parsedTarget.origin + '/') : '');

    fetchUpstream(targetUrl, {
        method: 'GET',
        referer: effectiveRef,
        sendOrigin: true,
        accept: 'application/vnd.apple.mpegurl, application/x-mpegURL, text/plain, */*'
    }, 0, function (err, upstreamRes, finalUrl) {
        if (err || !upstreamRes) {
            res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('HLS playlist upstream error: ' + String(err ? err.message : 'Unknown error'));
            return;
        }
        var status = upstreamRes.statusCode || 200;
        readDecompressedBuffer(upstreamRes, function (decErr, buf) {
            if (decErr || !buf) {
                res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('HLS playlist decompression error');
                return;
            }
            var rawText = buf.toString('utf8');
            setCorsHeaders(res, req.headers['origin'], req.headers['access-control-request-headers']);
            if (status >= 400 || rawText.indexOf('#EXTM3U') === -1) {
                res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
                res.end(rawText, 'utf8');
                return;
            }
            var rewritten = rewriteHlsPlaylist(rawText, finalUrl || targetUrl, proxyOrigin, effectiveRef);
            res.writeHead(200, {
                'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
                'Cache-Control': 'no-cache'
            });
            res.end(rewritten, 'utf8');
        });
    });
}

function handleHlsSegmentRequest(req, res, targetUrl, customReferer) {
    var parsedTarget = parseHttpUrl(targetUrl);
    var effectiveRef = customReferer || (parsedTarget ? (parsedTarget.origin + '/') : '');
    var fwdHeaders = extractForwardableClientHeaders(req.headers);
    var hasRangeRequest = !!(fwdHeaders['range'] || fwdHeaders['Range']);

    fetchUpstream(targetUrl, {
        method: 'GET',
        referer: effectiveRef,
        sendOrigin: true,
        accept: '*/*',
        extraHeaders: fwdHeaders
    }, 0, function (err, upstreamRes) {
        if (err || !upstreamRes) {
            res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('HLS segment upstream error: ' + String(err ? err.message : 'Unknown error'));
            return;
        }

        var status = upstreamRes.statusCode || 200;
        var safeHeaders = stripFrameBlockingHeaders(upstreamRes.headers);
        var headerKeys = Object.keys(safeHeaders);
        for (var h = 0; h < headerKeys.length; h++) {
            var hk = headerKeys[h];
            if (hk.toLowerCase() === 'content-type') continue;
            try {
                res.setHeader(hk, safeHeaders[hk]);
            } catch (e) {}
        }
        setCorsHeaders(res, req.headers['origin'], req.headers['access-control-request-headers']);

        var enc = String(upstreamRes.headers['content-encoding'] || '').toLowerCase();
        var stream = upstreamRes;
        if (enc.indexOf('gzip') !== -1) {
            stream = upstreamRes.pipe(zlib.createGunzip());
        } else if (enc.indexOf('deflate') !== -1) {
            stream = upstreamRes.pipe(zlib.createInflate());
        }

        if (status >= 400 || hasRangeRequest) {
            if (upstreamRes.headers['content-type']) {
                res.setHeader('Content-Type', upstreamRes.headers['content-type']);
            }
            res.writeHead(status);
            stream.on('error', function () { res.end(); }).pipe(res);
            return;
        }

        var headChunks = [];
        var headBytes = 0;
        var headerFlushed = false;
        var INSPECT_BYTES = 8400;

        function flushInspectedHead() {
            if (headerFlushed) return;
            headerFlushed = true;
            var headBuf = headChunks.length > 0 ? Buffer.concat(headChunks) : null;
            headChunks = [];
            if (!headBuf || headBuf.length === 0) {
                res.setHeader('Content-Type', upstreamRes.headers['content-type'] || 'video/mp2t');
                res.writeHead(status);
                return;
            }
            var tsOffset = findMpegTsSyncOffset(headBuf);
            var outHead = tsOffset > 0 ? headBuf.slice(tsOffset) : headBuf;
            var isTsPayload = outHead.length > 0 && outHead[0] === 0x47;
            res.setHeader('Content-Type', isTsPayload ? 'video/mp2t' : (upstreamRes.headers['content-type'] || 'application/octet-stream'));
            res.writeHead(status);
            if (outHead.length > 0) {
                res.write(outHead);
            }
        }

        stream.on('data', function (chunk) {
            if (!headerFlushed) {
                headChunks.push(chunk);
                headBytes += chunk.length;
                if (headBytes >= INSPECT_BYTES) {
                    flushInspectedHead();
                }
                return;
            }
            if (!res.write(chunk)) {
                stream.pause();
            }
        });

        res.on('drain', function () {
            if (headerFlushed && typeof stream.resume === 'function') {
                stream.resume();
            }
        });

        stream.on('end', function () {
            if (!headerFlushed) {
                flushInspectedHead();
            }
            res.end();
        });

        stream.on('error', function () {
            if (!headerFlushed) {
                res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
            }
            res.end();
        });
    });
}

function handleProxiedUpstreamRequest(req, res, targetUrl, customReferer, proxyOrigin, rewriteHtmlMode) {
    collectRequestBody(req, function (bodyErr, reqBody) {
        if (bodyErr) {
            res.writeHead(500);
            res.end('Request body read error');
            return;
        }

        fetchUpstream(targetUrl, {
            method: req.method,
            referer: customReferer,
            accept: req.headers['accept'] || '*/*',
            contentType: req.headers['content-type'] || '',
            cookie: req.headers['cookie'] || '',
            extraHeaders: extractForwardableClientHeaders(req.headers),
            body: reqBody
        }, 0, function (err, upstreamRes, finalUrl) {
            if (err || !upstreamRes) {
                res.writeHead(502, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end('<div style="background:#090C18;color:#F8FAFC;font-family:sans-serif;padding:32px;"><h2>Không thể kết nối tới máy chủ đích</h2><p>' + String(err ? err.message : 'Unknown error') + '</p></div>');
                return;
            }

            if (rewriteHtmlMode) {
                var parsedFinal = parseHttpUrl(finalUrl);
                if (parsedFinal) {
                    lastActiveTargetOrigin = parsedFinal.origin;
                }
            }

            var contentType = String(upstreamRes.headers['content-type'] || '');
            var safeHeaders = stripFrameBlockingHeaders(upstreamRes.headers);
            var headerKeys = Object.keys(safeHeaders);
            for (var h = 0; h < headerKeys.length; h++) {
                try {
                    res.setHeader(headerKeys[h], safeHeaders[headerKeys[h]]);
                } catch (e) {}
            }
            setCorsHeaders(res, req.headers['origin'], req.headers['access-control-request-headers']);

            var isHtml = contentType.toLowerCase().indexOf('text/html') !== -1;

            if (rewriteHtmlMode && isHtml) {
                readDecompressedBuffer(upstreamRes, function (decErr, buf) {
                    if (decErr) {
                        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
                        res.end('Decompression error: ' + decErr.message);
                        return;
                    }
                    var rawHtml = buf.toString('utf8');
                    var rewritten = rewriteProxiedHtml(rawHtml, finalUrl, proxyOrigin);
                    res.setHeader('Content-Type', 'text/html; charset=utf-8');
                    res.writeHead(upstreamRes.statusCode || 200);
                    res.end(rewritten, 'utf8');
                });
            } else {
                var enc = String(upstreamRes.headers['content-encoding'] || '').toLowerCase();
                res.writeHead(upstreamRes.statusCode || 200);
                if (enc.indexOf('gzip') !== -1) {
                    upstreamRes.pipe(zlib.createGunzip()).on('error', function () { res.end(); }).pipe(res);
                } else if (enc.indexOf('deflate') !== -1) {
                    upstreamRes.pipe(zlib.createInflate()).on('error', function () { res.end(); }).pipe(res);
                } else {
                    upstreamRes.pipe(res);
                }
            }
        });
    });
}

function isTrustedOtaControlRequest(req, actualPort) {
    var remoteAddr = String((req.socket && req.socket.remoteAddress) || (req.connection && req.connection.remoteAddress) || '');
    if (remoteAddr && remoteAddr !== '127.0.0.1' && remoteAddr !== '::1' && remoteAddr !== '::ffff:127.0.0.1') {
        return false;
    }
    if (String(req.headers['x-tv-ota-client'] || '') !== 'tv-movie-browser-shell') {
        return false;
    }
    var reqOrigin = String(req.headers['origin'] || '');
    var reqReferer = String(req.headers['referer'] || '');
    // Strictly block proxied third-party website iframes running on http://127.0.0.1:8123 from touching /__ota/*
    if ((reqOrigin && isSelfProxyTarget(reqOrigin, actualPort)) || (reqReferer && isSelfProxyTarget(reqReferer, actualPort))) {
        return false;
    }
    return true;
}

function applyOtaServiceHotpatch(code, versionStr) {
    if (!code || typeof code !== 'string' || code.length < 50) {
        throw new Error('Empty or invalid proxy service code');
    }
    var modObj = { exports: {} };
    var sandbox = {
        module: modObj,
        exports: modObj.exports,
        require: require,
        __filename: __filename,
        __dirname: __dirname,
        Buffer: Buffer,
        process: process,
        console: console,
        setTimeout: setTimeout,
        clearTimeout: clearTimeout,
        setInterval: setInterval,
        clearInterval: clearInterval,
        __TV_PROXY_DISABLE_AUTOSTART__: true
    };
    sandbox.global = sandbox;
    vm.runInNewContext(code, sandbox, { filename: 'ota-proxy-service.js', timeout: 4000 });
    var exported = sandbox.module && sandbox.module.exports;
    if (!exported || typeof exported.handleProxyHttpRequest !== 'function') {
        throw new Error('Hot-patched service module must export handleProxyHttpRequest');
    }
    activeOtaServiceDelegate = exported.handleProxyHttpRequest;
    activeOtaServiceVersion = String(versionStr || 'ota');
    return activeOtaServiceVersion;
}

function resetOtaServiceHotpatch() {
    activeOtaServiceDelegate = null;
    activeOtaServiceVersion = '';
}

function getActiveOtaServiceVersion() {
    return activeOtaServiceVersion || null;
}

function handleProxyHttpRequest(req, res, actualPort, runtimeMeta) {
    var parsedReq;
    try {
        parsedReq = urlMod.parse(req.url || '/', true);
    } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ status: 'error', message: 'Malformed request URL' }));
        return;
    }

    var pathname = parsedReq.pathname || '/';
    var query = parsedReq.query || {};
    var proxyOrigin = 'http://' + (req.headers.host || ('127.0.0.1:' + actualPort));
    var otaVer = (runtimeMeta && runtimeMeta.otaVersion) || activeOtaServiceVersion || null;

    if (pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
            status: 'ok',
            service: 'tv-movie-proxy',
            port: actualPort,
            node: process.version,
            otaVersion: otaVer
        }));
        return;
    }

    if (pathname === '/oauth/callback' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(buildOauthCallbackHtml(), 'utf8');
        return;
    }

    if (pathname === '/oauth/token-relay' && req.method === 'POST') {
        collectRequestBody(req, function (bErr, bodyBuf) {
            if (bErr || !bodyBuf) {
                res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
                res.end(JSON.stringify({ status: 'error', message: 'Invalid OAuth payload' }));
                return;
            }
            cleanupExpiredOauthTokens();
            try {
                var parsedBody = JSON.parse(bodyBuf.toString('utf8'));
                var stKey = String(parsedBody.state || '').trim();
                if (stKey) {
                    var existingKeys = Object.keys(oauthPendingTokens);
                    while (existingKeys.length >= 12) {
                        delete oauthPendingTokens[existingKeys.shift()];
                    }
                    oauthPendingTokens[stKey] = {
                        accessToken: String(parsedBody.accessToken || ''),
                        expiresIn: parseInt(parsedBody.expiresIn || 3600, 10) || 3600,
                        error: String(parsedBody.error || ''),
                        ts: Date.now()
                    };
                }
                res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
                res.end(JSON.stringify({ status: 'ok' }));
            } catch (parseErr) {
                res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
                res.end(JSON.stringify({ status: 'error', message: 'Malformed JSON' }));
            }
        });
        return;
    }

    if (pathname === '/oauth/poll' && req.method === 'GET') {
        cleanupExpiredOauthTokens();
        var pollState = String(query.state || '').trim();
        if (!pollState || !Object.prototype.hasOwnProperty.call(oauthPendingTokens, pollState)) {
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify({ status: 'pending' }));
            return;
        }
        var record = oauthPendingTokens[pollState];
        delete oauthPendingTokens[pollState];
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        if (record.error) {
            res.end(JSON.stringify({ status: 'error', error: record.error }));
        } else {
            res.end(JSON.stringify({
                status: 'ok',
                accessToken: record.accessToken,
                expiresIn: record.expiresIn
            }));
        }
        return;
    }

    if (pathname === '/hls.m3u8' || pathname === '/hls' || pathname === '/hls-seg.ts' || pathname === '/hls-seg') {
        var hlsTargetUrl = query.url ? String(query.url) : '';
        var hlsReferer = query.referer ? String(query.referer) : '';
        if (!hlsTargetUrl || !/^https?:\/\//i.test(hlsTargetUrl)) {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ status: 'error', message: 'Missing or invalid HLS url query parameter' }));
            return;
        }
        if (isSelfProxyTarget(hlsTargetUrl, actualPort)) {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ status: 'error', message: 'Self-proxy loop blocked' }));
            return;
        }
        if (pathname === '/hls.m3u8' || pathname === '/hls') {
            handleHlsPlaylistRequest(req, res, hlsTargetUrl, hlsReferer, proxyOrigin);
        } else {
            handleHlsSegmentRequest(req, res, hlsTargetUrl, hlsReferer);
        }
        return;
    }

    if (pathname === '/raw' || pathname === '/proxy') {
        var targetUrl = query.url ? String(query.url) : '';
        var customReferer = query.referer ? String(query.referer) : '';
        if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ status: 'error', message: 'Missing or invalid url query parameter' }));
            return;
        }
        if (isSelfProxyTarget(targetUrl, actualPort)) {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ status: 'error', message: 'Self-proxy loop blocked' }));
            return;
        }
        if (pathname === '/proxy' && isGoogleAccountsUrl(targetUrl)) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
            res.end(buildExternalGoogleAuthInterceptHtml(customReferer, targetUrl), 'utf8');
            return;
        }
        handleProxiedUpstreamRequest(req, res, targetUrl, customReferer, proxyOrigin, pathname === '/proxy');
        return;
    }

    // Catch-all fallback for root-relative SPA assets, APIs, Next.js `/_next/...`, `/favicon.ico`, or direct routes
    var fallbackOrigin = inferCatchAllUpstreamOrigin(req);
    if (fallbackOrigin) {
        var catchAllTarget = fallbackOrigin + (req.url || '/');
        var acceptHdr = String(req.headers['accept'] || '').toLowerCase();
        var wantsHtmlDoc = req.method === 'GET' && acceptHdr.indexOf('text/html') !== -1;
        handleProxiedUpstreamRequest(req, res, catchAllTarget, fallbackOrigin + '/', proxyOrigin, wantsHtmlDoc);
        return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: 'not_found' }));
}

function createProxyHttpServer(port) {
    var listenPort = (typeof port === 'number') ? port : DEFAULT_PORT;

    var srv = http.createServer(function (req, res) {
        var actualPort = (srv.address() && srv.address().port) || listenPort || DEFAULT_PORT;
        setCorsHeaders(res, req.headers['origin'], req.headers['access-control-request-headers']);
        if (req.method === 'OPTIONS') {
            res.writeHead(204);
            res.end();
            return;
        }

        var rawPath = '/';
        try {
            rawPath = urlMod.parse(req.url || '/').pathname || '/';
        } catch (e) {}

        // Local-only OTA hot-patch control endpoints (permanently anchored in outer .wgt shell)
        if (rawPath === '/__ota/hotpatch' || rawPath === '/__ota/reset') {
            if (req.method !== 'POST' || !isTrustedOtaControlRequest(req, actualPort)) {
                res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
                res.end(JSON.stringify({ status: 'error', message: 'Forbidden OTA control request' }));
                return;
            }
            if (rawPath === '/__ota/reset') {
                resetOtaServiceHotpatch();
                res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
                res.end(JSON.stringify({ status: 'ok', otaVersion: null }));
                return;
            }
            collectRequestBody(req, function (bErr, bodyBuf) {
                if (bErr || !bodyBuf) {
                    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
                    res.end(JSON.stringify({ status: 'error', message: 'Invalid OTA hotpatch body' }));
                    return;
                }
                try {
                    var payload = JSON.parse(bodyBuf.toString('utf8'));
                    var appliedVer = applyOtaServiceHotpatch(payload.code, payload.version);
                    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
                    res.end(JSON.stringify({ status: 'ok', otaVersion: appliedVer }));
                } catch (patchErr) {
                    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
                    res.end(JSON.stringify({ status: 'error', message: String((patchErr && patchErr.message) || 'Hotpatch failed') }));
                }
            });
            return;
        }

        if (activeOtaServiceDelegate) {
            try {
                activeOtaServiceDelegate(req, res, actualPort, { otaVersion: activeOtaServiceVersion });
                return;
            } catch (delegateErr) {
                console.error('[TVMovieProxy] Hot-patched delegate threw error, falling back to factory handler:', delegateErr);
                resetOtaServiceHotpatch();
            }
        }

        handleProxyHttpRequest(req, res, actualPort, { otaVersion: null });
    });

    return srv;
}

function startProxyServer(port, callback) {
    var targetPort = (typeof port === 'number') ? port : DEFAULT_PORT;
    if (serverInstance && serverInstance.listening) {
        if (callback) callback(null, serverInstance);
        return serverInstance;
    }

    var srv = createProxyHttpServer(targetPort);
    srv.on('error', function (err) {
        if (err && err.code === 'EADDRINUSE') {
            console.log('[TVMovieProxy] Port ' + targetPort + ' already active.');
            if (callback) callback(null, null);
        } else {
            console.error('[TVMovieProxy] Server error:', err);
            if (callback) callback(err);
        }
    });

    srv.listen(targetPort, '127.0.0.1', function () {
        serverInstance = srv;
        var boundPort = (srv.address() && srv.address().port) || targetPort;
        console.log('[TVMovieProxy] Listening on http://127.0.0.1:' + boundPort);
        if (callback) callback(null, srv);
    });

    return srv;
}

function stopProxyServer(callback) {
    if (!serverInstance) {
        if (callback) callback();
        return;
    }
    var s = serverInstance;
    serverInstance = null;
    try {
        s.close(function () {
            if (callback) callback();
        });
    } catch (e) {
        if (callback) callback();
    }
}

// Auto-start when run directly via `node service/proxy-service.js` OR loaded inside Tizen Web Service runtime
var disableAutostart = (typeof __TV_PROXY_DISABLE_AUTOSTART__ !== 'undefined' && __TV_PROXY_DISABLE_AUTOSTART__) ||
    (typeof global !== 'undefined' && global.__TV_PROXY_DISABLE_AUTOSTART__);
if (!disableAutostart && (require.main === module || (typeof tizen !== 'undefined'))) {
    startProxyServer(DEFAULT_PORT);
}

module.exports = {
    DEFAULT_PORT: DEFAULT_PORT,
    MAX_HTML_BUFFER_BYTES: MAX_HTML_BUFFER_BYTES,
    parseHttpUrl: parseHttpUrl,
    isSelfProxyTarget: isSelfProxyTarget,
    startProxyServer: startProxyServer,
    stopProxyServer: stopProxyServer,
    handleProxyHttpRequest: handleProxyHttpRequest,
    applyOtaServiceHotpatch: applyOtaServiceHotpatch,
    resetOtaServiceHotpatch: resetOtaServiceHotpatch,
    getActiveOtaServiceVersion: getActiveOtaServiceVersion,
    rewriteProxiedHtml: rewriteProxiedHtml,
    rewriteHlsPlaylist: rewriteHlsPlaylist,
    findMpegTsSyncOffset: findMpegTsSyncOffset,
    stripFrameBlockingHeaders: stripFrameBlockingHeaders,
    // Samsung Tizen Web Service standard lifecycle callbacks
    onStart: function () {
        startProxyServer(DEFAULT_PORT);
    },
    onRequest: function () {
        startProxyServer(DEFAULT_PORT);
    },
    onStop: function () {
        stopProxyServer();
    },
    onExit: function () {
        stopProxyServer();
    }
};
