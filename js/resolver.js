(function (window) {
    'use strict';

    var API_BASE = 'https://phimapi.com';

    function stripHtml(raw) {
        if (!raw) return '';
        return String(raw).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    }

    /**
     * Extracts movie title keyword, episode number, and audio preference
     * from either a movie website URL (e.g. https://www.vn2e.my/xem/phim-pho-son-hai-tap-21-thuyet-minh-4438)
     * or a plain text query (e.g. "Phó Sơn Hải tập 21 thuyết minh").
     */
    function parseMovieIntent(rawInput) {
        var text = String(rawInput || '').trim();
        if (!text) return null;

        var isUrl = /^https?:\/\//i.test(text) || /^[a-z0-9-]+\.[a-z]{2,}\//i.test(text);
        var working = text;
        var hostname = '';

        if (isUrl) {
            var normalized = /^https?:\/\//i.test(text) ? text : ('https://' + text);
            try {
                var u = new URL(normalized);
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
                // Pick the richest slug segment (usually last or second-to-last)
                working = parts[parts.length - 1];
                if (/^(tap|ep|episode|xem|watch)-?\d+$/i.test(working) && parts.length >= 2) {
                    working = parts[parts.length - 2] + '-' + working;
                }
            } catch (e) {
                return null;
            }
        }

        var slug = working
            .replace(/\.(html|htm|php|aspx|jsp)$/i, '')
            .toLowerCase();

        // Detect audio type
        var preferAudio = '';
        if (/thuyet[\s-]*minh|(?:^|-)tm\d*(?:-|$)/i.test(slug)) {
            preferAudio = 'thuyet-minh';
        } else if (/long[\s-]*tieng|(?:^|-)lt(?:-|$)/i.test(slug)) {
            preferAudio = 'long-tieng';
        } else if (/viet[\s-]*sub|(?:^|-)vs(?:-|$)/i.test(slug)) {
            preferAudio = 'vietsub';
        }

        // Detect episode number (e.g. tap-21, tap 21, ep-05)
        var episodeNumber = null;
        var epMatch = slug.match(/(?:^|[\s-])(?:tap|ep|episode)[\s-]*0*(\d{1,4})(?:$|[\s-])/i);
        if (epMatch) {
            episodeNumber = parseInt(epMatch[1], 10);
        }

        // Clean slug into pure movie title keyword
        var clean = slug;
        if (isUrl) {
            clean = clean
                .replace(/^(xem-phim|xem|phim-bo|phim-le|phim|movie|watch)-+/i, '')
                .replace(/-(tap|ep|episode)-\d+.*$/i, '')
                .replace(/-(thuyet-minh|vietsub|long-tieng|tm\d*|full-hd|fhd|hd|cam).*$/i, '')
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

    function searchCatalog(keyword, limit) {
        var q = String(keyword || '').trim();
        if (!q || q.length < 2) return Promise.resolve([]);
        var url = API_BASE + '/v1/api/tim-kiem?keyword=' + encodeURIComponent(q) + '&limit=' + (limit || 18);
        return fetch(url)
            .then(function (r) { return r.json(); })
            .then(function (json) {
                return normalizeCatalogList(json);
            })
            .catch(function () {
                return [];
            });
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
                verticalPoster: poster || thumb
            };
        });
    }

    function fetchPortalFeed(category, page) {
        var pg = page && page > 0 ? page : 1;
        var cat = category || 'phim-moi';
        var endpoint;
        if (cat === 'phim-moi') {
            endpoint = API_BASE + '/danh-sach/phim-moi-cap-nhat?page=' + pg;
        } else {
            endpoint = API_BASE + '/v1/api/danh-sach/' + encodeURIComponent(cat) + '?page=' + pg + '&limit=18';
        }
        return fetch(endpoint)
            .then(function (r) { return r.json(); })
            .then(function (json) {
                return normalizeCatalogList(json);
            })
            .catch(function () {
                return [];
            });
    }

    function isLikelyEmbeddableIframeUrl(url) {
        if (!url) return false;
        return /(\/embed\/|\/videoembed\/|player\.vimeo\.com|youtube\.com\/embed|dailymotion\.com\/embed)/i.test(url);
    }

    function fetchMovieDetail(slug) {
        if (!slug) return Promise.resolve(null);
        return fetch(API_BASE + '/phim/' + encodeURIComponent(slug))
            .then(function (r) { return r.json(); })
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
                        if (data[j] && data[j].link_m3u8) {
                            eps.push({
                                name: data[j].name || ('Tập ' + (j + 1)),
                                slug: data[j].slug || '',
                                url: data[j].link_m3u8
                            });
                        }
                    }
                    if (eps.length > 0) {
                        cleanServers.push({
                            serverName: srv.server_name || ('Server ' + (i + 1)),
                            episodes: eps
                        });
                    }
                }

                return {
                    name: m.name || '',
                    originName: m.origin_name || '',
                    slug: m.slug || slug,
                    year: m.year ? String(m.year) : '',
                    quality: m.quality || 'FHD',
                    lang: m.lang || '',
                    episodeCurrent: m.episode_current || '',
                    description: stripHtml(m.content || ''),
                    poster: m.thumb_url || m.poster_url || '',
                    servers: cleanServers
                };
            })
            .catch(function () {
                return null;
            });
    }

    function pickBestServerIndex(servers, preferAudio) {
        if (!servers || servers.length === 0) return 0;
        if (!preferAudio) return 0;
        for (var i = 0; i < servers.length; i++) {
            var sName = servers[i].serverName.toLowerCase();
            if (preferAudio === 'thuyet-minh' && (sName.indexOf('thuyết minh') !== -1 || sName.indexOf('thuyet minh') !== -1)) {
                return i;
            }
            if (preferAudio === 'long-tieng' && (sName.indexOf('lồng tiếng') !== -1 || sName.indexOf('long tieng') !== -1)) {
                return i;
            }
            if (preferAudio === 'vietsub' && sName.indexOf('vietsub') !== -1) {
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
        return 0;
    }

    /**
     * Imports a resolved movie server into TVStorage (updating existing if already imported)
     * and returns { movie, episodeIndex }.
     */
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

        var epIdx = findEpisodeIndexByNumber(mappedEpisodes, targetEpisodeNumber);
        return {
            movie: saved,
            episodeIndex: epIdx
        };
    }

    /**
     * Opens an external website WITHOUT using an <iframe>, completely avoiding
     * X-Frame-Options: DENY / CSP frame-ancestors ("từ chối kết nối").
     */
    function openWithoutIframe(url, mode) {
        var clean = window.TVStorage.normalizeUrl(url);
        if (!clean) return false;

        // 1. Try Samsung Tizen Built-in Internet Browser via ApplicationControl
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
                            // Fallback to top-level navigation if browser appId differs
                            window.location.assign(clean);
                        }
                    );
                    return true;
                }
            } catch (e) {}
        }

        // 2. Top-level navigation on Tizen TV WebRuntime (window.top === window.self, no X-Frame-Options!)
        if (mode === 'top-window' && window.tizen) {
            window.location.assign(clean);
            return true;
        }

        // 3. Desktop browser / Tizen Web Simulator: open real browser tab
        var win = window.open(clean, '_blank', 'noopener,noreferrer');
        if (!win) {
            window.location.assign(clean);
        }
        return true;
    }

    window.TVResolver = {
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
