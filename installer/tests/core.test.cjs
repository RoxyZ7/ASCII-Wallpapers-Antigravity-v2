'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const core = require('../lib/core.cjs');

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function buildSyntheticAsar(filesMap) {
  const header = { files: {} };
  const chunks = [];
  let offset = 0;

  for (const [relPath, content] of Object.entries(filesMap)) {
    const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const parts = relPath.split('/');
    let node = header.files;
    for (let i = 0; i < parts.length - 1; i++) {
      node[parts[i]] = node[parts[i]] || { files: {} };
      node = node[parts[i]].files;
    }
    const blockSize = 4194304;
    const blocks = [];
    for (let i = 0; i < buf.length; i += blockSize) {
      blocks.push(sha256(buf.subarray(i, i + blockSize)));
    }
    node[parts[parts.length - 1]] = {
      size: buf.length,
      offset: String(offset),
      integrity: {
        algorithm: 'SHA256',
        hash: sha256(buf),
        blockSize,
        blocks
      }
    };
    offset += buf.length;
    chunks.push(buf);
  }

  const json = Buffer.from(JSON.stringify(header), 'utf8');
  const padded = Math.ceil((4 + json.length) / 4) * 4;
  const head = Buffer.alloc(4 + padded);
  head.writeUInt32LE(padded, 0);
  head.writeUInt32LE(json.length, 4);
  json.copy(head, 8);
  const size = Buffer.alloc(8);
  size.writeUInt32LE(4, 0);
  size.writeUInt32LE(head.length, 4);
  return Buffer.concat([size, head, ...chunks]);
}

function createFakeAppFixture(rootDir) {
  const resourcesDir = path.join(rootDir, 'resources');
  fs.mkdirSync(resourcesDir, { recursive: true });

  // Fake executable with Electron fuse sentinel and fuse 4 = '0' (disabled)
  const sentinel = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX', 'latin1');
  const fusePayload = Buffer.from([1, 6, ...Buffer.from('000000', 'latin1')]);
  fs.writeFileSync(path.join(rootDir, 'antigravity'), Buffer.concat([Buffer.from('ELF'), sentinel, fusePayload]));

  const asarBytes = buildSyntheticAsar({
    'package.json': JSON.stringify({
      name: 'antigravity',
      productName: 'Antigravity',
      version: '2.31.2',
      main: 'dist/main.js'
    }),
    'dist/preload.js':
      'const electron_1 = require("electron");\n' +
      'const electronNativeAPI = {};\n' +
      'function onAgents(){ return \'agent:update-active-count\'; }\n',
    'dist/main.js': 'const { app } = require("electron");\n'
  });

  const asarPath = path.join(resourcesDir, 'app.asar');
  fs.writeFileSync(asarPath, asarBytes);
  return { asarPath, asarBytes };
}

test('shell and platform escaping helpers handle quotes and backslashes', () => {
  assert.equal(core.shellQuote("/Applications/Bob's App/app.asar"), "'/Applications/Bob'\\''s App/app.asar'");
  assert.equal(core.escapeAppleScriptString('echo "hi" \\ test'), 'echo \\"hi\\" \\\\ test');
  assert.equal(core.escapePowerShellSingleQuoted("C:\\Bob's\\run.cmd"), "C:\\Bob''s\\run.cmd");
  assert.equal(core.isPermissionFailure('Permission denied writing to /Applications/Antigravity.app'), true);
  assert.equal(core.isPermissionFailure('EACCES: permission denied'), true);
  assert.equal(core.isPermissionFailure('Installed ASCII wallpapers'), false);
});

test('getAppLaunchTarget resolves macOS .app, Windows .exe, and Linux binary', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-gui-launch-'));
  try {
    // macOS bundle
    const macApp = path.join(tmp, 'Antigravity.app');
    const macAsar = path.join(macApp, 'Contents', 'Resources', 'app.asar');
    fs.mkdirSync(path.dirname(macAsar), { recursive: true });
    fs.writeFileSync(macAsar, '');
    assert.equal(core.getAppLaunchTarget(macAsar, 'darwin'), macApp);

    // Windows install
    const winDir = path.join(tmp, 'win-app');
    const winExe = path.join(winDir, 'Antigravity.exe');
    const winAsar = path.join(winDir, 'resources', 'app.asar');
    fs.mkdirSync(path.dirname(winAsar), { recursive: true });
    fs.writeFileSync(winExe, '');
    fs.writeFileSync(winAsar, '');
    assert.equal(core.getAppLaunchTarget(winAsar, 'win32'), winExe);

    // Linux install
    const linDir = path.join(tmp, 'lin-app');
    const linBin = path.join(linDir, 'antigravity');
    const linAsar = path.join(linDir, 'resources', 'app.asar');
    fs.mkdirSync(path.dirname(linAsar), { recursive: true });
    fs.writeFileSync(linBin, '');
    fs.writeFileSync(linAsar, '');
    assert.equal(core.getAppLaunchTarget(linAsar, 'linux'), linBin);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('detectStatus reports not found for missing path', async () => {
  const status = await core.detectStatus('/nonexistent/antigravity/path/app.asar', {
    skipProcessCheck: true
  });
  assert.equal(status.found, false);
  assert.equal(status.state, 'not found');
  assert.equal(status.canInstall, false);
  assert.equal(status.canRestore, false);
});

test('full lifecycle: detect -> verify -> install -> detect -> restore -> detect', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-gui-e2e-'));
  const repoRoot = path.resolve(__dirname, '..', '..');
  try {
    const { asarPath, asarBytes } = createFakeAppFixture(tmp);

    // 1. Initial status
    const s1 = await core.detectStatus(asarPath, {
      payloadDir: repoRoot,
      skipProcessCheck: true
    });
    assert.equal(s1.found, true);
    assert.equal(s1.state, 'not installed');
    assert.equal(s1.version, '2.31.2');
    assert.deepEqual(s1.errors, []);
    assert.equal(s1.canInstall, true);
    assert.equal(s1.canVerify, true);
    assert.equal(s1.canRestore, false);

    // 2. Verify (dry-run)
    const verifyRes = await core.runAction('verify', asarPath, {
      payloadDir: repoRoot,
      disableElevation: true
    });
    assert.equal(verifyRes.ok, true);
    assert.match(verifyRes.message, /verified/i);
    assert.equal(sha256(fs.readFileSync(asarPath)), sha256(asarBytes));

    // 3. Install
    const installRes = await core.runAction('install', asarPath, {
      payloadDir: repoRoot,
      disableElevation: true
    });
    assert.equal(installRes.ok, true);
    assert.match(installRes.message, /Installed ASCII wallpapers/i);
    assert.notEqual(sha256(fs.readFileSync(asarPath)), sha256(asarBytes));

    // 4. Post-install status
    const s2 = await core.detectStatus(asarPath, {
      payloadDir: repoRoot,
      skipProcessCheck: true
    });
    assert.equal(s2.state, 'installed');
    assert.equal(s2.hasBackup, true);
    assert.equal(s2.canRestore, true);
    assert.equal(s2.canInstall, true);

    // 5. Restore / Uninstall
    const restoreRes = await core.runAction('restore', asarPath, {
      payloadDir: repoRoot,
      disableElevation: true
    });
    assert.equal(restoreRes.ok, true);
    assert.match(restoreRes.message, /restored/i);
    assert.equal(sha256(fs.readFileSync(asarPath)), sha256(asarBytes));

    // 6. Post-restore status
    const s3 = await core.detectStatus(asarPath, {
      payloadDir: repoRoot,
      skipProcessCheck: true
    });
    assert.equal(s3.state, 'not installed');
    assert.equal(s3.canRestore, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
