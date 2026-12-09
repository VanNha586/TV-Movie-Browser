'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..');

/* ==========================================================================
   PART 1: Static Tizen TV Compatibility, CSS, HTML & JS Quality Audit
   ========================================================================== */
function runStaticTizenAudit() {
    var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    var css = fs.readFileSync(path.join(ROOT, 'css', 'style.css'), 'utf8');
    var appJs = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
    var configXml = fs.readFileSync(path.join(ROOT, 'config.xml'), 'utf8');
    var projectYaml = fs.readFileSync(path.join(ROOT, 'tizen_web_project.yaml'), 'utf8');

    // 1. All JS modules compile cleanly without syntax errors
    ['js/ota.js', 'js/storage.js', 'js/remote.js', 'js/resolver.js', 'js/google-auth.js', 'js/player.js', 'js/app.js', 'js/main.js', 'service/proxy-service.js', 'tools/ota-tool.js'].forEach(function (rel) {
        var code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        new vm.Script(code, { filename: rel });
    });

    // 1b. Every local <script src="js/..."> in index.html must be included in tizen_web_project.yaml for .wgt packaging
    var scriptTagRe = /<script\b[^>]*\bsrc=["'](js\/[^"']+)["']/gi;
    var sm;
    while ((sm = scriptTagRe.exec(html)) !== null) {
        assert.ok(
            projectYaml.indexOf('- ' + sm[1]) !== -1,
            'tizen_web_project.yaml must include script referenced in index.html: ' + sm[1]
        );
    }

    // 2. CSS Tizen 3.0-6.0 Compatibility: NO `inset:` shorthand anywhere
    assert.strictEqual(/\binset\s*:/.test(css), false, 'css/style.css must not use `inset:` shorthand (unsupported on Tizen 3.0-6.0)');

    // 3. 4K UHD AVPlay plane uses 100% viewport instead of hardcoded 1920x1080
    var avObjBlock = css.match(/#av-player-obj\s*\{[^}]+\}/);
    assert.ok(avObjBlock, '#av-player-obj rule must exist');
    assert.ok(/width:\s*100%/.test(avObjBlock[0]) && /height:\s*100%/.test(avObjBlock[0]), '#av-player-obj must scale 100% x 100% for 4K UHD');

    // 4. Multi-resolution TV breakpoints & states exist
    assert.ok(/@media\s*\(min-width:\s*2560px\)/.test(css), 'Must include 4K UHD 3840x2160 extensive viewport media query');
    assert.ok(/@media\s*\(max-width:\s*1366px\)/.test(css), 'Must include 720p HD Ready 1280x720 media query');
    assert.ok(/@media\s*\(prefers-reduced-motion:\s*reduce\)/.test(css), 'Must respect prefers-reduced-motion');
    assert.ok(/\.tv-pressing\b/.test(css), 'Must define active press state (.tv-pressing)');
    assert.ok(/\.is-disabled\b/.test(css), 'Must define disabled state (.is-disabled)');
    assert.ok(/\.skeleton-card\b/.test(css), 'Must define shimmer loading skeleton cards');
    assert.ok(/\.state-panel--error\b/.test(css), 'Must define 10-foot error state panel');

    // 5. Every static <button> in index.html must be Remote D-Pad focusable (`data-focusable="true"`)
    var buttonTags = html.match(/<button\b[^>]*>/gi) || [];
    assert.ok(buttonTags.length >= 25, 'index.html should contain static TV navigation and OSD buttons');
    for (var i = 0; i < buttonTags.length; i++) {
        assert.ok(
            /data-focusable=["']true["']/i.test(buttonTags[i]),
            'Every static <button> in index.html must have data-focusable="true": ' + buttonTags[i]
        );
    }

    // 6. Zero native <select> traps in index.html or js/app.js
    assert.strictEqual(/<select\b/i.test(html), false, 'index.html must not contain D-Pad-hostile <select>');
    assert.strictEqual(/<select\b/i.test(appJs), false, 'js/app.js must not generate D-Pad-hostile <select>');

    // 7. Boot splash screen & network indicator exist in index.html
    assert.ok(/id=["']app-boot-splash["']/.test(html), 'index.html must include #app-boot-splash loading screen');
    assert.ok(/id=["']network-status-pill["']/.test(html), 'index.html must include #network-status-pill');

    // 8. config.xml preserves original Application ID & Package ID
    assert.ok(/id=["']S3kym873zX\.TVMovieBrowser["']/.test(configXml), 'Application ID must remain S3kym873zX.TVMovieBrowser');
    assert.ok(/package=["']S3kym873zX["']/.test(configXml), 'Package ID must remain S3kym873zX');
    assert.ok(/id=["']S3kym873zX\.ProxyService["']/.test(configXml), 'ProxyService ID must remain S3kym873zX.ProxyService');

    // 9. No redundant allowfullscreen alongside allow= on <iframe> tags, and player-open hides #app-shell
    var iframeTags = html.match(/<iframe\b[^>]*>/gi) || [];
    for (var fIdx = 0; fIdx < iframeTags.length; fIdx++) {
        var hasAllow = /\ballow=/.test(iframeTags[fIdx]);
        var hasLegacyFs = /\ballowfullscreen\b/i.test(iframeTags[fIdx]);
        assert.strictEqual(hasAllow && hasLegacyFs, false, 'iframe tag must not combine allow= with redundant allowfullscreen: ' + iframeTags[fIdx]);
    }
    assert.ok(/html\.player-open\s+#app-shell\s*\{/.test(css), 'css/style.css must define html.player-open #app-shell to prevent GPU overdraw during playback');
    assert.ok(/\.app-boot-splash\.is-dismissed\s*\{[^}]*display:\s*none/i.test(css), '.app-boot-splash.is-dismissed must set display: none so boot splash is removed from GPU compositor');
    assert.ok(/\.app-boot-splash\.is-dismissed\s+\.boot-progress-bar\s*\{[^}]*animation:\s*none/i.test(css), '.app-boot-splash.is-dismissed .boot-progress-bar must stop infinite animation');
    assert.ok(/\.video-osd\.osd-hidden\s*\{[^}]*visibility:\s*hidden/i.test(css), '.video-osd.osd-hidden must set visibility: hidden');
}

/* ==========================================================================
   PART 2: Interactive End-to-End App Views, Modals, Chunking & Offline Flows
   ========================================================================== */
async function runAppEndToEndFlows() {
    // Parse all element IDs from index.html and construct a faithful interactive DOM tree
    var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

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

    function parseSimpleHtmlInto(parent, rawHtml) {
        // Lightweight recursive tag parser for dynamically rendered buttons, inputs, textareas, and divs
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
                if (!selfClosing) {
                    stack.push(child);
                }
            } else if (m[3] && stack.length > 1) {
                stack.pop();
            }
        }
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
            nextElementSibling: null,
            contentWindow: { postMessage: function () {}, scrollBy: function () {} },
            get offsetParent() {
                return isAncestorHidden(el) ? null : {};
            },
            set className(v) {
                el.classList = makeClassList(v);
            },
            get className() {
                return '';
            },
            addEventListener: function (type, fn) {
                if (!listeners[type]) listeners[type] = [];
                listeners[type].push(fn);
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
            insertBefore: function (c, ref) {
                return el.appendChild(c);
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
            querySelector: function (sel) {
                return el.querySelectorAll(sel)[0] || null;
            },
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
            play: function () { el.paused = false; return Promise.resolve(); },
            pause: function () { el.paused = true; },
            load: function () {}
        };

        Object.defineProperty(el, 'innerHTML', {
            get: function () { return el._html; },
            set: function (v) {
                el._html = String(v || '');
                var copy = el.children.slice();
                for (var i = 0; i < copy.length; i++) el.removeChild(copy[i]);
                if (el._html.indexOf('<') !== -1) {
                    parseSimpleHtmlInto(el, el._html);
                }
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

    // Mount real body markup from index.html!
    var bodyContentMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    assert.ok(bodyContentMatch, 'Must extract <body> from index.html');
    parseSimpleHtmlInto(bodyEl, bodyContentMatch[1]);

    var savedNavDesc = Object.getOwnPropertyDescriptor(global, 'navigator');
    var mockNav = { onLine: true };
    var lsMap = {};
    var simulateNetworkFailure = false;

    try {
        global.window = global;
        global.document = document;
        global.self = global;
        global.top = global;
        global.innerWidth = 1920;
        global.innerHeight = 1080;
        Object.defineProperty(global, 'navigator', { value: mockNav, configurable: true, writable: true });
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
                return Promise.reject(new Error('No local proxy in mock'));
            }
            if (simulateNetworkFailure) {
                return Promise.reject(new Error('ERR_INTERNET_DISCONNECTED'));
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                json: function () {
                    return Promise.resolve({
                        items: [
                            { name: 'Phim Điện Ảnh 4K', slug: 'phim-dien-anh-4k', year: 2025, poster_url: 'https://img.example/1.jpg' }
                        ]
                    });
                }
            });
        };

        ['../js/storage.js', '../js/remote.js', '../js/resolver.js', '../js/google-auth.js', '../js/player.js', '../js/app.js'].forEach(function (mod) {
            delete require.cache[require.resolve(mod)];
            require(mod);
        });

        await new Promise(function (r) { setTimeout(r, 90); });

        // 1. Boot splash dismissed & initial focus on Home Hero CTA
        var bootSplash = document.getElementById('app-boot-splash');
        assert.strictEqual(bootSplash.classList.contains('is-dismissed'), true, 'Boot splash must fade out after initialization');
        assert.strictEqual(global.TVRemote.getCurrentFocus().id, 'btn-hero-resume', 'Initial focus must land on #btn-hero-resume');

        // 2. Continuous rapid page switching across all 6 views keeps valid focus without errors
        var navViews = ['browser', 'movies', 'websites', 'history', 'settings', 'home'];
        for (var round = 0; round < 2; round++) {
            for (var v = 0; v < navViews.length; v++) {
                var pill = document.querySelector('#top-nav [data-nav="' + navViews[v] + '"]');
                assert.ok(pill, 'Nav pill must exist for ' + navViews[v]);
                global.TVRemote.setFocus(pill);
                pill.click();
                assert.ok(document.getElementById('view-' + navViews[v]).classList.contains('is-active'));
                assert.ok(global.TVRemote.getCurrentFocus(), 'Focus must never be null after switching view');
            }
        }

        // 3. D-Pad Movie Choice Pills in "Lưu link vào Tập phim" Modal (replaces broken <select>)
        document.querySelector('#top-nav [data-nav="browser"]').click();
        document.getElementById('btn-browser-add-ep').click();
        await new Promise(function (r) { setTimeout(r, 30); });

        var modalBackdrop = document.getElementById('modal-backdrop');
        assert.strictEqual(modalBackdrop.classList.contains('is-hidden'), false, 'Modal must open');
        var newMovieChoiceBtn = modalBackdrop.querySelector('[data-quick-movie-id="__new__"]');
        assert.ok(newMovieChoiceBtn, 'D-Pad focusable "+ Tạo bộ phim mới..." pill must exist');
        newMovieChoiceBtn.click();
        assert.strictEqual(
            document.getElementById('quick-new-movie-wrap').classList.contains('is-hidden'),
            false,
            'Clicking "+ Tạo bộ phim mới..." pill must reveal #quick-new-movie-wrap without <select>'
        );

        // Press BACK repeatedly (closes modal -> returns from browser to home -> opens exit confirm -> closes exit confirm)
        function pressBackKey() {
            document.dispatchEvent({
                type: 'keydown',
                keyCode: 10009,
                which: 10009,
                defaultPrevented: false,
                preventDefault: function () { this.defaultPrevented = true; },
                stopPropagation: function () {}
            });
        }
        pressBackKey(); // Closes Save Episode Modal
        assert.strictEqual(modalBackdrop.classList.contains('is-hidden'), true, 'First BACK closes modal');
        pressBackKey(); // Returns from Browser View to Home View
        assert.strictEqual(document.getElementById('view-home').classList.contains('is-active'), true, 'Second BACK returns to Home view');
        pressBackKey(); // Opens Exit Application Confirmation Modal
        assert.strictEqual(modalBackdrop.classList.contains('is-hidden'), false, 'Third BACK on Home opens Exit confirmation modal');
        pressBackKey(); // Cancels Exit Confirmation Modal cleanly
        assert.strictEqual(modalBackdrop.classList.contains('is-hidden'), true, 'Fourth BACK closes Exit modal safely');

        // 4. Episode Range Chunking (130 episodes -> 3 chunks of max 50 DOM rows) in Movies View
        var bigEps = [];
        for (var e = 1; e <= 130; e++) {
            bigEps.push({ id: 'ep_big_' + e, name: 'Tập ' + e, url: 'https://cdn.example/ep' + e + '.m3u8' });
        }
        var bigMovie = global.TVStorage.saveMovie({
            title: 'Đấu Phá Thương Khung 3D',
            favorite: true,
            episodes: bigEps
        });
        document.querySelector('#top-nav [data-nav="movies"]').click();
        var masterBtn = document.querySelector('[data-focus-key="master-mov-' + bigMovie.id + '"]');
        assert.ok(masterBtn, 'Master list item for 130-episode movie must render');
        global.TVRemote.setFocus(masterBtn);
        masterBtn.click();
        assert.strictEqual(
            global.TVRemote.getCurrentFocus().getAttribute('data-focus-key'),
            'master-mov-' + bigMovie.id,
            'Clicking movie in left master panel must keep focus on that movie item'
        );

        var epContainer = document.getElementById('detail-episodes-container');
        var renderedPlayBtns = epContainer.querySelectorAll('.ep-play-btn');
        assert.strictEqual(renderedPlayBtns.length, 50, '130-episode movie must virtualize/chunk DOM to 50 episode rows at a time');
        var chunk2Btn = epContainer.querySelector('[data-mgr-chunk="2"]');
        assert.ok(chunk2Btn, 'Chunk 3 (Tập 101 – 130) button must render');
        global.TVRemote.setFocus(chunk2Btn);
        chunk2Btn.click();
        var chunk3PlayBtns = document.getElementById('detail-episodes-container').querySelectorAll('.ep-play-btn');
        assert.strictEqual(chunk3PlayBtns.length, 30, 'Switching to Tập 101 – 130 chunk renders remaining 30 episodes');

        // 5. Offline Event & Browser Portal Network Error State
        mockNav.onLine = false;
        simulateNetworkFailure = true;
        global.TVResolver.clearCache();
        global.dispatchEvent({ type: 'offline' });
        assert.strictEqual(
            document.getElementById('network-status-pill').classList.contains('is-offline'),
            true,
            'Header network badge must switch to .is-offline on Wi-Fi drop'
        );

        document.querySelector('#top-nav [data-nav="browser"]').click();
        var phimBoTab = document.querySelector('[data-portal-cat="phim-bo"]');
        phimBoTab.click();
        await new Promise(function (r) { setTimeout(r, 50); });
        assert.ok(
            document.getElementById('btn-portal-err-retry'),
            'Offline portal feed must render 10-foot Network Error State with focusable Retry button (#btn-portal-err-retry)'
        );

        // 6. Settings JSON Backup Modal opens cleanly
        document.querySelector('#top-nav [data-nav="settings"]').click();
        var backupBtn = document.getElementById('set-backup-json');
        assert.ok(backupBtn, 'Settings must expose JSON Backup & Restore control');
        backupBtn.click();
        assert.ok(document.getElementById('f-backup-json'), 'Backup modal must mount #f-backup-json textarea');
        pressBackKey();

        // 7. Home Movie Cards & Website Cards Deletion Flows (Single Remove Mode, Remote RED/Delete Key, & Clear All)
        document.querySelector('#top-nav [data-nav="home"]').click();
        var initialMovieCount = global.TVStorage.getMovies().length;
        assert.ok(initialMovieCount >= 3, 'Should have multiple movies on Home rail before deletion test');

        var toggleMovieRemoveBtn = document.getElementById('btn-home-toggle-movie-remove-mode');
        assert.ok(toggleMovieRemoveBtn, 'Home Movies section must expose #btn-home-toggle-movie-remove-mode');
        toggleMovieRemoveBtn.click();

        var firstHomeMovieCard = document.querySelector('#home-movies-rail .media-card');
        assert.ok(firstHomeMovieCard.classList.contains('is-remove-mode'), 'Toggling movie remove mode must highlight movie cards with .is-remove-mode');
        var deletedTitle1 = firstHomeMovieCard.getAttribute('data-movie-title');
        firstHomeMovieCard.click();
        assert.strictEqual(global.TVStorage.getMovies().length, initialMovieCount - 1, 'Clicking movie card in remove mode must delete that movie');
        assert.strictEqual(
            global.TVStorage.getMovies().some(function (m) { return m.title === deletedTitle1; }),
            false,
            'Deleted movie must no longer exist in TVStorage'
        );

        // Pressing BACK while in movie remove mode exits remove mode without opening Exit App modal
        pressBackKey();
        assert.strictEqual(modalBackdrop.classList.contains('is-hidden'), true, 'BACK in movie remove mode must NOT open Exit modal');
        assert.strictEqual(
            document.querySelector('#home-movies-rail .media-card').classList.contains('is-remove-mode'),
            false,
            'BACK must exit movie remove mode'
        );

        // Pressing Samsung Remote RED button (keyCode 403) on a focused Home Movie card deletes it directly
        var nextMovieCard = document.querySelector('#home-movies-rail .media-card');
        global.TVRemote.setFocus(nextMovieCard);
        document.dispatchEvent({
            type: 'keydown',
            keyCode: 403,
            which: 403,
            defaultPrevented: false,
            preventDefault: function () { this.defaultPrevented = true; },
            stopPropagation: function () {}
        });
        assert.strictEqual(global.TVStorage.getMovies().length, initialMovieCount - 2, 'Samsung Remote RED button (403) must delete focused Home movie card');

        // Clear all movies via #btn-home-clear-movies confirmation modal
        var clearMoviesBtn = document.getElementById('btn-home-clear-movies');
        clearMoviesBtn.click();
        assert.strictEqual(modalBackdrop.classList.contains('is-hidden'), false, 'Clear all movies must ask confirmation');
        var confirmBtns = document.getElementById('modal-footer').querySelectorAll('button');
        confirmBtns[confirmBtns.length - 1].click();
        assert.strictEqual(global.TVStorage.getMovies().length, 0, 'Confirming clear all movies must empty Tủ phim');
        assert.strictEqual(clearMoviesBtn.classList.contains('is-hidden'), true, 'Clear movies button must hide when Tủ phim is empty');

        // Website card single delete on Home rail via Delete key (keyCode 46)
        var initialWebCount = global.TVStorage.getWebsites().length;
        assert.ok(initialWebCount >= 2, 'Should have saved websites on Home rail');
        var firstSiteCard = document.querySelector('#home-websites-rail [data-website-id]');
        global.TVRemote.setFocus(firstSiteCard);
        document.dispatchEvent({
            type: 'keydown',
            keyCode: 46,
            which: 46,
            defaultPrevented: false,
            preventDefault: function () { this.defaultPrevented = true; },
            stopPropagation: function () {}
        });
        assert.strictEqual(global.TVStorage.getWebsites().length, initialWebCount - 1, 'Delete key (46) must delete focused Home website card');

        // 8. Built-in "Kho Phim" remains permanently accessible from Top Nav, Home, and Browser Toolbar even after clearing all websites & visiting external URL
        mockNav.onLine = true;
        simulateNetworkFailure = false;
        global.TVStorage.clearAllWebsites();
        assert.strictEqual(global.TVStorage.getWebsites().length, 0, 'All custom websites cleared');

        // Navigate browser away to an external URL first
        document.querySelector('#top-nav [data-nav="browser"]').click();
        var urlInput = document.getElementById('browser-url-input');
        urlInput.value = 'https://www.dailymotion.com';
        document.getElementById('btn-browser-go').click();
        await new Promise(function (r) { setTimeout(r, 30); });

        // Clicking #btn-browser-portal-home in Browser Toolbar brings back Kho Phim immediately
        var browserPortalHomeBtn = document.getElementById('btn-browser-portal-home');
        assert.ok(browserPortalHomeBtn, '#btn-browser-portal-home must exist next to Reload');
        browserPortalHomeBtn.click();
        assert.strictEqual(document.getElementById('browser-portal-surface').classList.contains('is-hidden'), false, 'Kho Phim surface must be visible');
        assert.strictEqual(document.getElementById('browser-iframe').classList.contains('is-hidden'), true, 'External iframe must hide when returning to Kho Phim');

        // Even with 0 saved websites, #browser-quick-sites must still pin Kho Phim Mới (HLS), Hoạt Hình TM 4K (HHTM) & Hoạt Hình 3D (HHKungfu)
        var pinnedChips = document.querySelectorAll('#browser-quick-sites .chip-btn');
        assert.strictEqual(pinnedChips.length, 3, 'Built-in Kho Phim HLS, HHTM Thuyết Minh 4K and HHKungfu 3D shortcuts must remain permanently pinned');

        // Clicking #btn-nav-portal from Home opens Kho Phim directly and highlights #btn-nav-portal
        document.querySelector('#top-nav [data-nav="home"]').click();
        var navPortalBtn = document.getElementById('btn-nav-portal');
        assert.ok(navPortalBtn, 'Top Nav must expose permanent #btn-nav-portal ("Kho Phim") button');
        navPortalBtn.click();
        assert.strictEqual(document.getElementById('view-browser').classList.contains('is-active'), true);
        assert.strictEqual(navPortalBtn.classList.contains('is-portal-open'), true, '#btn-nav-portal must highlight with .is-portal-open');
    } finally {
        if (savedNavDesc) {
            Object.defineProperty(global, 'navigator', savedNavDesc);
        }
    }
}

(async function main() {
    console.log('Running Static Tizen Audit & End-to-End UI/UX Flow Tests...');
    runStaticTizenAudit();
    console.log('  [PASS] Static Tizen 3.0-10.0 CSS/HTML/JS/config.xml audit (zero inset:0, 4K rules, 100% focusable buttons, zero <select>)');
    await runAppEndToEndFlows();
    console.log('  [PASS] Boot splash, 6-view rapid navigation, D-Pad movie selector, 130-ep chunking, Back stress test, Offline Error State & JSON Backup');
    console.log('ALL UI/UX & END-TO-END APP FLOW TESTS PASSED!');
    process.exit(0);
})().catch(function (err) {
    console.error('UI/UX TEST FAILED:', err);
    process.exit(1);
});
