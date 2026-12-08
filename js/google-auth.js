(function (window) {
    'use strict';

    var AUTH_LS_KEY = 'tv_movie_browser_google_auth_v1';
    var GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
    var GOOGLE_DEVICE_CODE_ENDPOINT = 'https://oauth2.googleapis.com/device/code';
    var GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
    var GOOGLE_USERINFO_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/userinfo';
    var GOOGLE_REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';
    var DRIVE_FILES_ENDPOINT = 'https://www.googleapis.com/drive/v3/files';
    var DRIVE_UPLOAD_ENDPOINT = 'https://www.googleapis.com/upload/drive/v3/files';
    var BACKUP_FILENAME = 'tv_movie_browser_backup.json';
    var OAUTH_SCOPES = 'openid email profile https://www.googleapis.com/auth/drive.appdata';

    var authState = {
        clientId: '',
        clientSecret: '',
        accessToken: '',
        refreshToken: '',
        expiresAt: 0,
        user: null,
        lastSyncAt: 0
    };

    var listeners = [];
    var activePollTimer = null;
    var activeAuthSessionId = 0;

    function loadPersistedAuth() {
        try {
            var raw = window.localStorage.getItem(AUTH_LS_KEY);
            if (!raw) return;
            var parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                authState.clientId = String(parsed.clientId || '').trim();
                authState.clientSecret = String(parsed.clientSecret || '').trim();
                authState.accessToken = String(parsed.accessToken || '');
                authState.refreshToken = String(parsed.refreshToken || '');
                authState.expiresAt = Number(parsed.expiresAt || 0);
                authState.user = (parsed.user && typeof parsed.user === 'object') ? parsed.user : null;
                authState.lastSyncAt = Number(parsed.lastSyncAt || 0);
            }
        } catch (e) {}
    }

    function savePersistedAuth() {
        try {
            window.localStorage.setItem(AUTH_LS_KEY, JSON.stringify(authState));
        } catch (e) {}
        notify();
    }

    function notify() {
        for (var i = 0; i < listeners.length; i++) {
            try {
                listeners[i](authState);
            } catch (e) {}
        }
    }

    function cancelPendingAuth() {
        activeAuthSessionId++;
        if (activePollTimer) {
            clearInterval(activePollTimer);
            clearTimeout(activePollTimer);
            activePollTimer = null;
        }
    }

    function encodeFormBody(params) {
        var pairs = [];
        var keys = Object.keys(params || {});
        for (var i = 0; i < keys.length; i++) {
            var k = keys[i];
            if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
                pairs.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(params[k])));
            }
        }
        return pairs.join('&');
    }

    function getCallbackRedirectUri() {
        var base = (window.TVResolver && window.TVResolver.LOCAL_PROXY_BASE) || 'http://127.0.0.1:8123';
        return base + '/oauth/callback';
    }

    function fetchUserInfo(accessToken) {
        return fetch(GOOGLE_USERINFO_ENDPOINT, {
            method: 'GET',
            headers: {
                'Authorization': 'Bearer ' + accessToken
            }
        }).then(function (r) {
            if (!r.ok) throw new Error('Không lấy được thông tin tài khoản Google (HTTP ' + r.status + ')');
            return r.json();
        }).then(function (profile) {
            return {
                sub: String(profile.sub || ''),
                name: String(profile.name || profile.given_name || profile.email || 'Người dùng Google'),
                email: String(profile.email || ''),
                picture: String(profile.picture || '')
            };
        });
    }

    function finalizeTokenLogin(tokenData) {
        var accessToken = String(tokenData.accessToken || tokenData.access_token || '');
        if (!accessToken) {
            return Promise.reject(new Error('Không nhận được Access Token hợp lệ từ Google'));
        }
        var expiresSec = parseInt(tokenData.expiresIn || tokenData.expires_in || 3600, 10) || 3600;
        var refreshToken = String(tokenData.refreshToken || tokenData.refresh_token || authState.refreshToken || '');

        return fetchUserInfo(accessToken).then(function (userObj) {
            authState.accessToken = accessToken;
            if (refreshToken) authState.refreshToken = refreshToken;
            authState.expiresAt = Date.now() + (expiresSec * 1000) - 30000;
            authState.user = userObj;
            savePersistedAuth();
            return userObj;
        });
    }

    function ensureValidAccessToken() {
        if (authState.accessToken && authState.expiresAt > Date.now()) {
            return Promise.resolve(authState.accessToken);
        }
        if (authState.refreshToken && authState.clientId) {
            var body = encodeFormBody({
                client_id: authState.clientId,
                client_secret: authState.clientSecret || undefined,
                refresh_token: authState.refreshToken,
                grant_type: 'refresh_token'
            });
            return fetch(GOOGLE_TOKEN_ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: body
            }).then(function (r) {
                if (!r.ok) throw new Error('Phiên đăng nhập Google đã hết hạn, vui lòng đăng nhập lại');
                return r.json();
            }).then(function (data) {
                if (!data || !data.access_token) {
                    throw new Error('Không thể làm mới phiên đăng nhập Google');
                }
                authState.accessToken = data.access_token;
                authState.expiresAt = Date.now() + ((parseInt(data.expires_in || 3600, 10) || 3600) * 1000) - 30000;
                savePersistedAuth();
                return authState.accessToken;
            });
        }
        return Promise.reject(new Error('Phiên đăng nhập Google đã hết hạn. Vui lòng bấm "Đăng nhập lại" để tiếp tục đồng bộ.'));
    }

    function findDriveBackupFile(accessToken) {
        var q = "name='" + BACKUP_FILENAME + "' and trashed=false";
        var url = DRIVE_FILES_ENDPOINT +
            '?spaces=appDataFolder' +
            '&pageSize=5' +
            '&orderBy=modifiedTime%20desc' +
            '&fields=files(id,name,modifiedTime)' +
            '&q=' + encodeURIComponent(q);

        return fetch(url, {
            method: 'GET',
            headers: { 'Authorization': 'Bearer ' + accessToken }
        }).then(function (r) {
            if (r.status === 401) throw new Error('Phiên đăng nhập đã hết hạn (401). Hãy đăng nhập lại.');
            if (!r.ok) throw new Error('Lỗi truy cập Google Drive API (HTTP ' + r.status + ') — hãy kiểm tra đã bật Google Drive API trong Google Cloud Console chưa.');
            return r.json();
        }).then(function (json) {
            var files = (json && Array.isArray(json.files)) ? json.files : [];
            return files[0] || null;
        });
    }

    var TVGoogleAuth = {
        init: function () {
            loadPersistedAuth();
            window.addEventListener('message', function (ev) {
                var d = ev && ev.data;
                if (!d || d.type !== 'tv-google-oauth-callback') return;
                if (d.accessToken && d.state && TVGoogleAuth._pendingState === d.state) {
                    TVGoogleAuth._pendingState = '';
                    cancelPendingAuth();
                    finalizeTokenLogin(d).then(function (u) {
                        if (typeof TVGoogleAuth._onPopupSuccess === 'function') {
                            TVGoogleAuth._onPopupSuccess(u);
                        }
                    }).catch(function (err) {
                        if (typeof TVGoogleAuth._onPopupError === 'function') {
                            TVGoogleAuth._onPopupError(err);
                        }
                    });
                }
            });
            return authState;
        },

        subscribe: function (fn) {
            if (typeof fn === 'function' && listeners.indexOf(fn) === -1) {
                listeners.push(fn);
            }
            return function () {
                listeners = listeners.filter(function (item) { return item !== fn; });
            };
        },

        getState: function () {
            return authState;
        },

        getUser: function () {
            return authState.user;
        },

        isSignedIn: function () {
            return !!(authState.user && (authState.accessToken || authState.refreshToken));
        },

        getRedirectUri: getCallbackRedirectUri,

        saveClientConfig: function (clientId, clientSecret) {
            authState.clientId = String(clientId || '').trim();
            authState.clientSecret = String(clientSecret || '').trim();
            savePersistedAuth();
            return authState;
        },

        cancelPendingAuth: cancelPendingAuth,

        /**
         * Official Google OAuth 2.0 Web Redirect/Popup Flow (via http://127.0.0.1:8123/oauth/callback)
         */
        startWebPopupLogin: function (clientIdOverride) {
            var cid = String(clientIdOverride || authState.clientId || '').trim();
            if (!cid) {
                return Promise.reject(new Error('Vui lòng nhập Google OAuth Client ID (*.apps.googleusercontent.com)'));
            }
            if (cid !== authState.clientId) {
                authState.clientId = cid;
                savePersistedAuth();
            }

            cancelPendingAuth();
            var sessionId = ++activeAuthSessionId;
            var proxyBase = (window.TVResolver && window.TVResolver.LOCAL_PROXY_BASE) || 'http://127.0.0.1:8123';

            var readyCheck = (window.TVResolver && typeof window.TVResolver.ensureProxyReady === 'function')
                ? window.TVResolver.ensureProxyReady(true)
                : Promise.resolve(true);

            return readyCheck.then(function (isUp) {
                if (!isUp) {
                    throw new Error('Cần bật dịch vụ Local Proxy (chạy start-pc-proxy.bat) để nhận OAuth Callback tại http://127.0.0.1:8123/oauth/callback');
                }
                var stateNonce = 'st_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
                TVGoogleAuth._pendingState = stateNonce;

                var authUrl = GOOGLE_AUTH_ENDPOINT +
                    '?client_id=' + encodeURIComponent(cid) +
                    '&redirect_uri=' + encodeURIComponent(getCallbackRedirectUri()) +
                    '&response_type=token' +
                    '&scope=' + encodeURIComponent(OAUTH_SCOPES) +
                    '&state=' + encodeURIComponent(stateNonce) +
                    '&include_granted_scopes=true' +
                    '&prompt=select_account';

                window.open(authUrl, 'tv_google_oauth_popup', 'width=520,height=660,menubar=no,toolbar=no');

                return new Promise(function (resolve, reject) {
                    TVGoogleAuth._onPopupSuccess = resolve;
                    TVGoogleAuth._onPopupError = reject;
                    var attempts = 0;
                    var maxAttempts = 90;

                    activePollTimer = setInterval(function () {
                        if (sessionId !== activeAuthSessionId) {
                            clearInterval(activePollTimer);
                            return;
                        }
                        attempts++;
                        if (attempts > maxAttempts) {
                            cancelPendingAuth();
                            reject(new Error('Quá thời gian chờ đăng nhập Google (120 giây)'));
                            return;
                        }

                        fetch(proxyBase + '/oauth/poll?state=' + encodeURIComponent(stateNonce))
                            .then(function (r) { return r.json(); })
                            .then(function (res) {
                                if (sessionId !== activeAuthSessionId || !res) return;
                                if (res.status === 'ok' && res.accessToken) {
                                    TVGoogleAuth._pendingState = '';
                                    cancelPendingAuth();
                                    finalizeTokenLogin(res).then(resolve).catch(reject);
                                } else if (res.status === 'error') {
                                    TVGoogleAuth._pendingState = '';
                                    cancelPendingAuth();
                                    reject(new Error('Google từ chối ủy quyền: ' + res.error));
                                }
                            })
                            .catch(function () {});
                    }, 1300);
                });
            });
        },

        /**
         * Official Google OAuth 2.0 for TV and Limited-Input Device Applications (RFC 8628)
         * Works natively on Samsung Smart TV (.wgt) via phone/PC activation at https://www.google.com/device
         */
        requestTvDeviceCode: function (clientIdOverride, clientSecretOverride) {
            var cid = String(clientIdOverride || authState.clientId || '').trim();
            var csec = String(clientSecretOverride !== undefined ? clientSecretOverride : (authState.clientSecret || '')).trim();
            if (!cid) {
                return Promise.reject(new Error('Vui lòng nhập Google OAuth Client ID (loại TVs and Limited Input devices)'));
            }
            authState.clientId = cid;
            authState.clientSecret = csec;
            savePersistedAuth();

            var body = encodeFormBody({
                client_id: cid,
                scope: OAUTH_SCOPES
            });

            return fetch(GOOGLE_DEVICE_CODE_ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: body
            }).then(function (r) {
                return r.json().then(function (json) {
                    if (!r.ok || !json || !json.device_code) {
                        var detail = (json && (json.error_description || json.error)) || ('HTTP ' + r.status);
                        throw new Error('Không tạo được mã kích hoạt TV (' + detail + '). Hãy chắc chắn Client ID thuộc loại "TVs and Limited Input devices".');
                    }
                    return {
                        deviceCode: json.device_code,
                        userCode: json.user_code,
                        verificationUrl: json.verification_url || json.verification_uri || 'https://www.google.com/device',
                        expiresIn: parseInt(json.expires_in || 1800, 10) || 1800,
                        interval: Math.max(4, parseInt(json.interval || 5, 10) || 5)
                    };
                });
            });
        },

        pollTvDeviceToken: function (deviceInfo) {
            if (!deviceInfo || !deviceInfo.deviceCode) {
                return Promise.reject(new Error('Thiếu mã thiết bị device_code'));
            }
            cancelPendingAuth();
            var sessionId = ++activeAuthSessionId;
            var intervalMs = (deviceInfo.interval || 5) * 1000;
            var deadline = Date.now() + ((deviceInfo.expiresIn || 900) * 1000);

            return new Promise(function (resolve, reject) {
                function tick() {
                    if (sessionId !== activeAuthSessionId) return;
                    if (Date.now() > deadline) {
                        cancelPendingAuth();
                        reject(new Error('Mã kích hoạt TV đã hết hạn. Vui lòng lấy mã mới.'));
                        return;
                    }

                    var body = encodeFormBody({
                        client_id: authState.clientId,
                        client_secret: authState.clientSecret || undefined,
                        device_code: deviceInfo.deviceCode,
                        grant_type: 'urn:ietf:params:oauth:grant-type:device_code'
                    });

                    fetch(GOOGLE_TOKEN_ENDPOINT, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: body
                    }).then(function (r) {
                        return r.json();
                    }).then(function (json) {
                        if (sessionId !== activeAuthSessionId) return;
                        if (json && json.access_token) {
                            cancelPendingAuth();
                            finalizeTokenLogin(json).then(resolve).catch(reject);
                            return;
                        }
                        var errCode = (json && json.error) || '';
                        if (errCode === 'authorization_pending') {
                            activePollTimer = setTimeout(tick, intervalMs);
                            return;
                        }
                        if (errCode === 'slow_down') {
                            intervalMs += 5000;
                            activePollTimer = setTimeout(tick, intervalMs);
                            return;
                        }
                        cancelPendingAuth();
                        reject(new Error('Xác thực TV bị từ chối hoặc lỗi (' + (json.error_description || errCode || 'Unknown') + ')'));
                    }).catch(function () {
                        if (sessionId === activeAuthSessionId) {
                            activePollTimer = setTimeout(tick, intervalMs);
                        }
                    });
                }

                activePollTimer = setTimeout(tick, intervalMs);
            });
        },

        uploadBackupToDrive: function () {
            if (!window.TVStorage || typeof window.TVStorage.exportBackupJson !== 'function') {
                return Promise.reject(new Error('Không tìm thấy module TVStorage'));
            }
            var payloadJson = window.TVStorage.exportBackupJson();
            var tokenUsed = '';

            return ensureValidAccessToken().then(function (token) {
                tokenUsed = token;
                return findDriveBackupFile(token);
            }).then(function (existingFile) {
                if (existingFile && existingFile.id) {
                    return existingFile.id;
                }
                return fetch(DRIVE_FILES_ENDPOINT, {
                    method: 'POST',
                    headers: {
                        'Authorization': 'Bearer ' + tokenUsed,
                        'Content-Type': 'application/json; charset=UTF-8'
                    },
                    body: JSON.stringify({
                        name: BACKUP_FILENAME,
                        parents: ['appDataFolder']
                    })
                }).then(function (r) {
                    if (!r.ok) throw new Error('Không thể khởi tạo file sao lưu trên Google Drive (HTTP ' + r.status + ')');
                    return r.json();
                }).then(function (created) {
                    return created.id;
                });
            }).then(function (fileId) {
                return fetch(DRIVE_UPLOAD_ENDPOINT + '/' + encodeURIComponent(fileId) + '?uploadType=media', {
                    method: 'PATCH',
                    headers: {
                        'Authorization': 'Bearer ' + tokenUsed,
                        'Content-Type': 'application/json; charset=UTF-8'
                    },
                    body: payloadJson
                });
            }).then(function (uploadRes) {
                if (!uploadRes.ok) {
                    throw new Error('Tải dữ liệu lên Google Drive thất bại (HTTP ' + uploadRes.status + ')');
                }
                authState.lastSyncAt = Date.now();
                savePersistedAuth();
                return authState.lastSyncAt;
            });
        },

        downloadBackupFromDrive: function () {
            var tokenUsed = '';
            return ensureValidAccessToken().then(function (token) {
                tokenUsed = token;
                return findDriveBackupFile(token);
            }).then(function (existingFile) {
                if (!existingFile || !existingFile.id) {
                    throw new Error('Chưa có bản sao lưu nào của TV Movie Browser trên tài khoản Google Drive này.');
                }
                return fetch(DRIVE_FILES_ENDPOINT + '/' + encodeURIComponent(existingFile.id) + '?alt=media', {
                    method: 'GET',
                    headers: { 'Authorization': 'Bearer ' + tokenUsed }
                });
            }).then(function (r) {
                if (!r.ok) throw new Error('Không thể tải bản sao lưu từ Google Drive (HTTP ' + r.status + ')');
                return r.text();
            }).then(function (rawJson) {
                var restored = window.TVStorage.importBackupJson(rawJson);
                authState.lastSyncAt = Date.now();
                savePersistedAuth();
                return restored;
            });
        },

        signOut: function () {
            cancelPendingAuth();
            var tok = authState.accessToken;
            authState.accessToken = '';
            authState.refreshToken = '';
            authState.expiresAt = 0;
            authState.user = null;
            savePersistedAuth();
            if (tok) {
                try {
                    fetch(GOOGLE_REVOKE_ENDPOINT + '?token=' + encodeURIComponent(tok), {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
                    }).catch(function () {});
                } catch (e) {}
            }
        }
    };

    window.TVGoogleAuth = TVGoogleAuth;
})(window);
