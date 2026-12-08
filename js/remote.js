(function (window) {
    'use strict';

    var SAMSUNG_KEYS = [
        'MediaPlayPause',
        'MediaPlay',
        'MediaPause',
        'MediaStop',
        'MediaFastForward',
        'MediaRewind',
        'MediaTrackPrevious',
        'MediaTrackNext',
        'ColorF0Red',
        'ColorF1Green',
        'ColorF2Yellow',
        'ColorF3Blue',
        'Info',
        'ChannelUp',
        'ChannelDown'
    ];

    var currentEl = null;
    var isEditingInput = false;
    var scopeStack = [];
    var actionHandlers = {};
    var lastFocusByZone = {};

    function registerSamsungHardwareKeys() {
        try {
            if (window.tizen && window.tizen.tvinputdevice) {
                for (var i = 0; i < SAMSUNG_KEYS.length; i++) {
                    try {
                        window.tizen.tvinputdevice.registerKey(SAMSUNG_KEYS[i]);
                    } catch (err) {
                        // Some models do not expose every optional key
                    }
                }
            }
        } catch (e) {
            console.log('[TVRemote] Running outside Tizen TV device.');
        }
    }

    function isTextEntryElement(el) {
        if (!el || !el.tagName) return false;
        var tag = el.tagName.toUpperCase();
        if (tag === 'TEXTAREA') return true;
        if (tag === 'SELECT') return true;
        if (tag === 'INPUT') {
            var type = (el.getAttribute('type') || 'text').toLowerCase();
            return ['text', 'url', 'search', 'number', 'password', 'email'].indexOf(type) !== -1;
        }
        return false;
    }

    function isVisible(el) {
        if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
        if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return false;
        var style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
            return false;
        }
        var rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    function getActiveScopeRoot() {
        for (var i = scopeStack.length - 1; i >= 0; i--) {
            var root = scopeStack[i].root;
            if (root && document.body.contains(root) && isVisible(root)) {
                return root;
            }
        }
        return document.body;
    }

    function getFocusableElements(root) {
        var scope = root || getActiveScopeRoot();
        var nodes = scope.querySelectorAll('[data-focusable="true"]');
        var list = [];
        for (var i = 0; i < nodes.length; i++) {
            if (isVisible(nodes[i])) {
                list.push(nodes[i]);
            }
        }
        return list;
    }

    function ensureVisibleInScrollParents(el) {
        if (!el) return;
        // Horizontal rail smooth centering
        var hRail = el.closest('.tv-rail-track');
        if (hRail) {
            var elRect = el.getBoundingClientRect();
            var railRect = hRail.getBoundingClientRect();
            if (elRect.left < railRect.left + 40) {
                hRail.scrollLeft -= (railRect.left + 48 - elRect.left);
            } else if (elRect.right > railRect.right - 40) {
                hRail.scrollLeft += (elRect.right - (railRect.right - 48));
            }
        }

        // Vertical scroll container clearance (keep away from sticky top header)
        var vScroll = el.closest('.tv-scroll-area');
        if (vScroll) {
            var rect = el.getBoundingClientRect();
            var cRect = vScroll.getBoundingClientRect();
            var topPad = 36;
            var botPad = 56;
            if (rect.top < cRect.top + topPad) {
                vScroll.scrollTop -= (cRect.top + topPad - rect.top);
            } else if (rect.bottom > cRect.bottom - botPad) {
                vScroll.scrollTop += (rect.bottom - (cRect.bottom - botPad));
            }
        } else {
            try {
                el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            } catch (e) {
                el.scrollIntoView(false);
            }
        }
    }

    function setFocus(el, options) {
        if (!el || !isVisible(el)) return false;
        options = options || {};

        if (currentEl && currentEl !== el) {
            currentEl.classList.remove('tv-focused');
            currentEl.classList.remove('tv-editing');
        }

        if (isEditingInput && currentEl !== el) {
            isEditingInput = false;
            if (document.activeElement && isTextEntryElement(document.activeElement)) {
                document.activeElement.blur();
            }
        }

        currentEl = el;
        currentEl.classList.add('tv-focused');

        var zone = currentEl.getAttribute('data-zone');
        if (zone) {
            lastFocusByZone[zone] = currentEl;
        }

        if (!options.skipScroll) {
            ensureVisibleInScrollParents(currentEl);
        }

        if (!isTextEntryElement(currentEl)) {
            try {
                currentEl.focus({ preventScroll: true });
            } catch (e) {
                try { currentEl.focus(); } catch (err) {}
            }
        }

        return true;
    }

    function findDirectionalCandidate(fromEl, direction) {
        var root = getActiveScopeRoot();
        var explicitSelector = fromEl.getAttribute('data-focus-' + direction);
        if (explicitSelector) {
            if (explicitSelector === 'none') return null;
            var explicitTarget = root.querySelector(explicitSelector) || document.querySelector(explicitSelector);
            if (explicitTarget && isVisible(explicitTarget)) {
                return explicitTarget;
            }
        }

        // Special zone jump: pressing UP from topmost row in main view jumps cleanly to active nav item
        if (direction === 'up' && root === document.body) {
            var inNav = fromEl.closest('#top-nav');
            if (inNav) return null;
        }

        var candidates = getFocusableElements(root);
        if (candidates.length === 0) return null;

        var fromRect = fromEl.getBoundingClientRect();
        var fx = fromRect.left + fromRect.width / 2;
        var fy = fromRect.top + fromRect.height / 2;
        var fromRow = fromEl.closest('[data-focus-row]');

        var best = null;
        var bestScore = Infinity;

        for (var i = 0; i < candidates.length; i++) {
            var cand = candidates[i];
            if (cand === fromEl) continue;

            var r = cand.getBoundingClientRect();
            var cx = r.left + r.width / 2;
            var cy = r.top + r.height / 2;
            var dx = cx - fx;
            var dy = cy - fy;

            var isValid = false;
            var primaryDist = 0;
            var crossDist = 0;

            if (direction === 'right') {
                // Prefer items within same horizontal row first
                isValid = (r.left >= fromRect.left + 8) && (dx > 4);
                primaryDist = Math.max(0, r.left - fromRect.right);
                crossDist = Math.abs(dy);
            } else if (direction === 'left') {
                isValid = (r.right <= fromRect.right - 8) && (dx < -4);
                primaryDist = Math.max(0, fromRect.left - r.right);
                crossDist = Math.abs(dy);
            } else if (direction === 'down') {
                isValid = (r.top >= fromRect.top + 10) && (dy > 8);
                primaryDist = Math.max(0, r.top - fromRect.bottom);
                crossDist = Math.abs(dx);
            } else if (direction === 'up') {
                isValid = (r.bottom <= fromRect.bottom - 10) && (dy < -8);
                primaryDist = Math.max(0, fromRect.top - r.bottom);
                crossDist = Math.abs(dx);
            }

            if (!isValid) continue;

            var sameRow = fromRow && cand.closest('[data-focus-row]') === fromRow;
            var score;

            if (direction === 'left' || direction === 'right') {
                // Keep horizontal D-pad strictly inside the same visual band when possible
                var verticalOverlap = Math.min(fromRect.bottom, r.bottom) - Math.max(fromRect.top, r.top);
                if (sameRow || verticalOverlap > 8) {
                    score = primaryDist + crossDist * 1.5 - (sameRow ? 500 : 0);
                } else {
                    score = 10000 + primaryDist + crossDist * 4;
                }
            } else {
                if (sameRow && (direction === 'up' || direction === 'down')) {
                    // Within a multi-row grid, allow vertical travel; within a 1D horizontal rail, skip same rail
                    if (fromRow.classList.contains('tv-rail-track')) {
                        continue;
                    }
                }
                score = primaryDist * 2.4 + crossDist * 0.85;
                // Bonus if moving up into active nav button
                if (direction === 'up' && cand.classList.contains('is-active') && cand.closest('#top-nav')) {
                    score -= 220;
                }
            }

            if (score < bestScore) {
                bestScore = score;
                best = cand;
            }
        }

        return best;
    }

    function moveFocus(direction) {
        var root = getActiveScopeRoot();
        if (!currentEl || !root.contains(currentEl) || !isVisible(currentEl)) {
            return focusFirstInScope(root);
        }
        var next = findDirectionalCandidate(currentEl, direction);
        if (next) {
            return setFocus(next);
        }
        return false;
    }

    function focusFirstInScope(root) {
        var scope = root || getActiveScopeRoot();
        var preferred = scope.querySelector('[data-autofocus="true"][data-focusable="true"]');
        if (preferred && isVisible(preferred)) {
            return setFocus(preferred);
        }
        var activeItem = scope.querySelector('.is-selected[data-focusable="true"], .is-active[data-focusable="true"]');
        if (activeItem && isVisible(activeItem)) {
            return setFocus(activeItem);
        }
        var list = getFocusableElements(scope);
        if (list.length > 0) {
            return setFocus(list[0]);
        }
        return false;
    }

    function selectAllInputText(el) {
        if (!el || typeof el.value !== 'string' || el.value.length === 0) return false;
        var len = el.value.length;
        var selected = false;
        if (typeof el.select === 'function') {
            try {
                el.select();
                selected = true;
            } catch (e) {}
        }
        if (typeof el.setSelectionRange === 'function') {
            try {
                el.setSelectionRange(0, len);
                selected = true;
            } catch (e) {}
        }
        return selected;
    }

    function bindSelectAllOnPointerAndFocus(el) {
        if (!el || el._tvSelectAllBound) return;
        el._tvSelectAllBound = true;
        var shouldSelectOnMouseUp = false;

        function onPointerStart() {
            if (document.activeElement !== el) {
                shouldSelectOnMouseUp = true;
            }
        }

        el.addEventListener('mousedown', onPointerStart);
        el.addEventListener('touchstart', onPointerStart, { passive: true });

        el.addEventListener('focus', function () {
            selectAllInputText(el);
            setTimeout(function () {
                selectAllInputText(el);
            }, 0);
        });

        el.addEventListener('mouseup', function (e) {
            if (shouldSelectOnMouseUp) {
                shouldSelectOnMouseUp = false;
                if (el.value && el.value.length > 0) {
                    e.preventDefault();
                    selectAllInputText(el);
                }
            }
        });
    }

    function activateCurrent() {
        if (!currentEl || !isVisible(currentEl)) {
            focusFirstInScope();
            return;
        }
        if (isTextEntryElement(currentEl)) {
            isEditingInput = true;
            currentEl.classList.add('tv-editing');
            try {
                var customInit = new CustomEvent('tv-input-edit-start', { bubbles: true });
                currentEl.dispatchEvent(customInit);
            } catch (e) {}
            currentEl.focus();
            if (currentEl.tagName.toUpperCase() === 'INPUT' && currentEl.getAttribute('data-select-on-focus') !== 'false') {
                selectAllInputText(currentEl);
                setTimeout(function () {
                    selectAllInputText(currentEl);
                }, 0);
            }
            return;
        }
        currentEl.click();
    }

    function exitInputEditing() {
        if (!isEditingInput) return false;
        isEditingInput = false;
        if (currentEl) {
            currentEl.classList.remove('tv-editing');
        }
        if (document.activeElement && isTextEntryElement(document.activeElement)) {
            document.activeElement.blur();
        }
        return true;
    }

    function normalizeKeyEvent(e) {
        var code = e.keyCode || e.which;
        switch (code) {
            case 37: return 'LEFT';
            case 38: return 'UP';
            case 39: return 'RIGHT';
            case 40: return 'DOWN';
            case 13: return 'OK';
            case 65376: return 'IME_DONE';
            case 65385: return 'IME_CANCEL';
            case 10009:
            case 27:
                return 'BACK';
            case 8:
                return isEditingInput ? null : 'BACK';
            case 10252:
                return 'PLAY_PAUSE';
            case 32:
                return isEditingInput ? null : 'PLAY_PAUSE';
            case 415: return 'PLAY';
            case 19: return 'PAUSE';
            case 413: return 'STOP';
            case 417:
            case 228:
                return 'FF';
            case 412:
            case 227:
                return 'RW';
            case 10233:
            case 34:
            case 427:
                return 'NEXT';
            case 10232:
            case 33:
            case 428:
                return 'PREV';
            case 403: return 'RED';
            case 46: return isEditingInput ? null : 'DELETE';
            case 404: return 'GREEN';
            case 405: return 'YELLOW';
            case 406: return 'BLUE';
            case 457: return 'INFO';
            default:
                return null;
        }
    }

    function handleKeyDown(e) {
        var action = normalizeKeyEvent(e);

        // Inside text input editing mode on Samsung On-Screen Keyboard
        if (isEditingInput && currentEl && isTextEntryElement(currentEl)) {
            var isTextarea = currentEl.tagName.toUpperCase() === 'TEXTAREA';
            if (action === 'BACK' || action === 'IME_CANCEL') {
                e.preventDefault();
                currentEl.setAttribute('data-ime-cancelled', '1');
                exitInputEditing();
                return;
            }
            if (!isTextarea && (action === 'OK' || action === 'IME_DONE')) {
                e.preventDefault();
                var targetInput = currentEl;
                exitInputEditing();
                try {
                    targetInput.dispatchEvent(new CustomEvent('tv-input-submit', { bubbles: true }));
                } catch (err) {}
                return;
            }
            if (!isTextarea && (action === 'UP' || action === 'DOWN')) {
                e.preventDefault();
                exitInputEditing();
                if (action === 'UP') moveFocus('up');
                if (action === 'DOWN') moveFocus('down');
                return;
            }
            return;
        }

        if (!action) return;

        // Custom interceptor (e.g. Fullscreen Video Player Mode or Browser Mode)
        if (typeof actionHandlers.intercept === 'function') {
            var handled = actionHandlers.intercept(action, e, currentEl);
            if (handled === true) {
                e.preventDefault();
                e.stopPropagation();
                return;
            }
        }

        if (action === 'LEFT') {
            e.preventDefault();
            moveFocus('left');
        } else if (action === 'RIGHT') {
            e.preventDefault();
            moveFocus('right');
        } else if (action === 'UP') {
            e.preventDefault();
            moveFocus('up');
        } else if (action === 'DOWN') {
            e.preventDefault();
            moveFocus('down');
        } else if (action === 'OK') {
            e.preventDefault();
            activateCurrent();
        } else if (action === 'BACK') {
            e.preventDefault();
            if (typeof actionHandlers.onBack === 'function') {
                actionHandlers.onBack();
            }
        } else if (typeof actionHandlers.onMediaKey === 'function') {
            var used = actionHandlers.onMediaKey(action, e);
            if (used) e.preventDefault();
        }
    }

    var TVRemote = {
        init: function (handlers) {
            actionHandlers = handlers || {};
            registerSamsungHardwareKeys();

            document.addEventListener('keydown', handleKeyDown, true);

            // Pointer / Mouse / Samsung Magic Cursor sync
            document.addEventListener('mouseover', function (e) {
                if (isEditingInput) return;
                var target = e.target && e.target.closest ? e.target.closest('[data-focusable="true"]') : null;
                if (target && getActiveScopeRoot().contains(target)) {
                    setFocus(target, { skipScroll: true });
                }
            });

            document.addEventListener('focusin', function (e) {
                var target = e.target;
                if (isTextEntryElement(target)) {
                    currentEl = target;
                    currentEl.classList.add('tv-focused');
                    currentEl.classList.add('tv-editing');
                    isEditingInput = true;
                }
            });

            document.addEventListener('focusout', function (e) {
                if (isTextEntryElement(e.target)) {
                    e.target.classList.remove('tv-editing');
                    isEditingInput = false;
                }
            });
        },

        setFocus: setFocus,
        focusFirst: focusFirstInScope,
        getCurrentFocus: function () { return currentEl; },
        selectAllInputText: selectAllInputText,
        bindSelectAllOnPointerAndFocus: bindSelectAllOnPointerAndFocus,

        pushScope: function (id, rootEl) {
            scopeStack = scopeStack.filter(function (s) { return s.id !== id; });
            scopeStack.push({
                id: id,
                root: rootEl,
                restoreEl: currentEl
            });
            setTimeout(function () {
                focusFirstInScope(rootEl);
            }, 20);
        },

        popScope: function (id) {
            var popped = null;
            for (var i = scopeStack.length - 1; i >= 0; i--) {
                if (!id || scopeStack[i].id === id) {
                    popped = scopeStack.splice(i, 1)[0];
                    break;
                }
            }
            if (popped && popped.restoreEl && document.body.contains(popped.restoreEl) && isVisible(popped.restoreEl)) {
                setFocus(popped.restoreEl);
            } else {
                focusFirstInScope();
            }
        },

        hasScope: function (id) {
            for (var i = 0; i < scopeStack.length; i++) {
                if (scopeStack[i].id === id) return true;
            }
            return false;
        },

        refreshFocus: function () {
            var root = getActiveScopeRoot();
            if (!currentEl || !document.body.contains(currentEl) || !root.contains(currentEl) || !isVisible(currentEl)) {
                focusFirstInScope(root);
            }
        }
    };

    window.TVRemote = TVRemote;
})(window);
