/**
 * TV Movie Browser — Optional Cloudflare Worker Cloud Proxy (Free Tier, 0 VND)
 *
 * Deploy (1-time, ~3 minutes):
 *   1. Log in to https://dash.cloudflare.com -> Workers & Pages -> Create Worker
 *   2. Paste this entire file and click Deploy
 *   3. Copy your Worker URL (e.g. https://tv-proxy.your-name.workers.dev)
 *   4. In TV Movie Browser -> Cài đặt -> Cloud Proxy / Cloudflare Worker, paste the URL
 */

const DEFAULT_UA =
    'Mozilla/5.0 (SMART-TV; LINUX; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) 108.0.5359.1/8.0 TV Safari/537.36';

function corsHeaders(extra) {
    return Object.assign(
        {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, HEAD, OPTIONS',
            'Access-Control-Allow-Headers': '*',
            'Access-Control-Expose-Headers': '*'
        },
        extra || {}
    );
}

function findMpegTsSyncOffset(bytes) {
    if (!bytes || bytes.length < 188) return 0;
    if (bytes[0] === 0x47 && (bytes.length < 189 || bytes[188] === 0x47)) return 0;
    if (bytes.length >= 8) {
        const tag = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
        if (tag === 'ftyp' || tag === 'styp' || tag === 'moof' || tag === 'sidx' || tag === 'mdat' || tag === 'emsg') {
            return 0;
        }
    }
    const maxScan = Math.min(bytes.length - 188, 8192);
    for (let i = 1; i <= maxScan; i++) {
        if (bytes[i] !== 0x47) continue;
        if (i + 376 < bytes.length) {
            if (bytes[i + 188] === 0x47 && bytes[i + 376] === 0x47) return i;
        } else if (i + 188 < bytes.length && bytes[i + 188] === 0x47) {
            return i;
        }
    }
    return 0;
}

function resolveHlsUri(baseUrl, rawUri) {
    const trimmed = String(rawUri || '').trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    try {
        return new URL(trimmed, baseUrl).href;
    } catch (e) {
        return trimmed;
    }
}

function buildEndpoint(workerOrigin, route, targetUrl, referer) {
    let out = workerOrigin + route + '?url=' + encodeURIComponent(targetUrl);
    if (referer) out += '&referer=' + encodeURIComponent(referer);
    return out;
}

function rewritePlaylist(m3u8Text, baseUrl, workerOrigin, referer) {
    const lines = String(m3u8Text || '').split(/\r?\n/);
    const out = [];
    let expectVariant = false;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) {
            out.push(lines[i]);
            continue;
        }
        if (line.charAt(0) === '#') {
            const upper = line.toUpperCase();
            if (upper.startsWith('#EXT-X-STREAM-INF')) expectVariant = true;
            if (line.includes('URI="')) {
                const isRaw = upper.startsWith('#EXT-X-KEY') || upper.startsWith('#EXT-X-MAP') ||
                    (upper.startsWith('#EXT-X-MEDIA') && upper.includes('TYPE=SUBTITLES'));
                out.push(
                    line.replace(/URI="([^"]+)"/gi, function (m, uriVal) {
                        const abs = resolveHlsUri(baseUrl, uriVal);
                        if (!/^https?:\/\//i.test(abs)) return m;
                        return 'URI="' + buildEndpoint(workerOrigin, isRaw ? '/raw' : '/hls.m3u8', abs, referer) + '"';
                    })
                );
            } else {
                out.push(line);
            }
            continue;
        }
        const absUri = resolveHlsUri(baseUrl, line);
        const isPlaylist = expectVariant || /\.m3u8(\?|#|$)/i.test(absUri);
        expectVariant = false;
        if (!/^https?:\/\//i.test(absUri)) {
            out.push(line);
            continue;
        }
        out.push(buildEndpoint(workerOrigin, isPlaylist ? '/hls.m3u8' : '/hls-seg.ts', absUri, referer));
    }
    return out.join('\n');
}

function buildUpstreamHeaders(targetUrl, referer, accept) {
    const parsed = new URL(targetUrl);
    const effRef = referer || (parsed.origin + '/');
    let effOrigin = parsed.origin;
    try {
        if (effRef) effOrigin = new URL(effRef).origin;
    } catch (e) {}
    return {
        'User-Agent': DEFAULT_UA,
        'Referer': effRef,
        'Origin': effOrigin,
        'Accept': accept || '*/*'
    };
}

export default {
    async fetch(request) {
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: corsHeaders() });
        }

        const reqUrl = new URL(request.url);
        const pathname = reqUrl.pathname;

        if (pathname === '/health' || pathname === '/') {
            return new Response(
                JSON.stringify({ status: 'ok', service: 'tv-movie-cf-worker' }),
                { status: 200, headers: corsHeaders({ 'Content-Type': 'application/json; charset=utf-8' }) }
            );
        }

        const targetUrl = reqUrl.searchParams.get('url') || '';
        const referer = reqUrl.searchParams.get('referer') || '';
        if (!/^https?:\/\//i.test(targetUrl)) {
            return new Response(
                JSON.stringify({ status: 'error', message: 'Missing or invalid url parameter' }),
                { status: 400, headers: corsHeaders({ 'Content-Type': 'application/json; charset=utf-8' }) }
            );
        }

        if (pathname === '/hls.m3u8' || pathname === '/hls') {
            const upstream = await fetch(targetUrl, {
                headers: buildUpstreamHeaders(targetUrl, referer, 'application/vnd.apple.mpegurl, text/plain, */*'),
                redirect: 'follow'
            });
            const text = await upstream.text();
            if (!upstream.ok || !text.includes('#EXTM3U')) {
                return new Response(text, {
                    status: upstream.status,
                    headers: corsHeaders({ 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
                });
            }
            const effRef = referer || (new URL(targetUrl).origin + '/');
            const rewritten = rewritePlaylist(text, upstream.url || targetUrl, reqUrl.origin, effRef);
            return new Response(rewritten, {
                status: 200,
                headers: corsHeaders({ 'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8', 'Cache-Control': 'no-cache' })
            });
        }

        if (pathname === '/hls-seg.ts' || pathname === '/hls-seg') {
            const upstream = await fetch(targetUrl, {
                headers: buildUpstreamHeaders(targetUrl, referer, '*/*'),
                redirect: 'follow'
            });
            const rawBuf = new Uint8Array(await upstream.arrayBuffer());
            const offset = findMpegTsSyncOffset(rawBuf);
            const outBuf = offset > 0 ? rawBuf.subarray(offset) : rawBuf;
            const isTs = outBuf.length > 0 && outBuf[0] === 0x47;
            return new Response(outBuf, {
                status: upstream.status,
                headers: corsHeaders({
                    'Content-Type': isTs ? 'video/mp2t' : (upstream.headers.get('content-type') || 'application/octet-stream')
                })
            });
        }

        if (pathname === '/raw') {
            const init = {
                method: request.method,
                headers: buildUpstreamHeaders(targetUrl, referer, request.headers.get('accept') || '*/*'),
                redirect: 'follow'
            };
            if (request.method !== 'GET' && request.method !== 'HEAD') {
                init.body = await request.arrayBuffer();
            }
            const upstream = await fetch(targetUrl, init);
            return new Response(upstream.body, {
                status: upstream.status,
                headers: corsHeaders({
                    'Content-Type': upstream.headers.get('content-type') || 'application/octet-stream'
                })
            });
        }

        return new Response(JSON.stringify({ status: 'not_found' }), {
            status: 404,
            headers: corsHeaders({ 'Content-Type': 'application/json; charset=utf-8' })
        });
    }
};
