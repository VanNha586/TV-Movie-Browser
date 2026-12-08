'use strict';

/**
 * TV Movie Browser — Local Background HTTP Proxy & Source Relay Service
 * Runs both:
 *  1) Inside Samsung Tizen TV as a <tizen:service> (Node.js background service on 127.0.0.1:8123)
 *  2) On Windows/macOS/Linux PC via `node service/proxy-service.js` for desktop browser testing
 *
 * Capabilities:
 *  - GET /health             -> Health check JSON
 *  - ALL /raw?url=...        -> CORS-enabled raw HTTP/HTTPS relay with custom Referer/Origin support
 *  - GET /proxy?url=...      -> HTML Reverse Proxy that strips X-Frame-Options & CSP frame-ancestors,
 *                               injects <base href>, XHR/fetch/iframe proxy hooks, and Virtual TV Cursor bridge
 */

var http = require('http');
var https = require('https');
var urlMod = require('url');
var zlib = require('zlib');

var DEFAULT_PORT = 8123;
var DEFAULT_UA = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) 108.0.5359.1/8.0 TV Safari/537.36';

var serverInstance = null;

function setCorsHeaders(res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, HEAD');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Expose-Headers', '*');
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
            lower === 'cross-origin-embedder-policy' ||
            lower === 'cross-origin-opener-policy' ||
            lower === 'cross-origin-resource-policy' ||
            lower === 'content-encoding' ||
            lower === 'content-length' ||
            lower === 'transfer-encoding' ||
            lower === 'connection'
        ) {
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
        'try{TARGET_ORIGIN=new URL(TARGET_URL).origin;}catch(e){}' +
        'function toAbs(u){try{return new URL(u,TARGET_URL).href;}catch(e){return u;}}' +
        'function shouldRawProxy(abs){' +
            'if(!abs||!/^https?:\\/\\//i.test(abs))return false;' +
            'if(abs.indexOf(PROXY_ORIGIN)===0)return false;' +
            'if(/\\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|css)(\\?|$)/i.test(abs))return false;' +
            'return true;' +
        '}' +
        'function wrapRaw(u){' +
            'var abs=toAbs(u);' +
            'if(!shouldRawProxy(abs))return abs;' +
            'return PROXY_ORIGIN+"/raw?url="+encodeURIComponent(abs)+"&referer="+encodeURIComponent(TARGET_URL);' +
        '}' +
        'function wrapFrame(u){' +
            'var abs=toAbs(u);' +
            'if(!abs||!/^https?:\\/\\//i.test(abs)||abs.indexOf(PROXY_ORIGIN)===0)return u;' +
            'return PROXY_ORIGIN+"/proxy?url="+encodeURIComponent(abs)+"&referer="+encodeURIComponent(TARGET_URL);' +
        '}' +
        // 1. Hook fetch() so cross-origin AJAX (e.g. Halim player.php / StreamFree API) avoids CORS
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
        // 2. Hook XMLHttpRequest.open (jQuery.ajax, HLS/JWPlayer XHR loaders)
        'if(window.XMLHttpRequest){' +
            'var origOpen=XMLHttpRequest.prototype.open;' +
            'XMLHttpRequest.prototype.open=function(method,url){' +
                'var args=Array.prototype.slice.call(arguments);' +
                'try{if(typeof url==="string"){args[1]=wrapRaw(url);}}catch(e){}' +
                'return origOpen.apply(this,args);' +
            '};' +
        '}' +
        // 3. Rewrite child <iframe src="..."> dynamically (e.g. embed video frames with Referer requirement)
        'function patchIframes(root){' +
            'if(!root||!root.querySelectorAll)return;' +
            'var frames=root.querySelectorAll("iframe[src]");' +
            'for(var i=0;i<frames.length;i++){' +
                'var s=frames[i].getAttribute("src");' +
                'if(s&&s!=="about:blank"&&s.indexOf(PROXY_ORIGIN)!==0&&!/^javascript:/i.test(s)){' +
                    'frames[i].setAttribute("src",wrapFrame(s));' +
                '}' +
            '}' +
        '}' +
        'if(window.MutationObserver){' +
            'var mo=new MutationObserver(function(){patchIframes(document);});' +
            'mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["src"]});' +
        '}' +
        'document.addEventListener("DOMContentLoaded",function(){patchIframes(document);});' +
        // 4. Intercept link clicks so top-level browsing stays inside proxy iframe cleanly
        'document.addEventListener("click",function(e){' +
            'var a=e.target&&e.target.closest?e.target.closest("a[href]"):null;' +
            'if(!a)return;' +
            'var href=a.getAttribute("href");' +
            'if(!href||href.charAt(0)==="#"||/^javascript:/i.test(href))return;' +
            'var abs=toAbs(href);' +
            'if(/^https?:\\/\\//i.test(abs)){' +
                'e.preventDefault();' +
                'var nextProxy=wrapFrame(abs);' +
                'try{window.parent.postMessage({type:"tv-proxy-navigated",url:abs},"*");}catch(err){}' +
                'window.location.assign(nextProxy);' +
            '}' +
        '},true);' +
        // 5. Virtual TV Remote Cursor & Scroll commands from parent TV App
        'var lastHoverEl=null;' +
        'window.addEventListener("message",function(e){' +
            'var d=e&&e.data;' +
            'if(!d||!d.type)return;' +
            'if(d.type==="tv-cursor-scroll"){' +
                'window.scrollBy({top:d.dy||0,left:d.dx||0,behavior:"smooth"});' +
            '}else if(d.type==="tv-cursor-move"){' +
                'var el=document.elementFromPoint(d.x,d.y);' +
                'if(el!==lastHoverEl){' +
                    'if(lastHoverEl&&lastHoverEl.style){try{lastHoverEl.style.outline="";}catch(err){}}' +
                    'lastHoverEl=el;' +
                    'var clickable=el&&el.closest?el.closest("a,button,input,[onclick],.halim-btn,.get-eps,video"):null;' +
                    'if(clickable&&clickable.style){lastHoverEl=clickable;try{clickable.style.outline="2px solid #E11D48";}catch(err){}}' +
                '}' +
            '}else if(d.type==="tv-cursor-click"){' +
                'var target=document.elementFromPoint(d.x,d.y);' +
                'if(!target)return;' +
                'if(target.tagName==="IFRAME"){' +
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

function rewriteProxiedHtml(html, finalTargetUrl, proxyOrigin) {
    var baseTag = '<base href="' + finalTargetUrl.replace(/"/g, '&quot;') + '" />';
    var bridge = buildInjectedBridgeScript(finalTargetUrl, proxyOrigin);

    // Neutralize basic anti-iframe top checks (`window.top !== window.self`) without breaking page logic
    var adjusted = String(html)
        .replace(/window\.top\s*!==?\s*window\.self/g, 'false')
        .replace(/top\s*!==?\s*self/g, 'false')
        .replace(/self\s*!==?\s*top/g, 'false');

    // Rewrite static `<iframe src="https://...">` attributes already in server HTML
    adjusted = adjusted.replace(/<iframe([^>]*?)\ssrc=(["'])(https?:\/\/[^"']+)\2/gi, function (full, attrs, quote, srcUrl) {
        var wrapped = proxyOrigin + '/proxy?url=' + encodeURIComponent(srcUrl) + '&referer=' + encodeURIComponent(finalTargetUrl);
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

    var parsed;
    try {
        parsed = new urlMod.URL(targetUrl);
    } catch (e) {
        callback(new Error('Invalid target URL: ' + targetUrl));
        return;
    }

    var isHttps = parsed.protocol === 'https:';
    var transport = isHttps ? https : http;

    var refererToUse = options.referer || (parsed.protocol + '//' + parsed.host + '/');
    var originToUse = '';
    try {
        originToUse = new urlMod.URL(refererToUse).origin;
    } catch (e) {
        originToUse = parsed.protocol + '//' + parsed.host;
    }

    var reqHeaders = {
        'User-Agent': options.userAgent || DEFAULT_UA,
        'Accept': options.accept || '*/*',
        'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
        'Accept-Encoding': 'gzip, deflate',
        'Referer': refererToUse
    };

    if (options.method && options.method !== 'GET' && options.method !== 'HEAD') {
        reqHeaders['Origin'] = originToUse;
        if (options.contentType) {
            reqHeaders['Content-Type'] = options.contentType;
        }
    }
    if (options.cookie) {
        reqHeaders['Cookie'] = options.cookie;
    }

    var reqOpts = {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (isHttps ? 443 : 80),
        path: parsed.pathname + parsed.search,
        method: options.method || 'GET',
        headers: reqHeaders,
        timeout: 18000,
        rejectUnauthorized: false
    };

    var upstreamReq = transport.request(reqOpts, function (upstreamRes) {
        var status = upstreamRes.statusCode || 200;
        var loc = upstreamRes.headers && upstreamRes.headers.location;
        if ([301, 302, 303, 307, 308].indexOf(status) !== -1 && loc) {
            upstreamRes.resume();
            var redirectedUrl;
            try {
                redirectedUrl = new urlMod.URL(loc, targetUrl).href;
            } catch (e) {
                redirectedUrl = loc;
            }
            var nextMethod = status === 303 ? 'GET' : (options.method || 'GET');
            fetchUpstream(redirectedUrl, Object.assign({}, options, { method: nextMethod, body: status === 303 ? null : options.body }), redirectCount + 1, callback);
            return;
        }

        callback(null, upstreamRes, targetUrl);
    });

    upstreamReq.on('timeout', function () {
        upstreamReq.destroy(new Error('Upstream request timed out'));
    });

    upstreamReq.on('error', function (err) {
        callback(err);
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
    stream.on('data', function (chunk) { chunks.push(chunk); });
    stream.on('end', function () {
        callback(null, Buffer.concat(chunks));
    });
    stream.on('error', function (err) {
        callback(err);
    });
}

function collectRequestBody(req, callback) {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
        callback(null, null);
        return;
    }
    var chunks = [];
    req.on('data', function (c) { chunks.push(c); });
    req.on('end', function () {
        callback(null, chunks.length > 0 ? Buffer.concat(chunks) : null);
    });
    req.on('error', function (err) {
        callback(err);
    });
}

function createProxyHttpServer(port) {
    var listenPort = (typeof port === 'number') ? port : DEFAULT_PORT;

    var srv = http.createServer(function (req, res) {
        var actualPort = (srv.address() && srv.address().port) || listenPort || DEFAULT_PORT;
        setCorsHeaders(res);
        if (req.method === 'OPTIONS') {
            res.writeHead(204);
            res.end();
            return;
        }

        var parsedReq;
        try {
            parsedReq = new urlMod.URL(req.url, 'http://127.0.0.1:' + actualPort);
        } catch (e) {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ status: 'error', message: 'Malformed request URL' }));
            return;
        }

        var pathname = parsedReq.pathname;
        var proxyOrigin = 'http://' + (req.headers.host || ('127.0.0.1:' + actualPort));

        if (pathname === '/health') {
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({
                status: 'ok',
                service: 'tv-movie-proxy',
                port: actualPort
            }));
            return;
        }

        if (pathname === '/raw' || pathname === '/proxy') {
            var targetUrl = parsedReq.searchParams.get('url');
            var customReferer = parsedReq.searchParams.get('referer') || '';
            if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
                res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
                res.end(JSON.stringify({ status: 'error', message: 'Missing or invalid url query parameter' }));
                return;
            }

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
                    body: reqBody
                }, 0, function (err, upstreamRes, finalUrl) {
                    if (err || !upstreamRes) {
                        res.writeHead(502, { 'Content-Type': 'text/html; charset=utf-8' });
                        res.end('<div style="background:#090C18;color:#F8FAFC;font-family:sans-serif;padding:32px;"><h2>Không thể kết nối tới máy chủ đích</h2><p>' + String(err ? err.message : 'Unknown error') + '</p></div>');
                        return;
                    }

                    var contentType = String(upstreamRes.headers['content-type'] || '');
                    var safeHeaders = stripFrameBlockingHeaders(upstreamRes.headers);
                    var headerKeys = Object.keys(safeHeaders);
                    for (var h = 0; h < headerKeys.length; h++) {
                        try {
                            res.setHeader(headerKeys[h], safeHeaders[headerKeys[h]]);
                        } catch (e) {}
                    }
                    setCorsHeaders(res);

                    var isHtml = contentType.toLowerCase().indexOf('text/html') !== -1;

                    // Rewrite HTML only for /proxy endpoint; stream or buffer /raw cleanly
                    if (pathname === '/proxy' && isHtml) {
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
                        // For /raw (JSON, HTML for adapter, M3U8, TS segments, images, MP4), decompress if encoded so browser fetch() reads plain UTF-8/bytes cleanly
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
            return;
        }

        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ status: 'not_found' }));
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
if (require.main === module || (typeof tizen !== 'undefined')) {
    startProxyServer(DEFAULT_PORT);
}

module.exports = {
    DEFAULT_PORT: DEFAULT_PORT,
    startProxyServer: startProxyServer,
    stopProxyServer: stopProxyServer,
    rewriteProxiedHtml: rewriteProxiedHtml,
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
