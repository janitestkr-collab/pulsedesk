import { useEffect, useRef, useState } from "react";
import {
  attachAffordability, type ChannelSnapshot, type ExpertProfile, type SessionRecord,
} from "@pulsedesk/shared";
import { ApiError, pulseApi, type RailPreference, type SessionEnvelope } from "./lib/api";
import { friendlyError, requestedExpert } from "./lib/format";
import { TopBar, type StudioStep } from "./components/TopBar";
import { DiscoveryScreen } from "./components/DiscoveryScreen";
import { HoldLobbyScreen } from "./components/HoldLobbyScreen";
import { LiveRoomScreen } from "./components/LiveRoomScreen";
import { ReceiptScreen } from "./components/ReceiptScreen";
import { FiberProofDrawer } from "./components/FiberProofDrawer";

const localPath = "live_bridge";
const key = (rail: RailPreference) => "pulsedesk.open." + rail;
function remember(rail: RailPreference, id?: string) {
  try {
    if (id) sessionStorage.setItem(key(rail), id);
    else sessionStorage.removeItem(key(rail));
  } catch { /* Private browsing may disable storage. The current tab still works. */ }
}
function prior(rail: RailPreference) {
  try { return sessionStorage.getItem(key(rail)); } catch { return null; }
}

export function App() {
  const [rail, setRail] = useState<RailPreference>("sandbox");
  const [experts, setExperts] = useState<ExpertProfile[]>([]);
  const [channel, setChannel] = useState<ChannelSnapshot>();
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [expertId, setExpertId] = useState(requestedExpert);
  const [busy, setBusy] = useState<string | null>("loading");
  const [roomDirty, setRoomDirty] = useState(false);
  const [notice, setNotice] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [gone, setGone] = useState(false);
  const [holdDeadline, setHoldDeadline] = useState(0);
  const [inspect, setInspect] = useState(false);
  const serial = useRef(0);
  const locked = useRef(false);
  const main = useRef<HTMLElement>(null);
  const active = session?.state === "ACTIVE";
  const held = session?.state === "HOLD_LOCKED";
  const local = rail === localPath;

  function apply(next: SessionRecord, target: RailPreference = rail, serviceTime = Date.now()) {
    if (next.state === "HOLD_LOCKED") {
      // HTTP Date has second precision. Never grant more than the offered hold window.
      const remaining = Date.parse(next.holdExpiresAt || "") - serviceTime;
      setHoldDeadline(performance.now() + Math.min(remaining, next.expert.holdWindowSeconds * 1000));
    }
    setSession(next);
    setChannel(next.channel);
    setUncertain(false);
    setGone(false);
    if (next.state !== "ACTIVE") setRoomDirty(false);
    remember(target, ["ACTIVE", "HOLD_LOCKED", "SETTLED"].includes(next.state) ? next.id : undefined);
  }

  async function connect(target: RailPreference, reset = false) {
    if (active || held || locked.current) return;
    const seq = ++serial.current;
    setBusy("loading");
    setNotice("");
    try {
      if (target === localPath) await pulseApi.probeLocalBridge();
      if (reset && target === "sandbox") await pulseApi.resetSandbox();
      const data = await pulseApi.getExperts(target);
      if (!data.experts?.length || !data.channel) throw new Error("No directory");
      const id = prior(target);
      let restored: SessionEnvelope | undefined;
      if (id) {
        try { restored = await pulseApi.getSession(target, id); }
        catch (error) {
          if (!(error instanceof ApiError && error.status === 404)) throw error;
          remember(target);
        }
      }
      if (seq !== serial.current) return;
      setExperts(data.experts);
      setRail(target);
      setChannel(data.channel);
      setSession(null);
      setUncertain(false);
      setGone(false);
      if (restored) {
        apply(restored.session, target, restored.serviceTime);
        if (restored.session.state === "ACTIVE") {
          setUncertain(true);
          setNotice("Your session is open. Refresh session to confirm the latest total before continuing or ending.");
        }
      } else if (id) {
        setNotice("The previous room expired. Its session data is no longer available.");
      }
      const url = new URL(location.href);
      if (target === localPath) url.searchParams.set("rail", "live");
      else url.searchParams.delete("rail");
      if (url.href !== location.href) history.replaceState(null, "", url);
      setInspect(false);
    } catch {
      if (seq !== serial.current) return;
      if (target === localPath && !experts.length) {
        await connect("sandbox");
        if (seq + 1 === serial.current) setNotice("The local service is unavailable. You’re in the sandbox.");
      } else {
        setNotice(target === localPath ? "The local service is unavailable. Check the bridge and both nodes."
          : "The directory couldn’t load. Check your connection and retry.");
      }
    } finally { if (seq === serial.current) setBusy(null); }
  }

  useEffect(() => {
    const route = () => setExpertId(requestedExpert());
    window.addEventListener("popstate", route);
    void connect(new URLSearchParams(location.search).get("rail") === "live" ? localPath : "sandbox");
    return () => {
      ++serial.current;
      window.removeEventListener("popstate", route);
    };
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [session?.state, expertId]);

  function home() {
    if (locked.current || ((active || held) && !gone)) return;
    remember(rail);
    setSession(null);
    setNotice("");
    setGone(false);
    setUncertain(false);
    setRoomDirty(false);
    if (requestedExpert() !== null) {
      const url = new URL(location.href);
      url.searchParams.delete("expert");
      history.pushState(null, "", url);
      setExpertId(null);
    }
  }

  // Serialize money actions. After a lost reply, read the room before sending anything else.
  async function change(action: string, work: () => Promise<SessionEnvelope>) {
    if (locked.current || (uncertain && action !== "refresh")) return false;
    locked.current = true;
    setBusy(action);
    setNotice("");
    if (session && action === "hold") remember(rail, session.id);
    try {
      const { session: next, serviceTime } = await work();
      if (!next || !next.channel) throw new Error("Missing session");
      apply(next, rail, serviceTime);
      return true;
    } catch (error) {
      if (session) {
        setUncertain(true);
        if (error instanceof ApiError && error.status === 404) {
          setGone(true);
          remember(rail);
        }
      }
      setNotice(friendlyError(error));
      return false;
    } finally {
      locked.current = false;
      setBusy(null);
    }
  }

  async function edit(field: "chat" | "scratchpad", work: () => Promise<SessionEnvelope>) {
    try {
      const { session: next } = await work();
      setSession(prev => prev?.id === next.id && prev.state === "ACTIVE"
        ? { ...prev, [field]: next[field] } : prev);
      return true;
    } catch {
      setNotice(field === "chat" ? "Your message wasn’t sent. Try again." : "Notes weren’t saved. Your edits are still here.");
      return false;
    }
  }

  const blocked = uncertain || inspect;
  const expertList = channel ? attachAffordability(experts, channel) : [];
  const step: StudioStep = !session
    ? "discover"
    : session.state === "IDLE" || held
      ? "review"
      : active
        ? "room"
        : "receipt";

  return <>
    <TopBar
      local={local}
      available={channel?.localBalanceUsd}
      step={step}
      active={active}
      endDisabled={!!busy || roomDirty || uncertain}
      endTitle={uncertain ? "Refresh session to confirm the latest state before ending" : undefined}
      ending={busy === "end"}
      onEnd={session ? () => void change("end", () => pulseApi.endSession(rail, session.id, { endedBy: "learner" })) : undefined}
      ready={!!channel && !busy}
      onInspect={() => setInspect(true)}
    />
    <main ref={main} tabIndex={-1}>
      <p className="mode">{local ? "Local test network" : "Sandbox"} · Sample experts and replies. No real money.</p>
      {notice && !inspect && <div className="notice" role="alert">
        <span>{notice}</span>
        <div className="notice-actions">
          {gone ? <button className="secondary" onClick={home}>Back to experts</button>
            : uncertain && session ? <button className="secondary" disabled={!!busy}
              onClick={() => change("refresh", () => pulseApi.getSession(rail, session.id))}>Refresh session</button>
            : channel && <button className="plain" onClick={() => setNotice("")}>Dismiss</button>}
        </div>
      </div>}
      {!channel ? busy ? <p className="loading-status" role="status">Finding experts…</p> :
        <button className="secondary" onClick={() => connect(rail)}>Retry</button> :
        !session ? <DiscoveryScreen experts={expertList} expertId={expertId} busy={!!busy}
          onAll={home}
          onReview={expert => change("review", () => pulseApi.createSession(rail, { expertId: expert.id, demoSpeed: "real_30s" }))} />
        : session.state === "IDLE" || held ? <HoldLobbyScreen session={session} deadline={holdDeadline} busy={uncertain ? "unconfirmed" : busy}
          onBack={home} onHold={limit => change("hold", () => pulseApi.lockHold(rail, session.id, limit))}
          onCancel={() => change("cancel", () => pulseApi.cancelHold(rail, session.id))}
          onStart={() => change("start", () => pulseApi.joinStart(rail, session.id))} />
        : active ? <LiveRoomScreen session={session} busy={busy} blocked={blocked}
          onDirtyChange={setRoomDirty}
          onTick={() => change("tick", () => pulseApi.tickSlice(rail, session.id, session.slices.length + 1))}
          onPause={pause => change("pause", () => pulseApi.heartbeat(rail, session.id, {
            role: "learner", disconnect: pause, reconnect: !pause,
          }))}
          onSpeed={speed => change("speed", () => pulseApi.setSpeed(rail, session.id, speed))}
          onChat={(sender, text) => edit("chat", () => pulseApi.postChat(rail, session.id, { sender, text }))}
          onSave={content => edit("scratchpad", () => pulseApi.updateScratchpad(rail, session.id, content))} />
        : <ReceiptScreen session={session} rail={rail} onHome={home} />}
    </main>
    {inspect && channel && <FiberProofDrawer rail={rail} experts={experts} channel={channel}
      session={session} selectedId={session?.expertId || expertId} disabled={!!busy || active || held || uncertain}
      message={notice} onSwitch={next => connect(next)} onReset={() => connect("sandbox", true)}
      onClose={() => setInspect(false)} />}
  </>;
}
