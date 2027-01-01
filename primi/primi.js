// parloma.it/primi: Google oppure email e codice, poi fatto. Nessuna libreria: l'accesso vive in una variabile e si chiude alla fine.
// Con Google si va alla sua pagina e si torna qui: nel frattempo il browser tiene un codice usa e getta (sessionStorage), cancellato al ritorno.
(() => {
  const box = document.getElementById("modulo");
  if (!box) return;
  const $ = (id) => document.getElementById(id);
  const { api, key, google: client, bozza } = box.dataset;
  const HERE = "https://parloma.it/primi/"; // l'indirizzo registrato su Google: deve essere identico
  const from = (new URLSearchParams(location.search).get("da") || "sito").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
  let email = "";
  let wait = 0;
  let timer = 0;
  let pass = ""; // il codice vale una volta sola: se dopo cade la rete, si riprova senza chiederne un altro

  const post = async (path, body, token) => {
    if (bozza) throw { kind: "bozza" };
    let r;
    try {
      r = await fetch(api + path, { method: "POST", headers: { apikey: key, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
    } catch {
      throw { kind: "rete" };
    }
    const data = await r.json().catch(() => null);
    if (r.ok) return data;
    const code = String(data?.error_code || data?.code || "");
    const msg = String(data?.msg || data?.message || "");
    if (r.status === 429 || /rate_limit|over_/.test(code)) throw { kind: "troppi" };
    if (/otp_expired|otp_disabled|invalid_credentials/.test(code) || /expired|invalid token/i.test(msg)) throw { kind: "codice" };
    if (/email_address_invalid|validation_failed/.test(code)) throw { kind: "email" };
    if (msg === "closed") throw { kind: "chiuso" };
    throw { kind: "altro" };
  };

  const words = {
    rete: "Non riesco a collegarmi. Controlla la connessione e riprova.",
    troppi: "In questo momento le richieste sono troppe. Riprova tra qualche minuto.",
    codice: "Questo codice non va bene, oppure è scaduto. Controlla le cifre o fattene mandare un altro.",
    email: "Controlla l’indirizzo: sembra che ci sia un errore.",
    google: "L’accesso con Google non è riuscito. Riprova, oppure usa la tua email.",
    bozza: "Questa è la bozza del sito: qui l’iscrizione non parte.",
    chiuso: "Le iscrizioni anticipate sono chiuse. Il tuo account c’è: quando esce l’app entri con questa email.",
    altro: "Qualcosa non ha funzionato. Riprova, oppure scrivi ad assistenza@parloma.it.",
  };
  const say = (id, kind) => {
    $(id).textContent = kind ? words[kind] || words.altro : "";
  };
  const show = (id, focus) => {
    for (const s of ["passo-email", "passo-codice", "passo-attesa", "passo-fatto"]) $(s).hidden = s !== id;
    if (focus) $(focus).focus();
  };
  const busy = (form, on) => {
    form.querySelector("button[type=submit]").disabled = on;
    form.setAttribute("aria-busy", on ? "true" : "false");
  };
  const countdown = () => {
    clearInterval(timer);
    wait = 60;
    const again = $("rimanda");
    const draw = () => {
      again.disabled = wait > 0;
      again.textContent = wait > 0 ? `Mandami un altro codice (tra ${wait} s)` : "Mandami un altro codice";
    };
    draw();
    timer = setInterval(() => {
      wait -= 1;
      draw();
      if (wait <= 0) clearInterval(timer);
    }, 1000);
  };
  const send = () => post("/auth/v1/otp", { email, create_user: true });

  // l'iscrizione vera e propria, uguale per Google e per l'email
  const join = async (news, source) => {
    await post("/rest/v1/rpc/join_founders", { p_source: source }, pass);
    // la risposta sulle novità si salva solo se è sì: il no resta «non ha ancora scelto», e lo chiede l'app
    if (news) await post("/rest/v1/rpc/set_news", { p_on: true }, pass).catch(() => {});
    post("/auth/v1/logout", {}, pass).catch(() => {});
    pass = "";
  };
  const done = () => {
    $("con-chi").textContent = email;
    show("passo-fatto", "fatto");
  };

  $("passo-email").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    email = $("email").value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return say("errore-email", "email");
    say("errore-email");
    busy(f, true);
    try {
      await send();
      $("a-chi").textContent = email;
      $("codice").value = "";
      say("errore-codice");
      show("passo-codice", "codice");
      countdown();
    } catch (x) {
      say("errore-email", x.kind);
    }
    busy(f, false);
  });

  $("rimanda").addEventListener("click", async () => {
    say("errore-codice");
    countdown();
    try {
      await send();
    } catch (x) {
      say("errore-codice", x.kind);
    }
  });
  $("cambia").addEventListener("click", () => {
    pass = "";
    show("passo-email", "email");
  });

  $("passo-codice").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const token = $("codice").value.replace(/\D/g, "");
    if (token.length < 6) return say("errore-codice", "codice");
    say("errore-codice");
    busy(f, true);
    try {
      if (!pass) pass = (await post("/auth/v1/verify", { type: "email", email, token })).access_token;
      await join($("novita").checked, from);
      clearInterval(timer);
      done();
    } catch (x) {
      say("errore-codice", x.kind);
    }
    busy(f, false);
  });

  // ---- Google: si chiede solo l'email. La firma del gettone la controlla il server, insieme al codice usa e getta
  const SAFE = "parloma-accesso";
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
  $("google")?.addEventListener("click", async () => {
    say("errore-google");
    if (bozza) return say("errore-google", "bozza");
    $("google").disabled = true;
    try {
      const nonce = random();
      const state = random();
      sessionStorage.setItem(SAFE, JSON.stringify({ nonce, state, news: $("novita").checked, from }));
      const hashed = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce)));
      location.assign("https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({ client_id: client, redirect_uri: HERE, response_type: "id_token", scope: "openid email", nonce: hashed, state, prompt: "select_account", hl: "it" }));
    } catch {
      say("errore-google", "google");
      $("google").disabled = false;
    }
  });
  addEventListener("pageshow", () => {
    if ($("google")) $("google").disabled = false; // chi torna indietro senza scegliere lo ritrova attivo
  });
  const back = async () => {
    const q = new URLSearchParams(location.hash.slice(1));
    if (!q.has("id_token") && !q.has("error")) return;
    history.replaceState(null, "", location.pathname + location.search); // via il gettone dall'indirizzo, subito
    let kept = null;
    try {
      kept = JSON.parse(sessionStorage.getItem(SAFE));
      sessionStorage.removeItem(SAFE);
    } catch {}
    if (q.get("error") === "access_denied") return;
    if (!kept || !q.get("id_token") || q.get("state") !== kept.state) return say("errore-google", "google");
    show("passo-attesa");
    try {
      const data = await post("/auth/v1/token?grant_type=id_token", { provider: "google", id_token: q.get("id_token"), nonce: kept.nonce });
      pass = data.access_token;
      email = data.user.email;
      await join(kept.news, kept.from);
      $("come").textContent = "lo stesso account Google, o con questa email";
      done();
    } catch (x) {
      pass = "";
      show("passo-email");
      say("errore-google", ["rete", "troppi", "chiuso"].includes(x.kind) ? x.kind : "google");
    }
  };
  if ($("google")) back();

  $("amico").addEventListener("click", async () => {
    const url = "https://parloma.it/primi/?da=amico";
    const text = "Sto aspettando Parloma, un’app per imparare l’inglese. Chi si iscrive prima del lancio ce l’ha gratis per sempre:";
    if (navigator.share) return navigator.share({ text, url }).catch(() => {});
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      $("amico").textContent = "Link copiato";
    } catch {
      location.href = `mailto:?subject=${encodeURIComponent("Parloma")}&body=${encodeURIComponent(`${text} ${url}`)}`;
    }
  });
})();
