(function (window) {
    'use strict';

    var SPEEDS = [1.0, 1.25, 1.5, 2.0];
    var TV_USER_AGENT = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) 108.0.5359.1/8.0 TV Safari/537.36';
    var ENGINE_MODES = ['auto', 'avplay', 'web'];
    var ENGINE_LABELS = {
        auto: 'Giải mã: Auto',
        avplay: 'Giải mã: AVPlay TV',
        web: 'Giải mã: Web HLS'
    };
    var QUALITY_MODES = ['auto', '720p', '1080p'];
    var QUALITY_LABELS = {
        '720p': 'Chất lượng: 720p (Wi-Fi yếu)',
        '1080p': 'Chất lượng: 1080p',
        'auto': 'Chất lượng: Auto'
    };

    var videoEl = null;
    var embedEl = null;
    var overlayEl = null;
    var osdEl = null;
    var spinnerEl = null;
    var errorBoxEl = null;
    var hudEl = null;
    var autoNextCardEl = null;
    var drawerEl = null;

    var hlsInstance = null;
    var activeMode = 'web'; // 'web' | 'avplay' | 'embed'
    var playbackToken = 0;
    var avCurrentSec = 0;
    var avDurationSec = 0;
    var avPaused = false;
    var embedCurrentSec = 0;
    var embedDurationSec = 0;
    var embedPaused = false;

    var isOpen = false;
    var isDrawerOpen = false;
    var osdTimer = null;
    var hudTimer = null;
    var saveInterval = null;
    var autoNextTimer = null;
    var autoNextRemaining = 0;
    var speedIndex = 0;
    var avSuspendedByHide = false;
    var avBufferWatchdogTimer = null;
    var avStallRecoveryAttempts = 0;
    var AVPLAY_BUFFER_STALL_TIMEOUT_MS = 20000;
    var lastRenderedTimelineSec = -1;
    var lastSavedProgressSec = -1;

    // Debounced fast-seek state (prevents flooding AVPlay / HLS decoder on remote key hold)
    var seekDebounceTimer = null;
    var pendingSeekTargetSec = null;
    var pendingSeekAccumSec = 0;
    var lastSeekCommitTs = 0;

    // Current session context
    var session = {
        movie: null,
        episodes: [],
        episodeIndex: 0,
        directTitle: '',
        directUrl: '',
        resolvedTarget: null,
        resumeTargetSec: 0,
        hasAppliedResume: false
    };

    function setTvScreenSaver(preventSleep) {
        try {
            if (window.webapis && window.webapis.appcommon && window.webapis.appcommon.AppCommonScreenSaverState) {
                var stateVal = preventSleep
                    ? window.webapis.appcommon.AppCommonScreenSaverState.SCREEN_SAVER_OFF
                    : window.webapis.appcommon.AppCommonScreenSaverState.SCREEN_SAVER_ON;
                window.webapis.appcommon.setScreenSaver(stateVal, function () {}, function () {});
            }
        } catch (e) {}
    }

    function syncAvPlayDisplayRect() {
        if (activeMode !== 'avplay' || !canUseAvPlay()) return;
        try {
            var w = window.innerWidth || 1920;
            var h = window.innerHeight || 1080;
            window.webapis.avplay.setDisplayRect(0, 0, w, h);
        } catch (e) {}
    }

    function clearPendingSeek() {
        if (seekDebounceTimer) {
            clearTimeout(seekDebounceTimer);
            seekDebounceTimer = null;
        }
        pendingSeekTargetSec = null;
        pendingSeekAccumSec = 0;
    }

    function canUseAvPlay() {
        return !!(window.webapis && window.webapis.avplay && window.self === window.top);
    }

    function getEnginePref() {
        var s = window.TVStorage.getSettings();
        return ENGINE_LABELS[s.playerEngine] ? s.playerEngine : 'auto';
    }

    function getQualityPref() {
        var s = window.TVStorage.getSettings();
        return QUALITY_LABELS[s.videoQuality] ? s.videoQuality : 'auto';
    }

    function pickMaxHlsCapLevel(levels, qualityPref) {
        if (!Array.isArray(levels) || levels.length <= 1 || qualityPref === 'auto') {
            return -1;
        }
        var maxHeight = qualityPref === '720p' ? 720 : 1080;
        var maxBitrate = qualityPref === '720p' ? 2600000 : 5500000;
        var bestIdx = -1;
        var bestScore = -1;
        var lowestIdx = 0;
        var lowestScore = Infinity;

        for (var i = 0; i < levels.length; i++) {
            var lv = levels[i] || {};
            var h = lv.height || 0;
            var br = lv.bitrate || 0;
            var score = h > 0 ? (h * 10000000 + br) : br;
            if (score > 0 && score < lowestScore) {
                lowestScore = score;
                lowestIdx = i;
            }
            var fits = h > 0 ? (h <= maxHeight) : (br > 0 && br <= maxBitrate);
            if (fits && score > bestScore) {
                bestScore = score;
                bestIdx = i;
            }
        }
        return bestIdx !== -1 ? bestIdx : lowestIdx;
    }

    function formatTime(sec) {
        if (!sec || !isFinite(sec) || sec < 0) return '00:00';
        var total = Math.floor(sec);
        var hrs = Math.floor(total / 3600);
        var mins = Math.floor((total % 3600) / 60);
        var secs = total % 60;
        var mm = mins < 10 ? '0' + mins : String(mins);
        var ss = secs < 10 ? '0' + secs : String(secs);
        if (hrs > 0) {
            return hrs + ':' + mm + ':' + ss;
        }
        return mm + ':' + ss;
    }

    function isHlsUrl(url) {
        if (!url) return false;
        return /\.m3u8(\?|#|$)/i.test(url) || /format=m3u8/i.test(url);
    }

    function getCurrentTimeSec() {
        if (pendingSeekTargetSec !== null) return pendingSeekTargetSec;
        if (activeMode === 'avplay') return avCurrentSec || 0;
        if (activeMode === 'embed') return embedCurrentSec || 0;
        return (videoEl && videoEl.currentTime) ? videoEl.currentTime : 0;
    }

    function getDurationSec() {
        if (activeMode === 'avplay') return avDurationSec || 0;
        if (activeMode === 'embed') return embedDurationSec || 0;
        return (videoEl && isFinite(videoEl.duration)) ? videoEl.duration : 0;
    }

    function isCurrentlyPaused() {
        if (activeMode === 'embed') {
            return embedPaused;
        }
        if (activeMode === 'avplay') {
            if (canUseAvPlay()) {
                try {
                    var st = window.webapis.avplay.getState();
                    if (st === 'PAUSED') return true;
                    if (st === 'PLAYING') return false;
                } catch (e) {}
            }
            return avPaused;
        }
        return videoEl ? videoEl.paused : true;
    }

    function destroyHls() {
        if (hlsInstance) {
            try {
                hlsInstance.destroy();
            } catch (e) {}
            hlsInstance = null;
        }
    }

    function ensureAvPlayObject() {
        var existing = document.getElementById('av-player-obj');
        if (existing) return existing;
        var obj = document.createElement('object');
        obj.id = 'av-player-obj';
        obj.setAttribute('type', 'application/avplayer');
        overlayEl.insertBefore(obj, videoEl);
        return obj;
    }

    function stopAndRemoveAvPlay() {
        clearAvBufferWatchdog();
        if (canUseAvPlay() && document.getElementById('av-player-obj')) {
            try {
                var st = window.webapis.avplay.getState();
                if (st === 'PLAYING' || st === 'PAUSED' || st === 'READY') {
                    window.webapis.avplay.stop();
                }
                if (st && st !== 'NONE') {
                    window.webapis.avplay.close();
                }
            } catch (e) {}
        }
        var obj = document.getElementById('av-player-obj');
        if (obj && obj.parentNode) {
            obj.parentNode.removeChild(obj);
        }
        document.documentElement.classList.remove('avplay-active');
        avCurrentSec = 0;
        avDurationSec = 0;
        avPaused = false;
    }

    function stopWebVideo() {
        destroyHls();
        if (videoEl) {
            try {
                videoEl.pause();
                videoEl.removeAttribute('src');
                videoEl.load();
            } catch (e) {}
        }
    }

    function stopEmbedVideo() {
        if (embedEl) {
            embedEl.classList.add('is-hidden');
            try { embedEl.src = 'about:blank'; } catch (e) {}
        }
        embedCurrentSec = 0;
        embedDurationSec = 0;
        embedPaused = false;
    }

    function sendEmbedCommand(cmd, value) {
        if (!embedEl || !embedEl.contentWindow) return;
        try {
            embedEl.contentWindow.postMessage({
                type: 'tv-embed-cmd',
                cmd: cmd,
                value: value
            }, '*');
        } catch (e) {}
    }

    function startEmbedEngine(embedUrl, token) {
        stopAndRemoveAvPlay();
        stopWebVideo();
        stopEmbedVideo();
        activeMode = 'embed';
        videoEl.style.display = 'none';
        if (embedEl) {
            embedEl.classList.remove('is-hidden');
            embedEl.src = embedUrl;
        }
        embedPaused = false;
        syncControlsUI();
        setTimeout(function () {
            if (playbackToken === token && activeMode === 'embed') {
                spinnerEl.classList.add('is-hidden');
                var qPref = getQualityPref();
                if (qPref === '720p') {
                    sendEmbedCommand('setQuality', 720);
                } else if (qPref === '1080p') {
                    sendEmbedCommand('setQuality', 1080);
                }
            }
        }, 1800);
    }

    function showHud(text) {
        if (!hudEl) return;
        hudEl.textContent = text;
        hudEl.classList.remove('is-hidden');
        clearTimeout(hudTimer);
        hudTimer = setTimeout(function () {
            hudEl.classList.add('is-hidden');
        }, 1300);
    }

    function showOsd(keepAlive) {
        if (!osdEl) return;
        var wasHidden = osdEl.classList.contains('osd-hidden');
        osdEl.classList.remove('osd-hidden');
        if (wasHidden) {
            lastRenderedTimelineSec = -1;
            updateTimelineUI();
        }
        clearTimeout(osdTimer);
        if (!keepAlive && !isCurrentlyPaused() && !isDrawerOpen) {
            var hideDelay = activeMode === 'embed' ? 2800 : 4500;
            osdTimer = setTimeout(function () {
                if (!isCurrentlyPaused() && !isDrawerOpen && autoNextCardEl.classList.contains('is-hidden')) {
                    osdEl.classList.add('osd-hidden');
                }
            }, hideDelay);
        }
    }

    function hideOsd() {
        if (!osdEl) return;
        clearTimeout(osdTimer);
        osdEl.classList.add('osd-hidden');
    }

    function isOsdVisible() {
        return osdEl && !osdEl.classList.contains('osd-hidden');
    }

    function cancelAutoNext() {
        if (autoNextTimer) {
            clearInterval(autoNextTimer);
            autoNextTimer = null;
        }
        if (autoNextCardEl && !autoNextCardEl.classList.contains('is-hidden')) {
            autoNextCardEl.classList.add('is-hidden');
            if (window.TVRemote && window.TVRemote.hasScope('autonext')) {
                window.TVRemote.popScope('autonext');
            }
        }
    }

    function getCurrentEpisodeObj() {
        if (session.episodes && session.episodes[session.episodeIndex]) {
            return session.episodes[session.episodeIndex];
        }
        return {
            id: 'direct_ep',
            name: 'Luồng trực tiếp',
            url: session.directUrl
        };
    }

    function persistCurrentPosition(silent) {
        if (!isOpen) return;
        var ep = getCurrentEpisodeObj();
        if (!ep || !ep.url) return;
        var cur = getCurrentTimeSec();
        var dur = getDurationSec();
        if (cur < 2 && dur === 0) return;
        lastSavedProgressSec = Math.floor(cur || 0);

        window.TVStorage.updatePlaybackProgress({
            movieId: session.movie ? session.movie.id : 'direct_stream',
            movieTitle: session.movie ? session.movie.title : (session.directTitle || 'Video Trực Tuyến'),
            poster: session.movie ? session.movie.poster : '',
            backdropColor: session.movie ? session.movie.backdropColor : '#E11D48',
            episodeId: ep.id,
            episodeName: ep.name,
            episodeIndex: session.episodeIndex,
            videoUrl: ep.url,
            position: cur,
            duration: dur > 0 ? dur : 0
        }, silent !== false);
    }

    function syncControlsUI() {
        if (!videoEl) return;
        var settings = window.TVStorage.getSettings();
        var ep = getCurrentEpisodeObj();
        var pref = getEnginePref();
        var qPref = getQualityPref();
        var activeStreamUrl = (session.resolvedTarget && session.resolvedTarget.url) || ep.url;

        document.getElementById('player-movie-title').textContent =
            session.movie ? session.movie.title : (session.directTitle || 'Trình phát Video');
        document.getElementById('player-episode-badge').textContent = ep.name || ('Tập ' + (session.episodeIndex + 1));

        var modeTag = activeMode === 'avplay'
            ? 'Samsung AVPlay'
            : (activeMode === 'embed' ? 'Embed Player' : (isHlsUrl(activeStreamUrl) ? 'Web HLS' : 'HTML5 Video'));
        if (qPref === '720p' || (session.resolvedTarget && session.resolvedTarget.qualityTag === '720p')) {
            modeTag += ' • 720p Mượt';
        } else if (qPref === '1080p') {
            modeTag += ' • 1080p';
        } else if (activeMode === 'embed') {
            modeTag = 'Embed 1080P/4K';
        }
        document.getElementById('player-stream-badge').textContent = modeTag;

        var qualityBtn = document.getElementById('btn-player-quality');
        var qualityBtnLabel = document.getElementById('player-quality-label');
        if (qualityBtnLabel) {
            qualityBtnLabel.textContent = QUALITY_LABELS[qPref];
        }
        if (qualityBtn) {
            qualityBtn.classList.toggle('is-wifi-saver', qPref === '720p');
        }

        var engineBtnLabel = document.getElementById('player-engine-label');
        if (engineBtnLabel) {
            engineBtnLabel.textContent = activeMode === 'embed' ? 'Mở kèm Chuột ảo TV' : ENGINE_LABELS[pref];
        }

        document.getElementById('player-autonext-label').textContent =
            'Auto Next: ' + (settings.autoNext ? 'BẬT' : 'TẮT');
        document.getElementById('player-speed-label').textContent =
            SPEEDS[speedIndex].toFixed(2).replace(/\.00$/, '.0').replace(/0$/, '') + 'x';
        document.getElementById('player-fit-label').textContent =
            settings.videoFit === 'cover' ? 'Đầy màn hình' : 'Vừa màn hình';

        videoEl.classList.toggle('fit-cover', settings.videoFit === 'cover');
        if (activeMode === 'avplay' && canUseAvPlay()) {
            try {
                var avSt = window.webapis.avplay.getState();
                if (avSt && avSt !== 'NONE') {
                    window.webapis.avplay.setDisplayMethod(
                        settings.videoFit === 'cover'
                            ? 'PLAYER_DISPLAY_MODE_FULL_SCREEN'
                            : 'PLAYER_DISPLAY_MODE_LETTER_BOX'
                    );
                }
            } catch (e) {}
        }

        var step = settings.seekStep || 10;
        document.getElementById('player-rw-label').textContent = '-' + step + 's';
        document.getElementById('player-ff-label').textContent = '+' + step + 's';

        var playLabel = document.getElementById('player-play-label');
        var playIcon = document.getElementById('player-play-icon');
        if (isCurrentlyPaused()) {
            playLabel.textContent = 'Phát';
            if (window.TVIcons) playIcon.innerHTML = window.TVIcons.get('play');
        } else {
            playLabel.textContent = 'Tạm dừng';
            if (window.TVIcons) playIcon.innerHTML = window.TVIcons.get('pause');
        }

        var hasPrev = session.episodes.length > 1 && session.episodeIndex > 0;
        var hasNext = session.episodes.length > 1 && session.episodeIndex < session.episodes.length - 1;
        var prevBtn = document.getElementById('btn-player-prev-ep');
        var nextBtn = document.getElementById('btn-player-next-ep');
        prevBtn.style.opacity = hasPrev ? '1' : '0.42';
        nextBtn.style.opacity = hasNext ? '1' : '0.42';
        prevBtn.classList.toggle('is-muted-action', !hasPrev);
        nextBtn.classList.toggle('is-muted-action', !hasNext);

        var epListBtn = document.getElementById('btn-player-episodes');
        document.getElementById('player-ep-count-label').textContent =
            session.episodes.length > 0
                ? ('Chọn tập (' + (session.episodeIndex + 1) + '/' + session.episodes.length + ')')
                : 'Chọn tập';
        epListBtn.style.display = session.episodes.length > 0 ? 'inline-flex' : 'none';

        var volPct = videoEl.muted ? 0 : Math.round(videoEl.volume * 100);
        if (canUseAvPlay() && window.tizen && window.tizen.tvaudiocontrol) {
            try {
                volPct = window.tizen.tvaudiocontrol.isMute() ? 0 : window.tizen.tvaudiocontrol.getVolume();
            } catch (e) {}
        }
        document.getElementById('player-vol-label').textContent = volPct === 0 ? 'Tắt tiếng' : (volPct + '%');
        var volIcon = document.getElementById('player-vol-icon');
        if (window.TVIcons) {
            volIcon.innerHTML = window.TVIcons.get(volPct === 0 ? 'volMute' : 'volume');
        }
    }

    function updateTimelineUI(previewSec) {
        var isPreview = typeof previewSec === 'number';
        if (!isPreview && !isOsdVisible()) return;

        var cur = isPreview ? previewSec : getCurrentTimeSec();
        var wholeSec = Math.floor(cur || 0);
        if (!isPreview && wholeSec === lastRenderedTimelineSec) return;
        lastRenderedTimelineSec = wholeSec;

        var dur = getDurationSec();
        var curStr = formatTime(cur);
        var totStr = dur > 0 ? formatTime(dur) : '--:--';
        document.getElementById('player-time-current').textContent = curStr;
        document.getElementById('player-time-total').textContent = totStr;

        var pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
        document.getElementById('player-progress-bar').style.width = pct + '%';

        var scrubberEl = document.getElementById('player-scrubber');
        if (scrubberEl) {
            scrubberEl.setAttribute('aria-valuemin', '0');
            scrubberEl.setAttribute('aria-valuemax', String(Math.floor(dur || 0)));
            scrubberEl.setAttribute('aria-valuenow', String(Math.floor(cur || 0)));
            scrubberEl.setAttribute('aria-valuetext', curStr + ' / ' + totStr);
        }

        if (activeMode === 'web' && videoEl && videoEl.buffered && videoEl.buffered.length > 0 && dur > 0) {
            var bufEnd = videoEl.buffered.end(videoEl.buffered.length - 1);
            var bufPct = Math.min(100, (bufEnd / dur) * 100);
            document.getElementById('player-buffered-bar').style.width = bufPct + '%';
        }
    }

    function clearAvBufferWatchdog() {
        if (avBufferWatchdogTimer) {
            clearTimeout(avBufferWatchdogTimer);
            avBufferWatchdogTimer = null;
        }
    }

    function armAvBufferWatchdog(url, token, allowFallbackToWeb) {
        clearAvBufferWatchdog();
        avBufferWatchdogTimer = setTimeout(function () {
            avBufferWatchdogTimer = null;
            if (playbackToken !== token || activeMode !== 'avplay') return;

            var state = '';
            try { state = window.webapis.avplay.getState(); } catch (e) {}
            if (state === 'PAUSED' || avPaused) return;
            if (state && state !== 'PLAYING' && state !== 'READY') return;

            console.warn('[TVPlayer] AVPlay buffering watchdog expired after ' + AVPLAY_BUFFER_STALL_TIMEOUT_MS + 'ms');
            if (avStallRecoveryAttempts < 1) {
                avStallRecoveryAttempts++;
                var resumeAt = avCurrentSec > 1 ? avCurrentSec : (session.resumeTargetSec || 0);
                if (resumeAt > 1) {
                    session.resumeTargetSec = resumeAt;
                    session.hasAppliedResume = false;
                }
                showHud('Nguồn phim bị nghẽn, đang kết nối lại...');
                startAvPlayEngine(url, token, allowFallbackToWeb);
                return;
            }

            if (avCurrentSec > 1) {
                session.resumeTargetSec = avCurrentSec;
                session.hasAppliedResume = false;
            }
            stopAndRemoveAvPlay();
            spinnerEl.classList.add('is-hidden');
            showStreamError('Nguồn phim/CDN vẫn không phản hồi sau khi ứng dụng đã tự kết nối lại. Hãy thử tải lại hoặc đổi Server phim.');
        }, AVPLAY_BUFFER_STALL_TIMEOUT_MS);
    }

    function startAvPlayEngine(url, token, allowFallbackToWeb) {
        stopWebVideo();
        stopEmbedVideo();
        stopAndRemoveAvPlay();
        activeMode = 'avplay';
        ensureAvPlayObject();
        videoEl.style.display = 'none';

        try {
            window.webapis.avplay.open(url);
            syncAvPlayDisplayRect();
            var fit = window.TVStorage.getSettings().videoFit;
            window.webapis.avplay.setDisplayMethod(
                fit === 'cover' ? 'PLAYER_DISPLAY_MODE_FULL_SCREEN' : 'PLAYER_DISPLAY_MODE_LETTER_BOX'
            );
            syncControlsUI();

            try {
                window.webapis.avplay.setStreamingProperty('USER_AGENT', TV_USER_AGENT);
            } catch (e) {}

            var qPref = getQualityPref();
            if (qPref === '720p') {
                try {
                    window.webapis.avplay.setStreamingProperty('ADAPTIVE_INFO', 'BITRATES=0~2500000|STARTBITRATE=LOWEST');
                } catch (e) {}
                try {
                    window.webapis.avplay.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', 12);
                    window.webapis.avplay.setBufferingParam('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND', 10);
                } catch (e) {}
            } else if (qPref === '1080p') {
                try {
                    window.webapis.avplay.setStreamingProperty('ADAPTIVE_INFO', 'BITRATES=0~5200000|STARTBITRATE=AVERAGE');
                } catch (e) {}
                try {
                    window.webapis.avplay.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', 10);
                    window.webapis.avplay.setBufferingParam('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND', 8);
                } catch (e) {}
            } else {
                try {
                    window.webapis.avplay.setStreamingProperty('ADAPTIVE_INFO', 'STARTBITRATE=LOWEST');
                } catch (e) {}
                try {
                    window.webapis.avplay.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', 10);
                    window.webapis.avplay.setBufferingParam('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND', 8);
                } catch (e) {}
            }

            window.webapis.avplay.setListener({
                onbufferingstart: function () {
                    if (playbackToken !== token) return;
                    spinnerEl.classList.remove('is-hidden');
                    armAvBufferWatchdog(url, token, allowFallbackToWeb);
                },
                onbufferingprogress: function () {},
                onbufferingcomplete: function () {
                    if (playbackToken !== token) return;
                    clearAvBufferWatchdog();
                    spinnerEl.classList.add('is-hidden');
                    document.documentElement.classList.add('avplay-active');
                },
                oncurrentplaytime: function (currentTimeMs) {
                    if (playbackToken !== token || activeMode !== 'avplay') return;
                    var nextAvCurrentSec = (currentTimeMs || 0) / 1000;
                    if (nextAvCurrentSec > avCurrentSec + 0.1) {
                        clearAvBufferWatchdog();
                    }
                    if (!document.documentElement.classList.contains('avplay-active')) {
                        document.documentElement.classList.add('avplay-active');
                    }
                    if (!spinnerEl.classList.contains('is-hidden')) {
                        spinnerEl.classList.add('is-hidden');
                    }
                    avCurrentSec = nextAvCurrentSec;
                    if (avDurationSec <= 0) {
                        try {
                            var dMs = window.webapis.avplay.getDuration();
                            if (dMs > 0) avDurationSec = dMs / 1000;
                        } catch (e) {}
                    }
                    updateTimelineUI();
                },
                onstreamcompleted: function () {
                    if (playbackToken !== token || activeMode !== 'avplay') return;
                    handleVideoEnded();
                },
                onerror: function (errType) {
                    if (playbackToken !== token || activeMode !== 'avplay') return;
                    clearAvBufferWatchdog();
                    console.error('[TVPlayer] AVPlay error:', errType);
                    if (allowFallbackToWeb) {
                        showHud('Đang chuyển sang bộ giải mã Web HLS...');
                        startWebEngine(url, token, false);
                    } else {
                        spinnerEl.classList.add('is-hidden');
                        showStreamError('Bộ giải mã phần cứng AVPlay báo lỗi (' + errType + '). Hãy bấm "Thử tải lại" hoặc đổi Server phim khác.');
                    }
                }
            });

            window.webapis.avplay.prepareAsync(function () {
                if (playbackToken !== token || activeMode !== 'avplay') return;
                try {
                    var durMs = window.webapis.avplay.getDuration();
                    if (durMs > 0) avDurationSec = durMs / 1000;
                    document.documentElement.classList.add('avplay-active');
                    spinnerEl.classList.add('is-hidden');
                    hideStreamError();

                    if (!session.hasAppliedResume && session.resumeTargetSec > 1) {
                        session.hasAppliedResume = true;
                        if (avDurationSec <= 0 || session.resumeTargetSec < avDurationSec - 4) {
                            window.webapis.avplay.seekTo(Math.floor(session.resumeTargetSec * 1000));
                            avCurrentSec = session.resumeTargetSec;
                            showHud('Tiếp tục từ ' + formatTime(session.resumeTargetSec));
                        }
                    }

                    window.webapis.avplay.play();
                    avPaused = false;
                    setTvScreenSaver(true);
                    syncControlsUI();
                    showOsd();
                } catch (playErr) {
                    if (allowFallbackToWeb) {
                        startWebEngine(url, token, false);
                    } else {
                        spinnerEl.classList.add('is-hidden');
                        showStreamError('Không thể bắt đầu phát qua AVPlay: ' + playErr.message);
                    }
                }
            }, function (prepErr) {
                if (playbackToken !== token || activeMode !== 'avplay') return;
                console.error('[TVPlayer] AVPlay prepareAsync error:', prepErr);
                if (allowFallbackToWeb) {
                    startWebEngine(url, token, false);
                } else {
                    spinnerEl.classList.add('is-hidden');
                    showStreamError('Không thể nạp luồng video vào AVPlay. Hãy thử đổi sang Giải mã Web HLS.');
                }
            });
        } catch (err) {
            if (allowFallbackToWeb) {
                startWebEngine(url, token, false);
            } else {
                spinnerEl.classList.add('is-hidden');
                showStreamError('Thiết bị không hỗ trợ khởi tạo AVPlay cho luồng này.');
            }
        }
    }

    function startWebEngine(url, token, allowFallbackToAvPlay) {
        stopAndRemoveAvPlay();
        stopEmbedVideo();
        stopWebVideo();
        activeMode = 'web';
        videoEl.style.display = 'block';

        var settings = window.TVStorage.getSettings();
        videoEl.volume = Math.max(0, Math.min(1, (settings.volume || 85) / 100));
        videoEl.playbackRate = SPEEDS[speedIndex];

        syncControlsUI();

        var mediaRecoveryAttempts = 0;
        var networkRecoveryAttempts = 0;
        var triedNativeM3u8 = false;

        if (isHlsUrl(url) && window.Hls && window.Hls.isSupported()) {
            var qPref = getQualityPref();
            // CRITICAL ON SAMSUNG TIZEN WRT: enableWorker MUST be false (file:// origin blocks blob: workers!)
            var hlsConfig = {
                enableWorker: false,
                lowLatencyMode: false,
                capLevelToPlayerSize: true,
                backBufferLength: 10,
                maxBufferLength: qPref === '720p' ? 45 : 24,
                maxMaxBufferLength: qPref === '720p' ? 90 : 45,
                maxBufferSize: qPref === '720p' ? (24 * 1000 * 1000) : (32 * 1000 * 1000),
                maxBufferHole: 0.5,
                nudgeOffset: 0.2,
                nudgeMaxRetry: 5,
                abrEwmaDefaultEstimate: qPref === '720p' ? 1400000 : 2500000,
                abrBandWidthFactor: qPref === '720p' ? 0.75 : 0.85,
                fragLoadingTimeOut: qPref === '720p' ? 28000 : 20000,
                fragLoadingMaxRetry: qPref === '720p' ? 6 : 4,
                manifestLoadingMaxRetry: 4
            };
            if (qPref === '720p') {
                hlsConfig.startLevel = 0;
            }
            hlsInstance = new window.Hls(hlsConfig);
            hlsInstance.loadSource(url);
            hlsInstance.attachMedia(videoEl);

            hlsInstance.on(window.Hls.Events.MANIFEST_PARSED, function () {
                if (playbackToken !== token) return;
                if (hlsInstance && Array.isArray(hlsInstance.levels) && qPref !== 'auto') {
                    var capLevel = pickMaxHlsCapLevel(hlsInstance.levels, qPref);
                    if (capLevel >= 0) {
                        hlsInstance.autoLevelCapping = capLevel;
                        if (typeof hlsInstance.currentLevel === 'number' && hlsInstance.currentLevel > capLevel) {
                            hlsInstance.nextLevel = capLevel;
                        }
                    }
                }
                var playPromise = videoEl.play();
                if (playPromise && playPromise.catch) {
                    playPromise.catch(function () { syncControlsUI(); });
                }
            });

            hlsInstance.on(window.Hls.Events.ERROR, function (ev, data) {
                if (playbackToken !== token || !data || !data.fatal) return;
                console.warn('[TVPlayer] HLS fatal error:', data.type, data.details);

                if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveryAttempts < 1) {
                    mediaRecoveryAttempts++;
                    hlsInstance.recoverMediaError();
                    return;
                }

                if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR && networkRecoveryAttempts < 1) {
                    networkRecoveryAttempts++;
                    hlsInstance.startLoad();
                    return;
                }

                // Fallback 1: On Samsung TV, switch automatically to hardware AVPlay decoder!
                if (allowFallbackToAvPlay && canUseAvPlay()) {
                    showHud('Chuyển sang giải mã phần cứng Samsung AVPlay...');
                    startAvPlayEngine(url, token, false);
                    return;
                }

                // Fallback 2: Try Tizen WebKit/Chromium native <video src="...m3u8">
                if (!triedNativeM3u8) {
                    triedNativeM3u8 = true;
                    destroyHls();
                    videoEl.src = url;
                    videoEl.load();
                    var np = videoEl.play();
                    if (np && np.catch) np.catch(function () {});
                    return;
                }

                spinnerEl.classList.add('is-hidden');
                showStreamError('Lỗi giải mã luồng HLS (' + (data.details || data.type) + '). Bạn có thể bấm "Đổi sang Giải mã AVPlay TV" hoặc thử Server khác.');
            });
        } else {
            videoEl.src = url;
            videoEl.load();
            var p = videoEl.play();
            if (p && p.catch) {
                p.catch(function () {
                    spinnerEl.classList.add('is-hidden');
                    syncControlsUI();
                });
            }
        }
    }

    function loadCurrentEpisode(overrideStartSec) {
        playbackToken++;
        clearAvBufferWatchdog();
        avStallRecoveryAttempts = 0;
        var token = playbackToken;

        cancelAutoNext();
        clearPendingSeek();
        lastRenderedTimelineSec = -1;
        lastSavedProgressSec = -1;
        hideStreamError();
        spinnerEl.classList.remove('is-hidden');

        var ep = getCurrentEpisodeObj();
        var settings = window.TVStorage.getSettings();

        session.resolvedTarget = null;
        session.hasAppliedResume = false;
        session.resumeTargetSec = 0;

        if (typeof overrideStartSec === 'number' && overrideStartSec > 0) {
            session.resumeTargetSec = overrideStartSec;
        } else if (settings.autoResume && session.movie) {
            var saved = window.TVStorage.getEpisodeProgress(session.movie.id, ep.id);
            if (saved && saved.position > 5 && (saved.percent || 0) < 96) {
                session.resumeTargetSec = saved.position;
            }
        }

        renderEpisodeDrawerList();
        showOsd();

        var pref = getEnginePref();
        var qPref = getQualityPref();
        var avBtn = document.getElementById('btn-video-err-avplay');
        if (avBtn) {
            avBtn.style.display = canUseAvPlay() ? 'inline-flex' : 'none';
        }

        var resolverPromise = (window.TVResolver && typeof window.TVResolver.resolvePlayableTarget === 'function')
            ? window.TVResolver.resolvePlayableTarget(ep.url, {
                movieTitle: session.movie ? session.movie.title : (session.directTitle || ''),
                episodeName: ep.name || '',
                episodeIndex: session.episodeIndex,
                maxQuality: qPref
            })
            : Promise.resolve({ kind: 'video', url: ep.url });

        resolverPromise.then(function (target) {
            if (playbackToken !== token) return;
            if (!target || !target.url) {
                spinnerEl.classList.add('is-hidden');
                showStreamError('Không lấy được nguồn phát cho tập này. Hãy thử đổi sang Server khác.');
                return;
            }
            session.resolvedTarget = target;
            if (avBtn) {
                avBtn.style.display = (canUseAvPlay() && target.kind !== 'embed') ? 'inline-flex' : 'none';
            }
            if (target.kind === 'embed') {
                setTvScreenSaver(true);
                startEmbedEngine(target.url, token);
                return;
            }
            // On real Samsung Smart TV hardware (canUseAvPlay), ALWAYS prioritize hardware AVPlay ASIC decoding
            // in 'auto' mode (zero main-thread CPU demuxing!) with automatic fallback to Web HLS if needed.
            if ((pref === 'avplay' || pref === 'auto') && canUseAvPlay()) {
                startAvPlayEngine(target.url, token, pref === 'auto');
            } else if (pref === 'web') {
                startWebEngine(target.url, token, false);
            } else {
                startWebEngine(target.url, token, true);
            }
        }).catch(function (err) {
            if (playbackToken !== token) return;
            spinnerEl.classList.add('is-hidden');
            showStreamError('Không thể tải luồng phát (' + (err && err.message ? err.message : 'Lỗi mạng') + '). Hãy thử đổi Server.');
        });
    }

    function showStreamError(msg) {
        if (window.TVRemote && window.TVRemote.hasScope('video-error')) {
            window.TVRemote.popScope('video-error');
        }
        document.getElementById('video-error-detail').textContent = msg;
        errorBoxEl.classList.remove('is-hidden');
        window.TVRemote.pushScope('video-error', errorBoxEl);
    }

    function hideStreamError() {
        if (!errorBoxEl.classList.contains('is-hidden')) {
            errorBoxEl.classList.add('is-hidden');
            if (window.TVRemote.hasScope('video-error')) {
                window.TVRemote.popScope('video-error');
            }
        }
    }

    function togglePlayPause() {
        if (activeMode === 'embed') {
            sendEmbedCommand('togglePlay');
            embedPaused = !embedPaused;
            if (embedPaused) {
                persistCurrentPosition(true);
                if (window.TVStorage && typeof window.TVStorage.flushPendingPersist === 'function') {
                    window.TVStorage.flushPendingPersist();
                }
            }
            showHud(embedPaused ? '❚❚ Tạm dừng' : '▶ Phát');
            syncControlsUI();
            showOsd();
            return;
        }
        if (activeMode === 'avplay' && canUseAvPlay()) {
            try {
                var st = window.webapis.avplay.getState();
                if (st === 'PLAYING') {
                    window.webapis.avplay.pause();
                    avPaused = true;
                    setTvScreenSaver(false);
                    persistCurrentPosition(true);
                    if (window.TVStorage && typeof window.TVStorage.flushPendingPersist === 'function') {
                        window.TVStorage.flushPendingPersist();
                    }
                    showHud('❚❚ Tạm dừng');
                } else if (st === 'PAUSED' || st === 'READY') {
                    window.webapis.avplay.play();
                    avPaused = false;
                    setTvScreenSaver(true);
                    showHud('▶ Phát');
                }
            } catch (e) {}
            syncControlsUI();
            showOsd();
            return;
        }

        if (!videoEl) return;
        if (videoEl.paused) {
            var p = videoEl.play();
            if (p && p.catch) p.catch(function () {});
            showHud('▶ Phát');
        } else {
            videoEl.pause();
            persistCurrentPosition(true);
            if (window.TVStorage && typeof window.TVStorage.flushPendingPersist === 'function') {
                window.TVStorage.flushPendingPersist();
            }
            showHud('❚❚ Tạm dừng');
        }
        syncControlsUI();
        showOsd();
    }

    function commitDecoderSeek(targetSec) {
        lastSeekCommitTs = Date.now();
        pendingSeekTargetSec = null;
        pendingSeekAccumSec = 0;
        if (seekDebounceTimer) {
            clearTimeout(seekDebounceTimer);
            seekDebounceTimer = null;
        }

        if (activeMode === 'embed') {
            sendEmbedCommand('seekTo', targetSec);
            embedCurrentSec = targetSec;
        } else if (activeMode === 'avplay' && canUseAvPlay()) {
            try {
                window.webapis.avplay.seekTo(Math.floor(targetSec * 1000));
                avCurrentSec = targetSec;
            } catch (e) {}
        } else if (videoEl) {
            try { videoEl.currentTime = targetSec; } catch (e) {}
        }
        updateTimelineUI();
        persistCurrentPosition(true);
    }

    function seekBy(deltaSec) {
        if (activeMode === 'embed' && embedDurationSec <= 0) {
            sendEmbedCommand('seekBy', deltaSec);
            showHud((deltaSec > 0 ? '+' : '') + deltaSec + 's');
            showOsd();
            return;
        }
        var dur = getDurationSec();
        if (dur <= 0) return;

        var baseCur = pendingSeekTargetSec !== null ? pendingSeekTargetSec : getCurrentTimeSec();
        var target = Math.max(0, Math.min(Math.max(0, dur - 1), baseCur + deltaSec));
        pendingSeekTargetSec = target;
        pendingSeekAccumSec += deltaSec;

        updateTimelineUI(target);
        var sign = pendingSeekAccumSec > 0 ? '+' : '';
        showHud(sign + pendingSeekAccumSec + 's • ' + formatTime(target));
        showOsd();

        var now = Date.now();
        if (!seekDebounceTimer && (now - lastSeekCommitTs) > 240) {
            commitDecoderSeek(target);
            return;
        }
        clearTimeout(seekDebounceTimer);
        seekDebounceTimer = setTimeout(function () {
            if (pendingSeekTargetSec !== null) {
                commitDecoderSeek(pendingSeekTargetSec);
            }
        }, 200);
    }

    function adjustVolume(deltaPct) {
        if (activeMode === 'embed' && !(canUseAvPlay() && window.tizen && window.tizen.tvaudiocontrol)) {
            var s = window.TVStorage.getSettings();
            var nextEmbedVol = Math.max(0, Math.min(100, (s.volume || 85) + deltaPct));
            window.TVStorage.updateSettings({ volume: nextEmbedVol }, true);
            videoEl.volume = nextEmbedVol / 100;
            sendEmbedCommand('setVolume', nextEmbedVol);
            syncControlsUI();
            showHud('Âm lượng: ' + nextEmbedVol + '%');
            showOsd();
            return;
        }
        if (canUseAvPlay() && window.tizen && window.tizen.tvaudiocontrol) {
            try {
                window.tizen.tvaudiocontrol.setMute(false);
                var tvVol = window.tizen.tvaudiocontrol.getVolume();
                var nextTvVol = Math.max(0, Math.min(100, tvVol + deltaPct));
                window.tizen.tvaudiocontrol.setVolume(nextTvVol);
                window.TVStorage.updateSettings({ volume: nextTvVol }, true);
                syncControlsUI();
                showHud('Âm lượng TV: ' + nextTvVol + '%');
                showOsd();
                return;
            } catch (e) {}
        }

        if (!videoEl) return;
        videoEl.muted = false;
        var currentPct = Math.round(videoEl.volume * 100);
        var nextPct = Math.max(0, Math.min(100, currentPct + deltaPct));
        videoEl.volume = nextPct / 100;
        window.TVStorage.updateSettings({ volume: nextPct }, true);
        syncControlsUI();
        showHud('Âm lượng: ' + nextPct + '%');
        showOsd();
    }

    function toggleMute() {
        if (canUseAvPlay() && window.tizen && window.tizen.tvaudiocontrol) {
            try {
                var muted = !window.tizen.tvaudiocontrol.isMute();
                window.tizen.tvaudiocontrol.setMute(muted);
                syncControlsUI();
                showHud(muted ? 'Đã tắt tiếng TV' : ('Âm lượng TV: ' + window.tizen.tvaudiocontrol.getVolume() + '%'));
                showOsd();
                return;
            } catch (e) {}
        }

        if (!videoEl) return;
        videoEl.muted = !videoEl.muted;
        syncControlsUI();
        showHud(videoEl.muted ? 'Đã tắt tiếng' : ('Âm lượng: ' + Math.round(videoEl.volume * 100) + '%'));
        showOsd();
    }

    function cycleVideoQuality() {
        var cur = getQualityPref();
        var next = QUALITY_MODES[(QUALITY_MODES.indexOf(cur) + 1) % QUALITY_MODES.length];
        window.TVStorage.updateSettings({ videoQuality: next });
        syncControlsUI();
        var pos = getCurrentTimeSec();
        if (next === '720p') {
            showHud('Đã bật 720p Mượt (Chống giật khi Wi-Fi yếu)');
        } else if (next === '1080p') {
            showHud('Giới hạn chất lượng: 1080p Full HD');
        } else {
            showHud('Chất lượng: Tự động / 4K Gốc');
        }
        loadCurrentEpisode(pos);
    }

    function cyclePlayerEngine() {
        if (activeMode === 'embed') {
            var ep = getCurrentEpisodeObj();
            var targetWebUrl = (session.resolvedTarget && (session.resolvedTarget.rawEmbedUrl || session.resolvedTarget.url)) ||
                (ep && String(ep.url || '').replace(/^embed:\/\//i, '')) || '';
            if (targetWebUrl && typeof callbacks.onOpenInBrowser === 'function') {
                TVPlayer.close();
                callbacks.onOpenInBrowser(targetWebUrl);
                return;
            }
        }
        var cur = getEnginePref();
        var next = ENGINE_MODES[(ENGINE_MODES.indexOf(cur) + 1) % ENGINE_MODES.length];
        if (next === 'avplay' && !canUseAvPlay()) {
            next = 'web';
        }
        window.TVStorage.updateSettings({ playerEngine: next });
        var pos = getCurrentTimeSec();
        showHud('Đổi sang ' + ENGINE_LABELS[next]);
        loadCurrentEpisode(pos);
    }

    function switchEpisode(newIndex) {
        if (!session.episodes || newIndex < 0 || newIndex >= session.episodes.length) {
            showHud('Không có tập tiếp theo');
            return false;
        }
        persistCurrentPosition(true);
        if (window.TVStorage && typeof window.TVStorage.flushPendingPersist === 'function') {
            window.TVStorage.flushPendingPersist();
        }
        session.episodeIndex = newIndex;
        closeEpisodeDrawer();
        loadCurrentEpisode(0);
        showHud('Đang phát: ' + session.episodes[newIndex].name);
        return true;
    }

    function renderEpisodeDrawerList() {
        var container = document.getElementById('drawer-episode-list');
        if (!container) return;
        container.innerHTML = '';
        if (!session.episodes || session.episodes.length === 0) {
            container.innerHTML = '<div class="empty-state-box">Luồng video đơn lẻ (chưa có danh sách tập).</div>';
            return;
        }
        document.getElementById('drawer-subtitle').textContent =
            (session.movie ? session.movie.title : '') + ' • ' + session.episodes.length + ' tập';

        for (var i = 0; i < session.episodes.length; i++) {
            (function (idx) {
                var ep = session.episodes[idx];
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'drawer-ep-btn' + (idx === session.episodeIndex ? ' is-playing is-selected' : '');
                btn.setAttribute('data-focusable', 'true');

                var progText = 'Chưa xem';
                if (session.movie) {
                    var p = window.TVStorage.getEpisodeProgress(session.movie.id, ep.id);
                    if (p && p.position > 0) {
                        progText = formatTime(p.position) + ' (' + (p.percent || 0) + '%)';
                    }
                }
                if (idx === session.episodeIndex) {
                    progText = 'Đang phát • ' + progText;
                }

                var left = document.createElement('div');
                var titleDiv = document.createElement('div');
                titleDiv.className = 'drawer-ep-title';
                titleDiv.textContent = ep.name;

                var subDiv = document.createElement('div');
                subDiv.className = idx === session.episodeIndex ? 'drawer-ep-sub is-active' : 'drawer-ep-sub';
                subDiv.textContent = progText;

                left.appendChild(titleDiv);
                left.appendChild(subDiv);

                var badge = document.createElement('span');
                badge.className = 'setting-value-pill';
                badge.textContent = idx === session.episodeIndex ? 'Đang xem' : 'Phát';

                btn.appendChild(left);
                btn.appendChild(badge);

                btn.addEventListener('click', function () {
                    switchEpisode(idx);
                });
                container.appendChild(btn);
            })(i);
        }
    }

    function openEpisodeDrawer() {
        if (!session.episodes || session.episodes.length === 0) return;
        renderEpisodeDrawerList();
        drawerEl.classList.remove('is-hidden');
        isDrawerOpen = true;
        clearTimeout(osdTimer);
        window.TVRemote.pushScope('ep-drawer', drawerEl);
    }

    function closeEpisodeDrawer() {
        if (!isDrawerOpen) return;
        drawerEl.classList.add('is-hidden');
        isDrawerOpen = false;
        if (window.TVRemote.hasScope('ep-drawer')) {
            window.TVRemote.popScope('ep-drawer');
        }
        showOsd();
    }

    function handleVideoEnded() {
        clearPendingSeek();
        setTvScreenSaver(false);
        var ep = getCurrentEpisodeObj();
        var endDur = Math.max(1, Math.floor(getDurationSec() || getCurrentTimeSec() || 1));
        if (ep && ep.url) {
            window.TVStorage.updatePlaybackProgress({
                movieId: session.movie ? session.movie.id : 'direct_stream',
                movieTitle: session.movie ? session.movie.title : (session.directTitle || 'Video Trực Tuyến'),
                poster: session.movie ? session.movie.poster : '',
                backdropColor: session.movie ? session.movie.backdropColor : '#E11D48',
                episodeId: ep.id,
                episodeName: ep.name,
                episodeIndex: session.episodeIndex,
                videoUrl: ep.url,
                position: endDur,
                duration: endDur
            }, true);
            if (window.TVStorage && typeof window.TVStorage.flushPendingPersist === 'function') {
                window.TVStorage.flushPendingPersist();
            }
        }
        syncControlsUI();
        showOsd(true);

        var settings = window.TVStorage.getSettings();
        var hasNext = session.episodes && session.episodeIndex < session.episodes.length - 1;
        if (settings.autoNext && hasNext) {
            var nextEp = session.episodes[session.episodeIndex + 1];
            autoNextRemaining = settings.autoNextDelay || 5;
            var titleEl = document.getElementById('autonext-title');
            titleEl.textContent = 'Tự động phát "' + nextEp.name + '" sau ' + autoNextRemaining + 's...';
            autoNextCardEl.classList.remove('is-hidden');
            window.TVRemote.pushScope('autonext', autoNextCardEl);

            clearInterval(autoNextTimer);
            autoNextTimer = setInterval(function () {
                autoNextRemaining--;
                if (autoNextRemaining <= 0) {
                    cancelAutoNext();
                    switchEpisode(session.episodeIndex + 1);
                } else {
                    titleEl.textContent = 'Tự động phát "' + nextEp.name + '" sau ' + autoNextRemaining + 's...';
                }
            }, 1000);
        }
    }

    var TVPlayer = {
        formatTime: formatTime,

        init: function (callbacks) {
            callbacks = callbacks || {};
            videoEl = document.getElementById('tv-video');
            embedEl = document.getElementById('tv-embed-player');
            overlayEl = document.getElementById('video-overlay');

            window.addEventListener('message', function (ev) {
                if (!isOpen || activeMode !== 'embed') return;
                var d = ev && ev.data;
                if (!d || !d.type) return;
                if (d.type === 'tv-embed-time') {
                    spinnerEl.classList.add('is-hidden');
                    embedCurrentSec = d.currentTime || 0;
                    if (d.duration > 0) embedDurationSec = d.duration;
                    var prevEmbedPaused = embedPaused;
                    embedPaused = !!d.paused;
                    if (!session.hasAppliedResume && session.resumeTargetSec > 5 && embedDurationSec > 0) {
                        session.hasAppliedResume = true;
                        if (session.resumeTargetSec < embedDurationSec - 4) {
                            sendEmbedCommand('seekTo', session.resumeTargetSec);
                            showHud('Tiếp tục từ ' + formatTime(session.resumeTargetSec));
                        }
                    }
                    updateTimelineUI();
                    if (prevEmbedPaused !== embedPaused || isOsdVisible()) {
                        syncControlsUI();
                    }
                } else if (d.type === 'tv-embed-ended') {
                    handleVideoEnded();
                }
            });
            osdEl = document.getElementById('video-osd');
            spinnerEl = document.getElementById('video-spinner');
            errorBoxEl = document.getElementById('video-error-box');
            hudEl = document.getElementById('video-hud-feedback');
            autoNextCardEl = document.getElementById('video-autonext-card');
            drawerEl = document.getElementById('player-episode-drawer');

            var savedTokenOnEvent = function () { return playbackToken; };

            videoEl.addEventListener('loadedmetadata', function () {
                if (!isOpen || activeMode !== 'web') return;
                spinnerEl.classList.add('is-hidden');
                hideStreamError();
                if (!session.hasAppliedResume && session.resumeTargetSec > 1) {
                    session.hasAppliedResume = true;
                    if (!isFinite(videoEl.duration) || session.resumeTargetSec < videoEl.duration - 4) {
                        videoEl.currentTime = session.resumeTargetSec;
                        showHud('Tiếp tục từ ' + formatTime(session.resumeTargetSec));
                    }
                }
                updateTimelineUI();
                syncControlsUI();
            });

            videoEl.addEventListener('canplay', function () {
                if (!isOpen || activeMode !== 'web') return;
                spinnerEl.classList.add('is-hidden');
                syncControlsUI();
            });

            videoEl.addEventListener('waiting', function () {
                if (!isOpen || activeMode !== 'web') return;
                spinnerEl.classList.remove('is-hidden');
            });

            videoEl.addEventListener('playing', function () {
                if (!isOpen || activeMode !== 'web') return;
                setTvScreenSaver(true);
                spinnerEl.classList.add('is-hidden');
                hideStreamError();
                syncControlsUI();
                showOsd();
            });

            videoEl.addEventListener('pause', function () {
                if (!isOpen || activeMode !== 'web') return;
                setTvScreenSaver(false);
                syncControlsUI();
                showOsd(true);
            });

            videoEl.addEventListener('timeupdate', function () {
                if (!isOpen || activeMode !== 'web') return;
                updateTimelineUI();
            });

            videoEl.addEventListener('ended', function () {
                if (!isOpen || activeMode !== 'web') return;
                handleVideoEnded();
            });

            videoEl.addEventListener('error', function () {
                if (!isOpen || activeMode !== 'web') return;
                // Ignore empty src teardown errors
                if (!videoEl.getAttribute('src') && !hlsInstance) return;
                // If HLS.js is active, let HLS.js error handler manage recovery & fallback first
                if (hlsInstance) return;

                var ep = getCurrentEpisodeObj();
                var playableUrl = (session.resolvedTarget && session.resolvedTarget.kind === 'video' && session.resolvedTarget.url)
                    ? session.resolvedTarget.url
                    : (ep && /^https?:\/\//i.test(ep.url) ? ep.url : '');
                if (getEnginePref() === 'auto' && canUseAvPlay() && playableUrl) {
                    showHud('Chuyển sang giải mã phần cứng Samsung AVPlay...');
                    startAvPlayEngine(playableUrl, savedTokenOnEvent(), false);
                    return;
                }

                spinnerEl.classList.add('is-hidden');
                var errCode = (videoEl.error && videoEl.error.code) ? (' [Mã ' + videoEl.error.code + ']') : '';
                showStreamError('Không thể giải mã luồng video này' + errCode + '. Trên TV Samsung, hãy bấm "Đổi sang Giải mã AVPlay TV" bên dưới.');
            });

            // Clicking empty OSD backdrop hides OSD in embed mode (so clicks reach iframe player) or toggles play/pause in native video mode
            osdEl.addEventListener('click', function (e) {
                if (e.target === osdEl) {
                    if (activeMode === 'embed') {
                        hideOsd();
                    } else {
                        togglePlayPause();
                    }
                }
            });

            // Bind OSD buttons
            document.getElementById('btn-player-back').addEventListener('click', function () {
                TVPlayer.close();
            });
            var qualityBtn = document.getElementById('btn-player-quality');
            if (qualityBtn) {
                qualityBtn.addEventListener('click', cycleVideoQuality);
            }
            var engineBtn = document.getElementById('btn-player-engine');
            if (engineBtn) {
                engineBtn.addEventListener('click', cyclePlayerEngine);
            }
            document.getElementById('btn-player-playpause').addEventListener('click', togglePlayPause);
            document.getElementById('btn-player-rw').addEventListener('click', function () {
                seekBy(-(window.TVStorage.getSettings().seekStep || 10));
            });
            document.getElementById('btn-player-ff').addEventListener('click', function () {
                seekBy(window.TVStorage.getSettings().seekStep || 10);
            });
            document.getElementById('btn-player-prev-ep').addEventListener('click', function () {
                switchEpisode(session.episodeIndex - 1);
            });
            document.getElementById('btn-player-next-ep').addEventListener('click', function () {
                switchEpisode(session.episodeIndex + 1);
            });
            document.getElementById('btn-player-episodes').addEventListener('click', openEpisodeDrawer);
            document.getElementById('btn-drawer-close').addEventListener('click', closeEpisodeDrawer);

            document.getElementById('btn-player-voldown').addEventListener('click', function () { adjustVolume(-10); });
            document.getElementById('btn-player-volup').addEventListener('click', function () { adjustVolume(10); });
            document.getElementById('btn-player-mute').addEventListener('click', toggleMute);

            document.getElementById('btn-player-autonext').addEventListener('click', function () {
                var cur = window.TVStorage.getSettings().autoNext;
                window.TVStorage.updateSettings({ autoNext: !cur });
                syncControlsUI();
                showHud('Auto Next: ' + (!cur ? 'BẬT' : 'TẮT'));
            });

            document.getElementById('btn-player-speed').addEventListener('click', function () {
                if (activeMode === 'avplay' && canUseAvPlay()) {
                    // Samsung AVPlay hardware decoder supports integer playback speeds (1x, 2x)
                    speedIndex = (SPEEDS[speedIndex] === 1.0) ? SPEEDS.indexOf(2.0) : 0;
                    try { window.webapis.avplay.setSpeed(Math.round(SPEEDS[speedIndex])); } catch (e) {}
                } else {
                    speedIndex = (speedIndex + 1) % SPEEDS.length;
                    if (activeMode === 'embed') {
                        sendEmbedCommand('setSpeed', SPEEDS[speedIndex]);
                    } else if (videoEl) {
                        videoEl.playbackRate = SPEEDS[speedIndex];
                    }
                }
                syncControlsUI();
                showHud('Tốc độ: ' + SPEEDS[speedIndex] + 'x');
            });

            document.getElementById('btn-player-fit').addEventListener('click', function () {
                var cur = window.TVStorage.getSettings().videoFit;
                var next = cur === 'cover' ? 'contain' : 'cover';
                window.TVStorage.updateSettings({ videoFit: next });
                syncControlsUI();
                showHud(next === 'cover' ? 'Khung hình: Đầy màn hình' : 'Khung hình: Vừa màn hình');
            });

            document.getElementById('player-scrubber').addEventListener('click', function (e) {
                var dur = getDurationSec();
                if (dur <= 0) return;
                var rect = e.currentTarget.getBoundingClientRect();
                if (e.clientX && rect.width > 0) {
                    var ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    var target = ratio * dur;
                    if (activeMode === 'embed') {
                        sendEmbedCommand('seekTo', target);
                        embedCurrentSec = target;
                    } else if (activeMode === 'avplay' && canUseAvPlay()) {
                        try {
                            window.webapis.avplay.seekTo(Math.floor(target * 1000));
                            avCurrentSec = target;
                        } catch (err) {}
                    } else if (videoEl) {
                        videoEl.currentTime = target;
                    }
                    updateTimelineUI();
                } else {
                    togglePlayPause();
                }
            });

            document.getElementById('btn-autonext-now').addEventListener('click', function () {
                cancelAutoNext();
                switchEpisode(session.episodeIndex + 1);
            });
            document.getElementById('btn-autonext-cancel').addEventListener('click', function () {
                cancelAutoNext();
                showOsd(true);
            });

            document.getElementById('btn-video-err-retry').addEventListener('click', function () {
                hideStreamError();
                loadCurrentEpisode(session.resumeTargetSec);
            });
            var errAvBtn = document.getElementById('btn-video-err-avplay');
            if (errAvBtn) {
                errAvBtn.addEventListener('click', function () {
                    hideStreamError();
                    if (canUseAvPlay()) {
                        window.TVStorage.updateSettings({ playerEngine: 'avplay' }, true);
                        var ep = getCurrentEpisodeObj();
                        var playableUrl = (session.resolvedTarget && session.resolvedTarget.kind === 'video' && session.resolvedTarget.url)
                            ? session.resolvedTarget.url
                            : (ep && /^https?:\/\//i.test(ep.url) ? ep.url : '');
                        if (playableUrl) {
                            playbackToken++;
                            spinnerEl.classList.remove('is-hidden');
                            startAvPlayEngine(playableUrl, playbackToken, false);
                        } else {
                            loadCurrentEpisode(session.resumeTargetSec);
                        }
                    } else {
                        showHud('Chỉ hỗ trợ AVPlay trên TV Samsung thật');
                    }
                });
            }
            document.getElementById('btn-video-err-browser').addEventListener('click', function () {
                var ep = getCurrentEpisodeObj();
                var url = (session.resolvedTarget && (session.resolvedTarget.rawEmbedUrl || session.resolvedTarget.url)) ||
                    (ep ? String(ep.url || '').replace(/^embed:\/\//i, '') : '');
                TVPlayer.close();
                if (url && typeof callbacks.onOpenInBrowser === 'function') {
                    callbacks.onOpenInBrowser(url);
                }
            });
            document.getElementById('btn-video-err-close').addEventListener('click', function () {
                TVPlayer.close();
            });

            window.addEventListener('resize', syncAvPlayDisplayRect);

            document.addEventListener('visibilitychange', function () {
                if (!isOpen) return;
                if (document.hidden) {
                    persistCurrentPosition(true);
                    if (window.TVStorage && typeof window.TVStorage.flushPendingPersist === 'function') {
                        window.TVStorage.flushPendingPersist();
                    }
                    setTvScreenSaver(false);
                    if (activeMode === 'avplay' && canUseAvPlay()) {
                        avSuspendedByHide = true;
                        try {
                            if (typeof window.webapis.avplay.suspend === 'function') {
                                window.webapis.avplay.suspend();
                            } else if (!isCurrentlyPaused()) {
                                window.webapis.avplay.pause();
                                avPaused = true;
                            }
                        } catch (e) {}
                    } else if (!isCurrentlyPaused()) {
                        togglePlayPause();
                    }
                } else if (avSuspendedByHide && activeMode === 'avplay' && canUseAvPlay()) {
                    avSuspendedByHide = false;
                    try {
                        if (typeof window.webapis.avplay.restore === 'function') {
                            var resumeUrl = (session.resolvedTarget && session.resolvedTarget.url) || getCurrentEpisodeObj().url;
                            window.webapis.avplay.restore(resumeUrl, Math.floor(avCurrentSec * 1000), false);
                            avPaused = true;
                        }
                    } catch (e) {}
                    syncControlsUI();
                    showOsd(true);
                }
            });
        },

        isOpen: function () {
            return isOpen;
        },

        openMovie: function (movieId, episodeIndex, explicitStartSec) {
            var movie = window.TVStorage.getMovieById(movieId);
            if (!movie || !movie.episodes || movie.episodes.length === 0) {
                return false;
            }
            var idx = typeof episodeIndex === 'number' ? episodeIndex : 0;
            if (idx < 0 || idx >= movie.episodes.length) idx = 0;

            session.movie = movie;
            session.episodes = movie.episodes.slice();
            session.episodeIndex = idx;
            session.directTitle = '';
            session.directUrl = '';

            this._mountOverlay();
            loadCurrentEpisode(explicitStartSec);
            return true;
        },

        openDirectUrl: function (url, title, explicitStartSec) {
            if (!url) return false;
            session.movie = null;
            session.episodes = [];
            session.episodeIndex = 0;
            session.directUrl = url;
            session.directTitle = title || 'Video Trực Tuyến';

            this._mountOverlay();
            loadCurrentEpisode(explicitStartSec);
            return true;
        },

        _mountOverlay: function () {
            isOpen = true;
            speedIndex = 0;
            document.documentElement.classList.add('player-open');
            overlayEl.classList.remove('is-hidden');
            window.TVRemote.pushScope('video-player', overlayEl);

            clearInterval(saveInterval);
            saveInterval = setInterval(function () {
                if (isOpen && !isCurrentlyPaused()) {
                    var curSec = Math.floor(getCurrentTimeSec() || 0);
                    if (Math.abs(curSec - lastSavedProgressSec) >= 2) {
                        persistCurrentPosition(true);
                    }
                }
            }, 15000);
        },

        close: function () {
            if (!isOpen) return;
            playbackToken++;
            if (pendingSeekTargetSec !== null) {
                commitDecoderSeek(pendingSeekTargetSec);
            }
            clearPendingSeek();
            setTvScreenSaver(false);
            persistCurrentPosition(false);
            if (window.TVStorage && typeof window.TVStorage.flushPendingPersist === 'function') {
                window.TVStorage.flushPendingPersist();
            }
            lastSavedProgressSec = -1;
            cancelAutoNext();
            closeEpisodeDrawer();
            hideStreamError();
            clearInterval(saveInterval);
            clearTimeout(osdTimer);

            stopWebVideo();
            stopEmbedVideo();
            stopAndRemoveAvPlay();

            isOpen = false;
            document.documentElement.classList.remove('player-open');
            overlayEl.classList.add('is-hidden');
            if (window.TVRemote.hasScope('video-player')) {
                window.TVRemote.popScope('video-player');
            }
        },

        handleRemoteKey: function (action, currentFocusEl) {
            if (!isOpen) return false;

            var step = window.TVStorage.getSettings().seekStep || 10;
            if (action === 'PLAY_PAUSE') {
                togglePlayPause();
                return true;
            }
            if (action === 'PLAY') {
                if (isCurrentlyPaused()) togglePlayPause();
                return true;
            }
            if (action === 'PAUSE' || action === 'STOP') {
                if (!isCurrentlyPaused()) togglePlayPause();
                return true;
            }
            if (action === 'FF') {
                seekBy(step);
                return true;
            }
            if (action === 'RW') {
                seekBy(-step);
                return true;
            }
            if (action === 'NEXT') {
                switchEpisode(session.episodeIndex + 1);
                return true;
            }
            if (action === 'PREV') {
                switchEpisode(session.episodeIndex - 1);
                return true;
            }
            if (action === 'INFO') {
                if (isOsdVisible()) {
                    hideOsd();
                } else {
                    showOsd();
                }
                return true;
            }

            if (action === 'BACK') {
                if (isDrawerOpen) {
                    closeEpisodeDrawer();
                    return true;
                }
                if (!autoNextCardEl.classList.contains('is-hidden')) {
                    cancelAutoNext();
                    return true;
                }
                if (isOsdVisible() && !isCurrentlyPaused() && errorBoxEl.classList.contains('is-hidden')) {
                    hideOsd();
                    return true;
                }
                this.close();
                return true;
            }

            if (isDrawerOpen || !autoNextCardEl.classList.contains('is-hidden') || !errorBoxEl.classList.contains('is-hidden')) {
                return false;
            }

            if (!isOsdVisible()) {
                if (action === 'LEFT') {
                    seekBy(-step);
                    var scrubLeft = document.getElementById('player-scrubber');
                    if (scrubLeft && window.TVRemote) window.TVRemote.setFocus(scrubLeft);
                    return true;
                }
                if (action === 'RIGHT') {
                    seekBy(step);
                    var scrubRight = document.getElementById('player-scrubber');
                    if (scrubRight && window.TVRemote) window.TVRemote.setFocus(scrubRight);
                    return true;
                }
                if (action === 'UP') {
                    adjustVolume(5);
                    return true;
                }
                if (action === 'DOWN') {
                    adjustVolume(-5);
                    return true;
                }
                if (action === 'OK') {
                    showOsd();
                    window.TVRemote.setFocus(document.getElementById('btn-player-playpause'));
                    return true;
                }
            }

            showOsd();

            if (currentFocusEl && currentFocusEl.id === 'player-scrubber') {
                if (action === 'LEFT') {
                    seekBy(-step);
                    return true;
                }
                if (action === 'RIGHT') {
                    seekBy(step);
                    return true;
                }
            }

            return false;
        }
    };

    window.TVPlayer = TVPlayer;
})(window);
