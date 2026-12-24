// Detect new app versions on startup, foreground, reconnect and while open.
// Only the user's Update button reloads an existing working screen.
(function () {
    'use strict';
    if (!('serviceWorker' in navigator)) return;

    const sw = navigator.serviceWorker;
    const CHECK_INTERVAL = 60_000;
    const APPLY_TIMEOUT = 20_000;
    let registration;
    let applying = false;
    let controllerChanged = false;
    let hadController = Boolean(sw.controller);
    let checking = false;
    let dirty = false;
    let banner;
    let applyButton;
    let message;
    let applyTimer;

    // Track editing conservatively. A confirmation is safer than losing an
    // unsaved credit/payment, customer field or settings edit.
    function markEdited(event) {
        if (event.target.matches?.('input, textarea, select')) dirty = true;
    }
    document.addEventListener('input', markEdited);
    document.addEventListener('change', markEdited);

    function showUpdate() {
        if (!banner) {
            banner = document.createElement('aside');
            banner.className = 'app-update-banner';
            banner.id = 'appUpdateBanner';
            banner.setAttribute('aria-label', 'ऐप अपडेट');
            const title = document.createElement('strong');
            title.id = 'appUpdateTitle';
            title.textContent = 'नया अपडेट उपलब्ध है!';
            message = document.createElement('div');
            message.setAttribute('role', 'status');
            message.textContent = 'अपनी एंट्री सेव करें, फिर नया version लोड करें।';
            const actions = document.createElement('div');
            actions.className = 'app-update-actions';
            applyButton = document.createElement('button');
            applyButton.type = 'button';
            applyButton.id = 'appApplyUpdate';
            applyButton.textContent = 'अभी अपडेट करें';
            applyButton.addEventListener('click', applyUpdate);
            const later = document.createElement('button');
            later.type = 'button';
            later.id = 'appUpdateLater';
            later.textContent = 'बाद में';
            later.addEventListener('click', () => { if (!applying) banner.hidden = true; });
            actions.append(applyButton, later);
            banner.append(title, message, actions);
            document.body.append(banner);
        }
        banner.hidden = false;
    }

    function reloadUpdatedPage() {
        clearTimeout(applyTimer);
        // Reload this tab only. Preserve path, query (customer ID) and session.
        window.location.reload();
    }

    function applyUpdate() {
        if (applying) return;
        if (dirty && !window.confirm('अगर कोई एंट्री सेव नहीं हुई है तो पहले सेव करें। फिर भी अपडेट करें?')) return;
        const waiting = registration?.waiting;
        if (!waiting && !controllerChanged) {
            message.textContent = 'अपडेट जाँच रहे हैं। इंटरनेट कनेक्शन चालू रखें।';
            checkForUpdates();
            return;
        }
        applying = true;
        applyButton.disabled = true;
        message.textContent = 'अपडेट हो रहा है…';
        if (controllerChanged && !waiting) {
            reloadUpdatedPage();
            return;
        }
        try {
            waiting.postMessage({ type: 'OK_MART_APPLY_UPDATE' });
        } catch {
            resetApply();
            return;
        }
        applyTimer = setTimeout(resetApply, APPLY_TIMEOUT);
    }

    function resetApply() {
        applying = false;
        applyButton.disabled = false;
        message.textContent = 'अपडेट पूरा नहीं हुआ। इंटरनेट जाँचकर फिर कोशिश करें।';
    }

    sw.addEventListener('controllerchange', () => {
        if (!hadController) {
            hadController = Boolean(sw.controller);
            return; // First installation is not a new release.
        }
        controllerChanged = true;
        if (applying) reloadUpdatedPage();
        else showUpdate(); // Another tab may have activated the worker.
    });

    function watchInstalling(worker) {
        if (!worker) return;
        const inspect = () => {
            if (worker.state === 'installed' && (sw.controller || registration.active)) {
                showUpdate();
            }
        };
        worker.addEventListener('statechange', inspect);
        inspect();
    }

    async function checkForUpdates() {
        if (!registration || checking || document.hidden || !navigator.onLine) return;
        checking = true;
        try {
            await registration.update();
            if (registration.waiting && sw.controller && !applying) showUpdate();
        } catch {
            // Offline/temporary connection errors are retried on the next check.
        } finally {
            checking = false;
        }
    }

    async function start() {
        try {
            registration = await sw.register('service-worker.js', { updateViaCache: 'none' });
            registration.addEventListener('updatefound', () => watchInstalling(registration.installing));
            watchInstalling(registration.installing);
            if (registration.waiting && sw.controller) showUpdate();
            document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdates(); });
            window.addEventListener('focus', checkForUpdates);
            window.addEventListener('online', checkForUpdates);
            setInterval(checkForUpdates, CHECK_INTERVAL);
            checkForUpdates();
        } catch (error) {
            console.warn('Service worker registration failed:', error);
        }
    }
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
})();
