'use strict';

var assert = require('assert');

/* ==========================================================================
   Lightweight DOM Tree Harness for D-Pad Spatial Nav, Scope & Player Tests
   ========================================================================== */
function makeClassList(initial) {
    var map = {};
    (initial || '').split(/\s+/).filter(Boolean).forEach(function (c) { map[c] = true; });
    return {
        add: function (c) { map[c] = true; },
        remove: function (c) { delete map[c]; },
        contains: function (c) { return !!map[c]; },
        toggle: function (c, force) {
            var next = force !== undefined ? !!force : !map[c];
            if (next) map[c] = true; else delete map[c];
            return next;
        },
        toString: function () { return Object.keys(map).join(' '); }
    };
}

function makeEventTarget() {
    var map = {};
    return {
        addEventListener: function (type, fn) {
            if (!map[type]) map[type] = [];
            map[type].push(fn);
        },
        dispatchEvent: function (ev) {
            var list = map[ev.type] || [];
            for (var i = 0; i < list.length; i++) {
                list[i].call(this, ev);
            }
            return !ev.defaultPrevented;
        }
    };
}

function makeEvent(type, extra) {
    return Object.assign({
        type: type,
        defaultPrevented: false,
        propagationStopped: false,
        preventDefault: function () { this.defaultPrevented = true; },
        stopPropagation: function () { this.propagationStopped = true; }
    }, extra || {});
}

function createDomEnv() {
    var idRegistry = {};

    function matchesSingle(el, sel) {
        if (!el || el.nodeType !== 1) return false;
        var s = sel.trim();
        if (!s) return false;
        // Support compound selectors like `#top-nav .nav-pill.is-active`
        if (s.indexOf(' ') !== -1) {
            var parts = s.split(/\s+/);
            if (!matchesSingle(el, parts[parts.length - 1])) return false;
            var cur = el.parentElement;
            for (var p = parts.length - 2; p >= 0; p--) {
                while (cur && !matchesSingle(cur, parts[p])) {
                    cur = cur.parentElement;
                }
                if (!cur) return false;
                cur = cur.parentElement;
            }
            return true;
        }
        // Parse tag, #id, .class, [attr="val"] / [attr]
        var idMatch = s.match(/#([a-zA-Z0-9_-]+)/);
        if (idMatch && el.id !== idMatch[1]) return false;

        var classRegex = /\.([a-zA-Z0-9_-]+)/g;
        var cm;
        while ((cm = classRegex.exec(s)) !== null) {
            if (!el.classList.contains(cm[1])) return false;
        }

        var attrRegex = /\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g;
        var am;
        while ((am = attrRegex.exec(s)) !== null) {
            var val = el.getAttribute(am[1]);
            if (am[2] !== undefined) {
                if (val !== am[2]) return false;
            } else if (val === null) {
                return false;
            }
        }
        return true;
    }

    function matchesSelector(el, selectorGroup) {
        var groups = String(selectorGroup || '').split(',');
        for (var i = 0; i < groups.length; i++) {
            if (matchesSingle(el, groups[i])) return true;
        }
        return false;
    }

    function walkSubtree(root, out) {
        if (!root || !root.children) return;
        for (var i = 0; i < root.children.length; i++) {
            var c = root.children[i];
            out.push(c);
            walkSubtree(c, out);
        }
    }

    function createNode(tag, opts) {
        opts = opts || {};
        var base = makeEventTarget();
        var attrs = Object.assign({}, opts.attrs || {});
        var rect = opts.rect || { left: 0, top: 0, right: 120, bottom: 48, width: 120, height: 48 };
        var classList = makeClassList(opts.className || '');
        var node = Object.assign(base, {
            nodeType: 1,
            tagName: String(tag || 'DIV').toUpperCase(),
            id: opts.id || '',
            disabled: !!opts.disabled,
            offsetParent: opts.hidden ? null : {},
            style: Object.assign({ display: 'block', visibility: 'visible', opacity: '1', width: '0%' }, opts.style || {}),
            textContent: opts.text || '',
            _innerHTML: '',
            value: opts.value || '',
            volume: 0.85,
            muted: false,
            paused: true,
            currentTime: 0,
            duration: 600,
            playbackRate: 1,
            scrollLeft: 0,
            scrollTop: 0,
            classList: classList,
            children: [],
            parentElement: null,
            parentNode: null,
            appendChild: function (child) {
                if (child.parentElement) {
                    child.parentElement.removeChild(child);
                }
                child.parentElement = node;
                child.parentNode = node;
                node.children.push(child);
                registerSubtree(child);
                return child;
            },
            insertBefore: function (child, ref) {
                if (child.parentElement) {
                    child.parentElement.removeChild(child);
                }
                child.parentElement = node;
                child.parentNode = node;
                var idx = node.children.indexOf(ref);
                if (idx === -1) node.children.push(child);
                else node.children.splice(idx, 0, child);
                registerSubtree(child);
                return child;
            },
            removeChild: function (child) {
                var idx = node.children.indexOf(child);
                if (idx !== -1) {
                    node.children.splice(idx, 1);
                    child.parentElement = null;
                    child.parentNode = null;
                    unregisterSubtree(child);
                }
                return child;
            },
            contains: function (other) {
                var cur = other;
                while (cur) {
                    if (cur === node) return true;
                    cur = cur.parentElement;
                }
                return false;
            },
            matches: function (sel) {
                return matchesSelector(node, sel);
            },
            closest: function (sel) {
                var cur = node;
                while (cur && cur.nodeType === 1) {
                    if (matchesSelector(cur, sel)) return cur;
                    cur = cur.parentElement;
                }
                return null;
            },
            querySelectorAll: function (sel) {
                var all = [];
                walkSubtree(node, all);
                return all.filter(function (el) { return matchesSelector(el, sel); });
            },
            querySelector: function (sel) {
                var found = node.querySelectorAll(sel);
                return found[0] || null;
            },
            getAttribute: function (k) {
                if (k === 'id') return node.id || null;
                return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null;
            },
            setAttribute: function (k, v) {
                if (k === 'id') {
                    node.id = String(v);
                    if (document.body.contains(node)) idRegistry[node.id] = node;
                } else {
                    attrs[k] = String(v);
                }
            },
            removeAttribute: function (k) {
                delete attrs[k];
            },
            getBoundingClientRect: function () {
                if (node.classList.contains('is-hidden') || node.style.display === 'none') {
                    return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
                }
                return rect;
            },
            scrollIntoView: function () {},
            focus: function () {
                document.activeElement = node;
            },
            blur: function () {
                if (document.activeElement === node) document.activeElement = document.body;
            },
            click: function () {
                node.dispatchEvent(makeEvent('click', { currentTarget: node, target: node }));
            },
            play: function () {
                node.paused = false;
                node.dispatchEvent(makeEvent('playing'));
                return Promise.resolve();
            },
            pause: function () {
                node.paused = true;
                node.dispatchEvent(makeEvent('pause'));
            },
            load: function () {}
        });

        Object.defineProperty(node, 'innerHTML', {
            get: function () { return node._innerHTML; },
            set: function (val) {
                node._innerHTML = String(val);
                var copy = node.children.slice();
                for (var i = 0; i < copy.length; i++) {
                    node.removeChild(copy[i]);
                }
            }
        });

        return node;
    }

    function registerSubtree(n) {
        if (!document.body.contains(n)) return;
        if (n.id) idRegistry[n.id] = n;
        for (var i = 0; i < n.children.length; i++) registerSubtree(n.children[i]);
    }

    function unregisterSubtree(n) {
        if (n.id && idRegistry[n.id] === n) delete idRegistry[n.id];
        for (var i = 0; i < n.children.length; i++) unregisterSubtree(n.children[i]);
    }

    var docTarget = makeEventTarget();
    var htmlEl = createNode('HTML', { id: 'html-root', rect: { left: 0, top: 0, right: 3840, bottom: 2160, width: 3840, height: 2160 } });
    var bodyEl = createNode('BODY', { id: 'body-root', rect: { left: 0, top: 0, right: 3840, bottom: 2160, width: 3840, height: 2160 } });

    var document = Object.assign(docTarget, {
        documentElement: htmlEl,
        body: bodyEl,
        hidden: false,
        activeElement: bodyEl,
        createElement: function (tag) { return createNode(tag); },
        getElementById: function (id) { return idRegistry[id] || null; },
        querySelectorAll: function (sel) { return bodyEl.querySelectorAll(sel); },
        querySelector: function (sel) { return bodyEl.querySelector(sel); }
    });
    htmlEl.appendChild(bodyEl);

    return { document: document, createNode: createNode };
}

async function runRemoteAndPlayerTests() {
    var env = createDomEnv();
    var document = env.document;
    var createNode = env.createNode;

    var storageBacking = {};
    var winEvents = makeEventTarget();
    global.window = global;
    global.addEventListener = winEvents.addEventListener;
    global.dispatchEvent = winEvents.dispatchEvent;
    global.document = document;
    global.self = global;
    global.top = global;
    global.innerWidth = 3840;
    global.innerHeight = 2160;
    global.CustomEvent = function (type, opts) { return makeEvent(type, opts); };
    global.getComputedStyle = function (el) {
        return {
            position: (el && el.style && el.style.position) || 'static',
            display: (el && el.classList && el.classList.contains('is-hidden')) ? 'none' : ((el && el.style && el.style.display) || 'block'),
            visibility: 'visible',
            opacity: '1'
        };
    };
    global.window.getComputedStyle = global.getComputedStyle;
    global.localStorage = {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(storageBacking, k) ? storageBacking[k] : null; },
        setItem: function (k, v) { storageBacking[k] = String(v); }
    };
    global.indexedDB = null;

    // Build Top Nav + Views + Modal + Video Player DOM
    var topNav = createNode('HEADER', { id: 'top-nav', rect: { left: 0, top: 0, right: 1920, bottom: 84, width: 1920, height: 84 } });
    var navWebsites = createNode('BUTTON', {
        id: 'nav-websites',
        className: 'nav-pill is-active',
        attrs: { 'data-focusable': 'true', 'data-zone': 'nav', 'data-nav': 'websites' },
        rect: { left: 960, top: 18, right: 1100, bottom: 66, width: 140, height: 48 }
    });
    var navSettings = createNode('BUTTON', {
        id: 'nav-settings',
        className: 'nav-pill',
        attrs: { 'data-focusable': 'true', 'data-zone': 'nav', 'data-nav': 'settings' },
        rect: { left: 1280, top: 18, right: 1420, bottom: 66, width: 140, height: 48 }
    });
    topNav.appendChild(navWebsites);
    topNav.appendChild(navSettings);
    document.body.appendChild(topNav);

    var viewWebsites = createNode('SECTION', {
        id: 'view-websites',
        className: 'tv-view is-active',
        rect: { left: 0, top: 84, right: 1920, bottom: 1080, width: 1920, height: 996 }
    });
    var btnCreateSite = createNode('BUTTON', {
        id: 'btn-websites-create',
        attrs: { 'data-focusable': 'true' },
        // Right-aligned button geometrically closer horizontally to navSettings (1350) than navWebsites (1030)
        rect: { left: 1620, top: 110, right: 1860, bottom: 158, width: 240, height: 48 }
    });
    var settingsPanel = createNode('DIV', {
        id: 'settings-controls-panel',
        rect: { left: 48, top: 200, right: 900, bottom: 800, width: 852, height: 600 }
    });
    var historyList = createNode('DIV', {
        id: 'history-list',
        rect: { left: 48, top: 220, right: 1800, bottom: 900, width: 1752, height: 680 }
    });
    viewWebsites.appendChild(btnCreateSite);
    viewWebsites.appendChild(settingsPanel);
    viewWebsites.appendChild(historyList);
    document.body.appendChild(viewWebsites);

    var modalCard = createNode('DIV', {
        id: 'modal-card',
        className: 'is-hidden',
        rect: { left: 600, top: 240, right: 1320, bottom: 820, width: 720, height: 580 }
    });
    var modalBtn1 = createNode('BUTTON', { id: 'm-btn-1', attrs: { 'data-focusable': 'true' }, rect: { left: 640, top: 320, right: 820, bottom: 368, width: 180, height: 48 } });
    var modalBtn2 = createNode('BUTTON', { id: 'm-btn-2', attrs: { 'data-focusable': 'true' }, rect: { left: 860, top: 320, right: 1040, bottom: 368, width: 180, height: 48 } });
    modalCard.appendChild(modalBtn1);
    modalCard.appendChild(modalBtn2);
    document.body.appendChild(modalCard);

    // Video Player DOM Elements required by TVPlayer.init()
    var overlayEl = createNode('DIV', { id: 'video-overlay', className: 'video-overlay is-hidden', style: { position: 'fixed' }, rect: { left: 0, top: 0, right: 3840, bottom: 2160, width: 3840, height: 2160 } });
    var videoEl = createNode('VIDEO', { id: 'tv-video', rect: { left: 0, top: 0, right: 3840, bottom: 2160, width: 3840, height: 2160 } });
    var embedEl = createNode('IFRAME', { id: 'tv-embed-player', className: 'is-hidden' });
    var spinnerEl = createNode('DIV', { id: 'video-spinner', className: 'is-hidden' });
    var errorBoxEl = createNode('DIV', { id: 'video-error-box', className: 'is-hidden' });
    errorBoxEl.appendChild(createNode('P', { id: 'video-error-detail' }));
    errorBoxEl.appendChild(createNode('BUTTON', { id: 'btn-video-err-retry', attrs: { 'data-focusable': 'true' } }));
    errorBoxEl.appendChild(createNode('BUTTON', { id: 'btn-video-err-avplay', attrs: { 'data-focusable': 'true' } }));
    errorBoxEl.appendChild(createNode('BUTTON', { id: 'btn-video-err-browser', attrs: { 'data-focusable': 'true' } }));
    errorBoxEl.appendChild(createNode('BUTTON', { id: 'btn-video-err-close', attrs: { 'data-focusable': 'true' } }));

    var hudEl = createNode('DIV', { id: 'video-hud-feedback', className: 'is-hidden' });
    var autoNextEl = createNode('DIV', { id: 'video-autonext-card', className: 'is-hidden' });
    autoNextEl.appendChild(createNode('DIV', { id: 'autonext-title' }));
    autoNextEl.appendChild(createNode('BUTTON', { id: 'btn-autonext-now', attrs: { 'data-focusable': 'true' } }));
    autoNextEl.appendChild(createNode('BUTTON', { id: 'btn-autonext-cancel', attrs: { 'data-focusable': 'true' } }));

    var osdEl = createNode('DIV', { id: 'video-osd', className: 'video-osd' });
    [
        'btn-player-back', 'player-movie-title', 'player-episode-badge', 'player-stream-badge',
        'btn-player-quality', 'player-quality-label',
        'btn-player-engine', 'player-engine-label', 'btn-player-autonext', 'player-autonext-label',
        'btn-player-speed', 'player-speed-label', 'btn-player-fit', 'player-fit-label',
        'player-time-current', 'player-scrubber', 'player-buffered-bar', 'player-progress-bar', 'player-time-total',
        'btn-player-prev-ep', 'btn-player-rw', 'player-rw-label', 'btn-player-playpause', 'player-play-icon', 'player-play-label',
        'btn-player-ff', 'player-ff-label', 'btn-player-next-ep', 'btn-player-episodes', 'player-ep-count-label',
        'btn-player-voldown', 'btn-player-mute', 'player-vol-icon', 'player-vol-label', 'btn-player-volup'
    ].forEach(function (id) {
        var isBtn = id.indexOf('btn-') === 0 || id === 'player-scrubber';
        osdEl.appendChild(createNode(isBtn ? 'BUTTON' : 'SPAN', {
            id: id,
            attrs: isBtn ? { 'data-focusable': 'true' } : {}
        }));
    });

    var drawerEl = createNode('ASIDE', { id: 'player-episode-drawer', className: 'is-hidden' });
    drawerEl.appendChild(createNode('P', { id: 'drawer-subtitle' }));
    drawerEl.appendChild(createNode('BUTTON', { id: 'btn-drawer-close', attrs: { 'data-focusable': 'true' } }));
    drawerEl.appendChild(createNode('DIV', { id: 'drawer-episode-list' }));

    overlayEl.appendChild(videoEl);
    overlayEl.appendChild(embedEl);
    overlayEl.appendChild(spinnerEl);
    overlayEl.appendChild(errorBoxEl);
    overlayEl.appendChild(hudEl);
    overlayEl.appendChild(autoNextEl);
    overlayEl.appendChild(osdEl);
    overlayEl.appendChild(drawerEl);
    document.body.appendChild(overlayEl);

    // Mock Samsung webapis.avplay & appcommon
    var avCalls = [];
    var avState = 'IDLE';
    var avListener = null;
    var screenSaverStates = [];

    global.webapis = {
        appcommon: {
            AppCommonScreenSaverState: { SCREEN_SAVER_ON: 1, SCREEN_SAVER_OFF: 0 },
            setScreenSaver: function (st) { screenSaverStates.push(st); }
        },
        avplay: {
            open: function (u) { avCalls.push({ fn: 'open', url: u }); avState = 'IDLE'; },
            setDisplayRect: function (x, y, w, h) { avCalls.push({ fn: 'setDisplayRect', rect: [x, y, w, h] }); },
            setDisplayMethod: function (m) { avCalls.push({ fn: 'setDisplayMethod', mode: m }); },
            setStreamingProperty: function (prop, val) { avCalls.push({ fn: 'setStreamingProperty', prop: prop, val: val }); },
            setBufferingParam: function (p1, p2, p3) { avCalls.push({ fn: 'setBufferingParam', args: [p1, p2, p3] }); },
            setListener: function (l) { avListener = l; },
            prepareAsync: function (ok) { avState = 'READY'; if (ok) ok(); },
            play: function () { avState = 'PLAYING'; avCalls.push({ fn: 'play' }); },
            pause: function () { avState = 'PAUSED'; avCalls.push({ fn: 'pause' }); },
            stop: function () { avState = 'IDLE'; },
            close: function () { avState = 'NONE'; },
            suspend: function () { avState = 'SUSPENDED'; avCalls.push({ fn: 'suspend' }); },
            restore: function (u, t, b) { avState = 'PAUSED'; avCalls.push({ fn: 'restore', url: u, time: t, play: b }); },
            seekTo: function (ms) { avCalls.push({ fn: 'seekTo', ms: ms }); },
            setSpeed: function (sp) {
                if (Math.floor(sp) !== sp) throw new Error('InvalidValuesError: AVPlay requires integer speed');
                avCalls.push({ fn: 'setSpeed', speed: sp });
            },
            getDuration: function () { return 600000; },
            getState: function () { return avState; }
        }
    };

    delete require.cache[require.resolve('../js/storage.js')];
    delete require.cache[require.resolve('../js/remote.js')];
    delete require.cache[require.resolve('../js/player.js')];
    require('../js/storage.js');
    require('../js/remote.js');

    var lastResolverContexts = [];
    await global.TVStorage.init();
    global.TVResolver = {
        resolvePlayableTarget: function (rawUrl, ctx) {
            lastResolverContexts.push({ url: rawUrl, ctx: ctx || null });
            if (rawUrl.indexOf('hhkungfu://') === 0) {
                if (ctx && ctx.maxQuality === '720p') {
                    return Promise.resolve({ kind: 'video', url: 'https://cdn.hhk.example/resolved-720p.mp4', qualityTag: '720p' });
                }
                return Promise.resolve({ kind: 'video', url: 'https://cdn.hhk.example/resolved-stream.m3u8' });
            }
            return Promise.resolve({ kind: 'video', url: rawUrl });
        }
    };
    require('../js/player.js');

    global.TVRemote.init({});
    global.TVPlayer.init({});

    // TEST 1: Pressing UP from top-right content button lands on active tab (#nav-websites), NOT #nav-settings
    global.TVRemote.setFocus(btnCreateSite);
    document.dispatchEvent(makeEvent('keydown', { keyCode: 38, which: 38 }));
    assert.strictEqual(global.TVRemote.getCurrentFocus(), navWebsites, 'UP into #top-nav must target active nav tab');

    // TEST 2: Re-rendering Settings panel preserves focus on #set-seekstep by ID instead of jumping to #top-nav
    function renderMockSettings() {
        settingsPanel.innerHTML = '';
        ['set-autonext', 'set-autoresume', 'set-seekstep', 'set-engine'].forEach(function (id, idx) {
            settingsPanel.appendChild(createNode('BUTTON', {
                id: id,
                attrs: { 'data-focusable': 'true' },
                rect: { left: 60, top: 220 + idx * 70, right: 860, bottom: 276 + idx * 70, width: 800, height: 56 }
            }));
        });
    }
    renderMockSettings();
    global.TVRemote.setFocus(document.getElementById('set-seekstep'));
    // Simulate TVStorage subscriber wiping innerHTML and recreating settings buttons
    renderMockSettings();
    global.TVRemote.refreshFocus();
    assert.strictEqual(global.TVRemote.getCurrentFocus().id, 'set-seekstep', 'Focus must remain on recreated #set-seekstep after DOM re-render');

    // TEST 3: Deleting an item in a list restores focus to the nearest sibling index in the same container
    function renderMockHistory(ids) {
        historyList.innerHTML = '';
        ids.forEach(function (hid, idx) {
            historyList.appendChild(createNode('BUTTON', {
                id: '',
                attrs: { 'data-focusable': 'true', 'data-history-id': hid },
                rect: { left: 60, top: 240 + idx * 90, right: 860, bottom: 310 + idx * 90, width: 800, height: 70 }
            }));
        });
    }
    renderMockHistory(['h1', 'h2', 'h3']);
    var secondHistBtn = historyList.children[1];
    global.TVRemote.setFocus(secondHistBtn);
    // Delete 'h2' and re-render ['h1', 'h3']
    renderMockHistory(['h1', 'h3']);
    global.TVRemote.refreshFocus();
    assert.strictEqual(
        global.TVRemote.getCurrentFocus().getAttribute('data-history-id'),
        'h3',
        'Deleting middle item must keep focus at same slot index inside #history-list instead of jumping to #top-nav'
    );

    // TEST 4: Chained Modal pushScope preserves original opener & Tab key traps focus strictly inside Modal
    global.TVRemote.setFocus(btnCreateSite);
    modalCard.classList.remove('is-hidden');
    global.TVRemote.pushScope('modal', modalCard);
    global.TVRemote.setFocus(modalBtn1);

    // Tab cycles inside modalCard (modalBtn1 -> modalBtn2 -> modalBtn1), never escaping to background!
    document.dispatchEvent(makeEvent('keydown', { keyCode: 9, which: 9, shiftKey: false }));
    assert.strictEqual(global.TVRemote.getCurrentFocus(), modalBtn2, 'Tab must advance inside modal');
    document.dispatchEvent(makeEvent('keydown', { keyCode: 9, which: 9, shiftKey: false }));
    assert.strictEqual(global.TVRemote.getCurrentFocus(), modalBtn1, 'Tab must wrap inside modal without escaping');

    // Chain a second modal (re-pushing 'modal' while focus is inside modalCard)
    global.TVRemote.pushScope('modal', modalCard);
    modalCard.classList.add('is-hidden');
    global.TVRemote.popScope('modal');
    assert.strictEqual(global.TVRemote.getCurrentFocus(), btnCreateSite, 'Closing chained modal must restore focus to original opener before first modal');

    // TEST 5: Legacy Tizen 3.0 safeScrollBy fallback
    var legacyScrollBox = {
        scrollLeft: 0,
        scrollTop: 100,
        scrollBy: function (a) {
            if (typeof a === 'object') throw new TypeError('Tizen 3.0 requires 2 numeric arguments');
            this.scrollLeft += arguments[0];
            this.scrollTop += arguments[1];
        }
    };
    global.TVRemote.safeScrollBy(legacyScrollBox, 0, 250);
    assert.strictEqual(legacyScrollBox.scrollTop, 350, 'safeScrollBy must fall back cleanly to scrollBy(dx, dy) on Tizen 3.0');

    // TEST 5b: 1920x1080 Browser View D-Pad Geometry into wide #browser-insite-input (regression test for real Samsung TV)
    settingsPanel.innerHTML = '';
    historyList.innerHTML = '';
    var subbarRow = createNode('DIV', {
        id: 'mock-subbar',
        attrs: { 'data-focus-row': 'browser-shortcuts' },
        rect: { left: 0, top: 154, right: 1920, bottom: 204, width: 1920, height: 50 }
    });
    var chipLeft = createNode('BUTTON', {
        id: 'mock-chip-hhk',
        attrs: { 'data-focusable': 'true' },
        rect: { left: 44, top: 160, right: 180, bottom: 196, width: 136, height: 36 }
    });
    var chipRightHls = createNode('BUTTON', {
        id: 'mock-chip-hls',
        attrs: { 'data-focusable': 'true' },
        rect: { left: 1430, top: 160, right: 1650, bottom: 196, width: 220, height: 36 }
    });
    subbarRow.appendChild(chipLeft);
    subbarRow.appendChild(chipRightHls);

    var insiteRow = createNode('DIV', {
        id: 'mock-insite-bar',
        attrs: { 'data-focus-row': 'browser-insite-row' },
        rect: { left: 0, top: 208, right: 1920, bottom: 262, width: 1920, height: 54 }
    });
    var insiteInput = createNode('INPUT', {
        id: 'mock-browser-insite-input',
        attrs: { 'data-focusable': 'true', 'type': 'search' },
        rect: { left: 295, top: 214, right: 1645, bottom: 254, width: 1350, height: 40 }
    });
    var insiteClearBtn = createNode('BUTTON', {
        id: 'mock-btn-insite-clear',
        className: 'url-clear-btn insite-clear-btn',
        attrs: { 'data-focusable': 'true' },
        rect: { left: 1609, top: 219, right: 1639, bottom: 249, width: 30, height: 30 }
    });
    var insiteSubmitBtn = createNode('BUTTON', {
        id: 'mock-btn-insite-submit',
        attrs: { 'data-focusable': 'true' },
        rect: { left: 1657, top: 214, right: 1876, bottom: 254, width: 219, height: 40 }
    });
    insiteRow.appendChild(insiteInput);
    insiteRow.appendChild(insiteClearBtn);
    insiteRow.appendChild(insiteSubmitBtn);

    var portalCatsRow = createNode('DIV', {
        id: 'mock-portal-cats',
        attrs: { 'data-focus-row': 'portal-cats' },
        rect: { left: 0, top: 272, right: 1920, bottom: 322, width: 1920, height: 50 }
    });
    var catPhimMoi = createNode('BUTTON', {
        id: 'mock-cat-phim-moi',
        attrs: { 'data-focusable': 'true' },
        rect: { left: 44, top: 276, right: 225, bottom: 316, width: 181, height: 40 }
    });
    portalCatsRow.appendChild(catPhimMoi);

    viewWebsites.appendChild(subbarRow);
    viewWebsites.appendChild(insiteRow);
    viewWebsites.appendChild(portalCatsRow);

    // 5b-1: Pressing DOWN from far-left shortcut chip (hhkungfu.ee) MUST land on #browser-insite-input (never skip row!)
    global.TVRemote.setFocus(chipLeft);
    document.dispatchEvent(makeEvent('keydown', { keyCode: 40, which: 40 }));
    assert.strictEqual(global.TVRemote.getCurrentFocus(), insiteInput, 'DOWN from far-left shortcut chip must land on wide #browser-insite-input');

    // 5b-2: Pressing DOWN from right-side shortcut chip (Tìm Phim HLS) MUST land on #browser-insite-input (not tiny X clear button)
    global.TVRemote.setFocus(chipRightHls);
    document.dispatchEvent(makeEvent('keydown', { keyCode: 40, which: 40 }));
    assert.strictEqual(global.TVRemote.getCurrentFocus(), insiteInput, 'DOWN from right-side shortcut chip must land on #browser-insite-input instead of inline clear X');

    // 5b-3: Pressing UP from far-left category tab (Phim Mới Cập Nhật) MUST land on #browser-insite-input (never leap to subbar!)
    global.TVRemote.setFocus(catPhimMoi);
    document.dispatchEvent(makeEvent('keydown', { keyCode: 38, which: 38 }));
    assert.strictEqual(global.TVRemote.getCurrentFocus(), insiteInput, 'UP from Phim Mới Cập Nhật tab must land on #browser-insite-input');

    // 5b-4: Horizontal RIGHT from input -> clear X -> submit, and LEFT from clear X -> back onto input!
    document.dispatchEvent(makeEvent('keydown', { keyCode: 39, which: 39 }));
    assert.strictEqual(global.TVRemote.getCurrentFocus(), insiteClearBtn, 'RIGHT from input must reach inline clear X button');
    document.dispatchEvent(makeEvent('keydown', { keyCode: 37, which: 37 }));
    assert.strictEqual(global.TVRemote.getCurrentFocus(), insiteInput, 'LEFT from inline clear X button must return cleanly to parent wide input');

    // 5b-5: Synthetic scroll mouseover right after keydown MUST NOT hijack D-Pad focus!
    document.dispatchEvent(makeEvent('mouseover', { target: catPhimMoi, clientX: 100, clientY: 290 }));
    assert.strictEqual(global.TVRemote.getCurrentFocus(), insiteInput, 'Synthetic mouseover immediately after D-Pad keydown must be ignored');

    // Clean up mock browser bars before player tests
    viewWebsites.removeChild(subbarRow);
    viewWebsites.removeChild(insiteRow);
    viewWebsites.removeChild(portalCatsRow);

    // TEST 6: TVPlayer in default 'auto' mode prioritizes hardware AVPlay on Samsung TV, resolves hhkungfu:// URI, sets 4K 3840x2160 DisplayRect, handles suspend/restore, debounces rapid seek, and marks 100% on end
    var hhkMovie = global.TVStorage.saveMovie({
        title: 'Thôn Phệ 4K Test',
        episodes: [
            { id: 'ep_hhk_1', name: 'Tập 1', url: 'hhkungfu://play?post_id=836&ep=tap-1&sv=1&type=vip4kv2' }
        ]
    });
    global.TVStorage.updateSettings({ playerEngine: 'auto' }, true);

    global.TVPlayer.openMovie(hhkMovie.id, 0, 0);
    await new Promise(function (r) { setTimeout(r, 40); });

    var openCall = avCalls.find(function (c) { return c.fn === 'open'; });
    assert.ok(openCall, 'AVPlay open must be called');
    assert.strictEqual(
        openCall.url,
        'https://cdn.hhk.example/resolved-stream.m3u8',
        'AVPlay must receive resolved HTTPS stream URL, NEVER raw hhkungfu:// URI'
    );

    var rectCall = avCalls.find(function (c) { return c.fn === 'setDisplayRect'; });
    assert.deepStrictEqual(rectCall.rect, [0, 0, 3840, 2160], 'AVPlay DisplayRect must match 4K UHD extensive viewport 3840x2160');
    assert.ok(screenSaverStates.indexOf(0) !== -1, 'Screen saver must be turned OFF (0) during playback');

    // Simulate rapid Remote RIGHT key-hold (5 rapid repeats) while OSD hidden
    osdEl.classList.add('osd-hidden');
    for (var s = 0; s < 5; s++) {
        global.TVPlayer.handleRemoteKey('RIGHT', global.TVRemote.getCurrentFocus());
    }
    var immediateSeeks = avCalls.filter(function (c) { return c.fn === 'seekTo'; });
    assert.strictEqual(immediateSeeks.length, 1, 'First tap commits immediately while rapid key-hold repeats are debounced');
    await new Promise(function (r) { setTimeout(r, 250); });
    var afterDebounceSeeks = avCalls.filter(function (c) { return c.fn === 'seekTo'; });
    assert.strictEqual(afterDebounceSeeks.length, 2, 'Trailing debounced seek commits final accumulated target once');
    assert.strictEqual(afterDebounceSeeks[1].ms, 50000, '5 x 10s seek repeats must accumulate accurately to 50,000ms');

    // AVPlay integer speed guard
    document.getElementById('btn-player-speed').click();
    var speedCall = avCalls.find(function (c) { return c.fn === 'setSpeed'; });
    assert.strictEqual(speedCall.speed, 2, 'AVPlay speed toggle must jump directly to integer 2x without 1.25x InvalidValuesError');

    // INFO key toggles OSD
    assert.strictEqual(osdEl.classList.contains('osd-hidden'), false);
    global.TVPlayer.handleRemoteKey('INFO', null);
    assert.strictEqual(osdEl.classList.contains('osd-hidden'), true, 'INFO key hides visible OSD');
    global.TVPlayer.handleRemoteKey('INFO', null);
    assert.strictEqual(osdEl.classList.contains('osd-hidden'), false, 'INFO key shows hidden OSD');

    // Multitasking visibilitychange -> suspend & restore
    document.hidden = true;
    document.dispatchEvent(makeEvent('visibilitychange'));
    assert.ok(avCalls.some(function (c) { return c.fn === 'suspend'; }), 'Hiding app must call avplay.suspend()');

    document.hidden = false;
    document.dispatchEvent(makeEvent('visibilitychange'));
    var restoreCall = avCalls.find(function (c) { return c.fn === 'restore'; });
    assert.ok(restoreCall, 'Resuming app must call avplay.restore()');
    assert.strictEqual(restoreCall.url, 'https://cdn.hhk.example/resolved-stream.m3u8');

    // Stream completion marks episode at 100%
    if (avListener && avListener.onstreamcompleted) {
        avListener.onstreamcompleted();
    }
    var savedProg = global.TVStorage.getEpisodeProgress(hhkMovie.id, 'ep_hhk_1');
    assert.strictEqual(savedProg.percent, 100, 'Completed episode must be marked 100% so replay starts from beginning');

    // TEST 7: 1-Click 720p Wi-Fi Saver toggle in OSD (#btn-player-quality) switches live stream to 720p, preserves exact timestamp, applies AVPlay ADAPTIVE_INFO bitrate cap & anti-stutter buffer, and caps Hls.js levels <= 720p
    avCalls = [];
    lastResolverContexts = [];
    global.TVStorage.updateSettings({ videoQuality: 'auto', playerEngine: 'auto' }, true);
    global.TVPlayer.openMovie(hhkMovie.id, 0, 0);
    await new Promise(function (r) { setTimeout(r, 40); });

    // Simulate playing up to 08:45 (525,000 ms)
    if (avListener && avListener.oncurrentplaytime) {
        avListener.oncurrentplaytime(525000);
    }
    assert.strictEqual(document.getElementById('player-quality-label').textContent, 'Chất lượng: Auto');

    // 1 single click on #btn-player-quality must switch 'auto' -> '720p'
    avCalls = [];
    document.getElementById('btn-player-quality').click();
    await new Promise(function (r) { setTimeout(r, 40); });

    assert.strictEqual(global.TVStorage.getSettings().videoQuality, '720p', '1 click from Auto must immediately activate 720p Wi-Fi Saver');
    assert.strictEqual(document.getElementById('player-quality-label').textContent, 'Chất lượng: 720p (Wi-Fi yếu)');
    assert.strictEqual(document.getElementById('btn-player-quality').classList.contains('is-wifi-saver'), true, '720p mode must highlight quality pill with .is-wifi-saver');
    assert.ok(document.getElementById('player-stream-badge').textContent.indexOf('720p Mượt') !== -1, 'Stream badge must indicate 720p Mượt');

    var latestCtx = lastResolverContexts[lastResolverContexts.length - 1];
    assert.ok(latestCtx && latestCtx.ctx && latestCtx.ctx.maxQuality === '720p', 'Player must pass maxQuality=720p to TVResolver.resolvePlayableTarget');

    var open720Call = avCalls.find(function (c) { return c.fn === 'open'; });
    assert.strictEqual(open720Call.url, 'https://cdn.hhk.example/resolved-720p.mp4', 'Player must switch live to resolved 720p stream');

    var adaptiveCall = avCalls.find(function (c) { return c.fn === 'setStreamingProperty' && c.prop === 'ADAPTIVE_INFO'; });
    assert.ok(adaptiveCall && adaptiveCall.val.indexOf('BITRATES=0~2500000') !== -1, 'AVPlay must cap adaptive bitrate to ~2.5 Mbps in 720p mode');

    var bufferCalls = avCalls.filter(function (c) { return c.fn === 'setBufferingParam'; });
    assert.strictEqual(bufferCalls.length, 2, 'AVPlay must configure anti-stutter play & resume buffer seconds in 720p mode');

    var resumeAfterQualitySwitch = avCalls.find(function (c) { return c.fn === 'seekTo'; });
    assert.ok(resumeAfterQualitySwitch && resumeAfterQualitySwitch.ms === 525000, 'Switching quality live must seek straight back to 525,000ms (08:45)');

    // Also verify Web HLS engine 720p level capping & anti-stutter buffer config
    var capturedHlsConfig = null;
    var capturedHlsInst = null;
    global.Hls = function (cfg) {
        capturedHlsConfig = cfg;
        this.levels = [
            { height: 480, bitrate: 900000 },
            { height: 720, bitrate: 1800000 },
            { height: 1080, bitrate: 4200000 },
            { height: 2160, bitrate: 9500000 }
        ];
        this.currentLevel = 3;
        this.autoLevelCapping = -1;
        this.nextLevel = -1;
        this._handlers = {};
        capturedHlsInst = this;
    };
    global.Hls.isSupported = function () { return true; };
    global.Hls.Events = { MANIFEST_PARSED: 'hlsManifestParsed', ERROR: 'hlsError' };
    global.Hls.ErrorTypes = { MEDIA_ERROR: 'mediaError', NETWORK_ERROR: 'networkError' };
    global.Hls.prototype.loadSource = function () {};
    global.Hls.prototype.attachMedia = function () {};
    global.Hls.prototype.destroy = function () {};
    global.Hls.prototype.on = function (ev, fn) { this._handlers[ev] = fn; };

    global.TVStorage.updateSettings({ playerEngine: 'web', videoQuality: '720p' }, true);
    global.TVPlayer.openDirectUrl('https://cdn.example.com/multi-variant.m3u8', 'Test HLS 720p Cap');
    await new Promise(function (r) { setTimeout(r, 40); });

    assert.ok(capturedHlsConfig, 'Hls.js must be instantiated in Web HLS mode');
    assert.strictEqual(capturedHlsConfig.enableWorker, false, 'enableWorker must stay false on Tizen file://');
    assert.strictEqual(capturedHlsConfig.maxBufferLength, 45, '720p Wi-Fi Saver must expand HLS buffer to 45s');
    assert.strictEqual(capturedHlsConfig.startLevel, 0, '720p Wi-Fi Saver must start at lowest chunk for instant startup');
    assert.strictEqual(capturedHlsConfig.capLevelToPlayerSize, true, 'Hls.js must cap level to player size');
    assert.strictEqual(capturedHlsConfig.backBufferLength, 10, 'Hls.js must keep compact backBufferLength to save TV RAM');
    assert.ok(capturedHlsConfig.maxBufferSize > 0 && capturedHlsConfig.maxBufferHole === 0.5, 'Hls.js must set maxBufferSize and maxBufferHole');
    assert.strictEqual(document.documentElement.classList.contains('player-open'), true, 'html.player-open must be active in Web HLS mode');

    // Fire MANIFEST_PARSED and confirm autoLevelCapping locks onto level 1 (720p) and never allows 1080p/2160p!
    capturedHlsInst._handlers.hlsManifestParsed();
    assert.strictEqual(capturedHlsInst.autoLevelCapping, 1, 'Hls.js autoLevelCapping must lock to index 1 (720p) and block 1080p/4K');
    assert.strictEqual(capturedHlsInst.nextLevel, 1, 'Hls.js must downgrade active level from 4K (3) to 720p (1)');

    global.TVPlayer.close();
    assert.strictEqual(document.documentElement.classList.contains('player-open'), false, 'html.player-open must clear on TVPlayer.close()');

    // TEST 8: Anti-stutter AVPlay defaults (10-12s buffer, USER_AGENT, no CUSTOM_HEADER, no setDisplayMethod before open) & Embed OSD-hidden sync guard
    avCalls = [];
    var origResolve = global.TVResolver.resolvePlayableTarget;
    global.TVResolver.resolvePlayableTarget = function () {
        return Promise.resolve({
            kind: 'video',
            url: 'https://cdn.example.com/ref-stream.m3u8',
            referer: 'https://v2.streamvsmov.com/'
        });
    };
    global.TVStorage.updateSettings({ videoQuality: 'auto', playerEngine: 'auto' }, true);
    global.TVPlayer.openDirectUrl('https://cdn.example.com/ref-stream.m3u8', 'Test Auto AVPlay Buffer & UserAgent');
    await new Promise(function (r) { setTimeout(r, 40); });

    assert.strictEqual(document.documentElement.classList.contains('player-open'), true, 'html.player-open must be active in AVPlay mode');
    var openIdx = avCalls.findIndex(function (c) { return c.fn === 'open'; });
    var firstMethodIdx = avCalls.findIndex(function (c) { return c.fn === 'setDisplayMethod'; });
    assert.ok(openIdx !== -1 && firstMethodIdx > openIdx, 'setDisplayMethod must NEVER be called before avplay.open()');
    var customHdrCall = avCalls.find(function (c) { return c.fn === 'setStreamingProperty' && c.prop === 'CUSTOM_HEADER'; });
    assert.strictEqual(customHdrCall, undefined, 'AVPlay must NEVER pass invalid CUSTOM_HEADER property');
    var uaCall = avCalls.find(function (c) { return c.fn === 'setStreamingProperty' && c.prop === 'USER_AGENT'; });
    assert.ok(uaCall && uaCall.val.indexOf('Tizen') !== -1, 'AVPlay must set valid USER_AGENT streaming property');
    var autoAdaptCall = avCalls.find(function (c) { return c.fn === 'setStreamingProperty' && c.prop === 'ADAPTIVE_INFO'; });
    assert.ok(autoAdaptCall && autoAdaptCall.val.indexOf('STARTBITRATE=LOWEST') !== -1, 'AVPlay auto mode must start at the lowest adaptive bitrate to reduce initial buffering');
    var autoBufCalls = avCalls.filter(function (c) { return c.fn === 'setBufferingParam'; });
    assert.strictEqual(autoBufCalls.length, 2, 'AVPlay auto mode must configure anti-stutter buffering params');
    assert.ok(autoBufCalls[0].args[2] >= 8 && autoBufCalls[1].args[2] >= 8, 'AVPlay anti-stutter buffer must be >= 8 seconds');

    // AVPlay prolonged buffering must trigger one bounded reconnect, then stop cleanly if the retry also stalls.
    var originalSetTimeout = global.setTimeout;
    var watchdogCallbacks = [];
    global.setTimeout = function (fn, delay) {
        if (delay === 20000) {
            watchdogCallbacks.push(fn);
            return 1;
        }
        return originalSetTimeout(fn, delay);
    };
    try {
        avListener.onbufferingstart();
        assert.strictEqual(spinnerEl.classList.contains('is-hidden'), false, 'AVPlay buffering must show the spinner');
        assert.strictEqual(watchdogCallbacks.length, 1, 'AVPlay buffering must arm exactly one watchdog');
        watchdogCallbacks.shift()();
        assert.strictEqual(avCalls.filter(function (c) { return c.fn === 'open'; }).length, 2, 'First prolonged AVPlay buffer must reconnect the stream once');

        avListener.onbufferingstart();
        assert.strictEqual(watchdogCallbacks.length, 1, 'Reconnected AVPlay session must arm a fresh watchdog');
        watchdogCallbacks.shift()();
        assert.strictEqual(avState, 'NONE', 'A second prolonged buffer must stop and close AVPlay instead of downloading indefinitely');
        assert.strictEqual(errorBoxEl.classList.contains('is-hidden'), false, 'A failed reconnect must show an actionable stream error');
    } finally {
        global.setTimeout = originalSetTimeout;
    }
    global.TVPlayer.close();

    // Embed mode: tv-embed-time while OSD is hidden and paused state unchanged must NOT thrash syncControlsUI
    global.TVResolver.resolvePlayableTarget = function () {
        return Promise.resolve({ kind: 'embed', url: 'https://embed.example/v/1', rawEmbedUrl: 'https://embed.example/v/1' });
    };
    global.TVPlayer.openDirectUrl('embed://https://embed.example/v/1', 'Test Embed Sync Guard');
    await new Promise(function (r) { setTimeout(r, 40); });
    osdEl.classList.add('osd-hidden');
    var badgeEl = document.getElementById('player-stream-badge');
    badgeEl.textContent = 'SENTINEL_UNTOUCHED';
    winEvents.dispatchEvent(makeEvent('message', {
        data: { type: 'tv-embed-time', currentTime: 42, duration: 300, paused: false }
    }));
    assert.strictEqual(badgeEl.textContent, 'SENTINEL_UNTOUCHED', 'tv-embed-time must not call syncControlsUI when OSD is hidden and pause state unchanged');

    global.TVResolver.resolvePlayableTarget = origResolve;
    global.TVStorage.updateSettings({ videoQuality: 'auto', playerEngine: 'auto' }, true);
    delete global.Hls;
    global.TVPlayer.close();
}

(async function main() {
    console.log('Running Remote Focus Navigation & Samsung AVPlay Player Tests...');
    await runRemoteAndPlayerTests();
    console.log('  [PASS] Active-tab upward nav, post-render ID/index focus preservation, modal Tab trap & chained restore');
    console.log('  [PASS] 4K AVPlay DisplayRect, resolved stream fallback, debounced fast-seek, suspend/restore & 100% completion');
    console.log('ALL REMOTE & PLAYER TESTS PASSED!');
})().catch(function (err) {
    console.error('REMOTE/PLAYER TEST FAILED:', err);
    process.exit(1);
});
