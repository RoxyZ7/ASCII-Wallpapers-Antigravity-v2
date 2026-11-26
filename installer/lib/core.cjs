'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function isFile(p) {
  try {
    return Boolean(p) && fs.existsSync(p) && fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function isWritableDir(dirPath) {
  try {
    fs.accessSync(dirPath, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function getPayloadDir(options = {}) {
  if (options.payloadDir) return options.payloadDir;
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'payload') : null,
    path.resolve(__dirname, '..', 'payload'),
    path.resolve(__dirname, '..', '..')
  ].filter(Boolean);

  for (const dir of candidates) {
    if (isFile(path.join(dir, 'manage-wallpapers.cjs'))) {
      return dir;
    }
  }
  return path.resolve(__dirname, '..', '..');
}

function loadManager(payloadDir) {
  const managerPath = path.join(payloadDir, 'manage-wallpapers.cjs');
  // eslint-disable-next-line import/no-dynamic-require, global-require
  return require(managerPath);
}

function getAppLaunchTarget(archivePath, platform = process.platform) {
  if (!archivePath) return '';
  if (platform === 'darwin') {
    // .../Antigravity.app/Contents/Resources/app.asar -> .../Antigravity.app
    const resourcesDir = path.dirname(archivePath);
    const contentsDir = path.dirname(resourcesDir);
    const appBundle = path.dirname(contentsDir);
    if (appBundle.endsWith('.app') && fs.existsSync(appBundle)) {
      return appBundle;
    }
    return '';
  }
  const appDir = path.dirname(path.dirname(archivePath));
  if (platform === 'win32') {
    const exe = path.join(appDir, 'Antigravity.exe');
    return isFile(exe) ? exe : '';
  }
  const linuxBin = [
    path.join(appDir, 'antigravity'),
    path.join(appDir, 'Antigravity')
  ].find(isFile);
  return linuxBin || '';
}

function shellQuote(arg) {
  return `'${String(arg).replace(/'/g, "'\\''")}'`;
}

function escapeAppleScriptString(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function escapePowerShellSingleQuoted(str) {
  return String(str).replace(/'/g, "''");
}

async function isAntigravityRunning(archivePath, platform = process.platform) {
  try {
    if (platform === 'darwin') {
      const { stdout } = await execFileAsync('pgrep', ['-f', 'Antigravity\\.app/Contents/MacOS/'], {
        timeout: 3000
      });
      const pids = stdout
        .split(/\s+/)
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0 && n !== process.pid);
      return pids.length > 0;
    }
    if (platform === 'win32') {
      const { stdout } = await execFileAsync(
        'tasklist',
        ['/FI', 'IMAGENAME eq Antigravity.exe', '/NH'],
        { timeout: 3000 }
      );
      return /Antigravity\.exe/i.test(stdout);
    }
    // Linux
    const launchTarget = getAppLaunchTarget(archivePath, platform);
    const pattern = launchTarget
      ? launchTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      : '(^|/)antigravity(\\s|$)';
    const { stdout } = await execFileAsync('pgrep', ['-f', pattern], { timeout: 3000 });
    const pids = stdout
      .split(/\s+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0 && n !== process.pid);
    return pids.length > 0;
  } catch {
    // pgrep exits with code 1 when no process matches
    return false;
  }
}

async function quitAntigravity(archivePath, platform = process.platform) {
  try {
    if (platform === 'darwin') {
      await execFileAsync('osascript', ['-e', 'tell application "Antigravity" to quit'], {
        timeout: 5000
      });
    } else if (platform === 'win32') {
      await execFileAsync('taskkill', ['/IM', 'Antigravity.exe'], { timeout: 5000 });
    } else {
      const launchTarget = getAppLaunchTarget(archivePath, platform);
      if (launchTarget) {
        await execFileAsync('pkill', ['-TERM', '-f', launchTarget], { timeout: 5000 });
      }
    }
  } catch {
    // Ignore errors if the app already exited
  }

  // Wait up to 4 seconds for Antigravity to finish exiting
  for (let i = 0; i < 16; i++) {
    await new Promise((r) => setTimeout(r, 250));
    if (!(await isAntigravityRunning(archivePath, platform))) {
      return { stopped: true };
    }
  }
  return { stopped: !(await isAntigravityRunning(archivePath, platform)) };
}

function readReceiptSafe(receiptPath) {
  if (!isFile(receiptPath)) return { receipt: null, receiptError: null };
  try {
    const parsed = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { receipt: null, receiptError: `Corrupt wallpaper receipt at ${receiptPath}` };
    }
    return { receipt: parsed, receiptError: null };
  } catch {
    return { receipt: null, receiptError: `Corrupt wallpaper receipt at ${receiptPath}` };
  }
}

async function detectStatus(customPath = '', options = {}) {
  const platform = options.platform || process.platform;
  const payloadDir = getPayloadDir(options);
  const manager = loadManager(payloadDir);

  const archivePath = manager.resolveArchive(customPath || undefined);
  const found = isFile(archivePath);
  const launchTarget = found ? getAppLaunchTarget(archivePath, platform) : '';
  const appRunning = found && !options.skipProcessCheck
    ? await isAntigravityRunning(archivePath, platform)
    : false;

  if (!found) {
    return {
      found: false,
      platform,
      archivePath: archivePath || '',
      launchTarget: '',
      appRunning: false,
      requiresElevation: false,
      version: null,
      verified: false,
      state: 'not found',
      installedAt: null,
      lastInstalledVersion: null,
      hasBackup: false,
      errors: [
        archivePath
          ? `Antigravity was not found at ${archivePath}`
          : 'Antigravity installation was not found in default locations.'
      ],
      warnings: [],
      canInstall: false,
      canVerify: false,
      canRestore: false
    };
  }

  const appDir = path.dirname(path.dirname(archivePath));
  const backupPath = `${archivePath}.ascii-wallpapers.backup`;
  const receiptPath = `${archivePath}.ascii-wallpapers.json`;
  const requiresElevation = !isWritableDir(path.dirname(archivePath));
  const hasBackup = isFile(backupPath);

  const current = fs.readFileSync(archivePath);
  const digest = sha256(current);
  const { receipt, receiptError } = readReceiptSafe(receiptPath);

  if (receiptError) {
    return {
      found: true,
      platform,
      archivePath,
      launchTarget,
      appRunning,
      requiresElevation,
      version: 'unknown',
      verified: false,
      state: 'error',
      installedAt: null,
      lastInstalledVersion: null,
      hasBackup,
      errors: [receiptError],
      warnings: [],
      canInstall: false,
      canVerify: false,
      canRestore: false
    };
  }

  let original = current;
  let state = 'not installed';
  const extraErrors = [];

  if (receipt && digest === receipt.patched) {
    if (!hasBackup) {
      extraErrors.push('Wallpapers are installed, but the backup file is missing.');
    } else {
      original = fs.readFileSync(backupPath);
      if (sha256(original) !== receipt.original) {
        extraErrors.push('Original backup checksum does not match the receipt.');
      }
    }
    state = 'installed';
  } else if (receipt && digest !== receipt.original) {
    state = 'removed by an app update';
  }

  let report = { version: 'unknown', verified: false, errors: [], warnings: [] };
  if (extraErrors.length === 0) {
    try {
      const script =
        fs.readFileSync(path.join(payloadDir, 'wallpaper-scenes.js'), 'utf8') +
        '\n' +
        fs.readFileSync(path.join(payloadDir, 'ascii-wallpapers.js'), 'utf8');
      const mainScript = fs.readFileSync(path.join(payloadDir, 'wallpapers-main.js'), 'utf8');
      report = manager.inspect(original, script, mainScript, appDir);
    } catch (err) {
      extraErrors.push(err.message || String(err));
    }
  }

  const errors = [...extraErrors, ...report.errors];
  const warnings = [...report.warnings];
  const canRestore = Boolean(
    receipt && hasBackup && (digest === receipt.patched || digest === receipt.original)
  );

  return {
    found: true,
    platform,
    archivePath,
    launchTarget,
    appRunning,
    requiresElevation,
    version: report.version || receipt?.version || 'unknown',
    verified: Boolean(report.verified),
    state,
    installedAt: receipt?.installedAt || null,
    lastInstalledVersion: receipt?.version || null,
    hasBackup,
    errors,
    warnings,
    canInstall: errors.length === 0,
    canVerify: errors.length === 0,
    canRestore: state === 'installed' && canRestore
  };
}

function isPermissionFailure(output) {
  return /Permission denied writing to|EACCES|EPERM/i.test(output || '');
}

function runCliChild(cliScriptPath, action, archivePath, options = {}) {
  return new Promise((resolve) => {
    const execPath = options.execPath || process.execPath;
    const args = [cliScriptPath, action];
    if (archivePath) args.push(archivePath);

    const env = { ...process.env };
    if (process.versions.electron || options.forceElectronRunAsNode) {
      env.ELECTRON_RUN_AS_NODE = '1';
    }

    const child = spawn(execPath, args, {
      cwd: path.dirname(cliScriptPath),
      env,
      windowsHide: true
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      resolve({ code: 1, stdout, stderr: stderr || err.message });
    });
    child.on('close', (code) => {
      resolve({ code: code ?? 1, stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

async function runCliElevated(cliScriptPath, action, archivePath, options = {}) {
  const platform = options.platform || process.platform;
  const execPath = options.execPath || process.execPath;

  if (platform === 'darwin') {
    const cmdParts = [
      'ELECTRON_RUN_AS_NODE=1',
      shellQuote(execPath),
      shellQuote(cliScriptPath),
      shellQuote(action)
    ];
    if (archivePath) cmdParts.push(shellQuote(archivePath));
    const shellCmd = `${cmdParts.join(' ')} 2>&1`;
    const appleScript = `do shell script "${escapeAppleScriptString(shellCmd)}" with administrator privileges`;
    try {
      const { stdout, stderr } = await execFileAsync('osascript', ['-e', appleScript], {
        timeout: 120000
      });
      return { code: 0, stdout: (stdout || '').trim(), stderr: (stderr || '').trim(), elevated: true };
    } catch (err) {
      const msg = (err.stderr || err.stdout || err.message || '').trim();
      const canceled = /User canceled|-128/i.test(msg);
      return {
        code: canceled ? 128 : (err.code || 1),
        stdout: '',
        stderr: canceled ? 'Administrator authentication was canceled.' : msg,
        elevated: true,
        canceled
      };
    }
  }

  if (platform === 'linux') {
    const pkArgs = ['env', 'ELECTRON_RUN_AS_NODE=1', execPath, cliScriptPath, action];
    if (archivePath) pkArgs.push(archivePath);
    try {
      const { stdout, stderr } = await execFileAsync('pkexec', pkArgs, { timeout: 120000 });
      return { code: 0, stdout: (stdout || '').trim(), stderr: (stderr || '').trim(), elevated: true };
    } catch (err) {
      const msg = (err.stderr || err.stdout || err.message || '').trim();
      const canceled = err.code === 126 || err.code === 127 || /dismissed|not authorized/i.test(msg);
      return {
        code: err.code || 1,
        stdout: (err.stdout || '').trim(),
        stderr: canceled
          ? 'Administrator authentication was canceled or pkexec is unavailable.'
          : msg,
        elevated: true,
        canceled
      };
    }
  }

  if (platform === 'win32') {
    const tmpBase = path.join(
      os.tmpdir(),
      `ascii-wallpapers-elevated-${process.pid}-${Date.now()}`
    );
    const outFile = `${tmpBase}.log`;
    const scriptFile = `${tmpBase}.cmd`;
    const quotedArgs = [cliScriptPath, action, ...(archivePath ? [archivePath] : [])]
      .map((a) => `"${String(a).replace(/"/g, '""')}"`)
      .join(' ');
    const cmdContent = [
      '@echo off',
      'set ELECTRON_RUN_AS_NODE=1',
      `"${execPath.replace(/"/g, '""')}" ${quotedArgs} > "${outFile}" 2>&1`,
      'exit /b %ERRORLEVEL%'
    ].join('\r\n');

    fs.writeFileSync(scriptFile, cmdContent, 'utf8');
    try {
      const psCmd = `$p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c','${escapePowerShellSingleQuoted(scriptFile)}' -Verb RunAs -WindowStyle Hidden -Wait -PassThru; exit $p.ExitCode`;
      const result = await new Promise((resolve) => {
        execFile(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', psCmd],
          { timeout: 120000, windowsHide: true },
          (err, stdout, stderr) => {
            const log = isFile(outFile) ? fs.readFileSync(outFile, 'utf8').trim() : '';
            if (err) {
              const canceled = /canceled by the user|1223/i.test(stderr || err.message || '');
              resolve({
                code: err.code || 1,
                stdout: '',
                stderr: canceled
                  ? 'Administrator authentication was canceled.'
                  : (log || stderr || err.message || 'Elevated command failed').trim(),
                elevated: true,
                canceled
              });
              return;
            }
            resolve({ code: 0, stdout: log || (stdout || '').trim(), stderr: '', elevated: true });
          }
        );
      });
      return result;
    } finally {
      try { fs.unlinkSync(scriptFile); } catch {}
      try { fs.unlinkSync(outFile); } catch {}
    }
  }

  return {
    code: 1,
    stdout: '',
    stderr: `Privilege elevation is not supported on platform ${platform}.`,
    elevated: false
  };
}

async function runAction(action, customPath = '', options = {}) {
  const allowed = ['install', 'verify', 'status', 'restore', 'uninstall'];
  if (!allowed.includes(action)) {
    return { ok: false, action, message: `Unsupported action: ${action}`, output: '' };
  }

  const payloadDir = getPayloadDir(options);
  const manager = loadManager(payloadDir);
  const archivePath = manager.resolveArchive(customPath || undefined);
  const cliScriptPath = path.join(payloadDir, 'manage-wallpapers.cjs');

  let result = await runCliChild(cliScriptPath, action, archivePath, options);
  const needsWrite = action === 'install' || action === 'restore' || action === 'uninstall';

  if (
    result.code !== 0 &&
    needsWrite &&
    !options.disableElevation &&
    isPermissionFailure(`${result.stderr}\n${result.stdout}`)
  ) {
    result = await runCliElevated(cliScriptPath, action, archivePath, options);
  }

  const combined = [result.stdout, result.stderr].filter(Boolean).join('\n').trim();
  return {
    ok: result.code === 0,
    action,
    elevated: Boolean(result.elevated),
    canceled: Boolean(result.canceled),
    message: result.code === 0 ? (result.stdout || 'Completed successfully.') : (result.stderr || result.stdout || 'Operation failed.'),
    output: combined
  };
}

module.exports = {
  getPayloadDir,
  getAppLaunchTarget,
  isAntigravityRunning,
  quitAntigravity,
  detectStatus,
  runAction,
  shellQuote,
  escapeAppleScriptString,
  escapePowerShellSingleQuoted,
  isPermissionFailure
};
