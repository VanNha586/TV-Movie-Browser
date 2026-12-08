'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');
var http = require('http');

var ROOT = path.join(__dirname, '..');
var proxyService = require('../service/proxy-service.js');
var otaTool = require('../tools/ota-tool.js');

function httpRequest(options, bodyStr) {
    return new Promise(function (resolve, reject) {
        var req = http.request(options, function (res) {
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
        if (bodyStr !== undefined && bodyStr !== null) {
            req.write(bodyStr);
        }
        req.end();
    });
}

function createMockIndexedDb() {
    var stores = {};
    return {
        _stores: stores,
        open: function () {
            var req = {};
            setTimeout(function () {
                var db = {
                    objectStoreNames: {
                        contains: function (name) { return Boolean(stores[name]); }
                    },
                    createObjectStore: function (name) {
                        if (!stores[name]) stores[name] = {};
                        return stores[name];
                    },
                    transaction: function (names) {
                        var storeName = names[0];
                        if (!stores[storeName]) stores[storeName] = {};
                        var tx = {
                            oncomplete: null,
                            onerror: null,
                            objectStore: function () {
                                return {
                                    put: function (val, key) {
                                        stores[storeName][key] = JSON.parse(JSON.stringify(val));
                                        setTimeout(function () { if (tx.oncomplete) tx.oncomplete(); }, 5);
                                    },
                                    get: function (key) {
                                        var gReq = {};
                                        setTimeout(function () {
                                            gReq.result = stores[storeName][key]
                                                ? JSON.parse(JSON.stringify(stores[storeName][key]))
                                                : undefined;
                                            if (gReq.onsuccess) gReq.onsuccess();
                                        }, 5);
                                        return gReq;
                                    },
                                    delete: function (key) {
                                        delete stores[storeName][key];
                                        setTimeout(function () { if (tx.oncomplete) tx.oncomplete(); }, 5);
                                    }
                                };
                            }
                        };
                        return tx;
                    },
                    close: function () {}
                };
                if (req.onupgradeneeded) {
                    req.onupgradeneeded({ target: { result: db } });
                }
                if (req.onsuccess) {
                    req.onsuccess({ target: { result: db } });
                }
            }, 5);
            return req;
        }
    };
}

/* ==========================================================================
   TEST 1: Hashing CRLF/LF Invariance, URL Normalizers & Bundle Validation
   ========================================================================== */
function testHashingNormalizationAndValidation() {
    delete require.cache[require.resolve('../js/ota.js')];
    var TVOTA = require('../js/ota.js');

    // 1. CRLF (Windows) vs LF (GitHub Raw) must produce 100% identical FNV-1a hashes
    assert.strictEqual(
        TVOTA.fnv1aHex('line1\r\nline2\r\nline3'),
        TVOTA.fnv1aHex('line1\nline2\nline3'),
        'Windows CRLF and GitHub LF must hash identically'
    );

    // 2. Semver comparison handles multi-digit segments cleanly
    assert.strictEqual(TVOTA.compareVersions('1.3.1', '1.3.0'), 1);
    assert.strictEqual(TVOTA.compareVersions('1.10.0', '1.3.9'), 1);
    assert.strictEqual(TVOTA.compareVersions('v1.3.0', '1.3.0'), 0);
    assert.strictEqual(TVOTA.compareVersions('1.2.9', '1.3.0'), -1);

    // 3. GitHub & LAN URL normalizers make TV remote typing effortless
    assert.strictEqual(
        TVOTA.normalizeGithubSourceUrl('https://github.com/VanNha586/TV-Movie-Browser'),
        'https://raw.githubusercontent.com/VanNha586/TV-Movie-Browser/master'
    );
    assert.strictEqual(
        TVOTA.normalizeGithubSourceUrl('https://github.com/VanNha586/TV-Movie-Browser/tree/main/'),
        'https://raw.githubusercontent.com/VanNha586/TV-Movie-Browser/main'
    );
    assert.strictEqual(
        TVOTA.normalizeLanUrl('192.168.1.25'),
        'http://192.168.1.25:8124'
    );
    assert.strictEqual(
        TVOTA.normalizeLanUrl('http://192.168.1.25:9000/ota/manifest.json'),
        'http://192.168.1.25:9000'
    );

    // 4. Bundle validation accepts live workspace package and rejects captive portals / syntax errors / bad hashes
    var livePkg = otaTool.buildLivePackage({ rootDir: ROOT, hasBundle: true });
    var validCheck = TVOTA.validateBundle(livePkg.bundle, livePkg.manifest.fileHashes);
    assert.strictEqual(validCheck.ok, true, 'Live workspace bundle must pass full validation');

    var captiveBundle = JSON.parse(JSON.stringify(livePkg.bundle));
    captiveBundle.files['js/app.js'] = '<html><body>Wi-Fi Router Login Required</body></html>';
    var captiveRes = TVOTA.validateBundle(captiveBundle, null);
    assert.strictEqual(captiveRes.ok, false, 'Captive portal HTML must be rejected');

    var brokenJsBundle = JSON.parse(JSON.stringify(livePkg.bundle));
    brokenJsBundle.files['js/app.js'] += '\nfunction brokenSyntax(( {';
    var brokenRes = TVOTA.validateBundle(brokenJsBundle, null);
    assert.strictEqual(brokenRes.ok, false, 'Truncated/invalid JS syntax must be rejected before saving');
    assert.ok(brokenRes.error.indexOf('js/app.js') !== -1);

    var badHashMap = Object.assign({}, livePkg.manifest.fileHashes, { 'js/app.js': 'deadbeef' });
    var badHashRes = TVOTA.validateBundle(livePkg.bundle, badHashMap);
    assert.strictEqual(badHashRes.ok, false, 'Checksum mismatch must be rejected');
}

/* ==========================================================================
   TEST 2: Proxy Service Hot-Patching & Untrusted Iframe Origin Isolation
   ========================================================================== */
async function testProxyServiceOtaHotpatching() {
    proxyService.resetOtaServiceHotpatch();
    var srv = await new Promise(function (resolve, reject) {
        proxyService.startProxyServer(0, function (err, s) {
            if (err) reject(err); else resolve(s);
        });
    });
    var port = srv.address().port;

    try {
        // 1. Initial health check shows otaVersion: null
        var h0 = await httpRequest({ hostname: '127.0.0.1', port: port, path: '/health', method: 'GET' });
        assert.strictEqual(h0.statusCode, 200);
        assert.strictEqual(JSON.parse(h0.body).otaVersion, null);

        // 2. Security: requests without X-TV-OTA-Client OR originating from a proxied website iframe MUST return 403
        var noHdrRes = await httpRequest({
            hostname: '127.0.0.1',
            port: port,
            path: '/__ota/hotpatch',
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        }, JSON.stringify({ version: '9.9.9', code: 'malicious()' }));
        assert.strictEqual(noHdrRes.statusCode, 403, 'Missing X-TV-OTA-Client header must be blocked');

        var iframeAttackRes = await httpRequest({
            hostname: '127.0.0.1',
            port: port,
            path: '/__ota/hotpatch',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-TV-OTA-Client': 'tv-movie-browser-shell',
                'Origin': 'http://127.0.0.1:' + port,
                'Referer': 'http://127.0.0.1:' + port + '/proxy?url=https%3A%2F%2Fevil.example%2F'
            }
        }, JSON.stringify({ version: '9.9.9', code: 'malicious()' }));
        assert.strictEqual(iframeAttackRes.statusCode, 403, 'Proxied iframe origin/referer must be strictly blocked from /__ota/*');

        // 3. Trusted shell hot-patch upgrades request handler in memory immediately without port restart
        var origProxyCode = fs.readFileSync(path.join(ROOT, 'service', 'proxy-service.js'), 'utf8');
        var upgradedProxyCode = origProxyCode.replace(
            "if (pathname === '/health') {",
            "if (pathname === '/ota-custom-ping') { res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify({otaPing:'active-1.3.9'})); return; }\n    if (pathname === '/health') {"
        );

        var patchRes = await httpRequest({
            hostname: '127.0.0.1',
            port: port,
            path: '/__ota/hotpatch',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-TV-OTA-Client': 'tv-movie-browser-shell',
                'Origin': 'null'
            }
        }, JSON.stringify({ version: '1.3.9', code: upgradedProxyCode }));
        assert.strictEqual(patchRes.statusCode, 200);
        assert.strictEqual(JSON.parse(patchRes.body).otaVersion, '1.3.9');

        var h1 = await httpRequest({ hostname: '127.0.0.1', port: port, path: '/health', method: 'GET' });
        assert.strictEqual(JSON.parse(h1.body).otaVersion, '1.3.9');

        var customPing = await httpRequest({ hostname: '127.0.0.1', port: port, path: '/ota-custom-ping', method: 'GET' });
        assert.strictEqual(customPing.statusCode, 200);
        assert.strictEqual(JSON.parse(customPing.body).otaPing, 'active-1.3.9');

        // 4. Reset restores factory handler cleanly
        var resetRes = await httpRequest({
            hostname: '127.0.0.1',
            port: port,
            path: '/__ota/reset',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-TV-OTA-Client': 'tv-movie-browser-shell',
                'Origin': 'null'
            }
        }, JSON.stringify({ reset: true }));
        assert.strictEqual(resetRes.statusCode, 200);

        var pingAfterReset = await httpRequest({ hostname: '127.0.0.1', port: port, path: '/ota-custom-ping', method: 'GET' });
        assert.strictEqual(pingAfterReset.statusCode, 404, 'Custom OTA route must be removed after rollback reset');
    } finally {
        proxyService.resetOtaServiceHotpatch();
        await new Promise(function (resolve) { proxyService.stopProxyServer(resolve); });
    }
}

/* ==========================================================================
   TEST 3: Live LAN OTA Server, IndexedDB Persistence, Bootloader & Auto-Rollback
   ========================================================================== */
async function testLanServerDownloadBootloaderAndCrashGuard() {
    var lanSrv = await new Promise(function (resolve, reject) {
        otaTool.startLanOtaServer({ rootDir: ROOT, port: 0, host: '127.0.0.1', quiet: true, notes: 'Bản thử nghiệm LAN 4K' }, function (err, s) {
            if (err) reject(err); else resolve(s);
        });
    });
    var lanPort = lanSrv.address().port;
    var lanBase = 'http://127.0.0.1:' + lanPort;

    var lsMap = {};
    var mockIdb = createMockIndexedDb();
    var reloadCount = 0;
    var privateApiCapturedUrl = '';
    var privateApiCapturedHeaders = null;

    try {
        global.window = global;
        global.__TV_OTA_FACTORY_VERSION__ = '1.3.0';
        global.__TV_OTA_RUNTIME_CTX__ = null;
        global.localStorage = {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(lsMap, k) ? lsMap[k] : null; },
            setItem: function (k, v) { lsMap[k] = String(v); },
            removeItem: function (k) { delete lsMap[k]; }
        };
        global.indexedDB = mockIdb;
        global.location = {
            reload: function () { reloadCount++; }
        };
        global.fetch = function (url, opts) {
            if (url.indexOf('api.github.com/') !== -1) {
                privateApiCapturedUrl = url;
                privateApiCapturedHeaders = (opts && opts.headers) || {};
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    text: function () {
                        return Promise.resolve(JSON.stringify({
                            version: '1.4.2',
                            buildId: '1.4.2-priv99',
                            fingerprint: 'priv99',
                            notes: 'Bản cập nhật từ kho Private GitHub'
                        }));
                    }
                });
            }
            if (url.indexOf(':8123/__ota/') !== -1) {
                return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve('{"status":"ok"}'); } });
            }
            var parsed = proxyService.parseHttpUrl(url);
            return httpRequest({
                hostname: parsed.hostname,
                port: parsed.port,
                path: parsed.path,
                method: (opts && opts.method) || 'GET',
                headers: (opts && opts.headers) || {}
            }, opts && opts.body).then(function (r) {
                return {
                    ok: r.statusCode >= 200 && r.statusCode < 300,
                    status: r.statusCode,
                    text: function () { return Promise.resolve(r.body); }
                };
            });
        };

        delete require.cache[require.resolve('../js/ota.js')];
        var TVOTA = require('../js/ota.js');

        // 1. Private GitHub Token routes via GitHub Contents API with Bearer token
        TVOTA.updateConfig({
            githubUrl: 'https://github.com/VanNha586/TV-Movie-Browser',
            githubToken: 'ghp_testPrivateToken123',
            lanUrl: '127.0.0.1:' + lanPort
        });
        var privCheck = await TVOTA.checkForUpdate({ source: 'github' });
        assert.strictEqual(privCheck.ok, true);
        assert.strictEqual(privCheck.hasUpdate, true);
        assert.strictEqual(privCheck.remoteVersion, '1.4.2');
        assert.ok(privateApiCapturedUrl.indexOf('api.github.com/repos/VanNha586/TV-Movie-Browser/contents/ota/manifest.json') !== -1);
        assert.strictEqual(privateApiCapturedHeaders['Authorization'], 'Bearer ghp_testPrivateToken123');

        // 2. Real LAN OTA Server check & single-request bundle download into IndexedDB
        var lanCheck = await TVOTA.checkForUpdate({ source: 'lan' });
        assert.strictEqual(lanCheck.ok, true);
        assert.strictEqual(lanCheck.hasUpdate, true, 'LAN live server should offer instant update');
        assert.strictEqual(lanCheck.manifest.hasBundle, true);

        var progressEvents = [];
        var installRes = await TVOTA.downloadAndInstallUpdate({
            source: 'lan',
            skipReload: true,
            onProgress: function (p) { progressEvents.push(p.percent); }
        });
        assert.strictEqual(installRes.ok, true, 'LAN OTA download & install must succeed');
        assert.ok(progressEvents.length >= 3 && progressEvents[progressEvents.length - 1] === 100);
        assert.ok(mockIdb._stores.ota_bundles && mockIdb._stores.ota_bundles.active_bundle, 'Bundle must be stored in IndexedDB');

        // 2b. Verify positive OTA Bootloader execution from IndexedDB (mounts CSS, HTML body & ordered JS modules!)
        var customOtaBundle = JSON.parse(JSON.stringify(mockIdb._stores.ota_bundles.active_bundle));
        customOtaBundle.version = '1.4.5';
        customOtaBundle.files['css/style.css'] += '\n.ota-custom-v145 { color: #10B981; }';
        customOtaBundle.files['js/storage.js'] = 'window.TVStorage = { otaLoadedVersion: "1.4.5" };';
        customOtaBundle.files['js/remote.js'] = 'window.TVRemote = { otaLoadedVersion: "1.4.5" };';
        customOtaBundle.files['js/resolver.js'] = 'window.TVResolver = { otaLoadedVersion: "1.4.5" };';
        customOtaBundle.files['js/google-auth.js'] = 'window.TVGoogleAuth = { otaLoadedVersion: "1.4.5" };';
        customOtaBundle.files['js/player.js'] = 'window.TVPlayer = { otaLoadedVersion: "1.4.5" };';
        customOtaBundle.files['js/app.js'] = 'window.TVIcons = {}; function renderSettingsView(){} window.__OTA_APP_EXECUTED__ = "1.4.5"; if (window.TVOTA) window.TVOTA.markBootHealthy();';
        await TVOTA.saveBundleToStorage(customOtaBundle);

        var activeMeta145 = JSON.parse(lsMap['tv_movie_browser_ota_meta_v1']);
        activeMeta145.version = '1.4.5';
        activeMeta145.bootAttempts = 0;
        lsMap['tv_movie_browser_ota_meta_v1'] = JSON.stringify(activeMeta145);

        var staticLink = {
            disabled: false,
            getAttribute: function (k) { return k === 'href' ? 'css/style.css' : ''; }
        };
        var injectedStyleEl = null;
        var executedModules = [];
        global.document = {
            getElementById: function (id) { return id === 'tv-ota-active-stylesheet' ? injectedStyleEl : null; },
            querySelectorAll: function (sel) { return sel === 'link[rel="stylesheet"]' ? [staticLink] : []; },
            createElement: function (tag) {
                return {
                    tagName: tag.toUpperCase(),
                    id: '',
                    text: '',
                    textContent: '',
                    attrs: {},
                    setAttribute: function (k, v) { this.attrs[k] = v; }
                };
            },
            head: {
                appendChild: function (el) {
                    if (el.tagName === 'STYLE') {
                        injectedStyleEl = el;
                    } else if (el.tagName === 'SCRIPT' && el.text) {
                        executedModules.push(el.attrs['data-ota-module']);
                        /* jshint evil:true */
                        var Fn = Function;
                        (new Fn(el.text))();
                    }
                }
            },
            body: { innerHTML: '' }
        };

        var otaBootRes = await TVOTA.runBootloader();
        assert.strictEqual(otaBootRes.mode, 'ota', 'Valid OTA bundle in IndexedDB must boot in OTA mode');
        assert.strictEqual(otaBootRes.version, '1.4.5');
        assert.strictEqual(staticLink.disabled, true, 'Factory CSS link must be disabled when OTA stylesheet mounts');
        assert.ok(injectedStyleEl && injectedStyleEl.textContent.indexOf('.ota-custom-v145') !== -1);
        assert.ok(global.document.body.innerHTML.indexOf('id="app-shell"') !== -1 && global.document.body.innerHTML.indexOf('<script') === -1);
        assert.strictEqual(global.__OTA_APP_EXECUTED__, '1.4.5');
        assert.strictEqual(TVOTA.getStatus().factoryVersion, '1.3.0', 'Must preserve original factory .wgt version even after OTA');
        assert.strictEqual(JSON.parse(lsMap['tv_movie_browser_ota_meta_v1']).bootAttempts, 0, 'markBootHealthy must reset bootAttempts to 0');

        // 3. Simulate 2 consecutive boot crashes -> Watchdog Auto-Rollback must recover to factory .wgt!
        var savedMeta = JSON.parse(lsMap['tv_movie_browser_ota_meta_v1']);
        savedMeta.version = '1.3.8';
        savedMeta.bootAttempts = 2; // 2 failed boot attempts!
        lsMap['tv_movie_browser_ota_meta_v1'] = JSON.stringify(savedMeta);

        var loadedFactoryScripts = [];
        global.document = {
            createElement: function (tag) {
                var el = {
                    tagName: tag.toUpperCase(),
                    setAttribute: function () {},
                    src: '',
                    onload: null
                };
                return el;
            },
            body: {
                appendChild: function (el) {
                    if (el.src) {
                        loadedFactoryScripts.push(el.src);
                        if (el.onload) el.onload();
                    }
                }
            }
        };

        var bootAfterCrash = await TVOTA.runBootloader();
        assert.strictEqual(bootAfterCrash.mode, 'factory', '2-strike crash guard must auto-rollback to factory .wgt');
        assert.strictEqual(loadedFactoryScripts.length, 6, 'Must load all 6 factory scripts sequentially after rollback');
        assert.ok(TVOTA.getStatus().lastRollbackReason.indexOf('tự khôi phục về bản gốc') !== -1);
    } finally {
        await new Promise(function (resolve) { lanSrv.close(resolve); });
    }
}

/* ==========================================================================
   TEST 4: Interactive Settings UI & 1-Click TV Remote OTA Update Modal Flow
   ========================================================================== */
async function testSettingsUiOtaModalEndToEnd() {
    var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    var livePkg = otaTool.buildLivePackage({ rootDir: ROOT, version: '1.4.0', notes: 'Thêm nguồn Thuyết Minh 4K mới', hasBundle: true });

    var idMap = {};
    var docListeners = {};
    var winListeners = {};

    function makeClassList(initial) {
        var set = {};
        String(initial || '').split(/\s+/).filter(Boolean).forEach(function (c) { set[c] = true; });
        return {
            add: function (c) { set[c] = true; },
            remove: function (c) { delete set[c]; },
            contains: function (c) { return !!set[c]; },
            toggle: function (c, force) {
                var next = force !== undefined ? !!force : !set[c];
                if (next) set[c] = true; else delete set[c];
                return next;
            }
        };
    }

    function matchesSingle(el, sel) {
        if (!el || el.nodeType !== 1) return false;
        var s = sel.trim();
        if (!s) return false;
        if (s.indexOf(' ') !== -1) {
            var parts = s.split(/\s+/);
            if (!matchesSingle(el, parts[parts.length - 1])) return false;
            var cur = el.parentElement;
            for (var p = parts.length - 2; p >= 0; p--) {
                while (cur && !matchesSingle(cur, parts[p])) cur = cur.parentElement;
                if (!cur) return false;
                cur = cur.parentElement;
            }
            return true;
        }
        var tagMatch = s.match(/^[a-zA-Z0-9]+/);
        if (tagMatch && el.tagName !== tagMatch[0].toUpperCase()) return false;
        var idMatch = s.match(/#([a-zA-Z0-9_-]+)/);
        if (idMatch && el.id !== idMatch[1]) return false;
        var cr = /\.([a-zA-Z0-9_-]+)/g;
        var cm;
        while ((cm = cr.exec(s)) !== null) {
            if (!el.classList.contains(cm[1])) return false;
        }
        var ar = /\[([a-zA-Z0-9_-]+)(?:=["']?([^"'\]]*)["']?)?\]/g;
        var am;
        while ((am = ar.exec(s)) !== null) {
            var v = el.getAttribute(am[1]);
            if (am[2] !== undefined) {
                if (v !== am[2]) return false;
            } else if (v === null) {
                return false;
            }
        }
        return true;
    }

    function matchesAny(el, group) {
        var list = String(group || '').split(',');
        for (var i = 0; i < list.length; i++) {
            if (matchesSingle(el, list[i])) return true;
        }
        return false;
    }

    function registerIds(node) {
        if (!document.body || !document.body.contains(node)) return;
        if (node.id) idMap[node.id] = node;
        for (var i = 0; i < node.children.length; i++) registerIds(node.children[i]);
    }

    function unregisterIds(node) {
        if (node.id && idMap[node.id] === node) delete idMap[node.id];
        for (var i = 0; i < node.children.length; i++) unregisterIds(node.children[i]);
    }

    function walkAll(root, acc) {
        for (var i = 0; i < root.children.length; i++) {
            acc.push(root.children[i]);
            walkAll(root.children[i], acc);
        }
    }

    function isAncestorHidden(node) {
        var cur = node;
        while (cur && cur.nodeType === 1) {
            if (cur.classList.contains('is-hidden')) return true;
            if (cur.classList.contains('tv-view') && !cur.classList.contains('is-active')) return true;
            cur = cur.parentElement;
        }
        return false;
    }

    function parseSimpleHtmlInto(parent, rawHtml) {
        var tagRegex = /<(button|input|textarea|div|span|section|header|nav|main|aside|form|iframe|video|label|h1|h2|h3|p)\b([^>]*)>|<\/(button|input|textarea|div|span|section|header|nav|main|aside|form|iframe|video|label|h1|h2|h3|p)>/gi;
        var stack = [parent];
        var m;
        var autoIdx = 0;
        while ((m = tagRegex.exec(rawHtml)) !== null) {
            if (m[1]) {
                var tag = m[1].toUpperCase();
                var attrStr = m[2] || '';
                var selfClosing = tag === 'INPUT' || /\/\s*$/.test(attrStr);
                var attrs = {};
                var id = '';
                var cls = '';
                var val = '';
                var attrPairRe = /([a-zA-Z0-9_:-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
                var ap;
                while ((ap = attrPairRe.exec(attrStr)) !== null) {
                    var k = ap[1];
                    if (k === '/') continue;
                    var av = ap[2] !== undefined ? ap[2] : (ap[3] !== undefined ? ap[3] : (ap[4] !== undefined ? ap[4] : ''));
                    if (k === 'id') id = av;
                    else if (k === 'class') cls = av;
                    else if (k === 'value') val = av;
                    else attrs[k] = av;
                }
                autoIdx++;
                var child = createEl(tag, {
                    id: id,
                    className: cls,
                    value: val,
                    attrs: attrs,
                    rect: { left: 40 + (autoIdx % 6) * 220, top: 100 + Math.floor(autoIdx / 6) * 64, right: 240 + (autoIdx % 6) * 220, bottom: 152 + Math.floor(autoIdx / 6) * 64, width: 200, height: 52 }
                });
                stack[stack.length - 1].appendChild(child);
                if (!selfClosing) stack.push(child);
            } else if (m[3] && stack.length > 1) {
                stack.pop();
            }
        }
    }

    function createEl(tag, opts) {
        opts = opts || {};
        var listeners = {};
        var attrs = Object.assign({}, opts.attrs || {});
        var rect = opts.rect || { left: 40, top: 120, right: 260, bottom: 172, width: 220, height: 52 };
        var el = {
            nodeType: 1,
            tagName: String(tag || 'DIV').toUpperCase(),
            id: opts.id || '',
            classList: makeClassList(opts.className || ''),
            disabled: false,
            style: { display: 'block', visibility: 'visible', opacity: '1', width: '0%', color: '' },
            value: opts.value || '',
            textContent: '',
            _html: '',
            children: [],
            parentElement: null,
            parentNode: null,
            addEventListener: function (t, fn) {
                if (!listeners[t]) listeners[t] = [];
                listeners[t].push(fn);
            },
            dispatchEvent: function (ev) {
                var list = listeners[ev.type] || [];
                for (var i = 0; i < list.length; i++) list[i].call(el, ev);
                return !ev.defaultPrevented;
            },
            appendChild: function (c) {
                c.parentElement = el;
                c.parentNode = el;
                el.children.push(c);
                registerIds(c);
                return c;
            },
            removeChild: function (c) {
                var idx = el.children.indexOf(c);
                if (idx !== -1) {
                    el.children.splice(idx, 1);
                    c.parentElement = null;
                    c.parentNode = null;
                    unregisterIds(c);
                }
                return c;
            },
            contains: function (other) {
                var cur = other;
                while (cur) {
                    if (cur === el) return true;
                    cur = cur.parentElement;
                }
                return false;
            },
            matches: function (sel) { return matchesAny(el, sel); },
            closest: function (sel) {
                var cur = el;
                while (cur && cur.nodeType === 1) {
                    if (matchesAny(cur, sel)) return cur;
                    cur = cur.parentElement;
                }
                return null;
            },
            querySelectorAll: function (sel) {
                var all = [];
                walkAll(el, all);
                return all.filter(function (n) { return matchesAny(n, sel); });
            },
            querySelector: function (sel) { return el.querySelectorAll(sel)[0] || null; },
            getAttribute: function (k) {
                if (k === 'id') return el.id || null;
                return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null;
            },
            setAttribute: function (k, v) {
                if (k === 'id') {
                    el.id = String(v);
                    registerIds(el);
                } else {
                    attrs[k] = String(v);
                }
            },
            removeAttribute: function (k) { delete attrs[k]; },
            getBoundingClientRect: function () {
                if (isAncestorHidden(el) || el.style.display === 'none') {
                    return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
                }
                return rect;
            },
            focus: function () { document.activeElement = el; },
            blur: function () { if (document.activeElement === el) document.activeElement = document.body; },
            select: function () {},
            setSelectionRange: function () {},
            scrollIntoView: function () {},
            click: function () {
                el.dispatchEvent({
                    type: 'click',
                    currentTarget: el,
                    target: el,
                    defaultPrevented: false,
                    preventDefault: function () { this.defaultPrevented = true; },
                    stopPropagation: function () {}
                });
            },
            play: function () { return Promise.resolve(); },
            pause: function () {},
            load: function () {}
        };
        Object.defineProperty(el, 'innerHTML', {
            get: function () { return el._html; },
            set: function (v) {
                el._html = String(v || '');
                var copy = el.children.slice();
                for (var i = 0; i < copy.length; i++) el.removeChild(copy[i]);
                if (el._html.indexOf('<') !== -1) parseSimpleHtmlInto(el, el._html);
            }
        });
        return el;
    }

    var docEl = createEl('HTML', { id: 'doc-html' });
    var bodyEl = createEl('BODY', { id: 'doc-body' });
    var document = {
        readyState: 'complete',
        hidden: false,
        documentElement: docEl,
        body: bodyEl,
        activeElement: bodyEl,
        createElement: function (tag) { return createEl(tag); },
        getElementById: function (id) { return idMap[id] || null; },
        querySelectorAll: function (sel) { return bodyEl.querySelectorAll(sel); },
        querySelector: function (sel) { return bodyEl.querySelector(sel); },
        addEventListener: function (t, fn) {
            if (!docListeners[t]) docListeners[t] = [];
            docListeners[t].push(fn);
        },
        dispatchEvent: function (ev) {
            var list = docListeners[ev.type] || [];
            for (var i = 0; i < list.length; i++) list[i].call(document, ev);
            return !ev.defaultPrevented;
        }
    };
    docEl.appendChild(bodyEl);

    var bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    parseSimpleHtmlInto(bodyEl, bodyMatch[1]);

    var lsMap = {};
    var reloadTriggered = 0;
    var savedNavDesc = Object.getOwnPropertyDescriptor(global, 'navigator');

    try {
        global.window = global;
        global.document = document;
        global.self = global;
        global.top = global;
        global.innerWidth = 1920;
        global.innerHeight = 1080;
        global.__TV_OTA_FACTORY_VERSION__ = '1.3.0';
        global.__TV_OTA_RUNTIME_CTX__ = null;
        Object.defineProperty(global, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        global.location = { reload: function () { reloadTriggered++; } };
        global.getComputedStyle = function (el) {
            return {
                position: 'static',
                display: isAncestorHidden(el) ? 'none' : 'block',
                visibility: 'visible',
                opacity: '1'
            };
        };
        global.addEventListener = function (t, fn) {
            if (!winListeners[t]) winListeners[t] = [];
            winListeners[t].push(fn);
        };
        global.dispatchEvent = function (ev) {
            var list = winListeners[ev.type] || [];
            for (var i = 0; i < list.length; i++) list[i].call(global, ev);
        };
        global.localStorage = {
            getItem: function (k) { return Object.prototype.hasOwnProperty.call(lsMap, k) ? lsMap[k] : null; },
            setItem: function (k, v) { lsMap[k] = String(v); },
            removeItem: function (k) { delete lsMap[k]; }
        };
        global.indexedDB = createMockIndexedDb();
        global.fetch = function (url) {
            if (url.indexOf('ota/manifest.json') !== -1) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    text: function () { return Promise.resolve(JSON.stringify(livePkg.manifest)); }
                });
            }
            if (url.indexOf('ota/bundle.json') !== -1) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    text: function () { return Promise.resolve(JSON.stringify(livePkg.bundle)); }
                });
            }
            if (url.indexOf('/__ota/') !== -1) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    text: function () { return Promise.resolve('{"status":"ok"}'); }
                });
            }
            if (url.indexOf('/health') !== -1) {
                return Promise.reject(new Error('Mock direct mode'));
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () { return Promise.resolve({ items: [] }); },
                text: function () { return Promise.resolve('{"items":[]}'); }
            });
        };

        ['../js/ota.js', '../js/storage.js', '../js/remote.js', '../js/resolver.js', '../js/google-auth.js', '../js/player.js', '../js/app.js'].forEach(function (mod) {
            delete require.cache[require.resolve(mod)];
            require(mod);
        });

        await new Promise(function (r) { setTimeout(r, 90); });

        // 1. Navigate to Settings view -> verify #set-ota-update button is rendered at top
        var settingsNav = document.querySelector('#top-nav [data-nav="settings"]');
        settingsNav.click();
        var setOtaBtn = document.getElementById('set-ota-update');
        assert.ok(setOtaBtn, 'Settings view must display #set-ota-update button');

        // 2. Open OTA Update Modal -> click "Kiểm tra phiên bản mới"
        setOtaBtn.click();
        var checkOnlyBtn = document.getElementById('btn-ota-check-only');
        assert.ok(checkOnlyBtn, 'OTA modal must render #btn-ota-check-only');
        checkOnlyBtn.click();
        await new Promise(function (r) { setTimeout(r, 40); });

        assert.strictEqual(settingsNav.classList.contains('has-ota-badge'), true, 'Settings nav button must display orange OTA update dot when new version is available');
        assert.ok(document.getElementById('ota-modal-status-text').textContent.indexOf('1.4.0') !== -1);

        // 3. Click 1-touch "Cập nhật ngay từ GitHub" -> downloads, validates, saves to IndexedDB, updates version to v1.4.0!
        document.getElementById('btn-ota-update-github').click();
        await new Promise(function (r) { setTimeout(r, 80); });

        assert.strictEqual(global.TVOTA.getStatus().isOtaActive, true);
        assert.strictEqual(global.TVOTA.getStatus().runningVersion, '1.4.0');
        assert.strictEqual(settingsNav.classList.contains('has-ota-badge'), false, 'OTA badge clears once updated to v1.4.0');

        // 4. Re-open modal while running OTA v1.4.0 -> verify #btn-ota-rollback appears and rolls back cleanly to v1.3.0
        document.getElementById('btn-modal-close').click();
        document.getElementById('set-ota-update').click();
        var rollbackBtn = document.getElementById('btn-ota-rollback');
        assert.ok(rollbackBtn, 'Rollback button must appear when running an OTA update');
        rollbackBtn.click();
        await new Promise(function (r) { setTimeout(r, 320); });

        assert.strictEqual(global.TVOTA.getStatus().isOtaActive, false);
        assert.strictEqual(global.TVOTA.getStatus().runningVersion, '1.3.0');
        assert.ok(reloadTriggered >= 1, 'Should schedule app reload after OTA install/rollback');
        await new Promise(function (r) { setTimeout(r, 200); });
    } finally {
        if (savedNavDesc) {
            Object.defineProperty(global, 'navigator', savedNavDesc);
        }
    }
}

function readZipEntryNamesFromBuffer(buf) {
    var names = [];
    // Locate End of Central Directory (EOCD) signature 0x06054b50 near tail of .wgt ZIP archive
    var eocdOffset = -1;
    var minSearch = Math.max(0, buf.length - 65557);
    for (var i = buf.length - 22; i >= minSearch; i--) {
        if (buf[i] === 0x50 && buf[i + 1] === 0x4B && buf[i + 2] === 0x05 && buf[i + 3] === 0x06) {
            eocdOffset = i;
            break;
        }
    }
    assert.ok(eocdOffset >= 0, 'Debug/TV-Movie-Browser.wgt must be a valid ZIP archive with EOCD signature');
    var totalEntries = buf.readUInt16LE(eocdOffset + 10);
    var cdOffset = buf.readUInt32LE(eocdOffset + 16);
    var ptr = cdOffset;
    for (var e = 0; e < totalEntries && ptr + 46 <= buf.length; e++) {
        assert.strictEqual(buf.readUInt32LE(ptr), 0x02014B50, 'Central Directory entry must start with 0x02014b50');
        var uncompressedSize = buf.readUInt32LE(ptr + 24);
        var nameLen = buf.readUInt16LE(ptr + 28);
        var extraLen = buf.readUInt16LE(ptr + 30);
        var commentLen = buf.readUInt16LE(ptr + 32);
        var entryName = buf.slice(ptr + 46, ptr + 46 + nameLen).toString('utf8').replace(/\\/g, '/');
        names.push({ name: entryName, size: uncompressedSize });
        ptr += 46 + nameLen + extraLen + commentLen;
    }
    return names;
}

function testTizenWgtPackagingAndExcludesIntegrity() {
    var rootDir = path.resolve(__dirname, '..');
    var yamlPath = path.join(rootDir, 'tizen_web_project.yaml');
    var yamlText = fs.readFileSync(yamlPath, 'utf8');

    var filesBlockMatch = yamlText.match(/\nfiles:\s*\r?\n((?:\s*-\s*[^\r\n]+\r?\n)+)/);
    var excludesBlockMatch = yamlText.match(/\nexcludes:\s*\r?\n((?:\s*-\s*[^\r\n]+\r?\n)+)/);
    assert.ok(filesBlockMatch && filesBlockMatch[1], 'tizen_web_project.yaml must declare files: list');
    assert.ok(excludesBlockMatch && excludesBlockMatch[1], 'tizen_web_project.yaml must declare excludes: list');

    var parseYamlList = function (block) {
        return block
            .split(/\r?\n/)
            .map(function (l) { return l.replace(/^\s*-\s*/, '').trim(); })
            .filter(Boolean);
    };

    var listedFiles = parseYamlList(filesBlockMatch[1]);
    var excludePatterns = parseYamlList(excludesBlockMatch[1]);
    var excludeRegexes = excludePatterns.map(function (pat) {
        return { pattern: pat, regex: new RegExp(pat) };
    });

    // 1. Every OTA bundle file + config.xml + js/hls.min.js MUST be in `files:` AND MUST NEVER match any regex in `excludes:`
    //    (Regression guard for `ota/*` regex matching substring `ota` inside `js/ota.js` and stripping `js/ota.js` from `.wgt`!)
    var requiredWgtFiles = [
        'config.xml',
        'index.html',
        'css/style.css',
        'icon.png',
        'js/hls.min.js',
        'js/ota.js',
        'js/storage.js',
        'js/remote.js',
        'js/resolver.js',
        'js/google-auth.js',
        'js/player.js',
        'js/app.js',
        'service/proxy-service.js'
    ];

    requiredWgtFiles.forEach(function (reqFile) {
        assert.ok(
            listedFiles.indexOf(reqFile) !== -1,
            'Required runtime file "' + reqFile + '" must be listed under files: in tizen_web_project.yaml'
        );
        excludeRegexes.forEach(function (ex) {
            assert.strictEqual(
                ex.regex.test(reqFile),
                false,
                'Exclude regex "' + ex.pattern + '" in tizen_web_project.yaml must NEVER match runtime file "' + reqFile + '"'
            );
        });
    });

    // 2. Non-runtime directories (`ota/manifest.json`, `tests/...`, `tools/...`) MUST still be excluded from `.wgt`
    ['ota/manifest.json', 'tests/ota-update-system.test.js', 'tools/ota-tool.js'].forEach(function (devFile) {
        var isExcluded = excludeRegexes.some(function (ex) { return ex.regex.test(devFile); });
        assert.strictEqual(isExcluded, true, 'Dev/server file "' + devFile + '" must match excludes: in tizen_web_project.yaml');
    });

    // 3. index.html must include failsafe sequential script loader if window.TVOTA ever fails to initialize
    var indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    assert.ok(
        indexHtml.indexOf('if (window.TVOTA) return;') !== -1 && indexHtml.indexOf('fallbackScripts') !== -1,
        'index.html must include failsafe fallback script loader after js/ota.js'
    );

    // 4. If Debug/TV-Movie-Browser.wgt exists on disk, inspect its actual ZIP Central Directory to verify js/ota.js & all runtime assets are physically packed!
    var wgtPath = path.join(rootDir, 'Debug', 'TV-Movie-Browser.wgt');
    if (fs.existsSync(wgtPath)) {
        var wgtBuf = fs.readFileSync(wgtPath);
        var entries = readZipEntryNamesFromBuffer(wgtBuf);
        var entryMap = {};
        entries.forEach(function (ent) { entryMap[ent.name] = ent.size; });

        requiredWgtFiles.forEach(function (reqFile) {
            assert.ok(
                Object.prototype.hasOwnProperty.call(entryMap, reqFile) && entryMap[reqFile] > 0,
                'Debug/TV-Movie-Browser.wgt is missing required non-empty file: ' + reqFile
            );
        });
        assert.ok(
            Object.prototype.hasOwnProperty.call(entryMap, 'author-signature.xml') &&
            Object.prototype.hasOwnProperty.call(entryMap, 'signature1.xml'),
            'Debug/TV-Movie-Browser.wgt must contain Samsung Tizen author & distributor signatures'
        );
    }
}

(async function run() {
    console.log('Running Over-The-Air (OTA) In-App Update System Tests...');
    testHashingNormalizationAndValidation();
    console.log('  [PASS] 1. CRLF/LF hash invariance, GitHub/LAN URL normalizers & JS syntax/signature validation');
    await testProxyServiceOtaHotpatching();
    console.log('  [PASS] 2. Proxy Service in-memory hot-patching, iframe origin isolation (403) & rollback reset');
    await testLanServerDownloadBootloaderAndCrashGuard();
    console.log('  [PASS] 3. Live LAN OTA server, Private GitHub Token API, IndexedDB storage & 2-strike Crash-Guard Auto-Rollback');
    await testSettingsUiOtaModalEndToEnd();
    console.log('  [PASS] 4. End-to-End Settings UI, nav notification badge, 1-click GitHub OTA update & rollback modal');
    testTizenWgtPackagingAndExcludesIntegrity();
    console.log('  [PASS] 5. tizen_web_project.yaml exclude regex safety & Debug/TV-Movie-Browser.wgt ZIP archive verification');
    console.log('ALL OTA UPDATE SYSTEM TESTS PASSED!');
    process.exit(0);
})().catch(function (err) {
    console.error('OTA UPDATE TEST FAILED:', err);
    process.exit(1);
});
