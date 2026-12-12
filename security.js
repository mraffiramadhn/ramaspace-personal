const LOCK_KEY = "ramaspace-personal-locked";
const ACTIVITY_KEY = "ramaspace-personal-last-activity";
const LOCK_AFTER = 5 * 60 * 1000;

export function initPersonalSecurity(supabase) {
  if (window.__ramaPersonalSecurityReady) return window.__ramaPersonalSecurityReady;
  window.__ramaPersonalSecurityReady = (async () => {
    const userResult = await supabase.auth.getUser();
    const user = userResult.data?.user;
    if (!user) {
      await supabase.auth.signOut();
      window.location.replace("/");
      return;
    }
    const style = document.createElement("style");
    style.textContent = `
      #ramaSecurityLayer{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:20px;background:radial-gradient(ellipse at 50% 35%,#263b46 0%,#17232d 48%,#0b1118 100%);color:#f1eee8;font-family:inherit}
      #ramaSecurityLayer[hidden]{display:none!important}
      #ramaSecurityLayer .rs-security-card{width:min(100%,410px);padding:clamp(24px,6vw,34px);border:1px solid rgba(118,171,174,.28);border-radius:27px;background:rgba(20,31,40,.82);box-shadow:0 28px 90px rgba(0,0,0,.42),inset 0 1px rgba(255,255,255,.06);backdrop-filter:blur(18px)}
      #ramaSecurityLayer .rs-kicker{font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:#91bfc0;font-weight:800}
      #ramaSecurityLayer h2{font-size:25px;line-height:1.2;letter-spacing:-.045em;margin:10px 0 8px;font-weight:800}
      #ramaSecurityLayer p{font-size:12px;line-height:1.7;color:rgba(241,238,232,.68);margin:0 0 20px}
      #ramaSecurityLayer input{width:100%;min-height:54px;padding:12px 15px;border:1px solid rgba(145,191,192,.28);border-radius:14px;background:rgba(255,255,255,.055);color:#fff;font-family:inherit;font-size:20px;font-weight:700;line-height:1.2;letter-spacing:.32em;text-align:center;outline:none}
      #ramaSecurityLayer input:focus{border-color:#91bfc0;box-shadow:0 0 0 3px rgba(118,171,174,.16)}
      #ramaSecurityLayer button{width:100%;min-height:46px;border:1px solid rgba(145,191,192,.28);border-radius:13px;padding:11px 14px;background:#76ABAE;color:#10202a;font-family:inherit;font-size:12px;font-weight:800;cursor:pointer;margin-top:10px}
      #ramaSecurityLayer button.rs-secondary{background:rgba(255,255,255,.055);color:#f1eee8}
      #ramaSecurityLayer button:disabled{opacity:.55;cursor:wait}
      #ramaSecurityLayer .rs-message{min-height:18px;margin-top:12px;font-size:11px;color:#f2b6a9}
      #ramaSecurityLayer .rs-foot{margin-top:16px;text-align:center;font-size:10px;color:rgba(241,238,232,.4)}
      @media(prefers-reduced-motion:no-preference){#ramaSecurityLayer .rs-security-card{animation:rsCardIn .35s cubic-bezier(.2,.8,.2,1) both}@keyframes rsCardIn{from{opacity:0;transform:translateY(12px) scale(.985)}to{opacity:1;transform:none}}}
    `;
    document.head.appendChild(style);
    const layer = document.createElement("section");
    layer.id = "ramaSecurityLayer";
    layer.hidden = true;
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-modal", "true");
    layer.setAttribute("aria-labelledby", "rsSecurityTitle");
    layer.innerHTML = `<div class="rs-security-card">
      <div class="rs-kicker">RamaSpace · Personal Security</div>
      <h2 id="rsSecurityTitle">Aplikasi terkunci.</h2>
      <p id="rsSecurityDescription">Masukkan PIN untuk melanjutkan.</p>
      <div id="rsPinFields"></div>
      <button id="rsPrimary">Buka aplikasi</button>
      <button id="rsPasskey" class="rs-secondary">Gunakan Passkey</button>
      <button id="rsRegisterPasskey" class="rs-secondary">Daftarkan Passkey</button>
      <div id="rsSecurityMessage" class="rs-message" role="status" aria-live="polite"></div>
      <div class="rs-foot">Sesi akun tetap dilindungi oleh Supabase Authentication.</div>
    </div>`;
    document.body.appendChild(layer);
    const $ = id => layer.querySelector("#" + id);
    const fields = $("rsPinFields"), primary = $("rsPrimary"), passkey = $("rsPasskey"), register = $("rsRegisterPasskey");
    let pinEnabled = false, locked = false, busy = false, lastTouch = 0;

    async function pinRequest(action, pin) {
      const { data, error } = await supabase.functions.invoke("personal-pin-security", { body: { action, ...(pin ? { pin } : {}) } });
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
    function message(value) { $("rsSecurityMessage").textContent = value || ""; }
    function setLocked(value) {
      locked = value;
      layer.hidden = !value;
      try { localStorage.setItem(LOCK_KEY, value ? "1" : "0"); } catch {}
      if (value) setTimeout(() => fields.querySelector("input")?.focus(), 80);
    }
    function setActivity() {
      const now = Date.now();
      if (now - lastTouch < 900) return;
      lastTouch = now;
      try { localStorage.setItem(ACTIVITY_KEY, String(now)); } catch {}
    }
    function activityTime() {
      try { return Number(localStorage.getItem(ACTIVITY_KEY)) || 0; } catch { return 0; }
    }
    function renderPinSetup() {
      $("rsSecurityTitle").textContent = "Buat PIN keamanan.";
      $("rsSecurityDescription").textContent = "Buat PIN 6 digit untuk membuka RamaSpace setelah 5 menit tanpa aktivitas.";
      fields.innerHTML = '<input id="rsPinOne" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" placeholder="••••••" aria-label="Buat PIN 6 digit"><input id="rsPinTwo" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" placeholder="Ulangi PIN" aria-label="Ulangi PIN" style="margin-top:10px">';
      primary.textContent = "Simpan PIN";
      passkey.hidden = true;
      register.hidden = true;
      primary.onclick = async () => {
        const a = $("rsPinOne").value, b = $("rsPinTwo").value;
        if (!/^\d{6}$/.test(a)) return message("PIN harus terdiri dari 6 angka.");
        if (a !== b) return message("Konfirmasi PIN belum sama.");
        await run(async () => { await pinRequest("set", a); pinEnabled = true; renderUnlock(); setActivity(); setLocked(true); message("PIN tersimpan. Kamu bisa mendaftarkan Passkey atau langsung membuka aplikasi."); });
      };
    }
    function renderUnlock() {
      $("rsSecurityTitle").textContent = "Selamat datang kembali.";
      $("rsSecurityDescription").textContent = "Aplikasi terkunci setelah 5 menit tanpa aktivitas. Verifikasi untuk melanjutkan.";
      fields.innerHTML = '<input id="rsPinEntry" type="password" inputmode="numeric" autocomplete="current-password" maxlength="6" placeholder="••••••" aria-label="Masukkan PIN 6 digit">';
      primary.textContent = "Buka aplikasi";
      passkey.hidden = false;
      register.hidden = false;
      primary.onclick = async () => {
        const pin = $("rsPinEntry").value;
        if (!/^\d{6}$/.test(pin)) return message("Masukkan PIN 6 digit.");
        await run(async () => { await pinRequest("verify", pin); message(""); setActivity(); setLocked(false); });
      };
    }
    async function run(fn) {
      if (busy) return;
      busy = true; primary.disabled = true; passkey.disabled = true; register.disabled = true; message("Memverifikasi…");
      try { await fn(); }
      catch (error) { message(error.message || "Verifikasi gagal."); }
      finally { busy = false; primary.disabled = false; passkey.disabled = false; register.disabled = false; }
    }
    passkey.onclick = async () => run(async () => {
      if (!supabase.auth.signInWithPasskey) throw new Error("Passkey belum tersedia di browser ini.");
      const { data, error } = await supabase.auth.signInWithPasskey();
      if (error) throw error;
      if (data?.user?.id !== user.id) {
        await supabase.auth.signOut();
        throw new Error("Passkey tersebut terhubung ke akun yang berbeda. Masuk kembali dengan akun RamaSpace.");
      }
      setActivity(); setLocked(false); message("");
    });
    register.onclick = async () => run(async () => {
      if (!supabase.auth.registerPasskey) throw new Error("Passkey belum tersedia. Perbarui browser atau coba perangkat lain.");
      const { data, error } = await supabase.auth.registerPasskey();
      if (error) throw error;
      message("Passkey berhasil didaftarkan.");
      register.textContent = "Passkey berhasil ditambahkan";
    });

    let status;
    try {
      status = await pinRequest("status");
    } catch (error) {
      $("rsSecurityTitle").textContent = "Keamanan belum terhubung.";
      $("rsSecurityDescription").textContent = "RamaSpace belum bisa memverifikasi status PIN. Aplikasi tetap terkunci sampai layanan keamanan tersedia.";
      fields.innerHTML = "";
      primary.textContent = "Coba lagi";
      passkey.hidden = true;
      register.hidden = true;
      primary.onclick = () => window.location.reload();
      setLocked(true);
      message(error.message || "Layanan keamanan tidak tersedia.");
      return;
    }
    pinEnabled = !!status.pin_enabled;
    const storedLock = (() => { try { return localStorage.getItem(LOCK_KEY) === "1"; } catch { return false; } })();
    let last = activityTime();
    if (!last) { setActivity(); last = Date.now(); }
    if (!pinEnabled) { setLocked(true); renderPinSetup(); }
    else {
      renderUnlock();
      if (storedLock || Date.now() - last >= LOCK_AFTER) setLocked(true);
    }

    const events = ["pointerdown", "keydown", "touchstart", "scroll"];
    events.forEach(name => document.addEventListener(name, () => { if (!locked) setActivity(); }, { passive: true }));
    window.addEventListener("storage", event => {
      if (event.key === LOCK_KEY && event.newValue === "1" && !locked) setLocked(true);
      if (event.key === ACTIVITY_KEY && !locked) { /* shared activity timestamp is checked by the timer */ }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible" || locked) return;
      const elapsed = Date.now() - activityTime();
      if (elapsed >= LOCK_AFTER) setLocked(true);
    });
    setInterval(() => {
      if (locked) return;
      const elapsed = Date.now() - activityTime();
      if (elapsed >= LOCK_AFTER) setLocked(true);
    }, 1000);
  })();
  return window.__ramaPersonalSecurityReady;
}
