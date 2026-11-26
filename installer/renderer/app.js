'use strict';

(() => {
  const api = window.wallpaperInstaller;

  const els = {
    archivePath: document.getElementById('archive-path'),
    btnBrowse: document.getElementById('btn-browse'),
    btnRefresh: document.getElementById('btn-refresh'),
    btnResetPath: document.getElementById('btn-reset-path'),
    runningBanner: document.getElementById('running-banner'),
    btnQuitApp: document.getElementById('btn-quit-app'),
    statusBadge: document.getElementById('status-badge'),
    metaVersion: document.getElementById('meta-version'),
    metaVerified: document.getElementById('meta-verified'),
    metaBackup: document.getElementById('meta-backup'),
    metaPerms: document.getElementById('meta-perms'),
    messagesList: document.getElementById('messages-list'),
    btnInstall: document.getElementById('btn-install'),
    btnInstallLabel: document.getElementById('btn-install-label'),
    installSpinner: document.getElementById('install-spinner'),
    btnVerify: document.getElementById('btn-verify'),
    btnUninstall: document.getElementById('btn-uninstall'),
    btnLaunch: document.getElementById('btn-launch'),
    resultCard: document.getElementById('result-card'),
    resultTitle: document.getElementById('result-title'),
    resultMessage: document.getElementById('result-message'),
    btnToggleLog: document.getElementById('btn-toggle-log'),
    logOutput: document.getElementById('log-output'),
    footerMeta: document.getElementById('footer-meta'),
    asciiBg: document.getElementById('ascii-bg')
  };

  let customPath = '';
  let currentStatus = null;
  let busy = false;
  let showLaunchAfterAction = false;

  function initAsciiBanner() {
    const canvas = els.asciiBg;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const chars = ' .:-=+*#%@~';
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(now) {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const t = now * 0.0012;

      ctx.clearRect(0, 0, w, h);
      ctx.font = '11px "SF Mono", "JetBrains Mono", Menlo, monospace';
      ctx.textBaseline = 'top';

      const cellW = 11;
      const cellH = 14;
      const cols = Math.ceil(w / cellW);
      const rows = Math.ceil(h / cellH);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const nx = c / Math.max(cols, 1);
          const ny = r / Math.max(rows, 1);
          const v =
            Math.sin(nx * 7.5 + t * 1.4 + Math.cos(ny * 4.2 - t * 0.8)) * 0.5 +
            Math.cos((nx * 3.8 - ny * 4.5) + t * 0.9) * 0.5;
          const norm = Math.max(0, Math.min(1, (v + 1) * 0.5));
          const ch = chars[Math.floor(norm * (chars.length - 1))];
          if (ch === ' ') continue;

          if (nx < 0.38) {
            ctx.fillStyle = `rgba(110, 242, 208, ${0.18 + norm * 0.5})`;
          } else if (nx < 0.72) {
            ctx.fillStyle = `rgba(143, 123, 255, ${0.18 + norm * 0.5})`;
          } else {
            ctx.fillStyle = `rgba(255, 138, 92, ${0.18 + norm * 0.5})`;
          }
          ctx.fillText(ch, c * cellW, r * cellH);
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    }

    resize();
    window.addEventListener('resize', resize);
    draw(0);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    });
  }

  function setBadge(text, variant) {
    els.statusBadge.textContent = text;
    els.statusBadge.className = `badge badge-${variant}`;
  }

  function showResult(ok, title, message, output) {
    els.resultCard.className = `banner ${ok ? 'banner-success' : 'banner-error'}`;
    els.resultTitle.textContent = title;
    els.resultMessage.textContent = message;
    els.logOutput.textContent = output || message || '';
    els.logOutput.classList.add('hidden');
    els.btnToggleLog.textContent = 'Details';
    els.btnToggleLog.classList.toggle('hidden', !output || output === message);
  }

  function clearResult() {
    els.resultCard.classList.add('hidden');
    els.logOutput.classList.add('hidden');
  }

  function setBusy(isBusy, label) {
    busy = isBusy;
    els.installSpinner.classList.toggle('hidden', !isBusy);
    if (isBusy && label) {
      els.btnInstallLabel.textContent = label;
    }
    updateButtons();
  }

  function updateButtons() {
    const s = currentStatus;
    const disableAll = busy || !s;

    els.btnBrowse.disabled = busy;
    els.btnRefresh.disabled = busy;
    els.btnResetPath.disabled = busy;
    els.btnQuitApp.disabled = busy;

    if (disableAll) {
      els.btnInstall.disabled = true;
      els.btnVerify.disabled = true;
      els.btnUninstall.disabled = true;
      return;
    }

    els.btnInstall.disabled = !s.canInstall || s.appRunning;
    els.btnVerify.disabled = !s.canVerify;
    els.btnUninstall.disabled = !s.canRestore || s.appRunning;

    if (!busy) {
      if (s.state === 'installed') {
        els.btnInstallLabel.textContent = 'Reinstall / Update Wallpapers';
      } else if (s.state === 'removed by an app update') {
        els.btnInstallLabel.textContent = 'Reinstall Wallpapers';
      } else {
        els.btnInstallLabel.textContent = 'Install Wallpapers';
      }
    }

    const canLaunch = Boolean(s.launchTarget) && !s.appRunning && showLaunchAfterAction;
    els.btnLaunch.classList.toggle('hidden', !canLaunch);
  }

  function renderStatus(s) {
    currentStatus = s;

    els.btnResetPath.classList.toggle('hidden', !customPath);
    els.archivePath.textContent = s.archivePath || 'Not found — click Browse… to locate Antigravity';
    els.archivePath.title = s.archivePath || '';

    els.runningBanner.classList.toggle('hidden', !s.appRunning);

    if (!s.found) {
      setBadge('Not Found', 'error');
      els.metaVersion.textContent = '—';
      els.metaVerified.textContent = '—';
      els.metaBackup.textContent = '—';
      els.metaPerms.textContent = '—';
    } else {
      els.metaVersion.textContent = s.version ? `Antigravity ${s.version}` : 'Unknown';
      els.metaVerified.textContent = s.verified ? 'Hand-verified build' : 'Automatic checks';
      els.metaBackup.textContent = s.hasBackup ? 'Verified backup present' : 'Created on install';
      els.metaPerms.textContent = s.requiresElevation ? 'Admin password needed' : 'Writable directly';

      if (s.errors && s.errors.length > 0) {
        setBadge('Blocked', 'error');
      } else if (s.state === 'installed') {
        setBadge('Installed', 'success');
      } else if (s.state === 'removed by an app update') {
        setBadge('App Updated', 'warn');
      } else {
        setBadge('Ready to Install', 'info');
      }
    }

    els.messagesList.innerHTML = '';
    const errors = s.errors || [];
    const warnings = s.warnings || [];
    for (const err of errors) {
      const li = document.createElement('li');
      li.className = 'msg-error';
      li.textContent = err;
      els.messagesList.appendChild(li);
    }
    for (const warn of warnings) {
      const li = document.createElement('li');
      li.className = 'msg-warn';
      li.textContent = `Note: ${warn}`;
      els.messagesList.appendChild(li);
    }
    els.messagesList.classList.toggle('hidden', errors.length === 0 && warnings.length === 0);

    updateButtons();
  }

  async function refreshStatus() {
    setBadge('Checking…', 'neutral');
    try {
      const status = await api.getStatus(customPath);
      renderStatus(status);
    } catch (err) {
      showResult(false, 'Detection failed', err.message || String(err), '');
    }
  }

  async function runInstallerAction(action, busyLabel, successTitle) {
    if (busy) return;
    clearResult();
    setBusy(true, busyLabel);
    try {
      const res = await api.runAction(action, customPath);
      if (res.ok) {
        if (action === 'install' || action === 'restore') {
          showLaunchAfterAction = true;
        }
        showResult(true, successTitle, res.message, res.output);
      } else {
        const title = res.canceled ? 'Authentication Canceled' : 'Action Failed';
        showResult(false, title, res.message, res.output);
      }
    } catch (err) {
      showResult(false, 'Unexpected Error', err.message || String(err), '');
    } finally {
      setBusy(false);
      await refreshStatus();
    }
  }

  els.btnBrowse.addEventListener('click', async () => {
    if (busy) return;
    const picked = await api.browse();
    if (picked) {
      customPath = picked;
      showLaunchAfterAction = false;
      clearResult();
      await refreshStatus();
    }
  });

  els.btnResetPath.addEventListener('click', async () => {
    if (busy) return;
    customPath = '';
    showLaunchAfterAction = false;
    clearResult();
    await refreshStatus();
  });

  els.btnRefresh.addEventListener('click', async () => {
    if (busy) return;
    await refreshStatus();
  });

  els.btnQuitApp.addEventListener('click', async () => {
    if (busy || !currentStatus) return;
    setBusy(true, 'Closing Antigravity…');
    try {
      const res = await api.quitApp(currentStatus.archivePath);
      if (!res.stopped) {
        showResult(
          false,
          'Still Running',
          'Please quit Antigravity manually (Cmd+Q / tray menu), then click Refresh.',
          ''
        );
      } else {
        clearResult();
      }
    } finally {
      setBusy(false);
      await refreshStatus();
    }
  });

  els.btnInstall.addEventListener('click', () => {
    runInstallerAction('install', 'Installing…', 'Wallpapers Installed');
  });

  els.btnVerify.addEventListener('click', () => {
    runInstallerAction('verify', 'Verifying…', 'Build Verified');
  });

  els.btnUninstall.addEventListener('click', () => {
    runInstallerAction('restore', 'Restoring Original…', 'Original App Restored');
  });

  els.btnLaunch.addEventListener('click', async () => {
    if (!currentStatus) return;
    const res = await api.launchApp(currentStatus.archivePath);
    if (!res.ok) {
      showResult(false, 'Could Not Launch', res.message || 'Please open Antigravity manually.', '');
    } else {
      setTimeout(() => refreshStatus(), 1500);
    }
  });

  els.btnToggleLog.addEventListener('click', () => {
    const hidden = els.logOutput.classList.toggle('hidden');
    els.btnToggleLog.textContent = hidden ? 'Details' : 'Hide Details';
  });

  async function bootstrap() {
    initAsciiBanner();
    try {
      const meta = await api.getMeta();
      document.body.classList.add(`platform-${meta.platform}`);
      const osLabel =
        meta.platform === 'darwin'
          ? 'macOS'
          : meta.platform === 'win32'
            ? 'Windows'
            : 'Linux';
      els.footerMeta.textContent = `v${meta.version} · ${osLabel} (${meta.arch})`;
    } catch {
      // Ignore metadata error
    }
    await refreshStatus();
  }

  bootstrap();
})();
