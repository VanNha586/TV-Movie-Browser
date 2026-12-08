'use strict';

var assert = require('assert');

/* ==========================================================================
   Minimal DOM & Input Event Harness for Testing TVRemote, TVResolver, TVStorage
   ========================================================================== */
function createMockClassList() {
    var set = {};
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

function createMockEventTarget() {
    var listeners = {};
    return {
        addEventListener: function (type, fn) {
            if (!listeners[type]) listeners[type] = [];
            listeners[type].push(fn);
        },
        dispatchEvent: function (ev) {
            var list = listeners[ev.type] || [];
            for (var i = 0; i < list.length; i++) {
                list[i].call(this, ev);
            }
            return !ev.defaultPrevented;
        }
    };
}

function createMockEvent(type, extra) {
    var ev = Object.assign({
        type: type,
        defaultPrevented: false,
        propagationStopped: false,
        preventDefault: function () { this.defaultPrevented = true; },
        stopPropagation: function () { this.propagationStopped = true; }
    }, extra || {});
    return ev;
}

function createMockInput(initialValue, type) {
    var base = createMockEventTarget();
    var attrs = {
        'data-focusable': 'true',
        type: type || 'search'
    };
    var el = Object.assign(base, {
        tagName: 'INPUT',
        id: 'browser-url-input',
        value: initialValue || '',
        disabled: false,
        offsetParent: {},
        selectionStart: 0,
        selectionEnd: 0,
        selectCallCount: 0,
        classList: createMockClassList(),
        getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
        setAttribute: function (k, v) { attrs[k] = String(v); },
        removeAttribute: function (k) { delete attrs[k]; },
        getBoundingClientRect: function () { return { left: 100, top: 20, right: 700, bottom: 66, width: 600, height: 46 }; },
        closest: function () { return null; },
        scrollIntoView: function () {},
        focus: function () {
            global.document.activeElement = el;
            // Browser default on focus before select() places caret at 0 or end
            el.selectionStart = el.value.length;
            el.selectionEnd = el.value.length;
            el.dispatchEvent(createMockEvent('focus', { target: el }));
        },
        blur: function () {
            if (global.document.activeElement === el) {
                global.document.activeElement = global.document.body;
            }
            el.dispatchEvent(createMockEvent('blur', { target: el }));
        },
        select: function () {
            el.selectCallCount++;
            el.selectionStart = 0;
            el.selectionEnd = el.value.length;
        },
        setSelectionRange: function (start, end) {
            el.selectionStart = start;
            el.selectionEnd = end;
        }
    });
    return el;
}

function setupMockEnvironment(inputs) {
    var docTarget = createMockEventTarget();
    var body = {
        contains: function (node) { return inputs.indexOf(node) !== -1 || node === body; },
        querySelectorAll: function () { return inputs; },
        querySelector: function () { return inputs[0] || null; }
    };

    global.CustomEvent = function (type, opts) {
        return createMockEvent(type, opts || {});
    };

    global.document = Object.assign(docTarget, {
        body: body,
        activeElement: body
    });

    global.getComputedStyle = function () {
        return { position: 'static', display: 'block', visibility: 'visible', opacity: '1' };
    };

    var storageBacking = {};
    global.window = global;
    global.window.getComputedStyle = global.getComputedStyle;
    global.window.localStorage = {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(storageBacking, k) ? storageBacking[k] : null; },
        setItem: function (k, v) { storageBacking[k] = String(v); }
    };
}

/* ==========================================================================
   Execute Test Cases
   ========================================================================== */
var passed = 0;
function test(name, fn) {
    fn();
    passed++;
    console.log('  [PASS] ' + name);
}

console.log('Running TV-Movie-Browser Automated Tests...');

var urlInput = createMockInput('https://www.vn2e.my/xem/phim-pho-son-hai-tap-21-thuyet-minh-4438', 'search');
setupMockEnvironment([urlInput]);

require('../js/storage.js');
require('../js/resolver.js');
require('../js/remote.js');

window.TVRemote.init({});
window.TVRemote.bindSelectAllOnPointerAndFocus(urlInput);

test('1. selectAllInputText highlights 100% of URL from index 0 to length', function () {
    urlInput.selectionStart = 10;
    urlInput.selectionEnd = 10;
    var ok = window.TVRemote.selectAllInputText(urlInput);
    assert.strictEqual(ok, true);
    assert.strictEqual(urlInput.selectionStart, 0);
    assert.strictEqual(urlInput.selectionEnd, urlInput.value.length);
});

test('2. selectAllInputText safely returns false on empty input', function () {
    var emptyInput = createMockInput('', 'search');
    var ok = window.TVRemote.selectAllInputText(emptyInput);
    assert.strictEqual(ok, false);
    assert.strictEqual(emptyInput.selectionStart, 0);
    assert.strictEqual(emptyInput.selectionEnd, 0);
});

test('3. Touching/clicking unfocused URL bar selects all and prevents mouseup from collapsing selection', function () {
    global.document.activeElement = global.document.body;
    urlInput.value = 'https://tv360.vn/phim-bo';
    urlInput.selectionStart = 5;
    urlInput.selectionEnd = 5;

    // Step 1: pointer touches unfocused URL bar
    urlInput.dispatchEvent(createMockEvent('mousedown', { target: urlInput }));
    // Step 2: browser focuses input
    urlInput.focus();
    // Step 3: mouseup fires (normally collapses selection unless prevented)
    var mouseUpEv = createMockEvent('mouseup', { target: urlInput });
    urlInput.dispatchEvent(mouseUpEv);

    assert.strictEqual(mouseUpEv.defaultPrevented, true, 'First mouseup after focus must preventDefault to keep full highlight');
    assert.strictEqual(urlInput.selectionStart, 0);
    assert.strictEqual(urlInput.selectionEnd, urlInput.value.length);
});

test('4. Clicking a second time inside an ALREADY-focused URL bar allows normal cursor placement', function () {
    // urlInput is already document.activeElement from test 3
    assert.strictEqual(global.document.activeElement, urlInput);

    urlInput.dispatchEvent(createMockEvent('mousedown', { target: urlInput }));
    var secondMouseUp = createMockEvent('mouseup', { target: urlInput });
    urlInput.dispatchEvent(secondMouseUp);

    assert.strictEqual(secondMouseUp.defaultPrevented, false, 'Second click when already focused should allow normal caret placement');
});

test('5. Touchstart on unfocused URL bar also preserves full URL selection on mouseup', function () {
    urlInput.blur();
    urlInput.value = 'https://fptplay.vn/xem-video';

    urlInput.dispatchEvent(createMockEvent('touchstart', { target: urlInput }));
    urlInput.focus();
    var mouseUpEv = createMockEvent('mouseup', { target: urlInput });
    urlInput.dispatchEvent(mouseUpEv);

    assert.strictEqual(mouseUpEv.defaultPrevented, true);
    assert.strictEqual(urlInput.selectionStart, 0);
    assert.strictEqual(urlInput.selectionEnd, urlInput.value.length);
});

test('6. Pressing OK (keyCode 13) on Samsung TV Remote highlights entire URL instead of caret at end', function () {
    urlInput.blur();
    urlInput.value = 'https://www.vn2e.my/xem/phim-pho-son-hai-tap-21-thuyet-minh-4438';
    window.TVRemote.setFocus(urlInput);

    // Press OK on remote to start editing URL bar
    var okEvent = createMockEvent('keydown', { keyCode: 13, which: 13, target: urlInput });
    global.document.dispatchEvent(okEvent);

    assert.strictEqual(urlInput.classList.contains('tv-editing'), true);
    assert.strictEqual(urlInput.selectionStart, 0, 'Selection must start at 0');
    assert.strictEqual(urlInput.selectionEnd, urlInput.value.length, 'Selection must cover full URL length');
});

test('7. Pressing Samsung IME Done/Xong (keyCode 65376) exits editing and fires tv-input-submit', function () {
    var submittedCount = 0;
    urlInput.addEventListener('tv-input-submit', function () {
        submittedCount++;
    });

    var imeDoneEvent = createMockEvent('keydown', { keyCode: 65376, which: 65376, target: urlInput });
    global.document.dispatchEvent(imeDoneEvent);

    assert.strictEqual(submittedCount, 1);
    assert.strictEqual(urlInput.classList.contains('tv-editing'), false);
});

test('8. TVResolver.parseMovieIntent & TVStorage.normalizeUrl regression checks', function () {
    var parsed = window.TVResolver.parseMovieIntent('https://www.vn2e.my/xem/phim-pho-son-hai-tap-21-thuyet-minh-4438');
    assert.strictEqual(parsed.isUrl, true);
    assert.strictEqual(parsed.keyword, 'pho son hai');
    assert.strictEqual(parsed.episodeNumber, 21);
    assert.strictEqual(parsed.preferAudio, 'thuyet-minh');

    assert.strictEqual(window.TVStorage.normalizeUrl('portal://phim-moi'), 'portal://phim-moi');
    assert.strictEqual(window.TVStorage.normalizeUrl('tv360.vn'), 'https://tv360.vn');
});

console.log('All ' + passed + ' tests passed successfully!');
