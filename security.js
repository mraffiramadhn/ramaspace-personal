const LOCK_KEY = "ramaspace-personal-locked";
const ACTIVITY_KEY = "ramaspace-personal-last-activity";
const LOCK_AFTER = 60 * 1000;

export function initPersonalSecurity(supabase, authenticatedUser = null) {
  if (window.__ramaPersonalSecurityReady) return window.__ramaPersonalSecurityReady;
  window.__ramaPersonalSecurityReady = (async () => {
    const user = authenticatedUser || (await supabase.auth.getUser()).data?.user;
    if (!user) {
      await supabase.auth.signOut();
      window.location.replace("/");
      return;
    }
    const style = document.createElement("style");
    style.textContent = `
      #ramaSecurityLayer{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:20px;background:radial-gradient(ellipse at 50% 24%,#354b55 0%,#202e38 45%,#101820 100%);color:#f1eee8;font-family:inherit}
      #ramaSecurityLayer[hidden]{display:none!important}
      #ramaSecurityLayer .rs-security-card{width:min(100%,390px);padding:clamp(23px,6vw,32px);border:1px solid rgba(118,171,174,.25);border-radius:30px;background:linear-gradient(155deg,rgba(34,49,59,.96),rgba(17,27,36,.97));box-shadow:0 28px 90px rgba(0,0,0,.42),inset 0 1px rgba(255,255,255,.06);backdrop-filter:blur(18px);text-align:center}
      #ramaSecurityLayer .rs-mark{width:48px;height:48px;margin:0 auto 18px;border:1px solid rgba(118,171,174,.35);border-radius:16px;display:grid;place-items:center;color:#91bfc0;font-size:21px;font-weight:900;background:rgba(118,171,174,.09)}
      #ramaSecurityLayer .rs-kicker{font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:#91bfc0;font-weight:800}
      #ramaSecurityLayer h2{font-size:24px;line-height:1.2;letter-spacing:-.045em;margin:9px 0 8px;font-weight:800}
      #ramaSecurityLayer p{font-size:12px;line-height:1.7;color:rgba(241,238,232,.68);margin:0 0 22px}
      #ramaSecurityLayer .rs-dots{display:flex;justify-content:center;gap:13px;margin:24px 0 25px}
      #ramaSecurityLayer .rs-dot{width:12px;height:12px;border:1.5px solid rgba(145,191,192,.62);border-radius:50%;background:transparent;transition:background .12s,border-color .12s,transform .12s}
      #ramaSecurityLayer .rs-dot.filled{background:#91bfc0;border-color:#91bfc0;transform:scale(1.08);box-shadow:0 0 12px rgba(145,191,192,.25)}
      #ramaSecurityLayer .rs-keypad{width:min(100%,276px);margin:0 auto;display:grid;grid-template-columns:repeat(3,1fr);gap:10px 17px}
      #ramaSecurityLayer .rs-key{width:100%;aspect-ratio:1.42;min-height:54px;margin:0;border:1px solid rgba(145,191,192,.14);border-radius:17px;background:rgba(255,255,255,.055);color:#f1eee8;font-family:inherit;font-size:23px;font-weight:600;cursor:pointer;transition:background .12s,border-color .12s,transform .12s}
      #ramaSecurityLayer .rs-key:active{transform:scale(.94);background:rgba(118,171,174,.2);border-color:rgba(145,191,192,.55)}
      #ramaSecurityLayer .rs-key.rs-key-muted{font-size:13px;color:#91bfc0;background:transparent;border-color:transparent}
      #ramaSecurityLayer .rs-key:disabled{opacity:.4;cursor:wait}
      #ramaSecurityLayer .rs-actions{display:grid;gap:8px;margin-top:20px}
      #ramaSecurityLayer .rs-action{width:100%;min-height:43px;margin:0;border:1px solid rgba(145,191,192,.24);border-radius:13px;padding:10px 13px;background:rgba(255,255,255,.055);color:#f1eee8;font-family:inherit;font-size:11px;font-weight:800;cursor:pointer}
      #ramaSecurityLayer .rs-action-primary{background:#76ABAE;color:#10202a;border-color:#76ABAE}
      #ramaSecurityLayer button:disabled{opacity:.55;cursor:wait}
      #ramaSecurityLayer .rs-message{min-height:18px;margin-top:13px;font-size:11px;color:#f2b6a9}
      #ramaSecurityLayer .rs-message.rs-ok{color:#91d4b1}
      #ramaSecurityLayer .rs-foot{margin-top:17px;text-align:center;font-size:10px;color:rgba(241,238,232,.4)}
      @media(max-height:700px){#ramaSecurityLayer{padding:10px}#ramaSecurityLayer .rs-security-card{padding:17px 20px}#ramaSecurityLayer .rs-mark{width:38px;height:38px;margin-bottom:10px}#ramaSecurityLayer .rs-dots{margin:14px 0 16px}#ramaSecurityLayer .rs-keypad{gap:6px 14px}#ramaSecurityLayer .rs-key{min-height:43px}#ramaSecurityLayer .rs-actions{margin-top:12px}}
      @media(prefers-reduced-motion:no-preference){#ramaSecurityLayer .rs-security-card{animation:rsCardIn .35s cubic-bezier(.2,.8,.2,1) both}@keyframes rsCardIn{from{opacity:0;transform:translateY(12px) scale(.985)}to{opacity:1;transform:none}}}
    `;
    style.textContent += `
      #ramaPreparingLayer{position:fixed;inset:0;z-index:2147483001;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 50% 24%,#354b55 0%,#202e38 45%,#101820 100%);color:#f1eee8;font-family:inherit;opacity:0;animation:rsPreparingIn .28s ease forwards}
      #ramaPreparingLayer[hidden]{display:none!important}
      #ramaPreparingLayer .rs-preparing-card{width:min(100%,340px);padding:34px 26px;border:1px solid rgba(118,171,174,.25);border-radius:28px;background:linear-gradient(155deg,rgba(34,49,59,.96),rgba(17,27,36,.97));box-shadow:0 28px 90px rgba(0,0,0,.42);text-align:center}
      #ramaPreparingLayer .rs-loader{width:42px;height:42px;margin:0 auto 22px;border:3px solid rgba(145,191,192,.2);border-top-color:#91bfc0;border-radius:50%;animation:rsPreparingSpin .8s linear infinite}
      #ramaPreparingLayer h2{margin:0 0 8px;font-size:20px;font-weight:800;letter-spacing:-.03em}
      #ramaPreparingLayer p{margin:0;color:rgba(241,238,232,.65);font-size:12px;line-height:1.7}
      #ramaPreparingLayer .rs-progress{height:3px;margin:22px 4px 0;overflow:hidden;border-radius:9px;background:rgba(145,191,192,.15)}
      #ramaPreparingLayer .rs-progress:after{content:"";display:block;width:42%;height:100%;border-radius:9px;background:#76ABAE;animation:rsPreparingProgress 1s ease-in-out infinite}
      @keyframes rsPreparingSpin{to{transform:rotate(360deg)}}
      @keyframes rsPreparingIn{to{opacity:1}}
      @keyframes rsPreparingProgress{0%{transform:translateX(-110%)}100%{transform:translateX(260%)}}
      @media(prefers-reduced-motion:reduce){#ramaPreparingLayer,#ramaPreparingLayer .rs-loader,#ramaPreparingLayer .rs-progress:after{animation:none}#ramaPreparingLayer{opacity:1}}
    `;
    document.head.appendChild(style);
    const layer = document.createElement("section");
    layer.id = "ramaSecurityLayer";
    layer.hidden = true;
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-modal", "true");
    layer.setAttribute("aria-labelledby", "rsSecurityTitle");
    layer.innerHTML = `<div class="rs-security-card">
      <div class="rs-mark" aria-hidden="true">R</div>
      <div class="rs-kicker">RamaSpace · Personal Security</div>
      <h2 id="rsSecurityTitle">Selamat datang kembali.</h2>
      <p id="rsSecurityDescription">Masukkan PIN untuk melanjutkan.</p>
      <div class="rs-dots" id="rsPinDots" aria-label="PIN 6 digit">
        <span class="rs-dot"></span><span class="rs-dot"></span><span class="rs-dot"></span><span class="rs-dot"></span><span class="rs-dot"></span><span class="rs-dot"></span>
      </div>
      <div class="rs-keypad" id="rsKeypad" aria-label="Keypad PIN">
        <button class="rs-key" type="button" data-digit="1">1</button><button class="rs-key" type="button" data-digit="2">2</button><button class="rs-key" type="button" data-digit="3">3</button>
        <button class="rs-key" type="button" data-digit="4">4</button><button class="rs-key" type="button" data-digit="5">5</button><button class="rs-key" type="button" data-digit="6">6</button>
        <button class="rs-key" type="button" data-digit="7">7</button><button class="rs-key" type="button" data-digit="8">8</button><button class="rs-key" type="button" data-digit="9">9</button>
        <button class="rs-key rs-key-muted" type="button" data-action="clear" aria-label="Hapus semua">Hapus</button><button class="rs-key" type="button" data-digit="0">0</button><button class="rs-key rs-key-muted" type="button" data-action="backspace" aria-label="Hapus satu angka">⌫</button>
      </div>
      <div id="rsCaptchaWrap" style="position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483002;width:300px;min-height:0;display:grid;justify-content:center;pointer-events:auto">
        <div id="rsCaptcha"></div>
      </div>
      <div class="rs-actions">
        <button id="rsPasskey" class="rs-action" type="button">Gunakan Passkey</button>
        <button id="rsRegisterPasskey" class="rs-action" type="button">Daftarkan Passkey</button>
      </div>
      <div id="rsSecurityMessage" class="rs-message" role="status" aria-live="polite"></div>
      <div class="rs-foot">Dilindungi oleh RamaSpace Personal Security</div>
    </div>`;
    document.body.appendChild(layer);
    // Render the locked PIN gate immediately; remote PIN-status lookup must not delay the prompt.
    layer.hidden = false;
    const preparingLayer = document.createElement("section");
    preparingLayer.id = "ramaPreparingLayer";
    preparingLayer.hidden = true;
    preparingLayer.setAttribute("role", "status");
    preparingLayer.setAttribute("aria-live", "polite");
    preparingLayer.innerHTML = `<div class="rs-preparing-card">
      <div class="rs-loader" aria-hidden="true"></div>
      <h2>Menyiapkan ruang pribadi</h2>
      <p>Verifikasi berhasil. Sedang menyiapkan Finance Space...</p>
      <div class="rs-progress" aria-hidden="true"></div>
    </div>`;
    document.body.appendChild(preparingLayer);
    const waitForPageReady = () => new Promise(resolve => {
      preparingLayer.hidden = false;
      window.setTimeout(resolve, 1050);
    });
    const $ = id => layer.querySelector("#" + id);
    const primary = $("rsPasskey"), register = $("rsRegisterPasskey");
    const keypad = $("rsKeypad"), dots = [...$("rsPinDots").children];
    let pinEnabled = true, locked = true, busy = false, lastTouch = 0;
    let pinBuffer = "", setupStage = "unlock", firstPin = "";
    let pinVerifiedDuringBoot = false;
    let captchaToken = "", captchaTokenAt = 0, captchaWidgetId = null, captchaLoading = null, captchaPending = null, captchaWarmup = null;
    // Finance pre-warms Turnstile on page entry so the Passkey click does not start CAPTCHA from zero.
    const isFinancePage = /^\/fin(?:\/|$)/.test(window.location.pathname);

    async function ensureTurnstile() {
      // Establish the Cloudflare connection before requesting the Turnstile script.
      if (!document.querySelector('link[data-rama-turnstile-preconnect]')) {
        const preconnect = document.createElement("link");
        preconnect.rel = "preconnect";
        preconnect.href = "https://challenges.cloudflare.com";
        preconnect.crossOrigin = "anonymous";
        preconnect.dataset.ramaTurnstilePreconnect = "1";
        document.head.appendChild(preconnect);
      }
      if (window.turnstile) return window.turnstile;
      if (!captchaLoading) captchaLoading = new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-rama-turnstile]');
        if (existing) {
          existing.addEventListener("load", () => resolve(window.turnstile), { once: true });
          existing.addEventListener("error", () => reject(new Error("CAPTCHA tidak dapat dimuat.")), { once: true });
          return;
        }
        const script = document.createElement("script");
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true; script.defer = true; script.dataset.ramaTurnstile = "1";
        script.onload = () => window.turnstile ? resolve(window.turnstile) : reject(new Error("CAPTCHA belum siap."));
        script.onerror = () => reject(new Error("CAPTCHA tidak dapat dimuat."));
        document.head.appendChild(script);
      });
      return captchaLoading;
    }
    async function ensurePasskeyCaptchaWidget() {
      const turnstile = await ensureTurnstile();
      if (!captchaWidgetId) {
        captchaWidgetId = turnstile.render($("rsCaptcha"), {
          sitekey: "0x4AAAAAAGi07q70VpvkcDTf",
          theme: "auto",
          appearance: "interaction-only",
          execution: "execute",
          callback: token => {
            captchaToken = token;
            captchaTokenAt = Date.now();
            if (captchaPending) {
              const pending = captchaPending;
              captchaPending = null;
              window.clearTimeout(pending.timeoutId);
              pending.resolve(token);
            }
          },
          "expired-callback": () => {
            captchaToken = "";
            captchaTokenAt = 0;
            if (captchaPending) {
              const pending = captchaPending;
              captchaPending = null;
              window.clearTimeout(pending.timeoutId);
              pending.reject(new Error("Verifikasi keamanan kedaluwarsa. Coba lagi."));
            }
          },
          "error-callback": () => {
            captchaToken = "";
            captchaTokenAt = 0;
            if (captchaPending) {
              const pending = captchaPending;
              captchaPending = null;
              window.clearTimeout(pending.timeoutId);
              pending.reject(new Error("Verifikasi keamanan gagal dimuat. Coba lagi."));
            }
          }
        });
      }
      return turnstile;
    }

    function requestPasskeyCaptcha(turnstile) {
      // Turnstile tokens expire after five minutes; refresh slightly before that limit.
      if (captchaToken && Date.now() - captchaTokenAt < 240000) {
        return Promise.resolve(captchaToken);
      }
      if (captchaToken) {
        captchaToken = "";
        captchaTokenAt = 0;
        try { turnstile.reset(captchaWidgetId); } catch {}
      }
      // Reuse an in-flight warm-up if the user taps Passkey before it completes.
      if (captchaPending) return captchaPending.promise;

      let resolveToken, rejectToken;
      const promise = new Promise((resolve, reject) => {
        resolveToken = resolve;
        rejectToken = reject;
      });
      const timeoutId = window.setTimeout(() => {
        if (captchaPending?.promise !== promise) return;
        captchaPending = null;
        rejectToken(new Error("Verifikasi keamanan terlalu lama. Silakan coba lagi."));
      }, 30000);
      captchaPending = { promise, resolve: resolveToken, reject: rejectToken, timeoutId };
      try {
        turnstile.execute(captchaWidgetId);
      } catch (error) {
        if (captchaPending?.promise === promise) captchaPending = null;
        window.clearTimeout(timeoutId);
        rejectToken(error);
      }
      return promise;
    }

    // Keep one fresh, single-use CAPTCHA token ready for the next Passkey challenge.
    // Share an in-flight warm-up so page startup and a user tap never trigger duplicate executions.
    function warmPasskeyCaptcha() {
      if (!isFinancePage) return Promise.resolve(null);
      if (captchaToken && Date.now() - captchaTokenAt < 240000) {
        return Promise.resolve(captchaToken);
      }
      if (captchaWarmup) return captchaWarmup;

      captchaWarmup = (async () => {
        const turnstile = await ensurePasskeyCaptchaWidget();
        return requestPasskeyCaptcha(turnstile);
      })().finally(() => {
        captchaWarmup = null;
      });
      return captchaWarmup;
    }

    async function preparePasskeyCaptcha() {
      const startedAt = performance.now();
      console.info("[RamaSpace Passkey] CAPTCHA preparation started", {
        hasCachedToken: Boolean(captchaToken),
        tokenAgeMs: captchaTokenAt ? Date.now() - captchaTokenAt : null,
        warmupInFlight: Boolean(captchaWarmup),
        tokenRequestInFlight: Boolean(captchaPending)
      });
      const turnstile = await ensurePasskeyCaptchaWidget();
      const token = await requestPasskeyCaptcha(turnstile);
      console.info("[RamaSpace Passkey] CAPTCHA preparation completed", {
        durationMs: Math.round(performance.now() - startedAt),
        tokenLength: token?.length || 0
      });
      captchaToken = "";
      captchaTokenAt = 0;
      try { turnstile.reset(captchaWidgetId); } catch {}
      if (isFinancePage) {
        window.setTimeout(() => {
          warmPasskeyCaptcha().catch(error => console.warn("[RamaSpace Passkey] CAPTCHA refresh failed:", error));
        }, 0);
      }
      return token;
    }

    let passkeyChallengeCache = null;
    let passkeyChallengeWarmup = null;
    // Keep the Passkey action available while CAPTCHA/challenge prefetch runs in the background.
    // A click may await the in-flight challenge, but the user is never blocked by a disabled button.
    function syncPasskeyButton() {
      primary.disabled = busy;
      primary.textContent = "Gunakan Passkey";
    }
    syncPasskeyButton();

    function decodeBase64Url(value) {
      const normalized = String(value).replace(/-/g, "+").replace(/_/g, "/");
      const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return bytes.buffer;
    }

    function encodeBase64Url(buffer) {
      const bytes = new Uint8Array(buffer);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    }

    function deserializePasskeyRequestOptions(options) {
      if (typeof PublicKeyCredential !== "undefined" &&
          typeof PublicKeyCredential.parseRequestOptionsFromJSON === "function") {
        return PublicKeyCredential.parseRequestOptionsFromJSON(options);
      }
      return {
        ...options,
        challenge: decodeBase64Url(options.challenge),
        ...(Array.isArray(options.allowCredentials) ? {
          allowCredentials: options.allowCredentials.map(item => ({
            ...item,
            id: decodeBase64Url(item.id)
          }))
        } : {})
      };
    }

    function serializePasskeyCredential(credential) {
      if (typeof credential.toJSON === "function") return credential.toJSON();
      const response = credential.response;
      return {
        id: credential.id,
        rawId: encodeBase64Url(credential.rawId),
        type: "public-key",
        response: {
          authenticatorData: encodeBase64Url(response.authenticatorData),
          clientDataJSON: encodeBase64Url(response.clientDataJSON),
          signature: encodeBase64Url(response.signature),
          userHandle: response.userHandle ? encodeBase64Url(response.userHandle) : undefined
        },
        clientExtensionResults: credential.getClientExtensionResults(),
        ...(credential.authenticatorAttachment ? { authenticatorAttachment: credential.authenticatorAttachment } : {})
      };
    }

    async function createPasskeyChallenge() {
      const startedAt = performance.now();
      const turnstile = await ensurePasskeyCaptchaWidget();
      const token = await requestPasskeyCaptcha(turnstile);
      captchaToken = "";
      captchaTokenAt = 0;
      try { turnstile.reset(captchaWidgetId); } catch {}

      if (!supabase.auth.passkey?.startAuthentication) {
        throw new Error("API Passkey Supabase belum tersedia. Muat ulang halaman.");
      }
      const { data, error } = await supabase.auth.passkey.startAuthentication({
        options: { captchaToken: token }
      });
      if (error) throw error;
      if (!data?.challenge_id || !data?.options) {
        throw new Error("Challenge Passkey tidak lengkap dari server.");
      }
      passkeyChallengeCache = {
        challengeId: data.challenge_id,
        options: data.options,
        expiresAt: Number(data.expires_at) || (Date.now() / 1000 + 240)
      };
      console.info("[RamaSpace Passkey] Challenge preloaded", {
        durationMs: Math.round(performance.now() - startedAt),
        expiresAt: passkeyChallengeCache.expiresAt
      });

      // Prepare the next one-use CAPTCHA token in the background.
      warmPasskeyCaptcha().catch(error => console.warn("[RamaSpace Passkey] CAPTCHA refresh failed:", error));
      return passkeyChallengeCache;
    }

    async function warmPasskeyChallenge(force = false) {
      if (!isFinancePage) return null;
      const cacheValid = passkeyChallengeCache &&
        passkeyChallengeCache.expiresAt * 1000 > Date.now() + 30000;
      if (!force && cacheValid) return passkeyChallengeCache;
      if (passkeyChallengeWarmup) return passkeyChallengeWarmup;
      passkeyChallengeWarmup = createPasskeyChallenge().catch(error => {
        console.warn("[RamaSpace Passkey] Challenge prefetch failed:", error);
        throw error;
      }).finally(() => {
        passkeyChallengeWarmup = null;
      });
      return passkeyChallengeWarmup;
    }

    // Preload CAPTCHA and the Supabase challenge before enabling the Passkey button.
    // This keeps the network/CAPTCHA work off the user's tap-to-authenticator path.
    if (isFinancePage) {
      warmPasskeyChallenge().then(() => {
        syncPasskeyButton();
        console.info("[RamaSpace Passkey] Ready before user interaction");
      }).catch(error => {
        syncPasskeyButton();
        console.warn("[RamaSpace Passkey] Initial preparation failed; manual retry remains available:", error);
      });
    }

    async function pinRequest(action, pin) {
      let timeoutId;
      const timeout = new Promise((_, reject) => {
        timeoutId = window.setTimeout(() => reject(new Error("Layanan keamanan terlalu lama merespons. Periksa koneksi lalu coba lagi.")), 12000);
      });
      let result;
      try {
        result = await Promise.race([
          supabase.functions.invoke("personal-pin-security", { body: { action, ...(pin ? { pin } : {}) } }),
          timeout
        ]);
      } finally {
        window.clearTimeout(timeoutId);
      }
      const { data, error } = result;
      if (error) {
        const status = error.context?.status;
        if (status === 401) {
          await supabase.auth.signOut();
          window.location.replace("/");
          throw new Error("Sesi berakhir. Silakan masuk kembali.");
        }
        throw new Error(error.message || "Security service unavailable");
      }
      if (data?.error) throw new Error(data.error);
      return data;
    }
    function message(value, ok = false) {
      const el = $("rsSecurityMessage");
      el.textContent = value || "";
      el.classList.toggle("rs-ok", ok);
    }
    function renderDots() {
      dots.forEach((dot, index) => dot.classList.toggle("filled", index < pinBuffer.length));
    }
    function clearBuffer() { pinBuffer = ""; renderDots(); }
    function setKeypadDisabled(value) {
      keypad.querySelectorAll("button").forEach(button => button.disabled = value);
    }
    let idleTimer = null;
    function activityTime() {
      try { return Number(localStorage.getItem(ACTIVITY_KEY)) || 0; } catch { return 0; }
    }
    function scheduleIdleLock() {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = null;
      if (locked) return;
      const remaining = Math.max(0, LOCK_AFTER - (Date.now() - activityTime()));
      idleTimer = window.setTimeout(() => {
        if (locked) return;
        if (Date.now() - activityTime() >= LOCK_AFTER) setLocked(true);
        else scheduleIdleLock();
      }, remaining + 50);
    }
    function setLocked(value) {
      locked = value;
      layer.hidden = !value;
      try { localStorage.setItem(LOCK_KEY, value ? "1" : "0"); } catch {}
      if (value) {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = null;
        clearBuffer();
      } else scheduleIdleLock();
    }
    function setActivity() {
      const now = Date.now();
      if (now - lastTouch < 900) return;
      lastTouch = now;
      try { localStorage.setItem(ACTIVITY_KEY, String(now)); } catch {}
      scheduleIdleLock();
    }
    function renderPinSetup() {
      setupStage = "create"; firstPin = ""; clearBuffer();
      $("rsSecurityTitle").textContent = "Buat PIN keamanan";
      $("rsSecurityDescription").textContent = "Masukkan 6 angka pilihanmu untuk mengunci Finance Space.";
      $("rsPasskey").hidden = true;
      register.hidden = true;
      message("Sentuh angka pada keypad untuk membuat PIN.");
    }
    function renderUnlock() {
      setupStage = "unlock"; firstPin = ""; clearBuffer();
      $("rsSecurityTitle").textContent = "Selamat datang kembali.";
      $("rsSecurityDescription").textContent = "Masukkan PIN untuk membuka Finance Space.";
      $("rsPasskey").hidden = false;
      register.hidden = false;
      message("");
    }
    async function run(fn) {
      if (busy) return;
      busy = true; setKeypadDisabled(true); primary.disabled = true; register.disabled = true;
      try { await fn(); }
      catch (error) {
        clearBuffer();
        message(error.message || "Verifikasi gagal.");
      }
      finally { busy = false; setKeypadDisabled(false); primary.disabled = false; register.disabled = false; }
    }
    async function submitPin(pin) {
      if (setupStage === "create") {
        firstPin = pin;
        setupStage = "confirm";
        clearBuffer();
        $("rsSecurityTitle").textContent = "Konfirmasi PIN";
        $("rsSecurityDescription").textContent = "Masukkan kembali 6 angka PIN yang sama.";
        message("Ulangi PIN untuk memastikan tidak ada kesalahan.");
        return;
      }
      if (setupStage === "confirm") {
        if (pin !== firstPin) {
          firstPin = ""; setupStage = "create"; clearBuffer();
          $("rsSecurityTitle").textContent = "PIN tidak cocok";
          $("rsSecurityDescription").textContent = "Silakan buat PIN baru dan ulangi konfirmasinya.";
          message("Kedua PIN belum sama. Coba lagi.");
          return;
        }
        await run(async () => {
          await pinRequest("set", pin);
          pinEnabled = true;
          renderUnlock();
          setActivity();
          setLocked(true);
          message("PIN berhasil disimpan. Kamu bisa membuka aplikasi atau mendaftarkan Passkey.", true);
        });
        return;
      }
      await run(async () => {
        await pinRequest("verify", pin);
        pinVerifiedDuringBoot = true;
        message("");
        setActivity();
        await waitForPageReady();
        setLocked(false);
        preparingLayer.hidden = true;
      });
    }
    keypad.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button || busy || button.disabled) return;
      const digit = button.dataset.digit;
      if (digit !== undefined) {
        if (pinBuffer.length >= 6) return;
        pinBuffer += digit;
        renderDots();
        if (pinBuffer.length === 6) {
          const completePin = pinBuffer;
          window.setTimeout(() => submitPin(completePin), 100);
        }
        return;
      }
      if (button.dataset.action === "backspace") {
        pinBuffer = pinBuffer.slice(0, -1); renderDots();
      } else if (button.dataset.action === "clear") {
        clearBuffer();
      }
    });
    primary.onclick = async () => run(async () => {
      if (!supabase.auth.passkey?.startAuthentication || !supabase.auth.passkey?.verifyAuthentication) {
        throw new Error("API Passkey belum tersedia di browser ini. Muat ulang halaman.");
      }
      const clickStartedAt = performance.now();
      const challenge = await warmPasskeyChallenge();
      if (!challenge) throw new Error("Challenge Passkey belum siap. Coba lagi.");
      passkeyChallengeCache = null;

      // The network challenge was fetched in advance; the tap now starts the
      // browser authenticator ceremony without waiting for a Supabase round trip.
      message("Membuka Passkey...");
      const promptStartedAt = performance.now();
      console.info("[RamaSpace Passkey] Opening preloaded WebAuthn challenge", {
        clickToChallengeMs: Math.round(promptStartedAt - clickStartedAt),
        challengePrefetched: true
      });

      let credential;
      try {
        credential = await navigator.credentials.get({
          publicKey: deserializePasskeyRequestOptions(challenge.options)
        });
      } catch (error) {
        console.warn("[RamaSpace Passkey] WebAuthn prompt failed or cancelled:", error);
        warmPasskeyChallenge(true).catch(() => {});
        throw error;
      }
      if (!credential) {
        warmPasskeyChallenge(true).catch(() => {});
        throw new Error("Autentikasi Passkey dibatalkan.");
      }

      const verifyStartedAt = performance.now();
      const { data, error } = await supabase.auth.passkey.verifyAuthentication({
        challengeId: challenge.challengeId,
        credential: serializePasskeyCredential(credential)
      });
      console.info("[RamaSpace Passkey] Credential verification completed", {
        durationMs: Math.round(performance.now() - verifyStartedAt)
      });
      if (error) {
        warmPasskeyChallenge(true).catch(() => {});
        throw error;
      }
      if (data?.user?.id !== user.id) {
        await supabase.auth.signOut();
        throw new Error("Passkey tersebut terhubung ke akun yang berbeda. Masuk kembali dengan akun RamaSpace.");
      }

      // Fetch the next challenge for a future login while the current session opens.
      warmPasskeyChallenge(true).catch(error => console.warn("[RamaSpace Passkey] Next challenge prefetch failed:", error));
      pinVerifiedDuringBoot = true;
      setActivity();
      await waitForPageReady();
      setLocked(false);
      preparingLayer.hidden = true;
      message("");
    });
    register.onclick = async () => run(async () => {
      if (!supabase.auth.registerPasskey) throw new Error("Passkey belum tersedia. Perbarui browser atau coba perangkat lain.");
      const { data, error } = await supabase.auth.registerPasskey();
      if (error) throw error;
      message("Passkey berhasil didaftarkan.", true);
      register.textContent = "Passkey berhasil ditambahkan";
    });

    let status, statusAvailable = true;
    try {
      status = await pinRequest("status");
    } catch (error) {
      // Keep the already-visible PIN keypad usable. The server still validates every PIN attempt.
      statusAvailable = false;
      status = { pin_enabled: true };
      console.warn("RamaSpace PIN status check delayed:", error);
    }
    if (!pinVerifiedDuringBoot) {
      pinEnabled = !!status.pin_enabled;
      let last = activityTime();
      if (!last) { setActivity(); last = Date.now(); }
      if (!pinEnabled) { renderPinSetup(); setLocked(true); }
      else {
        renderUnlock();
        // Every fresh app/page launch starts locked, including Android force-stop/reopen.
        setLocked(true);
      }
      if (!statusAvailable) message("Status PIN belum termuat. Masukkan PIN; verifikasi tetap dilakukan oleh server.");
    }

    const events = ["pointerdown", "keydown", "touchstart", "scroll"];
    events.forEach(name => document.addEventListener(name, () => { if (!locked) setActivity(); }, { passive: true }));
    window.addEventListener("storage", event => {
      if (event.key === LOCK_KEY && event.newValue === "1" && !locked) setLocked(true);
    });
    document.addEventListener("visibilitychange", () => {
      // Lock as soon as the app is backgrounded or the screen is left.
      if (document.visibilityState === "hidden") {
        if (!locked) setLocked(true);
        return;
      }
      if (!locked && Date.now() - activityTime() >= LOCK_AFTER) setLocked(true);
    });
    // Persist the lock when the browser/app is closed or navigated away.
    window.addEventListener("pagehide", () => {
      try { localStorage.setItem(LOCK_KEY, "1"); } catch {}
    });
    setInterval(() => {
      if (!locked && Date.now() - activityTime() >= LOCK_AFTER) setLocked(true);
    }, 1000);
  })();
  return window.__ramaPersonalSecurityReady;
}
