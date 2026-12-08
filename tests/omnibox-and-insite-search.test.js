'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var proxyService = require('../service/proxy-service.js');

/* ==========================================================================
   PART 1: Unit Tests for classifyOmniboxInput, Web Search Parsers & Site Search
   ========================================================================== */
async function runClassifierAndWebSearchParserTests() {
    global.window = global;
    global.localStorage = { getItem: function () { return null; }, setItem: function () {} };
    global.indexedDB = null;
    var mockFetchFn = function () { return Promise.reject(new Error('offline')); };
    global.fetch = function (u, o) { return mockFetchFn(u, o); };

    delete require.cache[require.resolve('../js/storage.js')];
    delete require.cache[require.resolve('../js/resolver.js')];
    require('../js/storage.js');
    require('../js/resolver.js');

    var R = global.TVResolver;

    // 1. Empty input & TVStorage.normalizeUrl support for websearch://
    assert.strictEqual(R.classifyOmniboxInput('   ').kind, 'empty');
    assert.strictEqual(global.TVStorage.normalizeUrl('websearch://phim%20moi'), 'websearch://phim%20moi');

    // 2. Explicit HTTP/HTTPS URLs & Video Streams
    var uHttps = R.classifyOmniboxInput('https://tv360.vn/phim-bo');
    assert.strictEqual(uHttps.kind, 'url');
    assert.strictEqual(uHttps.subKind, 'http');
    assert.strictEqual(uHttps.displayBadge, 'HTTPS');
    assert.strictEqual(uHttps.url, 'https://tv360.vn/phim-bo');

    var uStream = R.classifyOmniboxInput('https://cdn.example.com/live/tap-1.m3u8?token=abc');
    assert.strictEqual(uStream.kind, 'url');
    assert.strictEqual(uStream.subKind, 'video');
    assert.strictEqual(uStream.displayBadge, 'VIDEO STREAM');

    // 3. Bare Domains & LAN IPv4
    ['tv360.vn', 'fptplay.vn', 'hhkungfu.ee/thon-phe-tinh-khong', 'www.youtube.com', 'vn2e.my'].forEach(function (dom) {
        var res = R.classifyOmniboxInput(dom);
        assert.strictEqual(res.kind, 'url', 'Bare domain must be recognized as URL: ' + dom);
        assert.strictEqual(res.url, 'https://' + dom);
    });

    var lan = R.classifyOmniboxInput('192.168.1.50:8096/web');
    assert.strictEqual(lan.kind, 'url');
    assert.strictEqual(lan.url, 'http://192.168.1.50:8096/web');
    assert.strictEqual(lan.displayBadge, 'HTTP LAN');

    // 4. Web Search queries -> route to CAPTCHA-free `websearch://` instead of proxied Google CAPTCHA!
    [
        'phàm nhân tu tiên phim thuyết minh',
        'hhkungfu',
        'youtube',
        'tin tức bóng đá hôm nay',
        'tv360.vn là của nhà mạng nào',
        'dr.stone',
        'mr.bean',
        'tp.hcm',
        '? tv360.vn'
    ].forEach(function (q) {
        var res = R.classifyOmniboxInput(q);
        assert.strictEqual(res.kind, 'search', 'Must classify as Web Search: ' + q);
        assert.strictEqual(res.subKind, 'websearch');
        assert.strictEqual(res.displayBadge, 'TÌM WEB');
        assert.ok(res.url.indexOf('websearch://') === 0, 'Must route to CAPTCHA-free websearch://');
    });

    // 5. Self-healing conversion of legacy Google Search URLs (`https://www.google.com/search?igu=1&hl=vi&q=...`)
    var healed = R.classifyOmniboxInput('https://www.google.com/search?igu=1&hl=vi&q=ph%C3%A0m%20nh%C3%A2n%20tu%20ti%C3%AAn');
    assert.strictEqual(healed.kind, 'search');
    assert.strictEqual(healed.query, 'phàm nhân tu tiên');
    assert.strictEqual(healed.url, 'websearch://' + encodeURIComponent('phàm nhân tu tiên'));

    // 6. DuckDuckGo HTML Parser & Bing Base64URL HTML Parser
    var sampleDdgHtml =
        '<div class="result results_links"><div class="links_main">' +
        '<a class="result__a" href="//duckduckgo.com/y.js?ad_domain=spam.example">Quảng cáo</a>' +
        '</div></div>' +
        '<div class="result results_links"><div class="links_main">' +
        '<h2 class="result__title"><a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Ffptplay.vn%2Fxem-video%2Fpham-nhan-tu-tien&amp;rut=123">Phàm Nhân Tu Tiên Truyện (Thuyết Minh)</a></h2>' +
        '<a class="result__snippet" href="#">Xem trọn bộ Phàm Nhân Tu Tiên Full HD tại FPT Play.</a>' +
        '</div></div>';
    var ddgItems = R.parseDuckDuckGoHtmlResults(sampleDdgHtml);
    assert.strictEqual(ddgItems.length, 1, 'Must extract organic result and skip ad_domain tracking link');
    assert.strictEqual(ddgItems[0].url, 'https://fptplay.vn/xem-video/pham-nhan-tu-tien');
    assert.strictEqual(ddgItems[0].host, 'fptplay.vn');
    assert.strictEqual(ddgItems[0].title, 'Phàm Nhân Tu Tiên Truyện (Thuyết Minh)');

    var targetB64 = Buffer.from('https://www.bilibili.tv/vi/video/2048950410', 'utf8')
        .toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    var sampleBingHtml =
        '<ol id="b_results"><li class="b_algo">' +
        '<h2><a href="https://www.bing.com/ck/a?!&amp;&amp;p=abc&amp;u=a1' + targetB64 + '&amp;ntb=1">Ph&#224;m Nh&#226;n Tu Ti&#234;n Tập 1 - BiliBili</a></h2>' +
        '<div class="b_caption"><p>7 thg 2, 2025 &#0183; Phim hoạt hình 3D Hàn Lập tu tiên thuyết minh.</p></div>' +
        '</li></ol>';
    var bingItems = R.parseBingHtmlResults(sampleBingHtml);
    assert.strictEqual(bingItems.length, 1);
    assert.strictEqual(bingItems[0].url, 'https://www.bilibili.tv/vi/video/2048950410');
    assert.strictEqual(bingItems[0].host, 'bilibili.tv');
    assert.strictEqual(bingItems[0].title, 'Phàm Nhân Tu Tiên Tập 1 - BiliBili');

    // 7. searchWebInternet falls back seamlessly from DuckDuckGo -> Bing if DDG fails
    R.clearCache();
    mockFetchFn = function (url) {
        if (url.indexOf('/health') !== -1) return Promise.reject(new Error('no proxy'));
        if (url.indexOf('duckduckgo.com') !== -1) return Promise.reject(new Error('DDG timeout'));
        if (url.indexOf('bing.com') !== -1) {
            return Promise.resolve({
                ok: true,
                status: 200,
                text: function () { return Promise.resolve(sampleBingHtml); }
            });
        }
        return Promise.reject(new Error('unexpected'));
    };
    var fallbackResults = await R.searchWebInternet('phàm nhân tu tiên');
    assert.strictEqual(fallbackResults.length, 1);
    assert.strictEqual(fallbackResults[0].engine, 'Bing');

    // 8. Dedicated In-Site Search URL builder (uses CAPTCHA-free websearch://site:<host> for unknown domains)
    assert.strictEqual(
        R.buildInSiteSearchUrl('https://tv360.vn/tv', 'vtv1'),
        'https://tv360.vn/tim-kiem?q=vtv1'
    );
    var customSiteSearch = R.buildInSiteSearchUrl('https://rophim-custom.vn/phim-le', 'lật mặt 7');
    assert.strictEqual(customSiteSearch, 'websearch://' + encodeURIComponent('site:rophim-custom.vn lật mặt 7'));

    // 9. CSS z-index & autofill regression check
    var css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
    assert.ok(/\.omnibox-mode-badge[\s\S]*?z-index:\s*10/.test(css), 'omnibox-mode-badge must have z-index: 10 above focused input');
    assert.ok(/\.url-clear-btn[\s\S]*?z-index:\s*10/.test(css), 'url-clear-btn must have z-index: 10 above focused input');
    assert.ok(/-webkit-autofill/.test(css), 'CSS must override white Chromium -webkit-autofill background on dark OLED UI');
}

/* ==========================================================================
   PART 2: End-to-End Browser UI Verification (Dark OLED Web Search vs In-Site)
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
            add: function () {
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
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () { return Promise.resolve({ status: 'ok' }); }
            });
        }
        if (url.indexOf('duckduckgo.com') !== -1) {
            return Promise.resolve({
                ok: true,
                status: 200,
                text: function () {
                    return Promise.resolve(
                        '<div class="result"><div class="links_main">' +
                        '<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.bilibili.tv%2Fvi%2Fvideo%2F2048950410">Phàm Nhân Tu Tiên Tập 1 Thuyết Minh - BiliBili</a>' +
                        '<a class="result__snippet">Xem hoạt hình 3D Phàm Nhân Tu Tiên Full HD.</a>' +
                        '</div></div>'
                    );
                }
            });
        }
        if (url.indexOf('wp-json%2Fwp%2Fv2%2Fposts') !== -1 || url.indexOf('wp-json/wp/v2/posts') !== -1) {
            return Promise.resolve({
                ok: true,
                status: 200,
                text: function () {
                    return Promise.resolve(JSON.stringify([
                        { slug: 'day-so-dau-tien', title: { rendered: 'Dãy Số Đầu Tiên Phần 2' }, date: '2026-01-01' },
                        { slug: 'con-ra-the-thong-gi-nua', title: { rendered: 'Còn Ra Thể Thống Gì Nữa' }, date: '2026-01-01' }
                    ]));
                }
            });
        }
        if (url === 'https://phimapi.com/phim/pho-son-hai') {
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () {
                    return Promise.resolve({
                        movie: {
                            name: 'Phó Sơn Hải',
                            origin_name: 'The Journey Of Legend',
                            slug: 'pho-son-hai',
                            year: 2025,
                            lang: 'Vietsub + Thuyết Minh',
                            episode_current: 'Hoàn Tất (40/40)'
                        },
                        episodes: [
                            {
                                server_name: 'Vietsub',
                                server_data: [
                                    { name: 'Tập 001', slug: 'tap-001', link_m3u8: 'https://s6.kkphimplayer6.com/20250911/vC3d2Fww/index.m3u8' }
                                ]
                            }
                        ]
                    });
                }
            });
        }
        if (url === 'https://vsmov.com/api/phim/pho-son-hai' || url.indexOf('vsmov.com/api/tim-kiem') !== -1) {
            if (url.indexOf('tim-kiem') !== -1) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: function () {
                        return Promise.resolve({
                            items: [{ name: 'Phó Sơn Hải', origin_name: 'The Journey Of Legend', slug: 'pho-son-hai', year: 2025, lang: 'Vietsub + Thuyết minh' }]
                        });
                    }
                });
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () {
                    return Promise.resolve({
                        movie: {
                            name: 'Phó Sơn Hải',
                            origin_name: 'The Journey Of Legend',
                            slug: 'pho-son-hai',
                            year: 2025,
                            lang: 'Vietsub + Thuyết minh'
                        },
                        episodes: [
                            {
                                server_name: 'Vietsub\r\n                        #1',
                                server_data: [
                                    { name: '1', slug: 'tap-1', link_embed: 'https://v1.streamvsmov.com/video/ea70786a-7516-448c-a5c1-687d0248abe4' }
                                ]
                            },
                            {
                                server_name: 'Thuyết minh #1',
                                server_data: [
                                    { name: '1', slug: 'tap-1', link_embed: 'https://v2.streamvsmov.com/video/74b512a1-b28c-4c0a-8626-372f2cd321c9' }
                                ]
                            }
                        ]
                    });
                }
            });
        }
        if (url.indexOf('streamvsmov.com%2Fvideo%2F74b512a1') !== -1 || url.indexOf('streamvsmov.com/video/74b512a1') !== -1) {
            return Promise.resolve({
                ok: true,
                status: 200,
                text: function () {
                    return Promise.resolve(
                        '<html><body><script>' +
                        'const playerOptions = { enableSignedUrl: true, signedMasterUrl: "https://v2.streamvsmov.com/stream/74b512a1-b28c-4c0a-8626-372f2cd321c9/master.m3u8?expires=1796799999&signature=8487ab71" };' +
                        '</script></body></html>'
                    );
                }
            });
        }
        if (url === 'https://phim.nguonc.com/api/film/pho-son-hai') {
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () {
                    return Promise.resolve({
                        movie: {
                            name: 'Phó Sơn Hải',
                            original_name: 'The Journey of Legend',
                            slug: 'pho-son-hai',
                            language: 'Vietsub + Thuyết Minh',
                            episodes: [
                                {
                                    server_name: 'Thuyết minh #1',
                                    items: [
                                        { name: '1', slug: 'tap-1', embed: 'https://embed13.streamc.xyz/embed.php?hash=67f5f3' }
                                    ]
                                }
                            ]
                        }
                    });
                }
            });
        }
        if (url.indexOf('pho%20son%20hai') !== -1) {
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () {
                    return Promise.resolve({
                        items: [{ name: 'Phó Sơn Hải', origin_name: 'The Journey of Legend', slug: 'pho-son-hai', year: 2025 }]
                    });
                }
            });
        }
        return Promise.resolve({
            ok: true,
            status: 200,
            text: function () { return Promise.resolve('[]'); },
            json: function () {
                return Promise.resolve({
                    items: [{ name: 'Phàm Nhân Tu Tiên HD', slug: 'pham-nhan-tu-tien', year: 2025 }]
                });
            }
        });
    };

    ['../js/storage.js', '../js/remote.js', '../js/resolver.js', '../js/player.js', '../js/app.js'].forEach(function (mod) {
        delete require.cache[require.resolve(mod)];
        require(mod);
    });
    await new Promise(function (r) { setTimeout(r, 80); });

    document.querySelector('#top-nav [data-nav="browser"]').click();
    await new Promise(function (r) { setTimeout(r, 30); });

    var urlInput = document.getElementById('browser-url-input');
    var omniBadge = document.getElementById('omnibox-mode-badge');
    var omniText = document.getElementById('omnibox-mode-text');
    var goLabel = document.getElementById('btn-browser-go-label');
    var insiteName = document.getElementById('insite-site-name');
    var insiteInput = document.getElementById('browser-insite-input');
    var iframe = document.getElementById('browser-iframe');
    var portalSurface = document.getElementById('browser-portal-surface');

    // 1. Typing search keywords in Top URL Bar shows `TÌM WEB` badge & keeps readable Vietnamese query (NO `%C3%A0m...`, NO Google 127.0.0.1 CAPTCHA!)
    urlInput.value = 'phàm nhân tu tiên phim thuyết minh';
    urlInput.dispatchEvent({ type: 'input' });
    assert.strictEqual(omniBadge.classList.contains('is-search'), true);
    assert.strictEqual(omniText.textContent, 'TÌM WEB');
    assert.strictEqual(goLabel.textContent, 'Tìm Web');

    document.getElementById('btn-browser-go').click();
    await new Promise(function (r) { setTimeout(r, 50); });

    assert.strictEqual(urlInput.value, 'phàm nhân tu tiên phim thuyết minh', 'URL bar must keep clean readable Vietnamese query instead of percent-encoded URL');
    assert.strictEqual(iframe.classList.contains('is-hidden'), true, 'Must NOT load proxied Google CAPTCHA iframe');
    assert.strictEqual(portalSurface.classList.contains('is-hidden'), false, 'Must render 10-foot Dark OLED Web Search surface');

    var webCards = document.querySelectorAll('#websearch-results-box .web-result-card');
    assert.strictEqual(webCards.length, 1, 'Must render D-Pad focusable Web Result card');

    // Clicking the Web Result card opens `https://www.bilibili.tv/vi/video/2048950410` inside the browser & updates In-Site Search Bar to `bilibili.tv`!
    webCards[0].click();
    await new Promise(function (r) { setTimeout(r, 40); });
    assert.strictEqual(insiteName.textContent, 'bilibili.tv', 'In-Site Search Bar must automatically reflect bilibili.tv');
    assert.strictEqual(iframe.classList.contains('is-hidden'), false, 'Clicking web search card opens target website in browser iframe');

    // 2. Typing a domain `tv360.vn` in Top URL Bar switches badge to URL & opens tv360.vn; Dedicated In-Site Search searches tv360.vn!
    urlInput.value = 'tv360.vn';
    urlInput.dispatchEvent({ type: 'input' });
    assert.strictEqual(omniBadge.classList.contains('is-url'), true);
    document.getElementById('btn-browser-go').click();
    await new Promise(function (r) { setTimeout(r, 40); });
    assert.strictEqual(insiteName.textContent, 'tv360.vn');

    insiteInput.value = 'vtv1 hd';
    document.getElementById('btn-insite-submit').click();
    await new Promise(function (r) { setTimeout(r, 40); });
    assert.ok(
        decodeURIComponent(iframe.src).indexOf('https://tv360.vn/tim-kiem?q=vtv1%20hd') !== -1,
        'Dedicated In-Site Search on tv360.vn must search inside tv360.vn'
    );

    // 3. Vietnamese accent-stripped relevance ranking in Kho Phim HLS ("pho son hai" -> "Phó Sơn Hải" #1 ahead of random HHKungfu posts)
    var rankedMovies = await global.TVResolver.searchCatalog('pho son hai', 12);
    assert.ok(rankedMovies.length >= 3, 'searchCatalog should return combined PhimAPI + HHKungfu items');
    assert.strictEqual(rankedMovies[0].name, 'Phó Sơn Hải', 'Exact Vietnamese title match "Phó Sơn Hải" must rank #1 for "pho son hai"');

    // 4. Samsung Tizen TV 60fps CSS Performance Guard (no box-shadow transition, no smooth scroll lag on .tv-scroll-area/.tv-rail-track)
    var cssRaw = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
    var focusRule = cssRaw.match(/\[data-focusable="true"\]\s*\{[^}]+\}/);
    assert.ok(focusRule && !/box-shadow/.test(focusRule[0]), '[data-focusable="true"] transition must NOT animate box-shadow on TV GPUs');
    var scrollAreaRule = cssRaw.match(/\.tv-scroll-area\s*\{[^}]+\}/);
    assert.ok(scrollAreaRule && !/scroll-behavior:\s*smooth/.test(scrollAreaRule[0]), '.tv-scroll-area must use instant scroll-behavior: auto on TV');

    // 5. Multi-source direct .m3u8 HLS server merge (PhimAPI + Phim4K/VSMOV): restores playable "Thuyết Minh" HLS server & rejects broken streamc.xyz iframes!
    var mergedDetail = await global.TVResolver.fetchMovieDetail('pho-son-hai');
    assert.ok(mergedDetail, 'fetchMovieDetail("pho-son-hai") must return merged movie detail');
    assert.strictEqual(mergedDetail.servers.length, 3, 'Must merge PhimAPI Vietsub + VSMOV Thuyết Minh + VSMOV Backup Vietsub (and ignore broken streamc.xyz embeds)');
    assert.strictEqual(mergedDetail.servers[0].serverName, 'Vietsub');
    assert.strictEqual(mergedDetail.servers[1].serverName, 'Thuyết Minh', 'Missing Thuyết Minh audio track must appear cleanly at Server #2');
    assert.strictEqual(mergedDetail.servers[2].serverName, 'Vietsub (Dự phòng 4K)');
    assert.strictEqual(mergedDetail.servers[1].episodes[0].name, 'Tập 01');
    assert.strictEqual(global.TVResolver.pickBestServerIndex(mergedDetail.servers, 'thuyet-minh'), 1);

    var resolvedTmTarget = await global.TVResolver.resolvePlayableTarget(mergedDetail.servers[1].episodes[0].url);
    assert.strictEqual(resolvedTmTarget.kind, 'video', 'vsmov:// Thuyết Minh stream must resolve to native HLS video engine (NOT a broken iframe!)');
    assert.ok(
        resolvedTmTarget.url.indexOf('http://127.0.0.1:8123/hls.m3u8?url=') === 0 &&
        /\.m3u8(\?|#|$)/i.test(resolvedTmTarget.url),
        'Resolved HLS URL must use /hls.m3u8 relay so both Samsung AVPlay and Hls.js detect .m3u8 and strip PNG disguise headers'
    );
    assert.ok(
        resolvedTmTarget.rawStreamUrl.indexOf('master.m3u8?expires=1796799999&signature=8487ab71') !== -1,
        'Resolver must extract signedMasterUrl from VSMOV player page'
    );

    // 6. Self-healing recovery for legacy saved broken `streamc.xyz` items in Tủ phim
    var healedStreamC = await global.TVResolver.resolvePlayableTarget(
        'embed://https://embed13.streamc.xyz/embed.php?hash=67f5f3',
        { movieTitle: 'Phó Sơn Hải (Thuyết Minh (Nguồn C))', episodeName: 'Tập 01', episodeIndex: 0 }
    );
    assert.strictEqual(healedStreamC.kind, 'video', 'Legacy saved streamc.xyz Thuyết Minh episode must automatically self-heal to playable HLS video stream');
    assert.ok(healedStreamC.url.indexOf('http://127.0.0.1:8123/hls.m3u8?url=') === 0);
}

(async function main() {
    console.log('Running Smart Omnibox (HTTP vs CAPTCHA-Free Web Search) & In-Site Search Tests...');
    await runClassifierAndWebSearchParserTests();
    console.log('  [PASS] classifyOmniboxInput, DDG/Bing parsers, self-healing Google URLs, z-index & dark autofill checks');
    await runBrowserOmniboxVsInSiteDomTests();
    console.log('  [PASS] Dark OLED 10-foot D-Pad Web Search cards, clean Vietnamese query display & In-Site Search routing');
    console.log('ALL OMNIBOX & WEB SEARCH TESTS PASSED!');
    process.exit(0);
})().catch(function (err) {
    console.error('WEB SEARCH TEST FAILED:', err);
    process.exit(1);
});
