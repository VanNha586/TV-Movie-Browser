'use strict';

/**
 * TV Movie Browser — OTA Manifest Generator & Live LAN Update Server
 * Zero external dependencies. Compatible with Node.js 6+ through Node 26+.
 *
 * Commands:
 *   node tools/ota-tool.js manifest [--bump] [--notes "Nội dung cập nhật"]
 *   node tools/ota-tool.js serve [--port 8124]
 */

var fs = require('fs');
var path = require('path');
var http = require('http');
var os = require('os');
var urlMod = require('url');
var childProcess = require('child_process');

var TVOTA = require('../js/ota.js');

var ROOT_DIR = path.resolve(__dirname, '..');
var DEFAULT_PORT = TVOTA.DEFAULT_LAN_PORT || 8124;

function readConfigXmlVersion(rootDir) {
    var xmlPath = path.join(rootDir || ROOT_DIR, 'config.xml');
    var xml = fs.readFileSync(xmlPath, 'utf8');
    var m = xml.match(/<widget\b[^>]*\bversion=["']([^"']+)["']/i);
    return m ? m[1].trim() : TVOTA.FACTORY_VERSION;
}

function incrementPatchSemver(verStr) {
    var clean = String(verStr || '1.3.0').trim().replace(/^v/i, '');
    var parts = clean.split('.');
    while (parts.length < 3) parts.push('0');
    var lastIdx = parts.length - 1;
    var patchNum = parseInt(parts[lastIdx], 10);
    parts[lastIdx] = String((isNaN(patchNum) ? 0 : patchNum) + 1);
    return parts.join('.');
}

function bumpPatchVersion(rootDir, explicitVersion) {
    var baseDir = rootDir || ROOT_DIR;
    var xmlPath = path.join(baseDir, 'config.xml');
    var otaJsPath = path.join(baseDir, 'js', 'ota.js');

    var curVer = readConfigXmlVersion(baseDir);
    var nextVer = explicitVersion || incrementPatchSemver(curVer);

    var xml = fs.readFileSync(xmlPath, 'utf8');
    var updatedXml = xml.replace(/(<widget\b[^>]*\bversion=["'])([^"']+)(["'])/i, '$1' + nextVer + '$3');
    fs.writeFileSync(xmlPath, updatedXml, 'utf8');

    if (fs.existsSync(otaJsPath)) {
        var otaCode = fs.readFileSync(otaJsPath, 'utf8');
        var updatedOta = otaCode.replace(/(var\s+CODE_VERSION\s*=\s*['"])([^'"]+)(['"]\s*;)/, '$1' + nextVer + '$3');
        fs.writeFileSync(otaJsPath, updatedOta, 'utf8');
    }

    return { previousVersion: curVer, nextVersion: nextVer };
}

function getLatestGitSubject(rootDir) {
    try {
        var out = childProcess.execSync('git log -1 --pretty=%s', {
            cwd: rootDir || ROOT_DIR,
            stdio: ['ignore', 'pipe', 'ignore']
        });
        return String(out || '').trim();
    } catch (e) {
        return '';
    }
}

function buildLivePackage(options) {
    var opts = options || {};
    var baseDir = opts.rootDir || ROOT_DIR;
    var version = opts.version || readConfigXmlVersion(baseDir);
    var filesMap = {};
    var fileHashes = {};
    var list = TVOTA.OTA_BUNDLE_FILES;

    for (var i = 0; i < list.length; i++) {
        var rel = list[i];
        var abs = path.join(baseDir, rel);
        if (fs.existsSync(abs)) {
            var content = fs.readFileSync(abs, 'utf8');
            filesMap[rel] = content;
            fileHashes[rel] = TVOTA.fnv1aHex(content);
        }
    }

    var fingerprint = TVOTA.computeBundleFingerprint(filesMap);
    var releasedAt = opts.releasedAt || new Date().toISOString();
    var notes = opts.notes !== undefined ? String(opts.notes) : (getLatestGitSubject(baseDir) || ('Bản cập nhật v' + version));
    var buildId = version + '-' + fingerprint;

    var manifest = {
        version: version,
        buildId: buildId,
        fingerprint: fingerprint,
        releasedAt: releasedAt,
        notes: notes,
        hasBundle: Boolean(opts.hasBundle),
        fileHashes: fileHashes
    };

    var bundle = {
        version: version,
        buildId: buildId,
        fingerprint: fingerprint,
        releasedAt: releasedAt,
        notes: notes,
        files: filesMap
    };

    return {
        manifest: manifest,
        bundle: bundle
    };
}

function writeManifestFile(options) {
    var opts = options || {};
    var baseDir = opts.rootDir || ROOT_DIR;
    if (opts.bump) {
        bumpPatchVersion(baseDir, opts.version);
    }
    var pkg = buildLivePackage({
        rootDir: baseDir,
        notes: opts.notes,
        hasBundle: false
    });
    var otaDir = path.join(baseDir, 'ota');
    if (!fs.existsSync(otaDir)) {
        fs.mkdirSync(otaDir);
    }
    var outPath = path.join(otaDir, 'manifest.json');
    fs.writeFileSync(outPath, JSON.stringify(pkg.manifest, null, 2) + '\n', 'utf8');
    return {
        manifestPath: outPath,
        manifest: pkg.manifest
    };
}

function listLocalLanIps() {
    var nets = os.networkInterfaces ? os.networkInterfaces() : {};
    var ips = [];
    var names = Object.keys(nets);
    for (var i = 0; i < names.length; i++) {
        var list = nets[names[i]] || [];
        for (var j = 0; j < list.length; j++) {
            var item = list[j];
            var fam = item.family;
            var isV4 = (fam === 'IPv4' || fam === 4);
            if (isV4 && !item.internal && item.address) {
                ips.push(item.address);
            }
        }
    }
    return ips;
}

function startLanOtaServer(options, callback) {
    var opts = options || {};
    var baseDir = opts.rootDir || ROOT_DIR;
    var port = (typeof opts.port === 'number') ? opts.port : DEFAULT_PORT;
    var host = opts.host || '0.0.0.0';

    var allowedFiles = { 'config.xml': 'application/xml; charset=utf-8' };
    for (var i = 0; i < TVOTA.OTA_BUNDLE_FILES.length; i++) {
        var f = TVOTA.OTA_BUNDLE_FILES[i];
        var mime = 'text/plain; charset=utf-8';
        if (/\.html$/i.test(f)) mime = 'text/html; charset=utf-8';
        else if (/\.css$/i.test(f)) mime = 'text/css; charset=utf-8';
        else if (/\.js$/i.test(f)) mime = 'application/javascript; charset=utf-8';
        allowedFiles[f] = mime;
    }

    var srv = http.createServer(function (req, res) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Cache-Control');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

        if (req.method === 'OPTIONS') {
            res.writeHead(204);
            res.end();
            return;
        }

        var pathname = '/';
        try {
            pathname = decodeURIComponent(urlMod.parse(req.url || '/').pathname || '/');
        } catch (e) {}

        if (pathname === '/health' || pathname === '/') {
            var healthPkg = buildLivePackage({ rootDir: baseDir, hasBundle: true, notes: opts.notes });
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({
                status: 'ok',
                service: 'tv-movie-ota-lan-server',
                version: healthPkg.manifest.version,
                buildId: healthPkg.manifest.buildId,
                fingerprint: healthPkg.manifest.fingerprint
            }));
            return;
        }

        if (pathname === '/ota/manifest.json') {
            var manPkg = buildLivePackage({
                rootDir: baseDir,
                hasBundle: true,
                notes: opts.notes || 'Bản cập nhật trực tiếp từ Máy tính (Mạng LAN)'
            });
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify(manPkg.manifest, null, 2));
            return;
        }

        if (pathname === '/ota/bundle.json') {
            var bunPkg = buildLivePackage({
                rootDir: baseDir,
                hasBundle: true,
                notes: opts.notes || 'Bản cập nhật trực tiếp từ Máy tính (Mạng LAN)'
            });
            console.log('[TV-OTA-LAN] Sending live OTA bundle v' + bunPkg.bundle.version + ' (' + bunPkg.bundle.fingerprint + ') to TV ' + (req.socket && req.socket.remoteAddress));
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify(bunPkg.bundle));
            return;
        }

        var relKey = pathname.replace(/^\/+/, '');
        if (Object.prototype.hasOwnProperty.call(allowedFiles, relKey)) {
            var absFile = path.join(baseDir, relKey);
            if (fs.existsSync(absFile)) {
                res.writeHead(200, { 'Content-Type': allowedFiles[relKey] });
                res.end(fs.readFileSync(absFile, 'utf8'));
                return;
            }
        }

        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ status: 'not_found', path: pathname }));
    });

    srv.listen(port, host, function () {
        var boundPort = (srv.address() && srv.address().port) || port;
        if (!opts.quiet) {
            var ips = listLocalLanIps();
            var pkgInfo = buildLivePackage({ rootDir: baseDir, hasBundle: true });
            console.log('==================================================================');
            console.log('  TV MOVIE BROWSER — MAY CHU CAP NHAT NHANH QUA MANG LAN (OTA)');
            console.log('==================================================================');
            console.log('  Phien ban hien tai : v' + pkgInfo.manifest.version + ' (Hash: ' + pkgInfo.manifest.fingerprint + ')');
            if (ips.length > 0) {
                console.log('  Nhap 1 trong cac dia chi IP nay vao muc Cap nhat tren TV Samsung:');
                for (var k = 0; k < ips.length; k++) {
                    console.log('    ->  ' + ips[k] + ':' + boundPort + '   (hoac chi can nhap: ' + ips[k] + ')');
                }
            } else {
                console.log('  Dang lang nghe tren cong: http://127.0.0.1:' + boundPort);
            }
            console.log('------------------------------------------------------------------');
            console.log('  Moi thay doi code tren PC se duoc TV tai truc tiep ngay khi bam');
            console.log('  "Cap nhat nhanh tu PC (Mang LAN)" ma khong can nap lai file .wgt!');
            console.log('==================================================================');
        }
        if (callback) callback(null, srv);
    });

    srv.on('error', function (err) {
        if (callback) callback(err);
        else console.error('[TV-OTA-LAN] Server error:', err);
    });

    return srv;
}

function parseCliArgs(argv) {
    var out = { cmd: 'manifest', bump: false, notes: undefined, port: DEFAULT_PORT };
    if (argv.length > 0 && argv[0].indexOf('--') !== 0) {
        out.cmd = argv[0];
    }
    for (var i = 0; i < argv.length; i++) {
        var a = argv[i];
        if (a === '--bump' || a === '-b') {
            out.bump = true;
        } else if ((a === '--notes' || a === '-n') && argv[i + 1]) {
            out.notes = argv[++i];
        } else if ((a === '--port' || a === '-p') && argv[i + 1]) {
            out.port = parseInt(argv[++i], 10) || DEFAULT_PORT;
        }
    }
    return out;
}

if (require.main === module) {
    var cli = parseCliArgs(process.argv.slice(2));
    if (cli.cmd === 'serve') {
        startLanOtaServer({ port: cli.port });
    } else {
        var res = writeManifestFile({ bump: cli.bump, notes: cli.notes });
        console.log('[TV-OTA] Updated ota/manifest.json -> v' + res.manifest.version + ' (buildId: ' + res.manifest.buildId + ')');
    }
}

module.exports = {
    readConfigXmlVersion: readConfigXmlVersion,
    incrementPatchSemver: incrementPatchSemver,
    bumpPatchVersion: bumpPatchVersion,
    buildLivePackage: buildLivePackage,
    writeManifestFile: writeManifestFile,
    startLanOtaServer: startLanOtaServer
};
