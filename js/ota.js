(function (window) {
    'use strict';

    /* ==========================================================================
       TV MOVIE BROWSER — OVER-THE-AIR (OTA) BOOTLOADER & UPDATE MANAGER
       - Allows 1-click updates right on Samsung Tizen Smart TV without re-pushing .wgt
       - Supports BOTH Internet (GitHub Public/Private) and Local Wi-Fi/LAN PC live updates
       - Persists downloaded bundles in IndexedDB across TV power cycles (keeps origin & localStorage!)
       - Hot-patches embedded Tizen Node.js <tizen:service> proxy on 127.0.0.1:8123
       - Built-in syntax/integrity verification + 2-strike Watchdog Auto-Rollback to factory .wgt
       ========================================================================== */

    var CODE_VERSION = '1.3.10';
    var FACTORY_VERSION = window.__TV_OTA_FACTORY_VERSION__ || CODE_VERSION;
    window.__TV_OTA_FACTORY_VERSION__ = FACTORY_VERSION;

    var DEFAULT_GITHUB_URL = 'https://raw.githubusercontent.com/VanNha586/TV-Movie-Browser/master';
    var DEFAULT_LAN_PORT = 8124;
    var PROXY_BASE_URL = 'http://127.0.0.1:8123';

    var LS_META_KEY = 'tv_movie_browser_ota_meta_v1';
    var LS_CONFIG_KEY = 'tv_movie_browser_ota_cfg_v1';
    var LS_BUNDLE_FALLBACK_KEY = 'tv_movie_browser_ota_bundle_fb_v1';

    var IDB_NAME = 'TVMovieBrowserOTADB';
    var IDB_VERSION = 1;
    var IDB_STORE = 'ota_bundles';
    var IDB_ACTIVE_KEY = 'active_bundle';

    var MAX_BOOT_ATTEMPTS = 2;
    var BOOT_WATCHDOG_MS = 14000;

    var APP_SCRIPT_FILES = [
        'js/storage.js',
        'js/remote.js',
        'js/resolver.js',
        'js/google-auth.js',
        'js/player.js',
        'js/app.js'
    ];

    var OTA_BUNDLE_FILES = [
        'index.html',
        'css/style.css',
        'js/ota.js',
        'js/storage.js',
        'js/remote.js',
        'js/resolver.js',
        'js/google-auth.js',
        'js/player.js',
        'js/app.js',
        'service/proxy-service.js'
    ];

    var REQUIRED_SIGNATURES = {
        'index.html': ['id="app-shell"', 'id="video-overlay"', 'id="modal-backdrop"'],
        'css/style.css': ['#app-shell', '.tv-view'],
        'js/storage.js': ['TVStorage'],
        'js/remote.js': ['TVRemote'],
        'js/resolver.js': ['TVResolver'],
        'js/google-auth.js': ['TVGoogleAuth'],
        'js/player.js': ['TVPlayer'],
        'js/app.js': ['TVIcons', 'renderSettingsView']
    };

    var OPTIONAL_SIGNATURES = {
        'js/ota.js': ['TVOTA'],
        'service/proxy-service.js': ['createProxyHttpServer']
    };

    var prevCtx = window.__TV_OTA_RUNTIME_CTX__ || null;
    var runtimeState = {
        bootMode: prevCtx ? prevCtx.bootMode : 'factory', // 'factory' | 'ota'
        runningVersion: prevCtx ? prevCtx.runningVersion : FACTORY_VERSION,
        runningBuildId: prevCtx ? prevCtx.runningBuildId : '',
        runningFingerprint: prevCtx ? prevCtx.runningFingerprint : '',
        runningSource: prevCtx ? prevCtx.runningSource : 'wgt',
        installedAt: prevCtx ? prevCtx.installedAt : 0,
        installedNotes: prevCtx ? prevCtx.installedNotes : '',
        checking: false,
        installing: false,
        progressPercent: 0,
        progressLabel: '',
        latestUpdate: prevCtx ? prevCtx.latestUpdate : null,
        lastError: '',
        lastRollbackReason: prevCtx ? prevCtx.lastRollbackReason : '',
        proxyHotpatchedVersion: prevCtx ? prevCtx.proxyHotpatchedVersion : ''
    };

    var listeners = [];
    var memoryBundleFallback = null;
    var bootWatchdogTimer = null;

    function syncRuntimeCtxGlobal() {
        window.__TV_OTA_RUNTIME_CTX__ = {
            bootMode: runtimeState.bootMode,
            runningVersion: runtimeState.runningVersion,
            runningBuildId: runtimeState.runningBuildId,
            runningFingerprint: runtimeState.runningFingerprint,
            runningSource: runtimeState.runningSource,
            installedAt: runtimeState.installedAt,
            installedNotes: runtimeState.installedNotes,
            latestUpdate: runtimeState.latestUpdate,
            lastRollbackReason: runtimeState.lastRollbackReason,
            proxyHotpatchedVersion: runtimeState.proxyHotpatchedVersion
        };
    }

    function notify() {
        syncRuntimeCtxGlobal();
        var copy = listeners.slice();
        for (var i = 0; i < copy.length; i++) {
            try {
                copy[i](getStatus());
            } catch (e) {}
        }
    }

    function subscribe(fn) {
        if (typeof fn !== 'function') return function () {};
        listeners.push(fn);
        return function () {
            var idx = listeners.indexOf(fn);
            if (idx !== -1) listeners.splice(idx, 1);
        };
    }

    /* ---------- DETERMINISTIC LF-NORMALIZED FNV-1a HASH ---------- */
    function normalizeLf(text) {
        return String(text == null ? '' : text).replace(/\r\n/g, '\n');
    }

    function fnv1aHex(str) {
        var s = normalizeLf(str);
        var h = 0x811c9dc5;
        for (var i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
        }
        var hex = (h >>> 0).toString(16);
        while (hex.length < 8) hex = '0' + hex;
        return hex;
    }

    function computeBundleFingerprint(filesMap) {
        if (!filesMap || typeof filesMap !== 'object') return '';
        var acc = [];
        for (var i = 0; i < OTA_BUNDLE_FILES.length; i++) {
            var rel = OTA_BUNDLE_FILES[i];
            if (typeof filesMap[rel] === 'string' && filesMap[rel].length > 0) {
                acc.push(rel + ':' + fnv1aHex(filesMap[rel]));
            }
        }
        return acc.length ? fnv1aHex(acc.join('|')) : '';
    }

    /* ---------- SEMVER COMPARISON ---------- */
    function parseVersionParts(v) {
        var clean = String(v || '0.0.0').trim().replace(/^v/i, '').split('-')[0];
        var raw = clean.split('.');
        var out = [];
        for (var i = 0; i < 4; i++) {
            var n = parseInt(raw[i] || '0', 10);
            out.push(isNaN(n) ? 0 : n);
        }
        return out;
    }

    function compareVersions(a, b) {
        var pa = parseVersionParts(a);
        var pb = parseVersionParts(b);
        for (var i = 0; i < 4; i++) {
            if (pa[i] > pb[i]) return 1;
            if (pa[i] < pb[i]) return -1;
        }
        return 0;
    }

    /* ---------- URL & GITHUB SOURCE NORMALIZATION ---------- */
    function normalizeGithubSourceUrl(raw) {
        var s = String(raw || '').trim();
        if (!s) return DEFAULT_GITHUB_URL;
        s = s.replace(/\/+$/, '');

        // Convert https://github.com/<owner>/<repo>[.git][/tree/<branch>] -> raw.githubusercontent.com
        var ghMatch = s.match(/^https?:\/\/github\.com\/([^\/]+)\/([^\/]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^\/]+))?$/i);
        if (ghMatch) {
            return 'https://raw.githubusercontent.com/' + ghMatch[1] + '/' + ghMatch[2] + '/' + (ghMatch[3] || 'master');
        }
        if (!/^https?:\/\//i.test(s)) {
            s = 'https://' + s;
        }
        // Strip accidental trailing /ota/manifest.json or /config.xml
        s = s.replace(/\/(ota\/manifest\.json|ota\/bundle\.json|config\.xml)$/i, '');
        return s.replace(/\/+$/, '');
    }

    function parseGithubRepoSpec(normalizedBaseUrl) {
        var m = String(normalizedBaseUrl || '').match(/^https?:\/\/raw\.githubusercontent\.com\/([^\/]+)\/([^\/]+)\/(.+)$/i);
        if (!m) return null;
        return {
            owner: m[1],
            repo: m[2],
            branch: m[3]
        };
    }

    function normalizeLanUrl(raw) {
        var s = String(raw || '').trim();
        if (!s) return '';
        if (!/^https?:\/\//i.test(s)) {
            s = 'http://' + s;
        }
        s = s.replace(/\/(ota\/manifest\.json|ota\/bundle\.json)$/i, '').replace(/\/+$/, '');
        // If user entered bare IP/hostname without port (e.g. http://192.168.1.12), append :8124 automatically
        var hostPartMatch = s.match(/^(https?:\/\/)([^\/:]+)$/i);
        if (hostPartMatch) {
            s = hostPartMatch[1] + hostPartMatch[2] + ':' + DEFAULT_LAN_PORT;
        }
        return s;
    }

    /* ---------- PERSISTENT CONFIG & METADATA (LOCALSTORAGE) ---------- */
    function readJsonLs(key, fallback) {
        try {
            if (!window.localStorage) return fallback;
            var raw = window.localStorage.getItem(key);
            if (!raw) return fallback;
            var parsed = JSON.parse(raw);
            return (parsed && typeof parsed === 'object') ? parsed : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function writeJsonLs(key, val) {
        try {
            if (!window.localStorage) return false;
            if (val == null) {
                window.localStorage.removeItem(key);
            } else {
                window.localStorage.setItem(key, JSON.stringify(val));
            }
            return true;
        } catch (e) {
            return false;
        }
    }

    function getConfig() {
        var saved = readJsonLs(LS_CONFIG_KEY, {}) || {};
        return {
            githubUrl: normalizeGithubSourceUrl(saved.githubUrl || DEFAULT_GITHUB_URL),
            githubToken: String(saved.githubToken || '').trim(),
            lanUrl: normalizeLanUrl(saved.lanUrl || ''),
            autoCheck: saved.autoCheck !== false
        };
    }

    function updateConfig(partial) {
        var cur = getConfig();
        var next = {
            githubUrl: partial && partial.githubUrl !== undefined ? normalizeGithubSourceUrl(partial.githubUrl) : cur.githubUrl,
            githubToken: partial && partial.githubToken !== undefined ? String(partial.githubToken || '').trim() : cur.githubToken,
            lanUrl: partial && partial.lanUrl !== undefined ? normalizeLanUrl(partial.lanUrl) : cur.lanUrl,
            autoCheck: partial && partial.autoCheck !== undefined ? Boolean(partial.autoCheck) : cur.autoCheck
        };
        writeJsonLs(LS_CONFIG_KEY, next);
        notify();
        return next;
    }

    function readMeta() {
        return readJsonLs(LS_META_KEY, null);
    }

    function writeMeta(meta) {
        return writeJsonLs(LS_META_KEY, meta);
    }

    /* ---------- PERSISTENT BUNDLE STORAGE (INDEXEDDB + FALLBACK) ---------- */
    function openOtaDb() {
        return new Promise(function (resolve) {
            if (!window.indexedDB || typeof window.indexedDB.open !== 'function') {
                resolve(null);
                return;
            }
            var settled = false;
            var timer = setTimeout(function () {
                if (!settled) {
                    settled = true;
                    resolve(null);
                }
            }, 3500);

            try {
                var req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
                req.onupgradeneeded = function (ev) {
                    var db = ev.target.result;
                    if (!db.objectStoreNames.contains(IDB_STORE)) {
                        db.createObjectStore(IDB_STORE);
                    }
                };
                req.onsuccess = function (ev) {
                    if (!settled) {
                        settled = true;
                        clearTimeout(timer);
                        resolve(ev.target.result);
                    }
                };
                req.onerror = function () {
                    if (!settled) {
                        settled = true;
                        clearTimeout(timer);
                        resolve(null);
                    }
                };
            } catch (e) {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    resolve(null);
                }
            }
        });
    }

    function saveBundleToStorage(bundle) {
        memoryBundleFallback = bundle;
        return openOtaDb().then(function (db) {
            if (!db) {
                var okLs = writeJsonLs(LS_BUNDLE_FALLBACK_KEY, bundle);
                return okLs || Boolean(memoryBundleFallback);
            }
            return new Promise(function (resolve) {
                try {
                    var tx = db.transaction([IDB_STORE], 'readwrite');
                    var store = tx.objectStore(IDB_STORE);
                    store.put(bundle, IDB_ACTIVE_KEY);
                    tx.oncomplete = function () {
                        try { db.close(); } catch (e) {}
                        resolve(true);
                    };
                    tx.onerror = function () {
                        try { db.close(); } catch (e) {}
                        writeJsonLs(LS_BUNDLE_FALLBACK_KEY, bundle);
                        resolve(true);
                    };
                } catch (err) {
                    try { db.close(); } catch (e) {}
                    writeJsonLs(LS_BUNDLE_FALLBACK_KEY, bundle);
                    resolve(true);
                }
            });
        });
    }

    function loadBundleFromStorage() {
        return openOtaDb().then(function (db) {
            if (!db) {
                return memoryBundleFallback || readJsonLs(LS_BUNDLE_FALLBACK_KEY, null);
            }
            return new Promise(function (resolve) {
                try {
                    var tx = db.transaction([IDB_STORE], 'readonly');
                    var store = tx.objectStore(IDB_STORE);
                    var req = store.get(IDB_ACTIVE_KEY);
                    req.onsuccess = function () {
                        var res = req.result || memoryBundleFallback || readJsonLs(LS_BUNDLE_FALLBACK_KEY, null);
                        try { db.close(); } catch (e) {}
                        resolve(res);
                    };
                    req.onerror = function () {
                        try { db.close(); } catch (e) {}
                        resolve(memoryBundleFallback || readJsonLs(LS_BUNDLE_FALLBACK_KEY, null));
                    };
                } catch (err) {
                    try { db.close(); } catch (e) {}
                    resolve(memoryBundleFallback || readJsonLs(LS_BUNDLE_FALLBACK_KEY, null));
                }
            });
        });
    }

    function clearBundleFromStorage() {
        memoryBundleFallback = null;
        writeJsonLs(LS_BUNDLE_FALLBACK_KEY, null);
        return openOtaDb().then(function (db) {
            if (!db) return true;
            return new Promise(function (resolve) {
                try {
                    var tx = db.transaction([IDB_STORE], 'readwrite');
                    var store = tx.objectStore(IDB_STORE);
                    store.delete(IDB_ACTIVE_KEY);
                    tx.oncomplete = function () {
                        try { db.close(); } catch (e) {}
                        resolve(true);
                    };
                    tx.onerror = function () {
                        try { db.close(); } catch (e) {}
                        resolve(true);
                    };
                } catch (e) {
                    try { db.close(); } catch (err) {}
                    resolve(true);
                }
            });
        });
    }

    /* ---------- BUNDLE INTEGRITY & SYNTAX VALIDATION ---------- */
    function checkJsSyntax(code, fileLabel) {
        try {
            // Validates JS parsing without executing application code
            /* jshint evil:true */
            var Fn = Function;
            new Fn(code);
            return { ok: true };
        } catch (err) {
            if (err && err.name === 'SyntaxError') {
                return {
                    ok: false,
                    error: 'Lỗi cú pháp JavaScript trong tệp ' + fileLabel + ': ' + (err.message || 'SyntaxError')
                };
            }
            // Non-syntax error (e.g. strict CSP environment disallowing Function constructor)
            return { ok: true };
        }
    }

    function validateBundle(bundle, expectedHashes) {
        if (!bundle || typeof bundle !== 'object' || !bundle.files || typeof bundle.files !== 'object') {
            return { ok: false, error: 'Gói cập nhật không hợp lệ (thiếu danh sách tệp files).' };
        }

        var reqKeys = Object.keys(REQUIRED_SIGNATURES);
        var i;
        var j;
        for (i = 0; i < reqKeys.length; i++) {
            var rel = reqKeys[i];
            var content = bundle.files[rel];
            if (typeof content !== 'string' || content.trim().length < 30) {
                return { ok: false, error: 'Tệp cập nhật bị thiếu hoặc rỗng: ' + rel };
            }
            var sigs = REQUIRED_SIGNATURES[rel];
            for (j = 0; j < sigs.length; j++) {
                if (content.indexOf(sigs[j]) === -1) {
                    return {
                        ok: false,
                        error: 'Tệp ' + rel + ' không đúng định dạng ứng dụng (thiếu "' + sigs[j] + '").'
                    };
                }
            }
            if (/\.js$/i.test(rel)) {
                var syn = checkJsSyntax(content, rel);
                if (!syn.ok) return syn;
            }
        }

        var optKeys = Object.keys(OPTIONAL_SIGNATURES);
        for (i = 0; i < optKeys.length; i++) {
            var oRel = optKeys[i];
            var oContent = bundle.files[oRel];
            if (typeof oContent === 'string' && oContent.trim().length > 0) {
                var oSigs = OPTIONAL_SIGNATURES[oRel];
                for (j = 0; j < oSigs.length; j++) {
                    if (oContent.indexOf(oSigs[j]) === -1) {
                        return {
                            ok: false,
                            error: 'Tệp ' + oRel + ' không đúng định dạng (thiếu "' + oSigs[j] + '").'
                        };
                    }
                }
                if (/\.js$/i.test(oRel)) {
                    var oSyn = checkJsSyntax(oContent, oRel);
                    if (!oSyn.ok) return oSyn;
                }
            }
        }

        if (expectedHashes && typeof expectedHashes === 'object') {
            var hKeys = Object.keys(expectedHashes);
            for (i = 0; i < hKeys.length; i++) {
                var hk = hKeys[i];
                if (typeof bundle.files[hk] === 'string' && expectedHashes[hk]) {
                    var actualHash = fnv1aHex(bundle.files[hk]);
                    if (actualHash !== String(expectedHashes[hk]).toLowerCase()) {
                        return {
                            ok: false,
                            error: 'Sai mã kiểm tra toàn vẹn (checksum) ở tệp ' + hk + ' — vui lòng thử tải lại.'
                        };
                    }
                }
            }
        }

        return { ok: true };
    }

    /* ---------- NETWORK FETCH WITH CACHE-BUSTING, PRIVATE GITHUB & LOCAL PROXY FALLBACK ---------- */
    function appendCacheBuster(url) {
        return url + (url.indexOf('?') === -1 ? '?' : '&') + '_ota_ts=' + Date.now();
    }

    function httpFetchRaw(url, headers, timeoutMs) {
        return new Promise(function (resolve, reject) {
            if (typeof window.fetch !== 'function') {
                reject(new Error('Trình duyệt không hỗ trợ fetch API'));
                return;
            }
            var settled = false;
            var timer = setTimeout(function () {
                if (!settled) {
                    settled = true;
                    reject(new Error('Quá thời gian kết nối tải bản cập nhật (Timeout)'));
                }
            }, timeoutMs || 15000);

            var opts = {};
            var hdrKeys = headers ? Object.keys(headers) : [];
            if (hdrKeys.length > 0) {
                opts.headers = headers;
            }

            window.fetch(url, opts).then(function (res) {
                return res.text().then(function (txt) {
                    if (!settled) {
                        settled = true;
                        clearTimeout(timer);
                        resolve({
                            ok: Boolean(res.ok),
                            status: res.status || (res.ok ? 200 : 500),
                            text: txt
                        });
                    }
                });
            }).catch(function (err) {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    reject(err);
                }
            });
        });
    }

    function fetchSourceFile(baseUrl, relPath, githubToken) {
        var cleanBase = String(baseUrl || '').replace(/\/+$/, '');
        var cleanRel = String(relPath || '').replace(/^\/+/, '');
        var ghSpec = parseGithubRepoSpec(cleanBase);

        // If user provided a GitHub Token for a Private repo, use GitHub Contents API (CORS-enabled with raw Accept header)
        if (ghSpec && githubToken) {
            var encodedPath = cleanRel.split('/').map(encodeURIComponent).join('/');
            var apiUrl = appendCacheBuster(
                'https://api.github.com/repos/' + encodeURIComponent(ghSpec.owner) + '/' +
                encodeURIComponent(ghSpec.repo) + '/contents/' + encodedPath +
                '?ref=' + encodeURIComponent(ghSpec.branch)
            );
            var apiHeaders = {
                'Accept': 'application/vnd.github.raw+json',
                'Authorization': 'Bearer ' + githubToken
            };
            return httpFetchRaw(apiUrl, apiHeaders, 15000).catch(function () {
                var proxiedApi = PROXY_BASE_URL + '/raw?url=' + encodeURIComponent(apiUrl);
                return httpFetchRaw(proxiedApi, apiHeaders, 15000);
            });
        }

        // Public GitHub or LAN server: send clean simple GET (no custom headers -> zero CORS OPTIONS preflight issues!)
        var directUrl = appendCacheBuster(cleanBase + '/' + cleanRel);
        return httpFetchRaw(directUrl, null, 15000).catch(function (directErr) {
            // Do not relay local LAN / loopback URLs through 127.0.0.1:8123 if direct LAN connection failed
            if (/^http:\/\/(127\.|localhost|192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/i.test(directUrl)) {
                return Promise.reject(directErr);
            }
            var proxiedUrl = PROXY_BASE_URL + '/raw?url=' + encodeURIComponent(directUrl);
            return httpFetchRaw(proxiedUrl, null, 15000);
        });
    }

    function extractVersionFromConfigXml(xmlText) {
        var m = String(xmlText || '').match(/<widget\b[^>]*\bversion=["']([^"']+)["']/i);
        return m ? m[1].trim() : '';
    }

    /* ---------- BACKGROUND PROXY SERVICE HOT-PATCHING (127.0.0.1:8123) ---------- */
    function pushProxyServiceHotpatch(serviceCode, versionStr) {
        if (!serviceCode || typeof serviceCode !== 'string' || typeof window.fetch !== 'function') {
            return Promise.resolve(false);
        }
        return new Promise(function (resolve) {
            var timer = setTimeout(function () { resolve(false); }, 3000);
            window.fetch(PROXY_BASE_URL + '/__ota/hotpatch', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json; charset=UTF-8',
                    'X-TV-OTA-Client': 'tv-movie-browser-shell'
                },
                body: JSON.stringify({
                    version: String(versionStr || runtimeState.runningVersion || CODE_VERSION),
                    code: serviceCode
                })
            }).then(function (res) {
                clearTimeout(timer);
                if (res && res.ok) {
                    runtimeState.proxyHotpatchedVersion = String(versionStr || '');
                    syncRuntimeCtxGlobal();
                    resolve(true);
                } else {
                    resolve(false);
                }
            }).catch(function () {
                clearTimeout(timer);
                resolve(false);
            });
        });
    }

    function resetProxyServiceHotpatch() {
        if (typeof window.fetch !== 'function') return Promise.resolve(false);
        return new Promise(function (resolve) {
            var timer = setTimeout(function () { resolve(false); }, 2000);
            window.fetch(PROXY_BASE_URL + '/__ota/reset', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json; charset=UTF-8',
                    'X-TV-OTA-Client': 'tv-movie-browser-shell'
                },
                body: JSON.stringify({ reset: true })
            }).then(function (res) {
                clearTimeout(timer);
                runtimeState.proxyHotpatchedVersion = '';
                syncRuntimeCtxGlobal();
                resolve(Boolean(res && res.ok));
            }).catch(function () {
                clearTimeout(timer);
                resolve(false);
            });
        });
    }

    function scheduleProxyHotpatchSync(serviceCode, versionStr) {
        if (!serviceCode) return;
        if (window.TVResolver && typeof window.TVResolver.ensureProxyReady === 'function') {
            window.TVResolver.ensureProxyReady(false).then(function (isUp) {
                if (isUp) {
                    pushProxyServiceHotpatch(serviceCode, versionStr);
                }
            });
            return;
        }
        pushProxyServiceHotpatch(serviceCode, versionStr);
    }

    /* ---------- UPDATE CHECKING & INSTALLATION ---------- */
    function resolveTargetBaseUrl(sourceType, overrideConfig) {
        var cfg = overrideConfig || getConfig();
        if (sourceType === 'lan') {
            return {
                sourceType: 'lan',
                baseUrl: normalizeLanUrl(cfg.lanUrl),
                token: ''
            };
        }
        return {
            sourceType: 'github',
            baseUrl: normalizeGithubSourceUrl(cfg.githubUrl),
            token: cfg.githubToken
        };
    }

    function evaluateUpdateNeed(manifest) {
        var remoteVer = String((manifest && manifest.version) || '').trim();
        var remoteBuildId = String((manifest && manifest.buildId) || '').trim();
        var remoteFp = String((manifest && manifest.fingerprint) || '').trim();

        var curVer = runtimeState.runningVersion || FACTORY_VERSION;
        var curBuildId = runtimeState.runningBuildId || '';
        var curFp = runtimeState.runningFingerprint || '';

        var verCmp = remoteVer ? compareVersions(remoteVer, curVer) : 0;
        var diffFp = Boolean(remoteFp && curFp && remoteFp !== curFp);
        var diffBuild = Boolean(remoteBuildId && curBuildId && remoteBuildId !== curBuildId);
        // Also detect commit-level updates when running factory .wgt (curBuildId empty) if manifest version == factoryVersion
        // and manifest explicitly marks buildId/fingerprint newer than factory baseline when known
        var hasUpdate = (verCmp > 0) || diffFp || diffBuild;

        return {
            hasUpdate: hasUpdate,
            versionCompare: verCmp,
            remoteVersion: remoteVer || curVer,
            remoteBuildId: remoteBuildId,
            remoteFingerprint: remoteFp
        };
    }

    function checkForUpdate(options) {
        var opts = options || {};
        var sourceKind = opts.source === 'lan' ? 'lan' : 'github';
        var target = resolveTargetBaseUrl(sourceKind, opts.config);

        if (sourceKind === 'lan' && !target.baseUrl) {
            var noLanErr = 'Chưa nhập địa chỉ IP máy tính LAN (ví dụ: 192.168.1.10).';
            if (!opts.silent) {
                runtimeState.lastError = noLanErr;
                notify();
            }
            return Promise.resolve({ ok: false, hasUpdate: false, error: noLanErr });
        }

        runtimeState.checking = true;
        if (!opts.silent) {
            runtimeState.lastError = '';
            runtimeState.progressLabel = sourceKind === 'lan'
                ? 'Đang kết nối tới máy tính LAN (' + target.baseUrl + ')...'
                : 'Đang kiểm tra bản cập nhật mới trên GitHub...';
        }
        notify();

        return fetchSourceFile(target.baseUrl, 'ota/manifest.json', target.token).then(function (manRes) {
            if (manRes.ok && manRes.text) {
                try {
                    var parsedMan = JSON.parse(manRes.text);
                    if (parsedMan && typeof parsedMan === 'object' && parsedMan.version) {
                        return { manifest: parsedMan, fromManifest: true };
                    }
                } catch (e) {}
            }

            // Fallback: check config.xml directly from GitHub repo root
            return fetchSourceFile(target.baseUrl, 'config.xml', target.token).then(function (xmlRes) {
                if (!xmlRes.ok) {
                    var status = manRes.status || xmlRes.status || 0;
                    if (sourceKind === 'github' && (status === 401 || status === 403 || status === 404)) {
                        throw new Error(
                            target.token
                                ? 'GitHub từ chối truy cập (HTTP ' + status + '). Kiểm tra lại GitHub Token hoặc nhánh repo.'
                                : 'Kho GitHub đang để Riêng tư (Private) hoặc chưa đẩy nhánh master lên GitHub. Hãy mở Public kho GitHub, nhập GitHub Token hoặc cập nhật qua mạng LAN.'
                        );
                    }
                    throw new Error('Máy chủ cập nhật trả về lỗi HTTP ' + status);
                }
                var xmlVer = extractVersionFromConfigXml(xmlRes.text);
                if (!xmlVer) {
                    throw new Error('Không đọc được thông tin phiên bản từ config.xml trên nguồn cập nhật.');
                }
                return {
                    manifest: {
                        version: xmlVer,
                        buildId: '',
                        fingerprint: '',
                        releasedAt: '',
                        notes: 'Cập nhật trực tiếp từ mã nguồn nhánh GitHub',
                        hasBundle: false
                    },
                    fromManifest: false
                };
            });
        }).then(function (resolved) {
            var man = resolved.manifest;
            var evalRes = evaluateUpdateNeed(man);

            // On LAN live dev server, always surface update ready if server responded and build differs or running factory
            var isLanNew = (sourceKind === 'lan') && (
                evalRes.hasUpdate ||
                !runtimeState.runningFingerprint ||
                (man.fingerprint && man.fingerprint !== runtimeState.runningFingerprint)
            );
            var hasUpdate = evalRes.hasUpdate || isLanNew;

            var info = {
                sourceType: sourceKind,
                baseUrl: target.baseUrl,
                version: evalRes.remoteVersion,
                buildId: evalRes.remoteBuildId,
                fingerprint: evalRes.remoteFingerprint,
                releasedAt: man.releasedAt || '',
                notes: man.notes || '',
                hasBundle: Boolean(man.hasBundle),
                fileHashes: man.fileHashes || null,
                hasUpdate: hasUpdate,
                checkedAt: Date.now()
            };

            runtimeState.checking = false;
            runtimeState.progressLabel = '';
            if (hasUpdate || !runtimeState.latestUpdate || runtimeState.latestUpdate.sourceType === sourceKind) {
                runtimeState.latestUpdate = info;
            }
            var meta = readMeta();
            if (meta) {
                meta.lastCheckAt = info.checkedAt;
                writeMeta(meta);
            }
            notify();

            return {
                ok: true,
                hasUpdate: hasUpdate,
                currentVersion: runtimeState.runningVersion,
                remoteVersion: info.version,
                manifest: info
            };
        }).catch(function (err) {
            runtimeState.checking = false;
            runtimeState.progressLabel = '';
            var msg = (err && err.message) ? err.message : 'Không thể kết nối tới nguồn cập nhật.';
            if (sourceKind === 'lan' && msg.indexOf('Chưa nhập') === -1 && msg.indexOf('HTTP') === -1) {
                msg = 'Không kết nối được tới máy tính LAN (' + target.baseUrl + '). Hãy bật start-pc-ota-server.bat trên PC và đảm bảo TV cùng mạng Wi-Fi/LAN.';
            }
            if (!opts.silent) {
                runtimeState.lastError = msg;
            }
            notify();
            return {
                ok: false,
                hasUpdate: false,
                error: msg
            };
        });
    }

    function reportProgress(opts, pct, label) {
        runtimeState.progressPercent = pct;
        runtimeState.progressLabel = label;
        if (opts && typeof opts.onProgress === 'function') {
            try { opts.onProgress({ percent: pct, label: label }); } catch (e) {}
        }
        notify();
    }

    function downloadBundleFilesIndividually(target, manifestInfo, opts) {
        var filesMap = {};
        var total = OTA_BUNDLE_FILES.length;
        var idx = 0;

        function nextFile() {
            if (idx >= total) {
                return Promise.resolve(filesMap);
            }
            var rel = OTA_BUNDLE_FILES[idx];
            idx++;
            var pct = 12 + Math.round((idx / total) * 72);
            reportProgress(opts, pct, 'Đang tải tệp (' + idx + '/' + total + '): ' + rel + '...');

            return fetchSourceFile(target.baseUrl, rel, target.token).then(function (res) {
                if (res.ok && typeof res.text === 'string' && res.text.length > 0) {
                    filesMap[rel] = res.text;
                    return nextFile();
                }
                // Optional files (e.g. js/ota.js on older commits) shouldn't block core bundle if missing
                if (OPTIONAL_SIGNATURES[rel] && res.status === 404) {
                    return nextFile();
                }
                throw new Error('Không tải được tệp ' + rel + ' (HTTP ' + (res.status || 'ERR') + ')');
            });
        }

        return nextFile().then(function (collected) {
            var xmlVer = '';
            return fetchSourceFile(target.baseUrl, 'config.xml', target.token).then(function (xRes) {
                if (xRes.ok && xRes.text) xmlVer = extractVersionFromConfigXml(xRes.text);
            }).catch(function () {}).then(function () {
                var resolvedVer = (manifestInfo && manifestInfo.version) || xmlVer || runtimeState.runningVersion || FACTORY_VERSION;
                if (xmlVer && compareVersions(xmlVer, resolvedVer) > 0) {
                    resolvedVer = xmlVer;
                }
                return {
                    version: resolvedVer,
                    buildId: (manifestInfo && manifestInfo.buildId) || '',
                    releasedAt: (manifestInfo && manifestInfo.releasedAt) || new Date().toISOString(),
                    notes: (manifestInfo && manifestInfo.notes) || '',
                    files: collected
                };
            });
        });
    }

    function downloadAndInstallUpdate(options) {
        var opts = options || {};
        if (runtimeState.installing) {
            return Promise.resolve({ ok: false, error: 'Đang tiến hành tải bản cập nhật, vui lòng đợi...' });
        }

        var sourceKind = opts.source === 'lan' ? 'lan' : 'github';
        var target = resolveTargetBaseUrl(sourceKind, opts.config);
        if (sourceKind === 'lan' && !target.baseUrl) {
            var lanErr = 'Chưa nhập địa chỉ IP máy tính LAN (ví dụ: 192.168.1.10).';
            runtimeState.lastError = lanErr;
            notify();
            return Promise.resolve({ ok: false, error: lanErr });
        }

        runtimeState.installing = true;
        runtimeState.lastError = '';
        reportProgress(opts, 5, 'Đang kiểm tra thông tin gói cập nhật...');

        return checkForUpdate({
            source: sourceKind,
            config: opts.config,
            silent: true
        }).then(function (checkRes) {
            if (!checkRes.ok) {
                throw new Error(checkRes.error || 'Không kết nối được nguồn cập nhật.');
            }
            var man = checkRes.manifest;

            // Fast single-request bundle download if server supports /ota/bundle.json (e.g. LAN PC server)
            if (man && man.hasBundle) {
                reportProgress(opts, 35, 'Đang tải gói cập nhật tốc độ cao từ ' + (sourceKind === 'lan' ? 'Máy tính LAN' : 'GitHub') + '...');
                return fetchSourceFile(target.baseUrl, 'ota/bundle.json', target.token).then(function (bRes) {
                    if (bRes.ok && bRes.text) {
                        var parsedBundle = JSON.parse(bRes.text);
                        if (parsedBundle && parsedBundle.files) {
                            return { bundle: parsedBundle, manifest: man };
                        }
                    }
                    return downloadBundleFilesIndividually(target, man, opts).then(function (b) {
                        return { bundle: b, manifest: man };
                    });
                }).catch(function () {
                    return downloadBundleFilesIndividually(target, man, opts).then(function (b) {
                        return { bundle: b, manifest: man };
                    });
                });
            }

            return downloadBundleFilesIndividually(target, man, opts).then(function (b) {
                return { bundle: b, manifest: man };
            });
        }).then(function (pkg) {
            var bundle = pkg.bundle;
            var man = pkg.manifest;

            reportProgress(opts, 88, 'Đang kiểm tra tính toàn vẹn & cú pháp mã nguồn...');
            var val = validateBundle(bundle, man && man.fileHashes);
            if (!val.ok) {
                throw new Error(val.error);
            }

            var computedFp = computeBundleFingerprint(bundle.files);
            // If forceUpdate is false and fingerprint matches current active bundle AND version isn't higher, inform user
            if (opts.onlyIfChanged && runtimeState.runningFingerprint && computedFp === runtimeState.runningFingerprint &&
                compareVersions(bundle.version, runtimeState.runningVersion) <= 0) {
                runtimeState.installing = false;
                runtimeState.progressPercent = 0;
                runtimeState.progressLabel = '';
                notify();
                return {
                    ok: true,
                    alreadyUpToDate: true,
                    version: runtimeState.runningVersion
                };
            }

            bundle.fingerprint = computedFp;
            bundle.installedAt = Date.now();
            bundle.sourceType = sourceKind;

            reportProgress(opts, 94, 'Đang lưu bản cập nhật vào bộ nhớ TV...');
            return saveBundleToStorage(bundle).then(function (savedOk) {
                if (!savedOk) {
                    throw new Error('Bộ nhớ TV không đủ dung lượng lưu gói cập nhật.');
                }

                var newMeta = {
                    active: true,
                    version: String(bundle.version || FACTORY_VERSION),
                    buildId: String(bundle.buildId || computedFp),
                    fingerprint: computedFp,
                    sourceType: sourceKind,
                    installedAt: bundle.installedAt,
                    notes: String(bundle.notes || (man && man.notes) || ''),
                    bootAttempts: 0,
                    forceInstalled: true,
                    lastRollbackReason: ''
                };
                writeMeta(newMeta);

                runtimeState.bootMode = 'ota';
                runtimeState.runningVersion = newMeta.version;
                runtimeState.runningBuildId = newMeta.buildId;
                runtimeState.runningFingerprint = newMeta.fingerprint;
                runtimeState.runningSource = sourceKind;
                runtimeState.installedAt = newMeta.installedAt;
                runtimeState.installedNotes = newMeta.notes;
                if (runtimeState.latestUpdate) {
                    runtimeState.latestUpdate.hasUpdate = false;
                }

                reportProgress(opts, 98, 'Đang đồng bộ dịch vụ Local Proxy nền...');
                var proxyCode = bundle.files['service/proxy-service.js'] || '';
                var hotpatchPromise = (window.TVResolver && typeof window.TVResolver.isProxyReady === 'function' && !window.TVResolver.isProxyReady())
                    ? Promise.resolve(false)
                    : pushProxyServiceHotpatch(proxyCode, newMeta.version);
                return hotpatchPromise.then(function () {
                    runtimeState.installing = false;
                    reportProgress(opts, 100, 'Cập nhật hoàn tất! Đang khởi động lại ứng dụng...');

                    if (!opts.skipReload) {
                        setTimeout(function () {
                            reloadApp();
                        }, 450);
                    }
                    return {
                        ok: true,
                        alreadyUpToDate: false,
                        version: newMeta.version,
                        fingerprint: computedFp,
                        sourceType: sourceKind
                    };
                });
            });
        }).catch(function (err) {
            runtimeState.installing = false;
            runtimeState.progressPercent = 0;
            runtimeState.progressLabel = '';
            runtimeState.lastError = (err && err.message) ? err.message : 'Cập nhật thất bại.';
            notify();
            return {
                ok: false,
                error: runtimeState.lastError
            };
        });
    }

    /* ---------- ROLLBACK TO FACTORY .WGT & CRASH WATCHDOG ---------- */
    function reloadApp() {
        try {
            if (window.location && typeof window.location.reload === 'function') {
                window.location.reload();
            }
        } catch (e) {}
    }

    function rollbackToFactory(options) {
        var opts = options || {};
        var reason = String(opts.reason || '');
        writeMeta({
            active: false,
            version: FACTORY_VERSION,
            buildId: '',
            fingerprint: '',
            sourceType: 'wgt',
            installedAt: 0,
            notes: '',
            bootAttempts: 0,
            forceInstalled: false,
            lastRollbackReason: reason
        });

        runtimeState.bootMode = 'factory';
        runtimeState.runningVersion = FACTORY_VERSION;
        runtimeState.runningBuildId = '';
        runtimeState.runningFingerprint = '';
        runtimeState.runningSource = 'wgt';
        runtimeState.installedAt = 0;
        runtimeState.installedNotes = '';
        runtimeState.lastRollbackReason = reason;

        return clearBundleFromStorage().then(function () {
            if (window.TVResolver && typeof window.TVResolver.isProxyReady === 'function' && !window.TVResolver.isProxyReady()) {
                return false;
            }
            return resetProxyServiceHotpatch();
        }).then(function () {
            notify();
            if (!opts.skipReload) {
                setTimeout(function () {
                    reloadApp();
                }, 250);
            }
            return { ok: true, version: FACTORY_VERSION };
        });
    }

    function markBootHealthy() {
        if (bootWatchdogTimer) {
            clearTimeout(bootWatchdogTimer);
            bootWatchdogTimer = null;
        }
        var meta = readMeta();
        if (meta && meta.active && meta.bootAttempts > 0) {
            meta.bootAttempts = 0;
            writeMeta(meta);
        }
    }

    /* ---------- BOOTLOADER EXECUTION (OTA BUNDLE VS FACTORY .WGT) ---------- */
    function extractBodyShellWithoutScripts(fullHtml) {
        var m = String(fullHtml || '').match(/<body[^>]*>([\s\S]*?)<\/body>/i);
        if (!m) return '';
        // Strip <script>...</script> tags so bootloader controls exact ordered JS execution
        return m[1].replace(/<script\b[\s\S]*?<\/script>/gi, '').trim();
    }

    function applyOtaCssToDom(cssText) {
        if (!cssText || !window.document) return;
        var doc = window.document;
        var head = doc.head || doc.getElementsByTagName('head')[0] || doc.body;
        if (!head) return;

        var existingOtaStyle = doc.getElementById('tv-ota-active-stylesheet');
        if (!existingOtaStyle) {
            existingOtaStyle = doc.createElement('style');
            existingOtaStyle.id = 'tv-ota-active-stylesheet';
            existingOtaStyle.setAttribute('type', 'text/css');
            head.appendChild(existingOtaStyle);
        }
        existingOtaStyle.textContent = cssText;

        // Disable static factory <link href="css/style.css"> so removed CSS rules don't linger
        if (doc.querySelectorAll) {
            var links = doc.querySelectorAll('link[rel="stylesheet"]');
            for (var i = 0; i < links.length; i++) {
                var href = links[i].getAttribute ? (links[i].getAttribute('href') || '') : '';
                if (href.indexOf('style.css') !== -1) {
                    links[i].disabled = true;
                }
            }
        }
    }

    function executeInlineModuleScript(code, relPath) {
        var doc = window.document;
        var target = doc.head || doc.body || doc.documentElement;
        var s = doc.createElement('script');
        s.setAttribute('type', 'text/javascript');
        s.setAttribute('data-ota-module', relPath);
        s.text = code + '\n//# sourceURL=ota://' + relPath;
        target.appendChild(s);
    }

    function loadFactoryScriptsSequentially(files, onDone) {
        var doc = window.document;
        if (!doc || !doc.createElement) {
            if (onDone) onDone();
            return;
        }
        var target = doc.body || doc.head || doc.documentElement;
        var idx = 0;

        function loadNext() {
            if (idx >= files.length) {
                if (onDone) onDone();
                return;
            }
            var src = files[idx++];
            var el = doc.createElement('script');
            el.setAttribute('type', 'text/javascript');
            el.src = src;
            el.async = false;
            el.onload = loadNext;
            el.onerror = function () {
                console.error('[TVOTA] Failed loading factory script:', src);
                loadNext();
            };
            target.appendChild(el);
        }

        loadNext();
    }

    function bootFactoryMode(rollbackNote) {
        runtimeState.bootMode = 'factory';
        runtimeState.runningVersion = FACTORY_VERSION;
        runtimeState.runningBuildId = '';
        runtimeState.runningFingerprint = '';
        runtimeState.runningSource = 'wgt';
        runtimeState.installedAt = 0;
        runtimeState.installedNotes = '';
        if (rollbackNote) {
            runtimeState.lastRollbackReason = rollbackNote;
        }
        syncRuntimeCtxGlobal();

        return new Promise(function (resolve) {
            loadFactoryScriptsSequentially(APP_SCRIPT_FILES, function () {
                resolve({ mode: 'factory', version: FACTORY_VERSION });
            });
        });
    }

    function runBootloader() {
        var meta = readMeta();

        if (!meta || !meta.active) {
            if (meta && meta.lastRollbackReason) {
                runtimeState.lastRollbackReason = meta.lastRollbackReason;
            }
            return bootFactoryMode();
        }

        // If user manually installed a newer .wgt over an older OTA version, auto-retire the obsolete OTA bundle!
        if (meta.version && compareVersions(meta.version, FACTORY_VERSION) < 0) {
            writeMeta(null);
            clearBundleFromStorage();
            return bootFactoryMode();
        }

        // 2-Strike Crash-Guard Watchdog: auto-rollback if OTA bundle previously failed twice before healthy boot
        if ((meta.bootAttempts || 0) >= MAX_BOOT_ATTEMPTS) {
            var crashReason = 'Bản cập nhật OTA (v' + (meta.version || '?') + ') gặp sự cố khi khởi động nên hệ thống đã tự khôi phục về bản gốc (.wgt v' + FACTORY_VERSION + ').';
            return rollbackToFactory({ reason: crashReason, skipReload: true }).then(function () {
                return bootFactoryMode(crashReason);
            });
        }

        meta.bootAttempts = (meta.bootAttempts || 0) + 1;
        writeMeta(meta);

        return loadBundleFromStorage().then(function (bundle) {
            var val = validateBundle(bundle, null);
            if (!val.ok) {
                var corruptReason = 'Gói OTA lưu trên TV không hợp lệ (' + val.error + ') — đã quay về bản gốc .wgt.';
                return rollbackToFactory({ reason: corruptReason, skipReload: true }).then(function () {
                    return bootFactoryMode(corruptReason);
                });
            }

            // Configure runtime metadata BEFORE upgraded js/ota.js or js/app.js runs
            runtimeState.bootMode = 'ota';
            runtimeState.runningVersion = String(meta.version || bundle.version || FACTORY_VERSION);
            runtimeState.runningBuildId = String(meta.buildId || bundle.buildId || '');
            runtimeState.runningFingerprint = String(meta.fingerprint || bundle.fingerprint || computeBundleFingerprint(bundle.files));
            runtimeState.runningSource = String(meta.sourceType || bundle.sourceType || 'github');
            runtimeState.installedAt = meta.installedAt || bundle.installedAt || 0;
            runtimeState.installedNotes = String(meta.notes || bundle.notes || '');
            syncRuntimeCtxGlobal();

            // Arm boot watchdog timer (cancelled as soon as app.js calls TVOTA.markBootHealthy())
            bootWatchdogTimer = setTimeout(function () {
                var splash = window.document && window.document.getElementById('app-boot-splash');
                var stillStuckOnSplash = splash && splash.classList && !splash.classList.contains('is-dismissed');
                if (stillStuckOnSplash) {
                    rollbackToFactory({
                        reason: 'Bản cập nhật OTA (v' + runtimeState.runningVersion + ') bị treo ở màn hình khởi động — đã tự khôi phục bản gốc.',
                        skipReload: false
                    });
                }
            }, BOOT_WATCHDOG_MS);

            try {
                // 1. Apply updated CSS
                if (bundle.files['css/style.css']) {
                    applyOtaCssToDom(bundle.files['css/style.css']);
                }

                // 2. Apply updated HTML DOM body shell (without <script> tags)
                var newBodyShell = extractBodyShellWithoutScripts(bundle.files['index.html']);
                if (newBodyShell && window.document && window.document.body) {
                    window.document.body.innerHTML = newBodyShell;
                }

                // 3. Upgrade TVOTA runtime manager methods if bundle carries a newer js/ota.js
                if (bundle.files['js/ota.js']) {
                    window.__TV_OTA_SKIP_AUTOBOOT__ = true;
                    try {
                        executeInlineModuleScript(bundle.files['js/ota.js'], 'js/ota.js');
                    } finally {
                        window.__TV_OTA_SKIP_AUTOBOOT__ = false;
                    }
                }

                // 4. Execute ordered application JS modules
                for (var i = 0; i < APP_SCRIPT_FILES.length; i++) {
                    var modPath = APP_SCRIPT_FILES[i];
                    executeInlineModuleScript(bundle.files[modPath], modPath);
                }

                // Verify core globals registered cleanly
                if (!window.TVStorage || !window.TVRemote || !window.TVResolver || !window.TVPlayer) {
                    throw new Error('Mô-đun cốt lõi không khởi tạo đầy đủ sau khi nạp gói OTA.');
                }

                // 5. Schedule hot-patch of background Tizen Node.js Proxy Service (only if proxy is ready)
                if (bundle.files['service/proxy-service.js']) {
                    scheduleProxyHotpatchSync(bundle.files['service/proxy-service.js'], runtimeState.runningVersion);
                }

                return {
                    mode: 'ota',
                    version: runtimeState.runningVersion,
                    fingerprint: runtimeState.runningFingerprint
                };
            } catch (bootErr) {
                if (bootWatchdogTimer) {
                    clearTimeout(bootWatchdogTimer);
                    bootWatchdogTimer = null;
                }
                var errReason = 'Lỗi nạp gói cập nhật OTA: ' + ((bootErr && bootErr.message) || 'Unknown') + ' — đã tự khôi phục bản gốc.';
                return rollbackToFactory({ reason: errReason, skipReload: false });
            }
        });
    }

    function clearRollbackNotice() {
        runtimeState.lastRollbackReason = '';
        var meta = readMeta();
        if (meta && meta.lastRollbackReason) {
            meta.lastRollbackReason = '';
            writeMeta(meta);
        }
        syncRuntimeCtxGlobal();
    }

    function getStatus() {
        return {
            factoryVersion: FACTORY_VERSION,
            codeVersion: CODE_VERSION,
            bootMode: runtimeState.bootMode,
            isOtaActive: runtimeState.bootMode === 'ota',
            runningVersion: runtimeState.runningVersion,
            runningBuildId: runtimeState.runningBuildId,
            runningFingerprint: runtimeState.runningFingerprint,
            runningSource: runtimeState.runningSource,
            installedAt: runtimeState.installedAt,
            installedNotes: runtimeState.installedNotes,
            checking: runtimeState.checking,
            installing: runtimeState.installing,
            progressPercent: runtimeState.progressPercent,
            progressLabel: runtimeState.progressLabel,
            latestUpdate: runtimeState.latestUpdate,
            hasAvailableUpdate: Boolean(runtimeState.latestUpdate && runtimeState.latestUpdate.hasUpdate),
            lastError: runtimeState.lastError,
            lastRollbackReason: runtimeState.lastRollbackReason,
            proxyHotpatchedVersion: runtimeState.proxyHotpatchedVersion,
            config: getConfig()
        };
    }

    var api = {
        FACTORY_VERSION: FACTORY_VERSION,
        DEFAULT_GITHUB_URL: DEFAULT_GITHUB_URL,
        DEFAULT_LAN_PORT: DEFAULT_LAN_PORT,
        OTA_BUNDLE_FILES: OTA_BUNDLE_FILES,
        APP_SCRIPT_FILES: APP_SCRIPT_FILES,
        fnv1aHex: fnv1aHex,
        computeBundleFingerprint: computeBundleFingerprint,
        compareVersions: compareVersions,
        normalizeGithubSourceUrl: normalizeGithubSourceUrl,
        parseGithubRepoSpec: parseGithubRepoSpec,
        normalizeLanUrl: normalizeLanUrl,
        getConfig: getConfig,
        updateConfig: updateConfig,
        getStatus: getStatus,
        subscribe: subscribe,
        validateBundle: validateBundle,
        checkForUpdate: checkForUpdate,
        downloadAndInstallUpdate: downloadAndInstallUpdate,
        rollbackToFactory: rollbackToFactory,
        markBootHealthy: markBootHealthy,
        clearRollbackNotice: clearRollbackNotice,
        pushProxyServiceHotpatch: pushProxyServiceHotpatch,
        resetProxyServiceHotpatch: resetProxyServiceHotpatch,
        saveBundleToStorage: saveBundleToStorage,
        loadBundleFromStorage: loadBundleFromStorage,
        clearBundleFromStorage: clearBundleFromStorage,
        runBootloader: runBootloader
    };

    window.TVOTA = api;
    syncRuntimeCtxGlobal();

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }

    var isCommonJsTestEnv = (typeof module !== 'undefined' && module.exports && !window.__TV_OTA_ENABLE_AUTOBOOT__);
    if (!window.__TV_OTA_SKIP_AUTOBOOT__ && !window.__TV_OTA_DISABLE_AUTOBOOT__ && !isCommonJsTestEnv) {
        runBootloader();
    }
})(typeof window !== 'undefined' ? window : global);
