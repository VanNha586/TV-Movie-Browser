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
    var lastFocusDescriptor = null;
    var pendingScopeTimer = null;
    var pressFeedbackTimer = null;
    var lastKeyNavTs = 0;
    var lastRepeatMoveTs = 0;
    var lastPointerX = -1;
    var lastPointerY = -1;

    function closestEl(el, selector) {
        if (!el) return null;
        if (typeof el.closest === 'function') {
            try {
                return el.closest(selector);
            } catch (e) {}
        }
        var node = el;
        while (node && node.nodeType === 1) {
            if (node.matches && node.matches(selector)) return node;
            node = node.parentElement || node.parentNode;
        }
        return null;
    }

    function safeScrollBy(target, dx, dy) {
        if (!target) return;
        try {
            if (typeof target.scrollBy === 'function') {
                target.scrollBy({ left: dx || 0, top: dy || 0, behavior: 'auto' });
                return;
            }
        } catch (e) {
            try {
                if (typeof target.scrollBy === 'function') {
                    target.scrollBy(dx || 0, dy || 0);
                    return;
                }
            } catch (err) {}
        }
        if (typeof target.scrollLeft === 'number') target.scrollLeft += (dx || 0);
        if (typeof target.scrollTop === 'number') target.scrollTop += (dy || 0);
    }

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

    function getVisibleRect(el) {
        if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return null;
        if (el.classList && el.classList.contains('is-hidden')) return null;
        if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return null;
        if (el.offsetParent === null) {
            var style = window.getComputedStyle ? window.getComputedStyle(el) : null;
            if (!style || style.position !== 'fixed' || style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
                return null;
            }
        }
        var rect = el.getBoundingClientRect();
        if (!rect || rect.width <= 0 || rect.height <= 0) return null;
        return rect;
    }

    function isVisible(el) {
        return !!getVisibleRect(el);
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

    function getFocusableItemsWithRects(root) {
        var scope = root || getActiveScopeRoot();
        var nodes;
        // Fast path on Samsung TV: when browsing main app shell (scope === document.body),
        // only scan #top-nav and the single active .tv-view instead of all 6 views + hidden video OSD + modal!
        if (scope === document.body && document.getElementById) {
            var topNavEl = document.getElementById('top-nav');
            var activeViewEl = document.querySelector ? document.querySelector('.tv-view.is-active') : null;
            if (topNavEl && activeViewEl) {
                var navNodes = topNavEl.querySelectorAll('[data-focusable="true"]');
                var viewNodes = activeViewEl.querySelectorAll('[data-focusable="true"]');
                var combined = [];
                var nIdx;
                var nr;
                for (nIdx = 0; nIdx < navNodes.length; nIdx++) {
                    nr = getVisibleRect(navNodes[nIdx]);
                    if (nr) combined.push({ el: navNodes[nIdx], rect: nr });
                }
                for (nIdx = 0; nIdx < viewNodes.length; nIdx++) {
                    nr = getVisibleRect(viewNodes[nIdx]);
                    if (nr) combined.push({ el: viewNodes[nIdx], rect: nr });
                }
                return combined;
            }
        }
        nodes = scope.querySelectorAll('[data-focusable="true"]');
        var items = [];
        for (var i = 0; i < nodes.length; i++) {
            var r = getVisibleRect(nodes[i]);
            if (r) {
                items.push({ el: nodes[i], rect: r });
            }
        }
        return items;
    }

    function getFocusableElements(root) {
        var items = getFocusableItemsWithRects(root);
        var list = [];
        for (var i = 0; i < items.length; i++) {
            list.push(items[i].el);
        }
        return list;
    }

    function ensureVisibleInScrollParents(el) {
        if (!el) return;
        // Horizontal rail smooth centering
        var hRail = closestEl(el, '.tv-rail-track, .quick-chips');
        if (hRail) {
            var elRect = el.getBoundingClientRect();
            var railRect = hRail.getBoundingClientRect();
            if (elRect.left < railRect.left + 40) {
                hRail.scrollLeft -= (railRect.left + 48 - elRect.left);
            } else if (elRect.right > railRect.right - 40) {
                hRail.scrollLeft += (elRect.right - (railRect.right - 48));
            }
        }

        // Vertical scroll container clearance (keep away from sticky top header & bottom edge)
        var vScroll = closestEl(el, '.tv-scroll-area, .modal-body, .online-results-list');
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
        } else if (typeof el.scrollIntoView === 'function') {
            try {
                el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            } catch (e) {
                try { el.scrollIntoView(false); } catch (err) {}
            }
        }
    }

    function captureFocusDescriptor(el) {
        if (!el || !el.getAttribute) return null;
        var focusKey = el.getAttribute('data-focus-key') ||
            el.getAttribute('data-history-id') ||
            el.getAttribute('data-portal-cat') ||
            el.getAttribute('data-detail-srv') ||
            el.getAttribute('data-detail-ep') || '';
        var rowEl = closestEl(el, '[data-focus-row]');
        var rowName = rowEl ? (rowEl.getAttribute('data-focus-row') || '') : '';
        var containerEl = null;
        var p = el.parentElement || el.parentNode;
        while (p && p.nodeType === 1 && p !== document.body) {
            if (p.id) {
                containerEl = p;
                break;
            }
            p = p.parentElement || p.parentNode;
        }
        var idxInContainer = 0;
        // Only scan container siblings when element lacks a direct id (saves repeated querySelectorAll on every D-Pad move)
        if (!el.id && containerEl && containerEl.querySelectorAll) {
            var siblings = containerEl.querySelectorAll('[data-focusable="true"]');
            for (var i = 0; i < siblings.length; i++) {
                if (siblings[i] === el) {
                    idxInContainer = i;
                    break;
                }
            }
        }
        var viewEl = closestEl(el, '.tv-view');
        return {
            id: el.id || '',
            focusKey: focusKey,
            rowName: rowName,
            containerId: containerEl ? containerEl.id : '',
            indexInContainer: idxInContainer,
            viewId: viewEl ? viewEl.id : ''
        };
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
        lastFocusDescriptor = captureFocusDescriptor(currentEl);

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

        // Special zone jump: pressing UP from topmost row in main view stays stopped at top-nav
        var fromInNav = (root === document.body) ? closestEl(fromEl, '#top-nav') : null;
        if (direction === 'up' && root === document.body && fromInNav) {
            return null;
        }

        var candidateItems = getFocusableItemsWithRects(root);
        if (candidateItems.length === 0) return null;

        var fromRect = fromEl.getBoundingClientRect();
        var fx = fromRect.left + fromRect.width / 2;
        var fy = fromRect.top + fromRect.height / 2;
        var fromRow = closestEl(fromEl, '[data-focus-row]');
        var isVertical = (direction === 'up' || direction === 'down');

        // Pass 1 (for vertical UP/DOWN): find nearest row band distance so wide inputs (like #browser-insite-input
        // or #browser-url-input) in the immediately adjacent toolbar are NEVER skipped over!
        var minVerticalGap = Infinity;
        if (isVertical) {
            for (var v = 0; v < candidateItems.length; v++) {
                var vCand = candidateItems[v].el;
                if (vCand === fromEl) continue;
                var vr = candidateItems[v].rect;
                var vcy = vr.top + vr.height / 2;
                var vdy = vcy - fy;
                var vSameRow = fromRow && closestEl(vCand, '[data-focus-row]') === fromRow;
                if (vSameRow && fromRow.classList && fromRow.classList.contains('tv-rail-track')) continue;
                if (vSameRow && Math.abs(vdy) < 18) continue;

                var vValid = direction === 'down'
                    ? ((vr.top >= fromRect.top + 10) && (vdy > 8))
                    : ((vr.bottom <= fromRect.bottom - 10) && (vdy < -8));
                if (!vValid) continue;

                var vGap = direction === 'down'
                    ? Math.max(0, vr.top - fromRect.bottom)
                    : Math.max(0, fromRect.top - vr.bottom);
                if (vGap < minVerticalGap) {
                    minVerticalGap = vGap;
                }
            }
        }

        var best = null;
        var bestScore = Infinity;

        for (var i = 0; i < candidateItems.length; i++) {
            var cand = candidateItems[i].el;
            if (cand === fromEl) continue;

            var r = candidateItems[i].rect;
            var cx = r.left + r.width / 2;
            var cy = r.top + r.height / 2;
            var dx = cx - fx;
            var dy = cy - fy;

            var isValid = false;
            var primaryDist = 0;
            var crossDist = 0;

            if (direction === 'right') {
                // Allow stepping right onto buttons sitting inside or to the right of wide inputs (e.g. Input -> Clear X -> Submit)
                isValid = (r.left >= fromRect.left + 8) && (dx > 4);
                primaryDist = Math.max(0, r.left - fromRect.right);
                crossDist = Math.abs(dy);
            } else if (direction === 'left') {
                // Allow stepping left from an inner clear button (e.g. #btn-insite-clear) back onto its parent wide input (#browser-insite-input)!
                isValid = ((r.right <= fromRect.right - 8) || (r.left < fromRect.left - 16)) && (dx < -4);
                primaryDist = Math.max(0, fromRect.left - r.right);
                crossDist = Math.abs(dy);
            } else if (direction === 'down') {
                isValid = (r.top >= fromRect.top + 10) && (dy > 8);
                primaryDist = Math.max(0, r.top - fromRect.bottom);
                // Span-overlap distance: 0 whenever fx falls anywhere across [r.left, r.right] (critical for full-width search bars!)
                var hOverlapGapDown = (fx >= r.left && fx <= r.right)
                    ? 0
                    : Math.min(Math.abs(fx - r.left), Math.abs(fx - r.right));
                crossDist = hOverlapGapDown + Math.abs(dx) * 0.03;
            } else if (direction === 'up') {
                isValid = (r.bottom <= fromRect.bottom - 10) && (dy < -8);
                primaryDist = Math.max(0, fromRect.top - r.bottom);
                var hOverlapGapUp = (fx >= r.left && fx <= r.right)
                    ? 0
                    : Math.min(Math.abs(fx - r.left), Math.abs(fx - r.right));
                crossDist = hOverlapGapUp + Math.abs(dx) * 0.03;
            }

            if (!isValid) continue;

            var sameRow = fromRow && closestEl(cand, '[data-focus-row]') === fromRow;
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
                if (sameRow) {
                    // Within a multi-row grid, allow vertical travel; within a 1D horizontal rail/toolbar, skip same row
                    if (fromRow.classList && (fromRow.classList.contains('tv-rail-track') || Math.abs(dy) < 18)) {
                        continue;
                    }
                }
                var bandSkipPenalty = (minVerticalGap < Infinity && primaryDist > minVerticalGap + 44) ? 1400 : 0;
                // On vertical UP/DOWN into a search bar, land on the text <input> first rather than the tiny inline 'X' clear button
                var clearBtnVerticalPenalty = (cand.classList && cand.classList.contains('url-clear-btn')) ? 340 : 0;
                score = bandSkipPenalty + clearBtnVerticalPenalty + primaryDist * 2.6 + crossDist * 0.9;

                // Bonus if moving up into active nav button within the top-nav band
                if (direction === 'up' && cand.classList && cand.classList.contains('is-active') && closestEl(cand, '#top-nav')) {
                    score -= 220;
                }
            }

            if (score < bestScore) {
                bestScore = score;
                best = cand;
            }
        }

        // When moving UP from main view content into #top-nav, always land on the active view's nav tab
        if (best && direction === 'up' && root === document.body && !fromInNav && closestEl(best, '#top-nav')) {
            var activeNav = document.querySelector ? document.querySelector('#top-nav .nav-pill.is-active') : null;
            if (activeNav && isVisible(activeNav)) {
                return activeNav;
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
        var targetToClick = currentEl;
        if (targetToClick.classList) {
            targetToClick.classList.add('tv-pressing');
            clearTimeout(pressFeedbackTimer);
            pressFeedbackTimer = setTimeout(function () {
                if (targetToClick && targetToClick.classList) {
                    targetToClick.classList.remove('tv-pressing');
                }
            }, 130);
        }
        targetToClick.click();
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
            case 9: return e.shiftKey ? 'TAB_PREV' : 'TAB_NEXT';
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
        var now = Date.now();
        lastKeyNavTs = now;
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

        if (action === 'TAB_NEXT' || action === 'TAB_PREV') {
            e.preventDefault();
            var tabScope = getActiveScopeRoot();
            var tabItems = getFocusableElements(tabScope);
            if (tabItems.length > 0) {
                var curIdx = tabItems.indexOf(currentEl);
                var nextIdx = action === 'TAB_NEXT'
                    ? ((curIdx + 1) % tabItems.length)
                    : ((curIdx <= 0 ? tabItems.length : curIdx) - 1);
                setFocus(tabItems[nextIdx]);
            }
            return;
        }

        // Throttle rapid hardware D-Pad key-hold repeats on Samsung TV (~13 moves/sec max) to prevent main-thread frame drops
        if (e.repeat && (action === 'LEFT' || action === 'RIGHT' || action === 'UP' || action === 'DOWN')) {
            if ((now - lastRepeatMoveTs) < 72) {
                e.preventDefault();
                return;
            }
            lastRepeatMoveTs = now;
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
            // Guard against synthetic Chromium mouseover events fired during D-Pad scrolling under a stationary cursor!
            document.addEventListener('mouseover', function (e) {
                if (isEditingInput) return;
                if ((Date.now() - lastKeyNavTs) < 420) return;
                var px = typeof e.clientX === 'number' ? e.clientX : -1;
                var py = typeof e.clientY === 'number' ? e.clientY : -1;
                if (px >= 0 && py >= 0) {
                    if (Math.abs(px - lastPointerX) < 4 && Math.abs(py - lastPointerY) < 4) {
                        return;
                    }
                    lastPointerX = px;
                    lastPointerY = py;
                }
                var target = e.target && e.target.closest ? e.target.closest('[data-focusable="true"]') : null;
                if (target && target !== currentEl && getActiveScopeRoot().contains(target)) {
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
        safeScrollBy: safeScrollBy,
        selectAllInputText: selectAllInputText,
        bindSelectAllOnPointerAndFocus: bindSelectAllOnPointerAndFocus,

        pushScope: function (id, rootEl) {
            if (pendingScopeTimer) {
                clearTimeout(pendingScopeTimer);
                pendingScopeTimer = null;
            }
            var preservedRestoreEl = currentEl;
            for (var i = 0; i < scopeStack.length; i++) {
                if (scopeStack[i].id === id) {
                    if (scopeStack[i].root && currentEl && scopeStack[i].root.contains && scopeStack[i].root.contains(currentEl)) {
                        preservedRestoreEl = scopeStack[i].restoreEl;
                    }
                    break;
                }
            }
            scopeStack = scopeStack.filter(function (s) { return s.id !== id; });
            scopeStack.push({
                id: id,
                root: rootEl,
                restoreEl: preservedRestoreEl
            });
            pendingScopeTimer = setTimeout(function () {
                pendingScopeTimer = null;
                if (getActiveScopeRoot() === rootEl) {
                    focusFirstInScope(rootEl);
                }
            }, 20);
        },

        popScope: function (id) {
            if (pendingScopeTimer) {
                clearTimeout(pendingScopeTimer);
                pendingScopeTimer = null;
            }
            var popped = null;
            for (var i = scopeStack.length - 1; i >= 0; i--) {
                if (!id || scopeStack[i].id === id) {
                    popped = scopeStack.splice(i, 1)[0];
                    break;
                }
            }
            var activeRoot = getActiveScopeRoot();
            if (popped && popped.restoreEl && document.body.contains(popped.restoreEl) && activeRoot.contains(popped.restoreEl) && isVisible(popped.restoreEl)) {
                setFocus(popped.restoreEl);
            } else {
                this.refreshFocus();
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
            if (currentEl && document.body.contains(currentEl) && root.contains(currentEl) && isVisible(currentEl)) {
                return true;
            }

            // Attempt smart identity restoration after DOM re-render
            var desc = lastFocusDescriptor;
            if (desc && document.getElementById) {
                if (desc.id) {
                    var byId = document.getElementById(desc.id);
                    if (byId && root.contains(byId) && isVisible(byId)) {
                        return setFocus(byId, { skipScroll: true });
                    }
                }
                if (desc.focusKey && root.querySelectorAll) {
                    var keyCandidates = root.querySelectorAll('[data-focusable="true"]');
                    for (var k = 0; k < keyCandidates.length; k++) {
                        var kc = keyCandidates[k];
                        var kVal = kc.getAttribute('data-focus-key') ||
                            kc.getAttribute('data-history-id') ||
                            kc.getAttribute('data-portal-cat') ||
                            kc.getAttribute('data-detail-srv') ||
                            kc.getAttribute('data-detail-ep') || '';
                        if (kVal === desc.focusKey && isVisible(kc)) {
                            return setFocus(kc, { skipScroll: true });
                        }
                    }
                }
                if (desc.containerId) {
                    var cont = document.getElementById(desc.containerId);
                    if (cont && root.contains(cont) && isVisible(cont)) {
                        var contItems = getFocusableElements(cont);
                        if (contItems.length > 0) {
                            var targetIdx = Math.min(desc.indexInContainer || 0, contItems.length - 1);
                            return setFocus(contItems[Math.max(0, targetIdx)], { skipScroll: true });
                        }
                    }
                }
                if (desc.viewId && root === document.body) {
                    var viewNode = document.getElementById(desc.viewId);
                    if (viewNode && viewNode.classList && viewNode.classList.contains('is-active')) {
                        var viewItems = getFocusableElements(viewNode);
                        if (viewItems.length > 0) {
                            return setFocus(viewItems[0], { skipScroll: true });
                        }
                    }
                }
            }

            return focusFirstInScope(root);
        }
    };

    window.TVRemote = TVRemote;
})(window);
