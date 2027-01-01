// Parloma, pagine del sito: la voce delle frasi, i dialoghi, gli esercizi e la colomba che segna la pagina. Nessuna libreria, niente salvato.
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  document.documentElement.classList.add("js");

  // ---- voce: una alla volta, con le parole che si accendono
  let now = null;
  const split = (p) => {
    if (!p.dataset.pronta) { const words = p.textContent.trim().split(/\s+/); p.textContent = ""; words.forEach((w, i) => { const e = document.createElement("i"); e.textContent = w; if (i) p.append(" "); p.append(e); }); p.dataset.pronta = "1"; p.classList.add("accesa"); }
    return $$("i", p);
  };
  const quiet = () => { if (!now) return; now.audio.pause(); clearInterval(now.clock); now.words.forEach((e) => e.classList.remove("si")); now.box?.classList.remove("ora"); const n = now; now = null; n.done(false); };
  const say = (src, line, box) => new Promise((done) => {
    quiet();
    const audio = new Audio(src), words = line ? split(line) : [], me = { audio, words, box, done, clock: 0 };
    now = me; box?.classList.add("ora");
    const end = (ok) => { clearInterval(me.clock); words.forEach((e) => e.classList.remove("si")); box?.classList.remove("ora"); if (now === me) now = null; done(ok); };
    audio.addEventListener("playing", () => { me.clock = setInterval(() => { const d = audio.duration || 2.4, n = Math.ceil((audio.currentTime / (d * .9)) * words.length); words.forEach((e, i) => e.classList.toggle("si", i < n)); }, 60); });
    audio.addEventListener("ended", () => end(true)); audio.addEventListener("error", () => end(false)); audio.play().catch(() => end(false));
  });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-v]");
    if (b) { const box = b.closest("li,.voce"); return say(b.dataset.v, box && $("[lang=en]", box), box?.matches("li") ? box : null); }
    const all = e.target.closest("[data-tutto]");
    if (all) { for (const li of $$("li", all.closest(".dialogo"))) if (!(await say(li.dataset.a, $("[lang=en]", li), li))) return; }
  });

  // ---- esercizi: scegli, e ti dice perché. Chi sbaglia vede il giallo, mai il rosso
  for (const box of $$(".prova")) {
    const sets = $$("fieldset", box), tot = $(".fatte", box); let done = 0, good = 0;
    sets.forEach((f) => $$("button", f).forEach((b) => b.addEventListener("click", () => {
      const ok = b.dataset.ok === "1"; $$("button", f).forEach((x) => { x.disabled = true; if (x.dataset.ok === "1") x.classList.add("ok"); });
      if (!ok) b.classList.add("no"); const w = $(".perche", f); w.hidden = false; w.prepend(ok ? "Giusto. " : "Quasi. "); done += 1; good += ok ? 1 : 0;
      tot.textContent = done === sets.length ? `${good} su ${sets.length} al primo colpo` : `${done} di ${sets.length}`;
      if (f.dataset.a) say(f.dataset.a);
    })));
  }
  for (const c of $$(".carta")) c.addEventListener("click", () => {
    const on = c.classList.toggle("girata"), [a, b] = [$("b", c), $("span", c)]; a.textContent = on ? c.dataset.en : c.dataset.it; a.lang = on ? "en" : "it"; b.textContent = on ? c.dataset.nota : "Dilla in inglese, poi tocca";
    if (on && c.dataset.a) say(c.dataset.a);
  });

  // ---- la colomba, l'indice e quello che entra
  const pi = $("#pi"), pc = $("#pc"), root = document.documentElement; let busy = false;
  const move = () => { busy = false; const p = Math.min(1, Math.max(0, scrollY / Math.max(1, root.scrollHeight - innerHeight))); pi.style.transform = `scaleX(${p})`; pc.style.transform = `translateX(${p * 100}%)`; };
  const ask = () => { if (!busy) { busy = true; requestAnimationFrame(move); } };
  addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask); ask();
  const links = $$(".indice a"), heads = links.map((a) => $(a.hash)).filter(Boolean);
  if (heads.length) { const seen = new IntersectionObserver((l) => l.forEach((x) => { if (x.isIntersecting) links.forEach((a) => a.classList.toggle("qui", a.hash === "#" + x.target.id)); }), { rootMargin: "-90px 0px -65% 0px" }); heads.forEach((h) => seen.observe(h)); }
  const io = new IntersectionObserver((l) => l.forEach((x) => { if (x.isIntersecting) { io.unobserve(x.target); x.target.classList.add("in"); } }), { threshold: .2 });
  $$("[data-r],.fine .qui").forEach((e) => io.observe(e));
})();
