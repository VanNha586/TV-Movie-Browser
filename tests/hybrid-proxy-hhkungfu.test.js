'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');
var http = require('http');
var zlib = require('zlib');

var proxyService = require('../service/proxy-service.js');

/* ==========================================================================
   Helper: Simple HTTP GET client returning { statusCode, headers, body }
   ========================================================================== */
function httpGet(url, customHeaders) {
    var parsed = proxyService.parseHttpUrl(url);
    return new Promise(function (resolve, reject) {
        http.get({
            hostname: parsed.hostname,
            port: parsed.port,
            path: parsed.path,
            headers: customHeaders || {}
        }, function (res) {
            var chunks = [];
            res.on('data', function (c) { chunks.push(c); });
            res.on('end', function () {
                resolve({
                    statusCode: res.statusCode,
                    headers: res.headers,
                    body: Buffer.concat(chunks).toString('utf8')
                });
            });
        }).on('error', reject);
    });
}

function httpGetBuffer(url, customHeaders) {
    var parsed = proxyService.parseHttpUrl(url);
    return new Promise(function (resolve, reject) {
        http.get({
            hostname: parsed.hostname,
            port: parsed.port,
            path: parsed.path,
            headers: customHeaders || {}
        }, function (res) {
            var chunks = [];
            res.on('data', function (c) { chunks.push(c); });
            res.on('end', function () {
                resolve({
                    statusCode: res.statusCode,
                    headers: res.headers,
                    buffer: Buffer.concat(chunks)
                });
            });
        }).on('error', reject);
    });
}

/* ==========================================================================
   PART 1: Unit & Live HTTP Integration Tests for service/proxy-service.js
   ========================================================================== */
async function runProxyServiceTests() {
    // Test 1: Tizen Web Service lifecycle exports
    assert.strictEqual(typeof proxyService.onStart, 'function', 'Must export Tizen onStart hook');
    assert.strictEqual(typeof proxyService.onRequest, 'function', 'Must export Tizen onRequest hook');
    assert.strictEqual(typeof proxyService.onStop, 'function', 'Must export Tizen onStop hook');
    assert.strictEqual(typeof proxyService.onExit, 'function', 'Must export Tizen onExit hook');

    // Test 2: stripFrameBlockingHeaders removes X-Frame-Options & CSP
    var dirtyHeaders = {
        'Content-Type': 'text/html; charset=UTF-8',
        'X-Frame-Options': 'SAMEORIGIN',
        'Content-Security-Policy': "frame-ancestors 'self'",
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Content-Encoding': 'gzip',
        'Cache-Control': 'max-age=60'
    };
    var cleanHeaders = proxyService.stripFrameBlockingHeaders(dirtyHeaders);
    assert.strictEqual(cleanHeaders['X-Frame-Options'], undefined, 'X-Frame-Options must be stripped');
    assert.strictEqual(cleanHeaders['Content-Security-Policy'], undefined, 'CSP must be stripped');
    assert.strictEqual(cleanHeaders['Cross-Origin-Opener-Policy'], undefined, 'COOP must be stripped');
    assert.strictEqual(cleanHeaders['Content-Encoding'], undefined, 'Content-Encoding must be stripped after decompression');
    assert.strictEqual(cleanHeaders['Content-Type'], 'text/html; charset=UTF-8', 'Content-Type must be preserved');
    assert.strictEqual(cleanHeaders['Cache-Control'], 'max-age=60', 'Cache-Control must be preserved');

    // Test 3: rewriteProxiedHtml injects <base>, bridge script, neutralizes top-frame busting, rewrites static iframes
    var sampleHtml =
        '<!DOCTYPE html><html><head><title>HHKungfu</title></head><body>' +
        '<script>if (window.top !== window.self) { location.href = "about:blank"; }</script>' +
        '<iframe class="player" src="https://streamfree.vip/embed/v/GWnjdMUj"></iframe>' +
        '</body></html>';
    var rewritten = proxyService.rewriteProxiedHtml(
        sampleHtml,
        'https://hhkungfu.ee/watch-thon-phe-tinh-khong/tap-253-sv1.html',
        'http://127.0.0.1:8123'
    );
    assert.ok(
        rewritten.indexOf('<base href="https://hhkungfu.ee/watch-thon-phe-tinh-khong/tap-253-sv1.html" />') !== -1,
        'Must inject <base href> pointing to final target URL'
    );
    assert.ok(
        rewritten.indexOf('data-tv-proxy-bridge="1"') !== -1,
        'Must inject TV proxy bridge script for Virtual Cursor & XHR/fetch relay'
    );
    assert.strictEqual(
        rewritten.indexOf('window.top !== window.self'),
        -1,
        'Must neutralize window.top !== window.self frame-buster'
    );
    assert.ok(
        rewritten.indexOf('http://127.0.0.1:8123/proxy?url=https%3A%2F%2Fstreamfree.vip%2Fembed%2Fv%2FGWnjdMUj&referer=https%3A%2F%2Fhhkungfu.ee%2Fwatch-thon-phe-tinh-khong%2Ftap-253-sv1.html') !== -1,
        'Must rewrite child <iframe src> through local proxy with Referer preserved'
    );

    // Test 3b: tv360.vn Next.js SPA regressions — neutralizes http->https suicide redirect, normalizes root <base href>, patches History API, sanitizes Set-Cookie, and preserves Node 4.4.3 compatibility
    var tv360Html =
        '<!DOCTYPE html><html lang="vi"><head><title>TV360</title>' +
        '<script>window.addEventListener("load", function(){ if (window.location.protocol === "http:") { window.location.replace("https:" + location.href.substring(window.location.protocol.length)); } });</script>' +
        '</head><body><div id="__next">TV360 Content</div></body></html>';
    var rewrittenTv360 = proxyService.rewriteProxiedHtml(tv360Html, 'https://tv360.vn', 'http://127.0.0.1:8123');
    assert.ok(
        rewrittenTv360.indexOf('<base href="https://tv360.vn/" />') !== -1,
        'Root domain https://tv360.vn must normalize <base href="https://tv360.vn/" /> with trailing slash'
    );
    assert.strictEqual(
        rewrittenTv360.indexOf('window.location.protocol === "http:"'),
        -1,
        'Must neutralize tv360.vn window.location.protocol === "http:" redirect that broke http://127.0.0.1:8123'
    );
    assert.ok(
        rewrittenTv360.indexOf('["pushState","replaceState"]') !== -1,
        'Injected bridge must patch history.pushState and history.replaceState for Next.js SPAs'
    );

    var cleanedCookieHeaders = proxyService.stripFrameBlockingHeaders({
        'Set-Cookie': 'NEXT_LOCALE=vi; Path=/; Domain=.tv360.vn; Secure; SameSite=None'
    });
    assert.strictEqual(
        cleanedCookieHeaders['Set-Cookie'].indexOf('Secure'),
        -1,
        'Set-Cookie must strip Secure flag so cookies work over http://127.0.0.1:8123'
    );

    // Node 4.4.3 compatibility audit on service/proxy-service.js
    var proxySrc = fs.readFileSync(path.join(__dirname, '..', 'service', 'proxy-service.js'), 'utf8');
    assert.strictEqual(/urlMod\.URL\b/.test(proxySrc), false, 'proxy-service.js must not use WHATWG url.URL (missing in Tizen Node 4.4.3)');
    assert.strictEqual(/URLSearchParams/.test(proxySrc), false, 'proxy-service.js must not use URLSearchParams (missing in Tizen Node 4.4.3)');
    assert.strictEqual(/Buffer\.from\s*\(/.test(proxySrc), false, 'proxy-service.js must not use Buffer.from(str) (breaks Tizen Node 4.4.3)');

    // Test 3c: Dailymotion SPA regressions — meta refresh rewrite, Navigation API escape guard & <base href> /proxy rescue
    var dmHtml =
        '<!DOCTYPE html><html><head>' +
        '<meta http-equiv="refresh" content="0;url=https://www.dailymotion.com/vn" />' +
        '</head><body><div>Dailymotion</div></body></html>';
    var rewrittenDm = proxyService.rewriteProxiedHtml(dmHtml, 'https://www.dailymotion.com/', 'http://127.0.0.1:8123');
    assert.ok(
        rewrittenDm.indexOf('http://127.0.0.1:8123/proxy?url=https%3A%2F%2Fwww.dailymotion.com%2Fvn') !== -1,
        'meta http-equiv="refresh" must be rewritten through local proxy to prevent X-Frame-Options: DENY escape'
    );
    assert.ok(
        rewrittenDm.indexOf('window.navigation.addEventListener("navigate"') !== -1 &&
        rewrittenDm.indexOf('accidentalProxy') !== -1,
        'Injected bridge must intercept programmatic window.location / Navigation API escapes and <base href> /proxy collisions'
    );

    // Test 4: Live HTTP Reverse Proxy against Gzipped X-Frame-Options Upstream, Referer-Protected Embed, & Catch-All SPA API
    var upstreamServer = http.createServer(function (req, res) {
        if (req.url === '/blocked-page') {
            var htmlPayload = '<html><head><title>Blocked Site</title></head><body><h1>Xin chao TV</h1></body></html>';
            zlib.gzip(Buffer.from(htmlPayload, 'utf8'), function (err, compressed) {
                res.writeHead(200, {
                    'Content-Type': 'text/html; charset=utf-8',
                    'Content-Encoding': 'gzip',
                    'X-Frame-Options': 'DENY',
                    'Content-Security-Policy': "frame-ancestors 'none'"
                });
                res.end(compressed);
            });
            return;
        }
        if (req.url === '/_next/data/home.json') {
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ pageProps: { channel: 'VTV1 HD' } }));
            return;
        }
        if (req.url === '/embed/v/GWnjdMUj') {
            var ref = req.headers['referer'] || '';
            if (ref !== 'https://hhkungfu.ee/') {
                res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end('Không được phép truy cập');
                return;
            }
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<html><head></head><body><video id="v" src="https://cdn.example.com/4k.m3u8"></video></body></html>');
            return;
        }
        if (req.url === '/v1/graphql' && req.method === 'POST') {
            var bodyChunks = [];
            req.on('data', function (c) { bodyChunks.push(c); });
            req.on('end', function () {
                var rawBody = Buffer.concat(bodyChunks).toString('utf8');
                if (req.headers['authorization'] !== 'Bearer dm_access_token_999' || !req.headers['content-length']) {
                    res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
                    res.end(JSON.stringify({ error: 'invalid_token' }));
                    return;
                }
                res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
                res.end(JSON.stringify({
                    ok: true,
                    auth: req.headers['authorization'],
                    customHeader: req.headers['x-dm-client'] || '',
                    contentLength: parseInt(req.headers['content-length'], 10),
                    body: rawBody
                }));
            });
            return;
        }
        if (req.url === '/stream/74b512a1/master.m3u8?expires=1796799999&signature=abc123') {
            if (req.headers['referer'] !== 'https://v2.streamvsmov.com/' || !req.headers['origin']) {
                res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
                res.end(JSON.stringify({ error: 'Missing Origin or Referer' }));
                return;
            }
            res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8' });
            res.end(
                '#EXTM3U\n' +
                '#EXT-X-VERSION:3\n' +
                '#EXT-X-TARGETDURATION:6\n' +
                '#EXT-X-PLAYLIST-TYPE:VOD\n' +
                '#EXTINF:6.000000,\n' +
                '/file/tiktok/74b512a1/file-tiktok_1.png\n' +
                '#EXT-X-ENDLIST\n'
            );
            return;
        }
        if (req.url === '/file/tiktok/74b512a1/file-tiktok_1.png') {
            if (req.headers['referer'] !== 'https://v2.streamvsmov.com/' || !req.headers['origin']) {
                res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('Forbidden segment');
                return;
            }
            // Simulate VSMOV 501-byte fake PNG header prepended to 3 valid 188-byte MPEG-TS packets (0x47 sync bytes)
            var fakePngHeader = Buffer.alloc(501, 0x11);
            fakePngHeader[0] = 0x89; fakePngHeader[1] = 0x50; fakePngHeader[2] = 0x4E; fakePngHeader[3] = 0x47;
            var tsPackets = Buffer.alloc(188 * 3, 0xAA);
            tsPackets[0] = 0x47;
            tsPackets[188] = 0x47;
            tsPackets[376] = 0x47;
            res.writeHead(200, { 'Content-Type': 'image/png' });
            res.end(Buffer.concat([fakePngHeader, tsPackets]));
            return;
        }
        res.writeHead(404);
        res.end('Not found');
    });

    await new Promise(function (resolve) { upstreamServer.listen(0, '127.0.0.1', resolve); });
    var upstreamPort = upstreamServer.address().port;
    var upstreamBase = 'http://127.0.0.1:' + upstreamPort;

    var proxySrv = await new Promise(function (resolve, reject) {
        proxyService.startProxyServer(0, function (err, srv) {
            if (err) reject(err); else resolve(srv);
        });
    });
    var proxyPort = proxySrv.address().port;
    var proxyBase = 'http://127.0.0.1:' + proxyPort;

    try {
        // 4a. Health check
        var healthRes = await httpGet(proxyBase + '/health');
        assert.strictEqual(healthRes.statusCode, 200);
        var healthJson = JSON.parse(healthRes.body);
        assert.strictEqual(healthJson.status, 'ok');

        // 4b. Gzipped X-Frame-Options page is decompressed, headers stripped, bridge injected
        var proxiedPage = await httpGet(proxyBase + '/proxy?url=' + encodeURIComponent(upstreamBase + '/blocked-page'));
        assert.strictEqual(proxiedPage.statusCode, 200);
        assert.strictEqual(proxiedPage.headers['x-frame-options'], undefined, 'Live response must not contain X-Frame-Options');
        assert.strictEqual(proxiedPage.headers['content-security-policy'], undefined, 'Live response must not contain CSP');
        assert.ok(proxiedPage.body.indexOf('<h1>Xin chao TV</h1>') !== -1, 'Gzipped HTML body must be decoded properly');
        assert.ok(proxiedPage.body.indexOf('data-tv-proxy-bridge="1"') !== -1, 'Live proxied HTML must include TV bridge');

        // 4c. Referer-protected streamfree.vip simulation succeeds with 200 OK when referer param is supplied
        var embedFail = await httpGet(upstreamBase + '/embed/v/GWnjdMUj');
        assert.strictEqual(embedFail.statusCode, 403, 'Direct request without Referer must fail 403');

        var embedOk = await httpGet(
            proxyBase + '/proxy?url=' + encodeURIComponent(upstreamBase + '/embed/v/GWnjdMUj') +
            '&referer=' + encodeURIComponent('https://hhkungfu.ee/')
        );
        assert.strictEqual(embedOk.statusCode, 200, 'Proxied request with Referer must succeed 200 OK');
        assert.ok(embedOk.body.indexOf('<video id="v"') !== -1, 'Embed video markup must be returned');

        // 4d. Catch-all SPA route (/_next/data/home.json) resolves upstream origin from Referer / active session instead of 404
        var catchAllRes = await httpGet(proxyBase + '/_next/data/home.json', {
            'Referer': proxyBase + '/proxy?url=' + encodeURIComponent(upstreamBase + '/blocked-page')
        });
        assert.strictEqual(catchAllRes.statusCode, 200, 'Catch-all Next.js data route must return 200 OK');
        assert.strictEqual(JSON.parse(catchAllRes.body).pageProps.channel, 'VTV1 HD');

        // 4e. Dailymotion OAuth/GraphQL POST through /raw preserves Authorization, Content-Length & custom X-* headers (preventing 401 -> ?retry XFO escape)
        var gqlPayload = JSON.stringify({ query: '{ viewer { id } }' });
        var gqlRes = await new Promise(function (resolve, reject) {
            var req = http.request({
                hostname: '127.0.0.1',
                port: proxyPort,
                path: '/raw?url=' + encodeURIComponent(upstreamBase + '/v1/graphql') + '&referer=' + encodeURIComponent('https://www.dailymotion.com/'),
                method: 'POST',
                headers: {
                    'Authorization': 'Bearer dm_access_token_999',
                    'X-DM-Client': 'neon-web',
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(gqlPayload, 'utf8')
                }
            }, function (res) {
                var chunks = [];
                res.on('data', function (c) { chunks.push(c); });
                res.on('end', function () {
                    resolve({
                        statusCode: res.statusCode,
                        headers: res.headers,
                        body: Buffer.concat(chunks).toString('utf8')
                    });
                });
            });
            req.on('error', reject);
            req.write(gqlPayload, 'utf8');
            req.end();
        });
        assert.strictEqual(gqlRes.statusCode, 200, 'POST /raw with Authorization Bearer token must succeed 200 OK instead of 401');
        var gqlJson = JSON.parse(gqlRes.body);
        assert.strictEqual(gqlJson.auth, 'Bearer dm_access_token_999', 'Upstream must receive Authorization header intact');
        assert.strictEqual(gqlJson.customHeader, 'neon-web', 'Upstream must receive custom X-* headers intact');
        assert.strictEqual(gqlJson.contentLength, Buffer.byteLength(gqlPayload, 'utf8'), 'Upstream must receive explicit Content-Length');
        assert.ok(
            String(gqlRes.headers['access-control-allow-headers'] || '').toLowerCase().indexOf('authorization') !== -1,
            'CORS Access-Control-Allow-Headers must explicitly permit Authorization'
        );

        // 4f. HLS Playlist & PNG-Disguised MPEG-TS Segment Relay (/hls.m3u8 + /hls-seg.ts for Thuyết Minh 4K/FHD streams)
        var pureTs = Buffer.alloc(376, 0x00);
        pureTs[0] = 0x47; pureTs[188] = 0x47;
        assert.strictEqual(proxyService.findMpegTsSyncOffset(pureTs), 0, 'Pure MPEG-TS buffer must keep offset 0');

        var fmp4Init = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6F, 0x6D]);
        var paddedFmp4 = Buffer.concat([fmp4Init, Buffer.alloc(400, 0x47)]);
        assert.strictEqual(proxyService.findMpegTsSyncOffset(paddedFmp4), 0, 'fMP4 ftyp segment must never strip bytes even if 0x47 occurs inside payload');

        var hlsMasterRes = await httpGet(
            proxyBase + '/hls.m3u8?url=' + encodeURIComponent(upstreamBase + '/stream/74b512a1/master.m3u8?expires=1796799999&signature=abc123') +
            '&referer=' + encodeURIComponent('https://v2.streamvsmov.com/')
        );
        assert.strictEqual(hlsMasterRes.statusCode, 200, '/hls.m3u8 relay must return 200 OK with Origin & Referer');
        assert.ok(
            String(hlsMasterRes.headers['content-type'] || '').indexOf('application/vnd.apple.mpegurl') !== -1,
            '/hls.m3u8 must return Apple HLS MIME type'
        );
        assert.strictEqual(hlsMasterRes.headers['access-control-allow-origin'], '*', '/hls.m3u8 must enable wildcard CORS');
        var rewrittenSegLine = hlsMasterRes.body.split('\n').filter(function (l) { return l && l.charAt(0) !== '#'; })[0];
        assert.ok(
            rewrittenSegLine && rewrittenSegLine.indexOf(proxyBase + '/hls-seg.ts?url=') === 0,
            'Disguised .png segment URI must be rewritten to /hls-seg.ts endpoint'
        );

        var hlsSegRes = await httpGetBuffer(rewrittenSegLine);
        assert.strictEqual(hlsSegRes.statusCode, 200, '/hls-seg.ts must return 200 OK');
        assert.strictEqual(hlsSegRes.headers['content-type'], 'video/mp2t', '/hls-seg.ts must normalize Content-Type from image/png to video/mp2t');
        assert.strictEqual(hlsSegRes.headers['access-control-allow-origin'], '*', '/hls-seg.ts must enable wildcard CORS');
        assert.strictEqual(hlsSegRes.buffer.length, 188 * 3, '501-byte fake PNG header must be cleanly stripped, leaving exact 3x188 MPEG-TS packets');
        assert.strictEqual(hlsSegRes.buffer[0], 0x47, 'Output segment byte 0 must be MPEG-TS sync byte 0x47 for Samsung AVPlay & Hls.js');
        assert.strictEqual(hlsSegRes.buffer[188], 0x47, 'Output segment byte 188 must be MPEG-TS sync byte 0x47');
        assert.strictEqual(hlsSegRes.buffer[376], 0x47, 'Output segment byte 376 must be MPEG-TS sync byte 0x47');
    } finally {
        await new Promise(function (resolve) { proxyService.stopProxyServer(resolve); });
        await new Promise(function (resolve) { upstreamServer.close(resolve); });
    }
}

/* ==========================================================================
   PART 2: Unit Tests for TVStorage v3 Migration & TVResolver HHKungfu Adapter
   ========================================================================== */
async function runResolverAndStorageTests() {
    var storageMap = {};
    // Pre-populate v2 state (without HHKungfu website) under LS_KEY to verify v2 -> v3 migration
    storageMap['tv_movie_browser_state_v1'] = JSON.stringify({
        version: 2,
        websites: [
            { id: 'site_custom', name: 'Web Của Tôi', url: 'https://myfilm.example', icon: 'film', color: '#E11D48' }
        ],
        movies: [],
        history: [],
        browserState: { lastUrl: 'portal://phim-moi', recentUrls: [] },
        settings: { autoNext: true, saveHistory: true }
    });

    var launchedServiceInfo = null;
    var mockFetchHandler = null;

    global.window = global;
    global.localStorage = {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(storageMap, k) ? storageMap[k] : null; },
        setItem: function (k, v) { storageMap[k] = String(v); }
    };
    global.indexedDB = null;
    global.fetch = function (url, opts) {
        if (mockFetchHandler) {
            return mockFetchHandler(url, opts);
        }
        return Promise.reject(new Error('Unmocked fetch: ' + url));
    };

    // Simulate Apps2Samsung re-signed package ID (`Resigned99.TVMovieBrowser`)
    global.tizen = {
        ApplicationControl: function (op, uri) {
            this.operation = op;
            this.uri = uri || null;
        },
        application: {
            getCurrentApplication: function () {
                return { appInfo: { packageId: 'Resigned99' } };
            },
            launchAppControl: function (ctrl, appId, onSuccess) {
                launchedServiceInfo = { operation: ctrl.operation, appId: appId };
                if (onSuccess) onSuccess();
            }
        }
    };

    delete require.cache[require.resolve('../js/storage.js')];
    delete require.cache[require.resolve('../js/resolver.js')];
    require('../js/storage.js');
    require('../js/resolver.js');

    await global.TVStorage.init();

    // Test 5: Storage v2 -> v3 migration preserves custom websites and injects HHKungfu Hoạt Hình 3D
    var websites = global.TVStorage.getWebsites();
    assert.strictEqual(global.TVStorage.getState().version, 3, 'State version must migrate to v3');
    assert.ok(websites.some(function (w) { return w.url === 'https://myfilm.example'; }), 'Existing user website must be preserved');
    assert.ok(websites.some(function (w) { return w.url === 'https://hhkungfu.ee'; }), 'HHKungfu website must be added during v3 migration');

    // Test 6: Dynamic Tizen Background Service launcher & boot-retry when Node.js service takes ~500ms to bind port 8123
    var healthAttempts = 0;
    mockFetchHandler = function (url) {
        if (url.indexOf('/health') !== -1) {
            healthAttempts++;
            if (healthAttempts === 1) {
                return Promise.reject(new Error('ECONNREFUSED while Tizen Node 4.4.3 is booting'));
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () { return Promise.resolve({ status: 'ok' }); }
            });
        }
        return Promise.reject(new Error('Unexpected URL: ' + url));
    };
    var isProxyUp = await global.TVResolver.ensureProxyReady(true);
    assert.ok(launchedServiceInfo, 'ensureProxyReady retry should invoke tizen.application.launchAppControl');
    assert.strictEqual(launchedServiceInfo.operation, 'http://tizen.org/appcontrol/operation/service');
    assert.strictEqual(launchedServiceInfo.appId, 'Resigned99.ProxyService', 'Must use dynamic packageId + .ProxyService');
    assert.strictEqual(isProxyUp, true, 'ensureProxyReady must succeed on retry after Tizen service finishes booting');
    assert.ok(healthAttempts >= 2, 'Should have retried /health after initial connection refusal');

    // Test 7: parseHHKungfuUrl handles homepage, movie detail, watch episode URL, and rejects external hosts
    var parsedHome = global.TVResolver.parseHHKungfuUrl('https://hhkungfu.ee/');
    assert.strictEqual(parsedHome.type, 'home');

    var parsedBare = global.TVResolver.parseHHKungfuUrl('hhkungfu.ee/thon-phe-tinh-khong');
    assert.strictEqual(parsedBare.type, 'movie');
    assert.strictEqual(parsedBare.movieSlug, 'thon-phe-tinh-khong');
    assert.strictEqual(parsedBare.episodeNumber, null);

    var parsedWatch = global.TVResolver.parseHHKungfuUrl('https://hhkungfu.ee/watch-thon-phe-tinh-khong/tap-253-sv1.html');
    assert.strictEqual(parsedWatch.type, 'movie');
    assert.strictEqual(parsedWatch.movieSlug, 'thon-phe-tinh-khong');
    assert.strictEqual(parsedWatch.episodeNumber, 253);

    var parsedCategory = global.TVResolver.parseHHKungfuUrl('https://hhkungfu.ee/top-xem-nhieu');
    assert.strictEqual(parsedCategory.type, 'home');

    assert.strictEqual(global.TVResolver.parseHHKungfuUrl('https://tv360.vn/phim'), null);

    // Test 8: parseHHKungfuMovieHtml parses Halim descending episode list into ascending chronological order across 4 servers
    var mockMovieHtml =
        '<html><head>' +
        '<meta property="og:title" content="Thôn Phệ Tinh Không | HHKUNGFU" />' +
        '<meta property="og:image" content="https://hhkungfu.ee/wp-content/uploads/tptk.jpg" />' +
        '<meta property="og:description" content="La Phong bước lên con đường võ giả vũ trụ." />' +
        '</head><body><ul id="listsv-1">' +
        '<li><a data-post-id="836" data-ep="tap-253" data-sv="1" href="https://hhkungfu.ee/watch-thon-phe-tinh-khong/tap-253-sv1.html" title="Tập 253">253</a></li>' +
        '<li><a data-post-id="836" data-ep="tap-2" data-sv="1" href="https://hhkungfu.ee/watch-thon-phe-tinh-khong/tap-2-sv1.html" title="Tập 2">2</a></li>' +
        '<li><a data-post-id="836" data-ep="tap-1" data-sv="1" href="https://hhkungfu.ee/watch-thon-phe-tinh-khong/tap-1-sv1.html" title="Tập 1">1</a></li>' +
        '</ul></body></html>';

    var detail = global.TVResolver.parseHHKungfuMovieHtml(mockMovieHtml, 'thon-phe-tinh-khong');
    assert.ok(detail, 'parseHHKungfuMovieHtml must return parsed detail object');
    assert.strictEqual(detail.name, 'Thôn Phệ Tinh Không');
    assert.strictEqual(detail.slug, 'hhkungfu:thon-phe-tinh-khong');
    assert.strictEqual(detail.latestEpisodeNumber, 253);
    assert.strictEqual(detail.servers.length, 4, 'Must create 4 HHKungfu servers (1080P V2/V1, 4K V2/V1)');
    assert.strictEqual(detail.servers[0].episodes.length, 3);
    assert.strictEqual(detail.servers[0].episodes[0].name, 'Tập 1', 'First episode must be Tập 1 (ascending order for Auto-Next)');
    assert.strictEqual(detail.servers[0].episodes[1].name, 'Tập 2');
    assert.strictEqual(detail.servers[0].episodes[2].name, 'Tập 253', 'Last episode must be Tập 253');
    assert.ok(detail.servers[0].episodes[2].url.indexOf('hhkungfu://play?post_id=836&ep=tap-253&sv=1&type=pro') === 0);
    assert.ok(detail.servers[2].episodes[2].url.indexOf('type=vip4kv2') !== -1, '4K server must pass type=vip4kv2');

    // Test 9: importServerToLibrary selects latest episode by default for HHKungfu, or specific episode when requested
    var importedLatest = global.TVResolver.importServerToLibrary(detail, 0, null);
    assert.strictEqual(importedLatest.episodeIndex, 2, 'Default play on ongoing 3D series should select latest episode (Tập 253)');

    var importedEp2 = global.TVResolver.importServerToLibrary(detail, 0, 2);
    assert.strictEqual(importedEp2.episodeIndex, 1, 'Specific episode request (Tập 2) must select index 1');

    // Test 10: resolvePlayableTarget resolves hhkungfu://play URI via player.php into Referer-proxied streamfree.vip embed
    mockFetchHandler = function (url) {
        if (url.indexOf('/health') !== -1) {
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () { return Promise.resolve({ status: 'ok' }); }
            });
        }
        if (url.indexOf('/raw?url=') !== -1 && url.indexOf('dox_ajax_player') !== -1) {
            return Promise.resolve({
                ok: true,
                status: 200,
                text: function () {
                    return Promise.resolve('<div class="embed-responsive"><iframe src="https://streamfree.vip/embed/v/GWnjdMUj" allowfullscreen></iframe></div>');
                }
            });
        }
        return Promise.reject(new Error('Unexpected fetch in resolvePlayableTarget: ' + url));
    };

    var resolvedEmbed = await global.TVResolver.resolvePlayableTarget(detail.servers[0].episodes[2].url);
    assert.strictEqual(resolvedEmbed.kind, 'embed');
    assert.strictEqual(resolvedEmbed.rawEmbedUrl, 'https://streamfree.vip/embed/v/GWnjdMUj');
    assert.strictEqual(
        resolvedEmbed.url,
        'http://127.0.0.1:8123/proxy?url=https%3A%2F%2Fstreamfree.vip%2Fembed%2Fv%2FGWnjdMUj&referer=https%3A%2F%2Fhhkungfu.ee%2F',
        'Resolved embed URL must route through local proxy with Referer=https://hhkungfu.ee/'
    );

    // Direct HLS URL passes straight through as video
    var resolvedDirect = await global.TVResolver.resolvePlayableTarget('https://cdn.example.com/movie/index.m3u8');
    assert.strictEqual(resolvedDirect.kind, 'video');
    assert.strictEqual(resolvedDirect.url, 'https://cdn.example.com/movie/index.m3u8');

    // Test 11: HHTM (hhtm.shop) 4K Thuyết Minh & Vietsub Adapter — URL parser, catalog parser, 203-ep watch parser, 4K HLS & HD MP4 resolver
    var hhtmTmRoute = global.TVResolver.parseHhtmUrl('https://hhtm.shop/pham-nhan-tu-tien/tap-203');
    assert.strictEqual(hhtmTmRoute.type, 'movie');
    assert.strictEqual(hhtmTmRoute.movieSlug, 'pham-nhan-tu-tien');
    assert.strictEqual(hhtmTmRoute.episodeNumber, 203);
    assert.strictEqual(hhtmTmRoute.preferAudio, 'thuyet-minh');
    assert.strictEqual(hhtmTmRoute.watchUrl, 'https://hhtm.shop/pham-nhan-tu-tien/tap-203');

    var hhtmVsRoute = global.TVResolver.parseHhtmUrl('https://hhtm.shop/sever2/pham-nhan-tu-tien/tap-203');
    assert.strictEqual(hhtmVsRoute.preferAudio, 'vietsub');
    assert.strictEqual(hhtmVsRoute.episodeNumber, 203);

    var hhtmHomeRoute = global.TVResolver.parseHhtmUrl('https://hhtm.shop/moi-cap-nhat');
    assert.strictEqual(hhtmHomeRoute.type, 'home');

    var mockHhtmCatalog =
        '<div class="flw-item"><div class="film-poster"><div class="tick tick-rate">203/... [4K]</div>' +
        '<div class="tick ltr"><div class="tick-item tick-dub">4K TM-VS Full</div></div>' +
        '<img data-src="https://hhtm.shop/storage/movies/pntt.jpg" alt="Phàm Nhân Tu Tiên">' +
        '<a href="https://hhtm.shop/pham-nhan-tu-tien" class="film-poster-ahref" title="Phàm Nhân Tu Tiên Full"></a></div>' +
        '<div class="film-detail"><h3 class="film-name"><a href="https://hhtm.shop/pham-nhan-tu-tien" class="dynamic-name">Phàm Nhân Tu Tiên Full</a></h3></div></div>';
    var hhtmCards = global.TVResolver.parseHhtmCatalogHtml(mockHhtmCatalog);
    assert.strictEqual(hhtmCards.length, 1);
    assert.strictEqual(hhtmCards[0].name, 'Phàm Nhân Tu Tiên');
    assert.strictEqual(hhtmCards[0].slug, 'hhtm:pham-nhan-tu-tien');
    assert.strictEqual(hhtmCards[0].lang, 'Thuyết Minh + Vietsub');
    assert.strictEqual(hhtmCards[0].quality, '4K/FHD');

    var mockHhtmWatchHtml =
        '<html><head>' +
        '<meta property="og:title" content="Phàm Nhân Tu Tiên Full Tập 203 Thuyết Minh" />' +
        '<meta property="og:image" content="https://hhtm.shop/storage/movies/pntt.jpg" />' +
        '<meta property="og:description" content="Xem phim Phàm Nhân Tu Tiên Full Tập 203 Thuyết Minh: Khúc Hồn thành công kết đan!" />' +
        '</head><body>' +
        '<a class="ssl-item ep-item active" href="https://hhtm.shop/pham-nhan-tu-tien/tap-203" title="203">203</a>' +
        '<a class="ssl-item ep-item" href="https://hhtm.shop/pham-nhan-tu-tien/tap-2" title="2">2</a>' +
        '<a class="ssl-item ep-item" href="https://hhtm.shop/pham-nhan-tu-tien/tap-1" title="1">1</a>' +
        '<a class="ssl-item ep-item" href="https://hhtm.shop/sever2/pham-nhan-tu-tien/tap-203" title="203">203</a>' +
        '<a class="ssl-item ep-item" href="https://hhtm.shop/sever2/pham-nhan-tu-tien/tap-1" title="1">1</a>' +
        '<script>' +
        'var $checkLink1 = "https://scontent-sin2-10-xx.streamrpt2.site/play-fb-v8/play/29940943708822492";' +
        'var $checkLink4 = "https://scontent-sin2-9-xx.streamrpt2.site/o2/v/t2/f2/m366/bf06f5f6.m3u8";' +
        '</script></body></html>';

    var hhtmDetail = global.TVResolver.parseHhtmWatchHtml(mockHhtmWatchHtml, 'pham-nhan-tu-tien');
    assert.ok(hhtmDetail, 'parseHhtmWatchHtml must parse movie detail & servers');
    assert.strictEqual(hhtmDetail.name, 'Phàm Nhân Tu Tiên');
    assert.strictEqual(hhtmDetail.servers.length, 4, 'Must expose Thuyết Minh 4K/1080P, Thuyết Minh HD 720p, Vietsub 4K/1080P, and Vietsub HD 720p');
    assert.strictEqual(hhtmDetail.servers[0].episodes[0].name, 'Tập 1', 'Descending episodes must sort ascending for Auto-Next');
    assert.strictEqual(hhtmDetail.servers[0].episodes[2].name, 'Tập 203');
    assert.strictEqual(global.TVResolver.pickBestServerIndex(hhtmDetail.servers, 'thuyet-minh', 'auto'), 0);
    assert.strictEqual(global.TVResolver.pickBestServerIndex(hhtmDetail.servers, 'thuyet-minh', '720p'), 1, '720p Wi-Fi Saver mode must auto-pick Thuyết Minh HD 720p server');
    assert.strictEqual(global.TVResolver.pickBestServerIndex(hhtmDetail.servers, 'vietsub', 'auto'), 2);
    assert.strictEqual(global.TVResolver.pickBestServerIndex(hhtmDetail.servers, 'vietsub', '720p'), 3, '720p Wi-Fi Saver mode must auto-pick Vietsub HD 720p server');

    mockFetchHandler = function (url) {
        if (url.indexOf('/health') !== -1) {
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () { return Promise.resolve({ status: 'ok' }); }
            });
        }
        if (url.indexOf('pham-nhan-tu-tien%2Ftap-203') !== -1) {
            return Promise.resolve({
                ok: true,
                status: 200,
                text: function () { return Promise.resolve(mockHhtmWatchHtml); }
            });
        }
        if (url.indexOf('bf06f5f6.m3u8') !== -1) {
            return Promise.resolve({
                ok: true,
                status: 200,
                text: function () {
                    return Promise.resolve('<html><body><div id="player" data-stream="https://scontent-sin2-9-xx.streamrpt2.site/o2/v/t2/f2/m366/bf06f5f6.m3u8/stream" data-hash="99910"></div></body></html>');
                }
            });
        }
        if (url.indexOf('play-fb-v8') !== -1) {
            return Promise.resolve({
                ok: true,
                status: 200,
                text: function () {
                    return Promise.resolve('<html><body><script>var cccc = "https://scontent-sin2-3.xx.fbcdn.net/o1/v/t2/pntt203.mp4?tag=720p";</script></body></html>');
                }
            });
        }
        return Promise.reject(new Error('Unexpected fetch in HHTM test: ' + url));
    };

    var hhtm4kTarget = await global.TVResolver.resolvePlayableTarget('https://hhtm.shop/pham-nhan-tu-tien/tap-203');
    assert.strictEqual(hhtm4kTarget.kind, 'video');
    assert.ok(
        hhtm4kTarget.url.indexOf('http://127.0.0.1:8123/hls.m3u8?url=https%3A%2F%2Fscontent-sin2-9-xx.streamrpt2.site%2Fo2%2Fv%2Ft2%2Ff2%2Fm366%2Fbf06f5f6.m3u8%2Fstream') === 0,
        'Direct https://hhtm.shop/pham-nhan-tu-tien/tap-203 URL must resolve straight to 4K HLS video stream via /hls.m3u8'
    );

    var hhtmHdMp4Target = await global.TVResolver.resolvePlayableTarget(hhtmDetail.servers[1].episodes[2].url);
    assert.strictEqual(hhtmHdMp4Target.kind, 'video');
    assert.strictEqual(hhtmHdMp4Target.url, 'https://scontent-sin2-3.xx.fbcdn.net/o1/v/t2/pntt203.mp4?tag=720p');
    assert.strictEqual(hhtmHdMp4Target.qualityTag, '720p');

    // Test 12: Dynamic 720p Wi-Fi Saver override on already-saved q=4k HHTM & vip4kv2 HHKungfu library episodes!
    var saved4kEpUri = hhtmDetail.servers[0].episodes[2].url; // has &q=4k
    assert.ok(saved4kEpUri.indexOf('q=4k') !== -1);
    var overridden720Target = await global.TVResolver.resolvePlayableTarget(saved4kEpUri, { maxQuality: '720p' });
    assert.strictEqual(
        overridden720Target.url,
        'https://scontent-sin2-3.xx.fbcdn.net/o1/v/t2/pntt203.mp4?tag=720p',
        'Passing maxQuality=720p must automatically override saved q=4k episode down to 1.6 Mbps 720p MP4 stream'
    );

    var capturedHhkAjaxUrl = '';
    mockFetchHandler = function (url) {
        if (url.indexOf('/health') !== -1) {
            return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({ status: 'ok' }); } });
        }
        if (url.indexOf('dox_ajax_player') !== -1) {
            capturedHhkAjaxUrl = decodeURIComponent(url);
            return Promise.resolve({
                ok: true,
                status: 200,
                text: function () { return Promise.resolve('<video src="https://cdn.hhk.example/pro720.m3u8"></video>'); }
            });
        }
        return Promise.reject(new Error('Unexpected fetch in HHKungfu 720p downgrade test: ' + url));
    };
    var downgradedHhkTarget = await global.TVResolver.resolvePlayableTarget(detail.servers[2].episodes[2].url, { maxQuality: '720p' });
    assert.strictEqual(downgradedHhkTarget.kind, 'video');
    assert.ok(capturedHhkAjaxUrl.indexOf('type=pro') !== -1, 'maxQuality=720p must downgrade heavy type=vip4kv2 HHKungfu stream to smooth type=pro');
}

(async function main() {
    await runProxyServiceTests();
    await runResolverAndStorageTests();
    console.log('ALL 12 HYBRID PROXY + HHKUNGFU + HHTM 4K/720P WI-FI SAVER TESTS PASSED!');
})().catch(function (err) {
    console.error('TEST FAILED:', err);
    process.exit(1);
});
