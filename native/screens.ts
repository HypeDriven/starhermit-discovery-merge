import { bindings } from "starhermit:input";
import { localizedStyle as __l10nStyle } from "./l10n/font.ts";
import { localizedDrawOptions as __l10nDrawOptions } from "./l10n/font.ts";
// localization-runtime:attached
import { openLocalizedOptions as __l10nOptions } from "./l10n/menu.ts";
// The browser build's DOM shell (index.html + src/main.js + src/ui.js +
// css/style.css) as starhermit:ui, built every frame: the top bar (the
// compass and title, the account / sync line, Help, Codex and Settings), the
// title (key art, tagline, Play, Daily Cabinet / Journey / Curator Profile,
// sign-in / invite, Resume paused board), the mode grid, the Journey's five
// scenes of eight stages, the set-up screens (a level's rules, duration,
// seed and ranked flag before Start; the Learn, Practice and Challenge lists;
// Score Chase with this device's daily board and the shared seed), the round
// (the Requests rail with the lesson panel, the board — the 3D cabinet framed
// into the playfield, or the 2D board — and the status rail with Pause, Undo,
// Hint and Reset camera; on narrower windows the rails are drawers opened
// from the thumb tray), the Ready-Set-Go countdown, the results, the dialogs
// (pause, Codex, How to play, Curator Profile, Settings, the erase check) and
// the toasts. The browser's media queries are layouts picked by the window's
// logical size: wide (≥ 1024 px: rails beside the board), compact (drawers
// and the tray); the left-handed option swaps the rails and the tray.
// The browser build's DOM shell (index.html + src/main.js + src/ui.js +
// css/style.css) as starhermit:ui, built every frame: the top bar (the
// compass and title, the account / sync line, Help, Codex and Settings), the
// title (key art, tagline, Play, Daily Cabinet / Journey / Curator Profile,
// sign-in / invite, Resume paused board), the mode grid, the Journey's five
// scenes of eight stages, the set-up screens (a level's rules, duration,
// seed and ranked flag before Start; the Learn, Practice and Challenge lists;
// Score Chase with this device's daily board and the shared seed), the round
// (the Requests rail with the lesson panel, the board — the 3D cabinet framed
// into the playfield, or the 2D board — and the status rail with Pause, Undo,
// Hint and Reset camera; on narrower windows the rails are drawers opened
// from the thumb tray), the Ready-Set-Go countdown, the results, the dialogs
// (pause, Codex, How to play, Curator Profile, Settings, the erase check) and
// the toasts. The browser's media queries are layouts picked by the window's
// logical size: wide (≥ 1024 px: rails beside the board), compact (drawers
// and the tray); the left-handed option swaps the rails and the tray.
import { clipboard, frame, openMenu, strings } from "starhermit:engine";
import { bindingLabel, requestRebind } from "starhermit:input";
import { player } from "starhermit:platform";
import * as draw from "starhermit:draw";
import * as ui from "starhermit:ui";
import { ACHIEVEMENTS, loadSnapshot } from "../src/persist.js";
import { CHAINS, CHAIN_IDS, CHALLENGES, FORTNIGHT_CHAIN_IDS, HIDDEN_BOARDS, JOURNEY_COUNT, PRACTICE_DIFFICULTIES, THEMES, catalogLevel, fortnightWindow, itemIcon, journeyLevel, tutorialLevels } from "../src/content.js";
import { CATALOG_COUNT, CATALOG_STAGES_PER_WING, CATALOG_WINGS } from "../src/catalog.js";
import { canSendApprentice, totalScore } from "../src/engine/rules.js";
import { drawIcon } from "./icons.ts";
import { N, T } from "./i18n.ts";
import * as platform from "./platform.ts";
import * as render from "./render.ts";
import {
  PRACTICE_LABELS, actionsText, app, lastPlayed, nextStageIndex, recipeText, backFromSetup, canDeliver, deliverCell, deliverTo, canOpenHidden, catalogStageOpen, cellLabel, cellTap, chainName, closeModal, copyInvite, copySeed, countdownText, deliverSelected,
  dispatch, displayName, doUndo, eraseProgress, finishLevel, fmtTime, goHome, guestName, hasNext, itemName, leaderboardLine, leaveRound,
  lessonClosing, levelName, mergeTargets, moveExhibit, nextStage, openCatalogStage, openChallenge, openDailySetup, openHiddenBoard, openHiddenPanel, openModal, openModeSetup, openPause, openStage,
  options, playSharedSeed, replayTutorials, resetCamera, resultHeadline, resultsHome, resumeRound, resumeSnapshot, retry, save, show,
  restoredExhibits, showGalleryAfterResult, showHiddenPanelAfterResult, showHint, sideRequests, signIn, startLevel, startPractice, toast, tripleRule, tutorialLine, undoShown, type Apprentice, type Level, type Request,
} from "./main.ts";
import { ink } from "./style.ts";
import { createVisit, endVisit, enterVisits, giveVisitItem, joinVisit, leaveVisitRoom, myVisitSeat, openVisit, startVisit, visit, visitCell } from "./visits.ts";

// ------------------------------------------------------------------ layout
interface Layout { lw: number; lh: number; sc: number; ox: number; oy: number; wide: boolean; phone: boolean; shortLand: boolean }
function layoutNow(): Layout {
  const v = ui.viewport!();
  const lw = Math.max(1, v.width), lh = Math.max(1, v.height);
  const shortLand = lw > lh && lh <= 520;
  return { lw, lh, sc: v.scale, ox: v.x, oy: v.y, wide: !shortLand && lw >= 1024, phone: lw < 560, shortLand };
}
const lastHeight = new Map<string, number>();
const pr = (): ui.UiPreferences => ui.preferences();
function textWidth(text: string, style: string | readonly string[], kind?: "button" | "heading"): number {
  return ui.measureText(text, { ...(kind ? { kind } : {}), style: typeof style === "string" ? style : [...style] }).width / pr().scale;
}
const buttonWidth = (text: string, style: readonly string[]): number => textWidth(text, style, "button") + 4;

interface Btn { id: string; text: string; style?: string[]; disabled?: boolean; act: () => void; width?: number }
const PLAIN = ["btn"];
/** A button `width` wide (null: its text's); a label too long for it wraps inside. */
function button(b: Btn, width: number | null = null): void {
  const style = b.style ?? PLAIN;
  const opts: ui.ButtonOptions = {};
  if (b.disabled) opts.disabled = true;
  const s: ui.Style = width != null ? { width } : {};
  if (width != null && buttonWidth(b.text, style) > width) {
    const inner = Math.max(20, width - 36);
    opts.content = () => { ui.style(__l10nStyle({ text: { align: "center" } })).paragraph(b.text, inner); };
  }
  if (ui.style(...__l10nStyle(style), __l10nStyle(s)).id(b.id).button(b.text, opts)) b.act();
}
/** Buttons at their own widths in rows that wrap at `width` (CSS flex-wrap). */
function flow(label: string, list: Btn[], width: number, align: "start" | "center" | "end" = "start", gap = 10): void {
  ui.row(label, () => {
    for (const b of list) button(b, b.width ?? (buttonWidth(b.text, b.style ?? PLAIN) > width ? width : null));
  }, { wrap: true, width, gap, justify: align, align: "center" });
}
/** Text up to `width` wide: one label when it fits, else a paragraph. */
function para(text: string, width: number, cls = "body", id?: string, center = false): void {
  if (!text) return;
  const styles: (string | ui.Style)[] = [cls];
  if (center) styles.push({ text: { align: "center" } });
  let u = ui.style(...__l10nStyle(styles));
  if (id) u = u.id(id);
  if (ui.measureText(text, { style: styles }).width / pr().scale <= width) u.label(text);
  else u.paragraph(text, width);
}
function heading(cls: string, text: string, width: number, id?: string): void {
  if (ui.measureText(text, { kind: "heading", style: [cls] }).width / pr().scale <= width) (id ? ui.id(id) : ui).style(cls).heading(text);
  else ui.style(__l10nStyle(cls)).paragraph(text, width);
}
/** An emoji icon of the atlas as a small inline widget. */
function icon(emoji: string, size: number, dim = false): void {
  ui.widget("", { role: "none", size: { width: size, height: size }, draw: (r) => drawIcon(emoji, r.x, r.y, r.width, dim ? { alpha: 0.4, grey: true } : {}) });
}
/** An image cover-fitted into a box with rounded corners (a panel fallback colour while it loads). */
function art(id: string, path: string, w: number, h: number, radius: number): void {
  const P = ink(pr().highContrast);
  ui.id(id).widget("", {
    role: "none", size: { width: w, height: h },
    draw: (r, s) => draw.box(r.x, r.y, r.width, r.height, {
      background: [{ image: path, size: "cover" }, P.panel2], radius: radius * s.scale,
      border: { width: s.scale, color: P.line }, shadow: { y: 12 * s.scale, blur: 40 * s.scale, color: "#0000008c" },
    }),
  });
}
const keyName = (action: string): string => bindingLabel(action, "keyboard") || "—";

// ------------------------------------------------------------------ the frame
function drawScreensImmediate(): void {
  const L = layoutNow();
  const f = frame();
  const P = ink(pr().highContrast);
  app.requestRects = [];
  app.cellRects = [];
  app.drawerRect = null;
  if (app.screen !== "play") draw.rect(0, 0, f.width, f.height, P.bg);
  const top = topbar(L);
  switch (app.screen) {
    case "title": titleScreen(L, top); break;
    case "modes": modesScreen(L, top); break;
    case "journey": journeyScreen(L, top); break;
    case "catalog": catalogScreen(L, top); break;
    case "visits": visitsScreen(L, top); break;
    case "hidden": hiddenScreen(L, top); break;
    case "setup": setupScreen(L, top); break;
    case "play": playScreen(L, top); break;
    case "results": resultsScreen(L, top); break;
  }
  dialogs(L);
  if (app.focusNext && !app.modal) {
    const age = f.frame - app.openedFrame;
    if (age >= 1) ui.setFocus(app.focusNext);
    if (age >= 3) app.focusNext = null;
  }
}

function topbar(L: Layout): number {
  const st = platform.syncState();
  const status = platform.signedIn()
    ? T("Playing as {name}", { name: platform.displayName() || "…" }) + " · " + T(st === "synced" ? N("progress synced") : st === "saving" ? N("saving…") : N("cloud sync unavailable"))
    : T("Local play — fully playable");
  const btns: Btn[] = [
    { id: "btn-help", text: T("Help"), style: ["top-btn"], act: () => openModal("help") },
    { id: "btn-codex", text: T("Codex"), style: ["top-btn"], act: () => openModal("codex") },
    { id: "btn-settings", text: T("Settings"), style: ["top-btn"], act: () => openModal("settings") },
  ];
  const btnW = btns.reduce((a, b) => a + buttonWidth(b.text, b.style!) + 6, 0);
  const brandW = 28 + textWidth("Discovery Merge", "brand");
  const inner = L.lw - 24;
  const wrap = L.phone || brandW + btnW + textWidth(status, "status") + 40 > inner;
  const brand = (): ui.Rect => ui.row("brand", () => { icon("🧭", 24); ui.style(__l10nStyle("brand")).heading("Discovery Merge"); }, { spacing: 8, align: "center" });
  const actions = (): ui.Rect => ui.row("top-actions", () => { for (const b of btns) button(b); }, { spacing: 6, align: "center" });
  const r = ui.place("topbar", { anchor: "top-start", x: 0, y: 0 }, () => {
    if (!wrap) {
      ui.row("topbar-row", () => {
        brand();
        ui.spacer();
        para(status, Math.max(80, inner - brandW - btnW - 40), "status", "topbar-status", true);
        ui.spacer();
        actions();
      }, { width: inner, align: "center", spacing: 12 });
    } else {
      ui.column("topbar-col", () => {
        const fits = brandW + btnW + 12 <= inner;
        if (fits) ui.row("topbar-row", () => { brand(); ui.spacer(); actions(); }, { width: inner, align: "center" });
        else { brand(); actions(); }
        para(status, inner, "status", "topbar-status");
      }, { width: inner, spacing: 4 });
    }
  }, { style: "topbar", width: L.lw });
  return r.height / L.sc;
}

/** A page under the top bar: a column `maxW` wide, scrolling when taller than the window. */
function page(key: string, L: Layout, top: number, maxW: number, build: (w: number) => void, center = false, footer: ((w: number) => void) | null = null): void {
  const padX = L.lw < 600 ? 13 : Math.min(48, Math.max(13, L.lw * 0.04));
  const pw = Math.min(maxW, L.lw - 2 * padX);
  let footH = 0;
  if (footer) {
    // A pinned footer (the results' buttons stay in view however long the page).
    const f = ui.place(`foot-${key}`, { anchor: "bottom-start", x: 0, y: 0 }, () => ui.column(`foot-${key}-in`, () => footer(pw), { width: L.lw, padding: { start: padX } }), { style: "tray", width: L.lw });
    footH = f.height / L.sc;
  }
  const avail = Math.max(80, L.lh - top - footH);
  const h = lastHeight.get(key) ?? 0;
  const scroll = h > avail;
  ui.place(`page-${key}`, { anchor: "top-start", x: 0, y: top }, () => {
    const body = (): void => {
      const r = ui.column(`${key}-col`, () => build(pw - (scroll ? 12 : 0)), { width: pw, spacing: 14, padding: { top: 19, bottom: 19 }, ...(center ? { align: "center" as const } : {}) });
      lastHeight.set(key, r.height / L.sc);
    };
    const fresh = frame().frame - app.openedFrame <= 5;
    const outer = { width: L.lw, ...(center ? { align: "center" as const } : { padding: { start: padX } }) };
    if (scroll) ui.scrollArea(`${key}-scroll`, { width: L.lw, height: avail }, () => ui.column(`${key}-sc`, body, { ...outer, width: L.lw - 12 }), fresh ? { scrollTo: { top: 0 } } : undefined);
    else ui.column(`${key}-outer`, body, { ...outer, ...(center ? { height: avail, justify: "center" as const } : {}) });
  }, { width: L.lw });
}
function backButton(w: number, to: () => void): void { flow("back-row", [{ id: "btn-back", text: T("Back"), style: ["ghost"], act: to }], w); }

/** A card button: a bold title over a dim line (the browser build's .card-btn). */
function cardButton(id: string, title: string, sub: string, w: number, act: () => void, opts: { disabled?: boolean } = {}): void {
  const inner = w - 38;
  if (ui.style(__l10nStyle("card-btn"), __l10nStyle({ width: w })).id(id).button(title + (sub ? ". " + sub : ""), {
    ...(opts.disabled ? { disabled: true } : {}),
    content: () => ui.column(`${id}-face`, () => { para(title, inner, "card-title"); para(sub, inner, "card-sub"); }, { spacing: 3, align: "start", width: inner }),
  })) act();
}
/** Card buttons in rows of `cols` equal columns (CSS grid auto-fill). */
function cardGrid(id: string, min: number, w: number, n: number, build: (i: number, cw: number) => void, gap = 13): void {
  const cols = Math.max(1, Math.floor((w + gap) / (min + gap)));
  const cw = (w - gap * (cols - 1)) / cols;
  ui.column(id, () => {
    for (let i = 0; i < n; i += cols) ui.row(`${id}-r${i}`, () => { for (let j = i; j < Math.min(n, i + cols); j++) build(j, cw); }, { spacing: gap, align: "stretch" });
  }, { spacing: gap, width: w });
}

// ------------------------------------------------------------------ title
function titleScreen(L: Layout, top: number): void {
  const done = Object.keys(save.journey.completed).length;
  const today = platform.todayUTC();
  const d = save.dailies[today];
  page("title", L, top, 704, (w) => {
    const heroW = w;
    const heroH = Math.min(heroW * 14 / 25, Math.max(96, Math.min((L.lh - top) * 0.42, L.lh - top - 330)));
    art("title-art", "assets/key-art.webp", heroW, heroH, 16);
    para(T("Restore the explorer’s cabinet, one merge at a time."), Math.min(w, 340), "dim", "tagline", true);
    button({ id: "btn-play", text: T("Play"), style: ["primary", "big"], act: () => show("modes", "mode-learn") });
    if (done > 0 && done < JOURNEY_COUNT) {
      const next = nextStageIndex();
      button({ id: "btn-continue", text: `${T("Next stage")}: ${levelName(journeyLevel(next) as Level)}`, style: ["primary"], act: () => openStage(next) });
    }
    if (loadSnapshot()) button({ id: "btn-resume", text: T("Resume paused board"), style: ["primary"], act: resumeSnapshot });
    const cards: [string, string, string, () => void][] = [
      ["btn-daily", T("Daily Cabinet"), d?.completed ? T("Done today — best {score}", { score: d.score }) : T("One shared seed per UTC day"), openDailySetup],
      ["btn-journey", T("Journey"), T("{done} / {total} stages restored", { done, total: JOURNEY_COUNT }), () => openModeSetup("journey")],
      ["btn-profile", T("Curator Profile"), displayName(), () => openModal("profile")],
    ];
    if (done > 0) cards.push(["btn-gallery", T("Furnishings"), T("Arrange restored exhibits"), () => openModal("gallery")]);
    if (canOpenHidden(0)) cards.push(["btn-hidden", T("Hidden panel"), T("{done} of {total} compartments restored", {
      done: HIDDEN_BOARDS.filter((board) => save.hiddenBoards[board.id]).length, total: HIDDEN_BOARDS.length,
    }), openHiddenPanel]);
    const cw = Math.min(200, w);
    const cols = Math.max(1, Math.floor((w + 13) / (cw + 13)));
    ui.column("title-cards", () => {
      for (let i = 0; i < cards.length; i += cols) {
        ui.row(`tc-${i}`, () => { for (const [id, t, s, act] of cards.slice(i, i + cols)) cardButton(id, t, s, cw, act); }, { spacing: 13, align: "stretch" });
      }
    }, { spacing: 13, align: "center", width: w });
    const plat: Btn[] = [];
    if (!platform.signedIn()) plat.push({ id: "btn-signin", text: strings.t("starhermit.signIn"), style: ["card-btn"], act: signIn });
    if (platform.inviteLink()) plat.push({ id: "btn-invite", text: strings.t("starhermit.invite"), style: ["card-btn"], act: copyInvite });
    if (plat.length) flow("title-platform", plat, w, "center");
  }, true);
}

// ------------------------------------------------------------------ modes, journey, set-up
function modesScreen(L: Layout, top: number): void {
  const fortnight = fortnightWindow(platform.todayUTC());
  const modes: [string, string, string][] = [
    ["learn", N("Learn"), N("Interactive lessons — one rule at a time")],
    ["journey", N("Journey"), N("Authored stages with mastery tests · ranked")],
    ["daily", N("Daily"), N("Shared seed per UTC day · ranked")],
    ["practice", N("Practice"), N("Your difficulty, undo allowed · unranked")],
    ["challenge", N("Challenge"), N("Move limits, speed targets, dense boards · ranked")],
    ["scores", N("Score Chase"), N("Leaderboards & shareable seeds")],
    ["fortnight", N("Fortnight Cabinet"), T("Next rotation {date} UTC", { date: fortnight.next })],
    ["catalog", N("Expanded Catalog"), T("{n} commission boards", { n: CATALOG_COUNT })],
    ["visits", N("Cabinet visits"), N("Visit another cabinet and leave a gift.")],
  ];
  page("modes", L, top, 960, (w) => {
    heading("h2", T("Choose a mode"), w, "modes-h");
    cardGrid("mode-grid", 240, w, modes.length, (i, cw) => { const [m, t, s] = modes[i]!; cardButton(`mode-${m}`, T(t), T(s), cw, () => openModeSetup(m)); });
    backButton(w, goHome);
  });
}

function catalogTabs(width: number): void {
  flow("catalog-wings", CATALOG_WINGS.map((wing, index) => ({
    id: `catalog-wing-${index}`,
    text: T(THEMES.find((theme) => theme.id === wing.theme)!.name),
    style: [app.catalogWing === index ? "primary" : "ghost"],
    act: () => { app.catalogWing = index; },
  })), width);
}

function catalogScreen(L: Layout, top: number): void {
  page("catalog", L, top, 920, (w) => {
    heading("h2", T("Expanded Catalog"), w);
    para(T("{done} / {total} stages restored", { done: Object.keys(save.catalog).length, total: CATALOG_COUNT }), w, "dim");
    catalogTabs(w);
    const wing = CATALOG_WINGS[app.catalogWing]!;
    wing.families.forEach((family, localIndex) => {
      para(T(family[1]!), w, "h3-accent");
      cardGrid(`catalog-family-${family[0]}`, 165, w, 3, (phase, width) => {
        const index = app.catalogWing * CATALOG_STAGES_PER_WING + localIndex * 3 + phase;
        const level = catalogLevel(index) as Level;
        const done = save.catalog[index];
        const locked = !catalogStageOpen(index);
        const subtitle = done ? T("Complete ✓") : locked ? T("Locked") : "";
        cardButton(`catalog-stage-${index + 1}`, levelName(level), subtitle, width, () => openCatalogStage(index), { disabled: locked });
      });
    });
    backButton(w, () => show("modes", "mode-catalog"));
  });
}

function visitsScreen(L: Layout, top: number): void {
  page("visits", L, top, 660, (w) => {
    heading("h2", T("Cabinet visits"), w);
    const me = player();
    if (!me) {
      para(T("Sign in to visit another cabinet."), w, "dim");
      button({ id: "visit-signin", text: strings.t("starhermit.signIn"), act: signIn });
    } else if (visit.sessionId) {
      visitTray(w);
      button({ id: "visits-return", text: T("Back"), style: ["ghost"], act: () => enterVisits() });
      return;
    } else if (visit.room) {
      const room = visit.room;
      para(room.participants.map(({ displayName }) => displayName).join(" · "), w, "body");
      if (room.joinCode) {
        const code = room.joinCode;
        para(T("Visit code: {code}", { code }), w);
        button({ id: "visit-copy", text: T("Copy visit code"), style: ["ghost"], act: () => {
          try { clipboard.writeText(code); toast(strings.t("starhermit.inviteCopied")); }
          catch { toast(T("Visit code: {code}", { code })); }
        } });
      }
      if (room.participants.length < 2 || room.hostUserId !== me.userId) para(T("Waiting for the visit to start…"), w, "dim");
      if (room.hostUserId === me.userId) button({ id: "visit-start", text: T("Start"), style: ["primary"], act: startVisit, disabled: visit.busy || room.participants.length !== 2 });
      button({ id: "visit-leave", text: T("Leave visit"), style: ["ghost"], act: leaveVisitRoom, disabled: visit.busy });
    } else {
      button({ id: "visit-create", text: T("Create private visit"), style: ["primary"], act: createVisit, disabled: visit.busy });
      visit.code = ui.textField(T("Visit code"), visit.code, { maxChars: 24, width: Math.min(240, w) });
      button({ id: "visit-join", text: T("Join visit"), act: joinVisit, disabled: visit.busy || !visit.code.trim() });
      visit.sessions.forEach((session) => {
        const other = session.players.find((participant) => participant.userId !== me.userId);
        if (other) cardButton(`visit-session-${session.sessionId}`, T("Resume visit with {name}", { name: other.username }), "", w, () => openVisit(session.sessionId));
      });
    }
    if (visit.error) para(T("The visit is unavailable."), w, "dim");
    backButton(w, () => show("modes", "mode-visits"));
  });
}

function visitTray(w: number): void {
  const view = visit.view;
  if (!view || myVisitSeat() < 0) {
    para(T(visit.error ? N("The visit is unavailable.") : N("Connecting to visit…")), w, "dim");
    return;
  }
  const seat = myVisitSeat();
  const index = visit.viewingPeer ? 1 - seat : seat;
  const tray = view.trays[index]!;
  flow("visit-tabs", [
    { id: "visit-own", text: T("Your cabinet"), style: [visit.viewingPeer ? "ghost" : "primary"], act: () => { visit.selected = -1; visit.viewingPeer = false; } },
    { id: "visit-other", text: T("{name}’s cabinet", { name: view.trays[1 - seat]!.name }), style: [visit.viewingPeer ? "primary" : "ghost"],
      act: () => { visit.selected = -1; visit.viewingPeer = true; } },
  ], w);
  const gap = 8, width = Math.min(82, (w - (tray.cols - 1) * gap) / tray.cols);
  ui.grid("visit-tray", () => {
    for (const [cell, item] of tray.cells.entries()) {
      const pos = T("row {row}, column {col}", { row: Math.floor(cell / tray.cols) + 1, col: cell % tray.cols + 1 });
      const label = !item ? T("Empty cell, {pos}", { pos }) : item.kind === "generator"
        ? T("Field Kit generator for {chain}, {pos}. Activate to produce an item.", { chain: chainName(item.chain), pos })
        : T("{name}, tier {tier}, {pos}", { name: itemName(item.chain, item.tier), tier: item.tier + 1, pos });
      const symbol = !item ? "" : item.kind === "generator" ? "⚙️" : itemIcon(item.chain, item.tier);
      const res = ui.id(`visit-cell-${cell}`).widget(label, {
        role: visit.viewingPeer || view.ended ? "image" : "button", size: { width, height: width },
        style: item?.kind === "generator" ? "dm-cell-gen" : "dm-cell", disabled: visit.pending,
        draw: (rect, state) => {
          if (symbol) drawIcon(symbol, rect.x + rect.width * 0.20, rect.y + rect.height * 0.20, rect.width * 0.60);
          if (!visit.viewingPeer && visit.selected === cell) draw.strokeRoundRect(rect.x, rect.y, rect.width, rect.height, 7 * state.scale, "#fff2b0", 2 * state.scale);
        },
      });
      if (res.activated) visitCell(cell);
    }
  }, { columns: Array.from({ length: tray.cols }, () => width), gap });
  const offered = view.gifts[seat], received = view.gifts[1 - seat];
  if (offered) para(T("Gift placed: {name}", { name: itemName(offered.chain, offered.tier) }), w, "body");
  if (received) para(T("Gift received: {name}", { name: itemName(received.chain, received.tier) }), w, "body");
  if (view.ended) { para(T("The visit ended."), w, "dim"); return; }
  if (!visit.viewingPeer && !offered) {
    const item = visit.selected >= 0 ? tray.cells[visit.selected] : null;
    para(T("Merge two items to make a gift."), w, "dim");
    button({ id: "visit-gift", text: T("Leave selected curiosity"), style: ["primary"], act: giveVisitItem,
      disabled: visit.pending || item?.kind !== "piece" || item.tier < 1 });
  }
  if (visit.error) {
    const message = visit.error.includes("visit-tray-full") ? T("This cabinet has no free space.")
      : visit.error.includes("visit-changed") ? T("The trays changed. Try again.") : T("The visit is unavailable.");
    para(message, w, "dim");
  }
  button({ id: "visit-end", text: T("End visit"), style: ["ghost"], act: endVisit, disabled: visit.pending });
}
function journeyScreen(L: Layout, top: number): void {
  let firstLocked = -1;
  for (let i = 0; i < JOURNEY_COUNT; i++) if (!save.journey.completed[i]) { firstLocked = i; break; }
  const playableUpTo = firstLocked === -1 ? JOURNEY_COUNT - 1 : firstLocked; // sequential unlock, completed replayable
  const doneCount = Object.keys(save.journey.completed).length;
  page("journey", L, top, 960, (w) => {
    heading("h2", T("Journey"), w, "journey-h");
    para(T("{done} of {total} stages restored — the cabinet diorama grows as you progress.", { done: doneCount, total: JOURNEY_COUNT }), w, "dim");
    THEMES.forEach((theme, t) => {
      ui.column(`theme-${t}`, () => {
        para(T(theme.name), w, "h3-accent");
        para(T(theme.ambience), w, "body");
      }, { spacing: 0, width: w });
      cardGrid(`stages-${t}`, 136, w, 8, (s, cw) => {
        const idx = t * 8 + s;
        const lvl = journeyLevel(idx) as Level;
        const done = save.journey.completed[idx];
        const locked = idx > playableUpTo;
        const name = levelName(lvl);
        const label = T("Stage {n}, {name}", { n: idx + 1, name }) + (done ? T(", completed, best {score}", { score: done.score }) : "")
          + (locked ? T(", locked") : "") + (lvl.moveLimit ? T(", mastery stage") : "");
        const cls = done ? "stage-done" : lvl.moveLimit ? "stage-mastery" : "stage-btn";
        const inner = cw - 22;
        if (ui.style(__l10nStyle(cls), __l10nStyle({ width: cw })).id(`stage-${idx + 1}`).button(label, {
          ...(locked ? { disabled: true } : {}),
          content: () => ui.column(`st-${idx}`, () => {
            para(`${idx + 1}. ${name}`, inner, "card-title", undefined, true);
            para(done ? `${lvl.parActions ? starsFor(done.moves, lvl.parActions) : "★"} ${done.score}` : lvl.moveLimit ? "◆ " + T("mastery") : "·", inner, "stars", undefined, true);
          }, { spacing: 2, align: "center", width: inner }),
        })) openStage(idx);
      }, 8);
    });
    backButton(w, () => show("modes", "mode-journey"));
  });
}

function hiddenScreen(L: Layout, top: number): void {
  page("hidden", L, top, 704, (w) => {
    heading("h2", T("Hidden panel"), w);
    para(T("Clear the cobwebs to uncover a statue for your Codex."), w, "dim");
    HIDDEN_BOARDS.forEach((board, index) => {
      if (canOpenHidden(index)) {
        cardButton(`hidden-${board.id}`, T(board.name), save.hiddenBoards[board.id] ? T("Complete ✓") : T("Search compartment"),
          Math.min(w, 520), () => openHiddenBoard(index));
      }
    });
    if (!canOpenHidden(HIDDEN_BOARDS.length - 1)) para(T("Restore the previous compartment to open the next one."), w, "dim");
    backButton(w, goHome);
  });
}

const MECHANIC_TEXT: Record<string, string> = {
  merge: N("merge identical pieces"), generator: N("tap Field Kits to produce items"),
  crates: N("crates block cells"), webbed: N("cobwebbed pieces only merge as targets"), "move-limit": N("limited number of actions"),
};
function setupScreen(L: Layout, top: number): void {
  const v = app.setup;
  if (!v) { show("modes"); return; }
  page("setup", L, top, 704, (w) => {
    heading("h2", T("Set up"), w, "setup-h");
    if (v.kind === "level") {
      const level = v.level;
      heading("h3", levelName(level), w);
      const n = level.requests.length;
      const mechanics = level.mechanics.filter((m) => m !== "drawers")
        .map((m) => m === "merge" && level.mergeCount === 3 ? tripleRule() : T(MECHANIC_TEXT[m] || m));
      para(T("Board {cols}×{rows}. You will {mechanics}.", { cols: level.cols, rows: level.rows, mechanics: mechanics.join(T("; ")) }) + " " +
        T(n === 1 ? N("Complete the {n} request to finish.") : N("Complete all {n} requests to finish."), { n }), w, "dim");
      if (level.mechanics.includes("drawers")) para(T("Discover new items. Spend discoveries to open drawers."), w, "dim");
      if (level.apprenticeDocks) para(T("Send apprentices to deliver curiosities. Merge two to reach farther."), w, "dim");
      const meta: [string, string][] = [
        ["⏱️", T("about {n} min", { n: Math.max(1, Math.round((level.parSeconds || 120) / 60)) })],
        ["👤", T("1 player")],
        ["🎲", T("seed {seed}", { seed: level.seed.toString(16) })],
      ];
      if (level.moveLimit) meta.push(["🎯", T("{n} actions max", { n: level.moveLimit })]);
      const items: { w: number; build: () => void }[] = meta.map(([e, t]) => ({
        w: 22 + textWidth(t, "small"),
        build: () => ui.row(`meta-${e}`, () => { icon(e, 16); ui.style(__l10nStyle("small")).label(t); }, { spacing: 5, align: "center" }),
      }));
      const badge = v.ranked ? T("Ranked") : T("Unranked — no effect on rating");
      items.push({ w: textWidth(badge, "ranked") + 24, build: () => ui.style(__l10nStyle(v.ranked ? "ranked" : "unranked")).id("ranked-badge").label(badge) });
      wrapRow("setup-meta", items, w, 19);
      if (v.note) para(v.note, w, "body", "setup-note");
      button({ id: "btn-start", text: T("Start"), style: ["primary", "big"], act: () => startLevel(level, v.mode, v.journeyIndex) }, w);
    } else if (v.kind === "learn") {
      heading("h3", T("Interactive lessons"), w);
      para(T("Each lesson introduces exactly one rule and asks you to perform it."), w, "dim");
      tutorialLevels().forEach((lvl: Level, i: number) => {
        const done = save.stats.lessonsDone[lvl.id];
        const first = T(lvl.tutorial!.steps[0]!.text);
        cardButton(`lesson-${i}`, `${T(lvl.name)}${done ? " ✓" : ""}`, first.length > 60 ? first.slice(0, 60) + "…" : first, Math.min(w, 520), () => startLevel(lvl, "learn"));
      });
    } else if (v.kind === "practice") {
      heading("h3", T("Practice"), w);
      para(T("Undo allowed. Nothing here is ranked."), w, "dim");
      for (const [key, d] of Object.entries(PRACTICE_DIFFICULTIES) as [string, { size: number; chains: number; tierMax: number }][]) {
        cardButton(`practice-${key}`, T(PRACTICE_LABELS[key] || key), T(d.chains > 1 ? N("{size}×{size} board, {chains} chains, requests up to tier {tier}") : N("{size}×{size} board, {chains} chain, requests up to tier {tier}"),
          { size: d.size, chains: d.chains, tier: d.tierMax }), Math.min(w, 520), () => startPractice(key));
      }
    } else if (v.kind === "challenge") {
      heading("h3", T("Challenges"), w);
      const cardWidth = Math.min(w, 520);
      para(T("Constrained goals. Ranked."), w, "dim");
      for (const c of CHALLENGES.filter((challenge) => !challenge.triple && !challenge.sealed && !challenge.apprentice)) {
        cardButton(`challenge-${c.id}`, T(c.name), challengeBlurb(c.id, T(c.blurb)), cardWidth, () => openChallenge(c.id));
      }
      para(T("Unranked — no effect on rating"), w, "dim");
      for (const c of CHALLENGES.filter((challenge) => challenge.triple || challenge.sealed || challenge.apprentice)) {
        cardButton(`challenge-${c.id}`, c.triple ? c.name : T(c.name), c.triple ? tripleRule() : T(c.blurb), cardWidth, () => openChallenge(c.id));
      }
    } else scoresBody(w);
    backButton(w, backFromSetup);
  });
}
/** Items at their widths in rows that wrap at `width`. */
function wrapRow(id: string, items: { w: number; build: () => void }[], width: number, gap: number): void {
  const rows: (typeof items)[] = [[]];
  let used = 0;
  for (const it of items) {
    if (rows[rows.length - 1]!.length && used + gap + it.w > width) { rows.push([]); used = 0; }
    used += (rows[rows.length - 1]!.length ? gap : 0) + it.w;
    rows[rows.length - 1]!.push(it);
  }
  ui.column(id, () => rows.forEach((r, i) => ui.row(`${id}-${i}`, () => r.forEach((it) => it.build()), { spacing: gap, align: "center" })), { spacing: 6, width });
}
function scoresBody(w: number): void {
  heading("h3", T("Score Chase"), w);
  const date = platform.todayUTC();
  para(T("Daily board for {date} — scores from this device.", { date }), w, "dim");
  const entries = (save.leaderboardLocal as { date: string; name: string; score: number; moves?: number; seconds?: number; me?: boolean }[])
    .filter((e) => e.date === date).sort((a, b) => b.score - a.score);
  const tw = Math.min(w, 480);
  const cols = [0.1, 0.42, 0.16, 0.14, 0.18].map((k) => k * tw);
  const row = (id: string, cells: string[], cls: string): void => {
    ui.row(id, () => cells.forEach((c, i) => ui.column(`${id}-${i}`, () => para(c, cols[i]! - 8, cls), { width: cols[i]! })), { style: "board-row", width: tw, align: "center" });
  };
  ui.column("board-table", () => {
    row("board-h", ["#", T("Player"), T("Score"), T("Moves"), T("Time")], "board-head");
    entries.slice(0, 25).forEach((e, i) => row(`board-${i}`, [String(i + 1), String(e.name).replace(/^Guest ·/, T("Guest ·")), String(e.score), String(e.moves ?? "—"), e.seconds != null ? fmtTime(e.seconds) : "—"], e.me ? "board-me" : "body"));
  }, { spacing: 0, width: tw });
  if (!entries.length) para(T("No entries yet. Finish today’s cabinet to post one."), w, "body");
  // Shareable seeds: the day's code, and a field to play another day's cabinet (the browser build's ?seed= link).
  flow("seed-copy", [{ id: "btn-copy-seed", text: T("Copy today’s challenge seed"), style: ["ghost"], act: copySeed }], w);
  ui.row("seed-row", () => {
    para(T("Shared seed date"), Math.min(160, w * 0.4), "body");
    app.sharedSeed = ui.textField("shared-seed", app.sharedSeed, { maxChars: 10, width: Math.min(150, w * 0.35), placeholder: "YYYY-MM-DD" });
    button({ id: "btn-play-seed", text: T("Play seed"), act: playSharedSeed });
  }, { spacing: 10, align: "center", width: w });
}

// ------------------------------------------------------------------ the round
function requestsRail(w: number, withLesson = true): void {
  const r = app.round!;
  const st = r.session.state;
  ui.style(__l10nStyle("h3")).heading(T("Requests"));
  if (st.apprentices?.length === 2) {
    button({ id: "fuse-apprentices", text: T("Merge apprentices"), style: ["small-btn"],
      disabled: st.apprentices.some((helper) => !!helper.job) || r.lockMs > 0,
      act: () => dispatch({ type: "apprentice-fuse" }) }, w);
  }
  for (const helper of st.apprentices ?? []) {
    const carried = helper.job?.carried;
    if (carried) para(T("Apprentice carrying {name}", { name: itemName(carried.chain, carried.tier) }), w, "small");
  }
  for (const req of st.requests as Request[]) {
    const cls = req.done ? "request-done" : app.dragOver === req.id ? "request-hot" : "request-card";
    const inner = w - 24;
    const rect = ui.column(`req-${req.id}`, () => {
      const items = req.needs.map((n, i) => {
        const met = req.progress[i]! >= n.count;
        const name = itemName(n.chain, n.tier), count = `${req.progress[i]}/${n.count}`;
        return {
          w: 20 + 5 + textWidth(name, "body") + 5 + textWidth(count, "small") + 18,
          build: () => ui.row(`need-${req.id}-${i}`, () => {
            icon(itemIcon(n.chain, n.tier), 20);
            ui.style(__l10nStyle("body")).label(name);
            ui.style(__l10nStyle("small")).label(count);
          }, { style: met ? "need-met" : "need", spacing: 5, align: "center" }),
        };
      });
      wrapRow(`needs-${req.id}`, items, inner, 8);
      if (!req.done) {
        const ready = deliverCell(req);
        const it = ready >= 0 ? st.cells[ready] : null;
        const want = req.needs.find((n, i) => req.progress[i]! < n.count)!;
        const text = canDeliver(req) ? T("Deliver selected piece") : it && it.kind === "piece" ? T("Deliver {name}", { name: itemName(it.chain, it.tier) }) : `${T("Hint")}: ${itemName(want.chain, want.tier)}`;
        button({ id: `deliver-${req.id}`, text, style: ["small-btn"], act: () => { deliverTo(req); ui.setFocus(null); } },
          buttonWidth(text, ["small-btn"]) > inner ? inner : null);
        if (st.apprentices) {
          const need = req.needs.find((n, i) => req.progress[i]! < n.count)!;
          button({ id: `apprentice-${req.id}`, text: T("Collect {name}", { name: itemName(need.chain, need.tier) }),
            style: ["small-btn"], disabled: r.lockMs > 0 || !canSendApprentice(st, req.id),
            act: () => { dispatch({ type: "apprentice-send", request: req.id }); app.drawer = null; ui.setFocus(null); } }, inner);
        }
      } else para(T("Complete ✓"), inner, "small");
    }, { style: cls, width: w, spacing: 6 });
    if (!req.done) app.requestRects.push({ id: req.id, x: rect.x, y: rect.y, w: rect.width, h: rect.height });
  }
  if (!st.requests.length) para(T("Follow the lesson steps."), w, "dim");
  if (!r.level.ranked && !r.level.tutorial && r.mode !== "catalog") sideRequestList(w, true);
  if (withLesson) lessonPanel(w);
  if (withLesson && coachLine()) ui.column("coach-rail", () => para(coachLine()!, w - 24, "body", "coach-text"), { style: "tutorial", width: w });
}
function sideRequestList(w: number, onBoard: boolean): void {
  const state = onBoard ? app.round?.session.state : undefined;
  if (onBoard) ui.style(__l10nStyle("h3")).heading(T("Side requests"));
  for (const order of sideRequests()) {
    const eligible = !order.done && !!state?.sideOrders?.some((entry) => entry.id === order.id && !entry.done);
    const request: Request = { id: order.id, needs: [{ chain: order.chain, tier: order.tier, count: 1 }], progress: [0], done: order.done };
    if (onBoard && !eligible && !order.done) continue;
    const ready = eligible && canDeliver(request);
    const inner = w - 24;
    const rect = ui.column(`side-${order.id}`, () => {
      if (order.visitor) para(T("Daily visitor"), inner, "small");
      ui.row(`side-item-${order.id}`, () => {
        icon(itemIcon(order.chain, order.tier), 20);
        para(itemName(order.chain, order.tier), inner - 28, "body");
      }, { spacing: 8, width: inner, align: "center" });
      if (order.done) para(T("Complete ✓"), inner, "small");
      else if (eligible) button({ id: `deliver-${order.id}`, text: ready ? T("Deliver selected piece") : T("Deliver (select a matching piece)"),
        style: ["small-btn"], disabled: !ready, act: () => { deliverSelected(order.id); ui.setFocus(null); } }, inner);
      else if (onBoard) para(T("Unavailable in this cabinet"), inner, "small");
    }, { style: order.done ? "request-done" : "request-card", width: w, spacing: 5 });
    if (eligible) app.requestRects.push({ id: order.id, x: rect.x, y: rect.y, w: rect.width, h: rect.height });
  }
}
const starsFor = (moves: number, par: number): string => {
  const n = moves <= par ? 3 : moves <= Math.ceil(par * 1.25) ? 2 : 1;
  return "★".repeat(n) + "☆".repeat(3 - n);
};
const starTarget = (par: number): string => `★★★ ≤ ${actionsText(par)}`;
/** The first visit to a Journey stage that brings something new explains it. */
function coachLine(): string | null {
  const r = app.round!;
  const i = r.journeyIndex;
  if (r.mode !== "journey" || i === null || save.journey.completed[i]) return null;
  if (i === 0) return `1. ${T("Tap a Field Kit")} → 2. ${T("Merge identical pieces")} → 3. ${T("Deliver requests")}`;
  if (i === 5) return T("Crates block cells permanently. Work around them.");
  if (i === 6) return T("Webbed pieces cannot move or be delivered. Merge a matching piece onto one to clear the web.");
  return null;
}
/** The merge chain behind a request, along the top of the board. */
function recipeCard(x: number, top: number, w: number): void {
  const { chain, tier } = app.round!.recipe!;
  const slot = Math.min(52, (w - 32) / (tier + 2));
  const width = slot * (tier + 2) + 16;
  const P = ink(pr().highContrast);
  ui.place("recipe", { anchor: "top-start", x: x + (w - width) / 2, y: top + 4 }, () => {
    ui.id("recipe-card").widget(recipeText(chain, tier), {
      role: "image", size: { width, height: 58 },
      draw: (q, s) => {
        const k = s.scale, c = slot * k;
        draw.roundRect(q.x, q.y, q.width, q.height, 12 * k, P.panel2);
        draw.strokeRoundRect(q.x, q.y, q.width, q.height, 12 * k, P.accent, 2 * k);
        drawIcon("⚙️", q.x + 8 * k + c * 0.18, q.y + 16 * k, c * 0.52);
        for (let i = 0; i <= tier; i++) {
          const left = q.x + 8 * k + (i + 1) * c;
          draw.text("›", left - 4 * k, q.y + 18 * k, __l10nDrawOptions({ size: 18 * k, color: P.accent }));
          drawIcon(itemIcon(chain, i), left + c * 0.14, q.y + 12 * k, c * 0.72);
          for (let d = 0; d <= i; d++) draw.circle(left + c / 2 + (d - i / 2) * 5 * k, q.y + 50 * k, 1.8 * k, i === tier ? P.accent : P.ink);
        }
      },
    });
  }, { width });
}
function challengeBlurb(id: string, blurb: string): string {
  const best = save.challenges[`challenge-${id}`];
  return best ? `${blurb} · ${T("Best: {score}", { score: best.score })} · ${actionsText(best.moves)}` : blurb;
}
/** Delivered items flying from their cell to their request. */
function drawFlights(): void {
  const r = app.round!;
  const now = frame().frame;
  app.flights = app.flights.filter((x) => now - x.at < 24);
  if (pr().reducedMotion) return;
  for (const x of app.flights) {
    if (!x.from) {
      const box = options.domBoard ? app.cellRects[x.cell] : null;
      const p = options.domBoard ? null : render.cellScreen(x.cell);
      x.from = box ? { x: box.x + box.w / 2, y: box.y + box.h / 2, size: box.w } : p;
      const q = app.requestRects.find((rect) => rect.id === x.request) ?? app.requestRects[0];
      x.to = q ? { x: q.x + q.w / 2, y: q.y + q.h / 2 } : { x: frame().width / 2, y: 0 };
    }
    if (!x.from || !x.to || !r) continue;
    const t = Math.min(1, (now - x.at) / 22), e = t * t * (3 - 2 * t);
    const size = x.from.size * (0.7 - 0.35 * e);
    drawIcon(x.icon, x.from.x + (x.to.x - x.from.x) * e - size / 2, x.from.y + (x.to.y - x.from.y) * e - size / 2 - Math.sin(Math.PI * t) * size, size);
  }
}
/** The wing's shelf: what each restored stage handed over, the newest dropping into place. */
function wingShelf(index: number, w: number): void {
  const wing = Math.floor(index / 8);
  para(`${T(THEMES[wing]!.name)} · ${T("{done} / {total} stages restored", { done: Object.keys(save.journey.completed).length, total: JOURNEY_COUNT })}`, w, "h3-accent", "shelf-title");
  const slot = Math.min(76, (w - 16) / 4);
  const P = ink(pr().highContrast);
  const age = pr().reducedMotion ? 1 : Math.min(1, (frame().frame - app.openedFrame) / 45);
  ui.id("results-shelf").widget(`${T(THEMES[wing]!.name)}`, {
    role: "image", size: { width: slot * 4 + 16, height: slot * 2 + 24 },
    draw: (q, s) => {
      const k = s.scale, c = slot * k;
      draw.roundRect(q.x, q.y, q.width, q.height, 12 * k, "#4a3120");
      for (let i = 0; i < 8; i++) {
        const stage = wing * 8 + i;
        const x = q.x + 8 * k + (i % 4) * c, y = q.y + 8 * k + Math.floor(i / 4) * (c + 8 * k);
        draw.roundRect(x + 3 * k, y, c - 6 * k, c, 8 * k, "#2a1c12");
        draw.roundRect(x, y + c, c, 5 * k, 2 * k, "#8a6b4a");
        if (!save.journey.completed[stage]) continue;
        const top = (journeyLevel(stage) as Level).requests.flatMap((req) => req.needs).reduce((a, b) => (b.tier >= a.tier ? b : a));
        const fresh = stage === index;
        const drop = fresh ? (1 - age * age) * c : 0;
        if (fresh) draw.strokeRoundRect(x + 3 * k, y, c - 6 * k, c, 8 * k, P.accent, 2 * k);
        drawIcon(itemIcon(top.chain, top.tier), x + c * 0.18, y + c * 0.24 - drop, c * 0.64);
      }
    },
  });
}
/** Compact layouts: the open requests stay above the board; one tap delivers. Returns its height. */
function requestStrip(y: number, w: number, sc: number): number {
  const r = app.round!;
  const st = r.session.state;
  const open = (st.requests as Request[]).filter((q) => !q.done);
  const placed = ui.place("request-strip", { anchor: "top-start", x: 8, y }, () => ui.column("strip-col", () => {
    const chips = open.map((req) => {
      const ready = deliverCell(req) >= 0;
      const parts = req.needs.map((n, i) => ({ icon: itemIcon(n.chain, n.tier), name: itemName(n.chain, n.tier), count: `${req.progress[i]}/${n.count}` }));
      const widths = parts.map((p) => 26 + Math.max(textWidth(p.name, "small"), textWidth(p.count, "small")) + 10);
      const cw = Math.min(w, widths.reduce((a, b) => a + b, 8));
      const names = parts.map((p) => `${p.name} ${p.count}`).join(", ");
      const label = ready ? T("Deliver {name}", { name: names }) : `${T("Requests")}: ${names}`;
      return {
        w: cw,
        build: () => {
          const q = ui.column(`strip-box-${req.id}`, () => {
          const res = ui.id(`strip-${req.id}`).widget(label, {
            role: "button", size: { width: cw, height: 50 }, style: ready || app.dragOver === req.id ? "request-hot" : "request-card",
            draw: (q, s) => {
              const k = s.scale, P = ink(pr().highContrast);
              let x = q.x + 6 * k;
              parts.forEach((p, i) => {
                drawIcon(p.icon, x, q.y + 13 * k, 22 * k);
                draw.text(p.name, x + 26 * k, q.y + 8 * k, __l10nDrawOptions({ size: 13 * k, color: P.ink }));
                draw.text(ready ? "✓" : p.count, x + 26 * k, q.y + 26 * k, __l10nDrawOptions({ size: 13 * k, color: ready ? P.ok : P.accent }));
                x += widths[i]! * k;
              });
            },
          });
          if (res.activated) { deliverTo(req); ui.setFocus(null); }
          }, { width: cw });
          app.requestRects.push({ id: req.id, x: q.x, y: q.y, w: q.width, h: q.height });
        },
      };
    });
    wrapRow("strip-row", chips, w, 6);
    if (st.moveLimit !== null || st.parActions) {
      const used = st.moveLimit !== null ? T("{n} actions of {max}", { n: st.movesUsed, max: st.moveLimit }) : actionsText(st.movesUsed);
      para(st.parActions ? `${used} · ${starTarget(st.parActions)}` : used, w, "small", "strip-actions");
    }
  }, { spacing: 4, width: w }), { width: w });
  const h = placed.height / sc;
  return Number.isFinite(h) ? h : 0;
}
/** The lesson's step and, on its closing step, Finish lesson. */
function lessonPanel(w: number): void {
  const line = tutorialLine();
  if (line) {
    ui.column("tutorial-panel", () => {
      para(line, w - 24, "body", "tutorial-text");
      if (lessonClosing()) button({ id: "tutorial-finish", text: T("Finish lesson"), style: ["primary"], act: () => finishLevel(true) });
    }, { style: "tutorial", width: w, spacing: 8 });
  }
}
function statusRail(w: number, actions: boolean): void {
  const r = app.round!;
  const st = r.session.state;
  const box = (id: string, big: string, subs: string[]): void => {
    ui.column(id, () => { ui.style(__l10nStyle("big-num")).id(`${id}-num`).label(big); for (const s of subs) para(s, w - 26, "tiny"); }, { style: "panel-box", width: w, spacing: 1 });
  };
  box("score-panel", String(totalScore(st)), [T("score"), T("merges {merges} · discoveries {discoveries} · requests {requests}", { merges: st.score.merge, discoveries: st.score.discovery, requests: st.score.request })]);
  box("moves-panel", st.moveLimit !== null ? `${st.movesUsed}/${st.moveLimit}` : String(st.movesUsed), [st.moveLimit !== null ? T("actions used") : T("actions"), ...(st.parActions ? [starTarget(st.parActions)] : [])]);
  if (st.drawerCredits !== undefined) box("drawer-credits", String(st.drawerCredits), [T("Discoveries")]);
  const par = r.level.parSeconds;
  box("timer-panel", fmtTime(r.session.elapsedSeconds()), [par ? T("par {time}", { time: fmtTime(par) }) : T("elapsed")]);
  if (!actions) return;
  ui.column("action-col", () => {
    button({ id: "btn-pause", text: T("Pause"), style: ["ghost"], act: openPause }, w);
    if (undoShown()) button({ id: "btn-undo", text: T("Undo"), style: ["ghost"], disabled: !r.session.canUndo(), act: doUndo }, w);
    if (options.hintsEnabled) button({ id: "btn-hint", text: T("Hint"), style: ["ghost"], act: showHint }, w);
    if (!options.domBoard) button({ id: "btn-camera", text: T("Reset camera"), style: ["ghost"], act: resetCamera }, w);
  }, { spacing: 8, width: w });
}
function tray(L: Layout): number {
  const r = app.round!;
  const list: Btn[] = [{ id: "btn-pause-m", text: T("Pause"), style: ["ghost"], act: openPause }];
  if (undoShown()) list.push({ id: "btn-undo-m", text: T("Undo"), style: ["ghost"], disabled: !r.session.canUndo(), act: doUndo });
  if (options.hintsEnabled) list.push({ id: "btn-hint-m", text: T("Hint"), style: ["ghost"], act: showHint });
  list.push({ id: "btn-objectives-m", text: T("Requests"), style: ["ghost"], act: () => { app.drawer = app.drawer === "left" ? null : "left"; ui.setFocus(null); } });
  list.push({ id: "btn-score-m", text: T("Score"), style: ["ghost"], act: () => { app.drawer = app.drawer === "right" ? null : "right"; ui.setFocus(null); } });
  if (options.leftHanded) list.reverse();
  const res = ui.place("mobile-tray", { anchor: "bottom-start", x: 0, y: 0 }, () => {
    const inner = L.lw - 16;
    const total = list.reduce((a, b) => a + buttonWidth(b.text, b.style!), 0);
    if (total + 8 * (list.length - 1) <= inner) ui.row("tray-row", () => { for (const b of list) button(b); }, { width: inner, justify: "space-around", align: "center" });
    else flow("tray", list, inner, "center", 8);
  }, { style: "tray", width: L.lw });
  lastHeight.set("tray", res.height / L.sc);
  return res.height / L.sc;
}
/** A rail panel of fixed height whose content scrolls when taller. */
function railPlace(id: string, x: number, y: number, w: number, h: number, cls: string, build: (w: number) => void): ui.Rect {
  const ch = lastHeight.get(id) ?? 0;
  const pad = 14;
  return ui.place(id, { anchor: "top-start", x, y }, () => {
    const inner = (): void => {
      const r = ui.column(`${id}-in`, () => build(w - 2 * pad - (ch > h ? 12 : 0)), { spacing: 13 });
      lastHeight.set(id, r.height / ui.preferences().scale + 2 * pad);
    };
    ui.column(`${id}-col`, () => {
      if (ch > h) ui.scrollArea(`${id}-scroll`, { width: w - 2 * pad, height: h - 2 * pad }, inner);
      else inner();
    }, { style: cls, width: w, height: h });
  }, { width: w });
}

function playScreen(L: Layout, top: number): void {
  const r = app.round;
  if (!r) { goHome(); return; }
  const f = frame();
  const sc = L.sc;
  const P = ink(pr().highContrast);
  let x0 = 0, x1 = L.lw, y0 = top, y1 = L.lh;
  if (L.wide) {
    const lw = Math.min(304, Math.max(240, L.lw * 0.22)), rw = Math.min(256, Math.max(208, L.lw * 0.19));
    const leftReq = !options.leftHanded;
    railPlace("rail-left", 0, top, leftReq ? lw : rw, L.lh - top, "rail", (w) => (leftReq ? requestsRail(w) : statusRail(w, true)));
    railPlace("rail-right", L.lw - (leftReq ? rw : lw), top, leftReq ? rw : lw, L.lh - top, "rail", (w) => (leftReq ? statusRail(w, true) : requestsRail(w)));
    x0 = leftReq ? lw : rw; x1 = L.lw - (leftReq ? rw : lw);
  } else {
    y1 -= tray(L);
    // Compact: the lesson stays in view above the board (the requests go to a drawer).
    if (tutorialLine()) {
      const lw = Math.min(L.lw - 16, 640);
      const b = ui.place("lesson-banner", { anchor: "top-start", x: (L.lw - lw) / 2, y: top + 8 }, () => lessonPanel(lw), { width: lw });
      const bh = b.height / sc;
      y0 = top + 16 + (Number.isFinite(bh) ? bh : 0);
    } else if (coachLine()) {
      const width = L.lw - 16;
      const banner = ui.place("coach", { anchor: "top-start", x: 8, y: top + 8 }, () => ui.column("coach-col", () => para(coachLine()!, width - 24, "body", "coach-text"), { style: "tutorial", width }), { width });
      y0 = top + 16 + banner.height / sc;
    } else if (r.level.mergeCount === 3) {
      const width = L.lw - 16;
      const banner = ui.place("three-merge-rule", { anchor: "top-start", x: 8, y: top + 8 }, () => para(tripleRule(), width, "body"), { width });
      y0 = top + 16 + banner.height / sc;
    } else if (r.session.state.drawerCredits !== undefined) {
      const width = L.lw - 16;
      const banner = ui.place("drawer-credits-mobile", { anchor: "top-start", x: 8, y: top + 8 }, () => {
        para(`${T("Discoveries")} ${r.session.state.drawerCredits}`, width, "body");
      }, { width });
      y0 = top + 16 + banner.height / sc;
    }
    if (r.session.state.requests.length) y0 += requestStrip(y0 + 4, L.lw - 16, sc) + 8;
  }
  const pw = Math.max(40, x1 - x0 || 0), ph = Math.max(40, y1 - y0 || 0);
  const X = (L.ox + x0) * sc, Y = (L.oy + y0) * sc, Wd = pw * sc, Hd = ph * sc;
  render.setPlayfield(X, Y, Wd, Hd, f.width, f.height);
  if (options.domBoard) {
    render.setActive(false);
    draw.rect(0, 0, f.width, f.height, P.bg);
    board2d(x0, y0, pw, ph);
  } else {
    render.setActive(true);
    // The page around the playfield (the cabinet fills the window behind the UI).
    const band = (x: number, y: number, w: number, h: number): void => { if (w > 0.5 && h > 0.5) draw.rect(x, y, w, h, P.bg); };
    band(0, 0, f.width, Y);
    band(0, Y + Hd, f.width, f.height - Y - Hd);
    band(0, Y, X, Hd);
    band(X + Wd, Y, f.width - X - Wd, Hd);
    cellTargets();
    for (const helper of r.session.state.apprentices ?? []) {
      const p = render.cellScreen(helper.cell);
      if (p) drawApprentice(helper, p.x, p.y, p.size);
    }
  }
  // Compact layouts: the rails as drawers over the board (left: requests, right: status).
  if (!L.wide && app.drawer) {
    const dw = Math.min(320, L.lw * 0.85);
    const left = (app.drawer === "left") !== options.leftHanded;
    const d = railPlace(`drawer-${app.drawer}`, left ? 0 : L.lw - dw, y0, dw, ph, "drawer", (w) => (app.drawer === "left" ? requestsRail(w, false) : statusRail(w, false)));
    app.drawerRect = { x: d.x, y: d.y, w: d.width, h: d.height };
  }
  drawFlights();
  if (r.recipe && frame().frame < r.recipe.until) recipeCard(x0, y0, pw);
  const cd = countdownText();
  // Workaround (engine 1.24.0, web): a glyph taller than about 256 window pixels is left out of the
  // overlay ("not valid"), so the 96 px countdown is capped at 240 window pixels on high-DPI phones.
  if (cd) ui.place("countdown", { anchor: "top-start", x: x0, y: y0 }, () => ui.column("cd-col", () => ui.style(__l10nStyle("countdown"), __l10nStyle({ text: { size: Math.min(96, 240 / sc) } })).id("countdown").label(cd), { width: pw, height: ph, align: "center", justify: "center" }));
}
function drawApprentice(helper: Apprentice, x: number, y: number, size: number): void {
  const radius = size * (helper.rank > 1 ? 0.27 : 0.21);
  draw.circle(x, y, radius + 1, "#30202a");
  draw.circle(x, y, radius, helper.rank > 1 ? "#f5bd68" : "#9dd2bf");
  drawIcon("🧑‍🔧", x - radius, y - radius, radius * 2);
  const carried = helper.job?.carried;
  if (carried) drawIcon(itemIcon(carried.chain, carried.tier), x + radius * 0.45, y - radius, radius * 1.4);
}
/** Each cell as a named area for screen readers (the browser build's DOM board mirror, visually hidden in 3D). */
function cellTargets(): void {
  const r = app.round;
  if (!r || app.modal || app.countdown) return;
  const n = r.level.cols * r.level.rows;
  for (let i = 0; i < n; i++) {
    const p = render.cellScreen(i);
    if (!p) continue;
    const half = p.size / 2;
    ui.id(`cell-${i}`).target(cellLabel(i), { x: p.x - half, y: p.y - half, width: p.size, height: p.size }, { role: "button" });
  }
}
/** The 2D board (Settings › Use 2D board): a grid of cell buttons with the item icons, tier pips and marks (src/ui.js DomBoard). */
function board2d(x: number, y: number, w: number, h: number): void {
  const r = app.round!;
  const st = r.session.state;
  const { cols, rows } = r.level;
  const gap = 6;
  const cell = Math.max(41.6, Math.min(86, (w - 32 - gap * (cols - 1)) / cols, (h - 32 - gap * (rows - 1)) / rows));
  const targets = mergeTargets();
  const hint = new Set(r.hint?.cells ?? []);
  const P = ink(pr().highContrast);
  ui.place("dom-board", { anchor: "top-start", x, y }, () => ui.column("dom-col", () => {
    ui.grid("dom-grid", () => {
      for (let i = 0; i < cols * rows; i++) {
        const it = st.cells[i];
        const alt = (i % cols + Math.floor(i / cols)) % 2 === 1;
        const cls = it?.kind === "generator" ? "dm-cell-gen" : it?.kind === "crate" ? "dm-cell-crate" : alt ? "dm-cell-alt" : "dm-cell";
        const box = ui.column(`cell-box-${i}`, () => {
        const res = ui.id(`cell-${i}`).widget(cellLabel(i), {
          role: "button", size: { width: cell, height: cell }, style: cls,
          draw: (q, s) => {
            const k = s.scale;
            const isz = Math.min(q.width, q.height) * 0.52;
            if (it && (it.kind === "piece" || it.kind === "generator")) {
              // A Field Kit is a gear with what it makes in the corner.
              drawIcon(it.kind === "generator" ? "⚙️" : itemIcon(it.chain, it.tier), q.x + (q.width - isz) / 2, q.y + (q.height - isz) / 2 - 3 * k, isz);
              if (it.kind === "generator") {
                drawIcon(itemIcon(it.chain, 0), q.x + q.width - isz * 0.65 - 3 * k, q.y + 3 * k, isz * 0.65);
                draw.roundRect(q.x + 8 * k, q.y + q.height - 8 * k, q.width - 16 * k, 4 * k, 2 * k, (CHAINS as Record<string, { color?: string }>)[it.chain]?.color ?? "#e0a458");
              }
              if (it.kind === "piece" && it.tier > 0) {
                for (let p = 0; p <= it.tier; p++) draw.circle(q.x + q.width / 2 + (p - it.tier / 2) * 7 * k, q.y + q.height - 6 * k, 2.5 * k, "#ffffffd9");
              }
              if (options.colorBlind) draw.text(it.chain[0]!.toUpperCase(), q.x + 4 * k, q.y + 2 * k, __l10nDrawOptions({ size: 10.4 * k, color: P.accent2, weight: "700" }));
            } else if (it?.kind === "crate") drawIcon(it.sealCost ? "🔒" : "📦", q.x + (q.width - isz) / 2, q.y + (q.height - isz) / 2, isz);
            if (it?.webbed) {
              draw.roundRect(q.x, q.y, q.width, q.height, 10 * k, "#e6e6f52e");
              drawIcon("🕸️", q.x + 2 * k, q.y + 2 * k, q.width * 0.42, { alpha: 0.8 });
            }
            for (const helper of st.apprentices ?? []) {
              if (helper.cell === i) drawApprentice(helper, q.x + q.width * 0.66, q.y + q.height * 0.34, q.width);
            }
            const ring = (color: string): void => draw.strokeRoundRect(q.x - 3 * k, q.y - 3 * k, q.width + 6 * k, q.height + 6 * k, 12 * k, color, 3 * k);
            if (i === r.selected) ring("#fff2b0");
            else if (hint.has(i)) ring(P.accent2);
            else if (targets.has(i)) ring(P.ok);
            else if (i === r.focus && !s.focused) ring("#ffffff66");
          },
        });
        if (res.activated) cellTap(i);
        }, { width: cell });
        app.cellRects[i] = { x: box.x, y: box.y, w: box.width, h: box.height };
      }
    }, { columns: Array.from({ length: cols }, () => cell), gap });
  }, { width: w, height: h, align: "center", justify: "center" }));
}

// ------------------------------------------------------------------ results
const RESULT_LABELS: Record<string, string> = {
  Merges: N("Merges"), Discoveries: N("Discoveries"), Requests: N("Requests"), "Move bonus": N("Move bonus"), "Time bonus": N("Time bonus"), Penalties: N("Penalties"),
};
function resultsScreen(L: Layout, top: number): void {
  const x = app.results;
  if (!x) { goHome(); return; }
  const { res, unlocked, won } = x;
  page("results", L, top, 560, (w) => {
    heading("h2", T("Results"), w, "results-h");
    para(resultHeadline(x), w, won ? "headline-won" : "headline-lost", "results-headline");
    const aw = Math.min(w, 384, Math.max(160, (L.lh - top - 380) * 8 / 5));
    if (won && lastPlayed?.mode === "journey" && lastPlayed.journeyIndex !== null) wingShelf(lastPlayed.journeyIndex, w);
    else if (L.lh > 360) art("results-art", won ? "assets/cabinet-restored.webp" : "assets/cabinet-locked.webp", aw, aw * 5 / 8, 12);
    const bw = Math.min(w, 384);
    ui.column("results-breakdown", () => {
      for (const [k, v] of Object.entries(res.components)) {
        if (v === 0) continue;
        ui.row(`res-${k}`, () => { para(T(RESULT_LABELS[k] || k), bw - 70, "body"); ui.spacer(); ui.style(__l10nStyle("body")).label(String(v)); }, { style: "results-row", width: bw, align: "center" });
      }
      ui.row("res-total", () => { ui.style(__l10nStyle("total")).label(T("Total")); ui.spacer(); ui.style(__l10nStyle("total")).id("results-total").label(String(res.total)); }, { style: "results-total", width: bw, align: "center" });
    }, { spacing: 4, width: bw });
    const parts = [
      res.moveLimit ? T("{n} actions of {max}", { n: res.movesUsed, max: res.moveLimit }) : actionsText(res.movesUsed),
      ...(res.invalidActions ? [T("{n} invalid", { n: res.invalidActions })] : []),
      res.parSeconds ? T("{time} elapsed (par {par})", { time: fmtTime(res.elapsedSeconds), par: fmtTime(res.parSeconds) }) : T("{time} elapsed", { time: fmtTime(res.elapsedSeconds) }),
      T("seed {seed}", { seed: res.seed.toString(16) }),
    ];
    para(parts.join(" · "), w, "dim", "results-line");
    if (won && res.parActions) para(res.movesUsed <= res.parActions ? starTarget(res.parActions) : `${starsFor(res.movesUsed, res.parActions)} · ${starTarget(res.parActions)}`, w, "achievement", "results-stars");
    const cards = lastPlayed?.session.state.requests ?? [];
    if (!won && cards.length) para(`${T("Requests")}: ${cards.filter((q) => q.done).length}/${cards.length}`, w, "body", "results-requests");
    if (won && x.previousBest !== null) para(`${res.total > x.previousBest ? "🏅 " : ""}${T("Best: {score}", { score: Math.max(res.total, x.previousBest) })}`, w, "body", "results-best");
    for (const a of unlocked) {
      const text = T("Achievement unlocked: {name} — {desc}", { name: T(a.name), desc: T(a.desc) });
      ui.row(`ach-${a.id}`, () => { icon("🏅", 20); para(text, w - 28, "achievement"); }, { spacing: 8, align: "center", width: w });
    }
    const lb = leaderboardLine();
    if (lb) para(lb, w, "dim", "results-lb");
  }, true, (w) => {
    const btns: Btn[] = [{ id: "btn-retry", text: T("Retry"), style: [hasNext() ? "ghost" : "primary"], act: retry }];
    if (hasNext()) btns.unshift({ id: "btn-next", text: T("Next stage"), style: ["primary"], act: nextStage });
    if (showGalleryAfterResult()) btns.push({ id: "btn-results-gallery", text: T("Furnishings"), style: ["ghost"], act: () => openModal("gallery") });
    if (showHiddenPanelAfterResult()) btns.push({ id: "btn-results-hidden", text: T("Hidden panel"), style: ["ghost"], act: openHiddenPanel });
    btns.push({ id: "btn-results-home", text: T("Home"), style: ["ghost"], act: resultsHome });
    flow("results-actions", btns, w);
  });
}

// ------------------------------------------------------------------ dialogs
/** A modal card: a scrolling body when taller than the window, a pinned footer (its buttons stay clickable). */
function dialogFrame(id: string, title: string, L: Layout, maxW: number, build: ((w: number) => void) | null, footer: (w: number) => void, onClose: () => void): void {
  const w = Math.min(maxW, L.lw - 32) - 44;
  const fh = (lastHeight.get(`dlg-${id}-foot`) ?? 56) + 16;
  const avail = Math.max(80, L.lh * 0.85 - 40 - fh - 40);
  const h = lastHeight.get(`dlg-${id}`) ?? 0;
  const body = (): void => {
    const r = ui.column(`${id}-body`, () => { heading("h2", T(title), w, `${id}-h`); build?.(w); }, { spacing: 13, width: w });
    lastHeight.set(`dlg-${id}`, r.height / L.sc);
  };
  // A dialog opens at its top (heading visible), whatever it focuses.
  const fresh = frame().frame - app.modalOpened <= 4;
  const open = ui.dialog(T(title), "", true, () => {
    if (h > avail) ui.scrollArea(`${id}-scroll`, { width: w + 14, height: avail }, body, fresh ? { scrollTo: { top: 0 } } : undefined);
    else body();
    const r = ui.column(`${id}-foot`, () => footer(w), { width: w, spacing: 8, padding: { top: 16 } });
    lastHeight.set(`dlg-${id}-foot`, r.height / L.sc - 16);
  });
  // The Escape (or East) that opened it must not close it the same frame.
  if (!open && frame().frame !== app.modalOpened) onClose();
}
const closeRow = (w: number, label = N("Close")): void => flow("dlg-close", [{ id: "btn-close", text: T(label), style: ["primary"], act: closeModal }], w);
function dialogs(L: Layout): void {
  switch (app.modal) {
    case "pause": {
      const r = app.round;
      if (!r) { closeModal(); return; }
      dialogFrame("pause", N("Paused"), L, 544, (w) => {
        para(T("{name} — score {score} so far.", { name: levelName(r.level), score: totalScore(r.session.state) }), w);
        para(T("Your board is saved locally and will resume exactly."), w, "dim");
      }, (w) => flow("pause-actions", [
        { id: "btn-resume-round", text: T("Resume"), style: ["primary"], act: resumeRound },
        { id: "btn-pause-settings", text: T("Settings"), style: ["ghost"], act: () => openModal("settings") },
        { id: "btn-pause-help", text: T("Help"), style: ["ghost"], act: () => openModal("help") },
        { id: "btn-leave", text: T("Leave round"), style: ["ghost"], act: leaveRound },
      ], w), resumeRound);
      return;
    }
    case "codex": dialogFrame("codex", N("Discovery Codex"), L, 544, codexBody, (w) => closeRow(w), closeModal); return;
    case "help": dialogFrame("help", N("How to play"), L, 544, helpBody, (w) => closeRow(w), closeModal); return;
    case "profile": dialogFrame("profile", N("Curator Profile"), L, 544, profileBody, (w) => closeRow(w), closeModal); return;
    case "gallery": dialogFrame("gallery", N("Furnishings"), L, 544, galleryBody, (w) => closeRow(w), closeModal); return;
    case "settings": dialogFrame("settings", N("Settings"), L, 544, settingsBody, (w) => closeRow(w, N("Done")), closeModal); return;
    case "erase":
      dialogFrame("erase", N("Erase all local progress?"), L, 480,
        (w) => para(T("This removes journey progress, the codex and achievements, on this device and in your cloud save."), w),
        (w) => flow("erase-actions", [
          { id: "btn-erase-yes", text: T("Erase everything"), style: ["primary"], act: eraseProgress },
          { id: "btn-erase-no", text: T("Cancel"), style: ["ghost"], act: closeModal },
        ], w), closeModal);
      return;
    default:
  }
}
function codexBody(w: number): void {
  para(T("Every item tier you have ever created, across all sessions."), w, "dim");
  if (canOpenHidden(0)) {
    heading("h3", T("Hidden statues"), w);
    for (const { statue } of HIDDEN_BOARDS) {
      para(save.statues[statue.id] ? T(statue.name) : T("Undiscovered statue"), w, "body", `statue-${statue.id}`);
    }
  }
  const openedCatalog = CATALOG_WINGS.some((wing) => wing.families.some(([id]) => id && save.codex[id] !== undefined));
  const catalogFamilies = openedCatalog ? CATALOG_WINGS[app.catalogWing]!.families.map(([id]) => id!).filter((id) => save.codex[id] !== undefined) : [];
  if (openedCatalog) catalogTabs(w);
  for (const id of [...CHAIN_IDS, ...FORTNIGHT_CHAIN_IDS.filter((chain) => save.codex[chain] !== undefined), ...catalogFamilies]) {
    const chain = (CHAINS as Record<string, { tiers: { name: string; icon: string }[] }>)[id]!;
    const maxTier = save.codex[id] ?? -1;
    ui.column(`codex-${id}`, () => {
      para(chainName(id), w, "h3");
      const items = chain.tiers.map((t, i) => ({
        w: 51,
        build: () => {
          const name = itemName(id, i);
          ui.id(`codex-${id}-${i}`).widget(i <= maxTier ? name : T("{name}, undiscovered", { name }), {
            role: "image", size: { width: 51, height: 51 }, style: "codex-tier",
            draw: (q) => drawIcon(i <= maxTier ? t.icon : "❔", q.x + q.width * 0.2, q.y + q.height * 0.2, q.width * 0.6, i <= maxTier ? {} : { alpha: 0.35, grey: true }),
          });
        },
      }));
      wrapRow(`codex-row-${id}`, items, w, 6);
    }, { spacing: 6, width: w });
  }
}
function group(id: string, title: string, w: number, build: (inner: number) => void): void {
  ui.column(id, () => { para(title, w - 34, "group-title"); build(w - 34); }, { style: "settings-group", width: w, spacing: 9 });
}
function helpBody(w: number): void {
  const move = ["up", "down", "left", "right"].map(keyName).join("/");
  const cards: [string, string][] = [
    [T("Tap a Field Kit"), T("Generators (⚙️) produce new items onto free cells. Every tap counts as one action.")],
    [T("Merge identical pieces"), T("Drag one piece onto an identical piece (same kind, same tier) — or select one, then activate the other — to discover the next tier.")],
    [T("Deliver requests"), T("Tap a lit request to hand over a matching item, or drag the item onto it. Complete every request to finish.")],
    [T("Cobwebs"), T("Webbed pieces cannot move or be delivered. Merge a matching piece onto one to clear the web.")],
    [T("Crates"), T("Crates block cells permanently. Work around them.")],
    [T("Keyboard"), T("{move} move between cells · Enter/Space select & confirm · {cancel} cancel or pause · {undo} undo (practice) · {hint} hint · {camera} reset camera.", {
      move, cancel: keyName("cancel"), undo: keyName("undo"), hint: keyName("hint"), camera: keyName("camera"),
    })],
    [T("Gamepad"), T("D-pad or left stick moves focus, A confirms, B cancels, Start pauses.")],
  ];
  cards.forEach(([h, t], i) => group(`help-${i}`, h, w, (inner) => para(t.replace(/\s*\(⚙️\)/g, ""), inner)));
}
function profileBody(w: number): void {
  const s = save.stats;
  para(platform.signedIn() ? T("Playing as {name}", { name: platform.displayName() }) : T("Identity: {id} (local guest)", { id: guestName() }), w);
  para(T("Sign-in is handled by the host shell when hosted; guest practice works fully offline. Progress below is stored on this device."), w, "dim");
  group("profile-life", T("Lifetime"), w, (inner) => para(T("{sessions} sessions · {merges} merges · {webs} webs cleared · {stages}/{total} journey stages · {dailies} dailies", {
    sessions: s.sessions, merges: s.merges, webs: s.websCleared || 0, stages: Object.keys(save.journey.completed).length, total: JOURNEY_COUNT, dailies: Object.keys(save.dailies).length,
  }), inner));
  group("profile-ach", T("Achievements"), w, (inner) => {
    for (const a of ACHIEVEMENTS) {
      const got = !!save.achievements[a.id];
      ui.row(`pa-${a.id}`, () => { icon(got ? "🏅" : "⬜", 20); para(`${T(a.name)} — ${T(a.desc)}`, inner - 28); }, { spacing: 8, align: "center", width: inner });
    }
  });
  group("profile-side", T("Side requests"), w, (inner) => sideRequestList(inner, false));
}

let floorHeld = false;
function galleryBody(w: number): void {
  const exhibits = restoredExhibits();
  const picked = exhibits.find((item) => item.id === app.pickedExhibit);
  para(T("Pick an exhibit, then place it anywhere on the floor."), w, "dim");
  flow("gallery-exhibits", exhibits.map((item) => ({
    id: `gallery-pick-${item.id}`,
    text: itemName(item.chain, item.tier),
    style: [picked?.id === item.id ? "primary" : "ghost"],
    act: () => { app.pickedExhibit = item.id; },
  })), w);
  const floor = ui.id("gallery-floor").widget(T("Gallery floor"), {
    role: "region", arrows: true, disabled: !picked,
    size: { width: w, height: Math.min(250, w * 0.57) },
    draw: (rect, state) => {
      const P = ink(state.highContrast);
      const inset = 23 * state.scale;
      const width = rect.width - 2 * inset, height = rect.height - 2 * inset;
      draw.box(rect.x, rect.y, rect.width, rect.height, {
        background: P.panel2, radius: 10 * state.scale, border: { width: 2 * state.scale, color: P.line },
      });
      for (let i = 1; i < 5; i++) {
        draw.rect(rect.x + i * rect.width / 5, rect.y + 2, state.scale, rect.height - 4, P.line);
      }
      const byDepth = [...exhibits].sort((a, b) => a.y - b.y);
      for (const item of byDepth) {
        const x = rect.x + inset + item.x * width / 100;
        const y = rect.y + inset + item.y * height / 100;
        const r = (item.upgraded ? 20 : 17) * state.scale;
        draw.circle(x, y, r + 2 * state.scale, item.id === picked?.id ? state.colors.accent : P.line);
        draw.circle(x, y, r, P.panel2);
        drawIcon(itemIcon(item.chain, item.tier), x - r * 0.72, y - r * 0.72, r * 1.44);
      }
    },
  });
  const pressed = !!(floor.pointer && (floor.pointer.buttons & 1));
  if (picked && pressed && !floorHeld && floor.pointer?.inside) {
    const inset = 23 * pr().scale;
    moveExhibit(picked.id, (floor.pointer.x - inset) * 100 / (floor.width - 2 * inset),
      (floor.pointer.y - inset) * 100 / (floor.height - 2 * inset));
  }
  floorHeld = pressed;
  if (!picked) return;
  const keys = floor.keys ?? [];
  const left = keys.includes("ArrowLeft") || keys.includes("DpadLeft");
  const right = keys.includes("ArrowRight") || keys.includes("DpadRight");
  const up = keys.includes("ArrowUp") || keys.includes("DpadUp");
  const down = keys.includes("ArrowDown") || keys.includes("DpadDown");
  if (left || right || up || down) {
    moveExhibit(picked.id, picked.x + 5 * (Number(right) - Number(left)), picked.y + 5 * (Number(down) - Number(up)));
  }
  para(T("{name} at {x}% × {y}%", { name: itemName(picked.chain, picked.tier), x: picked.x, y: picked.y }), w, "dim");
}

function toggle(key: "leftHanded" | "domBoard" | "colorBlind" | "haptics" | "hintsEnabled", label: string): void {
  const cur = options[key];
  const next = ui.id(`set-${key}`).checkbox(T(label), cur);
  if (next !== cur) platform.setOption(key, next);
}
function settingsBody(w: number): void {
  group("set-runtime", T("Audio"), w, (inner) => {
    para(T("Volumes, mute, graphics quality, language, reduced motion, high contrast and text size are in the StarHermit Options."), inner, "dim");
    flow("set-runtime-btns", [
      { id: "btn-options", text: T("Open Options"), style: ["ghost"], act: () => openMenu() },
      { id: "btn-language", text: strings.t("localization.language"), style: ["ghost"], act: __l10nOptions },
    ], inner);
  });
  group("set-controls", T("Controls"), w, (inner) => {
    toggle("leftHanded", N("Left-handed layout"));
    toggle("domBoard", N("Use 2D board (accessible fallback)"));
    const tilts = [N("Default"), N("Top-down")];
    const cur = options.cameraTilt === "top" ? 1 : 0;
    ui.row("tilt-row", () => {
      para(T("Camera"), Math.max(80, inner * 0.35));
      ui.spacer();
      const next = ui.style(__l10nStyle({ width: Math.min(200, inner * 0.6) })).id("set-camera").select(T("Camera tilt"), cur, tilts.map((t) => T(t)));
      if (next !== cur) platform.setOption("cameraTilt", next === 1 ? "top" : "default");
    }, { width: inner, align: "center", spacing: 10 });
    flow("rebind-btns", [{ id: "btn-rebind", text: T("Change keys and buttons"), style: ["ghost"], act: () => requestRebind() }], inner);
  });
  group("set-a11y", T("Accessibility"), w, (inner) => {
    toggle("colorBlind", N("Color-vision-safe palette"));
    toggle("haptics", N("Haptics"));
    toggle("hintsEnabled", N("Hints enabled"));
    flow("lesson-btns", [{ id: "btn-replay-lessons", text: T("Replay tutorials (reset lesson progress)"), style: ["ghost"], act: replayTutorials }], inner);
  });
  group("set-data", T("Data"), w, (inner) => flow("data-btns", [{ id: "btn-erase", text: T("Erase local progress"), style: ["ghost"], act: () => openModal("erase") }], inner));
}

// ------------------------------------------------------------------ toasts
/** ui.toast's stack, past its 16 px margin: above the thumb tray in a round without rails. */
export function toastOffset(): number {
  if (app.screen !== "play" || layoutNow().wide) return 0;
  return Math.max(0, (lastHeight.get("tray") ?? 64) + 8 - 16);
}

export function drawScreens(): void {
  if (!(app.modal === "help")) { drawScreensImmediate(); return; }
  const actions = ["up","down","left","right","select","cancel","pause","undo","hint","camera"];
  const version = JSON.stringify([(app as any).settings ?? (app as any).options ?? {}, (platform as any).options ?? {}, actions.map((action) => bindings(action))]);
  ui.retain!("help-screen", version, drawScreensImmediate);
}
