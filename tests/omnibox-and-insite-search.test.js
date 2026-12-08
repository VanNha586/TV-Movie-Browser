'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var proxyService = require('../service/proxy-service.js');

/* ==========================================================================
   PART 1: Unit Tests for classifyOmniboxInput & buildInSiteSearchUrl
   ========================================================================== */
function runClassifierAndSiteSearchUnitTests() {
    global.window = global;
    global.localStorage = { getItem: function () { return null; }, setItem: function () {} };
    global.indexedDB = null;
    global.fetch = function () { return Promise.reject(new Error('offline')); };

    delete require.cache[require.resolve('../js/storage.js')];
    delete require.cache[require.resolve('../js/resolver.js')];
    require('../js/storage.js');
    require('../js/resolver.js');

    var R = global.TVResolver;

    // 1. Empty input
    assert.strictEqual(R.classifyOmniboxInput('   ').kind, 'empty');

    // 2. Explicit HTTP/HTTPS URLs & Video Streams
    var uHttps = R.classifyOmniboxInput('https://tv360.vn/phim-bo');
    assert.strictEqual(uHttps.kind, 'url');
    assert.strictEqual(uHttps.subKind, 'http');
    assert.strictEqual(uHttps.displayBadge, 'HTTPS');
    assert.strictEqual(uHttps.url, 'https://tv360.vn/phim-bo');

    var uHttp = R.classifyOmniboxInput('http://myserver.net:8080/home');
    assert.strictEqual(uHttp.kind, 'url');
    assert.strictEqual(uHttp.displayBadge, 'HTTP');

    var uStream = R.classifyOmniboxInput('https://cdn.example.com/live/tap-1.m3u8?token=abc');
    assert.strictEqual(uStream.kind, 'url');
    assert.strictEqual(uStream.subKind, 'video');
    assert.strictEqual(uStream.displayBadge, 'VIDEO STREAM');

    // 3. Bare Domains without http://
    ['tv360.vn', 'fptplay.vn', 'hhkungfu.ee/thon-phe-tinh-khong', 'www.youtube.com', 'vn2e.my'].forEach(function (dom) {
        var res = R.classifyOmniboxInput(dom);
        assert.strictEqual(res.kind, 'url', 'Bare domain must be recognized as URL: ' + dom);
        assert.strictEqual(res.url, 'https://' + dom);
    });

    // 4. Localhost & LAN IPv4 default to http://
    var lan = R.classifyOmniboxInput('192.168.1.50:8096/web');
    assert.strictEqual(lan.kind, 'url');
    assert.strictEqual(lan.url, 'http://192.168.1.50:8096/web');
    assert.strictEqual(lan.displayBadge, 'HTTP LAN');

    var loc = R.classifyOmniboxInput('localhost:8123/health');
    assert.strictEqual(loc.kind, 'url');
    assert.strictEqual(loc.url, 'http://localhost:8123/health');

    // 5. Google Search queries (keywords, spaces, Vietnamese phrases, dot-abbreviations, ? prefix)
    [
        'phim hành động chiếu rạp 2026',
        'hhkungfu',
        'youtube',
        'tin tức bóng đá hôm nay',
        'tv360.vn là của nhà mạng nào',
        'dr.stone',
        'mr.bean',
        'tp.hcm',
        '3.14',
        '? tv360.vn',
        'g: fptplay.vn'
    ].forEach(function (q) {
        var res = R.classifyOmniboxInput(q);
        assert.strictEqual(res.kind, 'search', 'Must classify as Google Search: ' + q);
        assert.strictEqual(res.displayBadge, 'GOOGLE');
        assert.ok(res.url.indexOf('https://www.google.com/search?igu=1&hl=vi&q=') === 0, 'Must build embeddable Google Search URL');
    });

    // 6. Dedicated In-Site Search URL builder
    assert.strictEqual(
        R.buildInSiteSearchUrl('portal://phim-moi', 'phó sơn hải'),
        'portal://search/' + encodeURIComponent('phó sơn hải')
    );
    assert.strictEqual(
        R.buildInSiteSearchUrl('portal://hhkungfu', 'đấu phá'),
        'portal://search-hhkungfu/' + encodeURIComponent('đấu phá')
    );
    assert.strictEqual(
        R.buildInSiteSearchUrl('https://hhkungfu.ee/watch-abc', 'thôn phệ'),
        'https://hhkungfu.ee/?s=' + encodeURIComponent('thôn phệ')
    );
    assert.strictEqual(
        R.buildInSiteSearchUrl('https://tv360.vn/tv', 'vtv1'),
        'https://tv360.vn/tim-kiem?q=vtv1'
    );
    assert.strictEqual(
        R.buildInSiteSearchUrl('https://fptplay.vn', 'conan'),
        'https://fptplay.vn/tim-kiem/conan'
    );
    assert.strictEqual(
        R.buildInSiteSearchUrl('https://www.youtube.com/watch?v=123', 'tizen tv'),
        'https://www.youtube.com/results?search_query=tizen%20tv'
    );
    var customFallback = R.buildInSiteSearchUrl('https://rophim-custom.vn/phim-le', 'lật mặt 7');
    assert.ok(
        customFallback.indexOf('https://www.google.com/search?igu=1&hl=vi&q=') === 0 &&
        decodeURIComponent(customFallback).indexOf('site:rophim-custom.vn lật mặt 7') !== -1,
        'Unknown external domain must scope search strictly to site:<hostname>'
    );

    // 7. Proxy bridge includes tv-insite-search form auto-discovery & stays Node 4.4.3 safe
    var rewritten = proxyService.rewriteProxiedHtml('<html><head></head><body><form action="/tim"><input name="q"/></form></body></html>', 'https://cinema.example/', 'http://127.0.0.1:8123');
    assert.ok(rewritten.indexOf('tv-insite-search') !== -1, 'Proxy bridge must include tv-insite-search form handler');
}

/* ==========================================================================
   PART 2: End-to-End Browser UI Verification (Top Omnibox vs In-Site Search)
   ========================================================================== */
async function runBrowserOmniboxVsInSiteDomTests() {
    var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    var idMap = {};
    var docListeners = {};
    var winListeners = {};

    function makeClassList(initial) {
        var set = {};
        String(initial || '').split(/\s+/).filter(Boolean).forEach(function (c) { set[c] = true; });
        return {
            add: function (c) {
                for (var i = 0; i < arguments.length; i++) set[arguments[i]] = true;
            },
            remove: function () {
                for (var i = 0; i < arguments.length; i++) delete set[arguments[i]];
            },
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
        var tagRegex = /<(button|input|textarea|div|span|section|header|nav|main|aside|form|iframe|video|label|strong|h1|h2|h3|p)\b([^>]*)>|<\/(button|input|textarea|div|span|section|header|nav|main|aside|form|iframe|video|label|strong|h1|h2|h3|p)>/gi;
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
                    rect: { left: 40 + (autoIdx % 6) * 200, top: 80 + Math.floor(autoIdx / 6) * 60, right: 220 + (autoIdx % 6) * 200, bottom: 130 + Math.floor(autoIdx / 6) * 60, width: 180, height: 50 }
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
        var rect = opts.rect || { left: 40, top: 100, right: 240, bottom: 150, width: 200, height: 50 };
        var el = {
            nodeType: 1,
            tagName: String(tag || 'DIV').toUpperCase(),
            id: opts.id || '',
            classList: makeClassList(opts.className || ''),
            disabled: false,
            style: { display: 'block', visibility: 'visible', opacity: '1', width: '0%' },
            value: opts.value || '',
            src: '',
            textContent: '',
            _html: '',
            volume: 0.85,
            muted: false,
            paused: true,
            currentTime: 0,
            duration: 500,
            scrollLeft: 0,
            scrollTop: 0,
            children: [],
            parentElement: null,
            parentNode: null,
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
                c.parentElement = el;
                c.parentNode = el;
                el.children.push(c);
                registerIds(c);
                return c;
            },
            insertBefore: function (c) { return el.appendChild(c); },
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
                if (k === 'src') return el.src || attrs.src || null;
                return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null;
            },
            setAttribute: function (k, v) {
                if (k === 'id') { el.id = String(v); registerIds(el); }
                else if (k === 'src') { el.src = String(v); attrs.src = String(v); }
                else { attrs[k] = String(v); }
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
        createElement: function (t) { return createEl(t); },
        getElementById: function (id) { return idMap[id] || null; },
        querySelectorAll: function (s) { return bodyEl.querySelectorAll(s); },
        querySelector: function (s) { return bodyEl.querySelector(s); },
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

    var portalSearchKeywords = [];
    global.window = global;
    global.document = document;
    global.self = global;
    global.top = global;
    global.innerWidth = 1920;
    global.innerHeight = 1080;
    global.CustomEvent = function (t, o) {
        return Object.assign({ type: t, defaultPrevented: false, preventDefault: function () {}, stopPropagation: function () {} }, o || {});
    };
    global.getComputedStyle = function (el) {
        return {
            position: 'static',
            display: isAncestorHidden(el) ? 'none' : 'block',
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
    global.localStorage = { getItem: function () { return null; }, setItem: function () {} };
    global.indexedDB = null;
    global.fetch = function (url) {
        if (url.indexOf('/health') !== -1) {
            // Simulate active Local Proxy on port 8123
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () { return Promise.resolve({ status: 'ok' }); }
            });
        }
        if (url.indexOf('tim-kiem?keyword=') !== -1) {
            var kwMatch = url.match(/keyword=([^&]+)/);
            if (kwMatch) portalSearchKeywords.push(decodeURIComponent(kwMatch[1]));
        }
        return Promise.resolve({
            ok: true,
            status: 200,
            text: function () { return Promise.resolve('[]'); },
            json: function () {
                return Promise.resolve({
                    items: [{ name: 'Phim Kết Quả', slug: 'phim-ket-qua', year: 2025 }]
                });
            }
        });
    };

    ['../js/storage.js', '../js/remote.js', '../js/resolver.js', '../js/player.js', '../js/app.js'].forEach(function (mod) {
        delete require.cache[require.resolve(mod)];
        require(mod);
    });
    await new Promise(function (r) { setTimeout(r, 80); });

    // Switch to Browser View
    document.querySelector('#top-nav [data-nav="browser"]').click();
    await new Promise(function (r) { setTimeout(r, 30); });

    var urlInput = document.getElementById('browser-url-input');
    var omniBadge = document.getElementById('omnibox-mode-badge');
    var omniText = document.getElementById('omnibox-mode-text');
    var goLabel = document.getElementById('btn-browser-go-label');
    var insiteName = document.getElementById('insite-site-name');
    var insiteInput = document.getElementById('browser-insite-input');
    var insiteSubmitLabel = document.getElementById('btn-insite-submit-label');
    var iframe = document.getElementById('browser-iframe');

    // 1. Live Omnibox Typing: typing plain query shows GOOGLE badge & "Tìm Google" button, and does NOT hijack current page on live typing!
    portalSearchKeywords = [];
    urlInput.value = 'tin tức bóng đá ngoại hạng anh';
    urlInput.dispatchEvent({ type: 'input' });
    assert.strictEqual(omniBadge.classList.contains('is-search'), true, 'Search keywords must highlight GOOGLE badge');
    assert.strictEqual(omniText.textContent, 'GOOGLE');
    assert.strictEqual(goLabel.textContent, 'Tìm Google');

    // Submitting search query in Top URL Bar opens GOOGLE SEARCH in iframe, NOT Kho Phim internal search!
    document.getElementById('btn-browser-go').click();
    await new Promise(function (r) { setTimeout(r, 40); });
    assert.strictEqual(portalSearchKeywords.length, 0, 'Top URL Bar search must NOT search inside current website / Kho Phim');
    assert.strictEqual(iframe.classList.contains('is-hidden'), false, 'Browser iframe must open for Google Search');
    assert.ok(
        decodeURIComponent(iframe.src).indexOf('https://www.google.com/search?igu=1&hl=vi&q=') !== -1,
        'Iframe must navigate to Google Search URL'
    );

    // 2. Typing a domain (`tv360.vn`) in Top URL Bar highlights WEB URL badge & opens tv360.vn, updating Dedicated In-Site Search Bar to `tv360.vn`!
    urlInput.value = 'tv360.vn';
    urlInput.dispatchEvent({ type: 'input' });
    assert.strictEqual(omniBadge.classList.contains('is-url'), true, 'Domain tv360.vn must highlight URL badge');
    assert.strictEqual(goLabel.textContent, 'Mở Web');

    document.getElementById('btn-browser-go').click();
    await new Promise(function (r) { setTimeout(r, 40); });
    assert.strictEqual(insiteName.textContent, 'tv360.vn', 'In-Site Search badge must display active website tv360.vn');
    assert.strictEqual(insiteSubmitLabel.textContent, 'Tìm trong tv360.vn');

    // 3. Using the Dedicated In-Site Search Bar while on `tv360.vn` searches strictly inside `tv360.vn/tim-kiem?q=...`!
    insiteInput.value = 'vtv1 hd';
    document.getElementById('btn-insite-submit').click();
    await new Promise(function (r) { setTimeout(r, 40); });
    assert.ok(
        decodeURIComponent(iframe.src).indexOf('https://tv360.vn/tim-kiem?q=vtv1%20hd') !== -1 ||
        iframe.src.indexOf(encodeURIComponent('https://tv360.vn/tim-kiem?q=vtv1%20hd')) !== -1,
        'Dedicated In-Site Search on tv360.vn must navigate to tv360.vn/tim-kiem?q=...'
    );

    // 4. Switching to Kho Phim Mới (`portal://phim-moi`) updates In-Site Search Bar to `Kho Phim HLS`, and searching there searches Kho Phim!
    var firstPortalChip = document.querySelector('#browser-quick-sites .chip-btn');
    firstPortalChip.click();
    await new Promise(function (r) { setTimeout(r, 30); });
    assert.strictEqual(insiteName.textContent, 'Kho Phim HLS');

    portalSearchKeywords = [];
    insiteInput.value = 'phó sơn hải';
    document.getElementById('btn-insite-submit').click();
    await new Promise(function (r) { setTimeout(r, 40); });
    assert.ok(
        portalSearchKeywords.indexOf('phó sơn hải') !== -1,
        'Dedicated In-Site Search on Kho Phim HLS must search internal movie catalog'
    );
}

(async function main() {
    console.log('Running Smart Omnibox (HTTP vs Google) & Dedicated In-Site Search Tests...');
    runClassifierAndSiteSearchUnitTests();
    console.log('  [PASS] classifyOmniboxInput (HTTP/HTTPS/LAN/Domain/Video vs Google) & buildInSiteSearchUrl unit tests');
    await runBrowserOmniboxVsInSiteDomTests();
    console.log('  [PASS] Top URL Bar opens Google/Web with live badge; Dedicated In-Site Bar searches active website/Kho Phim');
    console.log('ALL OMNIBOX & IN-SITE SEARCH TESTS PASSED!');
    process.exit(0);
})().catch(function (err) {
    console.error('OMNIBOX TEST FAILED:', err);
    process.exit(1);
});
