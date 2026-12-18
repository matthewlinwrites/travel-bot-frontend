import { useMemo, useState, useEffect, useCallback, useRef, type ReactNode } from "react";
import { Chat } from "./components/Chat";
import { Sidebar } from "./components/Sidebar";
import { MapPanel } from "./components/MapPanel";
import { DocumentButtons } from "./components/DocumentButtons";
import { RightPanel } from "./components/RightPanel";
import { LinkFileButton } from "./components/LinkFileButton";
import { useThreadDocuments } from "./hooks/useThreadDocuments";
import type { DocsError } from "./api/documents";
import { linkView, type DocKind, type LinkedFile, type PanelView, type TripDocument } from "./types/documents";
import { LoginPage } from "./components/LoginPage";
import { RegisterPage } from "./components/RegisterPage";
import { SettingsPage } from "./components/SettingsPage";
import { CalendarPage } from "./components/CalendarPage";
import { PassportPage } from "./components/PassportPage";
import { PassportProvider } from "./contexts/PassportProvider";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import type { Place, Thread } from "./types/chat";
import {
  fetchThreads,
  createThread,
  deleteThread,
  updateThreadTitle,
} from "./api/threads";

type View = "login" | "register" | "chat" | "settings" | "calendar" | "passport";

function AppContent() {
  const { user, isAuthLoading, logout, refreshUser } = useAuth();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<number | null>(null);
  const [currentView, setCurrentView] = useState<View>("login");
  const [places, setPlaces] = useState<Place[]>([]);
  const clearLocationsRef = useRef<() => void>(() => {});
  const docs = useThreadDocuments(activeThreadId);
  const {
    upsert: upsertDocument,
    generate: generateDocument,
    unlink: unlinkDocument,
    link: linkExistingFile,
    unlinkLinked,
  } = docs;
  // The right panel's tab, per thread: a newly opened thread starts on the map.
  const [panel, setPanel] = useState<{ threadId: number | null; view: PanelView }>({ threadId: null, view: "map" });
  const panelView: PanelView = panel.threadId === activeThreadId ? panel.view : "map";
  const showPanel = useCallback(
    (view: PanelView) => setPanel({ threadId: activeThreadId, view }),
    [activeThreadId]
  );
  const handleGenerate = useCallback(
    async (kind: DocKind) => {
      showPanel(kind);
      if (!(await generateDocument(kind))) showPanel("map");
    },
    [showPanel, generateDocument]
  );
  const handleUnlink = useCallback(
    async (kind: DocKind) => {
      if (await unlinkDocument(kind)) showPanel("map");
    },
    [unlinkDocument, showPanel]
  );
  // The first linked file of each kind is the chat's source of truth for it.
  const linkedByKind = useMemo(() => {
    const out: Partial<Record<DocKind, LinkedFile>> = {};
    for (const l of docs.links) out[l.kind] ??= l;
    return out;
  }, [docs.links]);
  const handleLink = useCallback(
    async (url: string, title: string): Promise<boolean> => {
      let link;
      try {
        link = await linkExistingFile(url, title);
      } catch (e) {
        // One Doc and one Sheet per chat: replacing needs the user's OK.
        if ((e as DocsError).code !== "replace_needed") throw e;
        if (!window.confirm((e as Error).message)) return false;
        link = await linkExistingFile(url, title, true);
      }
      showPanel(linkView(link.id));
      return true;
    },
    [linkExistingFile, showPanel]
  );
  const handleUnlinkLinked = useCallback(
    async (linkId: number) => {
      if (await unlinkLinked(linkId)) showPanel("map");
    },
    [unlinkLinked, showPanel]
  );
  const handleChatDocument = useCallback(
    (doc: TripDocument) => {
      upsertDocument(doc);
      showPanel(doc.kind);
    },
    [upsertDocument, showPanel]
  );

  const loadThreads = useCallback(async () => {
    try {
      const data = await fetchThreads();
      setThreads(data);
      // Auto-select the first thread if none is active
      setActiveThreadId((current) => {
        if (current !== null) return current;
        return data.length > 0 ? data[0].id : null;
      });
    } catch (err) {
      console.error("Failed to load threads:", err);
    }
  }, []);

  // Handle Google OAuth callback redirect
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("google") === "connected") {
      setCurrentView("settings");
      refreshUser();
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [refreshUser]);

  // Check for reminders the backend posted: every minute, and on returning to the tab
  useEffect(() => {
    if (!user) return;
    const refresh = () => {
      if (document.visibilityState === "visible") loadThreads();
    };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user, loadThreads]);

  // Load threads when user logs in
  useEffect(() => {
    if (user) {
      if (currentView === "login" || currentView === "register") {
        setCurrentView("chat");
      }
      loadThreads();
    } else {
      setThreads([]);
      setActiveThreadId(null);
      setCurrentView("login");
    }
  }, [user, loadThreads]);

  const handleNewThread = async () => {
    try {
      const thread = await createThread();
      setThreads((prev) => [thread, ...prev]);
      setActiveThreadId(thread.id);
    } catch (err) {
      console.error("Failed to create thread:", err);
    }
  };

  const handleDeleteThread = async (id: number) => {
    try {
      await deleteThread(id);
      setThreads((prev) => prev.filter((t) => t.id !== id));
      if (activeThreadId === id) {
        setActiveThreadId(null);
      }
    } catch (err) {
      console.error("Failed to delete thread:", err);
    }
  };

  const handleRenameThread = async (id: number, title: string) => {
    try {
      const updated = await updateThreadTitle(id, title);
      setThreads((prev) => prev.map((t) => (t.id === id ? updated : t)));
    } catch (err) {
      console.error("Failed to rename thread:", err);
    }
  };

  const handleLogout = () => {
    logout();
  };

  // Loading state while checking stored token
  if (isAuthLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-50 dark:bg-gray-900">
        <p className="text-gray-400">Loading...</p>
      </div>
    );
  }

  // Not logged in — show auth pages
  if (!user) {
    if (currentView === "register") {
      return <RegisterPage onSwitchToLogin={() => setCurrentView("login")} />;
    }
    return <LoginPage onSwitchToRegister={() => setCurrentView("register")} />;
  }

  // Settings page
  if (currentView === "settings") {
    return <SettingsPage onBack={() => setCurrentView("chat")} />;
  }

  // Calendar page
  if (currentView === "passport") {
    return <PassportPage onBack={() => setCurrentView("chat")} />;
  }

  // Calendar page
  if (currentView === "calendar") {
    return <CalendarPage onBack={() => setCurrentView("chat")} />;
  }

  // Main chat view with split panel
  return (
    <div className="flex h-screen">
      <Sidebar
        threads={threads}
        activeThreadId={activeThreadId}
        onSelectThread={setActiveThreadId}
        onNewThread={handleNewThread}
        onDeleteThread={handleDeleteThread}
        onRenameThread={handleRenameThread}
        onOpenSettings={() => setCurrentView("settings")}
        onOpenCalendar={() => setCurrentView("calendar")}
        onOpenPassport={() => setCurrentView("passport")}
        onLogout={handleLogout}
        userDisplayName={user.display_name || user.email}
        googleCalendarConnected={user.google_calendar_connected}
      />
      <div className="flex flex-1 min-w-0">
        <div className="w-[55%]">
          <Chat
            key={activeThreadId}
            threadId={activeThreadId}
            hasUnread={threads.find((t) => t.id === activeThreadId)?.has_unread ?? false}
            onThreadUpdated={loadThreads}
            onPlacesChange={setPlaces}
            onClearLocationsRef={(fn) => { clearLocationsRef.current = fn; }}
            onDocument={handleChatDocument}
            headerActions={
              <div className="flex shrink-0 gap-2">
                <LinkFileButton disabled={activeThreadId === null} onLink={handleLink} />
                <DocumentButtons
                  documents={docs.documents}
                  linked={linkedByKind}
                  onOpenLinked={(l) => showPanel(linkView(l.id))}
                  generating={docs.generating}
                  disabled={activeThreadId === null}
                  onGenerate={handleGenerate}
                />
              </div>
            }
          />
        </div>
        <div className="w-[45%] border-l dark:border-gray-700">
          <RightPanel
            view={panelView}
            onViewChange={showPanel}
            documents={docs.documents}
            links={docs.links}
            generating={docs.generating}
            problem={docs.problem}
            onDismissProblem={docs.clearProblem}
            onUnlink={handleUnlink}
            onUnlinkLinked={handleUnlinkLinked}
            map={
              <MapPanel
                places={places}
                onClear={() => clearLocationsRef.current()}
              />
            }
          />
        </div>
      </div>
    </div>
  );
}

/** The passport follows the logged-in user (reloaded on login, cleared on logout). */
function WithPassport({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return <PassportProvider userId={user?.id ?? null}>{children}</PassportProvider>;
}

function App() {
  return (
    <AuthProvider>
      <WithPassport>
        <AppContent />
      </WithPassport>
    </AuthProvider>
  );
}

export default App;
