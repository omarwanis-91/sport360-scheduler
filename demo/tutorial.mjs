
import { buildTutorialChapters, preparePractice } from "./tutorialLessons.mjs?v=manager-tutorial-v3";

const progressKey = "sport360-manager-tutorial-progress-v1";
const sessionKey = "sport360-manager-tutorial-session-v1";
const clone = (value) => structuredClone(value);
const escape = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

function readSaved(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; }
  catch { return fallback; }
}

export function createManagerTutorial(bridge) {
  let progress = readSaved(progressKey, { completed: [], teamId: "" });
  let session = null;
  let chapters = [];
  let original = null;
  let current = null;
  let touched = false;
  let advancing = false;
  let frame = 0;
  let observer;
  let checkTimer;
  let target;
  let lastTarget;
  let saveWarning = "";

  const overlay = document.createElement("div");
  overlay.id = "manager-tutorial-overlay";
  overlay.hidden = true;
  document.body.append(overlay);

  function saveProgress() {
    try {
      localStorage.setItem(progressKey, JSON.stringify(progress));
    } catch {
      saveWarning = "Your browser could not save tutorial progress. Keep this tab open to finish.";
    }
  }

  function formSnapshot() {
    return [...document.querySelectorAll('#app form input[name], #app form select[name], #app form textarea[name]')]
      .filter((field) => !['file', 'password'].includes(field.type))
      .map((field) => ({ form: field.form?.id, name: field.name, type: field.type, value: field.value, checked: field.checked }));
  }

  function restoreFields(fields) {
    for (const field of fields || []) {
      const form = document.getElementById(field.form);
      const matches = form ? [...form.elements].filter((element) => element.name === field.name) : [];
      for (const element of matches) {
        if (['radio', 'checkbox'].includes(field.type)) {
          if (element.value === field.value) element.checked = field.checked;
        } else if (element.type !== 'file') element.value = field.value;
      }
    }
  }

  function persist() {
    if (!session || !original) return;
    session.state = clone(bridge.state());
    session.ui = bridge.snapshotUi();
    session.fields = formSnapshot();
    try {
      localStorage.setItem(sessionKey, JSON.stringify(session));
    } catch {
      saveWarning = "Your browser could not save this practice session. Keep this tab open to finish.";
    }
  }

  function teams() {
    return bridge.state().departments.filter((team) =>
      !team.isContainer && !bridge.state().departments.some((child) => child.parentDepartmentId === team.id));
  }

  function selectedTeam() {
    return teams().find((team) => team.id === progress.teamId) || teams()[0];
  }

  function refreshCatalog(context) {
    chapters = buildTutorialChapters(context, bridge);
  }

  function allLessons() {
    return chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({ ...lesson, chapter })));
  }

  function lessonFor(id) {
    return allLessons().find((lesson) => lesson.id === id);
  }

  function renderPage() {
    if (!chapters.length) refreshCatalog(null);
    const completed = new Set(progress.completed);
    const count = allLessons().filter((lesson) => completed.has(lesson.id)).length;
    const saved = !session ? readSaved(sessionKey, null) : session;
    const total = allLessons().length;
    return `
      <section class="tutorial-page" aria-labelledby="tutorial-title">
        <header class="tutorial-heading">
          <div>
            <span class="eyebrow">Manager training</span>
            <h1 id="tutorial-title">Learn by doing</h1>
            <p>Follow the highlights, use the real controls, and see each result.</p>
          </div>
          <label class="tutorial-team">Practice team
            <select id="tutorial-team">
              ${teams().map((team) => `<option value="${escape(team.id)}" ${team.id === selectedTeam()?.id ? "selected" : ""}>${escape(team.name)}</option>`).join("")}
            </select>
          </label>
        </header>
        <section class="tutorial-intro">
          <div class="tutorial-intro-icon" aria-hidden="true">${bridge.icons.scheduler}</div>
          <div>
            <strong>Your own practice workspace</strong>
            <p>Exercises use a separate copy of your demo with Manager position and Lead access. Saves, approvals, and practice history stay in that copy.</p>
            <span>Pause whenever you need. Completed lessons and your place are saved in this browser.</span>
          </div>
          <div class="tutorial-overall"><strong>${count}<span> / ${total}</span></strong><span>lessons completed</span></div>
        </section>
        ${saveWarning ? `<p class="form-error" role="status">${escape(saveWarning)}</p>` : ""}
        ${saved ? `<section class="tutorial-resume">
          <div><strong>Continue your practice</strong><span>${escape(lessonFor(saved.lessonId)?.title || "Saved lesson")} · step ${Math.min((saved.step || 0) + 1, lessonFor(saved.lessonId)?.steps.length || 1)}</span></div>
          <button class="primary" data-tutorial-resume>Resume lesson</button>
        </section>` : ""}
        <div class="tutorial-chapters">
          ${chapters.map((chapter, index) => {
            const done = chapter.lessons.filter((lesson) => completed.has(lesson.id)).length;
            const next = chapter.lessons.find((lesson) => !completed.has(lesson.id)) || chapter.lessons[0];
            return `<section class="tutorial-chapter" aria-labelledby="tutorial-chapter-${index}">
              <header>
                <div class="tutorial-chapter-number">${String(index + 1).padStart(2, "0")}</div>
                <div><span class="eyebrow">${escape(chapter.level)}</span><h2 id="tutorial-chapter-${index}">${escape(chapter.title)}</h2><p>${escape(chapter.description)}</p></div>
                <span class="tutorial-chapter-count">${done} / ${chapter.lessons.length}</span>
              </header>
              <div class="tutorial-lessons">
                ${chapter.lessons.map((lesson) => `<button type="button" data-tutorial-start="${lesson.id}">
                  <span class="tutorial-lesson-symbol ${completed.has(lesson.id) ? "complete" : ""}" aria-hidden="true">${completed.has(lesson.id) ? "✓" : "▷"}</span>
                  <span><strong>${escape(lesson.title)}</strong><small>${escape(lesson.description)}</small></span>
                  <span class="tutorial-lesson-meta">${lesson.steps.length} steps ${completed.has(lesson.id) ? "· Replay" : ""}</span>
                </button>`).join("")}
              </div>
              <footer><button class="ghost" data-tutorial-start="${next.id}">${done === chapter.lessons.length ? "Replay chapter" : done ? "Continue chapter" : "Start chapter"} ${bridge.icons.chevron}</button></footer>
            </section>`;
          }).join("")}
        </div>
        <section class="tutorial-permissions">
          <h2>Use your production permissions</h2>
          <p>Managers need Lead access for team schedules and requests. Team and position edits also need Manager position. Public holiday setup, holiday entitlements, expiry settings, access roles, Annual balance adjustments, department creation, and Activity administration belong to Admin.</p>
        </section>
      </section>`;
  }

  function renderBanner() {
    if (!session || !original) return "";
    return `<div class="tutorial-practice-banner" role="status">
      <span>${bridge.icons.scheduler}<strong>Tutorial practice</strong><span>${escape(session.context.actorName)} · ${session.context.admin ? 'Admin practice' : session.context.artist ? 'Artist practice' : 'Manager with Lead access'}</span></span>
      <div>${session.paused ? '<button class="ghost" data-tutorial-continue>Resume step</button>' : ""}
        <button class="ghost" data-tutorial-chapters>Chapters</button>
        <button class="ghost" data-tutorial-exit>End tutorial</button>
      </div>
    </div>`;
  }

  function bindPage() {
    document.querySelector("#tutorial-team")?.addEventListener("change", (event) => {
      progress.teamId = event.target.value;
      saveProgress();
    });
    document.querySelectorAll("[data-tutorial-start]").forEach((button) => {
      button.addEventListener("click", () => start(button.dataset.tutorialStart));
    });
    document.querySelectorAll("[data-tutorial-resume]").forEach((button) => button.addEventListener("click", resumeSaved));
    document.querySelectorAll("[data-tutorial-continue]").forEach((button) => button.addEventListener("click", resume));
    document.querySelectorAll("[data-tutorial-chapters]").forEach((button) => button.addEventListener("click", showChapters));
    document.querySelectorAll("[data-tutorial-exit]").forEach((button) => button.addEventListener("click", () => endPractice("scheduler")));
  }

  function captureOriginal() {
    if (!original) original = bridge.beginPractice();
  }

  function beginScenario(id) {
    captureOriginal();
    const base = clone(original.state);
    const context = preparePractice(base, progress.teamId || selectedTeam()?.id, id, bridge.today);
    bridge.replacePractice(base, context);
    refreshCatalog(context);
    return context;
  }

  function start(id) {
    if (bridge.busy()) return;
    hideOverlay();
    const context = beginScenario(id);
    const lesson = lessonFor(id);
    if (!lesson) return;
    session = { version: 1, lessonId: id, step: 0, paused: false, complete: false, context };
    current = lesson;
    if (lesson.setup) lesson.setup();
    persist();
    bridge.render();
    showStep();
  }

  function restoreSession(saved) {
    const savedFields = clone(saved.fields || []);
    captureOriginal();
    session = saved;
    session.paused = false;
    bridge.restorePractice(saved.state, saved.ui);
    refreshCatalog(saved.context);
    current = lessonFor(saved.lessonId);
    if (!current) {
      endPractice("tutorial");
      return;
    }
    bridge.render();
    restoreFields(savedFields);
    session.complete ? showComplete() : showStep(false);
  }

  function resumeSaved() {
    const saved = readSaved(sessionKey, null);
    if (saved?.version === 1 && saved.state && saved.context) restoreSession(saved);
  }

  function pause() {
    if (!session) return;
    session.paused = true;
    // Save the modal draft, then restore the regular copy so its scrim cannot
    // block the paused lesson's Resume/Exit controls behind the modal.
    return endPractice("tutorial", true);
  }

  function resume() {
    if (!session) return;
    const fields = clone(session.fields || []);
    session.paused = false;
    bridge.render();
    restoreFields(fields);
    session.complete ? showComplete() : showStep(false);
  }

  async function endPractice(view = "tutorial", keepSession = false) {
    if (bridge.busy()) return;
    hideOverlay();
    if (session) persist();
    session = null;
    current = null;
    const restore = original;
    original = null;
    if (!keepSession) localStorage.removeItem(sessionKey);
    if (restore) await bridge.endPractice(restore, view);
    else bridge.navigate(view);
    refreshCatalog(null);
    bridge.render();
    if (view === "tutorial") document.querySelector("#tutorial-title")?.focus({ preventScroll: true });
  }

  function showChapters() {
    return endPractice("tutorial", true);
  }

  function hideOverlay() {
    overlay.hidden = true;
    overlay.innerHTML = "";
    observer?.disconnect();
    observer = null;
    clearTimeout(checkTimer);
    cancelAnimationFrame(frame);
    target?.removeAttribute("data-tutorial-highlighted");
    target = null;
    lastTarget = null;
  }

  function resolveTarget(step) {
    const selector = typeof step.target === "function" ? step.target() : step.target;
    try {
      return [...document.querySelectorAll(selector)].find((node) => node.getClientRects().length) || null;
    } catch { return null; }
  }

  function showStep(enter = true) {
    if (!session || session.paused || !current) return;
    if (session.step >= current.steps.length) {
      finishLesson();
      return;
    }
    hideOverlay();
    touched = false;
    advancing = false;
    const step = current.steps[session.step];
    if (enter && step.enter) step.enter();
    overlay.dataset.emphasis = step.emphasis || "spotlight";
    session.checkpoints ||= [];
    session.checkpoints[session.step] ||= {
      state: clone(bridge.state()), ui: bridge.snapshotUi(), fields: formSnapshot()
    };
    overlay.hidden = false;
    overlay.innerHTML = `
      <div class="tutorial-shade tutorial-shade-top"></div>
      <div class="tutorial-shade tutorial-shade-left"></div>
      <div class="tutorial-shade tutorial-shade-right"></div>
      <div class="tutorial-shade tutorial-shade-bottom"></div>
      <div class="tutorial-focus-ring" aria-hidden="true"></div>
      <div class="tutorial-coach-arrow" aria-hidden="true"></div>
      <section class="tutorial-coach" role="dialog" aria-labelledby="tutorial-step-title" aria-describedby="tutorial-step-description">
        <header><span>${escape(current.chapter.title)}</span><button class="tutorial-icon-button" aria-label="Pause tutorial" data-tutorial-pause>${bridge.icons.close}</button></header>
        <div class="tutorial-step-count">Step ${session.step + 1} of ${current.steps.length}</div>
        <h2 id="tutorial-step-title">${escape(step.title)}</h2>
        <p id="tutorial-step-description">${escape(step.text)}</p>
        <p class="tutorial-save-error" role="status" hidden></p>
        <div class="tutorial-step-progress" aria-hidden="true"><i style="width:${(session.step + 1) / current.steps.length * 100}%"></i></div>
        <div class="tutorial-step-recovery" hidden><p>The control is currently outside this view. Reopen it, or restart this lesson.</p><button class="ghost" data-tutorial-restart>Restart lesson</button><button class="ghost" data-tutorial-retry>Find control</button></div>
        <footer>
          <button class="ghost" data-tutorial-back title="Restore the previous practice step" ${session.step ? "" : "disabled"}>Back</button>
          ${step.kind === "observe" ? '<button class="primary" data-tutorial-next>Continue</button>' : '<span class="tutorial-action-hint">Follow the highlighted control</span>'}
        </footer>
        ${step.kind === "observe" ? "" : '<div class="tutorial-skip-row"><button class="ghost" data-tutorial-skip>Skip step</button><span>Applies the example action in this practice copy.</span></div>'}
        <div class="tutorial-session-actions"><button class="tutorial-chapters-link" data-tutorial-go-chapters>Pause and return to chapters</button><button class="ghost" data-tutorial-end>End tutorial</button></div>
      </section>`;
    const coach = overlay.querySelector(".tutorial-coach");
    coach.dataset.lesson = current.id;
    coach.dataset.step = String(session.step);
    const descriptor = step.action || { type: "next" };
    coach.dataset.action = descriptor.type;
    coach.dataset.value = descriptor.value || "";
    coach.dataset.selector = typeof step.target === "string" ? step.target : step.target();
    overlay.querySelector("[data-tutorial-pause]").addEventListener("click", pause);
    overlay.querySelector("[data-tutorial-end]").addEventListener("click", () => endPractice("scheduler"));
    overlay.querySelector("[data-tutorial-go-chapters]").addEventListener("click", showChapters);
    overlay.querySelector("[data-tutorial-skip]")?.addEventListener("click", skipStep);
    overlay.querySelector("[data-tutorial-next]")?.addEventListener("click", () => {
      if (target) advance();
    });
    overlay.querySelector("[data-tutorial-back]").addEventListener("click", () => {
      if (session.step > 0) {
        if (bridge.busy()) return;
        touched = false;
        advancing = false;
        session.step--;
        const checkpoint = session.checkpoints?.[session.step];
        if (checkpoint) {
          bridge.restorePractice(clone(checkpoint.state), clone(checkpoint.ui));
          bridge.render();
          restoreFields(checkpoint.fields);
          session.checkpoints = session.checkpoints.slice(0, session.step + 1);
          session.skipped = (session.skipped || []).filter((index) => index < session.step);
        }
        persist();
        showStep(false);
      }
    });
    overlay.querySelector("[data-tutorial-restart]").addEventListener("click", () => start(current.id));
    overlay.querySelector("[data-tutorial-retry]").addEventListener("click", () => showStep());
    observer = new MutationObserver(() => {
      schedulePosition();
      checkCompletion();
    });
    observer.observe(document.querySelector("#app"), { childList: true, subtree: true, attributes: true });
    position(true);
    persist();
    if (step.kind === "observe") overlay.querySelector("[data-tutorial-next]").focus({ preventScroll: true });
  }

  function setBox(element, left, top, width, height) {
    Object.assign(element.style, { left: left + "px", top: top + "px", width: Math.max(0, width) + "px", height: Math.max(0, height) + "px" });
  }

  function schedulePosition() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => position(false));
  }

  function position(scroll = false) {
    if (!session || session.paused || session.complete || overlay.hidden) return;
    const step = current.steps[session.step];
    const nextTarget = resolveTarget(step);
    if (target !== nextTarget) {
      target?.removeAttribute("data-tutorial-highlighted");
      target = nextTarget;
    }
    const coach = overlay.querySelector(".tutorial-coach");
    if (!coach) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const missing = !target;
    const recovery = overlay.querySelector(".tutorial-step-recovery");
    recovery.hidden = !missing;
    if (missing) {
      overlay.querySelectorAll(".tutorial-shade").forEach((node, index) => setBox(node, 0, 0, index ? 0 : width, index ? 0 : height));
      overlay.querySelector(".tutorial-focus-ring").hidden = true;
      overlay.querySelector(".tutorial-coach-arrow").hidden = true;
      coach.style.left = Math.max(12, (width - Math.min(360, width - 24)) / 2) + "px";
      coach.style.top = Math.max(12, (height - coach.offsetHeight) / 2) + "px";
      return;
    }
    if (!target.hasAttribute("data-tutorial-highlighted")) target.setAttribute("data-tutorial-highlighted", "");
    if (scroll || target !== lastTarget) {
      const bounds = target.getBoundingClientRect();
      if (bounds.top < 12 || bounds.bottom > height - 12 || bounds.left < 12 || bounds.right > width - 12) {
        target.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      }
      lastTarget = target;
    }
    const rect = target.getBoundingClientRect();
    const left = Math.max(4, rect.left - 5);
    const right = Math.min(width - 4, rect.right + 5);
    const top = Math.max(4, rect.top - 5);
    const bottom = Math.min(height - 4, rect.bottom + 5);
    setBox(overlay.querySelector(".tutorial-shade-top"), 0, 0, width, top);
    setBox(overlay.querySelector(".tutorial-shade-left"), 0, top, left, bottom - top);
    setBox(overlay.querySelector(".tutorial-shade-right"), right, top, width - right, bottom - top);
    setBox(overlay.querySelector(".tutorial-shade-bottom"), 0, bottom, width, height - bottom);
    const ring = overlay.querySelector(".tutorial-focus-ring");
    ring.hidden = false;
    setBox(ring, left, top, right - left, bottom - top);
    const coachWidth = coach.offsetWidth;
    const coachHeight = coach.offsetHeight;
    const gap = 17;
    let x = right + gap;
    let y = top;
    let side = "right";
    if (x + coachWidth > width - 12) {
      x = left - coachWidth - gap;
      side = "left";
    }
    if (step.placement === "top" && top - coachHeight - gap >= 12) {
      x = Math.max(12, Math.min(width - coachWidth - 12, (left + right - coachWidth) / 2));
      y = top - coachHeight - gap;
      side = "top";
    } else if (x < 12) {
      x = Math.max(12, Math.min(width - coachWidth - 12, left));
      y = bottom + gap;
      side = "bottom";
      if (y + coachHeight > height - 12) {
        y = top - coachHeight - gap;
        side = "top";
      }
    }
    coach.dataset.side = side;
    const coachX = Math.max(12, Math.min(width - coachWidth - 12, x));
    const coachY = Math.max(12, Math.min(height - coachHeight - 12, y));
    coach.style.left = coachX + "px";
    coach.style.top = coachY + "px";
    const arrow = overlay.querySelector(".tutorial-coach-arrow");
    const vertical = side === "left" || side === "right";
    const overlaps = coachX < right && coachX + coachWidth > left && coachY < bottom && coachY + coachHeight > top;
    arrow.hidden = overlaps;
    if (!overlaps) {
      const arrowX = vertical ? side === "right" ? coachX - 6 : coachX + coachWidth - 6
        : Math.max(coachX + 20, Math.min(coachX + coachWidth - 24, (left + right) / 2)) - 6;
      const arrowY = vertical ? Math.max(coachY + 22, Math.min(coachY + coachHeight - 24, (top + bottom) / 2)) - 6
        : side === "bottom" ? coachY - 6 : coachY + coachHeight - 6;
      arrow.style.left = arrowX + "px";
      arrow.style.top = arrowY + "px";
    }
    frame = requestAnimationFrame(() => position(false));
  }


  function skipStep() {
    if (!session || session.paused || session.complete || advancing || bridge.busy()) return;
    const step = current.steps[session.step];
    const control = resolveTarget(step);
    const button = overlay.querySelector("[data-tutorial-skip]");
    const feedback = overlay.querySelector(".tutorial-save-error");
    if (!control || control.disabled) {
      feedback.hidden = false;
      feedback.textContent = "This control is unavailable. Use Find control or restart the lesson.";
      return;
    }
    session.skipped ||= [];
    if (!session.skipped.includes(session.step)) session.skipped.push(session.step);
    button.disabled = true;
    if (step.done?.()) {
      advance();
      return;
    }
    touched = true;
    try {
      if (step.action.type === "fill" || step.action.type === "select") {
        control.value = step.action.value;
        control.dispatchEvent(new Event("input", { bubbles: true }));
        control.dispatchEvent(new Event("change", { bubbles: true }));
      } else if (step.action.type === "hover") {
        control.focus();
      } else {
        const clickable = control.matches("button, input, label, a") ? control
          : control.querySelector("button:not(:disabled), input:not(:disabled), [data-open-drawer]") || control;
        clickable.click();
      }
      persist();
      checkCompletion();
    } catch {
      button.disabled = false;
      feedback.hidden = false;
      feedback.textContent = "The example could not be applied. Try the highlighted control or restart the lesson.";
    }
  }

  function checkCompletion() {
    if (!session || session.paused || session.complete || !touched || advancing) return;
    const step = current.steps[session.step];
    const error = document.querySelector("#app .app-notice.error, #app .form-error");
    const skip = overlay.querySelector("[data-tutorial-skip]");
    if (skip) skip.disabled = bridge.busy();
    const feedback = overlay.querySelector(".tutorial-save-error");
    if (feedback) {
      feedback.hidden = !error;
      feedback.textContent = error ? error.textContent.trim() : "";
    }
    let complete = false;
    try { complete = step.done ? step.done() : true; } catch { complete = false; }
    if (complete && !bridge.busy()) {
      advancing = true;
      clearTimeout(checkTimer);
      checkTimer = setTimeout(advance, 180);
    } else {
      clearTimeout(checkTimer);
      checkTimer = setTimeout(checkCompletion, 120);
    }
  }

  function advance() {
    if (!session || session.paused || session.complete) return;
    session.step++;
    persist();
    showStep();
  }

  function finishLesson() {
    session.complete = true;
    if (!progress.completed.includes(current.id)) progress.completed.push(current.id);
    saveProgress();
    persist();
    showComplete();
  }

  function showComplete() {
    hideOverlay();
    overlay.hidden = false;
    const lessons = allLessons();
    const index = lessons.findIndex((lesson) => lesson.id === current.id);
    const next = lessons[index + 1];
    overlay.innerHTML = `<div class="tutorial-complete-scrim"></div>
      <section class="tutorial-complete" role="dialog" aria-labelledby="tutorial-complete-title">
        <span class="tutorial-complete-check" aria-hidden="true">✓</span>
        <span class="eyebrow">Lesson completed</span>
        <h2 id="tutorial-complete-title">${escape(current.title)}</h2>
        <p>${escape(current.result)}</p>
        ${session.skipped?.length ? `<p class="tutorial-example-summary">Example actions were applied for ${session.skipped.length} skipped steps.</p>` : ""}
        <div class="tutorial-complete-actions">
          ${next ? `<button class="primary" data-tutorial-next-lesson>Next lesson ${bridge.icons.chevron}</button>` : ''}
          <button class="${next ? 'ghost' : 'primary'}" data-tutorial-finish>End tutorial</button>
          <button class="ghost" data-tutorial-all-chapters>Chapters</button>
          <button class="ghost" data-tutorial-replay>Replay lesson</button>
        </div>
      </section>`;
    overlay.querySelector("[data-tutorial-next-lesson]")?.addEventListener("click", () => start(next.id));
    overlay.querySelector("[data-tutorial-finish]")?.addEventListener("click", () => endPractice("scheduler"));
    overlay.querySelector("[data-tutorial-all-chapters]").addEventListener("click", () => endPractice("tutorial"));
    overlay.querySelector("[data-tutorial-replay]").addEventListener("click", () => start(current.id));
    overlay.querySelector("button")?.focus();
  }

  // Observe before the shared request UI consumes its delegated document events.
  window.addEventListener("click", onInteraction, true);
  window.addEventListener("input", onInteraction, true);
  window.addEventListener("change", onInteraction, true);
  window.addEventListener("focusout", onInteraction, true);
  window.addEventListener("pointerover", onInteraction, true);

  function onInteraction(event) {
    if (!session || session.paused || session.complete || overlay.contains(event.target)) return;
    const step = current.steps[session.step];
    if (step.kind === "observe") return;
    const eventType = step.event || (step.action?.type === "fill" ? "input" : step.action?.type === "select" ? "change" : step.action?.type === "hover" ? "pointerover" : "click");
    const activeTarget = resolveTarget(step);
    const fieldBlur = event.type === "focusout" && ["fill", "select"].includes(step.action?.type);
    const fieldChange = event.type === "change" && step.action?.type === "fill";
    if ((!fieldBlur && !fieldChange && event.type !== eventType) || !activeTarget?.contains(event.target)) return;
    touched = true;
    queueMicrotask(checkCompletion);
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && session && !session.paused) {
      event.preventDefault();
      event.stopImmediatePropagation();
      pause();
    }
  }, true);
  window.addEventListener("resize", schedulePosition);
  document.addEventListener("scroll", schedulePosition, true);

  return {
    renderPage, renderBanner, bindPage, persist,
    isActive: () => Boolean(original),
    afterRender() {
      bindPage();
      if (session && original) {
        persist();
        schedulePosition();
        checkCompletion();
      }
    }
  };
}
