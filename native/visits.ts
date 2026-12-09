// Gameplay state comes from the private, authenticated game socket. Local UI
// state (selection, whose tray is shown, join code) never changes a tray.
import { connectGame, player, rooms, sessions, type GameSocket, type Room, type RoomSocket, type Session } from "starhermit:platform";
import type { JsonValue } from "starhermit:engine";
import type { Item } from "./main.ts";

export interface VisitTray { name: string; cols: number; rows: number; cells: (Item | null)[] }
interface VisitView {
  type: "visit-view"; revision: number; ended: boolean; ids: string[];
  trays: VisitTray[]; gifts: ({ chain: string; tier: number } | null)[];
}
export const visit = {
  room: null as Room | null, sessions: [] as Session[], sessionId: null as string | null,
  view: null as VisitView | null, code: "", busy: false, pending: false, error: "",
  selected: -1, viewingPeer: true,
};
let lobby: RoomSocket | null = null;
let match: GameSocket | null = null;
let pendingTimeout: ReturnType<typeof setTimeout> | null = null;
let generation = 0;

export function myVisitSeat(): number {
  const id = player()?.userId;
  return id && visit.view ? visit.view.ids.indexOf(id) : -1;
}

function clearPending(): void {
  if (pendingTimeout !== null) clearTimeout(pendingTimeout);
  pendingTimeout = null;
  visit.pending = false;
}
function closeMatch(): void {
  const current = match;
  match = null;
  current?.close();
  clearPending();
}
export function closeVisits(): void {
  generation++;
  closeMatch();
  const current = lobby;
  lobby = null;
  current?.close();
  Object.assign(visit, { sessions: [], room: null, sessionId: null, view: null, code: "", busy: false, error: "", selected: -1, viewingPeer: true });
}

async function loadSessions(token: number): Promise<void> {
  const list = await sessions.list();
  if (token === generation) visit.sessions = list.filter((row) => row.status === "active" && row.players.length === 2);
}

export function enterVisits(sessionId?: string): void {
  closeVisits();
  if (!player()) return;
  const token = generation;
  if (sessionId) {
    openVisit(sessionId);
    return;
  }
  void Promise.allSettled([
    loadSessions(token),
    rooms.mine().then((room) => {
      if (token !== generation || visit.busy || !room || room.gameSessionId || visit.room || visit.sessionId) return;
      const metadata = room.metadata;
      if (metadata && typeof metadata === "object" && !Array.isArray(metadata) && metadata.discoveryVisit === true) watchRoom(room);
    }),
  ]).then((results) => {
    if (token === generation && results.every((result) => result.status === "rejected")) visit.error = "unavailable";
  });
}

function watchRoom(room: Room): void {
  visit.room = room;
  if (room.gameSessionId) { openVisit(room.gameSessionId); return; }
  lobby?.close();
  const socket = rooms.connect(room.id);
  lobby = socket;
  socket.on("roster", (next) => {
    if (lobby !== socket) return;
    visit.room = next;
    if (next.gameSessionId) openVisit(next.gameSessionId);
  });
  socket.on("stopped", () => {
    if (lobby !== socket) return;
    lobby = null;
    if (!visit.sessionId) { visit.room = null; visit.error = "unavailable"; }
  });
}

async function lobbyAction(action: (token: number) => Promise<void>): Promise<void> {
  if (!player() || visit.busy) return;
  visit.busy = true;
  visit.error = "";
  const token = generation;
  try { await action(token); }
  catch { if (token === generation) visit.error = "unavailable"; }
  finally { if (token === generation) visit.busy = false; }
}

export function createVisit(): void {
  void lobbyAction(async (token) => {
    const room = await rooms.create({ teamCount: 1, seatsPerTeam: 2, isVisible: false, joinInProgress: false,
      backfillAiPlayers: false, metadata: { discoveryVisit: true } });
    if (token !== generation) return;
    watchRoom(room);
    const opened = await rooms.open(room.id);
    if (token === generation) visit.room = opened;
  });
}
export function joinVisit(): void {
  const code = visit.code.trim();
  if (!code) return;
  void lobbyAction(async (token) => {
    const room = await rooms.joinByCode(code);
    if (token === generation) watchRoom(room);
  });
}
export function startVisit(): void {
  const room = visit.room;
  if (!room || room.hostUserId !== player()?.userId || room.participants.length !== 2) return;
  void lobbyAction(async (token) => {
    const result = await rooms.start(room.id);
    if (token === generation && !visit.sessionId) watchRoom(result);
  });
}
export function leaveVisitRoom(): void {
  const room = visit.room;
  if (!room) return;
  void lobbyAction(async (token) => {
    await rooms.leave(room.id);
    if (token === generation) enterVisits();
  });
}

export function openVisit(sessionId: string): void {
  closeMatch();
  const current = lobby;
  lobby = null;
  current?.close();
  visit.room = null;
  visit.sessionId = sessionId;
  visit.view = null;
  visit.selected = -1;
  visit.viewingPeer = true;
  visit.error = "";
  try {
    const socket = connectGame(sessionId);
    match = socket;
    const sync = (): void => { socket.sendCommand({ type: "visit-sync" }); };
    socket.on("open", sync);
    socket.on("resumed", sync);
    socket.on("game", (data) => {
      if (match !== socket || !data || typeof data !== "object" || Array.isArray(data) || data.type !== "visit-view") return;
      const previous = visit.view;
      const received = data as unknown as VisitView;
      if (previous && received.revision < previous.revision) return;
      visit.view = received;
      const me = myVisitSeat();
      if (me >= 0 && previous && !previous.gifts[me] && received.gifts[me]) {
        visit.viewingPeer = true;
        visit.selected = -1;
      }
      if (me >= 0 && visit.selected >= 0 && !received.trays[me]?.cells[visit.selected]) visit.selected = -1;
      clearPending();
    });
    socket.on("error", (error) => {
      if (match !== socket) return;
      clearPending();
      visit.error = error;
      if (error.includes("visit-changed")) sync();
    });
    socket.on("stopped", () => {
      if (match !== socket) return;
      clearPending();
      if (!visit.view?.ended) visit.error = "unavailable";
    });
  } catch {
    visit.error = "unavailable";
  }
}

function send(type: string, fields: Record<string, JsonValue> = {}): boolean {
  const view = visit.view;
  if (!match || !view || view.ended || visit.pending) return false;
  visit.error = "";
  if (!match.sendCommand({ type, revision: view.revision, ...fields })) { visit.error = "unavailable"; return false; }
  visit.pending = true;
  pendingTimeout = setTimeout(() => {
    clearPending();
    visit.error = "unavailable";
    match?.sendCommand({ type: "visit-sync" });
  }, 4000);
  return true;
}

export function visitCell(cell: number): void {
  const tray = visit.view?.trays[myVisitSeat()];
  if (!tray || visit.viewingPeer || visit.pending) return;
  const item = tray.cells[cell];
  if (item?.kind === "generator") { if (send("visit-craft", { command: { type: "tap", cell } })) visit.selected = -1; return; }
  const from = visit.selected;
  if (from < 0 || cell === from) { visit.selected = cell !== from && item?.kind === "piece" ? cell : -1; return; }
  const source = tray.cells[from];
  if (!item || (item.kind === "piece" && source?.chain === item.chain && source.tier === item.tier)) {
    if (send("visit-craft", { command: { type: item ? "merge" : "move", from, to: cell } })) visit.selected = -1;
  } else visit.selected = item.kind === "piece" ? cell : -1;
}
export function giveVisitItem(): void {
  if (!visit.viewingPeer && visit.selected >= 0 && send("visit-gift", { cell: visit.selected })) visit.selected = -1;
}
export function endVisit(): void { send("visit-end"); }
