'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');
var http = require('http');

var ROOT = path.join(__dirname, '..');
var proxyService = require('../service/proxy-service.js');

/* ==========================================================================
   HTTP Helpers
   ========================================================================== */
function httpRequest(method, urlStr, payloadStr, customHeaders) {
    var parsed = proxyService.parseHttpUrl(urlStr);
    return new Promise(function (resolve, reject) {
        var headers = Object.assign({}, customHeaders || {});
        if (payloadStr) {
            headers['Content-Length'] = Buffer.byteLength(payloadStr, 'utf8');
            if (!headers['Content-Type']) {
                headers['Content-Type'] = 'application/json; charset=utf-8';
            }
        }
        var req = http.request({
            hostname: parsed.hostname,
            port: parsed.port,
            path: parsed.path,
            method: method,
            headers: headers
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
        if (payloadStr) req.write(payloadStr, 'utf8');
        req.end();
    });
}

/* ==========================================================================
   PART 1: Live HTTP OAuth Callback/Poll Relay & Google Auth Interception
   ========================================================================== */
async function runProxyOAuthRelayTests() {
    // 1. Static HTML rewrite preserves accounts.google.com/gsi/button unproxied while proxying regular video embeds
    var dailymotionSample =
        '<!DOCTYPE html><html><head><title>Dailymotion</title></head><body>' +
        '<div class="gsi-btn"><iframe src="https://accounts.google.com/gsi/button?client_id=999.apps.googleusercontent.com"></iframe></div>' +
        '<iframe src="https://geo.dailymotion.com/player.html?video=x8test"></iframe>' +
        '</body></html>';

    var rewritten = proxyService.rewriteProxiedHtml(
        dailymotionSample,
        'https://www.dailymotion.com/user/nhax12p',
        'http://127.0.0.1:8123'
    );

    assert.ok(
        rewritten.indexOf('src="https://accounts.google.com/gsi/button?client_id=999.apps.googleusercontent.com"') !== -1,
        'Google Identity Services button iframe must NOT be rewritten through 127.0.0.1/proxy'
    );
    assert.ok(
        rewritten.indexOf('http://127.0.0.1:8123/proxy?url=https%3A%2F%2Fgeo.dailymotion.com%2Fplayer.html%3Fvideo%3Dx8test') !== -1,
        'Non-Google video player iframes must still be rewritten through local proxy'
    );
    assert.ok(
        rewritten.indexOf('tv-site-google-login-intercepted') !== -1 &&
        rewritten.indexOf('data-tv-gsi-guarded') !== -1,
        'Injected bridge must intercept external-site Google OAuth popups and guarded GSI buttons'
    );

    // 2. Live HTTP tests for /oauth/callback, /oauth/token-relay, /oauth/poll, and /proxy Google Auth protection
    var srv = await new Promise(function (resolve, reject) {
        proxyService.startProxyServer(0, function (err, s) {
            if (err) reject(err); else resolve(s);
        });
    });
    var port = srv.address().port;
    var base = 'http://127.0.0.1:' + port;

    try {
        // 2a. GET /oauth/callback returns HTML callback bridge
        var cbRes = await httpRequest('GET', base + '/oauth/callback');
        assert.strictEqual(cbRes.statusCode, 200);
        assert.ok(cbRes.body.indexOf('tv-google-oauth-callback') !== -1, 'OAuth callback HTML must postMessage to opener');
        assert.ok(cbRes.body.indexOf('/oauth/token-relay') !== -1, 'OAuth callback HTML must relay token to local server for COOP safety');

        // 2b. Poll before relay returns { status: "pending" }
        var pollBefore = await httpRequest('GET', base + '/oauth/poll?state=st_unit_1');
        assert.strictEqual(pollBefore.statusCode, 200);
        assert.strictEqual(JSON.parse(pollBefore.body).status, 'pending');

        // 2c. POST /oauth/token-relay stores token -> GET /oauth/poll returns once and deletes
        var relayRes = await httpRequest('POST', base + '/oauth/token-relay', JSON.stringify({
            state: 'st_unit_1',
            accessToken: 'ya29.mock_access_token_123',
            expiresIn: 3599,
            error: ''
        }));
        assert.strictEqual(relayRes.statusCode, 200);
        assert.strictEqual(JSON.parse(relayRes.body).status, 'ok');

        var pollHit = await httpRequest('GET', base + '/oauth/poll?state=st_unit_1');
        var pollHitJson = JSON.parse(pollHit.body);
        assert.strictEqual(pollHitJson.status, 'ok');
        assert.strictEqual(pollHitJson.accessToken, 'ya29.mock_access_token_123');
        assert.strictEqual(pollHitJson.expiresIn, 3599);

        var pollReplay = await httpRequest('GET', base + '/oauth/poll?state=st_unit_1');
        assert.strictEqual(JSON.parse(pollReplay.body).status, 'pending', 'One-time OAuth token must be deleted immediately after first poll');

        // 2d. OAuth error relay (e.g. access_denied)
        await httpRequest('POST', base + '/oauth/token-relay', JSON.stringify({
            state: 'st_denied_2',
            accessToken: '',
            error: 'access_denied'
        }));
        var pollErr = await httpRequest('GET', base + '/oauth/poll?state=st_denied_2');
        var pollErrJson = JSON.parse(pollErr.body);
        assert.strictEqual(pollErrJson.status, 'error');
        assert.strictEqual(pollErrJson.error, 'access_denied');

        // 2e. /proxy refuses to proxy accounts.google.com credentials and returns safe parent redirect bridge
        var googleProxyIntercept = await httpRequest(
            'GET',
            base + '/proxy?url=' + encodeURIComponent('https://accounts.google.com/o/oauth2/v2/auth?client_id=abc') +
            '&referer=' + encodeURIComponent('https://www.dailymotion.com/user')
        );
        assert.strictEqual(googleProxyIntercept.statusCode, 200);
        assert.ok(
            googleProxyIntercept.body.indexOf('tv-site-google-login-intercepted') !== -1 &&
            googleProxyIntercept.body.indexOf('https://www.dailymotion.com/user') !== -1,
            '/proxy?url=https://accounts.google.com/... must never proxy Google credentials and must trigger authentic-domain login modal'
        );
    } finally {
        await new Promise(function (resolve) { proxyService.stopProxyServer(resolve); });
    }
}

/* ==========================================================================
   PART 2: Unit & Cloud Sync Tests for js/google-auth.js (TVGoogleAuth)
   ========================================================================== */
async function runGoogleAuthModuleTests() {
    var lsMap = {};
    var winListeners = {};
    var openedPopups = [];
    var driveStore = { fileId: '', content: '' };
    var devicePollCount = 0;
    var revokedTokens = [];

    global.window = global;
    global.localStorage = {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(lsMap, k) ? lsMap[k] : null; },
        setItem: function (k, v) { lsMap[k] = String(v); }
    };
    global.indexedDB = null;
    global.addEventListener = function (type, fn) {
        if (!winListeners[type]) winListeners[type] = [];
        winListeners[type].push(fn);
    };
    global.dispatchEvent = function (ev) {
        var list = winListeners[ev.type] || [];
        for (var i = 0; i < list.length; i++) list[i].call(global, ev);
    };
    global.open = function (url, name, specs) {
        openedPopups.push({ url: url, name: name, specs: specs });
        return { closed: false, close: function () { this.closed = true; } };
    };
    global.TVResolver = {
        LOCAL_PROXY_BASE: 'http://127.0.0.1:8123',
        ensureProxyReady: function () { return Promise.resolve(true); }
    };

    global.fetch = function (url, opts) {
        opts = opts || {};
        // 1. Google UserInfo endpoint
        if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
            var authHdr = (opts.headers && opts.headers['Authorization']) || '';
            assert.ok(authHdr.indexOf('Bearer ') === 0, 'UserInfo must pass Bearer token');
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () {
                    return Promise.resolve({
                        sub: 'google_uid_888',
                        name: 'Nha Nguyen',
                        email: 'nhax12p@gmail.com',
                        picture: 'https://lh3.googleusercontent.com/a/avatar.png'
                    });
                }
            });
        }

        // 2. Smart TV Device Code endpoint (RFC 8628)
        if (url === 'https://oauth2.googleapis.com/device/code') {
            assert.strictEqual(opts.method, 'POST');
            assert.ok(String(opts.body).indexOf('drive.appdata') !== -1, 'Device flow must request drive.appdata scope');
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () {
                    return Promise.resolve({
                        device_code: 'dev_code_tv_999',
                        user_code: 'ABCD-EFGH',
                        verification_url: 'https://www.google.com/device',
                        expires_in: 1800,
                        interval: 0.02
                    });
                }
            });
        }

        // 3. OAuth Token endpoint (Device code polling + Refresh token)
        if (url === 'https://oauth2.googleapis.com/token') {
            var bodyStr = String(opts.body || '');
            if (bodyStr.indexOf('grant_type=refresh_token') !== -1) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: function () {
                        return Promise.resolve({
                            access_token: 'ya29.refreshed_token_777',
                            expires_in: 3600
                        });
                    }
                });
            }
            devicePollCount++;
            if (devicePollCount === 1) {
                return Promise.resolve({
                    ok: false,
                    status: 428,
                    json: function () {
                        return Promise.resolve({ error: 'authorization_pending' });
                    }
                });
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () {
                    return Promise.resolve({
                        access_token: 'ya29.tv_device_token_555',
                        refresh_token: '1//tv_refresh_token_555',
                        expires_in: 3600
                    });
                }
            });
        }

        // 4. Google Drive appDataFolder list/create/download/upload
        if (url.indexOf('https://www.googleapis.com/drive/v3/files') === 0) {
            if (opts.method === 'POST') {
                driveStore.fileId = 'gdrive_appdata_file_1';
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: function () { return Promise.resolve({ id: driveStore.fileId }); }
                });
            }
            if (url.indexOf('alt=media') !== -1) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    text: function () { return Promise.resolve(driveStore.content); }
                });
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () {
                    return Promise.resolve({
                        files: driveStore.fileId ? [{ id: driveStore.fileId, name: 'tv_movie_browser_backup.json' }] : []
                    });
                }
            });
        }

        if (url.indexOf('https://www.googleapis.com/upload/drive/v3/files/') === 0) {
            assert.strictEqual(opts.method, 'PATCH');
            driveStore.content = String(opts.body || '');
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () { return Promise.resolve({ id: driveStore.fileId }); }
            });
        }

        if (url.indexOf('https://oauth2.googleapis.com/revoke') === 0) {
            revokedTokens.push(url);
            return Promise.resolve({ ok: true, status: 200 });
        }

        if (url.indexOf('/oauth/poll') !== -1) {
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () { return Promise.resolve({ status: 'pending' }); }
            });
        }

        return Promise.reject(new Error('Unexpected fetch in GoogleAuth test: ' + url));
    };

    delete require.cache[require.resolve('../js/storage.js')];
    delete require.cache[require.resolve('../js/google-auth.js')];
    require('../js/storage.js');
    require('../js/google-auth.js');

    await global.TVStorage.init();
    global.TVGoogleAuth.init();

    assert.strictEqual(global.TVGoogleAuth.isSignedIn(), false, 'Initially signed out');
    assert.strictEqual(global.TVGoogleAuth.getRedirectUri(), 'http://127.0.0.1:8123/oauth/callback');

    // 1. Web Popup OAuth 2.0 Flow
    var popupLoginPromise = global.TVGoogleAuth.startWebPopupLogin('123456-web.apps.googleusercontent.com');
    await new Promise(function (r) { setTimeout(r, 15); });
    assert.strictEqual(openedPopups.length, 1, 'startWebPopupLogin must open Google OAuth 2.0 popup');
    assert.ok(openedPopups[0].url.indexOf('https://accounts.google.com/o/oauth2/v2/auth?') === 0);
    assert.ok(openedPopups[0].url.indexOf('redirect_uri=http%3A%2F%2F127.0.0.1%3A8123%2Foauth%2Fcallback') !== -1);

    var stateMatch = openedPopups[0].url.match(/[?&]state=([^&]+)/);
    assert.ok(stateMatch, 'OAuth URL must include CSRF state nonce');
    var stateNonce = decodeURIComponent(stateMatch[1]);

    // Simulate callback postMessage from popup
    global.dispatchEvent({
        type: 'message',
        data: {
            type: 'tv-google-oauth-callback',
            state: stateNonce,
            accessToken: 'ya29.web_popup_token_111',
            expiresIn: 3600
        }
    });

    var webUser = await popupLoginPromise;
    assert.strictEqual(webUser.email, 'nhax12p@gmail.com');
    assert.strictEqual(global.TVGoogleAuth.isSignedIn(), true);
    assert.strictEqual(global.TVGoogleAuth.getUser().name, 'Nha Nguyen');

    // 2. Sign out revokes token & clears state
    global.TVGoogleAuth.signOut();
    assert.strictEqual(global.TVGoogleAuth.isSignedIn(), false);
    assert.strictEqual(global.TVGoogleAuth.getUser(), null);
    assert.strictEqual(revokedTokens.length, 1, 'signOut must call Google token revocation endpoint');

    // 3. Samsung Smart TV Device Code Flow (RFC 8628 — google.com/device)
    var devInfo = await global.TVGoogleAuth.requestTvDeviceCode('7890-tv.apps.googleusercontent.com', 'tv_secret_xyz');
    assert.strictEqual(devInfo.userCode, 'ABCD-EFGH');
    assert.strictEqual(devInfo.verificationUrl, 'https://www.google.com/device');

    // Override interval for fast unit test polling while testing authorization_pending -> access_token
    var origSetTimeout = global.setTimeout;
    global.setTimeout = function (fn, ms) {
        return origSetTimeout(fn, Math.min(ms || 0, 15));
    };
    var tvUser;
    try {
        tvUser = await global.TVGoogleAuth.pollTvDeviceToken({
            deviceCode: devInfo.deviceCode,
            interval: 1,
            expiresIn: 60
        });
    } finally {
        global.setTimeout = origSetTimeout;
    }
    assert.strictEqual(devicePollCount, 2, 'pollTvDeviceToken must continue polling after authorization_pending');
    assert.strictEqual(tvUser.email, 'nhax12p@gmail.com');
    assert.strictEqual(global.TVGoogleAuth.isSignedIn(), true);

    // 4. Force token expiration to verify automatic refresh_token renewal during Google Drive Cloud Sync!
    global.TVGoogleAuth.getState().expiresAt = Date.now() - 5000;

    global.TVStorage.saveMovie({
        title: 'Phàm Nhân Tu Tiên (Cloud Sync Test)',
        favorite: true,
        episodes: [{ name: 'Tập 1', url: 'https://cdn.example/pntt-1.m3u8' }]
    });

    var syncTs = await global.TVGoogleAuth.uploadBackupToDrive();
    assert.ok(syncTs > 0, 'uploadBackupToDrive must record lastSyncAt timestamp');
    assert.strictEqual(global.TVGoogleAuth.getState().accessToken, 'ya29.refreshed_token_777', 'Expired token must auto-refresh via refresh_token');
    assert.ok(driveStore.content.indexOf('Phàm Nhân Tu Tiên (Cloud Sync Test)') !== -1, 'Uploaded Google Drive JSON must contain user movie library');

    // Wipe local data then restore from Google Drive!
    global.TVStorage.resetDemoData();
    assert.strictEqual(
        global.TVStorage.getMovies().some(function (m) { return m.title === 'Phàm Nhân Tu Tiên (Cloud Sync Test)'; }),
        false,
        'Movie should be gone after local reset'
    );

    await global.TVGoogleAuth.downloadBackupFromDrive();
    assert.strictEqual(
        global.TVStorage.getMovies().some(function (m) { return m.title === 'Phàm Nhân Tu Tiên (Cloud Sync Test)'; }),
        true,
        'downloadBackupFromDrive must restore movies from Google Drive appDataFolder'
    );
}

/* ==========================================================================
   PART 3: End-to-End UI Flow Tests in js/app.js (Header Pill, Settings & External Site Intercept)
   ========================================================================== */
async function runAppGoogleUiFlowTests() {
    var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    var idMap = {};
    var docListeners = {};
    var winListeners = {};
    var externalOpenedUrls = [];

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
        var tagRegex = /<(button|input|textarea|div|span|section|header|nav|main|aside|form|iframe|video|label|h1|h2|h3|p|img)\b([^>]*)>|<\/(button|input|textarea|div|span|section|header|nav|main|aside|form|iframe|video|label|h1|h2|h3|p)>/gi;
        var stack = [parent];
        var m;
        var autoIdx = 0;
        while ((m = tagRegex.exec(rawHtml)) !== null) {
            if (m[1]) {
                var tag = m[1].toUpperCase();
                var attrStr = m[2] || '';
                var selfClosing = tag === 'INPUT' || tag === 'IMG' || /\/\s*$/.test(attrStr);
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
            style: { display: 'block', visibility: 'visible', opacity: '1', width: '0%' },
            value: opts.value || '',
            textContent: '',
            _html: '',
            children: [],
            parentElement: null,
            parentNode: null,
            nextElementSibling: null,
            contentWindow: { postMessage: function () {}, scrollBy: function () {} },
            get offsetParent() { return isAncestorHidden(el) ? null : {}; },
            set className(v) { el.classList = makeClassList(v); },
            get className() { return ''; },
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
                if (c.parentElement) c.parentElement.removeChild(c);
                if (el.children.length > 0) el.children[el.children.length - 1].nextElementSibling = c;
                c.parentElement = el;
                c.parentNode = el;
                c.nextElementSibling = null;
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
    parseSimpleHtmlInto(bodyEl, html.match(/<body[^>]*>([\s\S]*)<\/body>/i)[1]);

    var savedNavDesc = Object.getOwnPropertyDescriptor(global, 'navigator');
    var lsMap = {};

    try {
        global.window = global;
        global.document = document;
        global.self = global;
        global.top = global;
        global.innerWidth = 1920;
        global.innerHeight = 1080;
        Object.defineProperty(global, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
        global.CustomEvent = function (t, o) {
            return Object.assign({ type: t, defaultPrevented: false, preventDefault: function () { this.defaultPrevented = true; }, stopPropagation: function () {} }, o || {});
        };
        global.getComputedStyle = function (el) {
            return {
                position: 'static',
                display: isAncestorHidden(el) ? 'none' : ((el && el.style && el.style.display) || 'block'),
                visibility: 'visible',
                opacity: '1'
            };
        };
        global.window.getComputedStyle = global.getComputedStyle;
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
            setItem: function (k, v) { lsMap[k] = String(v); }
        };
        global.indexedDB = null;
        global.fetch = function (url) {
            if (url.indexOf('/health') !== -1) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: function () { return Promise.resolve({ status: 'ok' }); }
                });
            }
            if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: function () {
                        return Promise.resolve({
                            sub: 'uid_ui_1',
                            name: 'Nha Tizen',
                            email: 'nhax12p@gmail.com',
                            picture: ''
                        });
                    }
                });
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () { return Promise.resolve({ items: [] }); }
            });
        };

        ['../js/storage.js', '../js/remote.js', '../js/resolver.js', '../js/google-auth.js', '../js/player.js', '../js/app.js'].forEach(function (mod) {
            delete require.cache[require.resolve(mod)];
            require(mod);
        });

        await new Promise(function (r) { setTimeout(r, 80); });

        // Override openWithoutIframe spy to verify external-site authentic Google login launch
        global.TVResolver.openWithoutIframe = function (url, mode) {
            externalOpenedUrls.push({ url: url, mode: mode });
        };

        // 1. Header Google Sign-In button exists & opens OAuth 2.0 Sign-In modal
        var headerBtn = document.getElementById('btn-header-google-auth');
        assert.ok(headerBtn, '#btn-header-google-auth must exist in header');
        assert.strictEqual(document.getElementById('header-google-label').textContent, 'Đăng nhập Google');

        headerBtn.click();
        assert.strictEqual(document.getElementById('modal-backdrop').classList.contains('is-hidden'), false);
        assert.ok(document.getElementById('f-google-client-id'), 'Google Login modal must render Client ID input');
        assert.ok(document.getElementById('btn-google-login-popup'), 'Google Login modal must render Web Popup login button');
        assert.ok(document.getElementById('btn-google-login-tvcode'), 'Google Login modal must render Smart TV Device Code button');
        document.getElementById('btn-modal-close').click();

        // 2. Intercepting Dailymotion Google Login inside Local Proxy opens authentic-origin launch modal
        global.dispatchEvent({
            type: 'message',
            data: {
                type: 'tv-site-google-login-intercepted',
                siteUrl: 'https://www.dailymotion.com/user/nhax12p',
                authUrl: 'https://accounts.google.com/o/oauth2/auth'
            }
        });
        assert.strictEqual(document.getElementById('modal-backdrop').classList.contains('is-hidden'), false);
        assert.ok(
            document.getElementById('modal-title').textContent.indexOf('dailymotion.com') !== -1,
            'External site Google Login modal title must display dailymotion.com'
        );

        var modalFooterBtns = document.getElementById('modal-footer').querySelectorAll('button');
        var openDirectBtn = modalFooterBtns[modalFooterBtns.length - 1];
        openDirectBtn.click();
        assert.strictEqual(externalOpenedUrls.length, 1, 'Clicking primary button must launch authentic HTTPS site outside proxy iframe');
        assert.strictEqual(externalOpenedUrls[0].url, 'https://www.dailymotion.com/user/nhax12p');

        // 3. Completing Google Sign-In updates Header badge & Settings Google Account row
        global.open = function (authUrl) {
            var stNonce = decodeURIComponent(authUrl.match(/[?&]state=([^&]+)/)[1]);
            setTimeout(function () {
                global.dispatchEvent({
                    type: 'message',
                    data: {
                        type: 'tv-google-oauth-callback',
                        state: stNonce,
                        accessToken: 'ya29.ui_flow_token',
                        expiresIn: 3600
                    }
                });
            }, 10);
            return { closed: false };
        };

        await global.TVGoogleAuth.startWebPopupLogin('999-ui.apps.googleusercontent.com');
        assert.strictEqual(headerBtn.classList.contains('is-signed-in'), true, 'Header Google button must gain .is-signed-in class');
        assert.strictEqual(document.getElementById('header-google-label').textContent, 'Nha Tizen');

        document.querySelector('#top-nav [data-nav="settings"]').click();
        var settingsPanel = document.getElementById('settings-controls-panel');
        var settingsGoogleBtn = document.getElementById('set-google-account');
        assert.ok(settingsGoogleBtn, 'Settings view must render #set-google-account');
        assert.ok(
            settingsPanel.innerHTML.indexOf('ĐÃ KẾT NỐI') !== -1 &&
            settingsPanel.innerHTML.indexOf('nhax12p@gmail.com') !== -1,
            'Settings row must display ĐÃ KẾT NỐI badge and connected Google email'
        );

        settingsGoogleBtn.click();
        assert.ok(document.getElementById('btn-gdrive-upload'), 'Signed-in Google modal must expose Google Drive Upload button');
        assert.ok(document.getElementById('btn-gdrive-download'), 'Signed-in Google modal must expose Google Drive Download button');
    } finally {
        if (savedNavDesc) {
            Object.defineProperty(global, 'navigator', savedNavDesc);
        }
    }
}

(async function main() {
    console.log('Running Google OAuth 2.0 Sign-In, Proxy Relay & Google Drive Cloud Sync Tests...');
    await runProxyOAuthRelayTests();
    console.log('  [PASS] Proxy OAuth callback/token-relay/poll endpoints & external-site Google Auth origin_mismatch guard');
    await runGoogleAuthModuleTests();
    console.log('  [PASS] TVGoogleAuth Web Popup flow, Smart TV Device Code (RFC 8628) flow, auto token refresh & Google Drive appDataFolder sync');
    await runAppGoogleUiFlowTests();
    console.log('  [PASS] Header Google badge, Settings Cloud Sync modal & Dailymotion external Google Login redirect modal');
    console.log('ALL GOOGLE SIGN-IN & OAUTH RELAY TESTS PASSED!');
    process.exit(0);
})().catch(function (err) {
    console.error('GOOGLE AUTH TEST FAILED:', err);
    process.exit(1);
});
