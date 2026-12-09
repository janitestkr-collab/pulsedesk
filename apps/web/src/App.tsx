import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import type {
  ChannelSnapshot,
  DemoSpeed,
  ExpertWithAffordability,
  FiberRpcAuditEvent,
  RuntimeMode,
  SessionRecord,
  StatusResponse,
} from "@pulsedesk/shared";
import { DiscoveryScreen } from "./components/DiscoveryScreen";
import { FiberProofDrawer } from "./components/FiberProofDrawer";
import { HoldLobbyScreen } from "./components/HoldLobbyScreen";
import { LiveRoomScreen } from "./components/LiveRoomScreen";
import { ReceiptScreen } from "./components/ReceiptScreen";
import { TopBar } from "./components/TopBar";
import { ApiError, LOCAL_BRIDGE_BASE_URL, pulseApi, type RailPreference } from "./lib/api";

interface NoticeBanner {
  kind: "warning" | "error";
  message: string;
  commandHint?: string;
}

export function App() {
  const [rail, setRail] = useState<RailPreference>("sandbox");
  const [connectingBridge, setConnectingBridge] = useState(false);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [channel, setChannel] = useState<ChannelSnapshot | null>(null);
  const [experts, setExperts] = useState<ExpertWithAffordability[]>([]);
  const [auditEvents, setAuditEvents] = useState<FiberRpcAuditEvent[]>([]);
  const [loadingExperts, setLoadingExperts] = useState(true);

  const [session, setSession] = useState<SessionRecord | null>(null);
  const [bookingExpertId, setBookingExpertId] = useState<string | null>(null);
  const [focusedExpertId, setFocusedExpertId] = useState<string | null>(() => {
    const raw = new URLSearchParams(window.location.search).get("expert")?.trim() ?? "";
    return raw.length > 0 && raw.length <= 64 ? raw : null;
  });
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [notice, setNotice] = useState<NoticeBanner | null>(null);
  const syncSeqRef = useRef(0);

  const activeMode: RuntimeMode = status?.mode ?? "sandbox_verified_proof";

  const refreshRailData = useCallback(async (targetRail: RailPreference) => {
    const seq = ++syncSeqRef.current;
    const [nextStatus, nextExperts, nextAudit] = await Promise.all([
      pulseApi.getStatus(targetRail),
      pulseApi.getExperts(targetRail),
      pulseApi.getAuditLog(targetRail, 80),
    ]);
    if (seq !== syncSeqRef.current) return;
    setStatus(nextStatus);
    setChannel(nextExperts.channel);
    setExperts(nextExperts.experts);
    setAuditEvents(nextAudit.events);
  }, []);

  // Initial load from same-origin Worker/Sandbox API (or live bridge if ?rail=live)
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const wantsLive = params.get("rail") === "live";

    const boot = async () => {
      setLoadingExperts(true);
      try {
        if (wantsLive) {
          try {
            await pulseApi.probeLocalBridge();
            if (!cancelled) {
              setRail("live_bridge");
              await refreshRailData("live_bridge");
              return;
            }
          } catch {
            if (!cancelled) {
              setNotice({
                kind: "warning",
                message:
                  "Local Fiber Bridge (:3001) was not detected. Running in Interactive Sandbox with verified Pudge Testnet proof.",
                commandHint: "npm run demo:nodes:start && npm run start:bridge",
              });
            }
          }
        }
        await refreshRailData("sandbox");
      } catch (err) {
        if (!cancelled) {
          setNotice({
            kind: "error",
            message: err instanceof Error ? err.message : "Failed to initialize PulseDesk API.",
          });
        }
      } finally {
        if (!cancelled) {
          setLoadingExperts(false);
        }
      }
    };

    void boot();
    return () => {
      cancelled = true;
    };
  }, [refreshRailData]);

  // Live SSE subscription when connected to Local Fiber Bridge (:3001)
  useEffect(() => {
    if (rail !== "live_bridge") return;

    const es = new EventSource(`${LOCAL_BRIDGE_BASE_URL}/api/events`);

    es.addEventListener("snapshot", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent<string>).data) as {
          status?: StatusResponse;
          auditLog?: FiberRpcAuditEvent[];
        };
        if (data.status) {
          setStatus(data.status);
          setChannel(data.status.channel);
        }
        if (Array.isArray(data.auditLog)) {
          setAuditEvents(data.auditLog);
        }
      } catch {
        // Ignore malformed SSE payload
      }
    });

    es.addEventListener("audit", (event) => {
      try {
        const evt = JSON.parse((event as MessageEvent<string>).data) as FiberRpcAuditEvent;
        setAuditEvents((prev) => [...prev.slice(-99), evt]);
      } catch {
        // Ignore
      }
    });

    es.addEventListener("channel", (event) => {
      try {
        const nextChannel = JSON.parse((event as MessageEvent<string>).data) as ChannelSnapshot;
        setChannel(nextChannel);
      } catch {
        // Ignore
      }
    });

    return () => {
      es.close();
    };
  }, [rail]);

  const handleSelectRail = async (nextRail: RailPreference) => {
    if (nextRail === rail) return;
    setNotice(null);

    if (nextRail === "live_bridge") {
      setConnectingBridge(true);
      try {
        await pulseApi.probeLocalBridge();
        setRail("live_bridge");
        setSession(null);
        await refreshRailData("live_bridge");
      } catch {
        setRail("sandbox");
        setNotice({
          kind: "warning",
          message:
            "Local Fiber Bridge (:3001) is not running on this machine. Staying in Interactive Sandbox · Verified Pudge Proof.",
          commandHint: "npm run demo:nodes:start && npm run start:bridge",
        });
      } finally {
        setConnectingBridge(false);
      }
      return;
    }

    setRail("sandbox");
    setSession(null);
    setLoadingExperts(true);
    try {
      await refreshRailData("sandbox");
    } finally {
      setLoadingExperts(false);
    }
  };

  const syncAuditAfterMutation = useCallback(
    async (newEvents?: FiberRpcAuditEvent[]) => {
      const seq = ++syncSeqRef.current;
      if (newEvents && newEvents.length > 0) {
        setAuditEvents((prev) => {
          const seen = new Set(prev.map((e) => e.id));
          const merged = [...prev];
          for (const evt of newEvents) {
            if (!seen.has(evt.id)) merged.push(evt);
          }
          return merged.slice(-100);
        });
      }
      try {
        const [nextAudit, nextExperts] = await Promise.all([
          pulseApi.getAuditLog(rail, 80),
          pulseApi.getExperts(rail),
        ]);
        if (seq !== syncSeqRef.current) return;
        setAuditEvents(nextAudit.events);
        setExperts(nextExperts.experts);
        setChannel(nextExperts.channel);
      } catch {
        // Non-fatal background sync
      }
    },
    [rail],
  );

  const reportError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError) {
      setNotice({ kind: "error", message: err.message });
    } else if (err instanceof Error) {
      setNotice({ kind: "error", message: err.message });
    } else {
      setNotice({ kind: "error", message: fallback });
    }
  };

  const handleReserveExpert = async (expert: ExpertWithAffordability) => {
    setNotice(null);
    setBookingExpertId(expert.id);
    try {
      const res = await pulseApi.createSession(rail, {
        expertId: expert.id,
        demoSpeed: "real_30s",
      });
      syncSeqRef.current += 1;
      setSession(res.session);
      setChannel(res.session.channel);
      setBookingExpertId(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      reportError(err, "Unable to reserve live desk.");
    } finally {
      setBookingExpertId(null);
    }
  };

  const handleLockHold = async () => {
    if (!session) return;
    setNotice(null);
    setBusyAction("lock");
    try {
      const res = await pulseApi.lockHold(rail, session.id);
      setSession(res.session);
      setChannel(res.channel);
      setBusyAction(null);
      void syncAuditAfterMutation(res.auditEvents).catch(() => {});
    } catch (err) {
      reportError(err, "Failed to lock protected deposit.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelHold = async () => {
    if (!session) return;
    setNotice(null);
    setBusyAction("cancel");
    try {
      const res = await pulseApi.cancelHold(rail, session.id, "No-show or bad fit");
      setSession(res.session);
      setChannel(res.channel);
      setBusyAction(null);
      void syncAuditAfterMutation(res.auditEvents).catch(() => {});
    } catch (err) {
      reportError(err, "Failed to cancel protected deposit.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinStart = async () => {
    if (!session) return;
    setNotice(null);
    setBusyAction("join");
    try {
      const res = await pulseApi.joinStart(rail, session.id);
      setSession(res.session);
      setChannel(res.channel);
      setBusyAction(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
      void syncAuditAfterMutation(res.auditEvents).catch(() => {});
    } catch (err) {
      reportError(err, "Failed to start live session.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleTickSlice = async () => {
    if (!session || session.state !== "ACTIVE") return;
    setBusyAction("tick");
    try {
      const res = await pulseApi.tickSlice(rail, session.id);
      setSession(res.session);
      setChannel(res.channel);
      setBusyAction(null);
      void syncAuditAfterMutation(res.auditEvents).catch(() => {});
    } catch (err) {
      reportError(err, "Unable to settle billing slice.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleChangeSpeed = async (demoSpeed: DemoSpeed) => {
    if (!session) return;
    setBusyAction("speed");
    try {
      const res = await pulseApi.setSpeed(rail, session.id, demoSpeed);
      setSession(res.session);
      setBusyAction(null);
    } catch (err) {
      reportError(err, "Failed to change billing pace.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleDisconnect = async (disconnect: boolean) => {
    if (!session) return;
    setNotice(null);
    setBusyAction("heartbeat");
    try {
      const res = await pulseApi.heartbeat(rail, session.id, {
        role: "learner",
        disconnect,
        reconnect: !disconnect,
        reason: disconnect
          ? "Connection drop simulated — Auto-Disconnect Protection halted billing"
          : undefined,
      });
      setSession(res.session);
      setBusyAction(null);
      void syncAuditAfterMutation().catch(() => {});
    } catch (err) {
      reportError(err, "Failed to update connection heartbeat.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendChat = async (sender: "learner" | "expert", text: string) => {
    if (!session) return;
    try {
      const res = await pulseApi.postChat(rail, session.id, { sender, text });
      setSession(res.session);
    } catch (err) {
      reportError(err, "Failed to send chat message.");
    }
  };

  const handleSaveScratchpad = async (content: string) => {
    if (!session) return;
    try {
      const res = await pulseApi.updateScratchpad(rail, session.id, content);
      setSession(res.session);
    } catch {
      // Quiet retry on next edit
    }
  };

  const handleEndSession = async () => {
    if (!session) return;
    setNotice(null);
    setBusyAction("end");
    try {
      const res = await pulseApi.endSession(rail, session.id, { endedBy: "learner" });
      setSession(res.session);
      setChannel(res.channel);
      setBusyAction(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
      void syncAuditAfterMutation().catch(() => {});
    } catch (err) {
      reportError(err, "Failed to end session cleanly.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetSandbox = async () => {
    setNotice(null);
    setBusyAction("reset");
    try {
      await pulseApi.resetSandbox();
      setSession(null);
      await refreshRailData("sandbox");
    } catch (err) {
      reportError(err, "Failed to reset sandbox budget.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleGoHome = () => {
    setSession(null);
    setNotice(null);
    void refreshRailData(rail);
  };

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <TopBar
        rail={rail}
        activeMode={activeMode}
        connectingBridge={connectingBridge}
        channel={channel}
        onSelectRail={handleSelectRail}
        onGoHome={handleGoHome}
      />

      {notice && (
        <div className="inline-notice" role="status" aria-live="polite">
          <div className={`inline-notice-box ${notice.kind === "error" ? "is-error" : ""}`}>
            <div className="inline-notice-text">
              <AlertTriangle size={17} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>
                {notice.message}{" "}
                {notice.commandHint && (
                  <code className="inline-notice-code">{notice.commandHint}</code>
                )}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
            >
              <X size={14} aria-hidden="true" />
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main id="main-content" className="app-main">
        {!session && (
          <DiscoveryScreen
            experts={experts}
            loading={loadingExperts}
            bookingExpertId={bookingExpertId}
            focusedExpertId={focusedExpertId}
            onClearFocusedExpert={() => {
              setFocusedExpertId(null);
              const url = new URL(window.location.href);
              url.searchParams.delete("expert");
              window.history.replaceState({}, "", url.pathname + url.search + url.hash);
            }}
            onReserveExpert={handleReserveExpert}
          />
        )}

        {session &&
          (session.state === "IDLE" ||
            session.state === "HOLD_LOCKED" ||
            session.state === "CANCELLED_REFUNDED") && (
            <HoldLobbyScreen
              session={session}
              busyAction={busyAction}
              onLockHold={handleLockHold}
              onCancelHold={handleCancelHold}
              onJoinStart={handleJoinStart}
              onBackToDesk={handleGoHome}
              onOpenInspector={() => setInspectorOpen(true)}
            />
          )}

        {session && session.state === "ACTIVE" && (
          <LiveRoomScreen
            session={session}
            busyAction={busyAction}
            onTickSlice={handleTickSlice}
            onChangeSpeed={handleChangeSpeed}
            onToggleDisconnect={handleToggleDisconnect}
            onSendChat={handleSendChat}
            onSaveScratchpad={handleSaveScratchpad}
            onEndSession={handleEndSession}
          />
        )}

        {session && session.state === "SETTLED" && (
          <ReceiptScreen
            session={session}
            rail={rail}
            activeMode={activeMode}
            busyAction={busyAction}
            onBookAnother={handleGoHome}
            onResetSandbox={handleResetSandbox}
          />
        )}
      </main>

      <FiberProofDrawer
        open={inspectorOpen}
        rail={rail}
        status={status}
        channel={channel}
        auditEvents={auditEvents}
        onOpen={() => setInspectorOpen(true)}
        onClose={() => setInspectorOpen(false)}
      />
    </div>
  );
}

export default App;
