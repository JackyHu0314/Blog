import { html, useState, useEffect, useLayoutEffect, useRef } from "../vendor/preact-htm.js";
import { TOUR_STEPS } from "../lib/tour.js";
import { reducedMotion, markSeen } from "../lib/motion.js";
import { playSeen } from "../lib/fx/seen.js";
import { leaveCard } from "../lib/fx/index.js";
import { isPhone } from "./ui.js";

const GAP = 16;
const MARGIN = 14;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Spotlight onboarding tour with timed caption beats, synchronized sub-element callouts, and live choreographed demos
// running against an isolated in-memory preview board (never mutating real user data).
export function Tour({ emptyReal, doc, setUi, setPop, openPop, locate, tourCall, resetTourDoc, onFinish }) {
  const steps = TOUR_STEPS;
  const [idx, setIdx] = useState(0);
  const [beatIdx, setBeatIdx] = useState(0);
  const [runKey, setRunKey] = useState(0);
  // spot tracks the live target element (60fps during scrolls and header transitions);
  // cardSpot holds the predicted final resting box of the target so the guide card glides once straight to its resting
  // side instead of flipping top/left/bottom while the page scrolls
  const [spot, setSpot] = useState(null);
  const [cardSpot, setCardSpot] = useState(null);
  const [subSpot, setSubSpot] = useState(null);
  const [tapPing, setTapPing] = useState(null);
  const [tracking, setTracking] = useState(false);
  const [cardSize, setCardSize] = useState({ w: 368, h: 230 });
  const [beatInd, setBeatInd] = useState(null);
  const cardRef = useRef(null);
  const beatsRef = useRef(null);
  const measureRef = useRef(null);
  const docRef = useRef(doc);
  docRef.current = doc;

  const step = steps[idx] ?? steps[0];
  const beat = step.beats[beatIdx] ?? step.beats[0];
  const isFirst = idx === 0;
  const isLast = idx === steps.length - 1;

  const finish = (startEdit = false) => {
    setPop(null);
    setUi({ editMode: startEdit, settings: false, editing: null, adding: null, locate: null });
    onFinish(startEdit);
  };
  const goStep = (nextIdx) => {
    resetTourDoc();
    setPop(null);
    setIdx(nextIdx);
    setBeatIdx(0);
    setRunKey((k) => k + 1);
  };
  const prev = () => { if (!isFirst) goStep(idx - 1); };
  const next = () => (isLast ? finish(emptyReal) : goStep(idx + 1));
  const replay = () => { resetTourDoc(); setPop(null); setBeatIdx(0); setRunKey((k) => k + 1); };
  const jumpBeat = (k) => {
    if (k <= beatIdx) resetTourDoc();
    setPop(null);
    setBeatIdx(k);
    setRunKey((n) => n + 1);
  };

  // Mark <html data-tour="1"> so live demo popovers rise above the dim mask while staying non-interactive
  useEffect(() => {
    document.documentElement.dataset.tour = "1";
    return () => { delete document.documentElement.dataset.tour; };
  }, []);

  useLayoutEffect(() => {
    setPop(null);
    setTapPing(null);
    setUi({
      editMode: !!step.ui?.editMode,
      settings: !!step.ui?.settings,
      editing: null,
      adding: null,
      locate: null,
    });
  }, [step.id, runKey]);

  // Auto-advance beats within the current step, stopping calmly on the last beat so the user decides when to move on
  useEffect(() => {
    if (beatIdx >= step.beats.length - 1) return;
    const ms = reducedMotion() ? Math.max(2400, beat.ms ?? 3200) : (beat.ms ?? 3400);
    const t = setTimeout(() => setBeatIdx((b) => Math.min(step.beats.length - 1, b + 1)), ms);
    return () => clearTimeout(t);
  }, [idx, beatIdx, runKey]);

  // Measure the guide card itself and slide the active-beat indicator bar
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) {
        setCardSize((s) => (Math.abs(s.w - r.width) < 1 && Math.abs(s.h - r.height) < 1 ? s : { w: r.width, h: r.height }));
      }
    }
    const active = beatsRef.current?.querySelector(`[data-beat="${beatIdx}"]`);
    setBeatInd(active ? { y: active.offsetTop, h: active.offsetHeight } : null);
  }, [idx, beatIdx, spot, emptyReal]);

  // Synchronously measure on layout (eliminating any initial full-screen dim flash) and keep tracking across smooth scrolls,
  // ResizeObserver changes, and the header bar's 300ms expand/shrink transition whenever scrollY crosses 20px.
  useLayoutEffect(() => {
    let alive = true, raf = 0, trackUntil = 0, settleTimer = 0, autoScrollUntil = 0;

    const getMainEl = () => (beat.target ? beat.target() : null) ?? step.target();
    const getSubEl = () => (beat.sub ? beat.sub() : null);

    const rectOf = (el) => {
      if (!el) return null;
      if (Array.isArray(el)) {
        const rs = el.map(rectOf).filter((x) => x && (x.width || x.height));
        if (!rs.length) return null;
        const left = Math.min(...rs.map((x) => x.left)), top = Math.min(...rs.map((x) => x.top));
        const right = Math.max(...rs.map((x) => x.right)), bottom = Math.max(...rs.map((x) => x.bottom));
        return { left, top, right, bottom, width: right - left, height: bottom - top };
      }
      if (el.classList.contains("drawer")) {
        return { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight, right: el.offsetLeft + el.offsetWidth, bottom: el.offsetTop + el.offsetHeight };
      }
      return el.getBoundingClientRect();
    };

    const toSpot = (r, fixed) => {
      if (!r || (!r.width && !r.height)) return null;
      const pad = beat.pad ?? step.pad ?? 8;
      const radius = beat.radius ?? step.radius ?? 12;
      const hdrH = document.querySelector("header")?.getBoundingClientRect().height ?? 80;
      const minTop = fixed ? 6 : Math.min(r.top - pad, Math.max(8, hdrH + 4));
      const left = clamp(r.left - pad, 6, innerWidth - 6);
      const right = clamp(r.right + pad, left, innerWidth - 6);
      const top = clamp(r.top - pad, fixed ? 6 : Math.max(6, minTop), innerHeight - 6);
      const bottom = clamp(r.bottom + pad, top, innerHeight - 6);
      return { left, top, width: right - left, height: bottom - top, right, bottom, radius, fixed };
    };

    const computeScrollY = (el, r) => {
      const firstEl = Array.isArray(el) ? el[0] : el;
      if (!firstEl || !r) return scrollY;
      if ((step.id === "welcome" || (step.id === "edit" && beatIdx === 0)) && !beat.target) return 0;
      if (firstEl.closest("header, .drawer")) return scrollY;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - innerHeight);
      if (beat.demo === "locate-item") {
        // Match ItemRow's scrollIntoView({ block: "center" }) so the predicted resting spot matches pixel-for-pixel
        return clamp(scrollY + r.top + r.height / 2 - innerHeight / 2, 0, maxScroll);
      }
      const hdrH = document.querySelector("header")?.getBoundingClientRect().height ?? 80;
      const avail = innerHeight - hdrH - 32;
      const desired = r.height < avail - 240
        ? scrollY + r.top - hdrH - Math.min(84, Math.max(24, (avail - r.height) * 0.22))
        : scrollY + r.top - hdrH - 20;
      return clamp(desired, 0, maxScroll);
    };

    const measure = ({ syncCard = true } = {}) => {
      const el = getMainEl();
      const firstEl = Array.isArray(el) ? el[0] : el;
      const fixed = !!firstEl?.closest("header, .drawer");
      const nextSpot = toSpot(rectOf(el), fixed);
      if (nextSpot) {
        setSpot((p) => (sameBox(p, nextSpot) ? p : nextSpot));
        if (syncCard && performance.now() >= autoScrollUntil) {
          setCardSpot((p) => (sameBox(p, nextSpot) ? p : nextSpot));
        }
      }

      const subEl = getSubEl();
      const sr = subEl ? subEl.getBoundingClientRect() : null;
      if (!sr || (!sr.width && !sr.height) || sr.bottom < 0 || sr.top > innerHeight) {
        setSubSpot(null);
      } else {
        const spad = 4;
        const nextSub = {
          left: clamp(sr.left - spad, 4, innerWidth - 4),
          top: clamp(sr.top - spad, 4, innerHeight - 4),
          width: Math.max(0, Math.min(innerWidth - 4, sr.right + spad) - Math.max(4, sr.left - spad)),
          height: Math.max(0, Math.min(innerHeight - 4, sr.bottom + spad) - Math.max(4, sr.top - spad)),
          radius: Math.min(12, Math.max(7, parseFloat(getComputedStyle(subEl).borderRadius) + 3 || 9)),
        };
        setSubSpot((p) => (sameBox(p, nextSub) ? p : nextSub));
      }
    };

    const tick = () => {
      if (!alive) return;
      measure();
      if (performance.now() < trackUntil) raf = requestAnimationFrame(tick);
      else raf = 0;
    };
    const trackFor = (ms, live = false) => {
      if (live) {
        setTracking(true);
        clearTimeout(settleTimer);
        settleTimer = setTimeout(() => alive && setTracking(false), ms + 40);
      }
      trackUntil = Math.max(trackUntil, performance.now() + ms);
      if (!raf) raf = requestAnimationFrame(tick);
    };
    measureRef.current = () => { measure(); trackFor(260, true); };

    const enterTarget = () => {
      const el = getMainEl();
      if (!el) return false;
      const firstEl = Array.isArray(el) ? el[0] : el;
      const fixed = !!firstEl?.closest("header, .drawer");
      const r = rectOf(el);
      if (!r || (!r.width && !r.height)) return false;

      const targetY = computeScrollY(el, r);
      const dy = targetY - scrollY;
      const willScroll = Math.abs(dy) > 12;
      // Predict the exact resting box after smooth scroll so the guide card glides straight to its final side in one move
      const predictedRect = fixed ? r : { left: r.left, right: r.right, top: r.top - dy, bottom: r.bottom - dy, width: r.width, height: r.height };
      const predictedSpot = toSpot(predictedRect, fixed);
      if (predictedSpot) setCardSpot((p) => (sameBox(p, predictedSpot) ? p : predictedSpot));

      if (willScroll) {
        const behavior = reducedMotion() ? "auto" : "smooth";
        autoScrollUntil = performance.now() + (reducedMotion() ? 60 : 620);
        window.scrollTo({ top: targetY, behavior });
      }
      measure({ syncCard: !willScroll });
      trackFor(reducedMotion() ? 140 : 820);
      return true;
    };

    // If the target already exists in the DOM (most steps), measure synchronously before paint so there is zero flash;
    // for steps that mount a new element via step.ui (settings drawer, layout-edit buttons), wait for it to mount
    let startTimer = 0;
    if (step.ui?.settings || step.ui?.editMode || !enterTarget()) {
      startTimer = setTimeout(() => { if (alive) enterTarget(); }, step.ui?.settings ? 45 : 20);
    }

    const onScroll = () => { measure(); trackFor(460, true); };
    const onResize = () => { autoScrollUntil = 0; measure(); trackFor(260, true); };
    const onHdrTransition = () => { trackFor(420, true); };

    const hdrBar = document.querySelector("header .bar");
    const drawerEl = document.querySelector(".drawer");
    const ro = new ResizeObserver(() => { if (alive) { measure(); trackFor(220, true); } });
    if (hdrBar) {
      ro.observe(hdrBar);
      hdrBar.addEventListener("transitionrun", onHdrTransition);
      hdrBar.addEventListener("transitionend", onHdrTransition);
    }
    if (drawerEl) drawerEl.addEventListener("scroll", onScroll, { passive: true });
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onResize);
    return () => {
      alive = false;
      measureRef.current = null;
      clearTimeout(startTimer);
      clearTimeout(settleTimer);
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (hdrBar) {
        hdrBar.removeEventListener("transitionrun", onHdrTransition);
        hdrBar.removeEventListener("transitionend", onHdrTransition);
      }
      if (drawerEl) drawerEl.removeEventListener("scroll", onScroll);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onResize);
    };
  }, [step.id, beatIdx, runKey]);

  // Re-measure spotlight boxes whenever the preview doc updates (e.g. a card leaves or a new item appears) without re-scrolling
  useEffect(() => { measureRef.current?.(); }, [doc]);

  // Live choreographed beat actions: runs the board's real effects & popovers on the isolated preview doc
  useEffect(() => {
    let alive = true;
    const timers = [];
    const wait = (ms) => new Promise((ok) => { const t = setTimeout(() => ok(), ms); timers.push(t); });
    const reduced = reducedMotion();

    const typeInto = async (input, text, delay) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      for (let i = 1; i <= text.length; i++) {
        if (!alive || !input.isConnected) return false;
        setter.call(input, text.slice(0, i));
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await wait(delay);
      }
      await wait(240);
      return alive;
    };

    const run = async () => {
      const demo = beat.demo;
      setTapPing(null);
      if (!demo) { setPop(null); return; }

      if (demo === "agent-seen") {
        await wait(reduced ? 180 : 650);
        if (!alive) return;
        const card = document.querySelector('[data-agent-card="tour-i1"]');
        if (!card) return;
        const r = card.getBoundingClientRect();
        const cx = r.left + r.width * 0.5, cy = r.top + r.height * 0.42;
        if (!reduced) {
          setTapPing({ x: cx, y: cy, n: 1 });
          await wait(190);
          if (!alive) return;
          setTapPing({ x: cx, y: cy, n: 2 });
        }
        playSeen(docRef.current.theme, card, cx, cy);
        markSeen("tour-i1");
        card.closest(".agent-grid")?._snap?.();
        await tourCall("PATCH", "/api/items/tour-i1", { seen: true });
        await wait(450);
        if (alive) setTapPing(null);
      } else if (demo === "agent-done") {
        await wait(reduced ? 200 : 520);
        if (!alive) return;
        const card = document.querySelector('[data-agent-card="tour-i2"]');
        const track = card?.querySelector(".ag-done.slide");
        const knob = track?.querySelector(".knob");
        if (!card || !track || !knob) return;
        const max = Math.max(0, track.clientWidth - knob.offsetWidth - 2 * knob.offsetLeft);
        if (!reduced && max > 0) {
          card.dataset.still = "1";
          track.classList.add("dragging");
          const t0 = performance.now(), dur = 640;
          await new Promise((done) => {
            const frame = () => {
              if (!alive || !track.isConnected) return done();
              const raw = clamp((performance.now() - t0) / dur, 0, 1);
              const p = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
              track.style.setProperty("--x", `${(max * p).toFixed(1)}px`);
              track.style.setProperty("--p", p.toFixed(3));
              if (raw < 1) requestAnimationFrame(frame);
              else done();
            };
            requestAnimationFrame(frame);
          });
          if (!alive) { track.classList.remove("dragging"); track.style.setProperty("--x", "0px"); track.style.setProperty("--p", "0"); delete card.dataset.still; return; }
          track.classList.remove("dragging");
          track.classList.add("done");
        }
        await leaveCard(card, knob, docRef.current.theme, () => {
          card.closest(".agent-grid")?._snap?.();
          return tourCall("PATCH", "/api/items/tour-i2", { status: "done" });
        });
      } else if (demo === "open-status") {
        await wait(reduced ? 180 : 520);
        if (!alive) return;
        const pill = document.querySelector('.item[data-id="tour-i3"] .pill');
        if (pill && !isPhone()) openPop("status", "tour-i3", pill);
      } else if (demo === "add-item") {
        setPop(null);
        await wait(reduced ? 150 : 420);
        if (!alive) return;
        setUi({ adding: "i:tour-g-main" });
        await wait(140);
        if (!alive) return;
        const input = document.querySelector('main section.block[id="b-s-tour-s-dev"] .card .add input');
        const sampleText = "补充接口边界用例";
        if (input && !reduced && !(await typeInto(input, sampleText, 75))) return;
        if (!alive) return;
        await tourCall("POST", "/api/items", { group: "tour-g-main", title: sampleText });
        setUi({ adding: null });
      } else if (demo === "open-picker") {
        setPop(null);
        await wait(reduced ? 180 : 480);
        if (!alive) return;
        const dueEl = document.querySelector('.item[data-id="tour-i3"] .due');
        if (dueEl && !isPhone()) openPop("picker", "tour-i3", dueEl);
      } else if (demo === "check-in") {
        await wait(reduced ? 180 : 560);
        if (!alive) return;
        const dot = document.querySelector("#b-repeat .hab .c.today .dot:not(.done):not(.off):not(.future)");
        if (dot) dot.click();
      } else if (demo === "locate-item") {
        await wait(reduced ? 120 : 280);
        if (!alive) return;
        locate("tour-i3");
      } else if (demo === "play-egg") {
        await wait(reduced ? 180 : 580);
        if (!alive || reduced) return;
        const egg = document.querySelector("#b-done .egg:not(:disabled)");
        if (egg && !egg.classList.contains("on")) egg.click();
      } else if (demo === "switch-hero") {
        await wait(reduced ? 200 : 620);
        if (!alive) return;
        const picker = document.querySelector(".hero-picker");
        if (picker) {
          const r = picker.getBoundingClientRect();
          picker.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, clientX: r.left + r.width / 2 + 100, clientY: r.top + r.height / 2 }));
        }
      } else if (demo === "add-section") {
        await wait(reduced ? 160 : 520);
        if (!alive) return;
        setUi({ adding: "s" });
        await wait(160);
        if (!alive) return;
        const input = document.querySelector(".addblock input");
        const title = "学习计划";
        if (input && !reduced && !(await typeInto(input, title, 95))) return;
        if (!alive) return;
        await tourCall("POST", "/api/sections", { title });
        setUi({ adding: null });
      } else if (demo === "drawer-top") {
        await wait(80);
        const drawer = document.querySelector(".drawer");
        if (drawer) drawer.scrollTo({ top: 0, behavior: "auto" });
      } else if (demo === "drawer-bottom") {
        await wait(reduced ? 120 : 380);
        if (!alive) return;
        const drawer = document.querySelector(".drawer");
        if (drawer) drawer.scrollTo({ top: drawer.scrollHeight, behavior: reduced ? "auto" : "smooth" });
      }
    };

    run();
    return () => {
      alive = false;
      for (const t of timers) clearTimeout(t);
    };
  }, [step.id, beatIdx, runKey]);

  // Keyboard navigation: Esc closes, Left / Right steps, Enter advances; captured before App's own Esc handler
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); finish(false); }
      else if (e.key === "ArrowRight" || e.key === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); e.stopImmediatePropagation(); prev(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [idx, emptyReal, steps.length]);

  const placed = placeCard(cardSpot ?? spot, cardSize, beat.preferSide ?? step.preferSide, isPhone());
  const num = `${String(idx + 1).padStart(2, "0")} / ${String(steps.length).padStart(2, "0")}`;

  return html`<div class=${`tour-root ${spot ? "ready" : ""}`} role="dialog" aria-modal="true" aria-label=${step.title}>
    <div class="tour-shield" aria-hidden="true"></div>
    ${spot ? html`<div class=${`tour-spot ${tracking ? "scrolling" : ""}`} style=${{
      left: `${spot.left}px`, top: `${spot.top}px`, width: `${spot.width}px`, height: `${spot.height}px`,
      borderRadius: `${spot.radius}px`,
    }}></div>` : null}
    ${subSpot ? html`<div class=${`tour-sub ${tracking ? "scrolling" : ""}`} key=${`${step.id}:${beatIdx}:${runKey}`} style=${{
      left: `${subSpot.left}px`, top: `${subSpot.top}px`, width: `${subSpot.width}px`, height: `${subSpot.height}px`,
      borderRadius: `${subSpot.radius}px`,
    }}></div>` : null}
    ${tapPing ? html`<div class="tour-tap" key=${`${tapPing.x}:${tapPing.y}:${tapPing.n}`} style=${{ left: `${tapPing.x}px`, top: `${tapPing.y}px` }}></div>` : null}
    ${spot ? html`<div class=${`tour-card ${placed.side ? `side-${placed.side}` : "side-float"}`} ref=${cardRef} style=${placed.style}>
      ${placed.arrow ? html`<span class="tour-arrow" style=${placed.arrow}></span>` : null}
      <div class="tour-head">
        <span class="tour-step mono">${num}</span>
        <span class="grow"></span>
        <button class="tour-replay" title="重播本步" onClick=${replay}>↻ 重播</button>
        <button class="tour-skip" onClick=${() => finish(false)}>${isLast ? "关闭" : "跳过"}</button>
      </div>
      <h3 class="tour-title">${step.title}</h3>
      <div class="tour-beats" ref=${beatsRef}>
        ${beatInd ? html`<span class="tour-beat-ind" style=${{ transform: `translateY(${beatInd.y}px)`, height: `${beatInd.h}px` }}></span>` : null}
        ${step.beats.map((b, k) => {
          const text = (emptyReal && b.emptyText) ? b.emptyText : b.text;
          const on = k === beatIdx, past = k < beatIdx;
          const auto = on && k < step.beats.length - 1;
          return html`<button key=${`${step.id}:${k}:${runKey}`} data-beat=${k} class=${`tour-beat ${on ? "on" : past ? "past" : ""}`}
            style=${auto ? { "--dur": `${b.ms ?? 3400}ms` } : null} onClick=${() => jumpBeat(k)}>
            <span>${text}</span>
            ${auto ? html`<i class="tour-beat-bar"></i>` : null}
          </button>`;
        })}
      </div>
      <div class="tour-foot">
        <div class="tour-dots" aria-hidden="true">
          ${steps.map((s, k) => html`<span key=${s.id} class=${`tour-dot ${k === idx ? "on" : k < idx ? "done" : ""}`}></span>`)}
        </div>
        <div class="tour-actions">
          ${!isFirst ? html`<button class="btn tour-btn" onClick=${prev}>上一步</button>` : null}
          <button class="btn dark tour-btn" onClick=${next}>${isLast ? (emptyReal ? "开始建分区" : "完成") : "下一步"}</button>
        </div>
      </div>
    </div>` : null}
  </div>`;
}

function sameBox(a, b) {
  if (!a || !b) return false;
  return Math.abs(a.left - b.left) < 0.5 && Math.abs(a.top - b.top) < 0.5
    && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5 && a.radius === b.radius;
}

// Always returns pixel { left, top } (never mixing top and bottom) so every card glide interpolates smoothly without teleporting
function placeCard(spot, size, preferSide, phone) {
  const vw = innerWidth, vh = innerHeight;
  const cw = phone ? Math.min(vw - 24, 420) : Math.min(size.w || 368, vw - MARGIN * 2);
  const ch = size.h || 230;
  if (!spot) {
    return { side: "", style: { left: `${Math.round((vw - cw) / 2)}px`, top: `${Math.round((vh - ch) / 2)}px` }, arrow: null };
  }
  const cx = spot.left + spot.width / 2, cy = spot.top + spot.height / 2;

  if (phone) {
    const left = Math.round((vw - cw) / 2);
    if (vh - spot.bottom >= ch + GAP + MARGIN) {
      return { side: "bottom", style: { left: `${left}px`, top: `${Math.round(spot.bottom + GAP)}px`, width: `${cw}px` }, arrow: { left: `${Math.round(clamp(cx - left, 24, cw - 24))}px` } };
    }
    if (spot.top >= ch + GAP + MARGIN) {
      return { side: "top", style: { left: `${left}px`, top: `${Math.round(spot.top - GAP - ch)}px`, width: `${cw}px` }, arrow: { left: `${Math.round(clamp(cx - left, 24, cw - 24))}px` } };
    }
    return { side: "", style: { left: `${left}px`, top: `${Math.round(Math.max(MARGIN, vh - ch - 18))}px`, width: `${cw}px` }, arrow: null };
  }

  const order = preferSide === "left" ? ["left", "bottom", "top", "right"] : ["bottom", "top", "right", "left"];
  for (const side of order) {
    if (side === "bottom" && vh - spot.bottom >= ch + GAP + MARGIN) {
      const left = Math.round(clamp(cx - cw / 2, MARGIN, vw - cw - MARGIN));
      const top = Math.round(spot.bottom + GAP);
      return { side, style: { left: `${left}px`, top: `${top}px` }, arrow: { left: `${Math.round(clamp(cx - left, 24, cw - 24))}px` } };
    }
    if (side === "top" && spot.top >= ch + GAP + MARGIN) {
      const left = Math.round(clamp(cx - cw / 2, MARGIN, vw - cw - MARGIN));
      const top = Math.round(spot.top - GAP - ch);
      return { side, style: { left: `${left}px`, top: `${top}px` }, arrow: { left: `${Math.round(clamp(cx - left, 24, cw - 24))}px` } };
    }
    if (side === "left" && spot.left >= cw + GAP + MARGIN) {
      const left = Math.round(spot.left - GAP - cw);
      const top = Math.round(clamp(cy - ch / 2, MARGIN, vh - ch - MARGIN));
      return { side, style: { left: `${left}px`, top: `${top}px` }, arrow: { top: `${Math.round(clamp(cy - top, 24, ch - 24))}px` } };
    }
    if (side === "right" && vw - spot.right >= cw + GAP + MARGIN) {
      const left = Math.round(spot.right + GAP);
      const top = Math.round(clamp(cy - ch / 2, MARGIN, vh - ch - MARGIN));
      return { side, style: { left: `${left}px`, top: `${top}px` }, arrow: { top: `${Math.round(clamp(cy - top, 24, ch - 24))}px` } };
    }
  }
  const left = Math.round(clamp(cx - cw / 2, MARGIN, vw - cw - MARGIN));
  return { side: "", style: { left: `${left}px`, top: `${Math.round(Math.max(MARGIN, vh - ch - 18))}px` }, arrow: null };
}
