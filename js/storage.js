(function (window) {
    'use strict';

    /* ---------- TIZEN 3.0+ (CHROMIUM 47+) BASELINE POLYFILLS ---------- */
    if (typeof Object.assign !== 'function') {
        Object.assign = function (target) {
            if (target == null) throw new TypeError('Cannot convert undefined or null to object');
            var to = Object(target);
            for (var index = 1; index < arguments.length; index++) {
                var nextSource = arguments[index];
                if (nextSource != null) {
                    for (var nextKey in nextSource) {
                        if (Object.prototype.hasOwnProperty.call(nextSource, nextKey)) {
                            to[nextKey] = nextSource[nextKey];
                        }
                    }
                }
            }
            return to;
        };
    }

    if (window.Element && !window.Element.prototype.matches) {
        window.Element.prototype.matches =
            window.Element.prototype.msMatchesSelector ||
            window.Element.prototype.webkitMatchesSelector ||
            function (s) {
                var matches = (this.document || this.ownerDocument).querySelectorAll(s);
                var i = matches.length;
                while (--i >= 0 && matches.item(i) !== this) {}
                return i > -1;
            };
    }

    if (window.Element && !window.Element.prototype.closest) {
        window.Element.prototype.closest = function (s) {
            var el = this;
            while (el != null && el.nodeType === 1) {
                if (window.Element.prototype.matches.call(el, s)) return el;
                el = el.parentElement || el.parentNode;
            }
            return null;
        };
    }

    var LS_KEY = 'tv_movie_browser_state_v1';
    var LS_PROGRESS_FAST_KEY = 'tv_movie_browser_progress_fast_v1';
    var DEFERRED_PERSIST_MS = 60000;
    var IDB_NAME = 'TVMovieBrowserDB';
    var IDB_VERSION = 1;
    var IDB_STORE = 'app_state';
    var IDB_RECORD_KEY = 'root_state';

    function uid(prefix) {
        return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
    }

    function normalizeUrl(raw) {
        if (!raw) return '';
        var trimmed = String(raw).trim();
        if (!trimmed) return '';
        if (!/^https?:\/\//i.test(trimmed) && !/^portal:\/\//i.test(trimmed) && !/^websearch:\/\//i.test(trimmed)) {
            return 'https://' + trimmed;
        }
        return trimmed;
    }

    function getDefaultState() {
        var now = Date.now();
        var m1Id = 'mov_sintel';
        var m1Ep1 = 'ep_sintel_1';
        var m1Ep2 = 'ep_sintel_2';
        var m1Ep3 = 'ep_sintel_3';

        var m2Id = 'mov_steel';
        var m2Ep1 = 'ep_steel_1';
        var m2Ep2 = 'ep_steel_2';

        var m3Id = 'mov_cosmos';
        var m3Ep1 = 'ep_cosmos_1';
        var m3Ep2 = 'ep_cosmos_2';

        return {
            version: 3,
            updatedAt: now,
            settings: {
                autoNext: true,
                autoNextDelay: 5,
                seekStep: 10,
                autoResume: true,
                videoFit: 'contain',
                volume: 85,
                playerEngine: 'auto',
                videoQuality: 'auto',
                customProxyUrl: ''
            },
            browserState: {
                lastUrl: 'portal://phim-moi',
                recentUrls: [
                    'portal://phim-moi',
                    'portal://phim-bo',
                    'portal://phim-le'
                ]
            },
            websites: [
                {
                    id: 'web_portal_new',
                    name: 'Kho Phim Mới (HLS Trong App)',
                    url: 'portal://phim-moi',
                    icon: 'flame',
                    color: '#E11D48',
                    favorite: true,
                    note: 'Duyệt & xem phim HD trực tiếp trong ứng dụng (Không bị chặn Iframe)',
                    createdAt: now - 86400000 * 6,
                    lastVisitedAt: now - 600000
                },
                {
                    id: 'web_hhkungfu',
                    name: 'HHKungfu Hoạt Hình 3D',
                    url: 'https://hhkungfu.ee',
                    icon: 'star',
                    color: '#F59E0B',
                    favorite: true,
                    note: 'Tích hợp trực tiếp Hoạt Hình Kungfu 3D 1080P/4K & Proxy Web Gốc',
                    createdAt: now - 86400000 * 5.5,
                    lastVisitedAt: now - 900000
                },
                {
                    id: 'web_portal_series',
                    name: 'Kho Phim Bộ (Vietsub & TM)',
                    url: 'portal://phim-bo',
                    icon: 'film',
                    color: '#8B5CF6',
                    favorite: true,
                    note: 'Phim bộ trọn bộ nhiều tập, tự động chuyển tập & lưu tiến độ',
                    createdAt: now - 86400000 * 5,
                    lastVisitedAt: now - 1200000
                },
                {
                    id: 'web_fpt',
                    name: 'FPT Play Web',
                    url: 'https://fptplay.vn',
                    icon: 'tv',
                    color: '#F97316',
                    favorite: false,
                    note: 'Mở trực tiếp trong ứng dụng qua Local Proxy & Chuột ảo TV',
                    createdAt: now - 86400000 * 3,
                    lastVisitedAt: 0
                },
                {
                    id: 'web_tv360',
                    name: 'TV360 Giải Trí',
                    url: 'https://tv360.vn',
                    icon: 'play',
                    color: '#0EA5E9',
                    favorite: false,
                    note: 'Mở trực tiếp trong ứng dụng qua Local Proxy & Chuột ảo TV',
                    createdAt: now - 86400000 * 2,
                    lastVisitedAt: 0
                }
            ],
            movies: [
                {
                    id: m1Id,
                    title: 'Sintel: Chiến Binh Rồng (Demo HD)',
                    poster: '',
                    backdropColor: '#9F1239',
                    category: 'Phiêu lưu • Giả tưởng • 4K Demo',
                    year: '2024',
                    description: 'Bộ phim mẫu chuẩn HTML5 HD dùng để kiểm thử ngay chế độ Toàn màn hình, Tua nhanh, Lưu tiến độ xem và Tự động chuyển tập trên TV Samsung U8500H.',
                    favorite: true,
                    createdAt: now - 86400000 * 3,
                    updatedAt: now - 1800000,
                    episodes: [
                        {
                            id: m1Ep1,
                            name: 'Tập 1',
                            url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4'
                        },
                        {
                            id: m1Ep2,
                            name: 'Tập 2',
                            url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4'
                        },
                        {
                            id: m1Ep3,
                            name: 'Tập 3',
                            url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'
                        }
                    ]
                },
                {
                    id: m2Id,
                    title: 'Tears of Steel: Kỷ Nguyên Thép',
                    poster: '',
                    backdropColor: '#1D4ED8',
                    category: 'Khoa học viễn tưởng • Hành động',
                    year: '2025',
                    description: 'Cuộc chiến giải cứu Amsterdam trong thế giới tương lai hậu tận thế. Hỗ trợ kiểm thử chuyển tập mượt mà bằng Remote Samsung.',
                    favorite: true,
                    createdAt: now - 86400000 * 2,
                    updatedAt: now - 7200000,
                    episodes: [
                        {
                            id: m2Ep1,
                            name: 'Tập 1',
                            url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4'
                        },
                        {
                            id: m2Ep2,
                            name: 'Tập 2',
                            url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4'
                        }
                    ]
                },
                {
                    id: m3Id,
                    title: 'Big Buck Bunny: Khu Rừng Kỳ Diệu',
                    poster: '',
                    backdropColor: '#047857',
                    category: 'Hoạt hình • Gia đình',
                    year: '2024',
                    description: 'Phim hoạt hình độ nét cao giúp kiểm tra âm lượng, độ mượt hình ảnh 60fps và chức năng Auto Next trên màn hình 43 inch.',
                    favorite: false,
                    createdAt: now - 86400000,
                    updatedAt: now - 86400000,
                    episodes: [
                        {
                            id: m3Ep1,
                            name: 'Tập 1',
                            url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
                        },
                        {
                            id: m3Ep2,
                            name: 'Tập 2',
                            url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4'
                        }
                    ]
                }
            ],
            progress: {
                mov_sintel: {
                    currentEpisodeId: m1Ep1,
                    currentEpisodeIndex: 0,
                    lastWatchedAt: now - 1800000,
                    episodes: {
                        ep_sintel_1: {
                            position: 185,
                            duration: 888,
                            percent: 21,
                            updatedAt: now - 1800000
                        }
                    }
                },
                mov_steel: {
                    currentEpisodeId: m2Ep1,
                    currentEpisodeIndex: 0,
                    lastWatchedAt: now - 7200000,
                    episodes: {
                        ep_steel_1: {
                            position: 312,
                            duration: 734,
                            percent: 43,
                            updatedAt: now - 7200000
                        }
                    }
                }
            },
            history: [
                {
                    id: 'hist_demo_1',
                    movieId: m1Id,
                    movieTitle: 'Sintel: Chiến Binh Rồng (Demo HD)',
                    poster: '',
                    backdropColor: '#9F1239',
                    episodeId: m1Ep1,
                    episodeName: 'Tập 1',
                    episodeIndex: 0,
                    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
                    position: 185,
                    duration: 888,
                    percent: 21,
                    watchedAt: now - 1800000
                },
                {
                    id: 'hist_demo_2',
                    movieId: m2Id,
                    movieTitle: 'Tears of Steel: Kỷ Nguyên Thép',
                    poster: '',
                    backdropColor: '#1D4ED8',
                    episodeId: m2Ep1,
                    episodeName: 'Tập 1',
                    episodeIndex: 0,
                    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
                    position: 312,
                    duration: 734,
                    percent: 43,
                    watchedAt: now - 7200000
                }
            ]
        };
    }

    var state = null;
    var dbInstance = null;
    var listeners = [];
    var idbDebounceTimer = null;
    var deferredPersistTimer = null;
    var hasPendingDeferredPersist = false;
    var lastLocalStorageOk = true;
    var lastStorageBytes = 0;

    function openIndexedDB() {
        return new Promise(function (resolve) {
            if (!window.indexedDB) {
                resolve(null);
                return;
            }
            try {
                var req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
                req.onupgradeneeded = function (e) {
                    var db = e.target.result;
                    if (!db.objectStoreNames.contains(IDB_STORE)) {
                        db.createObjectStore(IDB_STORE);
                    }
                };
                req.onsuccess = function (e) {
                    dbInstance = e.target.result;
                    resolve(dbInstance);
                };
                req.onerror = function () {
                    resolve(null);
                };
            } catch (err) {
                resolve(null);
            }
        });
    }

    function readFromIndexedDB(db) {
        return new Promise(function (resolve) {
            if (!db) {
                resolve(null);
                return;
            }
            try {
                var tx = db.transaction([IDB_STORE], 'readonly');
                var store = tx.objectStore(IDB_STORE);
                var req = store.get(IDB_RECORD_KEY);
                req.onsuccess = function () {
                    resolve(req.result || null);
                };
                req.onerror = function () {
                    resolve(null);
                };
            } catch (err) {
                resolve(null);
            }
        });
    }

    function writeToIndexedDB(data, debounced) {
        if (!dbInstance) return;
        function commitWrite() {
            idbDebounceTimer = null;
            if (!dbInstance) return;
            try {
                var tx = dbInstance.transaction([IDB_STORE], 'readwrite');
                var store = tx.objectStore(IDB_STORE);
                store.put(data, IDB_RECORD_KEY);
            } catch (err) {
                console.warn('[TVStorage] IndexedDB write skipped:', err);
            }
        }
        if (debounced) {
            if (idbDebounceTimer) clearTimeout(idbDebounceTimer);
            idbDebounceTimer = setTimeout(commitWrite, 400);
            return;
        }
        if (idbDebounceTimer) {
            clearTimeout(idbDebounceTimer);
            idbDebounceTimer = null;
        }
        commitWrite();
    }

    function readFromLocalStorage() {
        try {
            var raw = window.localStorage.getItem(LS_KEY);
            if (!raw) return null;
            lastStorageBytes = raw.length;
            return JSON.parse(raw);
        } catch (err) {
            return null;
        }
    }

    function writeToLocalStorage(data) {
        try {
            var serialized = JSON.stringify(data);
            lastStorageBytes = serialized.length;
            window.localStorage.setItem(LS_KEY, serialized);
            lastLocalStorageOk = true;
        } catch (err) {
            lastLocalStorageOk = false;
            console.warn('[TVStorage] LocalStorage write warning:', err);
        }
    }

    function sanitizeState(candidate) {
        var base = getDefaultState();
        if (!candidate || typeof candidate !== 'object') return base;
        var websites = Array.isArray(candidate.websites) ? candidate.websites : base.websites;
        var bState = Object.assign({}, base.browserState, candidate.browserState || {});

        // Seamless migration from v1/v2 -> v3 so existing localStorage adds HHKungfu 3D shortcut
        if (!candidate.version || candidate.version < 2) {
            bState.lastUrl = 'portal://phim-moi';
            var hasPortal = websites.some(function (w) { return w && /^portal:\/\//i.test(w.url); });
            if (!hasPortal) {
                websites = [base.websites[0], base.websites[2]].concat(websites);
            }
        }
        if (!candidate.version || candidate.version < 3) {
            var hasHhk = websites.some(function (w) { return w && /hhkungfu/i.test(w.url); });
            if (!hasHhk) {
                websites.splice(1, 0, base.websites[1]);
            }
        }
        websites = websites.map(function (w) {
            if (w && (w.id === 'web_tv360' || w.id === 'web_fpt') && /\(Mở cửa sổ riêng\)/.test(w.name || '')) {
                return Object.assign({}, w, {
                    name: String(w.name).replace(/\s*\(Mở cửa sổ riêng\)/, ''),
                    note: 'Mở trực tiếp trong ứng dụng qua Local Proxy & Chuột ảo TV'
                });
            }
            return w;
        });

        var mergedSettings = Object.assign({}, base.settings, candidate.settings || {});
        if (['720p', '1080p', 'auto'].indexOf(mergedSettings.videoQuality) === -1) {
            mergedSettings.videoQuality = 'auto';
        }
        mergedSettings.customProxyUrl = String(mergedSettings.customProxyUrl || '').trim().replace(/\/+$/, '');

        var brokenDemoPosterRe = /^https?:\/\/commondatastorage\.googleapis\.com\/gtv-videos-bucket\/sample\/images\//i;
        var cleanMovies = (Array.isArray(candidate.movies) ? candidate.movies : base.movies).map(function (m) {
            if (m && brokenDemoPosterRe.test(String(m.poster || ''))) {
                return Object.assign({}, m, { poster: '' });
            }
            return m;
        });
        var cleanHistory = (Array.isArray(candidate.history) ? candidate.history : []).map(function (h) {
            if (h && brokenDemoPosterRe.test(String(h.poster || ''))) {
                return Object.assign({}, h, { poster: '' });
            }
            return h;
        });

        return {
            version: 3,
            updatedAt: candidate.updatedAt || Date.now(),
            settings: mergedSettings,
            browserState: bState,
            websites: websites,
            movies: cleanMovies,
            progress: (candidate.progress && typeof candidate.progress === 'object') ? candidate.progress : {},
            history: cleanHistory
        };
    }

    function writeFastProgressCheckpoint(entry) {
        try {
            if (!window.localStorage || !entry) return;
            window.localStorage.setItem(LS_PROGRESS_FAST_KEY, JSON.stringify({
                movieId: entry.movieId,
                movieTitle: entry.movieTitle,
                poster: entry.poster,
                backdropColor: entry.backdropColor,
                episodeId: entry.episodeId,
                episodeName: entry.episodeName,
                episodeIndex: entry.episodeIndex,
                videoUrl: entry.videoUrl,
                position: entry.position,
                duration: entry.duration,
                percent: entry.percent,
                watchedAt: entry.watchedAt
            }));
        } catch (err) {}
    }

    function readFastProgressCheckpoint() {
        try {
            if (!window.localStorage) return null;
            var raw = window.localStorage.getItem(LS_PROGRESS_FAST_KEY);
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            return (parsed && typeof parsed === 'object' && parsed.movieId && parsed.videoUrl) ? parsed : null;
        } catch (err) {
            return null;
        }
    }

    function clearFastProgressCheckpoint() {
        try {
            if (!window.localStorage) return;
            if (typeof window.localStorage.removeItem === 'function') {
                window.localStorage.removeItem(LS_PROGRESS_FAST_KEY);
            } else {
                window.localStorage.setItem(LS_PROGRESS_FAST_KEY, '');
            }
        } catch (err) {}
    }

    function applyProgressCheckpointToState(cp) {
        if (!state || !cp || !cp.movieId || !cp.videoUrl) return false;
        var movieId = cp.movieId;
        var episodeId = cp.episodeId || ('direct_' + encodeURIComponent(cp.videoUrl).slice(-32));
        var pos = Math.max(0, Math.floor(cp.position || 0));
        var dur = Math.max(0, Math.floor(cp.duration || 0));
        var pct = dur > 0 ? Math.min(100, Math.round((pos / dur) * 100)) : (cp.percent || 0);
        var watchedAt = cp.watchedAt || Date.now();

        if (!state.progress[movieId]) {
            state.progress[movieId] = { episodes: {} };
        }
        state.progress[movieId].currentEpisodeId = episodeId;
        state.progress[movieId].currentEpisodeIndex = cp.episodeIndex || 0;
        state.progress[movieId].lastWatchedAt = watchedAt;
        if (!state.progress[movieId].episodes) {
            state.progress[movieId].episodes = {};
        }
        state.progress[movieId].episodes[episodeId] = {
            position: pos,
            duration: dur,
            percent: pct,
            updatedAt: watchedAt
        };

        state.history = (state.history || []).filter(function (h) {
            if (movieId !== 'direct_stream') {
                return h.movieId !== movieId;
            }
            return h.videoUrl !== cp.videoUrl;
        });
        state.history.unshift({
            id: uid('hist'),
            movieId: movieId,
            movieTitle: cp.movieTitle || 'Video Trực Tuyến',
            poster: cp.poster || '',
            backdropColor: cp.backdropColor || '#9F1239',
            episodeId: episodeId,
            episodeName: cp.episodeName || 'Video trực tiếp',
            episodeIndex: cp.episodeIndex || 0,
            videoUrl: cp.videoUrl,
            position: pos,
            duration: dur,
            percent: pct,
            watchedAt: watchedAt
        });
        if (state.history.length > 40) {
            state.history = state.history.slice(0, 40);
        }
        state.updatedAt = watchedAt;
        return true;
    }

    function flushPendingPersist() {
        if (deferredPersistTimer) {
            clearTimeout(deferredPersistTimer);
            deferredPersistTimer = null;
        }
        if (!hasPendingDeferredPersist || !state) return false;
        hasPendingDeferredPersist = false;
        state.updatedAt = Date.now();
        writeToLocalStorage(state);
        writeToIndexedDB(state, true);
        clearFastProgressCheckpoint();
        return true;
    }

    function scheduleDeferredPersist() {
        hasPendingDeferredPersist = true;
        if (!deferredPersistTimer) {
            deferredPersistTimer = setTimeout(flushPendingPersist, DEFERRED_PERSIST_MS);
        }
    }

    function persist(silent) {
        if (deferredPersistTimer) {
            clearTimeout(deferredPersistTimer);
            deferredPersistTimer = null;
        }
        hasPendingDeferredPersist = false;
        clearFastProgressCheckpoint();
        state.updatedAt = Date.now();
        writeToLocalStorage(state);
        writeToIndexedDB(state, !!silent);
        if (!silent) {
            notify();
        }
    }

    function notify() {
        for (var i = 0; i < listeners.length; i++) {
            try {
                listeners[i](state);
            } catch (err) {
                console.error('[TVStorage] Listener error:', err);
            }
        }
    }

    var TVStorage = {
        uid: uid,
        normalizeUrl: normalizeUrl,

        init: function () {
            var lsData = readFromLocalStorage();
            state = lsData ? sanitizeState(lsData) : getDefaultState();
            if (!lsData) {
                writeToLocalStorage(state);
            }

            return openIndexedDB().then(function (db) {
                return readFromIndexedDB(db);
            }).then(function (idbData) {
                var needsPersist = false;
                if (idbData && idbData.updatedAt && (!lsData || idbData.updatedAt > state.updatedAt)) {
                    state = sanitizeState(idbData);
                    writeToLocalStorage(state);
                } else {
                    writeToIndexedDB(state);
                }
                var fastCp = readFastProgressCheckpoint();
                if (fastCp && fastCp.watchedAt && fastCp.watchedAt > (state.updatedAt || 0)) {
                    needsPersist = applyProgressCheckpointToState(fastCp);
                }
                if (needsPersist) {
                    persist(true);
                }
                return state;
            });
        },

        subscribe: function (fn) {
            if (typeof fn === 'function' && listeners.indexOf(fn) === -1) {
                listeners.push(fn);
            }
            return function () {
                listeners = listeners.filter(function (item) { return item !== fn; });
            };
        },

        unsubscribe: function (fn) {
            listeners = listeners.filter(function (item) { return item !== fn; });
        },

        getDiagnostics: function () {
            var st = this.getState();
            return {
                localStorageOk: lastLocalStorageOk,
                indexedDbOk: !!dbInstance,
                approxBytes: lastStorageBytes || JSON.stringify(st).length,
                websiteCount: st.websites.length,
                movieCount: st.movies.length,
                historyCount: st.history.length
            };
        },

        getState: function () {
            if (!state) state = getDefaultState();
            return state;
        },

        getSettings: function () {
            return this.getState().settings;
        },

        updateSettings: function (patch, silent) {
            state = this.getState();
            state.settings = Object.assign({}, state.settings, patch || {});
            persist(!!silent);
            return state.settings;
        },

        /* ---------- WEBSITES ---------- */
        getWebsites: function () {
            return this.getState().websites.slice().sort(function (a, b) {
                if (!!b.favorite !== !!a.favorite) return b.favorite ? 1 : -1;
                return (b.lastVisitedAt || b.createdAt || 0) - (a.lastVisitedAt || a.createdAt || 0);
            });
        },

        getWebsiteById: function (id) {
            var list = this.getState().websites;
            for (var i = 0; i < list.length; i++) {
                if (list[i].id === id) return list[i];
            }
            return null;
        },

        saveWebsite: function (payload) {
            var cleanUrl = normalizeUrl(payload.url);
            if (!cleanUrl) return null;
            var name = String(payload.name || '').trim();
            if (!name) {
                try {
                    name = new URL(cleanUrl).hostname.replace(/^www\./, '');
                } catch (e) {
                    name = cleanUrl;
                }
            }
            var existing = payload.id ? this.getWebsiteById(payload.id) : null;
            if (existing) {
                existing.name = name;
                existing.url = cleanUrl;
                existing.icon = payload.icon || existing.icon || 'globe';
                existing.color = payload.color || existing.color || '#E11D48';
                existing.note = String(payload.note || '').trim();
                if (typeof payload.favorite === 'boolean') {
                    existing.favorite = payload.favorite;
                }
                persist();
                return existing;
            }
            var item = {
                id: uid('web'),
                name: name,
                url: cleanUrl,
                icon: payload.icon || 'globe',
                color: payload.color || '#E11D48',
                favorite: payload.favorite !== undefined ? !!payload.favorite : true,
                note: String(payload.note || '').trim(),
                createdAt: Date.now(),
                lastVisitedAt: 0
            };
            state.websites.unshift(item);
            persist();
            return item;
        },

        toggleWebsiteFavorite: function (id) {
            var item = this.getWebsiteById(id);
            if (!item) return null;
            item.favorite = !item.favorite;
            persist();
            return item;
        },

        touchWebsite: function (id) {
            var item = this.getWebsiteById(id);
            if (!item) return;
            item.lastVisitedAt = Date.now();
            persist(true);
        },

        deleteWebsite: function (id) {
            state.websites = state.websites.filter(function (w) { return w.id !== id; });
            persist();
        },

        clearAllWebsites: function () {
            state.websites = [];
            persist();
        },

        /* ---------- BROWSER STATE ---------- */
        saveBrowserUrl: function (url) {
            var clean = normalizeUrl(url);
            if (!clean) return;
            state.browserState.lastUrl = clean;
            var recent = (state.browserState.recentUrls || []).filter(function (u) { return u !== clean; });
            recent.unshift(clean);
            state.browserState.recentUrls = recent.slice(0, 12);
            persist(true);
        },

        /* ---------- MOVIES & EPISODE LISTS ---------- */
        getMovies: function () {
            return this.getState().movies.slice().sort(function (a, b) {
                return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
            });
        },

        getMovieById: function (id) {
            var list = this.getState().movies;
            for (var i = 0; i < list.length; i++) {
                if (list[i].id === id) return list[i];
            }
            return null;
        },

        saveMovie: function (payload) {
            var title = String(payload.title || '').trim();
            if (!title) return null;
            var existing = payload.id ? this.getMovieById(payload.id) : null;
            var colors = ['#9F1239', '#1D4ED8', '#047857', '#6D28D9', '#B45309', '#0E7490'];
            if (existing) {
                existing.title = title;
                existing.poster = String(payload.poster || '').trim();
                existing.category = String(payload.category || 'Phim cá nhân').trim();
                existing.year = String(payload.year || new Date().getFullYear()).trim();
                existing.description = String(payload.description || '').trim();
                if (payload.backdropColor) existing.backdropColor = payload.backdropColor;
                if (typeof payload.favorite === 'boolean') existing.favorite = payload.favorite;
                if (Array.isArray(payload.episodes)) {
                    existing.episodes = payload.episodes;
                }
                existing.updatedAt = Date.now();
                persist();
                return existing;
            }
            var movie = {
                id: uid('mov'),
                title: title,
                poster: String(payload.poster || '').trim(),
                backdropColor: payload.backdropColor || colors[state.movies.length % colors.length],
                category: String(payload.category || 'Phim cá nhân').trim(),
                year: String(payload.year || new Date().getFullYear()).trim(),
                description: String(payload.description || '').trim(),
                favorite: payload.favorite !== undefined ? !!payload.favorite : false,
                createdAt: Date.now(),
                updatedAt: Date.now(),
                episodes: Array.isArray(payload.episodes) ? payload.episodes : []
            };
            state.movies.unshift(movie);
            persist();
            return movie;
        },

        toggleMovieFavorite: function (movieId) {
            var movie = this.getMovieById(movieId);
            if (!movie) return null;
            movie.favorite = !movie.favorite;
            movie.updatedAt = Date.now();
            persist();
            return movie;
        },

        deleteMovie: function (movieId) {
            state.movies = state.movies.filter(function (m) { return m.id !== movieId; });
            delete state.progress[movieId];
            state.history = state.history.filter(function (h) { return h.movieId !== movieId; });
            persist();
        },

        clearAllMovies: function () {
            var removedIds = {};
            for (var i = 0; i < state.movies.length; i++) {
                removedIds[state.movies[i].id] = true;
                delete state.progress[state.movies[i].id];
            }
            state.movies = [];
            state.history = state.history.filter(function (h) { return !removedIds[h.movieId]; });
            persist();
        },

        saveEpisode: function (movieId, epPayload) {
            var movie = this.getMovieById(movieId);
            if (!movie) return null;
            var url = String(epPayload.url || '').trim();
            if (!url) return null;
            if (!/^https?:\/\//i.test(url) && !/^file:\/\//i.test(url)) {
                url = 'https://' + url;
            }
            var name = String(epPayload.name || '').trim() || ('Tập ' + (movie.episodes.length + 1));
            if (!Array.isArray(movie.episodes)) movie.episodes = [];

            if (epPayload.id) {
                for (var i = 0; i < movie.episodes.length; i++) {
                    if (movie.episodes[i].id === epPayload.id) {
                        movie.episodes[i].name = name;
                        movie.episodes[i].url = url;
                        movie.updatedAt = Date.now();
                        persist();
                        return movie.episodes[i];
                    }
                }
            }

            var ep = {
                id: uid('ep'),
                name: name,
                url: url
            };
            movie.episodes.push(ep);
            movie.updatedAt = Date.now();
            persist();
            return ep;
        },

        bulkAddEpisodes: function (movieId, rawLines) {
            var movie = this.getMovieById(movieId);
            if (!movie || !rawLines) return 0;
            if (!Array.isArray(movie.episodes)) movie.episodes = [];
            var lines = String(rawLines).split(/\r?\n/);
            var added = 0;
            for (var i = 0; i < lines.length; i++) {
                var line = lines[i].trim();
                if (!line) continue;
                var name = '';
                var url = '';
                if (line.indexOf('|') !== -1) {
                    var parts = line.split('|');
                    name = parts[0].trim();
                    url = parts.slice(1).join('|').trim();
                } else {
                    var httpIdx = line.search(/https?:\/\//i);
                    if (httpIdx > 0) {
                        name = line.slice(0, httpIdx).replace(/[-:]+$/, '').trim();
                        url = line.slice(httpIdx).trim();
                    } else {
                        url = line;
                    }
                }
                if (!url) continue;
                if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
                if (!name) name = 'Tập ' + (movie.episodes.length + 1);
                movie.episodes.push({
                    id: uid('ep'),
                    name: name,
                    url: url
                });
                added++;
            }
            if (added > 0) {
                movie.updatedAt = Date.now();
                persist();
            }
            return added;
        },

        deleteEpisode: function (movieId, episodeId) {
            var movie = this.getMovieById(movieId);
            if (!movie || !Array.isArray(movie.episodes)) return;
            movie.episodes = movie.episodes.filter(function (e) { return e.id !== episodeId; });
            if (state.progress[movieId] && state.progress[movieId].episodes) {
                delete state.progress[movieId].episodes[episodeId];
            }
            state.history = state.history.filter(function (h) { return h.episodeId !== episodeId; });
            movie.updatedAt = Date.now();
            persist();
        },

        /* ---------- PLAYBACK PROGRESS & WATCH HISTORY ---------- */
        getEpisodeProgress: function (movieId, episodeId) {
            var mp = this.getState().progress[movieId];
            if (!mp || !mp.episodes || !mp.episodes[episodeId]) {
                return { position: 0, duration: 0, percent: 0 };
            }
            return mp.episodes[episodeId];
        },

        getMovieResumeInfo: function (movieId) {
            var movie = this.getMovieById(movieId);
            if (!movie || !movie.episodes || movie.episodes.length === 0) return null;
            var mp = this.getState().progress[movieId];
            var epIndex = 0;
            if (mp && typeof mp.currentEpisodeIndex === 'number' && movie.episodes[mp.currentEpisodeIndex]) {
                epIndex = mp.currentEpisodeIndex;
            } else if (mp && mp.currentEpisodeId) {
                for (var i = 0; i < movie.episodes.length; i++) {
                    if (movie.episodes[i].id === mp.currentEpisodeId) {
                        epIndex = i;
                        break;
                    }
                }
            }
            var ep = movie.episodes[epIndex];
            var prog = this.getEpisodeProgress(movieId, ep.id);
            return {
                movie: movie,
                episode: ep,
                episodeIndex: epIndex,
                position: prog.position || 0,
                duration: prog.duration || 0,
                percent: prog.percent || 0
            };
        },

        updatePlaybackProgress: function (info, silent) {
            if (!info || !info.videoUrl) return;
            var movieId = info.movieId || 'direct_stream';
            var episodeId = info.episodeId || ('direct_' + encodeURIComponent(info.videoUrl).slice(-32));
            var pos = Math.max(0, Math.floor(info.position || 0));
            var dur = Math.max(0, Math.floor(info.duration || 0));
            var pct = dur > 0 ? Math.min(100, Math.round((pos / dur) * 100)) : 0;
            var now = Date.now();

            if (!state.progress[movieId]) {
                state.progress[movieId] = { episodes: {} };
            }
            state.progress[movieId].currentEpisodeId = episodeId;
            state.progress[movieId].currentEpisodeIndex = info.episodeIndex || 0;
            state.progress[movieId].lastWatchedAt = now;
            if (!state.progress[movieId].episodes) {
                state.progress[movieId].episodes = {};
            }
            state.progress[movieId].episodes[episodeId] = {
                position: pos,
                duration: dur,
                percent: pct,
                updatedAt: now
            };

            state.history = state.history.filter(function (h) {
                if (movieId !== 'direct_stream') {
                    return h.movieId !== movieId;
                }
                return h.videoUrl !== info.videoUrl;
            });

            var histEntry = {
                id: uid('hist'),
                movieId: movieId,
                movieTitle: info.movieTitle || 'Video Trực Tuyến',
                poster: info.poster || '',
                backdropColor: info.backdropColor || '#9F1239',
                episodeId: episodeId,
                episodeName: info.episodeName || 'Video trực tiếp',
                episodeIndex: info.episodeIndex || 0,
                videoUrl: info.videoUrl,
                position: pos,
                duration: dur,
                percent: pct,
                watchedAt: now
            };
            state.history.unshift(histEntry);

            if (state.history.length > 40) {
                state.history = state.history.slice(0, 40);
            }

            if (silent) {
                state.updatedAt = now;
                writeFastProgressCheckpoint(histEntry);
                scheduleDeferredPersist();
            } else {
                persist(false);
            }
        },

        getHistory: function () {
            return this.getState().history.slice().sort(function (a, b) {
                return (b.watchedAt || 0) - (a.watchedAt || 0);
            });
        },

        removeHistoryItem: function (historyId) {
            var target = null;
            for (var i = 0; i < state.history.length; i++) {
                if (state.history[i].id === historyId) {
                    target = state.history[i];
                    break;
                }
            }
            state.history = state.history.filter(function (h) { return h.id !== historyId; });
            if (target && target.movieId && state.progress[target.movieId]) {
                delete state.progress[target.movieId];
            }
            persist();
        },

        clearAllHistory: function () {
            state.history = [];
            state.progress = {};
            persist();
        },

        /* ---------- BACKUP & RESET ---------- */
        exportBackupJson: function () {
            return JSON.stringify(this.getState(), null, 2);
        },

        importBackupJson: function (rawJson) {
            if (!rawJson || typeof rawJson !== 'string' || !rawJson.trim()) {
                throw new Error('Nội dung JSON sao lưu đang trống');
            }
            var parsed = JSON.parse(rawJson);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                throw new Error('Dữ liệu JSON không đúng định dạng sao lưu của TV Movie Browser');
            }
            if (!Array.isArray(parsed.movies) && !Array.isArray(parsed.websites) && !parsed.settings) {
                throw new Error('Không tìm thấy dữ liệu phim, website hoặc cài đặt hợp lệ trong bản sao lưu');
            }
            state = sanitizeState(parsed);
            persist();
            return state;
        },

        resetDemoData: function () {
            state = getDefaultState();
            persist();
            return state;
        },

        flushPendingPersist: flushPendingPersist
    };

    window.TVStorage = TVStorage;
})(window);
