(function (window) {
    'use strict';

    /* ==========================================================================
       1. VECTOR SVG ICON SYSTEM (Zero Emojis — Crisp 1080p/4K Rendering)
       ========================================================================== */
    var SVG_ICONS = {
        home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9 21v-6h6v6"/></svg>',
        compass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
        film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="18" rx="2.5"/><path d="M7 3v18M17 3v18M2 9h5M17 9h5M2 15h5M17 15h5M7 12h10"/></svg>',
        globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a14.5 14.5 0 0 1 0 18 14.5 14.5 0 0 1 0-18z"/></svg>',
        clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
        settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
        play: '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
        pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4.5" height="16" rx="1"/><rect x="13.5" y="4" width="4.5" height="16" rx="1"/></svg>',
        plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
        trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
        edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>',
        heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
        heartFill: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
        star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
        tv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M8 21h8M12 19v2"/></svg>',
        flame: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
        arrowLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><polyline points="12 19 5 12 12 5"/></svg>',
        arrowRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><polyline points="12 5 19 12 12 19"/></svg>',
        refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
        bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
        chevronUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>',
        chevronDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
        info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>',
        skipBack: '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="19 20 9 12 19 4 19 20"/><rect x="5" y="4" width="2.5" height="16"/></svg>',
        skipForward: '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="5 4 15 12 5 20 5 4"/><rect x="16.5" y="4" width="2.5" height="16"/></svg>',
        rewind: '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="11 19 2 12 11 5 11 19"/><polygon points="22 19 13 12 22 5 22 19"/></svg>',
        fastForward: '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/></svg>',
        list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
        volume: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
        volMute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
        volDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="16" y1="12" x2="22" y2="12"/></svg>',
        volUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="19" y1="9" x2="19" y2="15"/><line x1="16" y1="12" x2="22" y2="12"/></svg>',
        close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        wifiOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>',
        download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
        cloudUpdate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/><polyline points="8 13 12 17 16 13"/><line x1="12" y1="9" x2="12" y2="17"/></svg>',
        sort: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5h10M11 9h7M11 13h4"/><polyline points="3 17 6 20 9 17"/><path d="M6 18V4"/></svg>',
        search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
        google: '<svg viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>'
    };

    window.TVIcons = {
        get: function (name) {
            return SVG_ICONS[name] || SVG_ICONS.globe;
        },
        hydrate: function (root) {
            var nodes = (root || document).querySelectorAll('[data-icon]');
            for (var i = 0; i < nodes.length; i++) {
                var key = nodes[i].getAttribute('data-icon');
                if (SVG_ICONS[key]) {
                    nodes[i].innerHTML = SVG_ICONS[key];
                }
            }
        }
    };

    /* ==========================================================================
       2. APP STATE & HELPERS
       ========================================================================== */
    var currentView = 'home';
    var selectedMovieId = null;
    var movieFilterFavOnly = false;
    var homeRecentRemoveMode = false;
    var homeMovieRemoveMode = false;
    var homeWebsiteRemoveMode = false;
    var toastTimer = null;
    var modalOpen = false;

    // Browser Mode History Stack & Async Guards
    var browserHistory = [];
    var browserIndex = -1;
    var detectedVideoUrl = '';
    var portalRequestToken = 0;
    var EPISODE_CHUNK_SIZE = 50;
    var portalEpSortDesc = false;
    var managerEpChunkIdx = 0;
    var managerEpSortDesc = false;

    function buildSkeletonGridHtml(count) {
        var n = count || 6;
        var html = '';
        for (var i = 0; i < n; i++) {
            html +=
                '<div class="skeleton-card" aria-hidden="true">' +
                    '<div class="skeleton-thumb"></div>' +
                    '<div class="skeleton-lines">' +
                        '<div class="skeleton-line"></div>' +
                        '<div class="skeleton-line is-short"></div>' +
                    '</div>' +
                '</div>';
        }
        return html;
    }

    function syncBrowserNavButtonsState() {
        var backBtn = document.getElementById('btn-browser-back');
        var fwdBtn = document.getElementById('btn-browser-forward');
        if (backBtn) backBtn.classList.toggle('is-muted-action', browserIndex <= 0);
        if (fwdBtn) fwdBtn.classList.toggle('is-muted-action', browserIndex >= browserHistory.length - 1);
    }

    function updateNetworkStatusBadge(showAlertToast) {
        var pill = document.getElementById('network-status-pill');
        var text = document.getElementById('network-status-text');
        var isOffline = window.TVResolver && typeof window.TVResolver.isOffline === 'function'
            ? window.TVResolver.isOffline()
            : (typeof window.navigator !== 'undefined' && window.navigator.onLine === false);
        if (pill) {
            pill.classList.toggle('is-offline', isOffline);
            pill.classList.toggle('is-online', !isOffline);
        }
        if (text) {
            text.textContent = isOffline
                ? 'Mất kết nối mạng • Kiểm tra Wi-Fi/LAN'
                : 'OK: Chọn • Back: Quay lại';
        }
        if (showAlertToast) {
            showToast(isOffline ? 'TV vừa mất kết nối Internet — bạn vẫn xem được thông tin Tủ phim đã lưu' : 'Đã khôi phục kết nối Internet trên TV!');
        }
    }

    var SITE_ICON_CHOICES = ['film', 'tv', 'play', 'globe', 'star', 'flame'];
    var SITE_COLOR_CHOICES = ['#E11D48', '#F97316', '#0EA5E9', '#10B981', '#8B5CF6', '#EAB308'];

    function escHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getHostname(url) {
        try {
            return new URL(url).hostname.replace(/^www\./, '');
        } catch (e) {
            return url || '';
        }
    }

    function isDirectVideoStreamUrl(url) {
        if (!url) return false;
        return /\.(mp4|m3u8|webm|ogg|mkv|mov)(\?|#|$)/i.test(url);
    }

    function showToast(msg) {
        var el = document.getElementById('tv-toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.remove('is-hidden');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            el.classList.add('is-hidden');
        }, 2600);
    }

    function createPosterHtml(title, posterUrl, bgColor) {
        var initials = String(title || 'TV')
            .split(/\s+/)
            .slice(0, 2)
            .map(function (w) { return w.charAt(0).toUpperCase(); })
            .join('');
        var bg = bgColor || '#9F1239';
        var fallbackStyle = 'background: linear-gradient(135deg, ' + escHtml(bg) + ', #0F172A);';
        if (posterUrl) {
            return '<img class="tv-poster-img" src="' + escHtml(posterUrl) + '" alt="' + escHtml(title) + '" loading="lazy" decoding="async" />' +
                '<div class="poster-fallback is-hidden" style="' + fallbackStyle + '">' + escHtml(initials) + '</div>';
        }
        return '<div class="poster-fallback" style="' + fallbackStyle + '">' + escHtml(initials) + '</div>';
    }

    function formatRelativeTime(ts) {
        if (!ts) return '';
        var diffMin = Math.max(1, Math.floor((Date.now() - ts) / 60000));
        if (diffMin < 60) return diffMin + ' phút trước';
        var diffHr = Math.floor(diffMin / 60);
        if (diffHr < 24) return diffHr + ' giờ trước';
        return Math.floor(diffHr / 24) + ' ngày trước';
    }

    /**
     * Binds Samsung TV On-Screen Keyboard ("Xong" / Done / blur / change / Enter)
     * AND live debounced search so the user never has to move remote focus to "Mở / Tìm".
     */
    function bindSamsungSmartSearchInput(inputEl, options) {
        if (!inputEl) return;
        options = options || {};
        var valueAtFocus = '';
        var lastSubmittedVal = '';
        var lastSubmitTs = 0;
        var liveTimer = null;

        function prepareForTyping() {
            inputEl.removeAttribute('data-ime-cancelled');
            var cur = String(inputEl.value || '').trim();
            if (options.autoClearPortal && /^portal:\/\//i.test(cur)) {
                inputEl.value = '';
                valueAtFocus = '';
            } else {
                valueAtFocus = cur;
                if (window.TVRemote && typeof window.TVRemote.selectAllInputText === 'function') {
                    window.TVRemote.selectAllInputText(inputEl);
                    setTimeout(function () {
                        window.TVRemote.selectAllInputText(inputEl);
                    }, 0);
                }
            }
        }

        if (window.TVRemote && typeof window.TVRemote.bindSelectAllOnPointerAndFocus === 'function') {
            window.TVRemote.bindSelectAllOnPointerAndFocus(inputEl);
        }

        function triggerSubmit(source) {
            clearTimeout(liveTimer);
            var val = String(inputEl.value || '').trim();
            if (!val) return;
            var now = Date.now();
            if (val === lastSubmittedVal && (now - lastSubmitTs) < 900) {
                return;
            }
            lastSubmittedVal = val;
            lastSubmitTs = now;
            valueAtFocus = val;
            if (typeof options.onSubmit === 'function') {
                options.onSubmit(val, source || 'submit');
            }
        }

        inputEl.addEventListener('tv-input-edit-start', prepareForTyping);
        inputEl.addEventListener('focus', prepareForTyping);

        // Samsung TV IME "Xong/Done" (65376) or Enter (13)
        inputEl.addEventListener('tv-input-submit', function () {
            triggerSubmit('ime-done');
        });
        inputEl.addEventListener('keydown', function (e) {
            var code = e.keyCode || e.which;
            if (code === 13 || code === 65376) {
                e.preventDefault();
                try { inputEl.blur(); } catch (err) {}
                triggerSubmit('keydown');
            }
        });

        // Fired on many Samsung Tizen TV firmwares when tapping "Xong" on virtual keyboard
        inputEl.addEventListener('change', function () {
            if (inputEl.getAttribute('data-ime-cancelled') === '1') return;
            var val = String(inputEl.value || '').trim();
            if (val && val !== valueAtFocus) {
                triggerSubmit('change');
            }
        });

        inputEl.addEventListener('blur', function () {
            if (inputEl.getAttribute('data-ime-cancelled') === '1') {
                inputEl.removeAttribute('data-ime-cancelled');
                return;
            }
            var val = String(inputEl.value || '').trim();
            if (val.length >= 2 && val !== valueAtFocus) {
                setTimeout(function () {
                    triggerSubmit('blur');
                }, 40);
            }
        });

        // Live instant search while typing plain movie names on PC (disabled on Samsung Tizen TV so
        // On-Screen Virtual Keyboard IME stays 100% responsive and searches once when pressing "Xong" / Done)
        if (typeof options.onLiveType === 'function') {
            inputEl.addEventListener('input', function () {
                clearTimeout(liveTimer);
                if (window.tizen) return;
                var val = String(inputEl.value || '').trim();
                if (val.length < 2 || /^https?:\/\//i.test(val) || /^portal:\/\//i.test(val) || /^[a-z0-9-]+\.[a-z]{2,}/i.test(val)) {
                    return;
                }
                liveTimer = setTimeout(function () {
                    options.onLiveType(val);
                }, 750);
            });
        }
    }

    /* ==========================================================================
       3. UNIVERSAL MODAL ENGINE
       ========================================================================== */
    function openModal(config) {
        var backdrop = document.getElementById('modal-backdrop');
        var titleEl = document.getElementById('modal-title');
        var bodyEl = document.getElementById('modal-body');
        var footerEl = document.getElementById('modal-footer');

        titleEl.textContent = config.title || 'Thông báo';
        bodyEl.innerHTML = config.bodyHtml || '';
        footerEl.innerHTML = '';

        var buttons = config.buttons || [];
        for (var i = 0; i < buttons.length; i++) {
            (function (btnCfg) {
                var b = document.createElement('button');
                b.type = 'button';
                b.className = btnCfg.className || 'btn-ghost';
                b.setAttribute('data-focusable', 'true');
                if (btnCfg.autofocus) {
                    b.setAttribute('data-autofocus', 'true');
                }
                b.textContent = btnCfg.label;
                b.addEventListener('click', function () {
                    if (typeof btnCfg.onClick === 'function') {
                        btnCfg.onClick();
                    } else {
                        closeModal();
                    }
                });
                footerEl.appendChild(b);
            })(buttons[i]);
        }

        window.TVIcons.hydrate(bodyEl);
        if (window.TVRemote && typeof window.TVRemote.bindSelectAllOnPointerAndFocus === 'function') {
            var urlInputs = bodyEl.querySelectorAll('input[type="url"], input[type="search"]');
            for (var u = 0; u < urlInputs.length; u++) {
                window.TVRemote.bindSelectAllOnPointerAndFocus(urlInputs[u]);
            }
        }
        backdrop.classList.remove('is-hidden');
        modalOpen = true;

        if (typeof config.onMount === 'function') {
            config.onMount(bodyEl);
        }

        window.TVRemote.pushScope('modal', document.getElementById('modal-card'));
    }

    function closeModal() {
        if (!modalOpen) return;
        if (window.TVGoogleAuth && typeof window.TVGoogleAuth.cancelPendingAuth === 'function') {
            window.TVGoogleAuth.cancelPendingAuth();
        }
        document.getElementById('modal-backdrop').classList.add('is-hidden');
        modalOpen = false;
        if (window.TVRemote.hasScope('modal')) {
            window.TVRemote.popScope('modal');
        }
    }

    function openConfirmModal(title, message, confirmLabel, onConfirm) {
        openModal({
            title: title,
            bodyHtml: '<p style="font-size:18px;color:#E2E8F0;line-height:1.55;">' + escHtml(message) + '</p>',
            buttons: [
                { label: 'Hủy bỏ', className: 'btn-ghost' },
                {
                    label: confirmLabel || 'Xác nhận',
                    className: 'btn-primary',
                    autofocus: true,
                    onClick: function () {
                        closeModal();
                        if (onConfirm) onConfirm();
                    }
                }
            ]
        });
    }

    /* ==========================================================================
       4. NAVIGATION & VIEW ROUTER
       ========================================================================== */
    function syncPortalNavHighlight() {
        var navPortalBtn = document.getElementById('btn-nav-portal');
        if (!navPortalBtn) return;
        var isPortalActive = currentView === 'browser' && /^portal:\/\//i.test(currentBrowserContextUrl || '');
        navPortalBtn.classList.toggle('is-portal-open', isPortalActive);
    }

    function openBuiltInPortal(portalRoute, focusPortalContent) {
        var targetRoute = portalRoute || 'portal://phim-moi';
        if (currentView !== 'browser') {
            switchView('browser', false);
        }
        navigateBrowserTo(targetRoute, true);
        syncPortalNavHighlight();
        if (focusPortalContent) {
            setTimeout(function () {
                var portalSurface = document.getElementById('browser-portal-surface');
                if (portalSurface) {
                    window.TVRemote.focusFirst(portalSurface);
                }
            }, 35);
        }
    }

    function switchView(viewName, focusContent) {
        if (viewName !== 'home') {
            homeRecentRemoveMode = false;
            homeMovieRemoveMode = false;
            homeWebsiteRemoveMode = false;
        }
        currentView = viewName;
        var navButtons = document.querySelectorAll('#top-nav .nav-pill[data-nav]');
        for (var i = 0; i < navButtons.length; i++) {
            var isMatch = navButtons[i].getAttribute('data-nav') === viewName;
            navButtons[i].classList.toggle('is-active', isMatch);
        }

        var views = document.querySelectorAll('.tv-view');
        for (var j = 0; j < views.length; j++) {
            views[j].classList.toggle('is-active', views[j].id === 'view-' + viewName);
        }

        renderActiveView();

        if (viewName === 'browser') {
            ensureBrowserInitialized();
        }
        syncPortalNavHighlight();

        if (focusContent) {
            var viewEl = document.getElementById('view-' + viewName);
            setTimeout(function () {
                window.TVRemote.focusFirst(viewEl);
            }, 25);
        }
    }

    function renderActiveView() {
        if (currentView === 'home') renderHomeView();
        else if (currentView === 'browser') renderBrowserShortcuts();
        else if (currentView === 'movies') renderMoviesView();
        else if (currentView === 'websites') renderWebsitesView();
        else if (currentView === 'history') renderHistoryView();
        else if (currentView === 'settings') renderSettingsView();
    }

    /* ==========================================================================
       5. HOME VIEW RENDERING
       ========================================================================== */
    function renderHomeView() {
        var history = window.TVStorage.getHistory();
        var movies = window.TVStorage.getMovies();
        var websites = window.TVStorage.getWebsites();

        // 1. Hero Banner (Most recent history item OR first movie)
        var heroEl = document.getElementById('home-hero');
        var latestHist = history.length > 0 ? history[0] : null;
        var featuredMovie = latestHist && latestHist.movieId !== 'direct_stream'
            ? window.TVStorage.getMovieById(latestHist.movieId)
            : (movies[0] || null);

        if (latestHist) {
            var timeStr = window.TVPlayer.formatTime(latestHist.position) +
                (latestHist.duration ? (' / ' + window.TVPlayer.formatTime(latestHist.duration)) : '');
            heroEl.innerHTML =
                '<div class="hero-content">' +
                    '<div class="hero-eyebrow">ĐANG XEM DỞ • ' + escHtml(latestHist.episodeName) + '</div>' +
                    '<h1 class="hero-title">' + escHtml(latestHist.movieTitle) + '</h1>' +
                    '<div class="hero-meta">' +
                        '<span>Đã xem ' + (latestHist.percent || 0) + '%</span>' +
                        '<span>•</span>' +
                        '<span>Vị trí dừng: ' + escHtml(timeStr) + '</span>' +
                        '<span>•</span>' +
                        '<span>' + escHtml(formatRelativeTime(latestHist.watchedAt)) + '</span>' +
                    '</div>' +
                    '<div class="hero-progress-wrap">' +
                        '<div class="hero-progress-label"><span>Tiến độ tập hiện tại</span><span>' + (latestHist.percent || 0) + '%</span></div>' +
                        '<div class="progress-track"><div class="progress-fill" style="width:' + (latestHist.percent || 0) + '%"></div></div>' +
                    '</div>' +
                    '<div class="hero-actions" data-focus-row="hero-cta">' +
                        '<button type="button" id="btn-hero-resume" class="btn-primary" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.play + '</span>' +
                            '<span>Tiếp tục xem (' + escHtml(window.TVPlayer.formatTime(latestHist.position)) + ')</span>' +
                        '</button>' +
                        (featuredMovie ? (
                            '<button type="button" id="btn-hero-episodes" class="btn-ghost" data-focusable="true">' +
                                '<span class="btn-icon">' + SVG_ICONS.list + '</span>' +
                                '<span>Danh sách tập (' + featuredMovie.episodes.length + ')</span>' +
                            '</button>'
                        ) : '') +
                        '<button type="button" id="btn-hero-portal" class="btn-ghost" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.flame + '</span>' +
                            '<span>Mở Kho Phim Có Sẵn</span>' +
                        '</button>' +
                        '<button type="button" id="btn-hero-browser" class="btn-ghost" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.compass + '</span>' +
                            '<span>Trình duyệt Web</span>' +
                        '</button>' +
                    '</div>' +
                '</div>' +
                '<div class="hero-poster-box">' +
                    createPosterHtml(latestHist.movieTitle, latestHist.poster, latestHist.backdropColor) +
                '</div>';

            document.getElementById('btn-hero-resume').addEventListener('click', function () {
                resumeFromHistoryItem(latestHist);
            });
            var epBtn = document.getElementById('btn-hero-episodes');
            if (epBtn && featuredMovie) {
                epBtn.addEventListener('click', function () {
                    selectedMovieId = featuredMovie.id;
                    switchView('movies', true);
                });
            }
            document.getElementById('btn-hero-portal').addEventListener('click', function () {
                openBuiltInPortal('portal://phim-moi', true);
            });
            document.getElementById('btn-hero-browser').addEventListener('click', function () {
                switchView('browser', true);
            });
        } else {
            heroEl.innerHTML =
                '<div class="hero-content">' +
                    '<div class="hero-eyebrow">SAMSUNG TIZEN SMART TV</div>' +
                    '<h1 class="hero-title">Rạp phim cá nhân trên TV của bạn</h1>' +
                    '<p class="hero-desc">Xem ngay Kho Phim HLS &amp; Hoạt Hình 3D có sẵn, tự thêm website yêu thích, lưu tiến độ từng giây và tự động chuyển tập bằng Remote Samsung.</p>' +
                    '<div class="hero-actions" data-focus-row="hero-cta">' +
                        '<button type="button" id="btn-hero-open-browser" class="btn-primary" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.flame + '</span><span>Mở Kho Phim Có Sẵn</span>' +
                        '</button>' +
                        '<button type="button" id="btn-hero-web-browser" class="btn-ghost" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.compass + '</span><span>Trình duyệt Web</span>' +
                        '</button>' +
                        '<button type="button" id="btn-hero-new-movie" class="btn-ghost" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.plus + '</span><span>Tạo bộ phim &amp; tập</span>' +
                        '</button>' +
                    '</div>' +
                '</div>';

            document.getElementById('btn-hero-open-browser').addEventListener('click', function () {
                openBuiltInPortal('portal://phim-moi', true);
            });
            document.getElementById('btn-hero-web-browser').addEventListener('click', function () {
                switchView('browser', true);
            });
            document.getElementById('btn-hero-new-movie').addEventListener('click', function () {
                openMovieModal(null);
            });
        }

        // 2. Recently Watched Rail
        var recentSection = document.getElementById('home-recent-section');
        var recentRail = document.getElementById('home-recent-rail');
        var removeToggleBtn = document.getElementById('btn-home-toggle-remove-mode');
        var removeLabelEl = document.getElementById('home-remove-mode-label');
        var recentSubEl = document.getElementById('home-recent-subtitle');
        recentRail.innerHTML = '';

        if (history.length === 0) {
            homeRecentRemoveMode = false;
            recentSection.classList.add('is-hidden');
        } else {
            recentSection.classList.remove('is-hidden');
            if (removeToggleBtn && removeLabelEl) {
                removeToggleBtn.className = homeRecentRemoveMode ? 'btn-primary btn-sm' : 'btn-ghost btn-sm';
                removeLabelEl.textContent = homeRecentRemoveMode ? 'Xong (Đang xóa lẻ)' : 'Xóa từng mục';
            }
            if (recentSubEl) {
                recentSubEl.textContent = homeRecentRemoveMode
                    ? 'Đang bật chế độ xóa lẻ: Bấm OK vào thẻ phim bất kỳ để xóa riêng mục đó (bấm Back hoặc Xong để thoát)'
                    : 'Tiếp tục xem ngay từ vị trí đã dừng • Bấm Phím Đỏ trên Remote hoặc chọn "Xóa từng mục" để xóa lẻ';
            }

            for (var i = 0; i < history.length; i++) {
                (function (item) {
                    var card = document.createElement('button');
                    card.type = 'button';
                    card.className = 'media-card' + (homeRecentRemoveMode ? ' is-remove-mode' : '');
                    card.setAttribute('data-focusable', 'true');
                    card.setAttribute('data-history-id', item.id);
                    card.setAttribute('data-history-title', item.movieTitle);
                    card.innerHTML =
                        '<div class="media-thumb">' +
                            createPosterHtml(item.movieTitle, item.poster, item.backdropColor) +
                            '<span class="card-badge-top">' + escHtml(item.episodeName) + '</span>' +
                            (!homeRecentRemoveMode ? '<span class="card-quick-del" data-card-quick-del="1" title="Xóa khỏi Đã xem gần đây">' + SVG_ICONS.close + '</span>' : '') +
                            (homeRecentRemoveMode
                                ? '<div class="remove-mode-overlay"><span class="remove-mode-pill">Bấm OK để xóa</span></div>'
                                : '<span class="card-remote-hint">Phím Đỏ: Xóa</span>') +
                            '<div class="card-progress-bottom"><span style="width:' + (item.percent || 0) + '%"></span></div>' +
                        '</div>' +
                        '<div class="media-body">' +
                            '<div class="media-title">' + escHtml(item.movieTitle) + '</div>' +
                            '<div class="media-sub">' +
                                '<span>Dừng ở ' + escHtml(window.TVPlayer.formatTime(item.position)) + '</span>' +
                                '<span>' + (item.percent || 0) + '%</span>' +
                            '</div>' +
                        '</div>';

                    card.addEventListener('click', function (ev) {
                        var quickDel = ev && ev.target && ev.target.closest ? ev.target.closest('[data-card-quick-del="1"]') : null;
                        if (homeRecentRemoveMode || quickDel) {
                            window.TVStorage.removeHistoryItem(item.id);
                            showToast('Đã xóa "' + item.movieTitle + '" khỏi Đã xem gần đây');
                        } else {
                            resumeFromHistoryItem(item);
                        }
                    });

                    recentRail.appendChild(card);
                })(history[i]);
            }
        }

        // 3. My Movies Rail
        var moviesRail = document.getElementById('home-movies-rail');
        var movieRemoveBtn = document.getElementById('btn-home-toggle-movie-remove-mode');
        var movieRemoveLabel = document.getElementById('home-movie-remove-label');
        var movieClearBtn = document.getElementById('btn-home-clear-movies');
        var moviesSubEl = document.getElementById('home-movies-subtitle');
        moviesRail.innerHTML = '';
        var sortedMovies = movies.slice().sort(function (a, b) {
            if (!!b.favorite !== !!a.favorite) return b.favorite ? 1 : -1;
            return 0;
        });

        if (sortedMovies.length === 0) {
            homeMovieRemoveMode = false;
        }
        if (movieRemoveBtn && movieRemoveLabel) {
            movieRemoveBtn.classList.toggle('is-hidden', sortedMovies.length === 0);
            movieRemoveBtn.className = (sortedMovies.length === 0 ? 'is-hidden ' : '') +
                (homeMovieRemoveMode ? 'btn-primary btn-sm' : 'btn-ghost btn-sm');
            movieRemoveLabel.textContent = homeMovieRemoveMode ? 'Xong (Đang xóa phim)' : 'Xóa từng phim';
        }
        if (movieClearBtn) {
            movieClearBtn.classList.toggle('is-hidden', sortedMovies.length === 0);
        }
        if (moviesSubEl) {
            moviesSubEl.textContent = homeMovieRemoveMode
                ? 'Đang bật chế độ xóa phim: Bấm OK vào thẻ phim bất kỳ để xóa khỏi Tủ phim (bấm Back hoặc Xong để thoát)'
                : 'Phim yêu thích và các bộ phim tự quản lý tập phát • Bấm Phím Đỏ / Delete hoặc "Xóa từng phim" để xóa';
        }

        for (var m = 0; m < sortedMovies.length; m++) {
            (function (mov) {
                var resume = window.TVStorage.getMovieResumeInfo(mov.id);
                var subLeft = (mov.episodes ? mov.episodes.length : 0) + ' tập';
                var subRight = resume && resume.position > 0
                    ? ('Đang xem ' + resume.episode.name)
                    : (mov.year || 'HD');
                var pct = resume ? (resume.percent || 0) : 0;

                var card = document.createElement('button');
                card.type = 'button';
                card.className = 'media-card' + (homeMovieRemoveMode ? ' is-remove-mode' : '');
                card.setAttribute('data-focusable', 'true');
                card.setAttribute('data-focus-key', 'home-mov-' + mov.id);
                card.setAttribute('data-movie-id', mov.id);
                card.setAttribute('data-movie-title', mov.title);
                card.innerHTML =
                    '<div class="media-thumb">' +
                        createPosterHtml(mov.title, mov.poster, mov.backdropColor) +
                        '<span class="card-badge-top">' + escHtml(subLeft) + '</span>' +
                        (mov.favorite ? '<span class="card-fav-pill">' + SVG_ICONS.heartFill + '</span>' : '') +
                        (!homeMovieRemoveMode ? '<span class="card-quick-del" data-card-quick-del="1" title="Xóa phim khỏi Tủ phim">' + SVG_ICONS.close + '</span>' : '') +
                        (homeMovieRemoveMode
                            ? '<div class="remove-mode-overlay"><span class="remove-mode-pill">Bấm OK để xóa phim</span></div>'
                            : '<span class="card-remote-hint">Phím Đỏ: Xóa</span>') +
                        (pct > 0 ? '<div class="card-progress-bottom"><span style="width:' + pct + '%"></span></div>' : '') +
                    '</div>' +
                    '<div class="media-body">' +
                        '<div class="media-title">' + escHtml(mov.title) + '</div>' +
                        '<div class="media-sub"><span>' + escHtml(mov.category || 'Phim bộ') + '</span><span>' + escHtml(subRight) + '</span></div>' +
                    '</div>';
                card.addEventListener('click', function (ev) {
                    var quickDel = ev && ev.target && ev.target.closest ? ev.target.closest('[data-card-quick-del="1"]') : null;
                    if (homeMovieRemoveMode || quickDel) {
                        if (selectedMovieId === mov.id) selectedMovieId = null;
                        window.TVStorage.deleteMovie(mov.id);
                        showToast('Đã xóa "' + mov.title + '" khỏi Tủ phim');
                        return;
                    }
                    if (mov.episodes && mov.episodes.length > 0) {
                        var epIdx = resume ? resume.episodeIndex : 0;
                        window.TVPlayer.openMovie(mov.id, epIdx);
                    } else {
                        selectedMovieId = mov.id;
                        switchView('movies', true);
                        showToast('Hãy thêm ít nhất 1 tập phim để bắt đầu xem.');
                    }
                });
                moviesRail.appendChild(card);
            })(sortedMovies[m]);
        }

        var addMovieTile = document.createElement('button');
        addMovieTile.type = 'button';
        addMovieTile.className = 'add-tile-card';
        addMovieTile.setAttribute('data-focusable', 'true');
        addMovieTile.innerHTML =
            '<span class="add-tile-icon">' + SVG_ICONS.plus + '</span>' +
            '<span>Thêm phim &amp; tập</span>';
        addMovieTile.addEventListener('click', function () {
            openMovieModal(null);
        });
        moviesRail.appendChild(addMovieTile);

        // 4. My Websites Rail
        var webRail = document.getElementById('home-websites-rail');
        var webRemoveBtn = document.getElementById('btn-home-toggle-website-remove-mode');
        var webRemoveLabel = document.getElementById('home-website-remove-label');
        var webClearBtn = document.getElementById('btn-home-clear-websites');
        var webSubEl = document.getElementById('home-websites-subtitle');
        webRail.innerHTML = '';

        if (websites.length === 0) {
            homeWebsiteRemoveMode = false;
        }
        if (webRemoveBtn && webRemoveLabel) {
            webRemoveBtn.className = (websites.length === 0 ? 'is-hidden ' : '') +
                (homeWebsiteRemoveMode ? 'btn-primary btn-sm' : 'btn-ghost btn-sm');
            webRemoveLabel.textContent = homeWebsiteRemoveMode ? 'Xong (Đang xóa web)' : 'Xóa từng web';
        }
        if (webClearBtn) {
            webClearBtn.classList.toggle('is-hidden', websites.length === 0);
        }
        if (webSubEl) {
            webSubEl.textContent = homeWebsiteRemoveMode
                ? 'Đang bật chế độ xóa web: Bấm OK vào thẻ website bất kỳ để xóa (bấm Back hoặc Xong để thoát)'
                : 'Mở nhanh trang xem phim yêu thích ngay trong ứng dụng • Bấm Phím Đỏ / Delete hoặc "Xóa từng web" để xóa';
        }

        for (var w = 0; w < websites.length; w++) {
            (function (site) {
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'site-rail-card' + (homeWebsiteRemoveMode ? ' is-remove-mode' : '');
                btn.setAttribute('data-focusable', 'true');
                btn.setAttribute('data-focus-key', 'home-site-' + site.id);
                btn.setAttribute('data-website-id', site.id);
                btn.setAttribute('data-website-name', site.name);
                btn.innerHTML =
                    '<div class="site-avatar" style="background:' + escHtml(site.color || '#E11D48') + '">' +
                        window.TVIcons.get(site.icon) +
                    '</div>' +
                    '<div class="site-info">' +
                        '<div class="site-name">' + escHtml(site.name) + '</div>' +
                        '<div class="site-host">' + escHtml(getHostname(site.url)) + '</div>' +
                    '</div>' +
                    (!homeWebsiteRemoveMode ? '<span class="card-quick-del" data-card-quick-del="1" title="Xóa website này">' + SVG_ICONS.close + '</span>' : '') +
                    (homeWebsiteRemoveMode
                        ? '<div class="remove-mode-overlay"><span class="remove-mode-pill">Bấm OK để xóa</span></div>'
                        : '<span class="card-remote-hint">Phím Đỏ: Xóa</span>');
                btn.addEventListener('click', function (ev) {
                    var quickDel = ev && ev.target && ev.target.closest ? ev.target.closest('[data-card-quick-del="1"]') : null;
                    if (homeWebsiteRemoveMode || quickDel) {
                        window.TVStorage.deleteWebsite(site.id);
                        showToast('Đã xóa website "' + site.name + '"');
                        return;
                    }
                    openWebsiteInBrowser(site);
                });
                webRail.appendChild(btn);
            })(websites[w]);
        }

        var addSiteTile = document.createElement('button');
        addSiteTile.type = 'button';
        addSiteTile.className = 'site-rail-card';
        addSiteTile.style.borderStyle = 'dashed';
        addSiteTile.setAttribute('data-focusable', 'true');
        addSiteTile.innerHTML =
            '<div class="site-avatar" style="background:#202A4A">' + SVG_ICONS.plus + '</div>' +
            '<div class="site-info">' +
                '<div class="site-name">Thêm website</div>' +
                '<div class="site-host">Lưu trang xem phim mới</div>' +
            '</div>';
        addSiteTile.addEventListener('click', function () {
            openWebsiteModal(null);
        });
        webRail.appendChild(addSiteTile);
    }

    function resumeFromHistoryItem(item) {
        if (!item) return;
        if (item.movieId && item.movieId !== 'direct_stream') {
            var mov = window.TVStorage.getMovieById(item.movieId);
            if (mov && mov.episodes && mov.episodes.length > 0) {
                var idx = 0;
                for (var i = 0; i < mov.episodes.length; i++) {
                    if (mov.episodes[i].id === item.episodeId) {
                        idx = i;
                        break;
                    }
                }
                window.TVPlayer.openMovie(mov.id, idx, item.position);
                return;
            }
        }
        if (item.videoUrl) {
            window.TVPlayer.openDirectUrl(item.videoUrl, item.movieTitle, item.position);
        }
    }

    /* ==========================================================================
       6. BROWSER MODE (Section 3 & Section 10 Fallback Architecture)
       ========================================================================== */
    var PORTAL_CATEGORIES = [
        { id: 'phim-moi', label: 'Phim Mới Cập Nhật' },
        { id: 'hhtm', label: 'Hoạt Hình TM 4K (HHTM)' },
        { id: 'hhkungfu', label: 'Hoạt Hình 3D (HHKungfu)' },
        { id: 'phim-bo', label: 'Phim Bộ' },
        { id: 'phim-le', label: 'Phim Lẻ' },
        { id: 'hoat-hinh', label: 'Anime / Hoạt Hình' },
        { id: 'tv-shows', label: 'TV Shows' }
    ];
    var portalPageByCat = {};
    var activeExternalWebUrl = '';
    var currentBrowserContextUrl = 'portal://phim-moi';
    var pendingInSiteReqId = 0;
    var pendingInSiteFallbackTimer = null;
    var virtualCursorActive = false;
    var cursorX = 480;
    var cursorY = 260;

    function syncOmniboxIndicator(rawVal) {
        var badgeEl = document.getElementById('omnibox-mode-badge');
        var iconEl = document.getElementById('omnibox-mode-icon');
        var textEl = document.getElementById('omnibox-mode-text');
        var goLabelEl = document.getElementById('btn-browser-go-label');
        var goIconEl = document.getElementById('btn-browser-go-icon');
        if (!badgeEl || !window.TVResolver || typeof window.TVResolver.classifyOmniboxInput !== 'function') return;

        var info = window.TVResolver.classifyOmniboxInput(rawVal);
        badgeEl.classList.remove('is-neutral', 'is-url', 'is-search', 'is-video');

        if (info.kind === 'empty') {
            badgeEl.classList.add('is-neutral');
            if (textEl) textEl.textContent = 'URL / GOOGLE';
            if (iconEl) iconEl.innerHTML = SVG_ICONS.globe;
            if (goLabelEl) goLabelEl.textContent = 'Truy cập';
            if (goIconEl) goIconEl.innerHTML = SVG_ICONS.arrowRight;
            return;
        }

        if (info.kind === 'search' || info.subKind === 'websearch' || info.subKind === 'google') {
            badgeEl.classList.add('is-search');
            if (textEl) textEl.textContent = 'TÌM WEB';
            if (iconEl) iconEl.innerHTML = SVG_ICONS.search;
            if (goLabelEl) goLabelEl.textContent = 'Tìm Web';
            if (goIconEl) goIconEl.innerHTML = SVG_ICONS.search;
            return;
        }

        if (info.subKind === 'video') {
            badgeEl.classList.add('is-video');
            if (textEl) textEl.textContent = 'VIDEO';
            if (iconEl) iconEl.innerHTML = SVG_ICONS.play;
            if (goLabelEl) goLabelEl.textContent = 'Phát Video';
            if (goIconEl) goIconEl.innerHTML = SVG_ICONS.play;
            return;
        }

        badgeEl.classList.add('is-url');
        if (textEl) textEl.textContent = info.displayBadge || 'WEB URL';
        if (iconEl) iconEl.innerHTML = info.subKind === 'portal' ? SVG_ICONS.film : SVG_ICONS.globe;
        if (goLabelEl) goLabelEl.textContent = 'Mở Web';
        if (goIconEl) goIconEl.innerHTML = SVG_ICONS.arrowRight;
    }

    function syncInSiteSearchContext(contextUrl) {
        currentBrowserContextUrl = contextUrl || 'portal://phim-moi';
        syncPortalNavHighlight();
        var siteNameEl = document.getElementById('insite-site-name');
        var insiteInput = document.getElementById('browser-insite-input');
        var submitLabelEl = document.getElementById('btn-insite-submit-label');
        if (!siteNameEl || !insiteInput) return;

        var isWebSearch = (window.TVResolver && window.TVResolver.isWebSearchRoute && window.TVResolver.isWebSearchRoute(currentBrowserContextUrl)) ||
            (window.TVResolver && window.TVResolver.isGoogleSearchUrl && window.TVResolver.isGoogleSearchUrl(currentBrowserContextUrl));
        var isHhkPortal = /^portal:\/\/(hhkungfu|search-hhkungfu)/i.test(currentBrowserContextUrl);
        var isHhtmPortal = /^portal:\/\/(hhtm|search-hhtm)/i.test(currentBrowserContextUrl);
        var isPortal = /^portal:\/\//i.test(currentBrowserContextUrl);

        var label = 'Kho Phim HLS';
        var placeholder = 'Nhập tên phim muốn tìm riêng trong Kho Phim HLS & 3D...';
        var btnText = 'Tìm trong Kho Phim';

        if (isHhkPortal) {
            label = 'HHKungfu 3D';
            placeholder = 'Nhập tên hoạt hình 3D cần tìm riêng trong HHKungfu...';
            btnText = 'Tìm trong HHKungfu';
        } else if (isHhtmPortal) {
            label = 'HHTM Thuyết Minh 4K';
            placeholder = 'Nhập tên hoạt hình thuyết minh cần tìm riêng trong HHTM...';
            btnText = 'Tìm trong HHTM';
        } else if (isPortal || isWebSearch) {
            label = 'Kho Phim HLS';
            placeholder = isWebSearch
                ? 'Muốn xem phim thẳng không quảng cáo? Tìm riêng trong Kho Phim HLS tại đây...'
                : 'Nhập tên phim muốn tìm riêng trong Kho Phim HLS & 3D...';
            btnText = 'Tìm trong Kho Phim';
        } else {
            var host = getHostname(currentBrowserContextUrl) || 'Website này';
            label = host;
            placeholder = 'Nhập nội dung muốn tìm riêng bên trong trang ' + host + '...';
            btnText = 'Tìm trong ' + host;
        }

        siteNameEl.textContent = label;
        insiteInput.setAttribute('placeholder', placeholder);
        if (submitLabelEl) submitLabelEl.textContent = btnText;
    }

    function executeInSiteSearch(rawKeyword) {
        var keyword = String(rawKeyword || '').trim();
        if (!keyword) {
            showToast('Vui lòng nhập từ khóa cần tìm trong trang hiện tại');
            return;
        }

        var ctx = currentBrowserContextUrl || 'portal://phim-moi';
        var isWebSearch = (window.TVResolver && window.TVResolver.isWebSearchRoute && window.TVResolver.isWebSearchRoute(ctx)) ||
            (window.TVResolver && window.TVResolver.isGoogleSearchUrl && window.TVResolver.isGoogleSearchUrl(ctx));
        var iframe = document.getElementById('browser-iframe');
        var isIframeShown = iframe && !iframe.classList.contains('is-hidden');

        // 1. Currently viewing HHKungfu 3D or HHTM 4K Native Adapter
        if (/^portal:\/\/(hhkungfu|search-hhkungfu)/i.test(ctx) || (!isIframeShown && /(^|\.)hhkungfu\.[a-z]+/i.test(ctx))) {
            navigateBrowserTo('portal://search-hhkungfu/' + encodeURIComponent(keyword), true);
            return;
        }
        if (/^portal:\/\/(hhtm|search-hhtm)/i.test(ctx) || (!isIframeShown && /(^|\.)hhtm\.[a-z]+/i.test(ctx))) {
            navigateBrowserTo('portal://search-hhtm/' + encodeURIComponent(keyword), true);
            return;
        }

        // 2. Currently viewing built-in Kho Phim HLS (or Web Search results page)
        if (/^portal:\/\//i.test(ctx) || isWebSearch) {
            navigateBrowserTo('portal://search/' + encodeURIComponent(keyword), true);
            return;
        }

        // 3. Currently viewing an External Website (e.g. tv360.vn, fptplay.vn, hhkungfu.ee Web Gốc, or any custom domain)
        var directSiteSearchUrl = window.TVResolver && window.TVResolver.buildInSiteSearchUrl
            ? window.TVResolver.buildInSiteSearchUrl(ctx, keyword)
            : '';

        var isKnownDirectEndpoint = directSiteSearchUrl &&
            !(window.TVResolver.isWebSearchRoute && window.TVResolver.isWebSearchRoute(directSiteSearchUrl)) &&
            !window.TVResolver.isGoogleSearchUrl(directSiteSearchUrl);
        if (isKnownDirectEndpoint) {
            navigateBrowserTo(directSiteSearchUrl, true, 'proxy-web');
            return;
        }

        // For arbitrary proxied websites, ask the injected bridge to submit the page's native <form> search input first
        if (isIframeShown && iframe.contentWindow && String(iframe.src || '').indexOf('/proxy?url=') !== -1) {
            var reqId = ++pendingInSiteReqId;
            clearTimeout(pendingInSiteFallbackTimer);
            pendingInSiteFallbackTimer = setTimeout(function () {
                if (reqId !== pendingInSiteReqId) return;
                pendingInSiteReqId = 0;
                if (directSiteSearchUrl) {
                    navigateBrowserTo(directSiteSearchUrl, true);
                }
            }, 260);
            try {
                iframe.contentWindow.postMessage({
                    type: 'tv-insite-search',
                    query: keyword,
                    reqId: reqId
                }, '*');
                return;
            } catch (e) {
                clearTimeout(pendingInSiteFallbackTimer);
            }
        }

        if (directSiteSearchUrl) {
            navigateBrowserTo(directSiteSearchUrl, true);
        }
    }

    function setVirtualCursorMode(enabled) {
        var cursorEl = document.getElementById('tv-virtual-cursor');
        var labelEl = document.getElementById('browser-cursor-label');
        var toggleBtn = document.getElementById('btn-browser-cursor-toggle');
        var iframe = document.getElementById('browser-iframe');
        var isIframeShown = iframe && !iframe.classList.contains('is-hidden');

        virtualCursorActive = !!(enabled && isIframeShown && currentView === 'browser');
        if (labelEl) {
            labelEl.textContent = 'Chuột ảo TV: ' + (virtualCursorActive ? 'BẬT' : 'TẮT');
        }
        if (toggleBtn) {
            toggleBtn.classList.toggle('chip-highlight', virtualCursorActive);
        }
        if (!cursorEl) return;

        if (virtualCursorActive) {
            var stage = document.getElementById('browser-stage');
            var rect = stage ? stage.getBoundingClientRect() : { width: 1280, height: 600 };
            cursorX = Math.round(rect.width * 0.45);
            cursorY = Math.round(rect.height * 0.42);
            cursorEl.style.left = cursorX + 'px';
            cursorEl.style.top = cursorY + 'px';
            cursorEl.classList.remove('is-hidden');
        } else {
            cursorEl.classList.add('is-hidden');
        }
    }

    function handleVirtualCursorKey(action) {
        if (!virtualCursorActive || currentView !== 'browser') return false;
        var stage = document.getElementById('browser-stage');
        var iframe = document.getElementById('browser-iframe');
        var cursorEl = document.getElementById('tv-virtual-cursor');
        if (!stage || !iframe || iframe.classList.contains('is-hidden')) {
            setVirtualCursorMode(false);
            return false;
        }

        if (action === 'BACK') {
            setVirtualCursorMode(false);
            var toggleBtn = document.getElementById('btn-browser-cursor-toggle');
            if (toggleBtn) window.TVRemote.setFocus(toggleBtn);
            showToast('Đã tắt Chuột ảo TV (quay lại thanh công cụ)');
            return true;
        }

        var rect = stage.getBoundingClientRect();
        var step = 52;
        var moved = false;

        if (action === 'LEFT') {
            cursorX = Math.max(16, cursorX - step);
            moved = true;
        } else if (action === 'RIGHT') {
            cursorX = Math.min(rect.width - 16, cursorX + step);
            moved = true;
        } else if (action === 'UP') {
            if (cursorY <= 56) {
                try { iframe.contentWindow.postMessage({ type: 'tv-cursor-scroll', dy: -280 }, '*'); } catch (e) {}
            } else {
                cursorY = Math.max(20, cursorY - step);
            }
            moved = true;
        } else if (action === 'DOWN') {
            if (cursorY >= rect.height - 76) {
                try { iframe.contentWindow.postMessage({ type: 'tv-cursor-scroll', dy: 280 }, '*'); } catch (e) {}
            } else {
                cursorY = Math.min(rect.height - 48, cursorY + step);
            }
            moved = true;
        } else if (action === 'OK') {
            var iRect = iframe.getBoundingClientRect();
            var relX = Math.max(4, cursorX - (iRect.left - rect.left));
            var relY = Math.max(4, cursorY - (iRect.top - rect.top));
            try {
                iframe.contentWindow.postMessage({ type: 'tv-cursor-click', x: relX, y: relY }, '*');
            } catch (e) {}
            return true;
        }

        if (moved && cursorEl) {
            cursorEl.style.left = cursorX + 'px';
            cursorEl.style.top = cursorY + 'px';
            var fRect = iframe.getBoundingClientRect();
            try {
                iframe.contentWindow.postMessage({
                    type: 'tv-cursor-move',
                    x: Math.max(0, cursorX - (fRect.left - rect.left)),
                    y: Math.max(0, cursorY - (fRect.top - rect.top))
                }, '*');
            } catch (e) {}
            return true;
        }

        return false;
    }

    function ensureBrowserInitialized() {
        var urlInput = document.getElementById('browser-url-input');
        if (browserHistory.length === 0) {
            var initialUrl = window.TVStorage.getState().browserState.lastUrl || 'portal://phim-moi';
            urlInput.value = initialUrl;
            navigateBrowserTo(initialUrl, true);
        }
    }

    function showPortalSurface() {
        setVirtualCursorMode(false);
        var surface = document.getElementById('browser-portal-surface');
        var iframe = document.getElementById('browser-iframe');
        var banner = document.getElementById('browser-smart-banner');
        if (banner) banner.classList.add('is-hidden');
        if (iframe) {
            iframe.classList.add('is-hidden');
            try { iframe.src = 'about:blank'; } catch (e) {}
        }
        if (surface) surface.classList.remove('is-hidden');
        return surface;
    }

    function showIframeSurface(url, enableCursor) {
        var surface = document.getElementById('browser-portal-surface');
        var iframe = document.getElementById('browser-iframe');
        if (surface) surface.classList.add('is-hidden');
        if (iframe) {
            iframe.classList.remove('is-hidden');
            iframe.src = url;
        }
        setVirtualCursorMode(!!enableCursor);
    }

    function renderWebSearchResultsView(rawQuery) {
        var surface = showPortalSurface();
        if (!surface) return;
        var query = String(rawQuery || '').trim();
        var reqToken = ++portalRequestToken;

        var bingDirectUrl = window.TVResolver.buildBingSearchUrl(query);
        var googleExtUrl = window.TVResolver.buildGoogleSearchUrl(query);

        document.getElementById('browser-status-msg').textContent =
            'Tìm kiếm Web Trực Tuyến (Không dính CAPTCHA): Dùng phím Lên/Xuống trên Remote chọn trang web bất kỳ và bấm OK để mở ngay trong ứng dụng.';

        surface.innerHTML =
            '<div class="web-search-header" data-focus-row="websearch-head">' +
                '<div>' +
                    '<div class="web-search-title">Kết quả Tìm kiếm Web: "' + escHtml(query) + '"</div>' +
                    '<div class="web-search-sub">Chọn trang web bên dưới để mở trực tiếp trong TV Browser • Hoặc đổi công cụ tìm kiếm:</div>' +
                '</div>' +
                '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
                    '<button type="button" id="btn-websearch-open-bing" class="btn-ghost btn-sm" data-focusable="true">' +
                        '<span class="btn-icon">' + SVG_ICONS.globe + '</span><span>Mở Giao diện Bing Web</span>' +
                    '</button>' +
                    '<button type="button" id="btn-websearch-open-google-ext" class="btn-accent-outline btn-sm" data-focusable="true">' +
                        '<span class="btn-icon">' + SVG_ICONS.tv + '</span><span>Mở Google (Cửa sổ riêng)</span>' +
                    '</button>' +
                '</div>' +
            '</div>' +
            '<div id="websearch-instant-movies"></div>' +
            '<div id="websearch-results-box" class="web-search-list">' +
                '<div class="state-panel">' +
                    '<div class="spinner-ring"></div>' +
                    '<div class="state-title">Đang tìm kiếm "' + escHtml(query) + '" trên toàn mạng Internet...</div>' +
                '</div>' +
            '</div>';

        var bingBtn = document.getElementById('btn-websearch-open-bing');
        if (bingBtn) {
            bingBtn.addEventListener('click', function () {
                navigateBrowserTo(bingDirectUrl, true, 'proxy-web');
            });
        }
        var gExtBtn = document.getElementById('btn-websearch-open-google-ext');
        if (gExtBtn) {
            gExtBtn.addEventListener('click', function () {
                window.TVResolver.openWithoutIframe(googleExtUrl, 'samsung-browser');
            });
        }

        // Parallel non-blocking movie stream match (only for non-site: queries)
        var movieIntent = !/^site:/i.test(query) ? window.TVResolver.parseMovieIntent(query) : null;
        var movieKw = (movieIntent && movieIntent.keyword && movieIntent.keyword.length >= 2) ? movieIntent.keyword : '';
        if (movieKw) {
            window.TVResolver.searchCatalog(movieKw, 6).then(function (movies) {
                if (reqToken !== portalRequestToken || !movies || movies.length === 0) return;
                var mBox = document.getElementById('websearch-instant-movies');
                if (!mBox) return;
                mBox.innerHTML =
                    '<div class="web-instant-movies-box">' +
                        '<div class="web-instant-heading">' + SVG_ICONS.film + '<span>GỢI Ý PHÁT NGAY KHÔNG QUẢNG CÁO (NGUỒN HLS / 3D KHỚP TỪ KHÓA)</span></div>' +
                        '<div id="websearch-movies-rail" class="tv-rail-track" data-focus-row="websearch-movies"></div>' +
                    '</div>';
                var rail = document.getElementById('websearch-movies-rail');
                for (var m = 0; m < Math.min(movies.length, 6); m++) {
                    (function (mov) {
                        var card = document.createElement('button');
                        card.type = 'button';
                        card.className = 'media-card';
                        card.setAttribute('data-focusable', 'true');
                        card.innerHTML =
                            '<div class="media-thumb">' +
                                createPosterHtml(mov.name, mov.poster, '#E11D48') +
                                '<span class="card-badge-top">' + escHtml(mov.episodeCurrent || mov.quality) + '</span>' +
                            '</div>' +
                            '<div class="media-body">' +
                                '<div class="media-title">' + escHtml(mov.name) + '</div>' +
                                '<div class="media-sub"><span>' + escHtml(mov.lang || 'Vietsub') + '</span><span>' + escHtml(mov.year || 'HD') + '</span></div>' +
                            '</div>';
                        card.addEventListener('click', function () {
                            navigateBrowserTo('portal://movie/' + mov.slug, true);
                        });
                        rail.appendChild(card);
                    })(movies[m]);
                }
            });
        }

        window.TVResolver.searchWebInternet(query).then(function (webItems) {
            if (reqToken !== portalRequestToken) return;
            var resultsBox = document.getElementById('websearch-results-box');
            if (!resultsBox) return;

            if (!webItems || webItems.length === 0) {
                var isPcWithoutProxy = !window.tizen && !window.TVResolver.isProxyReady();
                resultsBox.innerHTML =
                    '<div class="state-panel state-panel--error">' +
                        '<div class="state-icon-ring">' + SVG_ICONS.search + '</div>' +
                        '<div class="state-title">' + (isPcWithoutProxy ? 'Cần bật dịch vụ Local Proxy (start-pc-proxy.bat) để tìm Web trên máy tính' : 'Chưa lấy được danh sách kết quả Web') + '</div>' +
                        '<p class="state-desc">' +
                            (isPcWithoutProxy
                                ? 'Trên máy tính, trình duyệt chặn CORS khi mở trực tiếp file HTML. Hãy chạy file start-pc-proxy.bat rồi bấm Thử lại (trên TV Samsung dịch vụ này tự động chạy ngầm), hoặc mở Google ở cửa sổ mới:'
                                : 'Kết nối mạng đang bận hoặc không tìm thấy trang web khớp từ khóa. Bạn có thể bấm Thử lại hoặc mở trên cửa sổ riêng:') +
                        '</p>' +
                        '<div class="state-actions">' +
                            '<button type="button" id="btn-ws-retry" class="btn-primary" data-focusable="true">' +
                                '<span class="btn-icon">' + SVG_ICONS.refresh + '</span><span>Thử tìm lại</span>' +
                            '</button>' +
                            '<button type="button" id="btn-ws-google-tab" class="btn-accent-outline" data-focusable="true">' +
                                '<span class="btn-icon">' + SVG_ICONS.compass + '</span><span>Mở Google ở Tab mới</span>' +
                            '</button>' +
                        '</div>' +
                    '</div>';
                var retryWs = document.getElementById('btn-ws-retry');
                if (retryWs) {
                    retryWs.addEventListener('click', function () {
                        window.TVResolver.clearCache();
                        window.TVResolver.ensureProxyReady(true).then(function () {
                            renderWebSearchResultsView(query);
                        });
                    });
                    window.TVRemote.setFocus(retryWs);
                }
                var gTab = document.getElementById('btn-ws-google-tab');
                if (gTab) {
                    gTab.addEventListener('click', function () {
                        window.TVResolver.openWithoutIframe(googleExtUrl, 'samsung-browser');
                    });
                }
                return;
            }

            resultsBox.innerHTML = '';
            for (var i = 0; i < webItems.length; i++) {
                (function (item) {
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'web-result-card';
                    btn.setAttribute('data-focusable', 'true');
                    btn.innerHTML =
                        '<div class="web-result-body">' +
                            '<div class="web-result-host-row">' +
                                '<span>' + escHtml(item.host) + '</span>' +
                                '<span>•</span>' +
                                '<span class="web-result-url-hint">' + escHtml(item.url) + '</span>' +
                            '</div>' +
                            '<div class="web-result-title">' + escHtml(item.title) + '</div>' +
                            (item.snippet ? '<div class="web-result-snippet">' + escHtml(item.snippet) + '</div>' : '') +
                        '</div>' +
                        '<span class="web-result-cta">Mở Web ➔</span>';
                    btn.addEventListener('click', function () {
                        navigateBrowserTo(item.url, true);
                    });
                    resultsBox.appendChild(btn);
                })(webItems[i]);
            }

            if (currentView === 'browser' && !modalOpen && !window.TVPlayer.isOpen()) {
                var activeTag = document.activeElement ? document.activeElement.tagName.toUpperCase() : '';
                if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
                    var firstWebCard = resultsBox.querySelector('.web-result-card');
                    if (firstWebCard) window.TVRemote.setFocus(firstWebCard);
                }
            }
        });
    }

    function renderPortalCategoryView(catId, pageNum, searchQuery) {
        var surface = showPortalSurface();
        if (!surface) return;
        var pg = pageNum || portalPageByCat[catId] || 1;
        portalPageByCat[catId] = pg;

        var tabsHtml = '';
        for (var i = 0; i < PORTAL_CATEGORIES.length; i++) {
            var c = PORTAL_CATEGORIES[i];
            var active = (!searchQuery && c.id === catId) ? ' is-selected' : '';
            tabsHtml += '<button type="button" class="btn-chip btn-sm' + active + '" data-focusable="true" data-portal-cat="' + c.id + '">' + escHtml(c.label) + '</button>';
        }

        var headingText = searchQuery
            ? ('Kết quả tìm kiếm trong ' + (catId === 'hhkungfu' ? 'HHKungfu 3D' : (catId === 'hhtm' ? 'HHTM Thuyết Minh 4K' : 'Kho Phim HLS')) + ': "' + escHtml(searchQuery) + '"')
            : ('Kho Phim Trực Tuyến • Trang ' + pg);

        var reqToken = ++portalRequestToken;

        surface.innerHTML =
            '<div class="portal-cat-bar" data-focus-row="portal-cats">' +
                '<div class="portal-cat-tabs">' + tabsHtml + '</div>' +
                '<div style="display:flex;align-items:center;gap:8px;">' +
                    (catId === 'hhkungfu' && !searchQuery ? '<button type="button" id="btn-portal-hhk-raw" class="btn-accent-outline btn-sm" data-focusable="true">Mở Web Gốc hhkungfu.ee (Proxy)</button>' : '') +
                    (catId === 'hhtm' && !searchQuery ? '<button type="button" id="btn-portal-hhtm-raw" class="btn-accent-outline btn-sm" data-focusable="true">Mở Web Gốc hhtm.shop (Proxy)</button>' : '') +
                    (!searchQuery && pg > 1 ? '<button type="button" id="btn-portal-prev" class="btn-ghost btn-sm" data-focusable="true">← Trang ' + (pg - 1) + '</button>' : '') +
                    (!searchQuery ? '<button type="button" id="btn-portal-next" class="btn-ghost btn-sm" data-focusable="true">Trang ' + (pg + 1) + ' →</button>' : '') +
                '</div>' +
            '</div>' +
            '<div style="margin-bottom:14px;font-size:16px;font-weight:700;color:#CBD5E1;">' + headingText + '</div>' +
            '<div id="portal-movies-grid" class="portal-grid">' +
                buildSkeletonGridHtml(6) +
            '</div>';

        var catBtns = surface.querySelectorAll('[data-portal-cat]');
        for (var b = 0; b < catBtns.length; b++) {
            catBtns[b].addEventListener('click', function (e) {
                var nextCat = e.currentTarget.getAttribute('data-portal-cat');
                portalPageByCat[nextCat] = 1;
                navigateBrowserTo('portal://' + nextCat, true);
            });
        }

        var hhkRawBtn = document.getElementById('btn-portal-hhk-raw');
        if (hhkRawBtn) {
            hhkRawBtn.addEventListener('click', function () {
                navigateBrowserTo('https://hhkungfu.ee', true, 'proxy-web');
            });
        }
        var hhtmRawBtn = document.getElementById('btn-portal-hhtm-raw');
        if (hhtmRawBtn) {
            hhtmRawBtn.addEventListener('click', function () {
                navigateBrowserTo('https://hhtm.shop', true, 'proxy-web');
            });
        }

        var prevBtn = document.getElementById('btn-portal-prev');
        if (prevBtn) {
            prevBtn.addEventListener('click', function () {
                portalPageByCat[catId] = Math.max(1, pg - 1);
                renderPortalCategoryView(catId, portalPageByCat[catId], null);
            });
        }
        var nextBtn = document.getElementById('btn-portal-next');
        if (nextBtn) {
            nextBtn.addEventListener('click', function () {
                portalPageByCat[catId] = pg + 1;
                renderPortalCategoryView(catId, portalPageByCat[catId], null);
            });
        }

        document.getElementById('browser-status-msg').textContent =
            'Kho Phim Trực Tuyến HLS: Bấm chọn phim bất kỳ để xem toàn màn hình, chọn Vietsub / Thuyết Minh, lưu tiến độ & tự chuyển tập.';

        var loader = searchQuery
            ? (catId === 'hhkungfu'
                ? window.TVResolver.fetchHHKungfuFeed(1, searchQuery)
                : (catId === 'hhtm'
                    ? window.TVResolver.fetchHhtmFeed(1, searchQuery)
                    : window.TVResolver.searchCatalog(searchQuery, 18)))
            : window.TVResolver.fetchPortalFeed(catId, pg);

        loader.then(function (items) {
            if (reqToken !== portalRequestToken) return;
            var grid = document.getElementById('portal-movies-grid');
            if (!grid) return;
            if (!items || items.length === 0) {
                var netErr = window.TVResolver && window.TVResolver.getLastNetworkError ? window.TVResolver.getLastNetworkError() : null;
                var isOff = window.TVResolver && window.TVResolver.isOffline ? window.TVResolver.isOffline() : false;
                if (isOff || netErr) {
                    grid.innerHTML =
                        '<div class="state-panel state-panel--error" style="grid-column:1/-1;">' +
                            '<div class="state-icon-ring">' + SVG_ICONS.wifiOff + '</div>' +
                            '<div class="state-title">' + escHtml(netErr ? netErr.message : 'Không thể kết nối mạng Internet') + '</div>' +
                            '<p class="state-desc">Vui lòng kiểm tra kết nối Wi-Fi / dây mạng LAN trên TV Samsung rồi thử tải lại, hoặc mở các bộ phim đã lưu trong Tủ phim của bạn.</p>' +
                            '<div class="state-actions" data-focus-row="portal-err-actions">' +
                                '<button type="button" id="btn-portal-err-retry" class="btn-primary" data-focusable="true">' +
                                    '<span class="btn-icon">' + SVG_ICONS.refresh + '</span><span>Thử kết nối lại</span>' +
                                '</button>' +
                                '<button type="button" id="btn-portal-err-library" class="btn-ghost" data-focusable="true">' +
                                    '<span class="btn-icon">' + SVG_ICONS.film + '</span><span>Mở Tủ phim đã lưu</span>' +
                                '</button>' +
                            '</div>' +
                        '</div>';
                    var retryBtn = document.getElementById('btn-portal-err-retry');
                    if (retryBtn) {
                        retryBtn.addEventListener('click', function () {
                            if (window.TVResolver && window.TVResolver.clearCache) window.TVResolver.clearCache();
                            renderPortalCategoryView(catId, pg, searchQuery);
                        });
                    }
                    var libBtn = document.getElementById('btn-portal-err-library');
                    if (libBtn) {
                        libBtn.addEventListener('click', function () {
                            switchView('movies', true);
                        });
                    }
                } else {
                    grid.innerHTML =
                        '<div class="state-panel" style="grid-column:1/-1;">' +
                            '<div class="state-icon-ring">' + SVG_ICONS.film + '</div>' +
                            '<div class="state-title">Không tìm thấy phim phù hợp</div>' +
                            '<p class="state-desc">Không có kết quả nào khớp với từ khóa của bạn. Hãy thử nhập tên phim ngắn gọn hơn hoặc quay về Kho Phim Mới.</p>' +
                            '<div class="state-actions" data-focus-row="portal-empty-actions">' +
                                '<button type="button" id="btn-portal-empty-reset" class="btn-primary" data-focusable="true">' +
                                    '<span class="btn-icon">' + SVG_ICONS.flame + '</span><span>Xem Kho Phim Mới</span>' +
                                '</button>' +
                            '</div>' +
                        '</div>';
                    var resetBtn = document.getElementById('btn-portal-empty-reset');
                    if (resetBtn) {
                        resetBtn.addEventListener('click', function () {
                            navigateBrowserTo('portal://phim-moi', true);
                        });
                    }
                }
                return;
            }
            grid.innerHTML = '';
            for (var k = 0; k < items.length; k++) {
                (function (item) {
                    var card = document.createElement('button');
                    card.type = 'button';
                    card.className = 'media-card';
                    card.setAttribute('data-focusable', 'true');
                    card.innerHTML =
                        '<div class="media-thumb">' +
                            createPosterHtml(item.name, item.poster, '#9F1239') +
                            '<span class="card-badge-top">' + escHtml(item.episodeCurrent || item.quality) + '</span>' +
                        '</div>' +
                        '<div class="media-body">' +
                            '<div class="media-title">' + escHtml(item.name) + '</div>' +
                            '<div class="media-sub"><span>' + escHtml(item.lang || 'Vietsub') + '</span><span>' + escHtml(item.year || 'HD') + '</span></div>' +
                        '</div>';
                    card.addEventListener('click', function () {
                        navigateBrowserTo('portal://movie/' + item.slug, true);
                    });
                    grid.appendChild(card);
                })(items[k]);
            }

            // When search finishes and virtual keyboard is closed, jump focus straight to the first movie!
            if (searchQuery && currentView === 'browser' && !modalOpen && !window.TVPlayer.isOpen()) {
                var activeTag = document.activeElement ? document.activeElement.tagName.toUpperCase() : '';
                if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
                    var firstCard = grid.querySelector('.media-card');
                    if (firstCard) {
                        window.TVRemote.setFocus(firstCard);
                    }
                }
            }
        });
    }

    function renderPortalMovieDetail(detail, preferEpisodeNumber, preferAudio, sourceExternalUrl) {
        var surface = showPortalSurface();
        if (!surface || !detail || !detail.servers || detail.servers.length === 0) return;

        var activeSrvIdx = window.TVResolver.pickBestServerIndex(detail.servers, preferAudio);
        var activeChunkIdx = -1;

        function drawServer(srvIdx, requestedChunkIdx) {
            activeSrvIdx = srvIdx;
            var srv = detail.servers[srvIdx];
            var targetEpIdx = window.TVResolver.findEpisodeIndexByNumber(srv.episodes, preferEpisodeNumber);
            var targetEp = srv.episodes[targetEpIdx] || srv.episodes[0];
            var totalEps = srv.episodes.length;
            var totalChunks = Math.max(1, Math.ceil(totalEps / EPISODE_CHUNK_SIZE));

            if (typeof requestedChunkIdx === 'number' && requestedChunkIdx >= 0 && requestedChunkIdx < totalChunks) {
                activeChunkIdx = requestedChunkIdx;
            } else if (activeChunkIdx < 0 || activeChunkIdx >= totalChunks) {
                activeChunkIdx = Math.floor(targetEpIdx / EPISODE_CHUNK_SIZE);
            }

            var srvTabsHtml = '';
            for (var s = 0; s < detail.servers.length; s++) {
                srvTabsHtml +=
                    '<button type="button" class="btn-chip btn-sm' + (s === srvIdx ? ' is-selected' : '') + '" data-focusable="true" data-detail-srv="' + s + '">' +
                        'Server: ' + escHtml(detail.servers[s].serverName) + ' (' + detail.servers[s].episodes.length + ' tập)' +
                    '</button>';
            }

            var rangeBarHtml = '';
            if (totalEps > EPISODE_CHUNK_SIZE) {
                var rangeTabs = '';
                for (var c = 0; c < totalChunks; c++) {
                    var cStart = c * EPISODE_CHUNK_SIZE + 1;
                    var cEnd = Math.min(totalEps, (c + 1) * EPISODE_CHUNK_SIZE);
                    rangeTabs +=
                        '<button type="button" class="btn-chip btn-sm' + (c === activeChunkIdx ? ' is-selected' : '') + '" data-focusable="true" data-focus-key="pchunk-' + c + '" data-ep-chunk="' + c + '">' +
                            'Tập ' + cStart + ' – ' + cEnd +
                        '</button>';
                }
                rangeBarHtml =
                    '<div class="ep-range-bar" data-focus-row="portal-ep-ranges">' +
                        '<div class="ep-range-tabs">' + rangeTabs + '</div>' +
                        '<button type="button" id="btn-portal-ep-sort" class="btn-ghost btn-sm" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.sort + '</span>' +
                            '<span>' + (portalEpSortDesc ? 'Thứ tự: Mới → Cũ' : 'Thứ tự: Tập 1 → Mới') + '</span>' +
                        '</button>' +
                    '</div>';
            }

            var startIdx = activeChunkIdx * EPISODE_CHUNK_SIZE;
            var endIdx = Math.min(totalEps, startIdx + EPISODE_CHUNK_SIZE);
            var indices = [];
            for (var idx = startIdx; idx < endIdx; idx++) {
                indices.push(idx);
            }
            if (portalEpSortDesc) {
                indices.reverse();
            }

            var epButtonsHtml = '';
            for (var p = 0; p < indices.length; p++) {
                var e = indices[p];
                epButtonsHtml +=
                    '<button type="button" class="portal-ep-pill' + (e === targetEpIdx ? ' is-target' : '') + '" data-focusable="true" data-detail-ep="' + e + '">' +
                        escHtml(srv.episodes[e].name) +
                    '</button>';
            }

            surface.innerHTML =
                '<div class="portal-movie-detail">' +
                    '<div class="portal-detail-hero">' +
                        '<div class="portal-detail-poster">' +
                            createPosterHtml(detail.name, detail.poster, '#E11D48') +
                        '</div>' +
                        '<div>' +
                            '<div class="hero-eyebrow">LUỒNG PHÁT HLS TRỰC TIẾP • KHÔNG QUẢNG CÁO • KHÔNG BỊ CHẶN IFRAME</div>' +
                            '<h2 style="font-size:30px;font-weight:800;margin-bottom:6px;">' + escHtml(detail.name) + '</h2>' +
                            '<div style="color:#94A3B8;font-size:15px;margin-bottom:12px;">' +
                                escHtml([detail.originName, detail.year, detail.quality, detail.episodeCurrent, detail.lang].filter(Boolean).join(' • ')) +
                            '</div>' +
                            '<p style="color:#CBD5E1;font-size:15px;margin-bottom:18px;max-width:820px;">' +
                                escHtml(detail.description ? detail.description.slice(0, 260) + (detail.description.length > 260 ? '...' : '') : '') +
                            '</p>' +
                            '<div style="display:flex;gap:12px;flex-wrap:wrap;" data-focus-row="portal-detail-cta">' +
                                '<button type="button" id="btn-pdetail-play" class="btn-primary" data-focusable="true">' +
                                    '<span class="btn-icon">' + SVG_ICONS.play + '</span>' +
                                    '<span>Phát ngay ' + escHtml(targetEp.name) + ' (' + escHtml(srv.serverName) + ')</span>' +
                                '</button>' +
                                '<button type="button" id="btn-pdetail-save" class="btn-ghost" data-focusable="true">' +
                                    '<span class="btn-icon">' + SVG_ICONS.plus + '</span>' +
                                    '<span>Lưu trọn bộ ' + srv.episodes.length + ' tập vào Tủ phim</span>' +
                                '</button>' +
                                '<button type="button" id="btn-pdetail-home" class="btn-ghost" data-focusable="true">' +
                                    '<span class="btn-icon">' + SVG_ICONS.arrowLeft + '</span>' +
                                    '<span>Kho Phim</span>' +
                                '</button>' +
                                (sourceExternalUrl ? (
                                    '<button type="button" id="btn-pdetail-ext" class="btn-accent-outline" data-focusable="true">' +
                                        '<span class="btn-icon">' + SVG_ICONS.tv + '</span>' +
                                        '<span>Mở trang ' + escHtml(getHostname(sourceExternalUrl)) + ' ở cửa sổ riêng</span>' +
                                    '</button>'
                                ) : '') +
                            '</div>' +
                        '</div>' +
                    '</div>' +
                    '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px;" data-focus-row="portal-srv-tabs">' +
                        srvTabsHtml +
                    '</div>' +
                    rangeBarHtml +
                    '<div class="portal-ep-grid">' + epButtonsHtml + '</div>' +
                '</div>';

            var playBtn = document.getElementById('btn-pdetail-play');
            playBtn.addEventListener('click', function () {
                var imported = window.TVResolver.importServerToLibrary(detail, srvIdx, null);
                if (imported && imported.movie) {
                    selectedMovieId = imported.movie.id;
                    window.TVPlayer.openMovie(imported.movie.id, targetEpIdx);
                }
            });

            document.getElementById('btn-pdetail-save').addEventListener('click', function () {
                var imported = window.TVResolver.importServerToLibrary(detail, srvIdx, null);
                if (imported && imported.movie) {
                    selectedMovieId = imported.movie.id;
                    showToast('Đã lưu "' + imported.movie.title + '" (' + imported.movie.episodes.length + ' tập) vào Phim & Tập!');
                }
            });

            document.getElementById('btn-pdetail-home').addEventListener('click', function () {
                navigateBrowserTo('portal://phim-moi', true);
            });

            var extBtn = document.getElementById('btn-pdetail-ext');
            if (extBtn && sourceExternalUrl) {
                extBtn.addEventListener('click', function () {
                    window.TVResolver.openWithoutIframe(sourceExternalUrl, 'samsung-browser');
                });
            }

            var srvBtns = surface.querySelectorAll('[data-detail-srv]');
            for (var sb = 0; sb < srvBtns.length; sb++) {
                srvBtns[sb].addEventListener('click', function (ev) {
                    activeChunkIdx = -1;
                    drawServer(parseInt(ev.currentTarget.getAttribute('data-detail-srv'), 10));
                    window.TVRemote.refreshFocus();
                });
            }

            var chunkBtns = surface.querySelectorAll('[data-ep-chunk]');
            for (var cb = 0; cb < chunkBtns.length; cb++) {
                chunkBtns[cb].addEventListener('click', function (ev) {
                    var cIdx = parseInt(ev.currentTarget.getAttribute('data-ep-chunk'), 10);
                    drawServer(srvIdx, cIdx);
                    var restoredChunk = surface.querySelector('[data-ep-chunk="' + cIdx + '"]');
                    if (restoredChunk) window.TVRemote.setFocus(restoredChunk);
                });
            }

            var sortBtn = document.getElementById('btn-portal-ep-sort');
            if (sortBtn) {
                sortBtn.addEventListener('click', function () {
                    portalEpSortDesc = !portalEpSortDesc;
                    drawServer(srvIdx, activeChunkIdx);
                    var restoredSort = document.getElementById('btn-portal-ep-sort');
                    if (restoredSort) window.TVRemote.setFocus(restoredSort);
                });
            }

            var epBtns = surface.querySelectorAll('[data-detail-ep]');
            for (var eb = 0; eb < epBtns.length; eb++) {
                epBtns[eb].addEventListener('click', function (ev) {
                    var chosenIdx = parseInt(ev.currentTarget.getAttribute('data-detail-ep'), 10);
                    var imported = window.TVResolver.importServerToLibrary(detail, srvIdx, null);
                    if (imported && imported.movie) {
                        selectedMovieId = imported.movie.id;
                        window.TVPlayer.openMovie(imported.movie.id, chosenIdx);
                    }
                });
            }

            if (typeof requestedChunkIdx !== 'number' && currentView === 'browser' && !modalOpen && !window.TVPlayer.isOpen()) {
                window.TVRemote.setFocus(playBtn);
            }
        }

        drawServer(activeSrvIdx);
    }

    function renderExternalWebsiteGateway(url) {
        var surface = showPortalSurface();
        if (!surface) return;
        var host = getHostname(url);
        var isPcMode = !window.tizen;

        document.getElementById('browser-status-msg').textContent = isPcMode
            ? ('Chưa bật dịch vụ Local Proxy (127.0.0.1:8123) trên máy tính — hãy chạy file start-pc-proxy.bat rồi bấm "Thử lại qua Local Proxy", hoặc mở cửa sổ riêng.')
            : ('Đang khởi động dịch vụ Local Proxy ngầm trên TV cho "' + host + '" — bấm "Thử lại qua Local Proxy" để mở ngay trong ứng dụng.');

        surface.innerHTML =
            '<div class="gateway-card">' +
                '<div class="gateway-icon">' + SVG_ICONS.tv + '</div>' +
                '<h2 style="font-size:26px;font-weight:800;">Mở Website: ' + escHtml(host) + '</h2>' +
                '<p style="color:#CBD5E1;font-size:16px;max-width:620px;line-height:1.55;">' +
                    'Trang <strong>' + escHtml(host) + '</strong> chặn nhúng trực tiếp bằng <code>X-Frame-Options</code>. ' +
                    (isPcMode
                        ? 'Trên máy tính (PC), hãy mở file <code>start-pc-proxy.bat</code> trong thư mục dự án rồi bấm <strong>Thử lại qua Local Proxy</strong> để xem ngay trong khung (trên TV Samsung dịch vụ này tự chạy ngầm trong gói <code>.wgt</code>):'
                        : 'Dịch vụ <strong>Local Proxy</strong> trên TV giúp gỡ chặn <code>X-Frame-Options</code> để xem ngay trong ứng dụng. Bấm nút bên dưới để kết nối lại hoặc mở trên trình duyệt độc lập:') +
                '</p>' +
                '<div class="gateway-actions" data-focus-row="gateway-cta">' +
                    '<button type="button" id="btn-gw-retry-proxy" class="btn-primary" data-focusable="true">' +
                        '<span class="btn-icon">' + SVG_ICONS.refresh + '</span>' +
                        '<span>Thử lại qua Local Proxy (Trong App)</span>' +
                    '</button>' +
                    '<button type="button" id="btn-gw-open-direct" class="btn-accent-outline" data-focusable="true">' +
                        '<span class="btn-icon">' + SVG_ICONS.compass + '</span>' +
                        '<span>Mở Cửa Sổ Trình Duyệt Riêng</span>' +
                    '</button>' +
                    '<button type="button" id="btn-gw-back-portal" class="btn-ghost" data-focusable="true">' +
                        '<span class="btn-icon">' + SVG_ICONS.flame + '</span>' +
                        '<span>Kho Phim HLS Trong App</span>' +
                    '</button>' +
                '</div>' +
            '</div>';

        var retryProxyBtn = document.getElementById('btn-gw-retry-proxy');
        retryProxyBtn.addEventListener('click', function () {
            window.TVResolver.ensureProxyReady(true).then(function (ok) {
                if (ok) {
                    navigateBrowserTo(url, false, 'proxy-web');
                } else {
                    showToast(isPcMode ? 'Chưa thấy Proxy ở cổng 8123 — hãy chạy start-pc-proxy.bat!' : 'Proxy đang khởi động, vui lòng thử lại sau 1 giây.');
                }
            });
        });
        document.getElementById('btn-gw-open-direct').addEventListener('click', function () {
            window.TVResolver.openWithoutIframe(url, 'samsung-browser');
        });
        document.getElementById('btn-gw-back-portal').addEventListener('click', function () {
            navigateBrowserTo('portal://phim-moi', true);
        });

        if (currentView === 'browser' && !modalOpen && !window.TVPlayer.isOpen()) {
            window.TVRemote.setFocus(retryProxyBtn);
        }
    }

    function renderBrowserShortcuts() {
        var wrap = document.getElementById('browser-quick-sites');
        if (!wrap) return;
        wrap.innerHTML = '';
        var sites = window.TVStorage.getWebsites();

        // Always pin built-in Kho Phim HLS, Hoạt Hình TM 4K (HHTM) & HHKungfu 3D shortcuts even if user deleted all custom websites
        var builtInPins = [
            { id: '__pin_portal_new__', name: 'Kho Phim Mới (HLS)', url: 'portal://phim-moi', icon: 'flame', color: '#E11D48' },
            { id: '__pin_hhtm__', name: 'Hoạt Hình TM 4K (HHTM)', url: 'portal://hhtm', icon: 'play', color: '#10B981' },
            { id: '__pin_hhkungfu__', name: 'Hoạt Hình 3D (HHKungfu)', url: 'portal://hhkungfu', icon: 'star', color: '#F59E0B' }
        ];
        var combined = [];
        var seenUrls = {};
        for (var p = 0; p < builtInPins.length; p++) {
            combined.push(builtInPins[p]);
            seenUrls[builtInPins[p].url.toLowerCase()] = true;
            if (builtInPins[p].url === 'portal://hhkungfu') {
                seenUrls['https://hhkungfu.ee'] = true;
            }
            if (builtInPins[p].url === 'portal://hhtm') {
                seenUrls['https://hhtm.shop'] = true;
            }
        }
        for (var s = 0; s < sites.length; s++) {
            var normKey = String(sites[s].url || '').toLowerCase().replace(/\/+$/, '');
            if (!seenUrls[normKey]) {
                seenUrls[normKey] = true;
                combined.push(sites[s]);
            }
        }

        for (var i = 0; i < combined.length; i++) {
            (function (site) {
                var chip = document.createElement('button');
                chip.type = 'button';
                chip.className = 'chip-btn';
                chip.setAttribute('data-focusable', 'true');
                chip.innerHTML =
                    '<span style="color:' + escHtml(site.color || '#F43F5E') + '">' + window.TVIcons.get(site.icon) + '</span>' +
                    '<span>' + escHtml(site.name) + '</span>';
                chip.addEventListener('click', function () {
                    if (site.id && site.id.indexOf('__pin_') !== 0) {
                        window.TVStorage.touchWebsite(site.id);
                    }
                    navigateBrowserTo(site.url, true);
                });
                wrap.appendChild(chip);
            })(combined[i]);
        }
    }

    function navigateBrowserTo(rawInput, pushHistory, forceMode) {
        var trimmed = String(rawInput || '').trim();
        if (!trimmed) {
            showToast('Vui lòng nhập tên phim hoặc địa chỉ URL');
            return;
        }

        // 1. Built-in Cinema Portal routes (portal://phim-moi, portal://hhkungfu, portal://movie/<slug>, portal://search/<q>, portal://search-hhkungfu/<q>)
        if (/^portal:\/\//i.test(trimmed)) {
            var route = trimmed.replace(/^portal:\/\//i, '');
            var urlInputEl = document.getElementById('browser-url-input');
            var insiteInputEl = document.getElementById('browser-insite-input');

            if (route.indexOf('search-hhkungfu/') === 0) {
                var hhkQ = decodeURIComponent(route.slice('search-hhkungfu/'.length));
                if (insiteInputEl && document.activeElement !== insiteInputEl) insiteInputEl.value = hhkQ;
                syncInSiteSearchContext('portal://hhkungfu');
            } else if (route.indexOf('search-hhtm/') === 0) {
                var hhtmQ = decodeURIComponent(route.slice('search-hhtm/'.length));
                if (insiteInputEl && document.activeElement !== insiteInputEl) insiteInputEl.value = hhtmQ;
                syncInSiteSearchContext('portal://hhtm');
            } else if (route.indexOf('search/') === 0) {
                var portalQ = decodeURIComponent(route.slice(7));
                if (insiteInputEl && document.activeElement !== insiteInputEl) insiteInputEl.value = portalQ;
                syncInSiteSearchContext('portal://phim-moi');
            } else if (route === 'hhkungfu') {
                activeExternalWebUrl = 'https://hhkungfu.ee';
                if (document.activeElement !== urlInputEl) urlInputEl.value = 'https://hhkungfu.ee';
                if (insiteInputEl && document.activeElement !== insiteInputEl) insiteInputEl.value = '';
                syncInSiteSearchContext('portal://hhkungfu');
            } else if (route === 'hhtm') {
                activeExternalWebUrl = 'https://hhtm.shop';
                if (document.activeElement !== urlInputEl) urlInputEl.value = 'https://hhtm.shop';
                if (insiteInputEl && document.activeElement !== insiteInputEl) insiteInputEl.value = '';
                syncInSiteSearchContext('portal://hhtm');
            } else {
                if (document.activeElement !== urlInputEl) urlInputEl.value = '';
                if (insiteInputEl && document.activeElement !== insiteInputEl) insiteInputEl.value = '';
                syncInSiteSearchContext(trimmed);
            }
            syncOmniboxIndicator(urlInputEl ? urlInputEl.value : '');

            window.TVStorage.saveBrowserUrl(trimmed);
            if (pushHistory) {
                browserHistory = browserHistory.slice(0, browserIndex + 1);
                browserHistory.push(trimmed);
                browserIndex = browserHistory.length - 1;
            }
            syncBrowserNavButtonsState();
            if (route.indexOf('movie/') === 0) {
                var slug = route.slice(6);
                var detailToken = ++portalRequestToken;
                var s = showPortalSurface();
                if (s) {
                    s.innerHTML =
                        '<div class="state-panel">' +
                            '<div class="spinner-ring"></div>' +
                            '<div class="state-title">Đang tải thông tin phim &amp; danh sách tập...</div>' +
                        '</div>';
                }
                window.TVResolver.fetchMovieDetail(slug).then(function (detail) {
                    if (detailToken !== portalRequestToken) return;
                    if (detail) {
                        renderPortalMovieDetail(detail, null, '', '');
                    } else if (s) {
                        s.innerHTML =
                            '<div class="state-panel state-panel--error">' +
                                '<div class="state-icon-ring">' + SVG_ICONS.wifiOff + '</div>' +
                                '<div class="state-title">Không thể tải chi tiết bộ phim này</div>' +
                                '<p class="state-desc">Kết nối mạng bị gián đoạn hoặc máy chủ nguồn phim đang bận. Bạn có thể bấm Thử lại hoặc quay về Kho Phim.</p>' +
                                '<div class="state-actions">' +
                                    '<button type="button" id="btn-detail-err-retry" class="btn-primary" data-focusable="true">' +
                                        '<span class="btn-icon">' + SVG_ICONS.refresh + '</span><span>Thử tải lại phim</span>' +
                                    '</button>' +
                                    '<button type="button" id="btn-detail-err-back" class="btn-ghost" data-focusable="true">' +
                                        '<span class="btn-icon">' + SVG_ICONS.arrowLeft + '</span><span>Quay về Kho Phim</span>' +
                                    '</button>' +
                                '</div>' +
                            '</div>';
                        var rBtn = document.getElementById('btn-detail-err-retry');
                        if (rBtn) {
                            rBtn.addEventListener('click', function () {
                                navigateBrowserTo('portal://movie/' + slug, false);
                            });
                            window.TVRemote.setFocus(rBtn);
                        }
                        var bBtn = document.getElementById('btn-detail-err-back');
                        if (bBtn) {
                            bBtn.addEventListener('click', function () {
                                navigateBrowserTo('portal://phim-moi', true);
                            });
                        }
                    }
                });
                return;
            }
            if (route.indexOf('search-hhkungfu/') === 0) {
                renderPortalCategoryView('hhkungfu', 1, decodeURIComponent(route.slice('search-hhkungfu/'.length)));
                return;
            }
            if (route.indexOf('search-hhtm/') === 0) {
                renderPortalCategoryView('hhtm', 1, decodeURIComponent(route.slice('search-hhtm/'.length)));
                return;
            }
            if (route.indexOf('search/') === 0) {
                var q = decodeURIComponent(route.slice(7));
                renderPortalCategoryView('phim-moi', 1, q);
                return;
            }
            renderPortalCategoryView(route || 'phim-moi', portalPageByCat[route] || 1, null);
            return;
        }

        // 1b. Native 10-Foot CAPTCHA-Free Web Search route (`websearch://<query>`)
        if (window.TVResolver && window.TVResolver.isWebSearchRoute && window.TVResolver.isWebSearchRoute(trimmed)) {
            var wsQuery = window.TVResolver.extractWebSearchQuery(trimmed);
            var urlBarEl = document.getElementById('browser-url-input');
            if (urlBarEl && document.activeElement !== urlBarEl) {
                urlBarEl.value = wsQuery;
            }
            syncOmniboxIndicator(wsQuery);
            syncInSiteSearchContext(trimmed);

            detectedVideoUrl = '';
            document.getElementById('browser-video-btn-label').textContent = 'Video Mode';
            window.TVStorage.saveBrowserUrl(trimmed);

            if (pushHistory) {
                browserHistory = browserHistory.slice(0, browserIndex + 1);
                browserHistory.push(trimmed);
                browserIndex = browserHistory.length - 1;
            }
            syncBrowserNavButtonsState();
            renderWebSearchResultsView(wsQuery);
            return;
        }

        // 2. Smart Omnibox Classification: HTTP/Web URL vs Internet Web Search!
        var omni = (window.TVResolver && typeof window.TVResolver.classifyOmniboxInput === 'function')
            ? window.TVResolver.classifyOmniboxInput(trimmed)
            : null;

        if (omni && omni.kind === 'search') {
            var urlBarSearchEl = document.getElementById('browser-url-input');
            if (urlBarSearchEl) {
                urlBarSearchEl.value = omni.query;
            }
            navigateBrowserTo(omni.url, pushHistory);
            return;
        }

        var clean = (omni && omni.url) ? omni.url : window.TVStorage.normalizeUrl(trimmed);
        if (!clean) {
            showToast('Vui lòng nhập địa chỉ URL hợp lệ');
            return;
        }

        var intent = window.TVResolver ? window.TVResolver.parseMovieIntent(clean) : null;

        activeExternalWebUrl = clean;
        document.getElementById('browser-url-input').value = clean;
        syncOmniboxIndicator(clean);
        syncInSiteSearchContext(clean);

        // 3. Direct HTML5 / HLS video stream URL (.mp4, .m3u8, .webm)
        if (isDirectVideoStreamUrl(clean)) {
            detectedVideoUrl = clean;
            document.getElementById('browser-video-btn-label').textContent = 'Phát Video Ngay';
            window.TVPlayer.openDirectUrl(clean, getHostname(clean) + ' Stream');
            return;
        }

        detectedVideoUrl = '';
        document.getElementById('browser-video-btn-label').textContent = 'Video Mode';
        window.TVStorage.saveBrowserUrl(clean);

        if (pushHistory) {
            browserHistory = browserHistory.slice(0, browserIndex + 1);
            browserHistory.push(clean);
            browserIndex = browserHistory.length - 1;
        }
        syncBrowserNavButtonsState();

        // 3b. Google Search URL -> open directly via Proxy or embeddable Google frame (never intercept as movie slug!)
        if (window.TVResolver && window.TVResolver.isGoogleSearchUrl && window.TVResolver.isGoogleSearchUrl(clean)) {
            openUrlViaLocalProxyOrGateway(clean, null);
            return;
        }

        var isSiteSearchQueryUrl = /[?&](q|s|search|search_query|keyword|k|tu-khoa)=/i.test(clean) ||
            /\/(search|tim-kiem)(\/|$|\?)/i.test(clean);

        // 4. HHKungfu 3D Native TV Source Adapter (Hướng 1 — zero ads, full D-pad & 1080P/4K servers!)
        if (!isSiteSearchQueryUrl && forceMode !== 'proxy-web' && forceMode !== true && window.TVResolver && typeof window.TVResolver.parseHHKungfuUrl === 'function') {
            var hhkRoute = window.TVResolver.parseHHKungfuUrl(clean);
            if (hhkRoute) {
                if (hhkRoute.type === 'home') {
                    syncInSiteSearchContext('portal://hhkungfu');
                    renderPortalCategoryView('hhkungfu', 1, null);
                    return;
                }
                if (hhkRoute.type === 'movie' && hhkRoute.movieSlug) {
                    var hhkSurface = showPortalSurface();
                    if (hhkSurface) {
                        hhkSurface.innerHTML = '<div class="empty-state-box">Đang tải trọn bộ tập phim <strong>HHKungfu 3D</strong>...</div>';
                    }
                    window.TVResolver.fetchHHKungfuDetail(hhkRoute.movieSlug).then(function (detail) {
                        if (detail && detail.servers && detail.servers.length > 0) {
                            renderPortalMovieDetail(detail, hhkRoute.episodeNumber, '', clean);
                        } else {
                            openUrlViaLocalProxyOrGateway(clean, intent);
                        }
                    });
                    return;
                }
            }
        }

        // 4b. HHTM (hhtm.shop) 4K Thuyết Minh & Vietsub Native TV Source Adapter (zero ads, direct 4K HLS & HD MP4!)
        if (!isSiteSearchQueryUrl && forceMode !== 'proxy-web' && forceMode !== true && window.TVResolver && typeof window.TVResolver.parseHhtmUrl === 'function') {
            var hhtmRoute = window.TVResolver.parseHhtmUrl(clean);
            if (hhtmRoute) {
                if (hhtmRoute.type === 'home') {
                    syncInSiteSearchContext('portal://hhtm');
                    renderPortalCategoryView('hhtm', 1, null);
                    return;
                }
                if (hhtmRoute.type === 'movie' && hhtmRoute.movieSlug) {
                    var hhtmSurface = showPortalSurface();
                    if (hhtmSurface) {
                        hhtmSurface.innerHTML = '<div class="empty-state-box">Đang tải trọn bộ tập phim <strong>Thuyết Minh &amp; Vietsub 4K (HHTM)</strong>...</div>';
                    }
                    window.TVResolver.fetchHhtmDetail(hhtmRoute.movieSlug, hhtmRoute.watchUrl).then(function (detail) {
                        if (detail && detail.servers && detail.servers.length > 0) {
                            renderPortalMovieDetail(detail, hhtmRoute.episodeNumber, hhtmRoute.preferAudio || 'thuyet-minh', clean);
                        } else {
                            openUrlViaLocalProxyOrGateway(clean, intent);
                        }
                    });
                    return;
                }
            }
        }

        // 5. Explicit forceMode === 'proxy-web' or in-site search URL
        if (forceMode === 'proxy-web' || isSiteSearchQueryUrl) {
            openUrlViaLocalProxyOrGateway(clean, intent);
            return;
        }

        // 6. Explicit embed player URL or user requested raw unproxied iframe
        if (forceMode === true || (window.TVResolver && window.TVResolver.isLikelyEmbeddableIframeUrl(clean))) {
            renderSmartAntiBlockBanner(clean, intent);
            showIframeSurface(clean, false);
            return;
        }

        // 7. External movie URL with movie slug (e.g. vn2e.my/xem/phim-...) -> Try Native HLS/3D Match first, fallback to Local Proxy!
        //    Skip PhimAPI hijack for known general video/streaming platforms (e.g. dailymotion.com, youtube.com, tv360.vn) so they open directly via Local Proxy.
        var isGeneralWebPlatform = /(^|\.)(dailymotion\.com|youtube\.com|youtu\.be|vimeo\.com|tv360\.vn|fptplay\.vn|vieon\.vn|facebook\.com|tiktok\.com|bilibili\.tv|iq\.com|wetv\.vip|netflix\.com|wikipedia\.org|archive\.org)$/i.test(getHostname(clean));
        if (!isGeneralWebPlatform && intent && intent.keyword && intent.keyword.length >= 2 && window.TVResolver) {
            var surface = showPortalSurface();
            if (surface) {
                surface.innerHTML = '<div class="empty-state-box">Đang phân tích link <strong>' + escHtml(getHostname(clean)) + '</strong>...</div>';
            }
            window.TVResolver.searchCatalog(intent.keyword, 6).then(function (items) {
                if (!items || items.length === 0) return null;
                return window.TVResolver.fetchMovieDetail(items[0].slug);
            }).then(function (detail) {
                if (detail && detail.servers && detail.servers.length > 0) {
                    renderPortalMovieDetail(detail, intent.episodeNumber, intent.preferAudio, clean);
                } else {
                    openUrlViaLocalProxyOrGateway(clean, intent);
                }
            });
            return;
        }

        // 8. General website homepage (any site!) -> Open directly inside app via Local Proxy + Virtual Cursor!
        openUrlViaLocalProxyOrGateway(clean, intent);
    }

    function openUrlViaLocalProxyOrGateway(cleanUrl, intent) {
        var isGoogle = window.TVResolver && window.TVResolver.isGoogleSearchUrl && window.TVResolver.isGoogleSearchUrl(cleanUrl);
        if (!window.TVResolver || typeof window.TVResolver.ensureProxyReady !== 'function') {
            if (isGoogle) {
                var b0 = document.getElementById('browser-smart-banner');
                if (b0) b0.classList.add('is-hidden');
                document.getElementById('browser-status-msg').textContent = 'Đang hiển thị Tìm kiếm Google trực tiếp trong trình duyệt.';
                showIframeSurface(cleanUrl, false);
                return;
            }
            renderExternalWebsiteGateway(cleanUrl);
            return;
        }
        window.TVResolver.ensureProxyReady(false).then(function (isProxyUp) {
            if (isProxyUp) {
                var proxied = window.TVResolver.getProxiedPageUrl(cleanUrl);
                var banner = document.getElementById('browser-smart-banner');
                if (banner) banner.classList.add('is-hidden');
                document.getElementById('browser-status-msg').textContent =
                    'Đang mở "' + getHostname(cleanUrl) + '" qua Local Proxy (đã gỡ X-Frame-Options) • Dùng 4 phím mũi tên di chuyển Chuột ảo TV, OK để bấm, Back để về thanh công cụ.';
                showIframeSurface(proxied, true);
            } else if (isGoogle) {
                var b1 = document.getElementById('browser-smart-banner');
                if (b1) b1.classList.add('is-hidden');
                document.getElementById('browser-status-msg').textContent =
                    'Đang hiển thị kết quả Tìm kiếm Google trực tiếp trong khung trình duyệt.';
                showIframeSurface(cleanUrl, false);
            } else {
                renderExternalWebsiteGateway(cleanUrl);
            }
        });
    }

    function renderSmartAntiBlockBanner(url, intent) {
        var banner = document.getElementById('browser-smart-banner');
        if (!banner) return;
        banner.classList.remove('is-hidden');

        var host = getHostname(url);
        var hasKeyword = intent && intent.keyword && intent.keyword.length >= 2;

        banner.innerHTML =
            '<div class="smart-resolve-info">' +
                '<div style="color:#38BDF8;">' + SVG_ICONS.info + '</div>' +
                '<div>' +
                    '<div class="smart-resolve-title">' +
                        (hasKeyword
                            ? ('Đang dò nguồn phát HLS trực tiếp cho "' + escHtml(intent.keyword) + '"...')
                            : ('Trang "' + escHtml(host) + '" từ chối kết nối trong khung nhúng?')) +
                    '</div>' +
                    '<div class="smart-resolve-sub">Nhiều web phim chặn nhúng iframe (X-Frame-Options: DENY). Bạn có thể phát luồng HLS trực tiếp hoặc mở ngoài khung nhúng:</div>' +
                '</div>' +
            '</div>' +
            '<div class="smart-resolve-actions">' +
                '<button type="button" id="btn-smart-find-hls" class="btn-primary btn-sm" data-focusable="true">' +
                    '<span class="btn-icon">' + SVG_ICONS.film + '</span><span>Tìm Phim HLS Trực Tiếp</span>' +
                '</button>' +
                '<button type="button" id="btn-smart-open-ext" class="btn-accent-outline btn-sm" data-focusable="true">' +
                    '<span class="btn-icon">' + SVG_ICONS.tv + '</span><span>Mở Ngoài Iframe</span>' +
                '</button>' +
            '</div>';

        document.getElementById('btn-smart-find-hls').addEventListener('click', function () {
            openOnlineSearchModal(hasKeyword ? url : '');
        });
        document.getElementById('btn-smart-open-ext').addEventListener('click', function () {
            openExternalLaunchModal(url);
        });

        if (!hasKeyword || !window.TVResolver) return;

        window.TVResolver.searchCatalog(intent.keyword, 5).then(function (items) {
            if (!items || items.length === 0) return;
            return window.TVResolver.fetchMovieDetail(items[0].slug);
        }).then(function (detail) {
            if (!detail || !detail.servers || detail.servers.length === 0) return;
            // Ensure user hasn't navigated away from this URL
            if (document.getElementById('browser-url-input').value !== url) return;

            var srvIdx = window.TVResolver.pickBestServerIndex(detail.servers, intent.preferAudio);
            var srv = detail.servers[srvIdx];
            var epIdx = window.TVResolver.findEpisodeIndexByNumber(srv.episodes, intent.episodeNumber);
            var targetEp = srv.episodes[epIdx] || srv.episodes[0];

            banner.innerHTML =
                '<div class="smart-resolve-info">' +
                    '<div class="smart-resolve-thumb">' +
                        createPosterHtml(detail.name, detail.poster, '#E11D48') +
                    '</div>' +
                    '<div style="min-width:0;">' +
                        '<div class="smart-resolve-title">Đã tìm thấy nguồn HLS không bị chặn: ' + escHtml(detail.name) + ' (' + escHtml(detail.episodeCurrent || (srv.episodes.length + ' tập')) + ')</div>' +
                        '<div class="smart-resolve-sub">Khớp tự động: <strong>' + escHtml(targetEp.name) + ' • ' + escHtml(srv.serverName) + '</strong> — Phát toàn màn hình không quảng cáo, có lưu tiến độ &amp; Auto Next!</div>' +
                    '</div>' +
                '</div>' +
                '<div class="smart-resolve-actions">' +
                    '<button type="button" id="btn-smart-play-now" class="btn-primary btn-sm" data-focusable="true">' +
                        '<span class="btn-icon">' + SVG_ICONS.play + '</span>' +
                        '<span>Phát ngay ' + escHtml(targetEp.name) + ' (' + escHtml(srv.serverName) + ')</span>' +
                    '</button>' +
                    '<button type="button" id="btn-smart-pick-srv" class="btn-ghost btn-sm" data-focusable="true">' +
                        '<span class="btn-icon">' + SVG_ICONS.list + '</span><span>Chọn Server / Tập (' + detail.servers.length + ')</span>' +
                    '</button>' +
                    '<button type="button" id="btn-smart-open-ext2" class="btn-accent-outline btn-sm" data-focusable="true">' +
                        '<span class="btn-icon">' + SVG_ICONS.tv + '</span><span>Mở Web Gốc</span>' +
                    '</button>' +
                '</div>';

            var playNowBtn = document.getElementById('btn-smart-play-now');
            playNowBtn.addEventListener('click', function () {
                var imported = window.TVResolver.importServerToLibrary(detail, srvIdx, intent.episodeNumber);
                if (imported && imported.movie) {
                    selectedMovieId = imported.movie.id;
                    showToast('Đã lưu ' + imported.movie.episodes.length + ' tập vào Tủ phim & bắt đầu phát!');
                    window.TVPlayer.openMovie(imported.movie.id, imported.episodeIndex);
                }
            });
            document.getElementById('btn-smart-pick-srv').addEventListener('click', function () {
                openServerPickerModal(detail, intent.episodeNumber, intent.preferAudio);
            });
            document.getElementById('btn-smart-open-ext2').addEventListener('click', function () {
                openExternalLaunchModal(url);
            });

            if (currentView === 'browser' && !modalOpen && !window.TVPlayer.isOpen()) {
                window.TVRemote.setFocus(playNowBtn);
            }
        });
    }

    function openExternalLaunchModal(url) {
        var clean = window.TVStorage.normalizeUrl(url || document.getElementById('browser-url-input').value);
        if (!clean) {
            showToast('Chưa có địa chỉ website để mở');
            return;
        }
        openModal({
            title: 'Xử lý trang web từ chối kết nối (' + getHostname(clean) + ')',
            bodyHtml:
                '<p style="font-size:16px;color:#E2E8F0;line-height:1.55;">Các trang phim như <strong>' + escHtml(getHostname(clean)) + '</strong> bật bảo mật <code>X-Frame-Options: DENY</code> để chặn hiển thị bên trong khung nhúng <code>&lt;iframe&gt;</code>.</p>' +
                '<p style="font-size:15px;color:#94A3B8;">Chọn 1 trong 2 cách sau để xem bình thường trên TV Samsung:</p>',
            buttons: [
                { label: 'Đóng', className: 'btn-ghost' },
                {
                    label: 'Tìm nguồn HLS phát trong App',
                    className: 'btn-accent-outline',
                    onClick: function () {
                        closeModal();
                        openOnlineSearchModal(clean);
                    }
                },
                {
                    label: 'Mở Trực Tiếp Không Qua Iframe',
                    className: 'btn-primary',
                    autofocus: true,
                    onClick: function () {
                        closeModal();
                        window.TVResolver.openWithoutIframe(clean, 'samsung-browser');
                    }
                }
            ]
        });
    }

    function openOnlineSearchModal(initialRaw) {
        var intent = window.TVResolver ? window.TVResolver.parseMovieIntent(initialRaw || '') : null;
        var defaultKeyword = (intent && intent.keyword) ? intent.keyword : String(initialRaw || '').trim();
        var preferEp = intent ? intent.episodeNumber : null;
        var preferAudio = intent ? intent.preferAudio : '';

        openModal({
            title: 'Tìm & Nhập Phim Online HLS (Không bị chặn Iframe)',
            bodyHtml:
                '<p style="font-size:14px;color:#CBD5E1;">Nhập tên bộ phim (VD: <strong>Phó Sơn Hải</strong>) hoặc dán bất kỳ đường link web phim nào bị từ chối kết nối — ứng dụng sẽ tự lấy đủ danh sách tập HLS (<code>.m3u8</code>) Vietsub / Thuyết Minh:</p>' +
                '<form id="modal-hls-form" action="javascript:void(0);" style="display:flex;gap:10px;" data-focus-row="hls-search-bar">' +
                    '<input id="f-hls-query" type="search" enterkeyhint="search" class="tv-input" data-focusable="true" data-autofocus="true" placeholder="Gõ tên phim rồi ấn Xong để tự tìm ngay..." value="' + escHtml(defaultKeyword) + '" />' +
                    '<button type="button" id="btn-hls-do-search" class="btn-primary btn-compact" data-focusable="true">Tìm kiếm</button>' +
                '</form>' +
                '<div id="hls-search-results" class="online-results-list">' +
                    '<div class="empty-state-box" style="padding:22px;">Nhập tên phim rồi bấm <strong>Tìm kiếm</strong> để lấy nguồn phát trực tiếp.</div>' +
                '</div>',
            onMount: function () {
                var qInput = document.getElementById('f-hls-query');
                var searchBtn = document.getElementById('btn-hls-do-search');
                var resultsBox = document.getElementById('hls-search-results');

                function runSearch(shouldAutoFocusFirst) {
                    var val = qInput.value.trim();
                    var parsed = window.TVResolver.parseMovieIntent(val);
                    var kw = (parsed && parsed.keyword) ? parsed.keyword : val;
                    if (parsed && parsed.episodeNumber) preferEp = parsed.episodeNumber;
                    if (parsed && parsed.preferAudio) preferAudio = parsed.preferAudio;

                    if (!kw || kw.length < 2) {
                        showToast('Hãy nhập ít nhất 2 ký tự tên phim');
                        return;
                    }
                    resultsBox.innerHTML = '<div class="empty-state-box" style="padding:22px;">Đang tìm nguồn HLS cho "' + escHtml(kw) + '"...</div>';

                    window.TVResolver.searchCatalog(kw, 10).then(function (list) {
                        if (!list || list.length === 0) {
                            resultsBox.innerHTML = '<div class="empty-state-box" style="padding:22px;">Không tìm thấy phim khớp với "' + escHtml(kw) + '". Hãy thử gõ tên ngắn gọn hơn.</div>';
                            return;
                        }
                        resultsBox.innerHTML = '';
                        for (var i = 0; i < list.length; i++) {
                            (function (item) {
                                var btn = document.createElement('button');
                                btn.type = 'button';
                                btn.className = 'online-result-item';
                                btn.setAttribute('data-focusable', 'true');
                                btn.innerHTML =
                                    '<div class="online-result-left">' +
                                        '<div class="online-result-poster">' + createPosterHtml(item.name, item.poster, '#E11D48') + '</div>' +
                                        '<div style="min-width:0;">' +
                                            '<div style="font-weight:700;font-size:17px;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(item.name) + '</div>' +
                                            '<div style="font-size:13px;color:#94A3B8;">' +
                                                escHtml([item.year, item.episodeCurrent, item.lang, item.quality].filter(Boolean).join(' • ')) +
                                            '</div>' +
                                        '</div>' +
                                    '</div>' +
                                    '<span class="setting-value-pill is-on">Chọn phim</span>';

                                btn.addEventListener('click', function () {
                                    btn.querySelector('.setting-value-pill').textContent = 'Đang tải tập...';
                                    window.TVResolver.fetchMovieDetail(item.slug).then(function (detail) {
                                        if (!detail || !detail.servers || detail.servers.length === 0) {
                                            showToast('Chưa lấy được danh sách tập cho phim này');
                                            return;
                                        }
                                        closeModal();
                                        openServerPickerModal(detail, preferEp, preferAudio);
                                    });
                                });
                                resultsBox.appendChild(btn);
                            })(list[i]);
                        }
                        var firstResult = resultsBox.querySelector('.online-result-item');
                        var activeTag = document.activeElement ? document.activeElement.tagName.toUpperCase() : '';
                        if (firstResult && (shouldAutoFocusFirst !== false || (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA'))) {
                            window.TVRemote.setFocus(firstResult);
                        }
                    });
                }

                searchBtn.addEventListener('click', function () { runSearch(true); });
                var modalForm = document.getElementById('modal-hls-form');
                if (modalForm) {
                    modalForm.addEventListener('submit', function (e) {
                        e.preventDefault();
                        try { qInput.blur(); } catch (err) {}
                        runSearch(true);
                    });
                }
                bindSamsungSmartSearchInput(qInput, {
                    onSubmit: function () {
                        runSearch(true);
                    },
                    onLiveType: function () {
                        runSearch(false);
                    }
                });

                if (defaultKeyword && defaultKeyword.length >= 2) {
                    runSearch(true);
                }
            },
            buttons: [
                { label: 'Đóng', className: 'btn-ghost' }
            ]
        });
    }

    function openServerPickerModal(detail, preferEpisodeNum, preferAudio) {
        var bestIdx = window.TVResolver.pickBestServerIndex(detail.servers, preferAudio);
        var rowsHtml = '';

        for (var i = 0; i < detail.servers.length; i++) {
            var s = detail.servers[i];
            var epIdx = window.TVResolver.findEpisodeIndexByNumber(s.episodes, preferEpisodeNum);
            var epLabel = s.episodes[epIdx] ? s.episodes[epIdx].name : s.episodes[0].name;
            rowsHtml +=
                '<button type="button" class="online-result-item" data-focusable="true"' + (i === bestIdx ? ' data-autofocus="true"' : '') + ' data-srv-idx="' + i + '">' +
                    '<div>' +
                        '<div style="font-weight:800;font-size:18px;color:#FFFFFF;">Bản ' + escHtml(s.serverName) + ' (' + s.episodes.length + ' tập)</div>' +
                        '<div style="font-size:14px;color:#CBD5E1;">Lưu toàn bộ ' + s.episodes.length + ' tập vào Tủ phim &amp; phát ngay từ <strong>' + escHtml(epLabel) + '</strong></div>' +
                    '</div>' +
                    '<span class="setting-value-pill is-on">▶ Phát &amp; Lưu</span>' +
                '</button>';
        }

        openModal({
            title: detail.name + ' — Chọn bản phát HLS',
            bodyHtml:
                '<p style="font-size:14px;color:#94A3B8;">' + escHtml(detail.description ? detail.description.slice(0, 200) + '...' : detail.originName) + '</p>' +
                '<div class="online-results-list">' + rowsHtml + '</div>',
            onMount: function (body) {
                var btns = body.querySelectorAll('[data-srv-idx]');
                for (var j = 0; j < btns.length; j++) {
                    btns[j].addEventListener('click', function (e) {
                        var idx = parseInt(e.currentTarget.getAttribute('data-srv-idx'), 10);
                        var res = window.TVResolver.importServerToLibrary(detail, idx, preferEpisodeNum);
                        closeModal();
                        if (res && res.movie) {
                            selectedMovieId = res.movie.id;
                            showToast('Đã nhập ' + res.movie.episodes.length + ' tập "' + res.movie.title + '"!');
                            window.TVPlayer.openMovie(res.movie.id, res.episodeIndex);
                        }
                    });
                }
            },
            buttons: [
                { label: 'Hủy', className: 'btn-ghost' }
            ]
        });
    }

    function inspectIframeForHtml5Video() {
        var iframe = document.getElementById('browser-iframe');
        try {
            var doc = iframe.contentDocument || (iframe.contentWindow && iframe.contentWindow.document);
            if (doc) {
                var vid = doc.querySelector('video');
                if (vid) {
                    var src = vid.currentSrc || vid.src;
                    if (!src) {
                        var sourceEl = vid.querySelector('source');
                        if (sourceEl) src = sourceEl.src;
                    }
                    if (src && /^https?:\/\//i.test(src)) {
                        detectedVideoUrl = src;
                        document.getElementById('browser-video-btn-label').textContent = 'Phát Video Đã Tìm Thấy';
                        document.getElementById('browser-status-msg').textContent =
                            'Đã phát hiện video HTML5 tương thích trên trang! Bấm "Phát Video Đã Tìm Thấy" để xem toàn màn hình.';
                    }
                }
            }
        } catch (err) {
            // Cross-origin frame security — normal for external domains (Section 10)
        }
    }

    function openWebsiteInBrowser(site) {
        if (!site) return;
        window.TVStorage.touchWebsite(site.id);
        switchView('browser', false);
        navigateBrowserTo(site.url, true);
        setTimeout(function () {
            window.TVRemote.setFocus(document.getElementById('btn-browser-video-mode'));
        }, 30);
    }

    function openDirectVideoPromptModal(prefillUrl) {
        var currentUrl = prefillUrl || detectedVideoUrl || document.getElementById('browser-url-input').value || '';
        var startVal = isDirectVideoStreamUrl(currentUrl) ? currentUrl : '';

        openModal({
            title: 'Chuyển sang Chế độ Xem Video (Video Mode)',
            bodyHtml:
                '<p style="font-size:15px;color:#CBD5E1;">Nhập hoặc dán địa chỉ luồng video HTML5 (<code>.mp4</code>, <code>.m3u8</code>, <code>.webm</code>) để mở trình phát toàn màn hình có lưu tiến độ và điều khiển bằng Remote Samsung:</p>' +
                '<div class="form-field">' +
                    '<label class="form-label" for="direct-video-title">Tên phim / tiêu đề hiển thị</label>' +
                    '<input id="direct-video-title" type="text" class="tv-input" data-focusable="true" placeholder="Ví dụ: Phim hành động Tập 1" value="' + escHtml(getHostname(currentUrl) || 'Video Trực Tuyến') + '" />' +
                '</div>' +
                '<div class="form-field">' +
                    '<label class="form-label" for="direct-video-url">Địa chỉ Video URL (.mp4 / .m3u8)</label>' +
                    '<input id="direct-video-url" type="url" class="tv-input" data-focusable="true" data-autofocus="true" placeholder="https://example.com/video/tap-1.m3u8" value="' + escHtml(startVal) + '" />' +
                '</div>',
            buttons: [
                { label: 'Đóng', className: 'btn-ghost' },
                {
                    label: 'Phát Toàn Màn Hình',
                    className: 'btn-primary',
                    onClick: function () {
                        var title = document.getElementById('direct-video-title').value.trim() || 'Video Trực Tuyến';
                        var vUrl = window.TVStorage.normalizeUrl(document.getElementById('direct-video-url').value);
                        if (!vUrl) {
                            showToast('Vui lòng nhập URL video (.mp4 hoặc .m3u8)');
                            return;
                        }
                        closeModal();
                        window.TVPlayer.openDirectUrl(vUrl, title);
                    }
                }
            ]
        });
    }

    function openSaveLinkToEpisodeModal(prefillUrl) {
        var movies = window.TVStorage.getMovies();
        var selectedTargetId = movies.length > 0 ? movies[0].id : '__new__';
        var defaultUrl = isDirectVideoStreamUrl(prefillUrl) ? prefillUrl : '';

        var choicesHtml = '';
        for (var i = 0; i < movies.length; i++) {
            var isFirst = movies[i].id === selectedTargetId;
            choicesHtml +=
                '<button type="button" class="tv-choice-pill' + (isFirst ? ' is-selected' : '') + '" data-focusable="true" data-quick-movie-id="' + escHtml(movies[i].id) + '">' +
                    escHtml(movies[i].title) + ' (' + movies[i].episodes.length + ' tập)' +
                '</button>';
        }
        choicesHtml +=
            '<button type="button" class="tv-choice-pill' + (selectedTargetId === '__new__' ? ' is-selected' : '') + '" data-focusable="true" data-quick-movie-id="__new__">' +
                '+ Tạo bộ phim mới...' +
            '</button>';

        openModal({
            title: 'Lưu Link Video vào Danh sách Tập phim',
            bodyHtml:
                '<div class="form-field">' +
                    '<span class="form-label">Chọn bộ phim (Dùng phím mũi tên + OK trên Remote)</span>' +
                    '<div id="quick-ep-movie-choices" class="tv-choice-grid" data-focus-row="quick-movie-pick">' + choicesHtml + '</div>' +
                '</div>' +
                '<div id="quick-new-movie-wrap" class="form-field' + (selectedTargetId === '__new__' ? '' : ' is-hidden') + '">' +
                    '<label class="form-label" for="quick-new-movie-title">Tên bộ phim mới *</label>' +
                    '<input id="quick-new-movie-title" type="text" class="tv-input" data-focusable="true" placeholder="Nhập tên bộ phim..." />' +
                '</div>' +
                '<div class="form-field">' +
                    '<label class="form-label" for="quick-ep-name">Tên tập phim</label>' +
                    '<input id="quick-ep-name" type="text" class="tv-input" data-focusable="true" placeholder="Ví dụ: Tập 1" value="Tập 1" />' +
                '</div>' +
                '<div class="form-field">' +
                    '<label class="form-label" for="quick-ep-url">Địa chỉ Video (.mp4 / .m3u8)</label>' +
                    '<input id="quick-ep-url" type="url" class="tv-input" data-focusable="true" data-autofocus="true" placeholder="https://..." value="' + escHtml(defaultUrl) + '" />' +
                '</div>',
            onMount: function (body) {
                var wrap = document.getElementById('quick-new-movie-wrap');
                var choiceBtns = body.querySelectorAll('[data-quick-movie-id]');
                function sync() {
                    wrap.classList.toggle('is-hidden', selectedTargetId !== '__new__');
                    for (var b = 0; b < choiceBtns.length; b++) {
                        var match = choiceBtns[b].getAttribute('data-quick-movie-id') === selectedTargetId;
                        choiceBtns[b].classList.toggle('is-selected', match);
                    }
                    var m = window.TVStorage.getMovieById(selectedTargetId);
                    if (m) {
                        document.getElementById('quick-ep-name').value = 'Tập ' + (m.episodes.length + 1);
                    } else {
                        document.getElementById('quick-ep-name').value = 'Tập 1';
                    }
                }
                for (var c = 0; c < choiceBtns.length; c++) {
                    choiceBtns[c].addEventListener('click', function (ev) {
                        selectedTargetId = ev.currentTarget.getAttribute('data-quick-movie-id');
                        sync();
                    });
                }
                sync();
            },
            buttons: [
                { label: 'Hủy', className: 'btn-ghost' },
                {
                    label: 'Lưu Tập Phim',
                    className: 'btn-primary',
                    onClick: function () {
                        var epName = document.getElementById('quick-ep-name').value.trim();
                        var epUrl = window.TVStorage.normalizeUrl(document.getElementById('quick-ep-url').value);
                        if (!epUrl) {
                            showToast('Vui lòng nhập địa chỉ URL video');
                            return;
                        }
                        var targetMovieId = selectedTargetId;
                        if (selectedTargetId === '__new__') {
                            var newTitle = document.getElementById('quick-new-movie-title').value.trim();
                            if (!newTitle) {
                                showToast('Vui lòng nhập tên bộ phim mới');
                                return;
                            }
                            var created = window.TVStorage.saveMovie({ title: newTitle, favorite: true });
                            targetMovieId = created.id;
                        }
                        window.TVStorage.saveEpisode(targetMovieId, { name: epName, url: epUrl });
                        selectedMovieId = targetMovieId;
                        closeModal();
                        showToast('Đã lưu ' + (epName || 'tập phim') + ' thành công!');
                    }
                }
            ]
        });
    }

    /* ==========================================================================
       7. MOVIES & EPISODE LIST MANAGER (Section 5)
       ========================================================================== */
    function renderMoviesView() {
        var allMovies = window.TVStorage.getMovies();
        var movies = movieFilterFavOnly
            ? allMovies.filter(function (m) { return !!m.favorite; })
            : allMovies;

        document.getElementById('btn-movies-filter-all').classList.toggle('is-selected', !movieFilterFavOnly);
        document.getElementById('btn-movies-filter-fav').classList.toggle('is-selected', movieFilterFavOnly);

        var listPanel = document.getElementById('movies-list-panel');
        var detailPanel = document.getElementById('movie-detail-panel');
        listPanel.innerHTML = '';

        if (movies.length === 0) {
            listPanel.innerHTML = '<div class="empty-state-box">Chưa có bộ phim nào trong danh mục này.</div>';
            detailPanel.innerHTML =
                '<div class="state-panel">' +
                    '<div class="state-icon-ring">' + SVG_ICONS.film + '</div>' +
                    '<div class="state-title">' + (movieFilterFavOnly ? 'Chưa có bộ phim yêu thích nào' : 'Tủ phim cá nhân đang trống') + '</div>' +
                    '<p class="state-desc">Bạn có thể tìm &amp; nhập trọn bộ phim Online (HLS) tự động hoặc tạo bộ phim thủ công để lưu tiến độ từng tập trên TV.</p>' +
                    '<div class="state-actions">' +
                        '<button type="button" id="btn-movies-empty-online" class="btn-primary" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.compass + '</span><span>Tìm Phim Online (HLS)</span>' +
                        '</button>' +
                        '<button type="button" id="btn-movies-empty-manual" class="btn-ghost" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.plus + '</span><span>Thêm thủ công</span>' +
                        '</button>' +
                    '</div>' +
                '</div>';
            var empOn = document.getElementById('btn-movies-empty-online');
            if (empOn) empOn.addEventListener('click', function () { openOnlineSearchModal(''); });
            var empMan = document.getElementById('btn-movies-empty-manual');
            if (empMan) empMan.addEventListener('click', function () { openMovieModal(null); });
            return;
        }

        var selectedMovie = selectedMovieId ? window.TVStorage.getMovieById(selectedMovieId) : null;
        if (!selectedMovie || (movieFilterFavOnly && !selectedMovie.favorite)) {
            selectedMovie = movies[0];
            selectedMovieId = selectedMovie.id;
            managerEpChunkIdx = 0;
        }

        for (var i = 0; i < movies.length; i++) {
            (function (mov) {
                var item = document.createElement('button');
                item.type = 'button';
                item.className = 'movie-list-item' + (mov.id === selectedMovie.id ? ' is-selected' : '');
                item.setAttribute('data-focusable', 'true');
                item.setAttribute('data-focus-key', 'master-mov-' + mov.id);
                item.innerHTML =
                    '<div class="movie-mini-poster">' + createPosterHtml(mov.title, mov.poster, mov.backdropColor) + '</div>' +
                    '<div style="min-width:0;flex:1;">' +
                        '<div style="font-weight:700;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(mov.title) + '</div>' +
                        '<div style="font-size:13px;color:#94A3B8;">' + (mov.episodes ? mov.episodes.length : 0) + ' tập • ' + escHtml(mov.year || 'HD') + '</div>' +
                    '</div>' +
                    (mov.favorite ? '<span style="color:#F43F5E;">' + SVG_ICONS.heartFill + '</span>' : '');
                item.addEventListener('click', function () {
                    if (selectedMovieId !== mov.id) {
                        selectedMovieId = mov.id;
                        managerEpChunkIdx = 0;
                    }
                    renderMoviesView();
                    window.TVRemote.refreshFocus();
                });
                listPanel.appendChild(item);
            })(movies[i]);
        }

        // Render Detail & Episode List Table
        var resume = window.TVStorage.getMovieResumeInfo(selectedMovie.id);
        var eps = selectedMovie.episodes || [];

        var detailHtml =
            '<div class="detail-top">' +
                '<div style="flex:1;min-width:240px;">' +
                    '<h2 class="detail-title">' + escHtml(selectedMovie.title) + '</h2>' +
                    '<div class="detail-meta">' +
                        escHtml(selectedMovie.category || 'Phim cá nhân') + ' • Năm ' + escHtml(selectedMovie.year || '2025') + ' • ' + eps.length + ' tập' +
                    '</div>' +
                    (selectedMovie.description ? '<p style="color:#CBD5E1;font-size:15px;">' + escHtml(selectedMovie.description) + '</p>' : '') +
                '</div>' +
                '<div class="detail-actions" data-focus-row="movie-detail-actions">' +
                    (eps.length > 0 ? (
                        '<button type="button" id="btn-detail-play" class="btn-primary btn-sm" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.play + '</span>' +
                            '<span>' + (resume && resume.position > 0 ? ('Tiếp tục ' + escHtml(resume.episode.name)) : 'Phát từ Tập 1') + '</span>' +
                        '</button>'
                    ) : '') +
                    '<button type="button" id="btn-detail-fav" class="btn-ghost btn-sm" data-focusable="true">' +
                        '<span class="btn-icon" style="color:#F43F5E;">' + (selectedMovie.favorite ? SVG_ICONS.heartFill : SVG_ICONS.heart) + '</span>' +
                        '<span>' + (selectedMovie.favorite ? 'Đã yêu thích' : 'Yêu thích') + '</span>' +
                    '</button>' +
                    '<button type="button" id="btn-detail-edit" class="btn-ghost btn-sm" data-focusable="true">' +
                        '<span class="btn-icon">' + SVG_ICONS.edit + '</span><span>Sửa phim</span>' +
                    '</button>' +
                    '<button type="button" id="btn-detail-delete" class="btn-danger-outline btn-sm" data-focusable="true">' +
                        '<span class="btn-icon">' + SVG_ICONS.trash + '</span><span>Xóa phim</span>' +
                    '</button>' +
                '</div>' +
            '</div>' +
            '<div class="episodes-table-head" data-focus-row="ep-head-actions">' +
                '<h3 style="font-size:20px;font-weight:800;">Danh sách tập phim (' + eps.length + ')</h3>' +
                '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
                    '<button type="button" id="btn-ep-add-one" class="btn-primary btn-sm" data-focusable="true">' +
                        '<span class="btn-icon">' + SVG_ICONS.plus + '</span><span>Thêm tập</span>' +
                    '</button>' +
                    '<button type="button" id="btn-ep-bulk" class="btn-ghost btn-sm" data-focusable="true">' +
                        '<span class="btn-icon">' + SVG_ICONS.list + '</span><span>Nhập nhanh nhiều tập</span>' +
                    '</button>' +
                '</div>' +
            '</div>' +
            '<div id="detail-episodes-container" class="episodes-list"></div>';

        detailPanel.innerHTML = detailHtml;

        var playBtn = document.getElementById('btn-detail-play');
        if (playBtn) {
            playBtn.addEventListener('click', function () {
                var idx = resume ? resume.episodeIndex : 0;
                window.TVPlayer.openMovie(selectedMovie.id, idx);
            });
        }
        document.getElementById('btn-detail-fav').addEventListener('click', function () {
            var updated = window.TVStorage.toggleMovieFavorite(selectedMovie.id);
            showToast(updated && updated.favorite ? 'Đã thêm vào Phim yêu thích' : 'Đã bỏ khỏi Phim yêu thích');
        });
        document.getElementById('btn-detail-edit').addEventListener('click', function () {
            openMovieModal(selectedMovie);
        });
        document.getElementById('btn-detail-delete').addEventListener('click', function () {
            openConfirmModal('Xóa bộ phim', 'Bạn có chắc muốn xóa "' + selectedMovie.title + '" và toàn bộ danh sách tập?', 'Xóa phim', function () {
                window.TVStorage.deleteMovie(selectedMovie.id);
                selectedMovieId = null;
                showToast('Đã xóa bộ phim');
            });
        });
        document.getElementById('btn-ep-add-one').addEventListener('click', function () {
            openEpisodeModal(selectedMovie.id, null);
        });
        document.getElementById('btn-ep-bulk').addEventListener('click', function () {
            openBulkEpisodesModal(selectedMovie);
        });

        var epContainer = document.getElementById('detail-episodes-container');
        if (eps.length === 0) {
            epContainer.innerHTML = '<div class="empty-state-box">Chưa có tập nào. Hãy bấm <strong>"Thêm tập"</strong> hoặc <strong>"Nhập nhanh nhiều tập"</strong> để dán URL video.</div>';
            return;
        }

        var totalEpChunks = Math.max(1, Math.ceil(eps.length / EPISODE_CHUNK_SIZE));
        if (managerEpChunkIdx < 0 || managerEpChunkIdx >= totalEpChunks) {
            managerEpChunkIdx = 0;
        }

        if (eps.length > EPISODE_CHUNK_SIZE) {
            var mRangeBar = document.createElement('div');
            mRangeBar.className = 'ep-range-bar';
            mRangeBar.setAttribute('data-focus-row', 'mgr-ep-ranges');
            var mTabsHtml = '';
            for (var mc = 0; mc < totalEpChunks; mc++) {
                var mStart = mc * EPISODE_CHUNK_SIZE + 1;
                var mEnd = Math.min(eps.length, (mc + 1) * EPISODE_CHUNK_SIZE);
                mTabsHtml +=
                    '<button type="button" class="btn-chip btn-sm' + (mc === managerEpChunkIdx ? ' is-selected' : '') + '" data-focusable="true" data-focus-key="mchunk-' + mc + '" data-mgr-chunk="' + mc + '">' +
                        'Tập ' + mStart + ' – ' + mEnd +
                    '</button>';
            }
            mRangeBar.innerHTML =
                '<div class="ep-range-tabs">' + mTabsHtml + '</div>' +
                '<button type="button" id="btn-mgr-ep-sort" class="btn-ghost btn-sm" data-focusable="true">' +
                    '<span class="btn-icon">' + SVG_ICONS.sort + '</span>' +
                    '<span>' + (managerEpSortDesc ? 'Thứ tự: Mới → Cũ' : 'Thứ tự: Tập 1 → Mới') + '</span>' +
                '</button>';
            epContainer.appendChild(mRangeBar);

            var mChunkBtns = mRangeBar.querySelectorAll('[data-mgr-chunk]');
            for (var mb = 0; mb < mChunkBtns.length; mb++) {
                mChunkBtns[mb].addEventListener('click', function (ev) {
                    managerEpChunkIdx = parseInt(ev.currentTarget.getAttribute('data-mgr-chunk'), 10);
                    renderMoviesView();
                    window.TVRemote.refreshFocus();
                });
            }
            var mSortBtn = document.getElementById('btn-mgr-ep-sort');
            if (mSortBtn) {
                mSortBtn.addEventListener('click', function () {
                    managerEpSortDesc = !managerEpSortDesc;
                    renderMoviesView();
                    window.TVRemote.refreshFocus();
                });
            }
        }

        var sliceStart = managerEpChunkIdx * EPISODE_CHUNK_SIZE;
        var sliceEnd = Math.min(eps.length, sliceStart + EPISODE_CHUNK_SIZE);
        var epIndices = [];
        for (var ei = sliceStart; ei < sliceEnd; ei++) {
            epIndices.push(ei);
        }
        if (managerEpSortDesc) {
            epIndices.reverse();
        }

        for (var pIdx = 0; pIdx < epIndices.length; pIdx++) {
            var eIdx = epIndices[pIdx];
            (function (ep, index) {
                var prog = window.TVStorage.getEpisodeProgress(selectedMovie.id, ep.id);
                var row = document.createElement('div');
                row.className = 'episode-row';
                row.setAttribute('data-focus-row', 'ep-row-' + index);

                var progBadge = (prog && prog.position > 0)
                    ? '<span class="ep-progress-tag">Đã xem ' + window.TVPlayer.formatTime(prog.position) + ' (' + (prog.percent || 0) + '%)</span>'
                    : '';

                row.innerHTML =
                    '<div>' +
                        '<div class="ep-name-col">' + escHtml(ep.name) + '</div>' +
                        progBadge +
                    '</div>' +
                    '<div class="ep-url-col" title="' + escHtml(ep.url) + '">' + escHtml(ep.url) + '</div>' +
                    '<div class="ep-row-actions">' +
                        '<button type="button" class="btn-primary btn-sm ep-play-btn" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.play + '</span><span>Phát</span>' +
                        '</button>' +
                        '<button type="button" class="icon-btn ep-edit-btn" data-focusable="true" aria-label="Sửa tập">' + SVG_ICONS.edit + '</button>' +
                        '<button type="button" class="icon-btn ep-del-btn" data-focusable="true" aria-label="Xóa tập">' + SVG_ICONS.trash + '</button>' +
                    '</div>';

                row.querySelector('.ep-play-btn').addEventListener('click', function () {
                    window.TVPlayer.openMovie(selectedMovie.id, index);
                });
                row.querySelector('.ep-edit-btn').addEventListener('click', function () {
                    openEpisodeModal(selectedMovie.id, ep);
                });
                row.querySelector('.ep-del-btn').addEventListener('click', function () {
                    openConfirmModal('Xóa tập phim', 'Xóa "' + ep.name + '" khỏi bộ phim này?', 'Xóa tập', function () {
                        window.TVStorage.deleteEpisode(selectedMovie.id, ep.id);
                        showToast('Đã xóa ' + ep.name);
                    });
                });

                epContainer.appendChild(row);
            })(eps[eIdx], eIdx);
        }
    }

    function openMovieModal(existing) {
        var isEdit = !!existing;
        openModal({
            title: isEdit ? 'Chỉnh sửa thông tin bộ phim' : 'Thêm bộ phim mới',
            bodyHtml:
                '<div class="form-field">' +
                    '<label class="form-label" for="f-movie-title">Tên bộ phim *</label>' +
                    '<input id="f-movie-title" type="text" class="tv-input" data-focusable="true" data-autofocus="true" placeholder="Ví dụ: Khi Nàng Say Giấc" value="' + escHtml(isEdit ? existing.title : '') + '" />' +
                '</div>' +
                '<div class="form-field">' +
                    '<label class="form-label" for="f-movie-poster">Link ảnh Poster (HTTP/HTTPS - không bắt buộc)</label>' +
                    '<input id="f-movie-poster" type="url" class="tv-input" data-focusable="true" placeholder="https://.../poster.jpg (để trống sẽ tự tạo poster nghệ thuật)" value="' + escHtml(isEdit ? existing.poster : '') + '" />' +
                '</div>' +
                '<div style="display:grid;grid-template-columns:2fr 1fr;gap:14px;">' +
                    '<div class="form-field">' +
                        '<label class="form-label" for="f-movie-cat">Thể loại / Ghi chú</label>' +
                        '<input id="f-movie-cat" type="text" class="tv-input" data-focusable="true" placeholder="Phim bộ • Vietsub • Full HD" value="' + escHtml(isEdit ? existing.category : 'Phim bộ • Full HD') + '" />' +
                    '</div>' +
                    '<div class="form-field">' +
                        '<label class="form-label" for="f-movie-year">Năm</label>' +
                        '<input id="f-movie-year" type="text" class="tv-input" data-focusable="true" value="' + escHtml(isEdit ? existing.year : '2025') + '" />' +
                    '</div>' +
                '</div>' +
                '<div class="form-field">' +
                    '<label class="form-label" for="f-movie-desc">Mô tả ngắn</label>' +
                    '<input id="f-movie-desc" type="text" class="tv-input" data-focusable="true" placeholder="Tóm tắt hoặc ghi chú nguồn phim..." value="' + escHtml(isEdit ? existing.description : '') + '" />' +
                '</div>',
            buttons: [
                { label: 'Hủy', className: 'btn-ghost' },
                {
                    label: isEdit ? 'Lưu thay đổi' : 'Tạo bộ phim',
                    className: 'btn-primary',
                    onClick: function () {
                        var title = document.getElementById('f-movie-title').value.trim();
                        if (!title) {
                            showToast('Vui lòng nhập tên bộ phim');
                            return;
                        }
                        var saved = window.TVStorage.saveMovie({
                            id: isEdit ? existing.id : null,
                            title: title,
                            poster: document.getElementById('f-movie-poster').value.trim(),
                            category: document.getElementById('f-movie-cat').value.trim(),
                            year: document.getElementById('f-movie-year').value.trim(),
                            description: document.getElementById('f-movie-desc').value.trim(),
                            favorite: isEdit ? existing.favorite : true
                        });
                        if (saved) {
                            selectedMovieId = saved.id;
                            closeModal();
                            if (!isEdit) {
                                switchView('movies', true);
                            }
                            showToast(isEdit ? 'Đã cập nhật thông tin phim' : 'Đã tạo bộ phim! Hãy thêm danh sách tập.');
                        }
                    }
                }
            ]
        });
    }

    function openEpisodeModal(movieId, existingEp) {
        var movie = window.TVStorage.getMovieById(movieId);
        if (!movie) return;
        var isEdit = !!existingEp;
        var nextName = 'Tập ' + ((movie.episodes ? movie.episodes.length : 0) + 1);

        openModal({
            title: isEdit ? ('Chỉnh sửa ' + existingEp.name) : ('Thêm tập mới — ' + movie.title),
            bodyHtml:
                '<div class="form-field">' +
                    '<label class="form-label" for="f-ep-name">Tên tập</label>' +
                    '<input id="f-ep-name" type="text" class="tv-input" data-focusable="true" value="' + escHtml(isEdit ? existingEp.name : nextName) + '" />' +
                '</div>' +
                '<div class="form-field">' +
                    '<label class="form-label" for="f-ep-url">Địa chỉ Video (.mp4 / .m3u8 / .webm) *</label>' +
                    '<input id="f-ep-url" type="url" class="tv-input" data-focusable="true" data-autofocus="true" placeholder="https://.../tap-1.m3u8" value="' + escHtml(isEdit ? existingEp.url : '') + '" />' +
                '</div>',
            buttons: [
                { label: 'Hủy', className: 'btn-ghost' },
                {
                    label: isEdit ? 'Cập nhật tập' : 'Thêm tập',
                    className: 'btn-primary',
                    onClick: function () {
                        var name = document.getElementById('f-ep-name').value.trim();
                        var url = document.getElementById('f-ep-url').value.trim();
                        if (!url) {
                            showToast('Vui lòng nhập địa chỉ video của tập phim');
                            return;
                        }
                        window.TVStorage.saveEpisode(movieId, {
                            id: isEdit ? existingEp.id : null,
                            name: name,
                            url: url
                        });
                        closeModal();
                        showToast(isEdit ? 'Đã cập nhật tập phim' : 'Đã thêm tập phim mới');
                    }
                }
            ]
        });
    }

    function openBulkEpisodesModal(movie) {
        openModal({
            title: 'Nhập nhanh danh sách tập — ' + movie.title,
            bodyHtml:
                '<p style="font-size:14px;color:#CBD5E1;">Mỗi dòng một tập theo cú pháp <code>Tên tập | URL video</code> (hoặc chỉ dán mỗi dòng 1 URL, ứng dụng sẽ tự đánh số Tập 1, Tập 2...):</p>' +
                '<div class="form-field">' +
                    '<textarea id="f-bulk-lines" class="tv-textarea" data-focusable="true" data-autofocus="true" placeholder="Tập 1 | https://example.com/tap1.m3u8&#10;Tập 2 | https://example.com/tap2.m3u8&#10;Tập 3 | https://example.com/tap3.m3u8"></textarea>' +
                '</div>',
            buttons: [
                { label: 'Hủy', className: 'btn-ghost' },
                {
                    label: 'Thêm toàn bộ tập',
                    className: 'btn-primary',
                    onClick: function () {
                        var raw = document.getElementById('f-bulk-lines').value;
                        var count = window.TVStorage.bulkAddEpisodes(movie.id, raw);
                        if (count <= 0) {
                            showToast('Không tìm thấy dòng URL hợp lệ nào');
                            return;
                        }
                        closeModal();
                        showToast('Đã thêm thành công ' + count + ' tập phim!');
                    }
                }
            ]
        });
    }

    /* ==========================================================================
       8. WEBSITES MANAGER VIEW (Section 2)
       ========================================================================== */
    function renderWebsitesView() {
        var grid = document.getElementById('websites-grid');
        var websites = window.TVStorage.getWebsites();
        grid.innerHTML = '';

        if (websites.length === 0) {
            grid.innerHTML =
                '<div class="state-panel" style="grid-column:1/-1;">' +
                    '<div class="state-icon-ring">' + SVG_ICONS.globe + '</div>' +
                    '<div class="state-title">Bạn chưa lưu website xem phim nào</div>' +
                    '<p class="state-desc">Lưu địa chỉ trang web yêu thích để mở nhanh ngay trên TV qua Local Proxy và Chuột ảo điều khiển bằng Remote.</p>' +
                    '<div class="state-actions">' +
                        '<button type="button" id="btn-sites-empty-add" class="btn-primary" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.plus + '</span><span>Thêm website mới</span>' +
                        '</button>' +
                    '</div>' +
                '</div>';
            var addEmp = document.getElementById('btn-sites-empty-add');
            if (addEmp) addEmp.addEventListener('click', function () { openWebsiteModal(null); });
            return;
        }

        for (var i = 0; i < websites.length; i++) {
            (function (site, idx) {
                var card = document.createElement('div');
                card.className = 'website-manage-card';
                card.setAttribute('data-focus-row', 'site-card-' + idx);
                card.innerHTML =
                    '<div class="website-card-head">' +
                        '<div class="site-avatar" style="background:' + escHtml(site.color || '#E11D48') + '">' +
                            window.TVIcons.get(site.icon) +
                        '</div>' +
                        '<div style="min-width:0;flex:1;">' +
                            '<div class="site-name">' + escHtml(site.name) + '</div>' +
                            '<div class="site-host">' + escHtml(site.url) + '</div>' +
                        '</div>' +
                    '</div>' +
                    '<div class="website-note">' + escHtml(site.note || 'Website xem phim cá nhân') + '</div>' +
                    '<div class="website-card-actions">' +
                        '<button type="button" class="btn-primary btn-sm site-open-btn" data-focusable="true" data-focus-key="site-open-' + escHtml(site.id) + '">' +
                            '<span class="btn-icon">' + SVG_ICONS.compass + '</span><span>Mở Website</span>' +
                        '</button>' +
                        '<button type="button" class="icon-btn site-fav-btn" data-focusable="true" data-focus-key="site-fav-' + escHtml(site.id) + '" aria-label="Yêu thích" style="color:' + (site.favorite ? '#F43F5E' : '#CBD5E1') + '">' +
                            (site.favorite ? SVG_ICONS.heartFill : SVG_ICONS.heart) +
                        '</button>' +
                        '<button type="button" class="icon-btn site-edit-btn" data-focusable="true" data-focus-key="site-edit-' + escHtml(site.id) + '" aria-label="Chỉnh sửa">' +
                            SVG_ICONS.edit +
                        '</button>' +
                        '<button type="button" class="icon-btn site-del-btn" data-focusable="true" data-focus-key="site-del-' + escHtml(site.id) + '" aria-label="Xóa website">' +
                            SVG_ICONS.trash +
                        '</button>' +
                    '</div>';

                card.querySelector('.site-open-btn').addEventListener('click', function () {
                    openWebsiteInBrowser(site);
                });
                card.querySelector('.site-fav-btn').addEventListener('click', function () {
                    window.TVStorage.toggleWebsiteFavorite(site.id);
                });
                card.querySelector('.site-edit-btn').addEventListener('click', function () {
                    openWebsiteModal(site);
                });
                card.querySelector('.site-del-btn').addEventListener('click', function () {
                    openConfirmModal('Xóa Website', 'Xóa "' + site.name + '" khỏi danh sách yêu thích?', 'Xóa', function () {
                        window.TVStorage.deleteWebsite(site.id);
                        showToast('Đã xóa website');
                    });
                });

                grid.appendChild(card);
            })(websites[i], i);
        }
    }

    function openWebsiteModal(existing, prefillUrl) {
        var isEdit = !!existing;
        var chosenIcon = isEdit ? (existing.icon || 'film') : 'film';
        var chosenColor = isEdit ? (existing.color || '#E11D48') : '#E11D48';

        var iconsHtml = '';
        for (var i = 0; i < SITE_ICON_CHOICES.length; i++) {
            var ic = SITE_ICON_CHOICES[i];
            iconsHtml += '<button type="button" class="icon-choice-btn' + (ic === chosenIcon ? ' is-selected' : '') +
                '" data-focusable="true" data-pick-icon="' + ic + '">' + window.TVIcons.get(ic) + '</button>';
        }

        var colorsHtml = '';
        for (var j = 0; j < SITE_COLOR_CHOICES.length; j++) {
            var col = SITE_COLOR_CHOICES[j];
            colorsHtml += '<button type="button" class="color-choice-btn' + (col === chosenColor ? ' is-selected' : '') +
                '" data-focusable="true" data-pick-color="' + col + '" style="background:' + col + ';"></button>';
        }

        openModal({
            title: isEdit ? 'Chỉnh sửa Website' : 'Thêm Website xem phim',
            bodyHtml:
                '<div class="form-field">' +
                    '<label class="form-label" for="f-site-url">Địa chỉ Website (HTTP hoặc HTTPS) *</label>' +
                    '<input id="f-site-url" type="url" class="tv-input" data-focusable="true" data-autofocus="true" placeholder="https://ten-website-phim.com" value="' + escHtml(isEdit ? existing.url : (prefillUrl || '')) + '" />' +
                '</div>' +
                '<div class="form-field">' +
                    '<label class="form-label" for="f-site-name">Tên gợi nhớ</label>' +
                    '<input id="f-site-name" type="text" class="tv-input" data-focusable="true" placeholder="Ví dụ: Rạp Phim HD" value="' + escHtml(isEdit ? existing.name : '') + '" />' +
                '</div>' +
                '<div class="form-field">' +
                    '<label class="form-label" for="f-site-note">Mô tả ngắn</label>' +
                    '<input id="f-site-note" type="text" class="tv-input" data-focusable="true" placeholder="Phim lẻ, phim bộ Âu Mỹ / Châu Á..." value="' + escHtml(isEdit ? existing.note : '') + '" />' +
                '</div>' +
                '<div class="form-field">' +
                    '<span class="form-label">Chọn biểu tượng</span>' +
                    '<div id="site-icon-picker" class="picker-row" data-focus-row="icon-pick">' + iconsHtml + '</div>' +
                '</div>' +
                '<div class="form-field">' +
                    '<span class="form-label">Chọn màu nhãn</span>' +
                    '<div id="site-color-picker" class="picker-row" data-focus-row="color-pick">' + colorsHtml + '</div>' +
                '</div>',
            onMount: function (body) {
                var iconBtns = body.querySelectorAll('[data-pick-icon]');
                for (var k = 0; k < iconBtns.length; k++) {
                    iconBtns[k].addEventListener('click', function (e) {
                        chosenIcon = e.currentTarget.getAttribute('data-pick-icon');
                        for (var x = 0; x < iconBtns.length; x++) iconBtns[x].classList.remove('is-selected');
                        e.currentTarget.classList.add('is-selected');
                    });
                }
                var colBtns = body.querySelectorAll('[data-pick-color]');
                for (var c = 0; c < colBtns.length; c++) {
                    colBtns[c].addEventListener('click', function (e) {
                        chosenColor = e.currentTarget.getAttribute('data-pick-color');
                        for (var y = 0; y < colBtns.length; y++) colBtns[y].classList.remove('is-selected');
                        e.currentTarget.classList.add('is-selected');
                    });
                }
            },
            buttons: [
                { label: 'Hủy', className: 'btn-ghost' },
                {
                    label: isEdit ? 'Lưu Website' : 'Thêm Website',
                    className: 'btn-primary',
                    onClick: function () {
                        var url = document.getElementById('f-site-url').value.trim();
                        if (!url) {
                            showToast('Vui lòng nhập địa chỉ website');
                            return;
                        }
                        window.TVStorage.saveWebsite({
                            id: isEdit ? existing.id : null,
                            url: url,
                            name: document.getElementById('f-site-name').value.trim(),
                            note: document.getElementById('f-site-note').value.trim(),
                            icon: chosenIcon,
                            color: chosenColor,
                            favorite: isEdit ? existing.favorite : true
                        });
                        closeModal();
                        showToast(isEdit ? 'Đã cập nhật website' : 'Đã lưu website vào danh sách!');
                    }
                }
            ]
        });
    }

    /* ==========================================================================
       9. WATCH HISTORY VIEW (Section 1 & 7)
       ========================================================================== */
    function renderHistoryView() {
        var container = document.getElementById('history-list');
        var history = window.TVStorage.getHistory();
        container.innerHTML = '';

        if (history.length === 0) {
            container.innerHTML =
                '<div class="state-panel">' +
                    '<div class="state-icon-ring">' + SVG_ICONS.clock + '</div>' +
                    '<div class="state-title">Chưa có lịch sử xem phim trên TV</div>' +
                    '<p class="state-desc">Khi bạn xem bất kỳ tập phim nào, ứng dụng sẽ tự động lưu lại vị trí từng giây tại đây để lần sau mở lại ngay lập tức.</p>' +
                    '<div class="state-actions">' +
                        '<button type="button" id="btn-hist-empty-explore" class="btn-primary" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.compass + '</span><span>Khám phá Kho Phim Ngay</span>' +
                        '</button>' +
                    '</div>' +
                '</div>';
            var expBtn = document.getElementById('btn-hist-empty-explore');
            if (expBtn) expBtn.addEventListener('click', function () { switchView('browser', true); });
            return;
        }

        for (var i = 0; i < history.length; i++) {
            (function (item, idx) {
                var row = document.createElement('div');
                row.className = 'history-row-card';
                row.setAttribute('data-focus-row', 'hist-' + idx);
                var durText = item.duration ? (' / ' + window.TVPlayer.formatTime(item.duration)) : '';

                row.innerHTML =
                    '<div class="history-thumb">' +
                        createPosterHtml(item.movieTitle, item.poster, item.backdropColor) +
                    '</div>' +
                    '<div>' +
                        '<div class="history-info-title">' + escHtml(item.movieTitle) + '</div>' +
                        '<div class="history-info-sub">' +
                            'Đang xem: <strong>' + escHtml(item.episodeName) + '</strong> • Vị trí: ' +
                            escHtml(window.TVPlayer.formatTime(item.position) + durText) +
                            ' (' + (item.percent || 0) + '%) • ' + escHtml(formatRelativeTime(item.watchedAt)) +
                        '</div>' +
                        '<div class="history-bar-wrap">' +
                            '<div class="progress-track"><div class="progress-fill" style="width:' + (item.percent || 0) + '%"></div></div>' +
                        '</div>' +
                    '</div>' +
                    '<div style="display:flex;gap:10px;align-items:center;">' +
                        '<button type="button" class="btn-primary btn-sm hist-play-btn" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.play + '</span><span>Tiếp tục xem</span>' +
                        '</button>' +
                        '<button type="button" class="icon-btn hist-del-btn" data-focusable="true" aria-label="Xóa mục lịch sử">' +
                            SVG_ICONS.trash +
                        '</button>' +
                    '</div>';

                row.querySelector('.hist-play-btn').addEventListener('click', function () {
                    resumeFromHistoryItem(item);
                });
                row.querySelector('.hist-del-btn').addEventListener('click', function () {
                    window.TVStorage.removeHistoryItem(item.id);
                    showToast('Đã xóa khỏi lịch sử xem');
                });
                container.appendChild(row);
            })(history[i], i);
        }
    }

    /* ==========================================================================
       10. SETTINGS VIEW (Section 4, 7, 8)
       ========================================================================== */
    function syncHeaderGoogleBadge() {
        var pill = document.getElementById('btn-header-google-auth');
        var avatarEl = document.getElementById('header-google-avatar');
        var labelEl = document.getElementById('header-google-label');
        if (!pill || !window.TVGoogleAuth) return;

        var signedIn = window.TVGoogleAuth.isSignedIn();
        var user = window.TVGoogleAuth.getUser();
        pill.classList.toggle('is-signed-in', signedIn);

        if (signedIn && user) {
            labelEl.textContent = user.name || user.email || 'Đã đăng nhập';
            if (user.picture) {
                avatarEl.innerHTML = '<img class="tv-poster-img" src="' + escHtml(user.picture) + '" alt="" />' +
                    '<span class="is-hidden">' + SVG_ICONS.google + '</span>';
            } else {
                avatarEl.innerHTML = SVG_ICONS.google;
            }
        } else {
            labelEl.textContent = 'Đăng nhập Google';
            avatarEl.innerHTML = SVG_ICONS.google;
        }
    }

    function openExternalSiteGoogleLoginModal(siteUrl) {
        var cleanSite = window.TVStorage.normalizeUrl(siteUrl || activeExternalWebUrl || '');
        var host = getHostname(cleanSite) || 'trang web này';

        openModal({
            title: 'Đăng nhập bằng Google trên ' + host,
            bodyHtml:
                '<div style="display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:14px;background:rgba(56,189,248,0.12);border:1px solid rgba(56,189,248,0.4);">' +
                    '<div style="width:40px;height:40px;border-radius:50%;background:#FFFFFF;display:flex;align-items:center;justify-content:center;flex-shrink:0;">' + SVG_ICONS.google + '</div>' +
                    '<div style="font-size:15px;color:#E2E8F0;line-height:1.5;">' +
                        'Để bảo mật tài khoản, chuẩn <strong>Google OAuth 2.0</strong> yêu cầu bạn đăng nhập trực tiếp trên tên miền thật <code>https://' + escHtml(host) + '</code> (chặn đăng nhập trong khung nhúng Proxy <code>127.0.0.1</code> để tránh lỗi <code>400: origin_mismatch</code>).' +
                    '</div>' +
                '</div>' +
                '<p style="font-size:15px;color:#CBD5E1;line-height:1.5;">Hãy bấm <strong>"Mở trực tiếp ' + escHtml(host) + ' để Đăng nhập Google"</strong> bên dưới — trang web sẽ mở trên cửa sổ trình duyệt gốc để bạn đăng nhập tài khoản Google bình thường:</p>',
            buttons: [
                { label: 'Đóng', className: 'btn-ghost' },
                {
                    label: 'Tài khoản Google của App',
                    className: 'btn-ghost',
                    onClick: function () {
                        closeModal();
                        openGoogleAccountModal();
                    }
                },
                {
                    label: 'Mở trực tiếp ' + host + ' để Đăng nhập Google',
                    className: 'btn-primary',
                    autofocus: true,
                    onClick: function () {
                        closeModal();
                        if (cleanSite) {
                            window.TVResolver.openWithoutIframe(cleanSite, 'samsung-browser');
                        }
                    }
                }
            ]
        });
    }

    function openGoogleAccountModal() {
        if (!window.TVGoogleAuth) return;
        var st = window.TVGoogleAuth.getState();
        var signedIn = window.TVGoogleAuth.isSignedIn();
        var user = window.TVGoogleAuth.getUser();
        var redirectUri = window.TVGoogleAuth.getRedirectUri();

        var externalSiteBanner = '';
        var hasExternalWeb = currentView === 'browser' && activeExternalWebUrl && /^https?:\/\//i.test(activeExternalWebUrl) &&
            !(window.TVResolver && window.TVResolver.isGoogleSearchUrl && window.TVResolver.isGoogleSearchUrl(activeExternalWebUrl));
        if (hasExternalWeb) {
            var extHost = getHostname(activeExternalWebUrl);
            externalSiteBanner =
                '<div class="google-site-redirect-banner">' +
                    '<div style="font-size:14px;color:#FEF3C7;flex:1;min-width:220px;">' +
                        'Đang xem <strong>' + escHtml(extHost) + '</strong>: Nếu muốn đăng nhập Google vào riêng trang <strong>' + escHtml(extHost) + '</strong> mà không bị lỗi <code>origin_mismatch</code>:' +
                    '</div>' +
                    '<button type="button" id="btn-gmodal-open-site-direct" class="btn-insite-action btn-sm" data-focusable="true">' +
                        'Mở ' + escHtml(extHost) + ' gốc để Đăng nhập' +
                    '</button>' +
                '</div>';
        }

        if (signedIn && user) {
            var initial = String(user.name || user.email || 'G').charAt(0).toUpperCase();
            var syncTimeStr = st.lastSyncAt ? formatRelativeTime(st.lastSyncAt) : 'Chưa đồng bộ lần nào';

            openModal({
                title: 'Tài khoản Google & Đồng bộ Cloud',
                bodyHtml:
                    externalSiteBanner +
                    '<div class="google-profile-banner">' +
                        '<div class="google-profile-pic">' +
                            (user.picture
                                ? ('<img class="tv-poster-img" src="' + escHtml(user.picture) + '" alt="" /><span class="is-hidden">' + escHtml(initial) + '</span>')
                                : escHtml(initial)) +
                        '</div>' +
                        '<div style="min-width:0;flex:1;">' +
                            '<div style="font-size:20px;font-weight:800;color:#FFFFFF;">' + escHtml(user.name) + '</div>' +
                            '<div style="font-size:14px;color:#6EE7B7;">' + escHtml(user.email) + '</div>' +
                            '<div id="gmodal-sync-status" style="font-size:13px;color:#94A3B8;margin-top:4px;">Đồng bộ Google Drive gần nhất: ' + escHtml(syncTimeStr) + '</div>' +
                        '</div>' +
                    '</div>' +
                    '<div style="display:flex;flex-direction:column;gap:10px;">' +
                        '<button type="button" id="btn-gdrive-upload" class="btn-primary" data-focusable="true" data-autofocus="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.download + '</span>' +
                            '<span>Đồng bộ Tủ phim, Website &amp; Tiến độ lên Google Drive</span>' +
                        '</button>' +
                        '<button type="button" id="btn-gdrive-download" class="btn-accent-outline" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.refresh + '</span>' +
                            '<span>Tải dữ liệu từ Google Drive về thiết bị này</span>' +
                        '</button>' +
                    '</div>',
                onMount: function () {
                    var extBtn = document.getElementById('btn-gmodal-open-site-direct');
                    if (extBtn) {
                        extBtn.addEventListener('click', function () {
                            closeModal();
                            window.TVResolver.openWithoutIframe(activeExternalWebUrl, 'samsung-browser');
                        });
                    }
                    var statusLine = document.getElementById('gmodal-sync-status');
                    document.getElementById('btn-gdrive-upload').addEventListener('click', function () {
                        statusLine.textContent = 'Đang tải dữ liệu sao lưu lên Google Drive...';
                        window.TVGoogleAuth.uploadBackupToDrive().then(function () {
                            statusLine.textContent = 'Đã đồng bộ lên Google Drive thành công vừa xong!';
                            showToast('Đã đồng bộ dữ liệu lên Google Drive thành công!');
                        }).catch(function (err) {
                            statusLine.textContent = 'Lỗi: ' + err.message;
                            showToast(err.message);
                        });
                    });
                    document.getElementById('btn-gdrive-download').addEventListener('click', function () {
                        statusLine.textContent = 'Đang tải dữ liệu từ Google Drive về TV...';
                        window.TVGoogleAuth.downloadBackupFromDrive().then(function () {
                            closeModal();
                            showToast('Đã khôi phục dữ liệu từ Google Drive thành công!');
                        }).catch(function (err) {
                            statusLine.textContent = 'Lỗi: ' + err.message;
                            showToast(err.message);
                        });
                    });
                },
                buttons: [
                    { label: 'Đóng', className: 'btn-ghost' },
                    {
                        label: 'Đăng xuất Google',
                        className: 'btn-danger-outline',
                        onClick: function () {
                            window.TVGoogleAuth.signOut();
                            closeModal();
                            showToast('Đã đăng xuất tài khoản Google');
                        }
                    }
                ]
            });
            return;
        }

        openModal({
            title: 'Đăng nhập bằng Google (OAuth 2.0 & Smart TV)',
            bodyHtml:
                externalSiteBanner +
                '<p style="font-size:14px;color:#CBD5E1;line-height:1.5;">Đăng nhập tài khoản Google để đồng bộ Tủ phim, Danh sách Website và Lịch sử xem giữa máy tính và TV Samsung qua <strong>Google Drive</strong>:</p>' +
                '<div class="form-field">' +
                    '<label class="form-label" for="f-google-client-id">Google OAuth Client ID (*.apps.googleusercontent.com) *</label>' +
                    '<input id="f-google-client-id" type="text" class="tv-input" data-focusable="true" placeholder="VD: 123456789-abcxyz.apps.googleusercontent.com" value="' + escHtml(st.clientId || '') + '" />' +
                '</div>' +
                '<div class="form-field">' +
                    '<label class="form-label" for="f-google-client-secret">Client Secret (Chỉ cần nếu dùng mã kích hoạt TV &amp; Limited Input)</label>' +
                    '<input id="f-google-client-secret" type="password" class="tv-input" data-focusable="true" placeholder="Để trống nếu đăng nhập bằng Cửa sổ Web trên PC" value="' + escHtml(st.clientSecret || '') + '" />' +
                '</div>' +
                '<div style="font-size:12px;color:#94A3B8;background:rgba(15,23,42,0.8);padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.2);">' +
                    '• Trên <strong>PC / Trình duyệt Web</strong>: Tạo OAuth Client loại <em>Web application</em> trong Google Cloud Console và thêm Redirect URI: <code>' + escHtml(redirectUri) + '</code><br/>' +
                    '• Trên <strong>TV Samsung (.wgt)</strong>: Tạo OAuth Client loại <em>TVs and Limited Input devices</em> để đăng nhập bằng điện thoại qua <code>google.com/device</code> (không bao giờ bị <code>origin_mismatch</code>).' +
                '</div>' +
                '<div id="gmodal-device-box" class="is-hidden"></div>' +
                '<div style="display:flex;gap:10px;flex-wrap:wrap;" data-focus-row="google-auth-actions">' +
                    '<button type="button" id="btn-google-login-popup" class="btn-primary" data-focusable="true" data-autofocus="true">' +
                        '<span class="btn-icon" style="background:#fff;border-radius:50%;padding:2px;display:inline-flex;">' + SVG_ICONS.google + '</span>' +
                        '<span>Đăng nhập bằng Cửa sổ Google (PC)</span>' +
                    '</button>' +
                    '<button type="button" id="btn-google-login-tvcode" class="btn-accent-outline" data-focusable="true">' +
                        '<span class="btn-icon">' + SVG_ICONS.tv + '</span>' +
                        '<span>Đăng nhập bằng Mã TV (google.com/device)</span>' +
                    '</button>' +
                '</div>',
            onMount: function () {
                var cidInput = document.getElementById('f-google-client-id');
                var csecInput = document.getElementById('f-google-client-secret');
                var devBox = document.getElementById('gmodal-device-box');

                var extBtn = document.getElementById('btn-gmodal-open-site-direct');
                if (extBtn) {
                    extBtn.addEventListener('click', function () {
                        closeModal();
                        window.TVResolver.openWithoutIframe(activeExternalWebUrl, 'samsung-browser');
                    });
                }

                document.getElementById('btn-google-login-popup').addEventListener('click', function () {
                    var cid = cidInput.value.trim();
                    window.TVGoogleAuth.saveClientConfig(cid, csecInput.value.trim());
                    devBox.classList.remove('is-hidden');
                    devBox.className = 'google-device-code-box';
                    devBox.innerHTML = '<div style="color:#E2E8F0;font-weight:700;">Đang chờ bạn xác nhận đăng nhập trong cửa sổ Google...</div>';

                    window.TVGoogleAuth.startWebPopupLogin(cid).then(function (u) {
                        closeModal();
                        showToast('Xin chào ' + (u.name || u.email) + '! Đã đăng nhập Google thành công.');
                    }).catch(function (err) {
                        devBox.innerHTML = '<div style="color:#FDA4AF;font-size:14px;">' + escHtml(err.message) + '</div>';
                        showToast(err.message);
                    });
                });

                document.getElementById('btn-google-login-tvcode').addEventListener('click', function () {
                    var cid = cidInput.value.trim();
                    var csec = csecInput.value.trim();
                    window.TVGoogleAuth.saveClientConfig(cid, csec);
                    devBox.classList.remove('is-hidden');
                    devBox.className = 'google-device-code-box';
                    devBox.innerHTML = '<div style="color:#E2E8F0;">Đang lấy mã kích hoạt TV từ máy chủ Google...</div>';

                    window.TVGoogleAuth.requestTvDeviceCode(cid, csec).then(function (dInfo) {
                        devBox.innerHTML =
                            '<div style="font-size:14px;color:#CBD5E1;">Mở <strong>' + escHtml(dInfo.verificationUrl) + '</strong> trên điện thoại hoặc máy tính và nhập mã:</div>' +
                            '<div class="google-user-code">' + escHtml(dInfo.userCode) + '</div>' +
                            '<button type="button" id="btn-open-gdevice-url" class="btn-ghost btn-sm" data-focusable="true">Mở ' + escHtml(dInfo.verificationUrl) + ' ngay</button>' +
                            '<div style="font-size:13px;color:#94A3B8;">Đang tự động chờ xác nhận từ điện thoại của bạn...</div>';
                        var openVerifyBtn = document.getElementById('btn-open-gdevice-url');
                        if (openVerifyBtn) {
                            openVerifyBtn.addEventListener('click', function () {
                                window.TVResolver.openWithoutIframe(dInfo.verificationUrl, 'samsung-browser');
                            });
                        }
                        return window.TVGoogleAuth.pollTvDeviceToken(dInfo);
                    }).then(function (u) {
                        closeModal();
                        showToast('Xin chào ' + (u.name || u.email) + '! Đã kết nối TV với Google.');
                    }).catch(function (err) {
                        devBox.innerHTML = '<div style="color:#FDA4AF;font-size:14px;">' + escHtml(err.message) + '</div>';
                        showToast(err.message);
                    });
                });
            },
            buttons: [
                { label: 'Đóng', className: 'btn-ghost' }
            ]
        });
    }

    function openBackupRestoreModal() {
        var exported = window.TVStorage.exportBackupJson();
        openModal({
            title: 'Sao lưu & Phục hồi dữ liệu (JSON)',
            bodyHtml:
                '<p style="font-size:14px;color:#CBD5E1;">Toàn bộ danh sách Website, Tủ phim, Tập phim, Tiến độ xem và Cài đặt được đóng gói dưới dạng JSON. Bạn có thể sao chép để lưu trữ hoặc dán bản sao lưu vào ô dưới rồi bấm <strong>Phục hồi dữ liệu</strong>:</p>' +
                '<div class="form-field">' +
                    '<label class="form-label" for="f-backup-json">Dữ liệu JSON Sao lưu / Phục hồi</label>' +
                    '<textarea id="f-backup-json" class="tv-textarea" style="min-height:210px;font-family:monospace;font-size:13px;" data-focusable="true">' + escHtml(exported) + '</textarea>' +
                '</div>',
            buttons: [
                { label: 'Đóng', className: 'btn-ghost', autofocus: true },
                {
                    label: 'Phục hồi dữ liệu từ JSON',
                    className: 'btn-primary',
                    onClick: function () {
                        var raw = document.getElementById('f-backup-json').value;
                        try {
                            window.TVStorage.importBackupJson(raw);
                            closeModal();
                            showToast('Đã phục hồi dữ liệu sao lưu thành công!');
                        } catch (err) {
                            showToast('Lỗi JSON: ' + (err && err.message ? err.message : 'Định dạng không hợp lệ'));
                        }
                    }
                }
            ]
        });
    }

    function getSafeOtaStatus() {
        if (window.TVOTA && typeof window.TVOTA.getStatus === 'function') {
            return window.TVOTA.getStatus();
        }
        return {
            factoryVersion: '1.3.0',
            codeVersion: '1.3.0',
            bootMode: 'factory',
            isOtaActive: false,
            runningVersion: '1.3.0',
            runningBuildId: '',
            runningFingerprint: '',
            runningSource: 'wgt',
            installedAt: 0,
            installedNotes: '',
            checking: false,
            installing: false,
            progressPercent: 0,
            progressLabel: '',
            latestUpdate: null,
            hasAvailableUpdate: false,
            lastError: '',
            lastRollbackReason: '',
            config: {
                githubUrl: 'https://raw.githubusercontent.com/VanNha586/TV-Movie-Browser/master',
                githubToken: '',
                lanUrl: '',
                autoCheck: true
            }
        };
    }

    function syncOtaHeaderAndNavIndicators() {
        var otaSt = getSafeOtaStatus();
        var settingsNavBtn = document.querySelector('#top-nav [data-nav="settings"]');
        if (settingsNavBtn && settingsNavBtn.classList) {
            settingsNavBtn.classList.toggle('has-ota-badge', Boolean(otaSt.hasAvailableUpdate));
        }
        var brandSub = document.querySelector('.brand-sub');
        if (brandSub) {
            brandSub.textContent = 'Samsung Tizen Edition • v' + (otaSt.runningVersion || '1.3.0') + (otaSt.isOtaActive ? ' (OTA)' : '');
        }
    }

    function openOtaUpdateModal() {
        if (!window.TVOTA) {
            showToast('Mô-đun cập nhật OTA chưa sẵn sàng trên môi trường này.');
            return;
        }

        var otaSt = window.TVOTA.getStatus();
        var cfg = otaSt.config;
        var latest = otaSt.latestUpdate;
        var hasNew = Boolean(otaSt.hasAvailableUpdate && latest);

        var modeBadgeText = otaSt.isOtaActive
            ? ('Đang chạy bản OTA (' + (otaSt.runningSource === 'lan' ? 'Mạng LAN' : 'GitHub') + ') • Gốc .wgt: v' + otaSt.factoryVersion)
            : ('Đang chạy Bản gốc (.wgt v' + otaSt.factoryVersion + ')');

        var statusInitialText = hasNew
            ? ('Đã có bản cập nhật mới v' + latest.version + ' từ ' + (latest.sourceType === 'lan' ? 'Máy tính LAN' : 'GitHub') + '! Ấn "Cập nhật ngay" để tải về TV.')
            : (otaSt.lastError
                ? ('Thông báo: ' + otaSt.lastError)
                : 'Chỉ cần ấn nút Cập nhật bên dưới, Tivi sẽ tự tải bản mới về bộ nhớ và khởi động lại ngay (không cần cắm máy tính nạp lại file .wgt).');

        var notesInitialText = (hasNew && latest.notes)
            ? ('Nội dung bản mới: ' + latest.notes)
            : (otaSt.isOtaActive && otaSt.installedNotes ? ('Ghi chú bản đang chạy: ' + otaSt.installedNotes) : '');

        openModal({
            title: 'Cập nhật Ứng dụng Trực tiếp trên TV (OTA)',
            bodyHtml:
                '<div class="ota-status-banner">' +
                    '<div class="ota-badge-row">' +
                        '<div style="font-size:19px;font-weight:800;color:#FFFFFF;">Phiên bản hiện tại: <span style="color:#38BDF8;">v' + escHtml(otaSt.runningVersion) + '</span>' +
                            (otaSt.runningFingerprint ? (' <span style="font-size:13px;color:#94A3B8;font-weight:500;">(#' + escHtml(otaSt.runningFingerprint) + ')</span>') : '') +
                        '</div>' +
                        '<span class="ota-mode-pill' + (otaSt.isOtaActive ? ' is-ota' : '') + '">' + escHtml(modeBadgeText) + '</span>' +
                    '</div>' +
                    '<div id="ota-modal-status-text" style="font-size:14px;color:' + (hasNew ? '#FDE68A' : (otaSt.lastError ? '#FDA4AF' : '#CBD5E1')) + ';line-height:1.45;">' +
                        escHtml(statusInitialText) +
                    '</div>' +
                    '<div id="ota-modal-notes" class="' + (notesInitialText ? '' : 'is-hidden') + '" style="font-size:13px;color:#6EE7B7;">' +
                        escHtml(notesInitialText) +
                    '</div>' +
                    '<div id="ota-modal-progress-wrap" class="ota-progress-wrap' + (otaSt.installing ? '' : ' is-hidden') + '">' +
                        '<div class="ota-progress-track"><div id="ota-modal-progress-fill" class="ota-progress-fill" style="width:' + (otaSt.progressPercent || 0) + '%;"></div></div>' +
                        '<div id="ota-modal-progress-label" style="font-size:13px;color:#93C5FD;">' + escHtml(otaSt.progressLabel || 'Đang chuẩn bị...') + '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="ota-action-stack" data-focus-row="ota-primary-actions">' +
                    '<div class="ota-action-row">' +
                        '<button type="button" id="btn-ota-update-github" class="btn-primary" data-focusable="true" data-autofocus="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.cloudUpdate + '</span>' +
                            '<span id="lbl-ota-update-github">' + (hasNew && latest.sourceType === 'github' ? ('Cập nhật ngay lên v' + escHtml(latest.version) + ' (GitHub)') : 'Cập nhật ngay từ GitHub') + '</span>' +
                        '</button>' +
                        '<button type="button" id="btn-ota-update-lan" class="btn-accent-outline" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.tv + '</span>' +
                            '<span>Cập nhật nhanh từ PC (Mạng LAN)</span>' +
                        '</button>' +
                    '</div>' +
                    '<div class="ota-action-row">' +
                        '<button type="button" id="btn-ota-check-only" class="btn-ghost btn-sm" data-focusable="true">' +
                            '<span class="btn-icon">' + SVG_ICONS.refresh + '</span>' +
                            '<span>Kiểm tra phiên bản mới</span>' +
                        '</button>' +
                        '<button type="button" id="btn-ota-toggle-autocheck" class="btn-ghost btn-sm" data-focusable="true">' +
                            '<span id="lbl-ota-autocheck">Tự kiểm tra khi mở App: ' + (cfg.autoCheck ? 'ĐANG BẬT' : 'ĐANG TẮT') + '</span>' +
                        '</button>' +
                        '<button type="button" id="btn-ota-toggle-advanced" class="btn-ghost btn-sm" data-focusable="true">' +
                            '<span>Cấu hình IP LAN &amp; Nguồn GitHub</span>' +
                        '</button>' +
                    '</div>' +
                    (otaSt.isOtaActive
                        ? ('<button type="button" id="btn-ota-rollback" class="btn-danger-outline btn-sm" data-focusable="true">' +
                                '<span>Khôi phục về bản gốc (.wgt v' + escHtml(otaSt.factoryVersion) + ')</span>' +
                           '</button>')
                        : '') +
                '</div>' +
                '<div id="ota-advanced-panel" class="ota-advanced-panel is-hidden">' +
                    '<div class="form-field">' +
                        '<label class="form-label" for="f-ota-lan-url">Địa chỉ IP Máy tính LAN (Khi bật start-pc-ota-server.bat trên PC)</label>' +
                        '<input id="f-ota-lan-url" type="text" class="tv-input" data-focusable="true" placeholder="VD: 192.168.1.15 (tự động nhận cổng 8124)" value="' + escHtml(cfg.lanUrl || '') + '" />' +
                    '</div>' +
                    '<div class="form-field">' +
                        '<label class="form-label" for="f-ota-github-url">Nguồn cập nhật GitHub (Nhánh chứa mã nguồn)</label>' +
                        '<input id="f-ota-github-url" type="text" class="tv-input" data-focusable="true" placeholder="https://raw.githubusercontent.com/VanNha586/TV-Movie-Browser/master" value="' + escHtml(cfg.githubUrl || '') + '" />' +
                    '</div>' +
                    '<div class="form-field">' +
                        '<label class="form-label" for="f-ota-github-token">GitHub Token (Chỉ điền nếu kho GitHub để chế độ Riêng tư / Private)</label>' +
                        '<input id="f-ota-github-token" type="password" class="tv-input" data-focusable="true" placeholder="Để trống nếu kho GitHub là Public" value="' + escHtml(cfg.githubToken || '') + '" />' +
                    '</div>' +
                    '<div style="display:flex;justify-content:flex-end;">' +
                        '<button type="button" id="btn-ota-save-config" class="btn-primary btn-sm" data-focusable="true">Lưu cấu hình nguồn</button>' +
                    '</div>' +
                '</div>',
            onMount: function () {
                var statusEl = document.getElementById('ota-modal-status-text');
                var notesEl = document.getElementById('ota-modal-notes');
                var progWrap = document.getElementById('ota-modal-progress-wrap');
                var progFill = document.getElementById('ota-modal-progress-fill');
                var progLabel = document.getElementById('ota-modal-progress-label');
                var advPanel = document.getElementById('ota-advanced-panel');
                var lanInput = document.getElementById('f-ota-lan-url');
                var ghInput = document.getElementById('f-ota-github-url');
                var tokInput = document.getElementById('f-ota-github-token');
                var ghBtnLbl = document.getElementById('lbl-ota-update-github');

                function readAndSaveFormConfig() {
                    return window.TVOTA.updateConfig({
                        lanUrl: lanInput ? lanInput.value.trim() : cfg.lanUrl,
                        githubUrl: ghInput ? ghInput.value.trim() : cfg.githubUrl,
                        githubToken: tokInput ? tokInput.value.trim() : cfg.githubToken
                    });
                }

                function setBusyProgress(pct, label) {
                    if (progWrap) progWrap.classList.remove('is-hidden');
                    if (progFill) progFill.style.width = Math.max(0, Math.min(100, pct || 0)) + '%';
                    if (progLabel) progLabel.textContent = label || '';
                }

                function triggerInstallFromSource(sourceKind) {
                    var updatedCfg = readAndSaveFormConfig();
                    if (sourceKind === 'lan' && !updatedCfg.lanUrl) {
                        if (advPanel) advPanel.classList.remove('is-hidden');
                        if (statusEl) {
                            statusEl.style.color = '#FDE68A';
                            statusEl.textContent = 'Hãy nhập địa chỉ IP máy tính đang chạy start-pc-ota-server.bat (VD: 192.168.1.15) vào ô bên dưới rồi bấm lại Cập nhật!';
                        }
                        if (lanInput) window.TVRemote.setFocus(lanInput);
                        showToast('Vui lòng nhập IP máy tính LAN trước khi cập nhật qua LAN');
                        return;
                    }

                    if (statusEl) {
                        statusEl.style.color = '#93C5FD';
                        statusEl.textContent = sourceKind === 'lan'
                            ? ('Đang tải gói cập nhật trực tiếp từ PC (' + updatedCfg.lanUrl + ')...')
                            : 'Đang kết nối GitHub & tải bản cập nhật mới về TV...';
                    }
                    setBusyProgress(8, 'Đang kết nối máy chủ cập nhật...');

                    window.TVOTA.downloadAndInstallUpdate({
                        source: sourceKind,
                        config: updatedCfg,
                        onProgress: function (p) {
                            setBusyProgress(p.percent, p.label);
                        }
                    }).then(function (res) {
                        if (!res || !res.ok) {
                            if (progWrap) progWrap.classList.add('is-hidden');
                            var errMsg = (res && res.error) || 'Không thể tải bản cập nhật.';
                            if (statusEl) {
                                statusEl.style.color = '#FDA4AF';
                                statusEl.textContent = 'Lỗi cập nhật: ' + errMsg;
                            }
                            if (errMsg.indexOf('Private') !== -1 && advPanel) {
                                advPanel.classList.remove('is-hidden');
                            }
                            showToast(errMsg);
                            return;
                        }
                        setBusyProgress(100, 'Đã cập nhật thành công lên v' + res.version + '! Đang tải lại giao diện TV...');
                        if (statusEl) {
                            statusEl.style.color = '#6EE7B7';
                            statusEl.textContent = 'Cập nhật thành công lên v' + res.version + '! Ứng dụng đang tự khởi động lại...';
                        }
                        showToast('Đã cập nhật thành công lên v' + res.version + '!');
                    });
                }

                document.getElementById('btn-ota-update-github').addEventListener('click', function () {
                    triggerInstallFromSource('github');
                });

                document.getElementById('btn-ota-update-lan').addEventListener('click', function () {
                    triggerInstallFromSource('lan');
                });

                document.getElementById('btn-ota-check-only').addEventListener('click', function () {
                    var updatedCfg = readAndSaveFormConfig();
                    if (statusEl) {
                        statusEl.style.color = '#93C5FD';
                        statusEl.textContent = 'Đang kiểm tra phiên bản mới nhất trên GitHub...';
                    }
                    window.TVOTA.checkForUpdate({ source: 'github', config: updatedCfg }).then(function (res) {
                        if (!res || !res.ok) {
                            var errMsg = (res && res.error) || 'Không kiểm tra được phiên bản.';
                            if (statusEl) {
                                statusEl.style.color = '#FDA4AF';
                                statusEl.textContent = errMsg;
                            }
                            if (errMsg.indexOf('Private') !== -1 && advPanel) {
                                advPanel.classList.remove('is-hidden');
                            }
                            showToast(errMsg);
                            return;
                        }
                        if (res.hasUpdate && res.manifest) {
                            if (statusEl) {
                                statusEl.style.color = '#FDE68A';
                                statusEl.textContent = 'Phát hiện bản cập nhật mới v' + res.remoteVersion + '! Ấn "Cập nhật ngay từ GitHub" để tải về TV.';
                            }
                            if (notesEl && res.manifest.notes) {
                                notesEl.classList.remove('is-hidden');
                                notesEl.textContent = 'Nội dung bản mới: ' + res.manifest.notes;
                            }
                            if (ghBtnLbl) {
                                ghBtnLbl.textContent = 'Cập nhật ngay lên v' + res.remoteVersion + ' (GitHub)';
                            }
                            showToast('Đã có bản cập nhật mới v' + res.remoteVersion + '!');
                        } else {
                            if (statusEl) {
                                statusEl.style.color = '#6EE7B7';
                                statusEl.textContent = 'TV đang ở phiên bản mới nhất trên GitHub (v' + (res.remoteVersion || otaSt.runningVersion) + '). Bạn vẫn có thể bấm "Cập nhật ngay" nếu muốn nạp lại code mới nhất.';
                            }
                            showToast('Ứng dụng đang ở phiên bản mới nhất (v' + (res.remoteVersion || otaSt.runningVersion) + ')');
                        }
                    });
                });

                document.getElementById('btn-ota-toggle-autocheck').addEventListener('click', function () {
                    var cur = window.TVOTA.getConfig();
                    var nextVal = !cur.autoCheck;
                    window.TVOTA.updateConfig({ autoCheck: nextVal });
                    var lbl = document.getElementById('lbl-ota-autocheck');
                    if (lbl) lbl.textContent = 'Tự kiểm tra khi mở App: ' + (nextVal ? 'ĐANG BẬT' : 'ĐANG TẮT');
                    showToast(nextVal ? 'Đã bật tự động kiểm tra cập nhật khi mở App' : 'Đã tắt tự động kiểm tra cập nhật');
                });

                document.getElementById('btn-ota-toggle-advanced').addEventListener('click', function () {
                    if (!advPanel) return;
                    var hidden = advPanel.classList.toggle('is-hidden');
                    if (!hidden && lanInput) {
                        if (lanInput.value === '' && cfg.lanUrl) lanInput.value = cfg.lanUrl;
                        window.TVRemote.setFocus(lanInput);
                    }
                });

                var saveCfgBtn = document.getElementById('btn-ota-save-config');
                if (saveCfgBtn) {
                    saveCfgBtn.addEventListener('click', function () {
                        var saved = readAndSaveFormConfig();
                        if (lanInput) lanInput.value = saved.lanUrl;
                        if (ghInput) ghInput.value = saved.githubUrl;
                        showToast('Đã lưu cấu hình nguồn cập nhật OTA!');
                    });
                }

                var rollbackBtn = document.getElementById('btn-ota-rollback');
                if (rollbackBtn) {
                    rollbackBtn.addEventListener('click', function () {
                        if (statusEl) {
                            statusEl.style.color = '#FDE68A';
                            statusEl.textContent = 'Đang khôi phục về phiên bản gốc trong gói .wgt (v' + otaSt.factoryVersion + ')...';
                        }
                        window.TVOTA.rollbackToFactory().then(function () {
                            showToast('Đã khôi phục về bản gốc v' + otaSt.factoryVersion + '!');
                        });
                    });
                }
            },
            buttons: [
                { label: 'Đóng', className: 'btn-ghost' }
            ]
        });
    }

    function renderSettingsView() {
        var panel = document.getElementById('settings-controls-panel');
        var s = window.TVStorage.getSettings();
        var st = window.TVStorage.getState();
        var diag = window.TVStorage.getDiagnostics ? window.TVStorage.getDiagnostics() : null;
        var kbUsed = diag ? Math.max(1, Math.round((diag.approxBytes || 0) / 1024)) : 0;
        var proxyUp = window.TVResolver && window.TVResolver.isProxyReady && window.TVResolver.isProxyReady();
        var isOff = window.TVResolver && window.TVResolver.isOffline && window.TVResolver.isOffline();
        var otaSt = getSafeOtaStatus();
        var otaLatest = otaSt.latestUpdate;

        document.getElementById('settings-storage-summary').textContent =
            'Đang lưu: ' + st.websites.length + ' website • ' + st.movies.length + ' bộ phim • ' + st.history.length + ' lịch sử (~' + kbUsed + ' KB) • ' +
            'Local Proxy: ' + (proxyUp ? 'Sẵn sàng (8123)' : 'Chế độ trực tiếp') + ' • Mạng: ' + (isOff ? 'Mất kết nối' : 'Trực tuyến');

        var gSigned = window.TVGoogleAuth && window.TVGoogleAuth.isSignedIn();
        var gUser = gSigned ? window.TVGoogleAuth.getUser() : null;

        var otaSubText = otaSt.hasAvailableUpdate && otaLatest
            ? ('Đã có bản cập nhật mới v' + escHtml(otaLatest.version) + ' • Bấm OK để tải về TV & cập nhật ngay!')
            : (otaSt.isOtaActive
                ? ('Đang chạy v' + escHtml(otaSt.runningVersion) + ' (Đã cập nhật OTA • Bản gốc .wgt: v' + escHtml(otaSt.factoryVersion) + ')')
                : ('Đang chạy v' + escHtml(otaSt.runningVersion) + ' • Tự tải bản mới về Tivi qua GitHub hoặc mạng LAN không cần nạp lại .wgt'));

        var otaPillClass = otaSt.hasAvailableUpdate
            ? 'setting-value-pill is-ota-alert'
            : ('setting-value-pill' + (otaSt.isOtaActive ? ' is-on' : ''));

        var otaPillLabel = otaSt.hasAvailableUpdate && otaLatest
            ? ('CÓ BẢN MỚI v' + escHtml(otaLatest.version))
            : (otaSt.isOtaActive ? ('OTA v' + escHtml(otaSt.runningVersion)) : 'Kiểm tra &amp; Cập nhật');

        var vq = (['720p', '1080p', 'auto'].indexOf(s.videoQuality) !== -1) ? s.videoQuality : 'auto';
        var vqPillLabel = vq === '720p'
            ? '720p Mượt (Wi-Fi yếu)'
            : (vq === '1080p' ? '1080p Full HD' : 'Tự động / 4K');

        panel.innerHTML =
            '<h2 class="card-section-title">Cập nhật Hệ thống, Trình phát &amp; Tài khoản</h2>' +
            '<button type="button" id="set-ota-update" class="setting-item-btn" data-focusable="true">' +
                '<div style="display:flex;align-items:center;gap:12px;">' +
                    '<span style="width:28px;height:28px;border-radius:8px;background:rgba(56,189,248,0.18);color:#38BDF8;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">' + SVG_ICONS.cloudUpdate + '</span>' +
                    '<div>' +
                        '<div class="setting-label-main">Cập nhật ứng dụng trực tiếp trên TV (OTA)</div>' +
                        '<div class="setting-label-sub">' + otaSubText + '</div>' +
                    '</div>' +
                '</div>' +
                '<span class="' + otaPillClass + '">' + otaPillLabel + '</span>' +
            '</button>' +
            '<button type="button" id="set-google-account" class="setting-item-btn" data-focusable="true">' +
                '<div style="display:flex;align-items:center;gap:12px;">' +
                    '<span style="width:28px;height:28px;border-radius:50%;background:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">' + SVG_ICONS.google + '</span>' +
                    '<div>' +
                        '<div class="setting-label-main">' + (gSigned && gUser ? ('Google: ' + escHtml(gUser.name || gUser.email)) : 'Đăng nhập Tài khoản Google &amp; Đồng bộ Cloud') + '</div>' +
                        '<div class="setting-label-sub">' + (gSigned && gUser ? ('Đã kết nối (' + escHtml(gUser.email) + ') • Bấm để đồng bộ Google Drive') : 'Đồng bộ Tủ phim, Website &amp; Lịch sử xem qua Google Drive (OAuth 2.0)') + '</div>' +
                    '</div>' +
                '</div>' +
                '<span class="setting-value-pill' + (gSigned ? ' is-on' : '') + '">' + (gSigned ? 'ĐÃ KẾT NỐI' : 'Đăng nhập') + '</span>' +
            '</button>' +
            '<button type="button" id="set-video-quality" class="setting-item-btn" data-focusable="true">' +
                '<div>' +
                    '<div class="setting-label-main">Chất lượng Video &amp; Chế độ Wi-Fi yếu (Chống giật)</div>' +
                    '<div class="setting-label-sub">Hạ về 720p Mượt (~1.6 Mbps, nhẹ hơn 5 lần so với 4K/1080p) giúp xem êm khi Wi-Fi yếu</div>' +
                '</div>' +
                '<span class="setting-value-pill' + (vq === '720p' ? ' is-on' : '') + '">' + vqPillLabel + '</span>' +
            '</button>' +
            '<button type="button" id="set-autonext" class="setting-item-btn" data-focusable="true">' +
                '<div><div class="setting-label-main">Tự động chuyển tập (Auto Next)</div><div class="setting-label-sub">Tự chuyển sang tập kế tiếp khi hết video</div></div>' +
                '<span class="setting-value-pill' + (s.autoNext ? ' is-on' : '') + '">' + (s.autoNext ? 'ĐANG BẬT' : 'ĐANG TẮT') + '</span>' +
            '</button>' +
            '<button type="button" id="set-autoresume" class="setting-item-btn" data-focusable="true">' +
                '<div><div class="setting-label-main">Tự động xem tiếp vị trí đã dừng</div><div class="setting-label-sub">Mở lại đúng phút giây đã xem lần trước</div></div>' +
                '<span class="setting-value-pill' + (s.autoResume ? ' is-on' : '') + '">' + (s.autoResume ? 'ĐANG BẬT' : 'ĐANG TẮT') + '</span>' +
            '</button>' +
            '<button type="button" id="set-seekstep" class="setting-item-btn" data-focusable="true">' +
                '<div><div class="setting-label-main">Bước nhảy khi bấm Tua tới / Tua lùi</div><div class="setting-label-sub">Áp dụng cho phím Trái/Phải trên Remote Samsung</div></div>' +
                '<span class="setting-value-pill">' + (s.seekStep || 10) + ' giây</span>' +
            '</button>' +
            '<button type="button" id="set-videofit" class="setting-item-btn" data-focusable="true">' +
                '<div><div class="setting-label-main">Tỷ lệ khung hình Video mặc định</div><div class="setting-label-sub">Giữ nguyên tỷ lệ gốc hoặc phóng đầy màn hình TV</div></div>' +
                '<span class="setting-value-pill">' + (s.videoFit === 'cover' ? 'Đầy màn hình' : 'Vừa màn hình') + '</span>' +
            '</button>' +
            '<button type="button" id="set-engine" class="setting-item-btn" data-focusable="true">' +
                '<div><div class="setting-label-main">Bộ giải mã Video trên TV Samsung</div><div class="setting-label-sub">Auto (Tự chuyển Web HLS / AVPlay phần cứng TV)</div></div>' +
                '<span class="setting-value-pill">' + (s.playerEngine === 'avplay' ? 'Samsung AVPlay' : (s.playerEngine === 'web' ? 'Web HLS' : 'Auto (Khuyên dùng)')) + '</span>' +
            '</button>' +
            '<button type="button" id="set-custom-proxy" class="setting-item-btn" data-focusable="true">' +
                '<div><div class="setting-label-main">Cloud Proxy / Cloudflare Worker (Tùy chọn)</div><div class="setting-label-sub">' + (s.customProxyUrl ? escHtml(s.customProxyUrl) : 'Đang tắt — Chế độ xem trực tiếp không cần Proxy') + '</div></div>' +
                '<span class="setting-value-pill' + (s.customProxyUrl ? ' is-on' : '') + '">' + (s.customProxyUrl ? 'Đã cấu hình' : 'Tắt') + '</span>' +
            '</button>' +
            '<button type="button" id="set-refresh-cache" class="setting-item-btn" data-focusable="true">' +
                '<div><div class="setting-label-main">Làm mới Cache &amp; Kiểm tra kết nối Proxy</div><div class="setting-label-sub">Xóa bộ nhớ đệm danh mục phim &amp; kiểm tra trạng thái Direct Mode / Custom Proxy</div></div>' +
                '<span class="setting-value-pill' + (proxyUp ? ' is-on' : '') + '">' + (proxyUp ? 'Proxy: BẬT' : 'Direct Mode') + '</span>' +
            '</button>' +
            '<button type="button" id="set-backup-json" class="setting-item-btn" data-focusable="true">' +
                '<div><div class="setting-label-main">Sao lưu &amp; Phục hồi dữ liệu (JSON)</div><div class="setting-label-sub">Xuất hoặc nhập toàn bộ Tủ phim, Website &amp; Lịch sử</div></div>' +
                '<span class="setting-value-pill">Sao lưu / Nhập</span>' +
            '</button>' +
            '<button type="button" id="set-reset-demo" class="setting-item-btn" data-focusable="true">' +
                '<div><div class="setting-label-main">Khôi phục dữ liệu mẫu ban đầu</div><div class="setting-label-sub">Đặt lại các phim &amp; website mẫu để kiểm thử</div></div>' +
                '<span class="setting-value-pill">Khôi phục</span>' +
            '</button>';

        document.getElementById('set-ota-update').addEventListener('click', function () {
            openOtaUpdateModal();
        });
        document.getElementById('set-google-account').addEventListener('click', function () {
            openGoogleAccountModal();
        });
        document.getElementById('set-video-quality').addEventListener('click', function () {
            var qModes = ['auto', '720p', '1080p'];
            var curQ = qModes.indexOf(s.videoQuality) !== -1 ? s.videoQuality : 'auto';
            var nextQ = qModes[(qModes.indexOf(curQ) + 1) % qModes.length];
            window.TVStorage.updateSettings({ videoQuality: nextQ });
            if (nextQ === '720p') {
                showToast('Đã bật 720p Mượt (Chế độ Wi-Fi yếu — giảm ~5 lần băng thông, chống giật lắc)');
            } else if (nextQ === '1080p') {
                showToast('Đã đặt chất lượng tối đa: 1080p Full HD');
            } else {
                showToast('Đã đặt chất lượng: Tự động / 4K Gốc');
            }
        });
        document.getElementById('set-autonext').addEventListener('click', function () {
            window.TVStorage.updateSettings({ autoNext: !s.autoNext });
        });
        document.getElementById('set-autoresume').addEventListener('click', function () {
            window.TVStorage.updateSettings({ autoResume: !s.autoResume });
        });
        document.getElementById('set-seekstep').addEventListener('click', function () {
            var steps = [5, 10, 15, 30];
            var next = steps[(steps.indexOf(s.seekStep || 10) + 1) % steps.length];
            window.TVStorage.updateSettings({ seekStep: next });
        });
        document.getElementById('set-videofit').addEventListener('click', function () {
            window.TVStorage.updateSettings({ videoFit: s.videoFit === 'cover' ? 'contain' : 'cover' });
        });
        document.getElementById('set-engine').addEventListener('click', function () {
            var modes = ['auto', 'avplay', 'web'];
            var cur = modes.indexOf(s.playerEngine) !== -1 ? s.playerEngine : 'auto';
            var next = modes[(modes.indexOf(cur) + 1) % modes.length];
            window.TVStorage.updateSettings({ playerEngine: next });
        });
        document.getElementById('set-custom-proxy').addEventListener('click', function () {
            openCustomProxyModal();
        });
        document.getElementById('set-refresh-cache').addEventListener('click', function () {
            if (window.TVResolver) {
                if (window.TVResolver.clearCache) window.TVResolver.clearCache();
                window.TVResolver.ensureProxyReady(true).then(function (ok) {
                    renderSettingsView();
                    window.TVRemote.refreshFocus();
                    showToast(ok ? 'Đã làm mới Cache • Local Proxy (8123) đang hoạt động!' : 'Đã làm mới Cache danh mục phim!');
                });
            }
        });
        document.getElementById('set-backup-json').addEventListener('click', function () {
            openBackupRestoreModal();
        });
        document.getElementById('set-reset-demo').addEventListener('click', function () {
            openConfirmModal('Khôi phục dữ liệu mẫu', 'Đặt lại danh sách website và phim mẫu ban đầu? Dữ liệu tự thêm hiện tại sẽ bị thay thế.', 'Khôi phục', function () {
                window.TVStorage.resetDemoData();
                showToast('Đã khôi phục dữ liệu mẫu ban đầu');
            });
        });
    }

    function openCustomProxyModal() {
        var curUrl = (window.TVStorage.getSettings().customProxyUrl || '');
        openModal({
            title: 'Cloud Proxy / Cloudflare Worker (Tùy chọn)',
            bodyHtml:
                '<p style="color:#CBD5E1;font-size:15px;line-height:1.5;margin:0 0 14px;">' +
                    'Mặc định TV phát <strong>trực tiếp 100% không cần Proxy</strong> (KKPhim, OPhim, NguonC, HHTM MP4). ' +
                    'Chỉ nhập URL Cloudflare Worker (xem file <code>tools/cloudflare-worker-proxy.js</code>) nếu bạn muốn mở khóa thêm các nguồn chặn Referer.' +
                '</p>' +
                '<div class="field-group">' +
                    '<label class="field-label" for="inp-custom-proxy-url">URL Proxy (để trống để dùng Direct Mode)</label>' +
                    '<input type="url" id="inp-custom-proxy-url" class="tv-input" data-focusable="true" placeholder="https://tv-proxy.ten-cua-ban.workers.dev" value="' + escHtml(curUrl) + '" />' +
                '</div>',
            buttons: [
                {
                    label: 'Lưu & Kiểm tra',
                    className: 'btn-primary',
                    onClick: function () {
                        var raw = String((document.getElementById('inp-custom-proxy-url') || {}).value || '').trim().replace(/\/+$/, '');
                        if (raw && !/^https?:\/\//i.test(raw)) {
                            raw = 'https://' + raw;
                        }
                        window.TVStorage.updateSettings({ customProxyUrl: raw });
                        closeModal();
                        if (raw && window.TVResolver && window.TVResolver.ensureProxyReady) {
                            window.TVResolver.ensureProxyReady(true).then(function (ok) {
                                renderSettingsView();
                                window.TVRemote.refreshFocus();
                                showToast(ok ? 'Đã kết nối Cloud Proxy thành công!' : 'Đã lưu URL Proxy nhưng chưa nhận được phản hồi /health.');
                            });
                        } else {
                            showToast('Đã chuyển về Direct Mode (không dùng Proxy).');
                        }
                    }
                },
                {
                    label: 'Tắt Proxy (Direct)',
                    className: 'btn-ghost',
                    onClick: function () {
                        window.TVStorage.updateSettings({ customProxyUrl: '' });
                        closeModal();
                        showToast('Đã tắt Proxy — dùng Direct Mode.');
                    }
                },
                {
                    label: 'Đóng',
                    className: 'btn-ghost',
                    onClick: closeModal
                }
            ]
        });
    }

    /* ==========================================================================
       11. BOOTSTRAP & EVENT WIRING
       ========================================================================== */
    function updateClock() {
        if (window.TVPlayer && typeof window.TVPlayer.isOpen === 'function' && window.TVPlayer.isOpen()) {
            return;
        }
        var now = new Date();
        var hh = now.getHours();
        var mm = now.getMinutes();
        var str = (hh < 10 ? '0' + hh : hh) + ':' + (mm < 10 ? '0' + mm : mm);
        var el = document.getElementById('tv-clock');
        if (el && el.textContent !== str) el.textContent = str;
    }

    function exitTizenApplication() {
        try {
            if (window.tizen && window.tizen.application) {
                window.tizen.application.getCurrentApplication().exit();
                return;
            }
        } catch (e) {}
        window.close();
    }

    function bindStaticButtons() {
        // Header Google Sign-In button
        var headerGoogleBtn = document.getElementById('btn-header-google-auth');
        if (headerGoogleBtn) {
            headerGoogleBtn.addEventListener('click', function () {
                openGoogleAccountModal();
            });
        }

        // Top nav pills
        var navPortalBtn = document.getElementById('btn-nav-portal');
        if (navPortalBtn) {
            navPortalBtn.addEventListener('click', function () {
                if (currentView === 'browser' && /^portal:\/\/phim-moi/i.test(currentBrowserContextUrl || '')) {
                    var surfaceEl = document.getElementById('browser-portal-surface');
                    if (surfaceEl) window.TVRemote.focusFirst(surfaceEl);
                } else {
                    openBuiltInPortal('portal://phim-moi', false);
                }
            });
        }
        var navPills = document.querySelectorAll('#top-nav .nav-pill[data-nav]');
        for (var i = 0; i < navPills.length; i++) {
            navPills[i].addEventListener('click', function (e) {
                var targetView = e.currentTarget.getAttribute('data-nav');
                if (targetView === currentView) {
                    var activeViewEl = document.getElementById('view-' + targetView);
                    if (activeViewEl) window.TVRemote.focusFirst(activeViewEl);
                } else {
                    switchView(targetView, false);
                }
            });
        }

        // Home static buttons
        document.getElementById('btn-home-toggle-remove-mode').addEventListener('click', function () {
            homeRecentRemoveMode = !homeRecentRemoveMode;
            if (homeRecentRemoveMode) {
                homeMovieRemoveMode = false;
                homeWebsiteRemoveMode = false;
            }
            renderHomeView();
            if (homeRecentRemoveMode) {
                var firstCard = document.querySelector('#home-recent-rail .media-card');
                if (firstCard) window.TVRemote.setFocus(firstCard);
                showToast('Chế độ xóa lẻ: Bấm OK vào thẻ bất kỳ để xóa');
            } else {
                window.TVRemote.setFocus(document.getElementById('btn-home-toggle-remove-mode'));
            }
        });
        document.getElementById('btn-home-clear-history').addEventListener('click', function () {
            openConfirmModal('Xóa toàn bộ lịch sử xem', 'Bạn có muốn xóa tất cả danh sách Đã xem gần đây?', 'Xóa tất cả', function () {
                homeRecentRemoveMode = false;
                window.TVStorage.clearAllHistory();
                showToast('Đã xóa toàn bộ lịch sử xem');
            });
        });

        var toggleMovieRemoveBtn = document.getElementById('btn-home-toggle-movie-remove-mode');
        if (toggleMovieRemoveBtn) {
            toggleMovieRemoveBtn.addEventListener('click', function () {
                homeMovieRemoveMode = !homeMovieRemoveMode;
                if (homeMovieRemoveMode) {
                    homeRecentRemoveMode = false;
                    homeWebsiteRemoveMode = false;
                }
                renderHomeView();
                if (homeMovieRemoveMode) {
                    var firstMovCard = document.querySelector('#home-movies-rail .media-card');
                    if (firstMovCard) window.TVRemote.setFocus(firstMovCard);
                    showToast('Chế độ xóa phim: Bấm OK vào thẻ phim bất kỳ để xóa khỏi Tủ phim');
                } else {
                    window.TVRemote.setFocus(toggleMovieRemoveBtn);
                }
            });
        }
        var clearMoviesBtn = document.getElementById('btn-home-clear-movies');
        if (clearMoviesBtn) {
            clearMoviesBtn.addEventListener('click', function () {
                var count = window.TVStorage.getMovies().length;
                openConfirmModal('Xóa toàn bộ Tủ phim', 'Bạn có muốn xóa tất cả ' + count + ' bộ phim trong Tủ phim & Danh sách tập của tôi?', 'Xóa tất cả phim', function () {
                    homeMovieRemoveMode = false;
                    selectedMovieId = null;
                    window.TVStorage.clearAllMovies();
                    showToast('Đã xóa toàn bộ phim trong Tủ phim');
                });
            });
        }
        var homeOpenPortalBtn = document.getElementById('btn-home-open-portal');
        if (homeOpenPortalBtn) {
            homeOpenPortalBtn.addEventListener('click', function () {
                openBuiltInPortal('portal://phim-moi', true);
            });
        }
        document.getElementById('btn-home-add-movie').addEventListener('click', function () {
            openOnlineSearchModal('');
        });

        var toggleWebRemoveBtn = document.getElementById('btn-home-toggle-website-remove-mode');
        if (toggleWebRemoveBtn) {
            toggleWebRemoveBtn.addEventListener('click', function () {
                homeWebsiteRemoveMode = !homeWebsiteRemoveMode;
                if (homeWebsiteRemoveMode) {
                    homeRecentRemoveMode = false;
                    homeMovieRemoveMode = false;
                }
                renderHomeView();
                if (homeWebsiteRemoveMode) {
                    var firstSiteCard = document.querySelector('#home-websites-rail [data-website-id]');
                    if (firstSiteCard) window.TVRemote.setFocus(firstSiteCard);
                    showToast('Chế độ xóa web: Bấm OK vào thẻ website bất kỳ để xóa');
                } else {
                    window.TVRemote.setFocus(toggleWebRemoveBtn);
                }
            });
        }
        var clearWebsitesBtn = document.getElementById('btn-home-clear-websites');
        if (clearWebsitesBtn) {
            clearWebsitesBtn.addEventListener('click', function () {
                var wCount = window.TVStorage.getWebsites().length;
                openConfirmModal('Xóa toàn bộ Website đã lưu', 'Bạn có muốn xóa tất cả ' + wCount + ' website trong mục Website của tôi?', 'Xóa tất cả web', function () {
                    homeWebsiteRemoveMode = false;
                    window.TVStorage.clearAllWebsites();
                    showToast('Đã xóa toàn bộ danh sách Website');
                });
            });
        }
        document.getElementById('btn-home-add-website').addEventListener('click', function () {
            openWebsiteModal(null);
        });

        // Browser Omnibox (HTTP/URL vs Google Search) & Dedicated In-Site Search Bar
        var urlInput = document.getElementById('browser-url-input');
        var searchForm = document.getElementById('browser-search-form');
        if (searchForm) {
            searchForm.addEventListener('submit', function (e) {
                e.preventDefault();
                try { urlInput.blur(); } catch (err) {}
                navigateBrowserTo(urlInput.value, true);
            });
        }
        urlInput.addEventListener('input', function () {
            syncOmniboxIndicator(urlInput.value);
        });
        urlInput.addEventListener('focus', function () {
            syncOmniboxIndicator(urlInput.value);
        });
        bindSamsungSmartSearchInput(urlInput, {
            autoClearPortal: true,
            onSubmit: function (val) {
                navigateBrowserTo(val, true);
            }
        });
        var clearInputBtn = document.getElementById('btn-browser-clear-input');
        if (clearInputBtn) {
            clearInputBtn.addEventListener('click', function () {
                urlInput.value = '';
                syncOmniboxIndicator('');
                window.TVRemote.setFocus(urlInput);
                urlInput.focus();
            });
        }
        document.getElementById('btn-browser-go').addEventListener('click', function () {
            navigateBrowserTo(urlInput.value, true);
        });

        // Dedicated In-Site Search Bar (Searches ONLY inside the website currently open)
        var insiteInput = document.getElementById('browser-insite-input');
        var insiteScopeBadge = document.getElementById('insite-scope-badge');
        if (insiteScopeBadge && insiteInput) {
            insiteScopeBadge.addEventListener('click', function () {
                window.TVRemote.setFocus(insiteInput);
                insiteInput.focus();
            });
        }
        var insiteForm = document.getElementById('browser-insite-form');
        if (insiteForm && insiteInput) {
            insiteForm.addEventListener('submit', function (e) {
                e.preventDefault();
                try { insiteInput.blur(); } catch (err) {}
                executeInSiteSearch(insiteInput.value);
            });
            bindSamsungSmartSearchInput(insiteInput, {
                autoClearPortal: false,
                onSubmit: function (val) {
                    executeInSiteSearch(val);
                },
                onLiveType: function (val) {
                    // Live instant filter ONLY when inside built-in Kho Phim / HHKungfu portal
                    var iframe = document.getElementById('browser-iframe');
                    var isPortalShown = !iframe || iframe.classList.contains('is-hidden');
                    if (isPortalShown && /^portal:\/\//i.test(currentBrowserContextUrl)) {
                        var isHhk = /^portal:\/\/(hhkungfu|search-hhkungfu)/i.test(currentBrowserContextUrl);
                        renderPortalCategoryView(isHhk ? 'hhkungfu' : 'phim-moi', 1, val);
                    }
                }
            });
        }
        var insiteClearBtn = document.getElementById('btn-insite-clear');
        if (insiteClearBtn && insiteInput) {
            insiteClearBtn.addEventListener('click', function () {
                insiteInput.value = '';
                window.TVRemote.setFocus(insiteInput);
                insiteInput.focus();
            });
        }
        var insiteSubmitBtn = document.getElementById('btn-insite-submit');
        if (insiteSubmitBtn && insiteInput) {
            insiteSubmitBtn.addEventListener('click', function () {
                executeInSiteSearch(insiteInput.value);
            });
        }
        document.getElementById('btn-browser-external').addEventListener('click', function () {
            openExternalLaunchModal(urlInput.value);
        });
        document.getElementById('btn-browser-search-hls').addEventListener('click', function () {
            openOnlineSearchModal(urlInput.value);
        });
        document.getElementById('btn-browser-back').addEventListener('click', function () {
            if (browserIndex > 0) {
                browserIndex--;
                navigateBrowserTo(browserHistory[browserIndex], false);
            } else {
                showToast('Không có trang trước đó');
            }
        });
        document.getElementById('btn-browser-forward').addEventListener('click', function () {
            if (browserIndex < browserHistory.length - 1) {
                browserIndex++;
                navigateBrowserTo(browserHistory[browserIndex], false);
            } else {
                showToast('Không có trang tiếp theo');
            }
        });
        document.getElementById('btn-browser-reload').addEventListener('click', function () {
            var cur = browserHistory[browserIndex] || urlInput.value;
            if (cur) navigateBrowserTo(cur, false);
        });
        var browserPortalHomeBtn = document.getElementById('btn-browser-portal-home');
        if (browserPortalHomeBtn) {
            browserPortalHomeBtn.addEventListener('click', function () {
                navigateBrowserTo('portal://phim-moi', true);
            });
        }
        document.getElementById('btn-browser-video-mode').addEventListener('click', function () {
            inspectIframeForHtml5Video();
            if (detectedVideoUrl) {
                window.TVPlayer.openDirectUrl(detectedVideoUrl, getHostname(detectedVideoUrl) + ' Video');
            } else if (isDirectVideoStreamUrl(urlInput.value)) {
                window.TVPlayer.openDirectUrl(window.TVStorage.normalizeUrl(urlInput.value), 'Video Trực Tuyến');
            } else {
                openDirectVideoPromptModal(urlInput.value);
            }
        });
        document.getElementById('btn-browser-save-site').addEventListener('click', function () {
            openWebsiteModal(null, urlInput.value);
        });
        document.getElementById('btn-browser-add-ep').addEventListener('click', function () {
            openSaveLinkToEpisodeModal(detectedVideoUrl || urlInput.value);
        });

        var cursorToggleBtn = document.getElementById('btn-browser-cursor-toggle');
        if (cursorToggleBtn) {
            cursorToggleBtn.addEventListener('click', function () {
                var iframe = document.getElementById('browser-iframe');
                if (!iframe || iframe.classList.contains('is-hidden')) {
                    showToast('Chuột ảo dùng khi đang mở trang ở chế độ Web Gốc (Proxy)');
                    return;
                }
                setVirtualCursorMode(!virtualCursorActive);
                showToast(virtualCursorActive ? 'Đã bật Chuột ảo TV (4 phím mũi tên để rê, OK để bấm, Back để thoát)' : 'Đã tắt Chuột ảo TV');
            });
        }

        var proxyWebBtn = document.getElementById('btn-browser-proxy-web');
        if (proxyWebBtn) {
            proxyWebBtn.addEventListener('click', function () {
                var target = urlInput.value.trim() || activeExternalWebUrl || 'https://hhkungfu.ee';
                if (/^portal:\/\//i.test(target)) target = activeExternalWebUrl || 'https://hhkungfu.ee';
                navigateBrowserTo(target, true, 'proxy-web');
            });
        }

        window.addEventListener('message', function (ev) {
            var d = ev && ev.data;
            if (!d || !d.type) return;
            if (d.type === 'tv-proxy-navigated' && d.url) {
                activeExternalWebUrl = d.url;
                urlInput.value = d.url;
                syncOmniboxIndicator(d.url);
                syncInSiteSearchContext(d.url);
                window.TVStorage.saveBrowserUrl(d.url);
            } else if (d.type === 'tv-insite-search-handled' && d.reqId === pendingInSiteReqId) {
                pendingInSiteReqId = 0;
                clearTimeout(pendingInSiteFallbackTimer);
                if (d.url) {
                    activeExternalWebUrl = d.url;
                    urlInput.value = d.url;
                    syncOmniboxIndicator(d.url);
                    window.TVStorage.saveBrowserUrl(d.url);
                }
            } else if (d.type === 'tv-insite-search-miss' && d.reqId === pendingInSiteReqId) {
                pendingInSiteReqId = 0;
                clearTimeout(pendingInSiteFallbackTimer);
                var qFallback = insiteInput ? insiteInput.value.trim() : '';
                if (qFallback && window.TVResolver && window.TVResolver.buildInSiteSearchUrl) {
                    var fbUrl = window.TVResolver.buildInSiteSearchUrl(currentBrowserContextUrl, qFallback);
                    if (fbUrl) navigateBrowserTo(fbUrl, true);
                }
            } else if (d.type === 'tv-site-google-login-intercepted') {
                openExternalSiteGoogleLoginModal(d.siteUrl || activeExternalWebUrl);
            } else if (d.type === 'tv-proxy-video-found' && d.url) {
                detectedVideoUrl = d.url;
                document.getElementById('browser-video-btn-label').textContent = 'Phát Video Toàn Màn Hình';
            }
        });

        document.getElementById('btn-browser-scroll-up').addEventListener('click', function () {
            var surface = document.getElementById('browser-portal-surface');
            if (surface && !surface.classList.contains('is-hidden')) {
                window.TVRemote.safeScrollBy(surface, 0, -420);
                return;
            }
            var iframe = document.getElementById('browser-iframe');
            if (iframe && iframe.contentWindow) {
                try {
                    iframe.contentWindow.postMessage({ type: 'tv-cursor-scroll', dy: -360 }, '*');
                } catch (err) {}
                try {
                    window.TVRemote.safeScrollBy(iframe.contentWindow, 0, -360);
                } catch (e) {}
            }
        });
        document.getElementById('btn-browser-scroll-down').addEventListener('click', function () {
            var surface = document.getElementById('browser-portal-surface');
            if (surface && !surface.classList.contains('is-hidden')) {
                window.TVRemote.safeScrollBy(surface, 0, 420);
                return;
            }
            var iframe = document.getElementById('browser-iframe');
            if (iframe && iframe.contentWindow) {
                try {
                    iframe.contentWindow.postMessage({ type: 'tv-cursor-scroll', dy: 360 }, '*');
                } catch (err) {}
                try {
                    window.TVRemote.safeScrollBy(iframe.contentWindow, 0, 360);
                } catch (e) {}
            }
        });

        document.getElementById('browser-iframe').addEventListener('load', function () {
            inspectIframeForHtml5Video();
        });

        // Movies, Websites, History buttons
        document.getElementById('btn-movies-filter-all').addEventListener('click', function () {
            movieFilterFavOnly = false;
            renderMoviesView();
        });
        document.getElementById('btn-movies-filter-fav').addEventListener('click', function () {
            movieFilterFavOnly = true;
            renderMoviesView();
        });
        document.getElementById('btn-movies-online-search').addEventListener('click', function () {
            openOnlineSearchModal('');
        });
        document.getElementById('btn-movies-create').addEventListener('click', function () {
            openMovieModal(null);
        });
        document.getElementById('btn-websites-create').addEventListener('click', function () {
            openWebsiteModal(null);
        });
        document.getElementById('btn-history-clear-all').addEventListener('click', function () {
            openConfirmModal('Xóa toàn bộ lịch sử', 'Xóa tất cả lịch sử xem và tiến độ đã lưu trên TV?', 'Xóa tất cả', function () {
                window.TVStorage.clearAllHistory();
                showToast('Đã xóa toàn bộ lịch sử xem');
            });
        });

        // Modal close button
        document.getElementById('btn-modal-close').addEventListener('click', closeModal);
    }

    function boot() {
        // CSP-compliant poster fallback listener (no inline onerror attributes)
        document.addEventListener('error', function (e) {
            var t = e.target;
            if (t && t.tagName === 'IMG' && t.classList && t.classList.contains('tv-poster-img')) {
                t.classList.add('is-hidden');
                if (t.nextElementSibling && t.nextElementSibling.classList) {
                    t.nextElementSibling.classList.remove('is-hidden');
                }
            }
        }, true);

        var isTizenDevice = !!(window.tizen && window.tizen.application);
        var hasCustomProxy = !!(window.TVStorage && window.TVStorage.getSettings && window.TVStorage.getSettings().customProxyUrl);
        if (window.TVResolver && typeof window.TVResolver.ensureProxyReady === 'function' && (!isTizenDevice || hasCustomProxy)) {
            window.TVResolver.ensureProxyReady(true);
        }

        if (window.TVGoogleAuth && typeof window.TVGoogleAuth.init === 'function') {
            window.TVGoogleAuth.init();
            window.TVGoogleAuth.subscribe(function () {
                syncHeaderGoogleBadge();
                if (currentView === 'settings') {
                    renderSettingsView();
                    window.TVRemote.refreshFocus();
                }
            });
        }

        if (window.TVOTA && typeof window.TVOTA.subscribe === 'function') {
            window.TVOTA.subscribe(function () {
                syncOtaHeaderAndNavIndicators();
                if (currentView === 'settings' && !modalOpen) {
                    renderSettingsView();
                    window.TVRemote.refreshFocus();
                }
            });
        }

        window.TVIcons.hydrate(document);
        syncHeaderGoogleBadge();
        syncOtaHeaderAndNavIndicators();
        syncOmniboxIndicator('');
        syncInSiteSearchContext('portal://phim-moi');
        updateClock();
        setInterval(updateClock, 15000);
        updateNetworkStatusBadge(false);
        window.addEventListener('online', function () { updateNetworkStatusBadge(true); });
        window.addEventListener('offline', function () { updateNetworkStatusBadge(true); });

        bindStaticButtons();

        window.TVPlayer.init({
            onOpenInBrowser: function (url) {
                switchView('browser', false);
                navigateBrowserTo(url, true);
            }
        });

        window.TVRemote.init({
            intercept: function (action, ev, currentEl) {
                if (modalOpen) {
                    if (action === 'BACK') {
                        closeModal();
                        return true;
                    }
                    return false;
                }
                if (window.TVPlayer.isOpen()) {
                    return window.TVPlayer.handleRemoteKey(action, currentEl);
                }
                if (virtualCursorActive && currentView === 'browser') {
                    return handleVirtualCursorKey(action);
                }
                return false;
            },
            onBack: function () {
                if (modalOpen) {
                    closeModal();
                    return;
                }
                if (window.TVPlayer.isOpen()) {
                    window.TVPlayer.close();
                    return;
                }
                if (currentView !== 'home') {
                    switchView('home', false);
                    window.TVRemote.setFocus(document.querySelector('#top-nav [data-nav="home"]'));
                    return;
                }
                if (homeRecentRemoveMode || homeMovieRemoveMode || homeWebsiteRemoveMode) {
                    var restoreBtnId = homeRecentRemoveMode
                        ? 'btn-home-toggle-remove-mode'
                        : (homeMovieRemoveMode ? 'btn-home-toggle-movie-remove-mode' : 'btn-home-toggle-website-remove-mode');
                    homeRecentRemoveMode = false;
                    homeMovieRemoveMode = false;
                    homeWebsiteRemoveMode = false;
                    renderHomeView();
                    var restoreEl = document.getElementById(restoreBtnId);
                    if (restoreEl && !restoreEl.classList.contains('is-hidden')) {
                        window.TVRemote.setFocus(restoreEl);
                    } else {
                        window.TVRemote.focusFirst(document.getElementById('view-home'));
                    }
                    showToast('Đã thoát chế độ xóa lẻ');
                    return;
                }
                openConfirmModal('Thoát ứng dụng', 'Bạn có muốn đóng ứng dụng TV Movie Browser?', 'Thoát ứng dụng', function () {
                    exitTizenApplication();
                });
            },
            onMediaKey: function (action) {
                // Quick single-card delete via PC Delete key or Samsung Remote Red button
                if ((action === 'DELETE' || action === 'RED') && !window.TVPlayer.isOpen() && !modalOpen) {
                    var focused = window.TVRemote.getCurrentFocus();
                    var histId = focused && focused.getAttribute ? focused.getAttribute('data-history-id') : null;
                    if (histId) {
                        var title = focused.getAttribute('data-history-title') || 'mục này';
                        window.TVStorage.removeHistoryItem(histId);
                        showToast('Đã xóa "' + title + '" khỏi Đã xem gần đây');
                        return true;
                    }
                    var movId = focused && focused.getAttribute ? focused.getAttribute('data-movie-id') : null;
                    if (movId) {
                        var movTitle = focused.getAttribute('data-movie-title') || 'bộ phim này';
                        if (selectedMovieId === movId) selectedMovieId = null;
                        window.TVStorage.deleteMovie(movId);
                        showToast('Đã xóa "' + movTitle + '" khỏi Tủ phim');
                        return true;
                    }
                    var siteId = focused && focused.getAttribute ? focused.getAttribute('data-website-id') : null;
                    if (siteId) {
                        var siteName = focused.getAttribute('data-website-name') || 'website này';
                        window.TVStorage.deleteWebsite(siteId);
                        showToast('Đã xóa website "' + siteName + '"');
                        return true;
                    }
                }
                // Pressing Play on Home immediately resumes latest movie!
                if ((action === 'PLAY_PAUSE' || action === 'PLAY') && !window.TVPlayer.isOpen() && !modalOpen) {
                    var hist = window.TVStorage.getHistory();
                    if (hist.length > 0) {
                        resumeFromHistoryItem(hist[0]);
                        return true;
                    }
                }
                return false;
            }
        });

        window.TVStorage.init().then(function () {
            window.TVStorage.subscribe(function () {
                renderActiveView();
                setTimeout(function () {
                    window.TVRemote.refreshFocus();
                }, 20);
            });

            renderActiveView();
            syncBrowserNavButtonsState();
            var splashEl = document.getElementById('app-boot-splash');
            if (splashEl) {
                splashEl.classList.add('is-dismissed');
            }
            if (window.TVOTA && typeof window.TVOTA.markBootHealthy === 'function') {
                window.TVOTA.markBootHealthy();
                var bootOtaSt = window.TVOTA.getStatus();
                if (bootOtaSt.lastRollbackReason) {
                    showToast(bootOtaSt.lastRollbackReason);
                    if (window.TVOTA.clearRollbackNotice) window.TVOTA.clearRollbackNotice();
                } else if (bootOtaSt.config && bootOtaSt.config.autoCheck !== false) {
                    setTimeout(function () {
                        if (!window.TVOTA) return;
                        window.TVOTA.checkForUpdate({ source: 'github', silent: true }).then(function (chk) {
                            if (chk && chk.ok && chk.hasUpdate) {
                                showToast('Đã có bản cập nhật mới v' + chk.remoteVersion + '! Vào Cài đặt → Cập nhật ứng dụng để tải về.');
                            }
                        });
                    }, 3500);
                }
            }
            setTimeout(function () {
                var heroResume = document.getElementById('btn-hero-resume') || document.getElementById('btn-hero-open-browser');
                if (heroResume) {
                    window.TVRemote.setFocus(heroResume);
                } else {
                    window.TVRemote.focusFirst();
                }
            }, 40);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})(window);
