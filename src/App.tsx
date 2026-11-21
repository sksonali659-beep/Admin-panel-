import React, { useState, useEffect, useCallback, useRef } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  Home,
  Users,
  BookOpen,
  Sliders,
  IndianRupee,
  LogIn,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import { AppConfig, HomeSubView, MainTab } from './types';
import {
  getDefaultAppConfig,
  formatAuthError,
} from './utils/adminLogic';
import {
  isDemoAutostart,
  isDemoDenied,
  subscribeAppConfig,
  subscribeSessionReads,
  verifyAdminByLogsRead,
} from './services/dataService';
import { HomeTab } from './components/HomeTab';
import { UsersTab } from './components/UsersTab';
import { StoriesTab } from './components/StoriesTab';
import { ControlTab } from './components/ControlTab';
import { MoneyTab } from './components/MoneyTab';

type AuthGateState = 'checking' | 'signed_out' | 'denied' | 'admin';

const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes without use
const HIDDEN_TAB_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes when browser tab is hidden

export default function App() {
  const [gateState, setGateState] = useState<AuthGateState>(() => {
    if (isDemoAutostart()) {
      return isDemoDenied() ? 'denied' : 'admin';
    }
    return 'signed_out';
  });
  const [authError, setAuthError] = useState<{ code: string; instruction: string } | null>(
    null
  );
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [homeSubView, setHomeSubView] = useState<HomeSubView>('dashboard');

  const [appConfig, setAppConfig] = useState<AppConfig>(getDefaultAppConfig());
  const [configExistsInDb, setConfigExistsInDb] = useState(false);
  const [sessionReads, setSessionReads] = useState(0);

  const inactivityTimerRef = useRef<number | null>(null);
  const hiddenTabTimerRef = useRef<number | null>(null);

  const handleSignOut = useCallback(async () => {
    if (!isDemoAutostart()) {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut transport errors
      }
    }
    setGateState('signed_out');
    setActiveTab('home');
    setHomeSubView('dashboard');
  }, []);

  // Subscribe to session reads counter
  useEffect(() => {
    return subscribeSessionReads(setSessionReads);
  }, []);

  // Require fresh Google sign-in on every start (no remembered admin state in localStorage)
  // + Firebase Auth listener + logs collection admin probe
  useEffect(() => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && (k.startsWith('firebase:') || k.toLowerCase().includes('admin'))) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // Ignore storage access errors
    }

    if (isDemoAutostart()) {
      if (isDemoDenied()) {
        setGateState('denied');
      } else {
        setGateState('admin');
      }
      return;
    }

    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setGateState((prev) => (prev === 'denied' ? 'denied' : 'signed_out'));
        return;
      }

      setGateState('checking');
      const allowed = await verifyAdminByLogsRead();
      if (allowed) {
        setAuthError(null);
        setGateState('admin');
      } else {
        setGateState('denied');
        try {
          await signOut(auth);
        } catch {
          // Ignore sign-out errors
        }
      }
    });

    return () => unsub();
  }, []);

  // Single real-time listener on config/app when verified as admin
  useEffect(() => {
    if (gateState !== 'admin') return;
    const unsub = subscribeAppConfig((cfg, exists) => {
      setAppConfig(cfg);
      setConfigExistsInDb(exists);
    });
    return () => unsub();
  }, [gateState]);

  // Auto sign-out after 15 minutes without use, and after 5 minutes when browser tab is hidden
  useEffect(() => {
    if (gateState !== 'admin') return;

    const resetInactivityTimer = () => {
      if (inactivityTimerRef.current) {
        window.clearTimeout(inactivityTimerRef.current);
      }
      inactivityTimerRef.current = window.setTimeout(() => {
        handleSignOut();
      }, INACTIVITY_TIMEOUT_MS);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (hiddenTabTimerRef.current) {
          window.clearTimeout(hiddenTabTimerRef.current);
        }
        hiddenTabTimerRef.current = window.setTimeout(() => {
          handleSignOut();
        }, HIDDEN_TAB_TIMEOUT_MS);
      } else {
        if (hiddenTabTimerRef.current) {
          window.clearTimeout(hiddenTabTimerRef.current);
          hiddenTabTimerRef.current = null;
        }
        resetInactivityTimer();
      }
    };

    resetInactivityTimer();
    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;
    events.forEach((ev) => window.addEventListener(ev, resetInactivityTimer, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (inactivityTimerRef.current) {
        window.clearTimeout(inactivityTimerRef.current);
      }
      if (hiddenTabTimerRef.current) {
        window.clearTimeout(hiddenTabTimerRef.current);
      }
      events.forEach((ev) => window.removeEventListener(ev, resetInactivityTimer));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [gateState, handleSignOut]);

  // Keep browser tab title free of admin text until admin access is verified
  useEffect(() => {
    if (gateState === 'admin') {
      document.title = 'Kahani Admin';
    } else if (gateState === 'denied') {
      document.title = 'Not found';
    } else {
      document.title = 'Sign in';
    }
  }, [gateState]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      setAuthError(formatAuthError(err));
      setGateState('signed_out');
    } finally {
      setSigningIn(false);
    }
  };

  // Plain "Not found" screen for non-admins (permission-denied on logs read)
  if (gateState === 'denied') {
    return (
      <main className="min-h-screen bg-[#0B0B0B] text-zinc-100 flex items-center justify-center p-6">
        <p className="text-base font-medium text-zinc-300">Not found</p>
      </main>
    );
  }

  // Plain "Sign in" gate screen (must not say what this app is)
  if (gateState === 'signed_out' || gateState === 'checking') {
    return (
      <main className="min-h-screen bg-[#0B0B0B] text-zinc-100 flex items-center justify-center p-6">
        <div className="w-full max-w-xs rounded-2xl bg-[#1F2126] border border-zinc-800/80 p-6 space-y-4">
          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[52px] rounded-xl bg-[#E5173F] hover:bg-[#c81235] disabled:opacity-50 text-white font-semibold text-base flex items-center justify-center gap-2.5 transition-colors"
          >
            <LogIn className="w-5 h-5" />
            <span>Sign in</span>
          </button>

          {authError && (
            <div className="rounded-xl bg-[#0B0B0B] border border-zinc-800 p-3.5 space-y-1 text-left">
              <div className="text-xs font-mono font-semibold text-[#E5173F]">
                {authError.code}
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                {authError.instruction}
              </p>
            </div>
          )}
        </div>
      </main>
    );
  }

  // Verified Admin App
  return (
    <div className="min-h-screen bg-[#0B0B0B] text-zinc-100 pb-20">
      {/* Main Content Container */}
      <main className="max-w-6xl mx-auto px-3.5 py-4">
        {activeTab === 'home' && (
          <HomeTab
            config={appConfig}
            subView={homeSubView}
            setSubView={setHomeSubView}
            onNavigateTab={(t) => setActiveTab(t)}
            sessionReads={sessionReads}
            onSignOut={handleSignOut}
          />
        )}
        {activeTab === 'users' && <UsersTab />}
        {activeTab === 'stories' && <StoriesTab />}
        {activeTab === 'control' && (
          <ControlTab config={appConfig} existsInDb={configExistsInDb} />
        )}
        {activeTab === 'money' && <MoneyTab config={appConfig} />}
      </main>

      {/* Fixed Bottom Menu with 5 Tabs: Home, Users, Stories, Control, Money */}
      <nav
        aria-label="Primary bottom navigation"
        className="fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#0B0B0B]/95 backdrop-blur-md border-t border-zinc-800/80 px-2"
      >
        <div className="max-w-6xl mx-auto h-full grid grid-cols-5 gap-1 items-center">
          {(
            [
              { id: 'home', label: 'Home', Icon: Home },
              { id: 'users', label: 'Users', Icon: Users },
              { id: 'stories', label: 'Stories', Icon: BookOpen },
              { id: 'control', label: 'Control', Icon: Sliders },
              { id: 'money', label: 'Money', Icon: IndianRupee },
            ] as const
          ).map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  if (id === 'home') {
                    setHomeSubView('dashboard');
                  }
                }}
                className={`h-13 rounded-xl flex flex-col items-center justify-center transition-colors ${
                  isActive
                    ? 'text-[#E5173F] bg-[#1F2126]'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold mt-0.5 whitespace-nowrap">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
