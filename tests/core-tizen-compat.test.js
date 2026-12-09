'use strict';

var assert = require('assert');
var http = require('http');
var proxyService = require('../service/proxy-service.js');

function httpGetJson(url, headers) {
    var parsed = proxyService.parseHttpUrl(url);
    return new Promise(function (resolve, reject) {
        http.get({
            hostname: parsed.hostname,
            port: parsed.port,
            path: parsed.path,
            headers: headers || {}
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

async function testProxyHardening() {
    var srv = await new Promise(function (resolve, reject) {
        proxyService.startProxyServer(0, function (err, s) {
            if (err) reject(err); else resolve(s);
        });
    });
    var port = srv.address().port;
    var base = 'http://127.0.0.1:' + port;

    try {
        // 1. Self-proxy SSRF loop must be blocked with 400
        assert.strictEqual(proxyService.isSelfProxyTarget(base + '/health', port), true);
        var selfRes = await httpGetJson(base + '/proxy?url=' + encodeURIComponent(base + '/health'));
        assert.strictEqual(selfRes.statusCode, 400, 'Self-proxy loop must return HTTP 400');
        assert.ok(selfRes.body.indexOf('Self-proxy loop blocked') !== -1);

        // 2. CORS headers: file:// ('null' origin) gets '*' without invalid Allow-Credentials: true
        var fileOriginRes = await httpGetJson(base + '/health', { 'Origin': 'null' });
        assert.strictEqual(fileOriginRes.headers['access-control-allow-origin'], '*');
        assert.strictEqual(fileOriginRes.headers['access-control-allow-credentials'], undefined);

        // 3. Explicit origin gets reflected origin + Allow-Credentials: true
        var webOriginRes = await httpGetJson(base + '/health', { 'Origin': 'http://localhost:3000' });
        assert.strictEqual(webOriginRes.headers['access-control-allow-origin'], 'http://localhost:3000');
        assert.strictEqual(webOriginRes.headers['access-control-allow-credentials'], 'true');

        // 4. Injected bridge uses safe scrollBy try/catch fallback for Tizen 3.0-4.0
        var rewritten = proxyService.rewriteProxiedHtml('<html><head></head><body></body></html>', 'https://example.com/', base);
        assert.ok(rewritten.indexOf('catch(err){window.scrollBy(d.dx||0,d.dy||0);}') !== -1);
    } finally {
        await new Promise(function (resolve) { proxyService.stopProxyServer(resolve); });
    }
}

async function testTizen3CompatAndResilience() {
    var savedURL = global.URL;
    var savedURLSearchParams = global.URLSearchParams;
    var savedNavDesc = Object.getOwnPropertyDescriptor(global, 'navigator');
    var mockNav = { onLine: true };
    var storageMap = {};
    var throwQuota = false;
    var fetchCalls = 0;
    var mockFetch = null;

    try {
        // Simulate Tizen 3.0 (Chromium 47) where URLSearchParams is missing and URL constructor may fail
        global.URLSearchParams = undefined;
        global.URL = undefined;

        global.window = global;
        Object.defineProperty(global, 'navigator', { value: mockNav, configurable: true, writable: true });
        global.localStorage = {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(storageMap, k) ? storageMap[k] : null; },
            setItem: function (k, v) {
                if (throwQuota) throw new Error('QuotaExceededError');
                storageMap[k] = String(v);
            },
            removeItem: function (k) { delete storageMap[k]; }
        };
        global.indexedDB = null;
        global.fetch = function (url, opts) {
            fetchCalls++;
            return mockFetch(url, opts);
        };

        delete require.cache[require.resolve('../js/storage.js')];
        delete require.cache[require.resolve('../js/resolver.js')];
        require('../js/storage.js');
        require('../js/resolver.js');

        await global.TVStorage.init();

        // 1. parseQueryString & resolvePlayableTarget work WITHOUT URLSearchParams or URL!
        var q = global.TVResolver.parseQueryString('?post_id=836&ep=tap-12&type=vip4kv2&title=Th%C3%B4n+Ph%E1%BB%87');
        assert.strictEqual(q.post_id, '836');
        assert.strictEqual(q.ep, 'tap-12');
        assert.strictEqual(q.type, 'vip4kv2');
        assert.strictEqual(q.title, 'Thôn Phệ');

        var hhkParsed = global.TVResolver.parseHHKungfuUrl('https://hhkungfu.ee/watch-dau-pha/tap-105-sv1.html');
        assert.ok(hhkParsed);
        assert.strictEqual(hhkParsed.movieSlug, 'dau-pha');
        assert.strictEqual(hhkParsed.episodeNumber, 105);

        var intentParsed = global.TVResolver.parseMovieIntent('https://phimmoi.example/xem-phim/linh-kiem-ton-tap-18-vietsub');
        assert.ok(intentParsed);
        assert.strictEqual(intentParsed.isUrl, true);
        assert.strictEqual(intentParsed.episodeNumber, 18);
        assert.strictEqual(intentParsed.preferAudio, 'vietsub');

        mockFetch = function (url) {
            if (url.indexOf('/health') !== -1) return Promise.reject(new Error('No proxy'));
            if (url.indexOf('dox_ajax_player') !== -1) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    text: function () { return Promise.resolve('{"stream":"https://cdn.example.com/live/ep12.m3u8"}'); }
                });
            }
            return Promise.reject(new Error('Unexpected: ' + url));
        };

        var playable = await global.TVResolver.resolvePlayableTarget('hhkungfu://play?post_id=99&ep=tap-12&sv=1&type=pro&ref=https%3A%2F%2Fhhkungfu.ee%2F');
        assert.strictEqual(playable.kind, 'video');
        assert.strictEqual(playable.url, 'https://cdn.example.com/live/ep12.m3u8');

        // 2. Retry + TTL Cache on fetchPortalFeed
        global.TVResolver.clearCache();
        var feedAttempts = 0;
        mockFetch = function (url) {
            if (url.indexOf('phim-moi-cap-nhat') !== -1) {
                feedAttempts++;
                if (feedAttempts === 1) {
                    return Promise.reject(new Error('Transient Wi-Fi packet drop'));
                }
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: function () {
                        return Promise.resolve({
                            items: [{ name: 'Phim Test 4K', slug: 'phim-test-4k', year: 2025, poster_url: 'https://img.example/p.jpg' }]
                        });
                    }
                });
            }
            return Promise.reject(new Error('Unexpected'));
        };

        var feed1 = await global.TVResolver.fetchPortalFeed('phim-moi', 1);
        assert.strictEqual(feed1.length, 1);
        assert.strictEqual(feed1[0].slug, 'phim-test-4k');
        assert.strictEqual(feedAttempts, 2, 'Should retry once after transient error');
        assert.strictEqual(global.TVResolver.getLastNetworkError(), null, 'Network error cleared after retry succeeds');

        // Second call hits TTL cache (zero extra network calls!)
        var feed2 = await global.TVResolver.fetchPortalFeed('phim-moi', 1);
        assert.strictEqual(feed2.length, 1);
        assert.strictEqual(feedAttempts, 2, 'Second call within TTL must hit memory cache');

        // 3. Offline detection & lastNetworkError recording
        global.TVResolver.clearCache();
        mockNav.onLine = false;
        mockFetch = function () { return Promise.reject(new Error('ERR_INTERNET_DISCONNECTED')); };
        var offlineFeed = await global.TVResolver.fetchPortalFeed('phim-le', 1);
        assert.strictEqual(offlineFeed.length, 0);
        assert.strictEqual(global.TVResolver.isOffline(), true);
        var netErr = global.TVResolver.getLastNetworkError();
        assert.ok(netErr && netErr.offline === true);

        // 4. TVStorage silent settings update, unsubscribe, QuotaExceeded resilience, and backup validation
        var notifyCount = 0;
        var unsub = global.TVStorage.subscribe(function () { notifyCount++; });
        global.TVStorage.updateSettings({ volume: 65 }, true);
        assert.strictEqual(notifyCount, 0, 'Silent volume update must not trigger full UI subscriber re-render');
        assert.strictEqual(global.TVStorage.getSettings().volume, 65);

        global.TVStorage.updateSettings({ autoNext: false });
        assert.strictEqual(notifyCount, 1, 'Normal setting update must notify subscribers');

        unsub();
        global.TVStorage.updateSettings({ autoNext: true });
        assert.strictEqual(notifyCount, 1, 'Unsubscribed listener must not fire');

        assert.throws(function () {
            global.TVStorage.importBackupJson('["not-an-object"]');
        }, /không đúng định dạng/);

        throwQuota = true;
        global.TVStorage.updateSettings({ seekStep: 15 }, true);
        assert.strictEqual(global.TVStorage.getDiagnostics().localStorageOk, false, 'Diagnostics should report localStorage quota issue without throwing');

        // 5. Proxy negative-caching cooldown (prevents ERR_CONNECTION_REFUSED spam on Tizen when ProxyService is down)
        throwQuota = false;
        var healthPingCount = 0;
        mockNav.onLine = true;
        mockFetch = function (url) {
            if (url.indexOf('/health') !== -1) {
                healthPingCount++;
                return Promise.reject(new Error('ERR_CONNECTION_REFUSED'));
            }
            return Promise.reject(new Error('Unexpected'));
        };
        var p1 = await global.TVResolver.ensureProxyReady(true);
        assert.strictEqual(p1, false);
        var pingsAfterFirstFail = healthPingCount;
        var p2 = await global.TVResolver.ensureProxyReady(false);
        var p3 = await global.TVResolver.ensureProxyReady(false);
        assert.strictEqual(p2, false);
        assert.strictEqual(p3, false);
        assert.strictEqual(healthPingCount, pingsAfterFirstFail, 'Cooldown must skip /health pings when proxy is known unavailable');

        // 6. Fast progress checkpoint avoids blocking full-state JSON write during playback & recovers on init()
        var mainSetCalls = 0;
        var fastSetCalls = 0;
        var origSetItem = global.localStorage.setItem;
        global.localStorage.setItem = function (k, v) {
            if (k === 'tv_movie_browser_state_v1') mainSetCalls++;
            if (k === 'tv_movie_browser_progress_fast_v1') fastSetCalls++;
            return origSetItem.call(this, k, v);
        };
        global.TVStorage.updatePlaybackProgress({
            movieId: 'mov_sintel',
            movieTitle: 'Sintel',
            episodeId: 'ep_sintel_1',
            episodeName: 'Tập 1',
            episodeIndex: 0,
            videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
            position: 240,
            duration: 888
        }, true);
        assert.strictEqual(fastSetCalls, 1, 'Silent progress update must write lightweight fast checkpoint');
        assert.strictEqual(mainSetCalls, 0, 'Silent progress update must NOT block main thread serializing full tv_movie_browser_state_v1');

        // Simulate crash/reload recovery from fast checkpoint
        delete require.cache[require.resolve('../js/storage.js')];
        require('../js/storage.js');
        await global.TVStorage.init();
        assert.strictEqual(global.TVStorage.getEpisodeProgress('mov_sintel', 'ep_sintel_1').position, 240, 'init() must recover newer fast progress checkpoint');

        // Flush pending persist clears timer cleanly
        global.TVStorage.updatePlaybackProgress({
            movieId: 'mov_sintel',
            movieTitle: 'Sintel',
            episodeId: 'ep_sintel_1',
            episodeName: 'Tập 1',
            episodeIndex: 0,
            videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
            position: 260,
            duration: 888
        }, true);
        assert.strictEqual(global.TVStorage.flushPendingPersist(), true, 'flushPendingPersist must commit deferred state');

        // 7. Broken 403 demo poster URLs are removed from default state & sanitized out of legacy state
        var defMovies = global.TVStorage.resetDemoData().movies;
        assert.strictEqual(defMovies.some(function (m) { return /commondatastorage\.googleapis\.com\/gtv-videos-bucket\/sample\/images\//i.test(m.poster || ''); }), false, 'Default movies must not use 403 Google demo posters');
        storageMap['tv_movie_browser_state_v1'] = JSON.stringify({
            version: 3,
            updatedAt: Date.now() + 5000,
            movies: [{ id: 'm_old', title: 'Old', poster: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/Sintel.jpg', episodes: [] }],
            history: [{ id: 'h_old', movieId: 'm_old', movieTitle: 'Old', poster: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/Sintel.jpg', videoUrl: 'https://x.mp4' }]
        });
        delete require.cache[require.resolve('../js/storage.js')];
        require('../js/storage.js');
        var sanitized = await global.TVStorage.init();
        assert.strictEqual(sanitized.movies[0].poster, '', 'sanitizeState must strip legacy 403 demo movie posters');
        assert.strictEqual(sanitized.history[0].poster, '', 'sanitizeState must strip legacy 403 demo history posters');

        // 8. Pure Direct-First Mode on Tizen TV (no /health pings, no launchAppControl), Custom Cloud Proxy URL, OPhim parser & HHTM direct MP4 priority
        var tizenPingCount = 0;
        var tizenLaunchCount = 0;
        var savedTizen = global.tizen;
        global.tizen = {
            ApplicationControl: function () {},
            application: {
                getCurrentApplication: function () { return { appInfo: { packageId: 'S3kym873zX' } }; },
                launchAppControl: function () { tizenLaunchCount++; }
            }
        };
        mockFetch = function (url) {
            if (url.indexOf('/health') !== -1) {
                tizenPingCount++;
                return Promise.reject(new Error('Should not ping local proxy in Direct-First mode'));
            }
            if (url.indexOf('hhtm.shop/phim-test/tap-1') !== -1) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    text: function () {
                        return Promise.resolve(
                            '<script>var $checkLink1 = "https://streamrpt2.site/play-fb-v8/1"; var $checkLink4 = "https://streamrpt2.site/o2/4k.m3u8";</script>'
                        );
                    }
                });
            }
            if (url.indexOf('play-fb-v8/1') !== -1) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    text: function () { return Promise.resolve('<script>var cccc = "https://scontent.xx.fbcdn.net/direct720.mp4";</script>'); }
                });
            }
            return Promise.reject(new Error('Unexpected URL in Direct-First test: ' + url));
        };
        delete require.cache[require.resolve('../js/resolver.js')];
        require('../js/resolver.js');
        var directProxyRes = await global.TVResolver.ensureProxyReady(false);
        assert.strictEqual(directProxyRes, false);
        assert.strictEqual(tizenPingCount, 0, 'Tizen Direct-First mode must make ZERO /health requests when proxy is not forced');
        assert.strictEqual(tizenLaunchCount, 0, 'Tizen Direct-First mode must make ZERO launchAppControl calls');

        // HHTM without proxy automatically picks direct proxy-free fbcdn MP4 even when q=4k
        var hhtmDirectTarget = await global.TVResolver.resolvePlayableTarget('hhtm://play?url=' + encodeURIComponent('https://hhtm.shop/phim-test/tap-1') + '&q=4k');
        assert.strictEqual(hhtmDirectTarget.kind, 'video');
        assert.strictEqual(hhtmDirectTarget.url, 'https://scontent.xx.fbcdn.net/direct720.mp4', 'Without proxy, HHTM must prioritize direct MP4 for hardware AVPlay');

        // Custom Cloud Proxy URL normalization & HLS relay routing
        global.TVStorage.updateSettings({ customProxyUrl: 'https://my-proxy.workers.dev///' }, true);
        assert.strictEqual(global.TVResolver.getActiveProxyBase(), 'https://my-proxy.workers.dev');
        assert.ok(
            global.TVResolver.getHlsRelayUrl('https://cdn.example.com/a.m3u8', 'https://ref.example/').indexOf('https://my-proxy.workers.dev/hls.m3u8?url=') === 0,
            'getHlsRelayUrl must route through configured Custom Cloud Proxy URL'
        );
        global.TVStorage.updateSettings({ customProxyUrl: '' }, true);

        // OPhim direct .m3u8 parser
        var ophimParsed = global.TVResolver.parseOphimMovieDetail({
            movie: { name: 'Đấu Phá Thương Khung', origin_name: 'Fights Break Sphere', slug: 'dau-pha', year: 2025 },
            episodes: [
                {
                    server_name: 'Vietsub #1',
                    server_data: [{ name: '1', slug: 'tap-1', link_m3u8: 'https://vip.opstream10.com/2025/ep1/index.m3u8' }]
                },
                {
                    server_name: 'Thuyết Minh #1',
                    server_data: [{ name: '1', slug: 'tap-1', link_m3u8: 'https://vip.opstream10.com/2025/ep1-tm/index.m3u8' }]
                }
            ]
        }, 'dau-pha');
        assert.ok(ophimParsed && ophimParsed.servers.length === 2, 'parseOphimMovieDetail must parse Vietsub & Thuyết Minh direct .m3u8 servers');
        assert.strictEqual(ophimParsed.servers[1].episodes[0].url, 'https://vip.opstream10.com/2025/ep1-tm/index.m3u8');
        global.tizen = savedTizen;
    } finally {
        global.URL = savedURL;
        global.URLSearchParams = savedURLSearchParams;
        if (savedNavDesc) {
            Object.defineProperty(global, 'navigator', savedNavDesc);
        }
    }
}

(async function run() {
    console.log('Running Core Tizen Compatibility & Hardening Tests...');
    await testProxyHardening();
    console.log('  [PASS] Proxy SSRF loop protection, CORS compliance, and Tizen scrollBy bridge');
    await testTizen3CompatAndResilience();
    console.log('  [PASS] Tizen 3.0 URL/Query compat, retry+cache, offline error state, and storage hardening');
    console.log('ALL CORE TIZEN COMPATIBILITY TESTS PASSED!');
})().catch(function (err) {
    console.error('CORE COMPAT TEST FAILED:', err);
    process.exit(1);
});
