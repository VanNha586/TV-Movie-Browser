(function (window) {
    'use strict';

    var API_BASE = 'https://phimapi.com';
    var OPHIM_API_BASE = 'https://ophim1.com';
    var VSMOV_API_BASE = 'https://vsmov.com/api';
    var NGUONC_API_BASE = 'https://phim.nguonc.com/api';
    var HHKUNGFU_BASE = 'https://hhkungfu.ee';
    var HHTM_BASE = 'https://hhtm.shop';
    var LOCAL_PROXY_BASE = 'http://127.0.0.1:8123';

    var proxyReady = false;
    var proxyCheckPromise = null;
    var lastProxyCheckTs = 0;
    var proxyUnavailableUntil = 0;
    var proxyLaunchFailed = false;
    var lastServiceLaunchTs = 0;
    var lastCheckedProxyBase = '';
    var PROXY_READY_TTL_MS = 15000;
    var PROXY_DOWN_COOLDOWN_MS = 600000;

    function getActiveProxyBase() {
        try {
            if (window.TVStorage && typeof window.TVStorage.getSettings === 'function') {
                var s = window.TVStorage.getSettings();
                var custom = s && s.customProxyUrl ? String(s.customProxyUrl).trim().replace(/\/+$/, '') : '';
                if (/^https?:\/\//i.test(custom)) {
                    return custom;
                }
            }
        } catch (e) {}
        return LOCAL_PROXY_BASE;
    }

    function hasCustomCloudProxy() {
        return getActiveProxyBase() !== LOCAL_PROXY_BASE;
    }

    var CACHE_TTL_MS = 120000;
    var CACHE_MAX_ENTRIES = 40;
    var responseCache = {};
    var responseCacheKeys = [];
    var lastNetworkError = null;

    function getCachedValue(key) {
        var entry = responseCache[key];
        if (!entry) return null;
        if ((Date.now() - entry.ts) > CACHE_TTL_MS) {
            delete responseCache[key];
            responseCacheKeys = responseCacheKeys.filter(function (k) { return k !== key; });
            return null;
        }
        return entry.value;
    }

    function setCachedValue(key, value) {
        if (!key || value == null) return;
        if (!Object.prototype.hasOwnProperty.call(responseCache, key)) {
            responseCacheKeys.push(key);
            while (responseCacheKeys.length > CACHE_MAX_ENTRIES) {
                var oldest = responseCacheKeys.shift();
                delete responseCache[oldest];
            }
        }
        responseCache[key] = {
            value: value,
            ts: Date.now()
        };
    }

    function clearCache() {
        responseCache = {};
        responseCacheKeys = [];
    }

    function recordNetworkSuccess() {
        lastNetworkError = null;
    }

    function recordNetworkError(err, sourceUrl) {
        var isOffline = (typeof window.navigator !== 'undefined' && window.navigator.onLine === false);
        lastNetworkError = {
            message: isOffline
                ? 'TV đang mất kết nối mạng Internet (Wi-Fi / LAN)'
                : ((err && err.message === 'Timeout')
                    ? 'Máy chủ phim phản hồi quá thời gian chờ (Timeout)'
                    : 'Không thể kết nối tới nguồn dữ liệu phim trực tuyến'),
            offline: isOffline,
            rawError: err && err.message ? String(err.message) : 'NetworkError',
            url: sourceUrl || '',
            ts: Date.now()
        };
    }

    function parseQueryString(queryStr) {
        var map = {};
        if (!queryStr) return map;
        var clean = String(queryStr).replace(/^\?/, '');
        if (!clean) return map;
        var pairs = clean.split('&');
        for (var i = 0; i < pairs.length; i++) {
            var part = pairs[i];
            if (!part) continue;
            var eqIdx = part.indexOf('=');
            var rawKey = eqIdx === -1 ? part : part.slice(0, eqIdx);
            var rawVal = eqIdx === -1 ? '' : part.slice(eqIdx + 1);
            try {
                var key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
                var val = decodeURIComponent(rawVal.replace(/\+/g, ' '));
                map[key] = val;
            } catch (e) {
                map[rawKey] = rawVal;
            }
        }
        return map;
    }

    function parseUrlSafe(rawUrl) {
        if (!rawUrl) return null;
        try {
            if (typeof URL === 'function') {
                var parsed = new URL(rawUrl);
                return {
                    protocol: parsed.protocol,
                    hostname: parsed.hostname,
                    pathname: parsed.pathname,
                    href: parsed.href
                };
            }
        } catch (e) {}
        var m = String(rawUrl).match(/^(https?:)\/\/([^\/:?#]+)(?::\d+)?(\/[^?#]*)?/i);
        if (!m) return null;
        return {
            protocol: m[1].toLowerCase(),
            hostname: m[2],
            pathname: m[3] || '/',
            href: String(rawUrl)
        };
    }

    function stripHtml(raw) {
        if (!raw) return '';
        return decodeHtmlEntities(String(raw).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
    }

    function decodeHtmlEntities(str) {
        if (!str) return '';
        return String(str)
            .replace(/&#(\d+);/g, function (_, dec) { return String.fromCharCode(parseInt(dec, 10)); })
            .replace(/&#x([0-9a-f]+);/gi, function (_, hex) { return String.fromCharCode(parseInt(hex, 16)); })
            .replace(/&quot;/g, '"')
            .replace(/&#039;|&apos;/g, "'")
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&amp;/g, '&');
    }

    /* ==========================================================================
       1. TIZEN BACKGROUND PROXY SERVICE LAUNCHER & CLIENT (127.0.0.1:8123)
       ========================================================================== */
    function launchTizenBackgroundService(forceLaunch) {
        try {
            if (!forceLaunch && lastServiceLaunchTs > 0 && (Date.now() - lastServiceLaunchTs) < 30000) {
                return;
            }
            if (window.tizen && window.tizen.application && window.tizen.ApplicationControl) {
                lastServiceLaunchTs = Date.now();
                proxyLaunchFailed = false;
                var pkgId = window.tizen.application.getCurrentApplication().appInfo.packageId;
                var serviceId = pkgId + '.ProxyService';
                var ctrl = new window.tizen.ApplicationControl('http://tizen.org/appcontrol/operation/service');
                window.tizen.application.launchAppControl(
                    ctrl,
                    serviceId,
                    function () {
                        console.log('[TVResolver] Tizen ProxyService started:', serviceId);
                        lastProxyCheckTs = 0;
                        proxyUnavailableUntil = 0;
                        if (!proxyCheckPromise) {
                            ensureProxyReady(true);
                        }
                    },
                    function (err) {
                        proxyLaunchFailed = true;
                        proxyUnavailableUntil = Date.now() + PROXY_DOWN_COOLDOWN_MS;
                        console.warn('[TVResolver] ProxyService unavailable on this TV (direct mode active):', err && err.message);
                    }
                );
            }
        } catch (e) {}
    }

    function fetchWithTimeout(url, options, timeoutMs) {
        return new Promise(function (resolve, reject) {
            var done = false;
            var timer = setTimeout(function () {
                if (!done) {
                    done = true;
                    reject(new Error('Timeout'));
                }
            }, timeoutMs || 8000);

            fetch(url, options || {}).then(function (res) {
                if (!done) {
                    done = true;
                    clearTimeout(timer);
                    resolve(res);
                }
            }).catch(function (err) {
                if (!done) {
                    done = true;
                    clearTimeout(timer);
                    reject(err);
                }
            });
        });
    }

    function fetchJsonWithRetry(url, timeoutMs, retries) {
        var maxRetries = typeof retries === 'number' ? retries : 1;
        var attempt = 0;
        function runAttempt() {
            return fetchWithTimeout(url, {}, timeoutMs || 10000).then(function (r) {
                if (!r.ok) {
                    throw new Error('HTTP ' + r.status);
                }
                return r.json();
            }).then(function (json) {
                recordNetworkSuccess();
                return json;
            }).catch(function (err) {
                if (attempt < maxRetries && !(typeof window.navigator !== 'undefined' && window.navigator.onLine === false)) {
                    attempt++;
                    return new Promise(function (resolve) {
                        setTimeout(resolve, 300 * attempt);
                    }).then(runAttempt);
                }
                recordNetworkError(err, url);
                throw err;
            });
        }
        return runAttempt();
    }

    function pingProxyHealthOnce() {
        return fetchWithTimeout(getActiveProxyBase() + '/health', {}, 1500)
            .then(function (r) { return r.json(); })
            .then(function (j) { return !!(j && j.status === 'ok'); })
            .catch(function () { return false; });
    }

    function ensureProxyReady(force) {
        var now = Date.now();
        var activeBase = getActiveProxyBase();
        var isCustom = (activeBase !== LOCAL_PROXY_BASE);
        if (lastCheckedProxyBase && lastCheckedProxyBase !== activeBase) {
            proxyReady = false;
            proxyUnavailableUntil = 0;
            proxyCheckPromise = null;
        }
        lastCheckedProxyBase = activeBase;

        var isTizenEnv = !!(window.tizen && window.tizen.application);
        // Pure Direct-First Mode on Tizen TV: never auto-ping or launch local 127.0.0.1:8123 unless forced or Cloud Proxy is configured
        if (!force && isTizenEnv && !isCustom && !proxyReady) {
            return Promise.resolve(false);
        }
        if (!force && proxyReady && (now - lastProxyCheckTs) < PROXY_READY_TTL_MS) {
            return Promise.resolve(true);
        }
        if (!force && !proxyReady && proxyUnavailableUntil > now) {
            return Promise.resolve(false);
        }
        if (!force && proxyCheckPromise) {
            return proxyCheckPromise;
        }
        if (force) {
            proxyUnavailableUntil = 0;
            proxyLaunchFailed = false;
        }
        lastProxyCheckTs = now;
        proxyCheckPromise = pingProxyHealthOnce().then(function (ok) {
            if (ok) {
                proxyReady = true;
                proxyUnavailableUntil = 0;
                proxyCheckPromise = null;
                return true;
            }
            if (isTizenEnv && !isCustom && !proxyLaunchFailed) {
                launchTizenBackgroundService(!!force);
            }
            var maxRetries = (isTizenEnv && !isCustom) ? 2 : 0;
            var attempt = 0;
            function retryLoop() {
                if (attempt >= maxRetries || proxyLaunchFailed) {
                    proxyReady = false;
                    proxyUnavailableUntil = Date.now() + PROXY_DOWN_COOLDOWN_MS;
                    proxyCheckPromise = null;
                    return Promise.resolve(false);
                }
                attempt++;
                return new Promise(function (resolve) {
                    setTimeout(resolve, isTizenEnv ? 450 : 200);
                }).then(pingProxyHealthOnce).then(function (retryOk) {
                    if (retryOk) {
                        proxyReady = true;
                        proxyUnavailableUntil = 0;
                        proxyCheckPromise = null;
                        return true;
                    }
                    return retryLoop();
                });
            }
            return retryLoop();
        });
        return proxyCheckPromise;
    }

    function getProxiedPageUrl(targetUrl, referer) {
        var u = getActiveProxyBase() + '/proxy?url=' + encodeURIComponent(targetUrl);
        if (referer) {
            u += '&referer=' + encodeURIComponent(referer);
        }
        return u;
    }

    function getRawRelayUrl(targetUrl, referer) {
        var u = getActiveProxyBase() + '/raw?url=' + encodeURIComponent(targetUrl);
        if (referer) {
            u += '&referer=' + encodeURIComponent(referer);
        }
        return u;
    }

    function getHlsRelayUrl(targetUrl, referer) {
        var u = getActiveProxyBase() + '/hls.m3u8?url=' + encodeURIComponent(targetUrl);
        if (referer) {
            u += '&referer=' + encodeURIComponent(referer);
        }
        return u;
    }

    /**
     * Fetches text/HTML/JSON across origins:
     * Uses 127.0.0.1:8123/raw first (works on both PC and Tizen TV with custom Referer),
     * and falls back to Tizen WRT privileged fetch() when running on real TV without proxy.
     */
    function smartFetchText(targetUrl, referer) {
        return ensureProxyReady(false).then(function (isUp) {
            if (isUp) {
                return fetchWithTimeout(getRawRelayUrl(targetUrl, referer), {}, 14000)
                    .then(function (r) {
                        if (!r.ok) throw new Error('HTTP ' + r.status);
                        recordNetworkSuccess();
                        return r.text();
                    })
                    .catch(function (err) {
                        recordNetworkError(err, targetUrl);
                        throw err;
                    });
            }
            return fetchWithTimeout(targetUrl, {}, 14000).then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                recordNetworkSuccess();
                return r.text();
            }).catch(function (err) {
                recordNetworkError(err, targetUrl);
                throw err;
            });
        });
    }

    function smartFetchJson(targetUrl, referer) {
        return smartFetchText(targetUrl, referer).then(function (txt) {
            return JSON.parse(txt);
        });
    }

    /* ==========================================================================
       2. HHKUNGFU 3D SOURCE ADAPTER (hhkungfu.ee WordPress + Halim Player)
       ========================================================================== */
    function parseHHKungfuUrl(rawUrl) {
        if (!rawUrl) return null;
        var clean = String(rawUrl).trim();
        if (!/^https?:\/\//i.test(clean) && /^hhkungfu\.[a-z]+/i.test(clean)) {
            clean = 'https://' + clean;
        }
        var u = parseUrlSafe(clean);
        if (!u) {
            return null;
        }
        if (!/(^|\.)hhkungfu\.[a-z]+$/i.test(u.hostname)) {
            return null;
        }

        var parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
        if (parts.length === 0) {
            return { type: 'home', url: clean };
        }

        // Watch URL: /watch-thon-phe-tinh-khong/tap-253-sv1.html
        if (parts[0].indexOf('watch-') === 0) {
            var mSlug = parts[0].replace(/^watch-/, '');
            var epNum = null;
            if (parts[1]) {
                var m = parts[1].match(/tap-0*(\d+)/i);
                if (m) epNum = parseInt(m[1], 10);
            }
            return {
                type: 'movie',
                movieSlug: mSlug,
                episodeNumber: epNum,
                url: clean
            };
        }

        // Category/listing pages -> open HHKungfu portal feed or proxied web
        var nonMovieRoots = ['category', 'tag', 'page', 'moi-cap-nhat', 'top-xem-nhieu', 'hoan-thanh', 'lich-chieu', 'lich-su', 'bookmark', 'wp-json'];
        if (nonMovieRoots.indexOf(parts[0].toLowerCase()) !== -1) {
            return { type: 'home', url: clean };
        }

        return {
            type: 'movie',
            movieSlug: parts[0].replace(/\.(html|htm)$/i, ''),
            episodeNumber: null,
            url: clean
        };
    }

    function extractWpFeaturedPoster(post) {
        if (!post) return '';
        try {
            var media = post._embedded && post._embedded['wp:featuredmedia'];
            if (Array.isArray(media) && media[0] && media[0].source_url) {
                return media[0].source_url;
            }
        } catch (e) {}
        if (post.yoast_head_json && Array.isArray(post.yoast_head_json.og_image) && post.yoast_head_json.og_image[0]) {
            return post.yoast_head_json.og_image[0].url || '';
        }
        return '';
    }

    function fetchHHKungfuFeed(page, searchQuery) {
        var pg = page && page > 0 ? page : 1;
        var cacheKey = 'hhk_feed:' + pg + ':' + String(searchQuery || '').toLowerCase();
        var cached = getCachedValue(cacheKey);
        if (cached) return Promise.resolve(cached);

        var apiUrl = HHKUNGFU_BASE + '/wp-json/wp/v2/posts?per_page=18&page=' + pg + '&_embed=1';
        if (searchQuery) {
            apiUrl += '&search=' + encodeURIComponent(searchQuery);
        }
        return smartFetchJson(apiUrl, HHKUNGFU_BASE + '/')
            .then(function (posts) {
                if (!Array.isArray(posts)) return [];
                var mapped = posts.map(function (p) {
                    var poster = extractWpFeaturedPoster(p);
                    return {
                        name: stripHtml(p.title && p.title.rendered ? p.title.rendered : p.slug),
                        originName: 'HHKungfu 3D',
                        slug: 'hhkungfu:' + p.slug,
                        year: p.date ? String(p.date).slice(0, 4) : '2025',
                        episodeCurrent: 'Hoạt Hình 3D',
                        lang: 'Vietsub • 1080P/4K',
                        quality: '4K/FHD',
                        poster: poster,
                        verticalPoster: poster,
                        source: 'hhkungfu'
                    };
                });
                if (mapped.length > 0) {
                    setCachedValue(cacheKey, mapped);
                }
                return mapped;
            })
            .catch(function () {
                return [];
            });
    }

    function parseHHKungfuMovieHtml(html, movieSlug) {
        if (!html) return null;

        var ogTitleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
        var rawTitle = ogTitleMatch ? decodeHtmlEntities(ogTitleMatch[1]) : movieSlug;
        var cleanTitle = rawTitle
            .replace(/\s*\|\s*HHKUNGFU.*$/i, '')
            .replace(/\s*-\s*Hoạt Hình.*$/i, '')
            .trim() || movieSlug;

        var ogImgMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
        var poster = ogImgMatch ? ogImgMatch[1] : '';

        var ogDescMatch = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
            html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
        var description = ogDescMatch ? stripHtml(ogDescMatch[1]) : 'Phim Hoạt Hình 3D Vietsub trên HHKungfu';

        // Parse Halim episode items: <a data-post-id="836" data-ep="tap-253" data-sv="1" href="..." title="Tập 253">
        var anchorRegex = /<a\b[^>]*data-post-id=["'](\d+)["'][^>]*>/gi;
        var seenEp = {};
        var rawEpisodes = [];
        var match;

        while ((match = anchorRegex.exec(html)) !== null) {
            var tag = match[0];
            var postId = match[1];
            var epAttr = (tag.match(/data-ep=["']([^"']+)["']/i) || [])[1] || '';
            var svAttr = (tag.match(/data-sv=["']([^"']+)["']/i) || [])[1] || '1';
            var hrefAttr = (tag.match(/href=["']([^"']+)["']/i) || [])[1] || (HHKUNGFU_BASE + '/' + movieSlug);
            var titleAttr = (tag.match(/title=["']([^"']+)["']/i) || [])[1] || '';

            if (!epAttr) continue;
            var key = svAttr + ':' + epAttr;
            if (seenEp[key]) continue;
            seenEp[key] = true;

            var numMatch = (titleAttr || epAttr).match(/0*(\d+)/);
            var orderNum = numMatch ? parseInt(numMatch[1], 10) : rawEpisodes.length + 1;
            var epDisplayName = titleAttr ? decodeHtmlEntities(titleAttr).trim() : ('Tập ' + orderNum);

            rawEpisodes.push({
                postId: postId,
                epSlug: epAttr,
                sv: svAttr,
                href: hrefAttr,
                name: epDisplayName,
                orderNum: orderNum
            });
        }

        if (rawEpisodes.length === 0) {
            return null;
        }

        // Sort ascending (Tập 1 -> Tập N) so Auto-Next and Next/Prev work chronologically
        rawEpisodes.sort(function (a, b) {
            return a.orderNum - b.orderNum;
        });

        var serverTypes = [
            { code: 'pro', label: 'HHKungfu 1080P V2 (Mượt)' },
            { code: 'tiktik', label: 'HHKungfu 1080P V1' },
            { code: 'vip4kv2', label: 'HHKungfu 4K V2' },
            { code: 'vip4k', label: 'HHKungfu 4K V1' }
        ];

        var servers = serverTypes.map(function (st) {
            return {
                serverName: st.label,
                episodes: rawEpisodes.map(function (ep) {
                    var uri = 'hhkungfu://play?post_id=' + encodeURIComponent(ep.postId) +
                        '&ep=' + encodeURIComponent(ep.epSlug) +
                        '&sv=' + encodeURIComponent(ep.sv) +
                        '&type=' + encodeURIComponent(st.code) +
                        '&ref=' + encodeURIComponent(ep.href);
                    return {
                        name: ep.name,
                        slug: ep.epSlug,
                        url: uri
                    };
                })
            };
        });

        var latestEpName = rawEpisodes[rawEpisodes.length - 1].name;

        return {
            name: cleanTitle,
            originName: 'HHKungfu 3D',
            slug: 'hhkungfu:' + movieSlug,
            year: '2025',
            quality: '4K / 1080P',
            lang: 'Vietsub',
            episodeCurrent: 'Mới nhất: ' + latestEpName,
            description: description,
            poster: poster,
            source: 'hhkungfu',
            latestEpisodeNumber: rawEpisodes[rawEpisodes.length - 1].orderNum,
            servers: servers
        };
    }

    function fetchHHKungfuDetail(movieSlug) {
        var cleanSlug = String(movieSlug || '').replace(/^hhkungfu:/i, '').replace(/^\/+|\/+$/g, '');
        if (!cleanSlug) return Promise.resolve(null);
        var cacheKey = 'hhk_detail:' + cleanSlug;
        var cached = getCachedValue(cacheKey);
        if (cached) return Promise.resolve(cached);

        var pageUrl = HHKUNGFU_BASE + '/' + cleanSlug;
        return smartFetchText(pageUrl, HHKUNGFU_BASE + '/')
            .then(function (html) {
                var parsed = parseHHKungfuMovieHtml(html, cleanSlug);
                if (parsed) {
                    setCachedValue(cacheKey, parsed);
                }
                return parsed;
            })
            .catch(function () {
                return null;
            });
    }

    /* ==========================================================================
       2B. HHTM 4K THUYẾT MINH & VIETSUB ADAPTER (hhtm.shop)
       ========================================================================== */
    function parseHhtmUrl(rawUrl) {
        if (!rawUrl) return null;
        var clean = String(rawUrl).trim();
        if (!/^https?:\/\//i.test(clean) && /^(www\.)?hhtm\.[a-z]+(\/|$)/i.test(clean)) {
            clean = 'https://' + clean;
        }
        var u = parseUrlSafe(clean);
        if (!u || !/(^|\.)hhtm\.[a-z]+$/i.test(u.hostname)) {
            return null;
        }

        var parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
        if (parts.length === 0) {
            return { type: 'home', url: clean };
        }

        var nonMovieRoots = [
            'moi-cap-nhat', 'hoat-hinh-3d', 'hoat-hinh-2d', 'hoat-hinh-4k',
            'hoan-thanh', 'dang-chieu', 'phim-le', 'the-loai', 'quoc-gia',
            'search', 'tim-kiem', 'login', 'register', 'ajax', 'livewire', 'user'
        ];
        var firstLower = parts[0].toLowerCase();
        if (nonMovieRoots.indexOf(firstLower) !== -1) {
            return { type: 'home', url: clean };
        }

        // Vietsub watch URL: /sever2/<movieSlug>/<epSlug>
        if (firstLower === 'sever2' && parts.length >= 2) {
            var vsSlug = parts[1].replace(/\.(html|htm)$/i, '');
            var vsEpSlug = parts[2] ? parts[2].replace(/\.(html|htm)$/i, '') : '';
            var vsEpNum = null;
            if (vsEpSlug) {
                var vm = vsEpSlug.match(/(?:tap|ep)-?0*(\d+)/i) || vsEpSlug.match(/^0*(\d+)$/);
                if (vm) vsEpNum = parseInt(vm[1], 10);
            }
            return {
                type: 'movie',
                movieSlug: vsSlug,
                episodeSlug: vsEpSlug,
                episodeNumber: vsEpNum,
                preferAudio: 'vietsub',
                watchUrl: vsEpSlug ? (HHTM_BASE + '/sever2/' + vsSlug + '/' + vsEpSlug) : '',
                url: clean
            };
        }

        // Thuyết Minh watch URL: /<movieSlug>/<epSlug> (e.g. /pham-nhan-tu-tien/tap-203)
        var tmSlug = parts[0].replace(/\.(html|htm)$/i, '');
        var tmEpSlug = parts[1] ? parts[1].replace(/\.(html|htm)$/i, '') : '';
        var tmEpNum = null;
        if (tmEpSlug) {
            var tm = tmEpSlug.match(/(?:tap|ep)-?0*(\d+)/i) || tmEpSlug.match(/^0*(\d+)$/);
            if (tm) tmEpNum = parseInt(tm[1], 10);
        }

        return {
            type: 'movie',
            movieSlug: tmSlug,
            episodeSlug: tmEpSlug,
            episodeNumber: tmEpNum,
            preferAudio: 'thuyet-minh',
            watchUrl: tmEpSlug ? (HHTM_BASE + '/' + tmSlug + '/' + tmEpSlug) : '',
            url: clean
        };
    }

    function parseHhtmCatalogHtml(html) {
        if (!html) return [];
        var items = [];
        var seen = {};
        var parts = html.split(/<div\b[^>]*class=["'][^"']*\bflw-item\b[^"']*["'][^>]*>/i);

        for (var i = 1; i < parts.length; i++) {
            var chunk = parts[i].slice(0, 2600);
            var linkMatch = chunk.match(/<a\b[^>]*href=["']https?:\/\/(?:www\.)?hhtm\.[a-z]+\/([^"'\s?#\/]+)["'][^>]*>/i);
            if (!linkMatch || !linkMatch[1]) continue;
            var slug = linkMatch[1].trim();
            if (!slug || seen[slug] || /^(moi-cap-nhat|hoat-hinh|hoan-thanh|dang-chieu|phim-le|the-loai|search|login|sever2)$/i.test(slug)) {
                continue;
            }

            var titleMatch = chunk.match(/class=["'][^"']*\bdynamic-name\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/i) ||
                chunk.match(/class=["'][^"']*\bfilm-poster-ahref\b[^"']*["'][^>]*title=["']([^"']+)["']/i) ||
                chunk.match(/<h4>([\s\S]*?)<\/h4>/i);
            var title = titleMatch ? stripHtml(titleMatch[1]).replace(/\s+Full$/i, '').trim() : slug;
            if (!title) continue;

            var imgMatch = chunk.match(/<img\b[^>]*\bdata-src=["']([^"']+)["']/i) ||
                chunk.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i);
            var poster = imgMatch ? decodeHtmlEntities(imgMatch[1]).trim() : '';
            if (poster && !/^https?:\/\//i.test(poster)) {
                poster = HHTM_BASE + '/' + poster.replace(/^\/+/, '');
            }

            var rateMatch = chunk.match(/class=["'][^"']*\btick-rate\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
            var epCurrent = rateMatch ? stripHtml(rateMatch[1]) : 'Thuyết Minh 4K';

            var dubMatch = chunk.match(/class=["'][^"']*\btick-dub\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
            var dubRaw = dubMatch ? stripHtml(dubMatch[1]) : '';
            var hasVs = /vs|vietsub/i.test(dubRaw);
            var langBadge = hasVs ? 'Thuyết Minh + Vietsub' : 'Thuyết Minh';

            seen[slug] = true;
            items.push({
                name: title,
                originName: 'HHTM 4K',
                slug: 'hhtm:' + slug,
                rawSlug: slug,
                year: '2026',
                episodeCurrent: epCurrent || 'Mới cập nhật',
                lang: langBadge,
                quality: /4k/i.test(epCurrent + ' ' + dubRaw) ? '4K/FHD' : 'FHD',
                poster: poster,
                verticalPoster: poster,
                source: 'hhtm'
            });
        }
        return items;
    }

    function fetchHhtmFeed(page, searchQuery) {
        var pg = page && page > 0 ? page : 1;
        var q = String(searchQuery || '').trim();
        var cacheKey = 'hhtm_feed:' + pg + ':' + q.toLowerCase();
        var cached = getCachedValue(cacheKey);
        if (cached) return Promise.resolve(cached);

        var targetUrl = q
            ? (HHTM_BASE + '/search?keysearch=' + encodeURIComponent(q))
            : (HHTM_BASE + '/moi-cap-nhat?page=' + pg);

        return smartFetchText(targetUrl, HHTM_BASE + '/')
            .then(function (html) {
                var list = parseHhtmCatalogHtml(html);
                if (list.length > 0) {
                    setCachedValue(cacheKey, list);
                }
                return list;
            })
            .catch(function () {
                return [];
            });
    }

    function cleanHhtmMovieTitle(rawTitle, fallbackSlug) {
        var t = stripHtml(rawTitle || '');
        if (!t) return fallbackSlug || 'Hoạt Hình Thuyết Minh';
        t = t
            .replace(/\s*\|\s*HHTM.*$/i, '')
            .replace(/\s+(?:Full\s*)?Tập\s*\d+.*$/i, '')
            .replace(/(?:Full)?\s*VietSub\s*Thuyết\s*Minh.*$/i, '')
            .replace(/\s+Thuyết\s*Minh.*$/i, '')
            .replace(/\s+Full$/i, '')
            .trim();
        return t || fallbackSlug || 'Hoạt Hình Thuyết Minh';
    }

    function parseHhtmWatchHtml(html, movieSlug) {
        if (!html) return null;

        var ogTitleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
            html.match(/<title>([^<]+)<\/title>/i);
        var cleanTitle = cleanHhtmMovieTitle(ogTitleMatch ? ogTitleMatch[1] : movieSlug, movieSlug);

        var ogImgMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
        var poster = ogImgMatch ? decodeHtmlEntities(ogImgMatch[1]).trim() : '';

        var ogDescMatch = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
            html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
        var description = ogDescMatch
            ? stripHtml(ogDescMatch[1]).replace(/^Xem phim[^:]{0,80}:\s*/i, '')
            : 'Phim Hoạt Hình 3D Thuyết Minh & Vietsub chất lượng 4K/1080P trên HHTM.';

        var anchorRegex = /<a\b[^>]*class=["'][^"']*\bep-item\b[^"']*["'][^>]*>/gi;
        var seenTm = {};
        var seenVs = {};
        var rawTm = [];
        var rawVs = [];
        var m;

        while ((m = anchorRegex.exec(html)) !== null) {
            var tag = m[0];
            var href = (tag.match(/\bhref=["']([^"']+)["']/i) || [])[1] || '';
            if (!href) continue;
            if (!/^https?:\/\//i.test(href)) {
                href = HHTM_BASE + '/' + href.replace(/^\/+/, '');
            }
            var titleAttr = (tag.match(/\btitle=["']([^"']+)["']/i) || [])[1] || '';
            var pathParts = href.replace(/^https?:\/\/[^\/]+\//i, '').replace(/\/+$/, '').split('/');
            var isVietsubTab = pathParts[0] && pathParts[0].toLowerCase() === 'sever2';
            var epSlug = pathParts[pathParts.length - 1] || '';
            if (!epSlug) continue;

            var numMatch = (titleAttr || epSlug).match(/0*(\d+)/);
            var orderNum = numMatch ? parseInt(numMatch[1], 10) : null;
            var cleanLabel = decodeHtmlEntities(titleAttr || epSlug).trim();
            var epDisplayName = /^\d+$/.test(cleanLabel)
                ? ('Tập ' + cleanLabel)
                : (/^tập\b/i.test(cleanLabel) ? cleanLabel : ('Tập ' + cleanLabel));

            var entry = {
                href: href,
                epSlug: epSlug,
                name: epDisplayName,
                orderNum: orderNum
            };

            if (isVietsubTab) {
                if (!seenVs[epSlug]) {
                    seenVs[epSlug] = true;
                    rawVs.push(entry);
                }
            } else {
                if (!seenTm[epSlug]) {
                    seenTm[epSlug] = true;
                    rawTm.push(entry);
                }
            }
        }

        if (rawTm.length === 0 && rawVs.length === 0) {
            return null;
        }

        function sortHhtmEpisodesAscending(arr) {
            // HHTM renders newest episode first (e.g. 203 -> 1); reversing first preserves exact order for specials/OVAs
            var rev = arr.slice().reverse();
            return rev
                .map(function (it, idx) { return { it: it, idx: idx }; })
                .sort(function (a, b) {
                    if (a.it.orderNum !== null && b.it.orderNum !== null && a.it.orderNum !== b.it.orderNum) {
                        return a.it.orderNum - b.it.orderNum;
                    }
                    return a.idx - b.idx;
                })
                .map(function (w) { return w.it; });
        }

        var sortedTm = sortHhtmEpisodesAscending(rawTm);
        var sortedVs = sortHhtmEpisodesAscending(rawVs);
        var servers = [];

        if (sortedTm.length > 0) {
            servers.push({
                serverName: 'Thuyết Minh 4K / 1080P',
                episodes: sortedTm.map(function (ep) {
                    return {
                        name: ep.name,
                        slug: ep.epSlug,
                        url: 'hhtm://play?url=' + encodeURIComponent(ep.href) + '&q=4k'
                    };
                })
            });
            servers.push({
                serverName: 'Thuyết Minh HD 720p (Wi-Fi yếu)',
                episodes: sortedTm.map(function (ep) {
                    return {
                        name: ep.name,
                        slug: ep.epSlug,
                        url: 'hhtm://play?url=' + encodeURIComponent(ep.href) + '&q=hd'
                    };
                })
            });
        }

        if (sortedVs.length > 0) {
            servers.push({
                serverName: 'Vietsub 4K / 1080P',
                episodes: sortedVs.map(function (ep) {
                    return {
                        name: ep.name,
                        slug: ep.epSlug,
                        url: 'hhtm://play?url=' + encodeURIComponent(ep.href) + '&q=4k'
                    };
                })
            });
            servers.push({
                serverName: 'Vietsub HD 720p (Wi-Fi yếu)',
                episodes: sortedVs.map(function (ep) {
                    return {
                        name: ep.name,
                        slug: ep.epSlug,
                        url: 'hhtm://play?url=' + encodeURIComponent(ep.href) + '&q=hd'
                    };
                })
            });
        }

        var primaryList = sortedTm.length > 0 ? sortedTm : sortedVs;
        var latestEp = primaryList[primaryList.length - 1];
        var langSummary = (sortedTm.length > 0 && sortedVs.length > 0)
            ? 'Thuyết Minh + Vietsub'
            : (sortedTm.length > 0 ? 'Thuyết Minh' : 'Vietsub');

        return {
            name: cleanTitle,
            originName: 'HHTM 4K',
            slug: 'hhtm:' + movieSlug,
            year: '2026',
            quality: '4K / 1080P',
            lang: langSummary,
            episodeCurrent: 'Mới nhất: ' + latestEp.name,
            description: description,
            poster: poster,
            source: 'hhtm',
            latestEpisodeNumber: latestEp.orderNum || primaryList.length,
            servers: servers
        };
    }

    function extractFirstHhtmWatchUrlFromOverview(overviewHtml, cleanSlug) {
        if (!overviewHtml) return '';
        var playBtnMatch = overviewHtml.match(/<a\b[^>]*href=["'](https?:\/\/(?:www\.)?hhtm\.[a-z]+\/(?:sever2\/)?[^"'\s?#]+)["'][^>]*class=["'][^"']*\bbtn-play\b/i) ||
            overviewHtml.match(/<a\b[^>]*class=["'][^"']*\bbtn-play\b[^"']*["'][^>]*href=["'](https?:\/\/(?:www\.)?hhtm\.[a-z]+\/(?:sever2\/)?[^"'\s?#]+)["']/i);
        if (playBtnMatch && playBtnMatch[1]) {
            return playBtnMatch[1];
        }
        var epHrefRe = new RegExp('href=["\'](https?://(?:www\\.)?hhtm\\.[a-z]+/(?:sever2/)?' + cleanSlug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/[^"\'?#\\s]+)["\']', 'i');
        var fallbackMatch = overviewHtml.match(epHrefRe);
        return fallbackMatch ? fallbackMatch[1] : (HHTM_BASE + '/' + cleanSlug + '/tap-1');
    }

    function fetchHhtmDetail(movieSlug, optionalWatchUrl) {
        var cleanSlug = String(movieSlug || '').replace(/^hhtm:/i, '').replace(/^\/+|\/+$/g, '');
        if (!cleanSlug) return Promise.resolve(null);
        var cacheKey = 'hhtm_detail:' + cleanSlug;
        var cached = getCachedValue(cacheKey);
        if (cached) return Promise.resolve(cached);

        var entryUrl = (optionalWatchUrl && /^https?:\/\//i.test(optionalWatchUrl))
            ? optionalWatchUrl
            : (HHTM_BASE + '/' + cleanSlug);

        return smartFetchText(entryUrl, HHTM_BASE + '/')
            .then(function (html) {
                var directParsed = parseHhtmWatchHtml(html, cleanSlug);
                if (directParsed) {
                    setCachedValue(cacheKey, directParsed);
                    return directParsed;
                }
                var watchUrl = extractFirstHhtmWatchUrlFromOverview(html, cleanSlug);
                if (!watchUrl || watchUrl === entryUrl) return null;
                return smartFetchText(watchUrl, entryUrl).then(function (watchHtml) {
                    var parsed = parseHhtmWatchHtml(watchHtml, cleanSlug);
                    if (parsed) {
                        setCachedValue(cacheKey, parsed);
                    }
                    return parsed;
                });
            })
            .catch(function () {
                return null;
            });
    }

    function extractHhtmCheckLinks(watchHtml) {
        var map = {};
        if (!watchHtml) return map;
        var re = /\$checkLink(\d+)\s*=\s*["']([^"']*)["']/g;
        var m;
        while ((m = re.exec(watchHtml)) !== null) {
            var val = unescapeJsStringUrl(m[2]);
            if (val && /^https?:\/\//i.test(val)) {
                map[m[1]] = val;
            }
        }
        var fboMatch = watchHtml.match(/source_fbo\s*:\s*\[\s*\{\s*["']file["']\s*:\s*["'](https?:\/\/[^"']+)["']/i);
        if (fboMatch && fboMatch[1]) {
            map['fbo'] = unescapeJsStringUrl(fboMatch[1]);
        }
        return map;
    }

    function resolveSingleHhtmPlayerCandidate(playerUrl) {
        if (!playerUrl || !/^https?:\/\//i.test(playerUrl)) {
            return Promise.resolve(null);
        }
        if (/\.(mp4|webm)(\?|#|$)/i.test(playerUrl)) {
            return Promise.resolve({
                kind: 'video',
                url: playerUrl,
                rawStreamUrl: playerUrl
            });
        }
        var parsedPlayer = parseUrlSafe(playerUrl);
        var playerOrigin = parsedPlayer ? (parsedPlayer.protocol + '//' + parsedPlayer.hostname) : HHTM_BASE;
        var playerReferer = playerOrigin + '/';

        return smartFetchText(playerUrl, HHTM_BASE + '/')
            .then(function (body) {
                if (!body) return null;
                if (body.indexOf('#EXTM3U') !== -1) {
                    return ensureProxyReady(false).then(function (isUp) {
                        return {
                            kind: 'video',
                            url: isUp ? getHlsRelayUrl(playerUrl, HHTM_BASE + '/') : playerUrl,
                            rawStreamUrl: playerUrl,
                            referer: HHTM_BASE + '/'
                        };
                    });
                }

                // 1) HLS stream endpoint on streamrpt2.site: <div id="player" data-stream="https://.../stream">
                var streamAttr = body.match(/\bdata-stream=["']([^"']+)["']/i);
                if (streamAttr && streamAttr[1]) {
                    var hlsStreamUrl = unescapeJsStringUrl(decodeHtmlEntities(streamAttr[1]));
                    if (hlsStreamUrl && !/^https?:\/\//i.test(hlsStreamUrl)) {
                        hlsStreamUrl = playerOrigin + '/' + hlsStreamUrl.replace(/^\/+/, '');
                    }
                    if (/^https?:\/\//i.test(hlsStreamUrl)) {
                        return ensureProxyReady(false).then(function (isUp) {
                            if (isUp) {
                                return {
                                    kind: 'video',
                                    url: getHlsRelayUrl(hlsStreamUrl, playerReferer),
                                    rawStreamUrl: hlsStreamUrl,
                                    referer: playerReferer
                                };
                            }
                            if (window.tizen) {
                                return {
                                    kind: 'video',
                                    url: hlsStreamUrl,
                                    rawStreamUrl: hlsStreamUrl,
                                    referer: playerReferer
                                };
                            }
                            return {
                                kind: 'embed',
                                url: playerUrl,
                                rawEmbedUrl: playerUrl
                            };
                        });
                    }
                }

                // 2) Progressive MP4 stream (play-fb-v8 -> fbcdn.net H.264 MP4): var cccc = "https://...mp4?..."
                var mp4Match = body.match(/\bvar\s+cccc\s*=\s*["'](https?:\/\/[^"']+)["']/i) ||
                    body.match(/["']file["']\s*:\s*["'](https?:\/\/[^"']+\.mp4[^"']*)["']/i);
                if (mp4Match && mp4Match[1]) {
                    var directMp4 = unescapeJsStringUrl(decodeHtmlEntities(mp4Match[1]));
                    return {
                        kind: 'video',
                        url: directMp4,
                        rawStreamUrl: directMp4
                    };
                }

                // 3) Fallback signedMasterUrl or direct .m3u8 inside player HTML
                var innerM3u8 = extractVsmovMasterM3u8(body);
                if (innerM3u8) {
                    return ensureProxyReady(false).then(function (isUp) {
                        return {
                            kind: 'video',
                            url: isUp ? getHlsRelayUrl(innerM3u8, playerReferer) : innerM3u8,
                            rawStreamUrl: innerM3u8,
                            referer: playerReferer
                        };
                    });
                }

                return null;
            })
            .catch(function () {
                return null;
            });
    }

    function resolveHhtmEpisodeToTarget(watchPageUrl, preferQuality) {
        var cleanWatch = String(watchPageUrl || '').trim();
        if (!cleanWatch || !/^https?:\/\//i.test(cleanWatch)) {
            return Promise.reject(new Error('Đường dẫn tập phim HHTM không hợp lệ'));
        }

        return ensureProxyReady(false).then(function (isProxyUp) {
            return smartFetchText(cleanWatch, HHTM_BASE + '/').then(function (watchHtml) {
                var linkMap = extractHhtmCheckLinks(watchHtml);
                // Server priority:
                // - When proxy is available & '4k' mode: 4K (LINK4) -> 2K (LINK7) -> 1080+ (LINK3) -> 1080 (LINK2) -> HD MP4 (LINK1)
                // - When no proxy OR 'hd' mode: Direct proxy-free MP4 (LINK1 / fbo) first so AVPlay hardware decodes smoothly!
                var useDirectMp4First = (preferQuality === 'hd') || !isProxyUp;
                var order = useDirectMp4First
                    ? ['1', 'fbo', '2', '3', '4', '7', '12', '5', '6', '8', '9', '10', '11']
                    : ['4', '7', '3', '2', '12', 'fbo', '1', '5', '6', '8', '9', '10', '11'];

                var candidates = [];
                var seenUrl = {};
                for (var i = 0; i < order.length; i++) {
                    var k = order[i];
                    var u = linkMap[k];
                    if (u && !seenUrl[u]) {
                        seenUrl[u] = true;
                        candidates.push({ key: k, url: u });
                    }
                }

                if (candidates.length === 0) {
                    throw new Error('Không tìm thấy máy chủ phát cho tập phim HHTM này');
                }

                var idx = 0;
                function tryNextCandidate() {
                    if (idx >= candidates.length) {
                        return {
                            kind: 'embed',
                            url: candidates[0].url,
                            rawEmbedUrl: candidates[0].url
                        };
                    }
                    var candObj = candidates[idx++];
                    return resolveSingleHhtmPlayerCandidate(candObj.url).then(function (resolved) {
                        if (resolved && resolved.url) {
                            if (candObj.key === '1' || /\.(mp4|webm)(\?|#|$)/i.test(resolved.rawStreamUrl || resolved.url)) {
                                resolved.qualityTag = '720p';
                            }
                            return resolved;
                        }
                        return tryNextCandidate();
                    });
                }

                return tryNextCandidate();
            });
        });
    }

    function unescapeJsStringUrl(raw) {
        if (!raw) return '';
        return String(raw)
            .replace(/\\\//g, '/')
            .replace(/\\u0026/gi, '&')
            .replace(/&amp;/gi, '&')
            .trim();
    }

    function extractVsmovMasterM3u8(html) {
        if (!html) return '';
        var signedMatch = html.match(/signedMasterUrl\s*:\s*["']([^"']+)["']/i);
        if (signedMatch && signedMatch[1]) {
            var signedUrl = unescapeJsStringUrl(signedMatch[1]);
            if (/^https?:\/\//i.test(signedUrl)) {
                return signedUrl;
            }
        }
        var baseMatch = html.match(/baseUrl\s*[:=]\s*["']([^"']+)["']/i);
        var hashMatch = html.match(/videoHash\s*[:=]\s*["']([^"']+)["']/i);
        if (baseMatch && baseMatch[1] && hashMatch && hashMatch[1]) {
            return unescapeJsStringUrl(baseMatch[1]).replace(/\/$/, '') + '/stream/' + hashMatch[1].trim() + '/master.m3u8';
        }
        var directM3u8 = html.match(/https?:\/\/[^"'\s<>)]+\.m3u8[^"'\s<>)]*/i);
        return directM3u8 ? unescapeJsStringUrl(directM3u8[0]) : '';
    }

    function appendEmbedQueryFlag(embedUrl) {
        var s = String(embedUrl || '').trim();
        if (!s) return '';
        if (/[?&]embed=/i.test(s)) return s;
        return s + (s.indexOf('?') === -1 ? '?embed=1' : '&embed=1');
    }

    function resolveVsmovEmbedToTarget(embedUrl) {
        var cleanEmbed = String(embedUrl || '').trim();
        if (!cleanEmbed || !/^https?:\/\//i.test(cleanEmbed)) {
            return Promise.reject(new Error('Đường dẫn nguồn phát Phim4K không hợp lệ'));
        }
        var parsedEmbed = parseUrlSafe(cleanEmbed);
        var embedOrigin = parsedEmbed ? (parsedEmbed.protocol + '//' + parsedEmbed.hostname) : 'https://v2.streamvsmov.com';
        var embedReferer = embedOrigin + '/';

        return smartFetchText(cleanEmbed, 'https://vsmov.com/')
            .then(function (html) {
                var masterUrl = extractVsmovMasterM3u8(html);
                if (!masterUrl) {
                    return {
                        kind: 'embed',
                        url: appendEmbedQueryFlag(cleanEmbed),
                        rawEmbedUrl: cleanEmbed
                    };
                }
                return ensureProxyReady(false).then(function (isUp) {
                    if (isUp) {
                        return {
                            kind: 'video',
                            url: getHlsRelayUrl(masterUrl, embedReferer),
                            rawStreamUrl: masterUrl,
                            referer: embedReferer
                        };
                    }
                    if (window.tizen) {
                        return {
                            kind: 'video',
                            url: masterUrl,
                            rawStreamUrl: masterUrl,
                            referer: embedReferer
                        };
                    }
                    return {
                        kind: 'embed',
                        url: appendEmbedQueryFlag(cleanEmbed),
                        rawEmbedUrl: cleanEmbed
                    };
                });
            })
            .catch(function () {
                return {
                    kind: 'embed',
                    url: appendEmbedQueryFlag(cleanEmbed),
                    rawEmbedUrl: cleanEmbed
                };
            });
    }

    function stripTrailingServerAnnotation(rawTitle) {
        var s = String(rawTitle || '').trim();
        while (s.length > 2 && s.charAt(s.length - 1) === ')') {
            var depth = 0;
            var openIdx = -1;
            for (var i = s.length - 1; i >= 0; i--) {
                var ch = s.charAt(i);
                if (ch === ')') {
                    depth++;
                } else if (ch === '(') {
                    depth--;
                    if (depth === 0) {
                        openIdx = i;
                        break;
                    }
                }
            }
            if (openIdx <= 0) break;
            var groupText = normalizeViFold(s.slice(openIdx + 1, s.length - 1));
            if (/(vietsub|viet sub|thuyet minh|long tieng|song ngu|phu de|du phong|nguon c|hhkungfu|server|4k|720p|wi fi|wifi|muot|mp4|\btm\b|\blt\b)/.test(groupText)) {
                s = s.slice(0, openIdx).trim();
            } else {
                break;
            }
        }
        return s;
    }

    function recoverLegacyStreamCTarget(rawStreamCUrl, playbackContext) {
        var rawMovieTitle = (playbackContext && playbackContext.movieTitle) ? String(playbackContext.movieTitle).trim() : '';
        var baseTitle = stripTrailingServerAnnotation(rawMovieTitle);
        if (!baseTitle) {
            return Promise.reject(new Error('Nguồn StreamC cũ bị chặn Cloudflare — hãy mở lại phim trong Kho Phim để lấy luồng HLS Thuyết Minh mới'));
        }
        var foldedFull = normalizeViFold(rawMovieTitle);
        var preferAudio = 'vietsub';
        if (foldedFull.indexOf('thuyet minh') !== -1 || /\btm\b/.test(foldedFull)) {
            preferAudio = 'thuyet-minh';
        } else if (foldedFull.indexOf('long tieng') !== -1) {
            preferAudio = 'long-tieng';
        }

        var epNumber = 1;
        if (playbackContext && playbackContext.episodeName) {
            var epNumMatch = String(playbackContext.episodeName).match(/0*(\d+)/);
            if (epNumMatch) epNumber = parseInt(epNumMatch[1], 10);
        } else if (playbackContext && typeof playbackContext.episodeIndex === 'number') {
            epNumber = playbackContext.episodeIndex + 1;
        }

        return fetchVsmovBySlugOrTitle('', baseTitle, '', '').then(function (vsDetail) {
            if (!vsDetail || !Array.isArray(vsDetail.servers) || vsDetail.servers.length === 0) {
                throw new Error('Không tìm thấy luồng HLS thay thế cho ' + baseTitle);
            }
            var srvIdx = pickBestServerIndex(vsDetail.servers, preferAudio);
            var srv = vsDetail.servers[srvIdx] || vsDetail.servers[0];
            var epIdx = findEpisodeIndexByNumber(srv.episodes, epNumber);
            var pickedEp = srv.episodes[epIdx] || srv.episodes[0];
            if (!pickedEp || !pickedEp.url) {
                throw new Error('Không tìm thấy tập phim HLS thay thế');
            }
            return resolvePlayableTarget(pickedEp.url);
        });
    }

    /**
     * Resolves special adapter URIs (`vsmov://play?...`, `hhkungfu://play?...`, legacy `streamc.xyz`)
     * into an actual playable `.m3u8` HLS video stream or Referer-proxied fullscreen embed URL at playback time.
     */
    function resolvePlayableTarget(rawUrl, playbackContext) {
        if (!rawUrl) return Promise.resolve(null);
        var cleanRaw = String(rawUrl).trim();
        var maxQuality = (playbackContext && playbackContext.maxQuality) ||
            ((window.TVStorage && typeof window.TVStorage.getSettings === 'function' && window.TVStorage.getSettings())
                ? window.TVStorage.getSettings().videoQuality
                : 'auto') || 'auto';

        if (/streamc\.xyz\//i.test(cleanRaw)) {
            return recoverLegacyStreamCTarget(cleanRaw, playbackContext);
        }

        if (cleanRaw.indexOf('hhtm://play?') === 0) {
            var hhtmParams = parseQueryString(cleanRaw.slice('hhtm://play?'.length));
            var effectiveHhtmQ = (maxQuality === '720p') ? 'hd' : (hhtmParams.q || '4k');
            return resolveHhtmEpisodeToTarget(hhtmParams.url || '', effectiveHhtmQ);
        }

        var directHhtmRoute = parseHhtmUrl(cleanRaw);
        if (directHhtmRoute && directHhtmRoute.type === 'movie' && directHhtmRoute.watchUrl) {
            return resolveHhtmEpisodeToTarget(directHhtmRoute.watchUrl, maxQuality === '720p' ? 'hd' : '4k');
        }

        if (/^https?:\/\/[^\/]*streamrpt2\.site\//i.test(cleanRaw)) {
            return resolveSingleHhtmPlayerCandidate(cleanRaw).then(function (res) {
                return res || { kind: 'embed', url: cleanRaw, rawEmbedUrl: cleanRaw };
            });
        }

        if (cleanRaw.indexOf('vsmov://play?') === 0) {
            var vsParams = parseQueryString(cleanRaw.slice('vsmov://play?'.length));
            return resolveVsmovEmbedToTarget(vsParams.url || '');
        }

        if (/^https?:\/\/[^\/]*streamvsmov\.com\/video\//i.test(cleanRaw)) {
            return resolveVsmovEmbedToTarget(cleanRaw);
        }

        if (cleanRaw.indexOf('embed://') === 0) {
            var directEmbed = cleanRaw.slice('embed://'.length).trim();
            if (/^https?:\/\/[^\/]*streamvsmov\.com\/video\//i.test(directEmbed)) {
                return resolveVsmovEmbedToTarget(directEmbed);
            }
            return Promise.resolve({
                kind: 'embed',
                url: directEmbed,
                rawEmbedUrl: directEmbed
            });
        }

        if (
            /^https?:\/\//i.test(cleanRaw) &&
            !/\.(m3u8|mp4|webm|ogg|mkv|mov)(\?|#|$)/i.test(cleanRaw) &&
            /(\/embed\.php\b|\/embed\/|\/videoembed\/|player\.phimapi\.com\/player\/|streamc\.xyz\/)/i.test(cleanRaw)
        ) {
            return Promise.resolve({
                kind: 'embed',
                url: cleanRaw,
                rawEmbedUrl: cleanRaw
            });
        }

        if (cleanRaw.indexOf('hhkungfu://play?') !== 0) {
            return Promise.resolve({
                kind: 'video',
                url: cleanRaw
            });
        }

        var queryStr = cleanRaw.slice('hhkungfu://play?'.length);
        var params = parseQueryString(queryStr);
        var postId = params.post_id || '';
        var ep = params.ep || '';
        var sv = params.sv || '1';
        var type = params.type || 'pro';
        if ((maxQuality === '720p' || maxQuality === '1080p') && (type === 'vip4kv2' || type === 'vip4k')) {
            type = 'pro';
        }
        var ref = params.ref || (HHKUNGFU_BASE + '/');

        var ajaxUrl = HHKUNGFU_BASE + '/player/player.php?action=dox_ajax_player' +
            '&post_id=' + encodeURIComponent(postId) +
            '&chapter_st=' + encodeURIComponent(ep) +
            '&type=' + encodeURIComponent(type) +
            '&sv=' + encodeURIComponent(sv);

        return smartFetchText(ajaxUrl, ref).then(function (snippet) {
            var m3u8Match = snippet.match(/https?:\/\/[^"'\s>]+\.(m3u8|mp4)[^"'\s>]*/i);
            if (m3u8Match) {
                return { kind: 'video', url: m3u8Match[0] };
            }
            var iframeMatch = snippet.match(/<iframe[^>]+src=["']([^"']+)["']/i);
            if (iframeMatch && iframeMatch[1]) {
                var embedSrc = iframeMatch[1];
                if (embedSrc.indexOf('//') === 0) embedSrc = 'https:' + embedSrc;
                return ensureProxyReady(false).then(function (isUp) {
                    return {
                        kind: 'embed',
                        url: isUp ? getProxiedPageUrl(embedSrc, HHKUNGFU_BASE + '/') : embedSrc,
                        rawEmbedUrl: embedSrc,
                        referer: HHKUNGFU_BASE + '/'
                    };
                });
            }
            throw new Error('Không tìm thấy nguồn phát cho tập này');
        });
    }

    /* ==========================================================================
       3. SMART OMNIBOX (HTTP URL vs GOOGLE SEARCH) & IN-SITE SEARCH RESOLVER
       ========================================================================== */
    var KNOWN_WEB_TLDS = {
        com: 1, vn: 1, net: 1, org: 1, tv: 1, ee: 1, my: 1, vip: 1, io: 1, me: 1,
        co: 1, cc: 1, to: 1, la: 1, top: 1, xyz: 1, site: 1, online: 1, live: 1, pro: 1,
        club: 1, info: 1, biz: 1, app: 1, dev: 1, ai: 1, gg: 1, icu: 1, fun: 1, click: 1,
        link: 1, cam: 1, sbs: 1, cfd: 1, cyou: 1, lol: 1, shop: 1, store: 1, tech: 1,
        cloud: 1, asia: 1, edu: 1, gov: 1, mil: 1, int: 1, mobi: 1, name: 1, tel: 1,
        uk: 1, jp: 1, kr: 1, cn: 1, tw: 1, hk: 1, sg: 1, th: 1, id: 1, ph: 1,
        us: 1, eu: 1, de: 1, fr: 1, ru: 1, in: 1, au: 1, ca: 1, br: 1, it: 1,
        es: 1, nl: 1, pl: 1, ch: 1, se: 1, no: 1, fi: 1, dk: 1, cz: 1, at: 1,
        be: 1, nz: 1, za: 1, mx: 1, ar: 1, cl: 1, pe: 1, ws: 1, fm: 1, am: 1,
        stream: 1, video: 1, movie: 1, film: 1, media: 1, news: 1, today: 1, world: 1,
        space: 1, digital: 1, network: 1, page: 1, blog: 1, wiki: 1, buzz: 1, uno: 1
    };

    function buildWebSearchRoute(query) {
        var q = String(query || '').trim();
        if (!q) return 'websearch://';
        return 'websearch://' + encodeURIComponent(q);
    }

    function buildGoogleSearchUrl(query) {
        var q = String(query || '').trim();
        if (!q) return 'https://www.google.com/';
        return 'https://www.google.com/search?hl=vi&q=' + encodeURIComponent(q);
    }

    function buildBingSearchUrl(query) {
        var q = String(query || '').trim();
        if (!q) return 'https://www.bing.com/?mkt=vi-VN';
        return 'https://www.bing.com/search?q=' + encodeURIComponent(q) + '&mkt=vi-VN';
    }

    function isWebSearchRoute(rawUrl) {
        return /^websearch:\/\//i.test(String(rawUrl || '').trim());
    }

    function extractWebSearchQuery(rawUrl) {
        var s = String(rawUrl || '').trim();
        if (isWebSearchRoute(s)) {
            var payload = s.replace(/^websearch:\/\//i, '');
            try {
                return decodeURIComponent(payload);
            } catch (e) {
                return payload;
            }
        }
        return extractGoogleSearchQuery(s);
    }

    function decodeBase64UrlUtf8(b64Url) {
        if (!b64Url) return '';
        var std = String(b64Url).replace(/-/g, '+').replace(/_/g, '/');
        while (std.length % 4 !== 0) std += '=';
        try {
            if (typeof window.atob === 'function') {
                var bin = window.atob(std);
                var pct = '';
                for (var i = 0; i < bin.length; i++) {
                    var hex = bin.charCodeAt(i).toString(16);
                    pct += '%' + (hex.length < 2 ? '0' + hex : hex);
                }
                return decodeURIComponent(pct);
            }
        } catch (e) {}
        try {
            if (typeof Buffer !== 'undefined') {
                return new Buffer(std, 'base64').toString('utf8');
            }
        } catch (err) {}
        return '';
    }

    function parseDuckDuckGoHtmlResults(html) {
        if (!html) return [];
        var results = [];
        var seen = {};
        var blockRe = /<div[^>]+class="[^"]*\bresult\b[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi;
        var anchorFallbackRe = /<a[^>]+class="[^"]*\bresult__a\b[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;

        function pushCandidate(rawHref, rawTitle, rawSnippet) {
            var href = decodeHtmlEntities(rawHref || '').trim();
            if (!href || href.indexOf('duckduckgo.com/y.js') !== -1 || href.indexOf('ad_domain=') !== -1) return;
            var finalUrl = href;
            var qPos = href.indexOf('?');
            if (qPos !== -1 && (href.indexOf('duckduckgo.com/l/') !== -1 || href.indexOf('/l/?') !== -1)) {
                var qp = parseQueryString(href.slice(qPos + 1));
                if (qp.uddg) finalUrl = qp.uddg;
            } else if (href.indexOf('//') === 0) {
                finalUrl = 'https:' + href;
            }
            if (!/^https?:\/\//i.test(finalUrl) || seen[finalUrl]) return;
            var title = stripHtml(rawTitle);
            if (!title) return;
            seen[finalUrl] = true;
            var u = parseUrlSafe(finalUrl);
            results.push({
                title: title,
                url: finalUrl,
                host: u ? u.hostname.replace(/^www\./i, '') : finalUrl,
                snippet: stripHtml(rawSnippet || ''),
                engine: 'DuckDuckGo'
            });
        }

        var bm;
        while ((bm = blockRe.exec(html)) !== null && results.length < 16) {
            var block = bm[1];
            var aMatch = block.match(/<a[^>]+class="[^"]*\bresult__a\b[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
            if (!aMatch) continue;
            var sMatch = block.match(/<a[^>]+class="[^"]*\bresult__snippet\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i) ||
                block.match(/<div[^>]+class="[^"]*\bresult__snippet\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
            pushCandidate(aMatch[1], aMatch[2], sMatch ? sMatch[1] : '');
        }

        if (results.length === 0) {
            var am;
            while ((am = anchorFallbackRe.exec(html)) !== null && results.length < 16) {
                pushCandidate(am[1], am[2], '');
            }
        }
        return results;
    }

    function parseBingHtmlResults(html) {
        if (!html) return [];
        var results = [];
        var seen = {};
        var liRe = /<li[^>]+class="[^"]*\bb_algo\b[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
        var m;
        while ((m = liRe.exec(html)) !== null && results.length < 16) {
            var block = m[1];
            var h2a = block.match(/<h2[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
            if (!h2a) continue;
            var rawHref = decodeHtmlEntities(h2a[1]).trim();
            var finalUrl = rawHref;
            var uMatch = rawHref.match(/[?&]u=a1([^&]+)/);
            if (uMatch && uMatch[1]) {
                var decoded = decodeBase64UrlUtf8(uMatch[1]);
                if (decoded && /^https?:\/\//i.test(decoded)) {
                    finalUrl = decoded;
                }
            }
            if (!/^https?:\/\//i.test(finalUrl) || seen[finalUrl]) continue;
            var title = stripHtml(h2a[2]);
            if (!title) continue;
            var pMatch = block.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
            seen[finalUrl] = true;
            var u = parseUrlSafe(finalUrl);
            results.push({
                title: title,
                url: finalUrl,
                host: u ? u.hostname.replace(/^www\./i, '') : finalUrl,
                snippet: pMatch ? stripHtml(pMatch[1]).replace(/^\d+\s+thg\s+\d+,\s+\d+\s*[·•-]\s*/i, '') : '',
                engine: 'Bing'
            });
        }
        return results;
    }

    /**
     * Performs CAPTCHA-free Internet Web Search (DuckDuckGo HTML primary + Bing fallback)
     * and returns structured 10-foot TV web result cards `{ title, url, host, snippet, engine }`.
     */
    function searchWebInternet(query) {
        var q = String(query || '').trim();
        if (!q) return Promise.resolve([]);
        var cacheKey = 'web_search:' + q.toLowerCase();
        var cached = getCachedValue(cacheKey);
        if (cached) return Promise.resolve(cached);

        var ddgUrl = 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q);
        return smartFetchText(ddgUrl, 'https://duckduckgo.com/')
            .then(function (html) {
                var list = parseDuckDuckGoHtmlResults(html);
                if (list.length > 0) {
                    setCachedValue(cacheKey, list);
                    return list;
                }
                throw new Error('Empty DDG results');
            })
            .catch(function () {
                var bingUrl = buildBingSearchUrl(q);
                return smartFetchText(bingUrl, 'https://www.bing.com/')
                    .then(function (bHtml) {
                        var bList = parseBingHtmlResults(bHtml);
                        if (bList.length > 0) {
                            setCachedValue(cacheKey, bList);
                        }
                        return bList;
                    })
                    .catch(function () {
                        return [];
                    });
            });
    }

    function isGoogleSearchUrl(rawUrl) {
        if (!rawUrl) return false;
        var u = parseUrlSafe(String(rawUrl).trim());
        if (!u) return false;
        return /(^|\.)google\.(com|com\.vn|[a-z]{2,3})$/i.test(u.hostname) &&
            (/^\/(search|webhp)/i.test(u.pathname) || /[?&]igu=1\b/i.test(u.href));
    }

    function extractGoogleSearchQuery(rawUrl) {
        if (!isGoogleSearchUrl(rawUrl)) return '';
        var s = String(rawUrl);
        var qIdx = s.indexOf('?');
        if (qIdx === -1) return '';
        var params = parseQueryString(s.slice(qIdx + 1));
        return params.q || '';
    }

    function isValidIpv4Host(host) {
        var m = String(host || '').match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
        if (!m) return false;
        for (var i = 1; i <= 4; i++) {
            var n = parseInt(m[i], 10);
            if (n < 0 || n > 255) return false;
        }
        return true;
    }

    /**
     * Classifies user input on the top Browser Address Bar into:
     *  - { kind: 'empty' }
     *  - { kind: 'url', subKind: 'http'|'video'|'portal'|'google', url: '...', displayBadge: '...' }
     *  - { kind: 'search', query: '...', url: 'https://www.google.com/search?igu=1&hl=vi&q=...', displayBadge: 'GOOGLE' }
     */
    function classifyOmniboxInput(rawInput) {
        var text = String(rawInput || '').trim();
        if (!text) {
            return {
                kind: 'empty',
                subKind: 'empty',
                url: '',
                query: '',
                displayBadge: 'URL / GOOGLE'
            };
        }

        // 1. Explicit search prefix: `? keyword` or `g: keyword` forces Web Search even for domain-like strings
        if (/^(\?|g:)\s*/i.test(text)) {
            var forcedQuery = text.replace(/^(\?|g:)\s*/i, '').trim() || text;
            return {
                kind: 'search',
                subKind: 'websearch',
                query: forcedQuery,
                url: buildWebSearchRoute(forcedQuery),
                googleUrl: buildGoogleSearchUrl(forcedQuery),
                bingUrl: buildBingSearchUrl(forcedQuery),
                displayBadge: 'TÌM WEB'
            };
        }

        // 1b. Internal websearch:// route
        if (isWebSearchRoute(text)) {
            var wsQuery = extractWebSearchQuery(text);
            return {
                kind: 'search',
                subKind: 'websearch',
                query: wsQuery,
                url: buildWebSearchRoute(wsQuery),
                googleUrl: buildGoogleSearchUrl(wsQuery),
                bingUrl: buildBingSearchUrl(wsQuery),
                displayBadge: 'TÌM WEB'
            };
        }

        // 2. Internal portal:// route
        if (/^portal:\/\/\S+$/i.test(text)) {
            return {
                kind: 'url',
                subKind: 'portal',
                url: text,
                query: '',
                displayBadge: 'KHO PHIM'
            };
        }

        // 3. Explicit http://, https://, file://, hhkungfu://, vsmov://, hhtm:// URL without whitespace
        if (/^(https?|file|hhkungfu|vsmov|hhtm):\/\/\S+$/i.test(text)) {
            if (isGoogleSearchUrl(text)) {
                var extractedGq = extractGoogleSearchQuery(text);
                if (extractedGq) {
                    return {
                        kind: 'search',
                        subKind: 'websearch',
                        query: extractedGq,
                        url: buildWebSearchRoute(extractedGq),
                        googleUrl: buildGoogleSearchUrl(extractedGq),
                        bingUrl: buildBingSearchUrl(extractedGq),
                        displayBadge: 'TÌM WEB'
                    };
                }
            }
            var isVid = /\.(mp4|m3u8|webm|ogg|mkv|mov)(\?|#|$)/i.test(text);
            return {
                kind: 'url',
                subKind: isVid ? 'video' : 'http',
                url: text,
                query: '',
                displayBadge: isVid ? 'VIDEO STREAM' : (/^https:\/\//i.test(text) ? 'HTTPS' : 'HTTP')
            };
        }

        // 4. Any input containing whitespace cannot be a raw domain/URL -> Internet Web Search
        if (/\s/.test(text)) {
            return {
                kind: 'search',
                subKind: 'websearch',
                query: text,
                url: buildWebSearchRoute(text),
                googleUrl: buildGoogleSearchUrl(text),
                bingUrl: buildBingSearchUrl(text),
                displayBadge: 'TÌM WEB'
            };
        }

        // 5. Localhost or IPv4 address (e.g. localhost:8123, 192.168.1.10:8096/web) -> default http://
        var hostPortPathMatch = text.match(/^([^\/:?#]+)(?::(\d{1,5}))?([\/?#].*)?$/);
        if (hostPortPathMatch) {
            var rawHost = hostPortPathMatch[1].toLowerCase();
            var rawPort = hostPortPathMatch[2] || '';
            var rawRest = hostPortPathMatch[3] || '';

            if (rawHost === 'localhost' || isValidIpv4Host(rawHost)) {
                var lanUrl = 'http://' + text;
                var isLanVid = /\.(mp4|m3u8|webm|ogg|mkv|mov)(\?|#|$)/i.test(lanUrl);
                return {
                    kind: 'url',
                    subKind: isLanVid ? 'video' : 'http',
                    url: lanUrl,
                    query: '',
                    displayBadge: isLanVid ? 'VIDEO STREAM' : 'HTTP LAN'
                };
            }

            // 6. Domain name without scheme (e.g. tv360.vn, www.youtube.com, hhkungfu.ee/phim, site.custom:8080/path)
            if (/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,24}|xn--[a-z0-9]{2,24})$/i.test(rawHost)) {
                var parts = rawHost.split('.');
                var tld = parts[parts.length - 1];
                var hasUrlStructure = /^www\./i.test(rawHost) || !!rawPort || !!rawRest || parts.length >= 3;
                if (KNOWN_WEB_TLDS[tld] || hasUrlStructure) {
                    var httpsUrl = 'https://' + text;
                    var isDomainVid = /\.(mp4|m3u8|webm|ogg|mkv|mov)(\?|#|$)/i.test(httpsUrl);
                    return {
                        kind: 'url',
                        subKind: isDomainVid ? 'video' : 'http',
                        url: httpsUrl,
                        query: '',
                        displayBadge: isDomainVid ? 'VIDEO STREAM' : 'WEB URL'
                    };
                }
            }
        }

        // 7. Everything else (keywords, movie names, Vietnamese words, single words) -> Internet Web Search
        return {
            kind: 'search',
            subKind: 'websearch',
            query: text,
            url: buildWebSearchRoute(text),
            googleUrl: buildGoogleSearchUrl(text),
            bingUrl: buildBingSearchUrl(text),
            displayBadge: 'TÌM WEB'
        };
    }

    /**
     * Builds a site-specific search target strictly scoped to the website currently being viewed.
     */
    function buildInSiteSearchUrl(activeSiteUrl, rawKeyword) {
        var q = String(rawKeyword || '').trim();
        if (!q) return '';

        var site = String(activeSiteUrl || '').trim();
        if (!site || /^portal:\/\//i.test(site) || isWebSearchRoute(site)) {
            if (/^portal:\/\/hhkungfu/i.test(site)) {
                return 'portal://search-hhkungfu/' + encodeURIComponent(q);
            }
            if (/^portal:\/\/hhtm/i.test(site)) {
                return 'portal://search-hhtm/' + encodeURIComponent(q);
            }
            return 'portal://search/' + encodeURIComponent(q);
        }

        var parsed = parseUrlSafe(/^https?:\/\//i.test(site) ? site : ('https://' + site));
        if (!parsed || !parsed.hostname) {
            return 'portal://search/' + encodeURIComponent(q);
        }

        var host = parsed.hostname.toLowerCase().replace(/^www\./, '');
        var enc = encodeURIComponent(q);

        if (/(^|\.)google\.(com|com\.vn|[a-z]{2,3})$/i.test(host)) {
            return buildWebSearchRoute(q);
        }
        if (/(^|\.)hhkungfu\.[a-z]+$/i.test(host)) {
            return parsed.protocol + '//' + parsed.hostname + '/?s=' + enc;
        }
        if (/(^|\.)hhtm\.[a-z]+$/i.test(host)) {
            return parsed.protocol + '//' + parsed.hostname + '/search?keysearch=' + enc;
        }
        if (/(^|\.)tv360\.vn$/i.test(host)) {
            return 'https://tv360.vn/tim-kiem?q=' + enc;
        }
        if (/(^|\.)fptplay\.vn$/i.test(host)) {
            return 'https://fptplay.vn/tim-kiem/' + enc;
        }
        if (/(^|\.)vieon\.vn$/i.test(host)) {
            return 'https://vieon.vn/tim-kiem/?q=' + enc;
        }
        if (/(^|\.)(youtube\.com|youtu\.be)$/i.test(host)) {
            return 'https://www.youtube.com/results?search_query=' + enc;
        }
        if (/(^|\.)dailymotion\.com$/i.test(host)) {
            return 'https://www.dailymotion.com/search/' + enc + '/videos';
        }
        if (/(^|\.)vimeo\.com$/i.test(host)) {
            return 'https://vimeo.com/search?q=' + enc;
        }
        if (/(^|\.)wikipedia\.org$/i.test(host)) {
            return parsed.protocol + '//' + parsed.hostname + '/w/index.php?search=' + enc;
        }

        // Scoped site search via CAPTCHA-free Native TV Web Search (`site:<hostname> <keyword>`)
        return buildWebSearchRoute('site:' + host + ' ' + q);
    }

    /* ==========================================================================
       4. GENERAL INTENT PARSER & UNIFIED CATALOG SEARCH
       ========================================================================== */
    function parseMovieIntent(rawInput) {
        var text = String(rawInput || '').trim();
        if (!text) return null;

        var isUrl = /^https?:\/\//i.test(text) || /^[a-z0-9-]+\.[a-z]{2,}(\/|$)/i.test(text);
        var working = text;
        var hostname = '';

        if (isUrl) {
            var normalized = /^https?:\/\//i.test(text) ? text : ('https://' + text);
            var u = parseUrlSafe(normalized);
            if (!u) return null;
            hostname = u.hostname.replace(/^www\./, '');
            var parts = u.pathname.split('/').filter(function (p) { return p && p.length > 1; });
            if (parts.length === 0) {
                return {
                    isUrl: true,
                    url: normalized,
                    hostname: hostname,
                    keyword: '',
                    episodeNumber: null,
                    preferAudio: ''
                };
            }
            working = parts[parts.length - 1];
            if (/^(tap|ep|episode|xem|watch)-?\d+/i.test(working) && parts.length >= 2) {
                working = parts[parts.length - 2] + '-' + working;
            }
        }

        var slug = working
            .replace(/\.(html|htm|php|aspx|jsp)$/i, '')
            .toLowerCase();

        var preferAudio = '';
        if (/thuyet[\s-]*minh|(?:^|-)tm\d*(?:-|$)/i.test(slug)) {
            preferAudio = 'thuyet-minh';
        } else if (/long[\s-]*tieng|(?:^|-)lt(?:-|$)/i.test(slug)) {
            preferAudio = 'long-tieng';
        } else if (/viet[\s-]*sub|(?:^|-)vs(?:-|$)/i.test(slug)) {
            preferAudio = 'vietsub';
        } else if (isUrl && /(^|\.)hhtm\.[a-z]+$/i.test(hostname)) {
            preferAudio = /\/sever2\//i.test(text) ? 'vietsub' : 'thuyet-minh';
        }

        var episodeNumber = null;
        var epMatch = slug.match(/(?:^|[\s-])(?:tap|ep|episode)[\s-]*0*(\d{1,4})(?:$|[\s-])/i);
        if (epMatch) {
            episodeNumber = parseInt(epMatch[1], 10);
        }

        var clean = slug;
        if (isUrl) {
            clean = clean
                .replace(/^(xem-phim|xem|phim-bo|phim-le|phim|movie|watch)-+/i, '')
                .replace(/-(tap|ep|episode)-\d+.*$/i, '')
                .replace(/-(thuyet-minh|vietsub|long-tieng|tm\d*|sv\d*|full-hd|fhd|hd|cam).*$/i, '')
                .replace(/-\d{3,}$/, '')
                .replace(/[-_]+/g, ' ')
                .trim();
        } else {
            clean = working
                .replace(/\b(tập|tap|ep|episode)\s*\d+\b/gi, ' ')
                .replace(/\b(thuyết minh|thuyet minh|lồng tiếng|long tieng|vietsub)\b/gi, ' ')
                .replace(/\s+/g, ' ')
                .trim();
        }

        return {
            isUrl: isUrl,
            url: isUrl ? (/^https?:\/\//i.test(text) ? text : ('https://' + text)) : '',
            hostname: hostname,
            keyword: clean,
            episodeNumber: episodeNumber,
            preferAudio: preferAudio
        };
    }

    function normalizeCatalogList(json) {
        var items = [];
        var cdnDomain = 'https://phimimg.com';
        if (json && json.data && Array.isArray(json.data.items)) {
            items = json.data.items;
            if (json.data.APP_DOMAIN_CDN_IMAGE) {
                cdnDomain = json.data.APP_DOMAIN_CDN_IMAGE.replace(/\/$/, '');
            }
        } else if (json && Array.isArray(json.items)) {
            items = json.items;
        }

        return items.map(function (it) {
            var poster = it.poster_url || '';
            var thumb = it.thumb_url || '';
            if (poster && !/^https?:\/\//i.test(poster)) poster = cdnDomain + '/' + poster.replace(/^\//, '');
            if (thumb && !/^https?:\/\//i.test(thumb)) thumb = cdnDomain + '/' + thumb.replace(/^\//, '');
            return {
                name: it.name || '',
                originName: it.origin_name || '',
                slug: it.slug || '',
                year: it.year ? String(it.year) : '',
                episodeCurrent: it.episode_current || 'Mới cập nhật',
                lang: it.lang || 'Vietsub',
                quality: it.quality || 'FHD',
                poster: thumb || poster,
                verticalPoster: poster || thumb,
                source: 'phimapi'
            };
        });
    }

    function searchPhimApi(keyword, limit) {
        var lim = limit || 14;
        var cacheKey = 'phim_search:' + lim + ':' + String(keyword || '').toLowerCase();
        var cached = getCachedValue(cacheKey);
        if (cached) return Promise.resolve(cached);

        var url = API_BASE + '/v1/api/tim-kiem?keyword=' + encodeURIComponent(keyword) + '&limit=' + lim;
        return fetchJsonWithRetry(url, 10000, 1)
            .then(function (json) {
                var list = normalizeCatalogList(json);
                if (list.length > 0) {
                    setCachedValue(cacheKey, list);
                }
                return list;
            })
            .catch(function () { return []; });
    }

    function normalizeViFold(str) {
        var s = String(str || '').toLowerCase();
        if (typeof s.normalize === 'function') {
            try {
                s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            } catch (e) {}
        }
        return s
            .replace(/đ/g, 'd')
            .replace(/[àáạảãâầấậẩẫăằắặẳẵ]/g, 'a')
            .replace(/[èéẹẻẽêềếệểễ]/g, 'e')
            .replace(/[ìíịỉĩ]/g, 'i')
            .replace(/[òóọỏõôồốộổỗơờớợởỡ]/g, 'o')
            .replace(/[ùúụủũưừứựửữ]/g, 'u')
            .replace(/[ỳýỵỷỹ]/g, 'y')
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function scoreMovieTitleMatch(item, foldedQuery, queryTokens) {
        var foldedName = normalizeViFold(item && item.name);
        var foldedOrigin = normalizeViFold(item && item.originName);
        if (!foldedName) return 0;
        if (foldedName === foldedQuery || foldedOrigin === foldedQuery) return 1000;
        if (foldedName.indexOf(foldedQuery) === 0) return 850;
        if (foldedName.indexOf(foldedQuery) !== -1 || foldedOrigin.indexOf(foldedQuery) !== -1) return 700;

        var matched = 0;
        for (var i = 0; i < queryTokens.length; i++) {
            if (foldedName.indexOf(queryTokens[i]) !== -1 || foldedOrigin.indexOf(queryTokens[i]) !== -1) {
                matched++;
            }
        }
        if (queryTokens.length > 0 && matched === queryTokens.length) return 500;
        return matched * 80;
    }

    function searchCatalog(keyword, limit) {
        var q = String(keyword || '').trim();
        if (!q || q.length < 2) return Promise.resolve([]);
        var foldedQ = normalizeViFold(q);
        var tokens = foldedQ ? foldedQ.split(' ').filter(Boolean) : [];

        return Promise.all([
            searchPhimApi(q, limit || 12),
            fetchHhtmFeed(1, q),
            fetchHHKungfuFeed(1, q),
            searchVsmovCatalog(q)
        ]).then(function (results) {
            var listA = results[0] || [];
            var listHhtm = (results[1] || []).slice(0, 8);
            var listB = (results[2] || []).slice(0, 8);
            var listC = results[3] || [];
            var combined = listA.concat(listHhtm).concat(listB);
            var seenPhimApiSlugs = {};
            var seenPhimApiNames = {};
            for (var a = 0; a < listA.length; a++) {
                var baseSlug = String(listA[a].slug || '').replace(/^(hhkungfu|hhtm|vsmov|nguonc):/i, '');
                if (baseSlug) seenPhimApiSlugs[baseSlug] = listA[a];
                var baseName = normalizeViFold(listA[a].name);
                if (baseName) seenPhimApiNames[baseName] = listA[a];
            }
            for (var c = 0; c < listC.length; c++) {
                var vsItem = listC[c];
                var vsRawSlug = vsItem.rawSlug || String(vsItem.slug || '').replace(/^vsmov:/i, '');
                var vsFoldName = normalizeViFold(vsItem.name);
                var existingMatch = (vsRawSlug && seenPhimApiSlugs[vsRawSlug]) || (vsFoldName && seenPhimApiNames[vsFoldName]);
                if (existingMatch) {
                    if (vsItem.lang && existingMatch.lang) {
                        if (existingMatch.lang.indexOf('Thuyết') === -1 && /thuyet\s*minh/i.test(normalizeViFold(vsItem.lang))) {
                            existingMatch.lang = existingMatch.lang + ' + Thuyết Minh';
                        } else if (existingMatch.lang.indexOf('Lồng') === -1 && /long\s*tieng/i.test(normalizeViFold(vsItem.lang))) {
                            existingMatch.lang = existingMatch.lang + ' + Lồng Tiếng';
                        }
                    }
                } else {
                    combined.push(vsItem);
                }
            }
            return combined
                .map(function (item, idx) {
                    return {
                        item: item,
                        idx: idx,
                        score: scoreMovieTitleMatch(item, foldedQ, tokens)
                    };
                })
                .sort(function (a, b) {
                    if (b.score !== a.score) return b.score - a.score;
                    return a.idx - b.idx;
                })
                .map(function (entry) { return entry.item; });
        });
    }

    function fetchPortalFeed(category, page) {
        var pg = page && page > 0 ? page : 1;
        var cat = category || 'phim-moi';
        if (cat === 'hhkungfu') {
            return fetchHHKungfuFeed(pg, '');
        }
        if (cat === 'hhtm') {
            return fetchHhtmFeed(pg, '');
        }
        var cacheKey = 'portal_feed:' + cat + ':' + pg;
        var cached = getCachedValue(cacheKey);
        if (cached) return Promise.resolve(cached);

        var endpoint;
        if (cat === 'phim-moi') {
            endpoint = API_BASE + '/danh-sach/phim-moi-cap-nhat?page=' + pg;
        } else {
            endpoint = API_BASE + '/v1/api/danh-sach/' + encodeURIComponent(cat) + '?page=' + pg + '&limit=18';
        }
        return fetchJsonWithRetry(endpoint, 10000, 1)
            .then(function (json) {
                var list = normalizeCatalogList(json);
                if (list.length > 0) {
                    setCachedValue(cacheKey, list);
                }
                return list;
            })
            .catch(function () {
                return [];
            });
    }

    function isLikelyEmbeddableIframeUrl(url) {
        if (!url) return false;
        if (isGoogleSearchUrl(url) && /[?&]igu=1\b/i.test(url)) return true;
        return /(\/embed\/|\/videoembed\/|player\.vimeo\.com|youtube\.com\/embed|dailymotion\.com\/embed)/i.test(url);
    }

    function fetchOptionalJson(url, timeoutMs) {
        return fetchWithTimeout(url, {}, timeoutMs || 5500)
            .then(function (r) {
                if (!r || !r.ok || typeof r.json !== 'function') return null;
                return r.json();
            })
            .catch(function () {
                return null;
            });
    }

    function detectServerAudioKind(serverName) {
        var lower = normalizeViFold(serverName || '');
        if (lower.indexOf('thuyet minh') !== -1 || /\btm\b/.test(lower)) return 'thuyet-minh';
        if (lower.indexOf('long tieng') !== -1 || /\blt\b/.test(lower)) return 'long-tieng';
        if (lower.indexOf('song ngu') !== -1) return 'song-ngu';
        if (lower.indexOf('vietsub') !== -1 || lower.indexOf('viet sub') !== -1 || lower.indexOf('phu de') !== -1) return 'vietsub';
        return 'other';
    }

    function normalizeServerDisplayBase(rawName) {
        var norm = String(rawName || 'Server').replace(/\s+/g, ' ').trim();
        var kind = detectServerAudioKind(norm);
        if (kind === 'thuyet-minh') return 'Thuyết Minh';
        if (kind === 'long-tieng') return 'Lồng Tiếng';
        if (kind === 'song-ngu') return 'Song Ngữ';
        if (kind === 'vietsub') return 'Vietsub';
        return norm.replace(/\s*#\d+\s*$/i, '').trim() || 'Server';
    }

    function formatCompanionServerLabel(rawName, sourceTag, primaryAudioKinds, usedNames) {
        var kind = detectServerAudioKind(rawName);
        var clean = normalizeServerDisplayBase(rawName);
        var backupSuffix = sourceTag ? (' (Dự phòng ' + sourceTag + ')') : ' (Dự phòng)';
        var candidate = (primaryAudioKinds && primaryAudioKinds[kind])
            ? (clean + backupSuffix)
            : clean;

        if (usedNames && usedNames[candidate]) {
            candidate = clean + backupSuffix;
            var seq = 2;
            while (usedNames[candidate]) {
                candidate = clean + backupSuffix + ' #' + seq;
                seq++;
            }
        }
        if (usedNames) {
            usedNames[candidate] = true;
        }
        return candidate;
    }

    function formatEpisodeDisplayName(rawName, index) {
        var s = String(rawName == null ? '' : rawName).replace(/\s+/g, ' ').trim();
        if (!s) return 'Tập ' + (index + 1);
        if (/^\d+$/.test(s)) {
            return 'Tập ' + (s.length === 1 ? ('0' + s) : s);
        }
        return s;
    }

    function extractSeasonMarker(titleStr) {
        var f = normalizeViFold(titleStr || '');
        if (!f) return null;
        var m = f.match(/\b(?:phan|season|part|ss)\s*0*(\d{1,2})\b/);
        return m ? parseInt(m[1], 10) : null;
    }

    function isCompatibleCompanionCandidate(candName, candOrigin, candYear, targetName, targetOrigin, targetYear) {
        var targetFold = normalizeViFold(targetName);
        var originFold = normalizeViFold(targetOrigin);
        var candFold = normalizeViFold(candName);
        var candOrigFold = normalizeViFold(candOrigin);

        var nameMatches = !!(targetFold && candFold && candFold === targetFold);
        var originMatches = !!(originFold && candOrigFold && candOrigFold === originFold);
        if (!nameMatches && !originMatches) return false;

        var targetSeason = extractSeasonMarker(targetName) || extractSeasonMarker(targetOrigin);
        var candSeason = extractSeasonMarker(candName) || extractSeasonMarker(candOrigin);
        if (targetSeason !== candSeason) return false;

        var ty = parseInt(targetYear, 10);
        var cy = parseInt(candYear, 10);
        if (ty > 1900 && cy > 1900 && Math.abs(ty - cy) > 1) {
            return false;
        }
        return true;
    }

    function parseVsmovMovieDetail(vsJson, fallbackSlug) {
        if (!vsJson) return null;
        var m = vsJson.movie || (vsJson.data && vsJson.data.movie);
        if (!m || (!m.name && !m.slug)) return null;
        var rawServers = vsJson.episodes || (vsJson.data && vsJson.data.episodes) || [];
        if (!Array.isArray(rawServers)) rawServers = [];
        var parsedServers = [];
        var usedStandaloneNames = {};

        for (var i = 0; i < rawServers.length; i++) {
            var srv = rawServers[i];
            var items = Array.isArray(srv && srv.server_data) ? srv.server_data : (Array.isArray(srv && srv.items) ? srv.items : []);
            var eps = [];
            for (var j = 0; j < items.length; j++) {
                var it = items[j];
                if (!it) continue;
                var playUrl = '';
                var rawM3u8 = it.link_m3u8 || it.m3u8 || '';
                var rawEmbed = it.link_embed || it.embed || '';
                if (rawM3u8 && /^https?:\/\//i.test(rawM3u8)) {
                    playUrl = rawM3u8;
                } else if (rawEmbed && /^https?:\/\//i.test(rawEmbed)) {
                    playUrl = 'vsmov://play?url=' + encodeURIComponent(rawEmbed);
                }
                if (playUrl) {
                    eps.push({
                        name: formatEpisodeDisplayName(it.name, j),
                        slug: it.slug || ('tap-' + (j + 1)),
                        url: playUrl
                    });
                }
            }
            if (eps.length > 0) {
                var cleanRawSrv = String((srv && srv.server_name) || ('Server ' + (i + 1))).replace(/\s+/g, ' ').trim();
                parsedServers.push({
                    rawServerName: cleanRawSrv,
                    serverName: formatCompanionServerLabel(cleanRawSrv, '4K', null, usedStandaloneNames),
                    sourceTag: '4K',
                    audioKind: detectServerAudioKind(cleanRawSrv),
                    episodes: eps
                });
            }
        }

        if (parsedServers.length === 0) return null;

        return {
            name: m.name || '',
            originName: m.origin_name || '',
            slug: m.slug || fallbackSlug || '',
            year: m.year ? String(m.year) : '',
            quality: m.quality || '4K/FHD',
            lang: m.lang || '',
            episodeCurrent: m.episode_current || '',
            description: stripHtml(m.content || ''),
            poster: m.thumb_url || m.poster_url || '',
            source: 'vsmov',
            servers: parsedServers
        };
    }

    function fetchVsmovBySlugOrTitle(cleanSlug, movieTitle, originTitle, movieYear) {
        var directPromise = cleanSlug
            ? fetchOptionalJson(VSMOV_API_BASE + '/phim/' + encodeURIComponent(cleanSlug), 6000)
                .then(function (directJson) {
                    var parsedDirect = parseVsmovMovieDetail(directJson, cleanSlug);
                    if (!parsedDirect) return null;
                    if (movieTitle && !isCompatibleCompanionCandidate(parsedDirect.name, parsedDirect.originName, parsedDirect.year, movieTitle, originTitle, movieYear)) {
                        return null;
                    }
                    return parsedDirect;
                })
            : Promise.resolve(null);

        return directPromise.then(function (directDetail) {
            if (directDetail) return directDetail;
            if (!movieTitle) return null;

            return fetchOptionalJson(VSMOV_API_BASE + '/tim-kiem?keyword=' + encodeURIComponent(movieTitle) + '&page=1', 6000)
                .then(function (searchJson) {
                    var list = (searchJson && Array.isArray(searchJson.items))
                        ? searchJson.items
                        : ((searchJson && searchJson.data && Array.isArray(searchJson.data.items)) ? searchJson.data.items : []);
                    if (list.length === 0) return null;

                    var matchedSlug = '';
                    for (var i = 0; i < list.length; i++) {
                        var cand = list[i];
                        if (!cand || !cand.slug) continue;
                        if (isCompatibleCompanionCandidate(cand.name, cand.origin_name, cand.year, movieTitle, originTitle, movieYear)) {
                            matchedSlug = cand.slug;
                            break;
                        }
                    }
                    if (!matchedSlug || matchedSlug === cleanSlug) return null;
                    return fetchOptionalJson(VSMOV_API_BASE + '/phim/' + encodeURIComponent(matchedSlug), 6000)
                        .then(function (byTitleJson) {
                            return parseVsmovMovieDetail(byTitleJson, matchedSlug);
                        });
                });
        });
    }

    function parseOphimMovieDetail(opJson, fallbackSlug) {
        if (!opJson || !opJson.movie) return null;
        var m = opJson.movie;
        var rawServers = Array.isArray(opJson.episodes) ? opJson.episodes : [];
        var parsedServers = [];
        var usedStandaloneNames = {};

        for (var i = 0; i < rawServers.length; i++) {
            var srv = rawServers[i];
            var items = Array.isArray(srv && srv.server_data) ? srv.server_data : [];
            var eps = [];
            for (var j = 0; j < items.length; j++) {
                var it = items[j];
                if (!it) continue;
                var rawM3u8 = it.link_m3u8 || '';
                if (rawM3u8 && /^https?:\/\//i.test(rawM3u8)) {
                    eps.push({
                        name: formatEpisodeDisplayName(it.name, j),
                        slug: it.slug || ('tap-' + (j + 1)),
                        url: rawM3u8
                    });
                }
            }
            if (eps.length > 0) {
                var cleanRawSrv = String((srv && srv.server_name) || ('OPhim ' + (i + 1))).replace(/\s+/g, ' ').trim();
                parsedServers.push({
                    rawServerName: cleanRawSrv,
                    serverName: formatCompanionServerLabel(cleanRawSrv, 'OPhim', null, usedStandaloneNames),
                    sourceTag: 'OPhim',
                    audioKind: detectServerAudioKind(cleanRawSrv),
                    episodes: eps
                });
            }
        }

        if (parsedServers.length === 0) return null;

        return {
            name: m.name || '',
            originName: m.origin_name || '',
            slug: m.slug || fallbackSlug || '',
            year: m.year ? String(m.year) : '',
            quality: m.quality || 'FHD',
            lang: m.lang || '',
            episodeCurrent: m.episode_current || '',
            description: stripHtml(m.content || ''),
            poster: m.thumb_url || m.poster_url || '',
            source: 'ophim',
            servers: parsedServers
        };
    }

    function parseNguonCMovieDetail(ncJson, fallbackSlug) {
        if (!ncJson || !ncJson.movie) return null;
        var m = ncJson.movie;
        var rawServers = Array.isArray(m.episodes) ? m.episodes : [];
        var parsedServers = [];
        var usedStandaloneNames = {};

        for (var i = 0; i < rawServers.length; i++) {
            var srv = rawServers[i];
            var items = Array.isArray(srv && srv.items) ? srv.items : [];
            var eps = [];
            for (var j = 0; j < items.length; j++) {
                var it = items[j];
                if (!it) continue;
                // Strictly accept only direct playable .m3u8 links from NguonC;
                // never expose Cloudflare-blocked embed*.streamc.xyz iframe URLs!
                if (it.m3u8 && /^https?:\/\//i.test(it.m3u8)) {
                    eps.push({
                        name: formatEpisodeDisplayName(it.name, j),
                        slug: it.slug || ('tap-' + (j + 1)),
                        url: it.m3u8
                    });
                }
            }
            if (eps.length > 0) {
                var cleanRawSrv = String((srv && srv.server_name) || ('Nguồn C ' + (i + 1))).replace(/\s+/g, ' ').trim();
                parsedServers.push({
                    rawServerName: cleanRawSrv,
                    serverName: formatCompanionServerLabel(cleanRawSrv, 'Nguồn C', null, usedStandaloneNames),
                    sourceTag: 'Nguồn C',
                    audioKind: detectServerAudioKind(cleanRawSrv),
                    episodes: eps
                });
            }
        }

        if (parsedServers.length === 0) return null;

        return {
            name: m.name || '',
            originName: m.original_name || '',
            slug: m.slug || fallbackSlug || '',
            year: m.year ? String(m.year) : '',
            quality: m.quality || 'HD',
            lang: m.language || '',
            episodeCurrent: m.current_episode || '',
            description: stripHtml(m.description || ''),
            poster: m.thumb_url || m.poster_url || '',
            source: 'nguonc',
            servers: parsedServers
        };
    }

    function mergeMultiSourceServers(primaryServers, companionDetails) {
        var base = (primaryServers || []).slice();
        var companions = Array.isArray(companionDetails) ? companionDetails : (companionDetails ? [companionDetails] : []);
        var primaryKinds = {};
        var usedNames = {};

        for (var i = 0; i < base.length; i++) {
            primaryKinds[detectServerAudioKind(base[i].serverName)] = true;
            usedNames[base[i].serverName] = true;
        }

        var missingAudioServers = [];
        var backupServers = [];

        for (var d = 0; d < companions.length; d++) {
            var comp = companions[d];
            if (!comp || !Array.isArray(comp.servers) || comp.servers.length === 0) continue;
            for (var k = 0; k < comp.servers.length; k++) {
                var cs = comp.servers[k];
                var kind = cs.audioKind || detectServerAudioKind(cs.rawServerName || cs.serverName);
                var isAlreadyCovered = !!primaryKinds[kind];
                var formatted = {
                    serverName: formatCompanionServerLabel(cs.rawServerName || cs.serverName, cs.sourceTag || '4K', primaryKinds, usedNames),
                    episodes: cs.episodes
                };
                if (!isAlreadyCovered) {
                    primaryKinds[kind] = true;
                    missingAudioServers.push(formatted);
                } else {
                    backupServers.push(formatted);
                }
            }
        }
        return base.concat(missingAudioServers).concat(backupServers);
    }

    function searchVsmovCatalog(keyword) {
        return fetchOptionalJson(VSMOV_API_BASE + '/tim-kiem?keyword=' + encodeURIComponent(keyword) + '&page=1', 5500)
            .then(function (json) {
                var items = (json && Array.isArray(json.items))
                    ? json.items
                    : ((json && json.data && Array.isArray(json.data.items)) ? json.data.items : []);
                return items.slice(0, 10).map(function (it) {
                    return {
                        name: it.name || '',
                        originName: it.origin_name || '',
                        slug: 'vsmov:' + (it.slug || ''),
                        rawSlug: it.slug || '',
                        year: it.year ? String(it.year) : '',
                        episodeCurrent: it.episode_current || 'Mới cập nhật',
                        lang: it.lang || 'Vietsub + TM',
                        quality: it.quality || '4K/FHD',
                        poster: it.thumb_url || it.poster_url || '',
                        verticalPoster: it.poster_url || it.thumb_url || '',
                        source: 'vsmov'
                    };
                });
            });
    }

    function hasVietnameseDubServer(servers) {
        if (!Array.isArray(servers)) return false;
        return servers.some(function (s) {
            var k = detectServerAudioKind(s && s.serverName);
            return k === 'thuyet-minh' || k === 'long-tieng';
        });
    }

    function fetchMovieDetail(slug) {
        if (!slug) return Promise.resolve(null);
        var rawSlug = String(slug);
        if (rawSlug.indexOf('hhkungfu:') === 0) {
            return fetchHHKungfuDetail(rawSlug);
        }
        if (rawSlug.indexOf('hhtm:') === 0) {
            return fetchHhtmDetail(rawSlug);
        }

        var cleanSlug = rawSlug.replace(/^(vsmov|nguonc):/i, '');
        var cacheKey = 'phim_detail:' + rawSlug;
        var cached = getCachedValue(cacheKey);
        if (cached) return Promise.resolve(cached);

        var phimApiPromise = fetchJsonWithRetry(API_BASE + '/phim/' + encodeURIComponent(cleanSlug), 10000, 1)
            .then(function (json) {
                if (!json || !json.movie) return null;
                var m = json.movie;
                var servers = Array.isArray(json.episodes) ? json.episodes : [];
                var cleanServers = [];

                for (var i = 0; i < servers.length; i++) {
                    var srv = servers[i];
                    var data = Array.isArray(srv.server_data) ? srv.server_data : [];
                    var eps = [];
                    for (var j = 0; j < data.length; j++) {
                        if (!data[j]) continue;
                        var epPlayUrl = '';
                        if (data[j].link_m3u8) {
                            epPlayUrl = data[j].link_m3u8;
                        } else if (data[j].link_embed && /^https?:\/\//i.test(data[j].link_embed) && !/streamc\.xyz\//i.test(data[j].link_embed)) {
                            epPlayUrl = 'embed://' + data[j].link_embed;
                        }
                        if (epPlayUrl) {
                            eps.push({
                                name: data[j].name || ('Tập ' + (j + 1)),
                                slug: data[j].slug || '',
                                url: epPlayUrl
                            });
                        }
                    }
                    if (eps.length > 0) {
                        cleanServers.push({
                            serverName: String(srv.server_name || ('Server ' + (i + 1))).replace(/\s+/g, ' ').trim(),
                            episodes: eps
                        });
                    }
                }

                return {
                    name: m.name || '',
                    originName: m.origin_name || '',
                    slug: m.slug || cleanSlug,
                    year: m.year ? String(m.year) : '',
                    quality: m.quality || 'FHD',
                    lang: m.lang || '',
                    episodeCurrent: m.episode_current || '',
                    description: stripHtml(m.content || ''),
                    poster: m.thumb_url || m.poster_url || '',
                    source: 'phimapi',
                    servers: cleanServers
                };
            })
            .catch(function () {
                return null;
            });

        var ophimDirectPromise = fetchOptionalJson(OPHIM_API_BASE + '/phim/' + encodeURIComponent(cleanSlug), 5500)
            .then(function (opJson) {
                return parseOphimMovieDetail(opJson, cleanSlug);
            });

        var vsmovDirectPromise = fetchOptionalJson(VSMOV_API_BASE + '/phim/' + encodeURIComponent(cleanSlug), 6000)
            .then(function (vsJson) {
                return parseVsmovMovieDetail(vsJson, cleanSlug);
            });

        return Promise.all([phimApiPromise, ophimDirectPromise, vsmovDirectPromise]).then(function (triple) {
            var primary = triple[0];
            var opDetail = triple[1];
            var vsDetail = triple[2];

            if (primary && opDetail && !isCompatibleCompanionCandidate(opDetail.name, opDetail.originName, opDetail.year, primary.name, primary.originName, primary.year)) {
                opDetail = null;
            }
            if (primary && vsDetail && !isCompatibleCompanionCandidate(vsDetail.name, vsDetail.originName, vsDetail.year, primary.name, primary.originName, primary.year)) {
                vsDetail = null;
            }

            if (!primary && opDetail) {
                primary = opDetail;
                opDetail = null;
            }
            if (!primary && vsDetail) {
                recordNetworkSuccess();
                setCachedValue(cacheKey, vsDetail);
                return vsDetail;
            }
            if (!primary) return null;

            var preMerged = mergeMultiSourceServers(primary.servers, [opDetail]);
            var vsFollowup = (!vsDetail && !hasVietnameseDubServer(preMerged) && primary.name)
                ? fetchVsmovBySlugOrTitle('', primary.name, primary.originName, primary.year)
                : Promise.resolve(vsDetail);

            return vsFollowup.then(function (resolvedVs) {
                var mergedServers = mergeMultiSourceServers(primary.servers, [opDetail, resolvedVs]);
                var ncDirectM3u8Followup = !hasVietnameseDubServer(mergedServers)
                    ? fetchOptionalJson(NGUONC_API_BASE + '/film/' + encodeURIComponent(cleanSlug), 4500)
                        .then(function (ncJson) { return parseNguonCMovieDetail(ncJson, cleanSlug); })
                    : Promise.resolve(null);

                return ncDirectM3u8Followup.then(function (resolvedNc) {
                    primary.servers = resolvedNc ? mergeMultiSourceServers(mergedServers, [resolvedNc]) : mergedServers;
                    if (hasVietnameseDubServer(primary.servers) && primary.lang && primary.lang.indexOf('Thuyết') === -1 && primary.lang.indexOf('Lồng') === -1) {
                        var hasTm = primary.servers.some(function (s) { return detectServerAudioKind(s.serverName) === 'thuyet-minh'; });
                        primary.lang = primary.lang + (hasTm ? ' + Thuyết Minh' : ' + Lồng Tiếng');
                    }
                    if (primary.servers.length > 0) {
                        setCachedValue(cacheKey, primary);
                    }
                    return primary;
                });
            });
        });
    }

    function is720pFriendlyServerName(name) {
        var s = String(name || '').toLowerCase();
        if (/\b4k\b/.test(s)) return false;
        return /(720p|\bhd\b|mượt|muot|wi-fi|wifi)/.test(s);
    }

    function matchesRequestedAudio(serverName, preferAudio) {
        var sName = String(serverName || '').toLowerCase();
        if (preferAudio === 'thuyet-minh') {
            return sName.indexOf('thuyết minh') !== -1 || sName.indexOf('thuyet minh') !== -1;
        }
        if (preferAudio === 'long-tieng') {
            return sName.indexOf('lồng tiếng') !== -1 || sName.indexOf('long tieng') !== -1;
        }
        if (preferAudio === 'vietsub') {
            return sName.indexOf('vietsub') !== -1;
        }
        return false;
    }

    function pickBestServerIndex(servers, preferAudio, preferQuality) {
        if (!servers || servers.length === 0) return 0;
        var qMode = preferQuality ||
            ((window.TVStorage && typeof window.TVStorage.getSettings === 'function' && window.TVStorage.getSettings())
                ? window.TVStorage.getSettings().videoQuality
                : 'auto') || 'auto';

        if (qMode === '720p') {
            if (preferAudio) {
                for (var q1 = 0; q1 < servers.length; q1++) {
                    if (matchesRequestedAudio(servers[q1].serverName, preferAudio) && is720pFriendlyServerName(servers[q1].serverName)) {
                        return q1;
                    }
                }
                for (var q2 = 0; q2 < servers.length; q2++) {
                    if (matchesRequestedAudio(servers[q2].serverName, preferAudio)) {
                        return q2;
                    }
                }
            }
            var defaultAudio = detectServerAudioKind(servers[0].serverName);
            for (var q3 = 0; q3 < servers.length; q3++) {
                if (detectServerAudioKind(servers[q3].serverName) === defaultAudio && is720pFriendlyServerName(servers[q3].serverName)) {
                    return q3;
                }
            }
            return 0;
        }

        if (!preferAudio) return 0;
        for (var i = 0; i < servers.length; i++) {
            if (matchesRequestedAudio(servers[i].serverName, preferAudio)) {
                return i;
            }
        }
        return 0;
    }

    function findEpisodeIndexByNumber(episodes, episodeNumber) {
        if (!episodes || episodes.length === 0 || !episodeNumber) return 0;
        for (var i = 0; i < episodes.length; i++) {
            var m = String(episodes[i].name || '').match(/0*(\d+)/);
            if (m && parseInt(m[1], 10) === episodeNumber) {
                return i;
            }
        }
        var fallback = episodeNumber - 1;
        if (fallback >= 0 && fallback < episodes.length) return fallback;
        return episodes.length - 1;
    }

    function importServerToLibrary(detail, serverIndex, targetEpisodeNumber) {
        if (!detail || !detail.servers || !detail.servers[serverIndex]) return null;
        var srv = detail.servers[serverIndex];
        var fullTitle = detail.name + ' (' + srv.serverName + ')';

        var existingList = window.TVStorage.getMovies();
        var existing = null;
        for (var i = 0; i < existingList.length; i++) {
            if (existingList[i].title.toLowerCase() === fullTitle.toLowerCase()) {
                existing = existingList[i];
                break;
            }
        }

        var mappedEpisodes = srv.episodes.map(function (ep, idx) {
            var prevId = (existing && existing.episodes && existing.episodes[idx])
                ? existing.episodes[idx].id
                : window.TVStorage.uid('ep');
            return {
                id: prevId,
                name: ep.name,
                url: ep.url
            };
        });

        var saved = window.TVStorage.saveMovie({
            id: existing ? existing.id : null,
            title: fullTitle,
            poster: detail.poster,
            category: [detail.quality, srv.serverName, detail.episodeCurrent].filter(Boolean).join(' • '),
            year: detail.year || '2025',
            description: detail.description || detail.originName,
            favorite: existing ? existing.favorite : true,
            episodes: mappedEpisodes
        });

        var epIdx = targetEpisodeNumber
            ? findEpisodeIndexByNumber(mappedEpisodes, targetEpisodeNumber)
            : ((detail.source === 'hhkungfu' || detail.source === 'hhtm') ? (mappedEpisodes.length - 1) : 0);

        return {
            movie: saved,
            episodeIndex: epIdx
        };
    }

    function openWithoutIframe(url, mode) {
        var clean = window.TVStorage.normalizeUrl(url);
        if (!clean) return false;

        if (mode === 'samsung-browser' || !mode) {
            try {
                if (window.tizen && window.tizen.application && window.tizen.ApplicationControl) {
                    var appCtrl = new window.tizen.ApplicationControl(
                        'http://tizen.org/appcontrol/operation/view',
                        clean,
                        null,
                        null,
                        null
                    );
                    window.tizen.application.launchAppControl(
                        appCtrl,
                        null,
                        function () { console.log('[TVResolver] Launched Samsung TV Browser'); },
                        function () {
                            window.location.assign(clean);
                        }
                    );
                    return true;
                }
            } catch (e) {}
        }

        if (mode === 'top-window' && window.tizen) {
            window.location.assign(clean);
            return true;
        }

        var win = window.open(clean, '_blank', 'noopener,noreferrer');
        if (!win) {
            window.location.assign(clean);
        }
        return true;
    }

    window.TVResolver = {
        LOCAL_PROXY_BASE: LOCAL_PROXY_BASE,
        parseQueryString: parseQueryString,
        clearCache: clearCache,
        getLastNetworkError: function () { return lastNetworkError; },
        isOffline: function () {
            return typeof window.navigator !== 'undefined' && window.navigator.onLine === false;
        },
        launchTizenBackgroundService: launchTizenBackgroundService,
        ensureProxyReady: ensureProxyReady,
        isProxyReady: function () { return proxyReady; },
        getActiveProxyBase: getActiveProxyBase,
        parseOphimMovieDetail: parseOphimMovieDetail,
        getProxiedPageUrl: getProxiedPageUrl,
        getRawRelayUrl: getRawRelayUrl,
        getHlsRelayUrl: getHlsRelayUrl,
        extractVsmovMasterM3u8: extractVsmovMasterM3u8,
        smartFetchText: smartFetchText,
        parseHHKungfuUrl: parseHHKungfuUrl,
        parseHHKungfuMovieHtml: parseHHKungfuMovieHtml,
        fetchHHKungfuFeed: fetchHHKungfuFeed,
        fetchHHKungfuDetail: fetchHHKungfuDetail,
        parseHhtmUrl: parseHhtmUrl,
        parseHhtmCatalogHtml: parseHhtmCatalogHtml,
        parseHhtmWatchHtml: parseHhtmWatchHtml,
        fetchHhtmFeed: fetchHhtmFeed,
        fetchHhtmDetail: fetchHhtmDetail,
        resolvePlayableTarget: resolvePlayableTarget,
        classifyOmniboxInput: classifyOmniboxInput,
        buildWebSearchRoute: buildWebSearchRoute,
        isWebSearchRoute: isWebSearchRoute,
        extractWebSearchQuery: extractWebSearchQuery,
        buildGoogleSearchUrl: buildGoogleSearchUrl,
        buildBingSearchUrl: buildBingSearchUrl,
        isGoogleSearchUrl: isGoogleSearchUrl,
        extractGoogleSearchQuery: extractGoogleSearchQuery,
        buildInSiteSearchUrl: buildInSiteSearchUrl,
        parseDuckDuckGoHtmlResults: parseDuckDuckGoHtmlResults,
        parseBingHtmlResults: parseBingHtmlResults,
        searchWebInternet: searchWebInternet,
        parseMovieIntent: parseMovieIntent,
        searchCatalog: searchCatalog,
        fetchPortalFeed: fetchPortalFeed,
        isLikelyEmbeddableIframeUrl: isLikelyEmbeddableIframeUrl,
        fetchMovieDetail: fetchMovieDetail,
        pickBestServerIndex: pickBestServerIndex,
        findEpisodeIndexByNumber: findEpisodeIndexByNumber,
        importServerToLibrary: importServerToLibrary,
        openWithoutIframe: openWithoutIframe
    };
})(window);
