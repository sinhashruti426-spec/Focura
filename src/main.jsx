import React, { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Camera, Check, CheckCircle2, CircleHelp, Coins, Flame, Gamepad2,
  Heart, House, ListTodo, Lock, Menu, Pause, Play, Plus, RotateCcw,
  Settings, Sparkles, Timer, Trophy, X
} from "lucide-react";
import "./styles.css";
import { supabase, isSupabaseConfigured } from "./supabase";
import { useCameraPresence } from "./useCameraPresence";

const initialTasks = [
  { id: 1, text: "Revise today's lecture notes", done: false },
  { id: 2, text: "Solve 3 DSA problems", done: false },
  { id: 3, text: "Read 10 pages", done: true }
];

const initialGames = [
  { id: "sudoku", name: "Sudoku", emoji: "🔢", desc: "Give your brain a satisfying workout.", cost: 10, nextCost: 5, color: "lilac", tag: "LOGIC" },
  { id: "memory", name: "Memory Match", emoji: "🧠", desc: "Flip cards and find matching pairs.", cost: 8, nextCost: 4, color: "peach", tag: "MEMORY" },
  { id: "quickmath", name: "Quick Math", emoji: "➗", desc: "Solve quick equations against the clock.", cost: 5, nextCost: 3, color: "mint", tag: "SPEED" },
  { id: "words", name: "Word Scramble", emoji: "🔤", desc: "Untangle letters to find the word.", cost: 7, nextCost: 4, color: "yellow", tag: "WORDS" }
];

const fresh = {
  coins: 0,
  totalSeconds: 0,
  tasks: initialTasks,
  games: initialGames.map((g) => ({ ...g, level: 0 })),
  dailyBonusDay: "",
  bonusClaimed: false,
  weeklyGoalHours: 20,
  weeklyBonusWeek: "",
  weeklyBonusClaimed: false,
  history: []
};

function getDayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function getWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function getTreeStage(hours) {
  if (hours >= 20) return { emoji: "🌳", label: "Full Focus Tree", next: "Max stage reached!" };
  if (hours >= 10) return { emoji: "🌲", label: "Young Tree", next: `${(20 - hours).toFixed(1)}h to Full Focus Tree` };
  if (hours >= 4) return { emoji: "🪴", label: "Growing Sapling", next: `${(10 - hours).toFixed(1)}h to Young Tree` };
  if (hours >= 1) return { emoji: "🌿", label: "Leafy Sprout", next: `${(4 - hours).toFixed(1)}h to Growing Sapling` };
  return { emoji: "🌱", label: "Planted Seed", next: `${Math.max(0, 1 - hours).toFixed(1)}h to Leafy Sprout` };
}

function App() {
  const [state, setState] = useState(fresh);
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudStatus, setCloudStatus] = useState(isSupabaseConfigured ? "Checking session..." : "Supabase not configured");
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState("login");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [page, setPage] = useState("home");

  const [studyMin, setStudyMin] = useState(25);
  const [breakMin, setBreakMin] = useState(5);
  const [longBreakMin, setLongBreakMin] = useState(15);
  const [cycles, setCycles] = useState(4);
  const [seconds, setSeconds] = useState(25 * 60);
  const [mode, setMode] = useState("study");
  const [running, setRunning] = useState(false);
  const [autoPausedByCamera, setAutoPausedByCamera] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);

  const [taskInput, setTaskInput] = useState("");
  const [toast, setToast] = useState(null);
  const [celebration, setCelebration] = useState(null);
  const [activeGame, setActiveGame] = useState(null);
  const [sudoku, setSudoku] = useState(["5","","","","7","","","","","6","","1","9","5","","","","","", "9","8","","","","6","","8","","","","6","","","","3","4","","8","","3","","","1","","7","","2","","","","6","","","6","","","","2","8","","","", "","","","","","", "4","1","9","","","5","","","", "8","","","","6","","","", ""]);
  const [mathAnswer, setMathAnswer] = useState("");
  const [mathQuestion, setMathQuestion] = useState({ a: 7, b: 4, op: "+" });
  const [wordAnswer, setWordAnswer] = useState("");
  const [memoryCards, setMemoryCards] = useState([]);
  const [flipped, setFlipped] = useState([]);
  const [matched, setMatched] = useState([]);
  const [menuOpen, setMenuOpen] = useState(false);

  function celebrate(message, emoji = "🎉") {
    setCelebration({ message, emoji, id: Date.now() });
    setTimeout(() => setCelebration(null), 2600);
  }

  const recordVerifiedStudy = useCallback((verifiedSeconds, completedFullSession) => {
    if (verifiedSeconds <= 0) return;
    const dayKey = getDayKey();
    const weekKey = getWeekKey();

    setState((prev) => {
      const nextHistory = [
        ...(prev.history || []),
        { date: dayKey, week: weekKey, seconds: verifiedSeconds, ts: new Date().toISOString() }
      ];
      const todaySecs = nextHistory
        .filter((h) => h.date === dayKey || h.date === new Date().toDateString())
        .reduce((sum, h) => sum + (h.seconds || 0), 0);
      const weekSecs = nextHistory
        .filter((h) => (h.week ? h.week === weekKey : true))
        .reduce((sum, h) => sum + (h.seconds || 0), 0);

      const sessionCoins = completedFullSession ? 1 : 0;
      const alreadyDaily = prev.dailyBonusDay === dayKey && prev.bonusClaimed;
      const hitDaily = todaySecs >= 8 * 3600;
      const dailyBonus = hitDaily && !alreadyDaily ? 5 : 0;

      const weeklyTargetSecs = (prev.weeklyGoalHours || 20) * 3600;
      const alreadyWeekly = prev.weeklyBonusWeek === weekKey && prev.weeklyBonusClaimed;
      const hitWeekly = weekSecs >= weeklyTargetSecs;
      const weeklyBonus = hitWeekly && !alreadyWeekly ? 20 : 0;

      return {
        ...prev,
        coins: prev.coins + sessionCoins + dailyBonus + weeklyBonus,
        totalSeconds: prev.totalSeconds + verifiedSeconds,
        dailyBonusDay: dayKey,
        bonusClaimed: alreadyDaily || hitDaily,
        weeklyBonusWeek: weekKey,
        weeklyBonusClaimed: alreadyWeekly || hitWeekly,
        history: nextHistory
      };
    });
  }, []);

  const handleAutoPause = useCallback(() => {
    setRunning((wasRunning) => {
      if (wasRunning && mode === "study") {
        setAutoPausedByCamera(true);
        setToast("No face detected — timer paused automatically.");
        return false;
      }
      return wasRunning;
    });
  }, [mode]);

  const handleAutoResume = useCallback(() => {
    if (autoPausedByCamera && mode === "study") {
      setAutoPausedByCamera(false);
      setRunning(true);
      setToast("Welcome back! Timer resumed.");
    }
  }, [autoPausedByCamera, mode]);

  const handleAutoEnd = useCallback(() => {
    setRunning(false);
    setAutoPausedByCamera(false);
    const verifiedSeconds = Math.max(0, studyMin * 60 - seconds);
    if (mode === "study" && verifiedSeconds > 0) {
      recordVerifiedStudy(verifiedSeconds, false);
      setToast(`Absent >10 min: session ended & ${Math.round(verifiedSeconds / 60)} min logged.`);
    } else {
      setToast("Absent >10 min: session ended.");
    }
    setSeconds(studyMin * 60);
  }, [mode, recordVerifiedStudy, seconds, studyMin]);

  const { videoRef, isPresent, cameraReady, cameraError, absenceSeconds } = useCameraPresence({
    enabled: cameraEnabled,
    onAutoPause: handleAutoPause,
    onAutoResume: handleAutoResume,
    onAutoEnd: handleAutoEnd
  });

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      setCloudStatus("Supabase keys missing");
      return;
    }
    let alive = true;
    const loadUserProgress = async (user) => {
      if (!user || !alive) return;
      setCloudReady(false);
      setCloudStatus("Loading your workspace...");
      try {
        const { data: saved, error } = await supabase
          .from("user_progress").select("state").eq("user_id", user.id).maybeSingle();
        if (error) throw error;
        if (!alive) return;
        const userState = saved?.state ? { ...fresh, ...saved.state } : fresh;
        setState(userState);
        if (!saved?.state) {
          const { error: saveError } = await supabase.from("user_progress")
            .upsert({ user_id: user.id, state: userState }, { onConflict: "user_id" });
          if (saveError) throw saveError;
        }
        localStorage.setItem(`focura-state-${user.id}`, JSON.stringify(userState));
        setCloudStatus("Cloud sync active");
        setCloudReady(true);
      } catch (error) {
        console.error("Progress load error:", error);
        if (alive) setCloudStatus("Cloud sync issue");
      }
    };
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!alive) return;
      if (nextSession?.user?.is_anonymous) {
        setSession(null);
        setCloudReady(false);
        setAuthLoading(false);
        return;
      }
      setSession(nextSession);
      if (nextSession?.user) {
        setTimeout(() => loadUserProgress(nextSession.user), 0);
      } else {
        setCloudReady(false);
        setState(fresh);
        setCloudStatus("Signed out");
      }
      setAuthLoading(false);
    });
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!alive) return;
      if (error) setAuthMessage(error.message);
      if (data?.session?.user?.is_anonymous) {
        await supabase.auth.signOut();
      } else {
        setSession(data?.session || null);
        if (data?.session?.user) loadUserProgress(data.session.user);
      }
      setAuthLoading(false);
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!session?.user || !cloudReady || !supabase) return;
    const saveProgress = async () => {
      localStorage.setItem(`focura-state-${session.user.id}`, JSON.stringify(state));
      const { error } = await supabase.from("user_progress").upsert(
        { user_id: session.user.id, state, updated_at: new Date().toISOString() },
        { onConflict: "user_id" }
      );
      if (error) {
        console.error("Supabase save error:", error);
        setCloudStatus("Sync issue · retrying");
      } else setCloudStatus("Cloud sync active");
    };
    saveProgress();
  }, [state, cloudReady, session]);

  async function handleAuthSubmit(event) {
    event.preventDefault();
    if (!supabase) {
      setAuthMessage("Supabase is not configured. Add your project URL and publishable key in .env.");
      return;
    }
    setAuthBusy(true);
    setAuthMessage("");
    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
          options: { data: { full_name: authName.trim() } }
        });
        if (error) throw error;
        if (!data.session) {
          setAuthMessage("Account created. Check your email to verify your account, then log in.");
        } else {
          setAuthMessage("Account created successfully.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(), password: authPassword
        });
        if (error) throw error;
      }
    } catch (error) {
      setAuthMessage(error.message || "Authentication failed. Please try again.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    setRunning(false);
    setCameraEnabled(false);
    setCloudReady(false);
    const { error } = await supabase.auth.signOut();
    if (error) setAuthMessage(error.message);
  }

  const activeDurationMin = mode === "study" ? studyMin : mode === "break" ? breakMin : longBreakMin;

  useEffect(() => {
    setSeconds(activeDurationMin * 60);
  }, [studyMin, breakMin, longBreakMin]);

  useEffect(() => {
    if (!running || (cameraEnabled && !isPresent)) return;
    const id = setInterval(() => {
      setSeconds((s) => {
        if (s <= 1) {
          setRunning(false);
          if (mode === "study") {
            recordVerifiedStudy(studyMin * 60, true);
            celebrate("Study session complete! +1 coin", "🎉");
            setMode("break");
            setToast("Time for a break. You earned a coin!");
            return breakMin * 60;
          } else {
            celebrate("Break complete. Back to your goals!", "🌱");
            setMode("study");
            return studyMin * 60;
          }
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, mode, cameraEnabled, isPresent, studyMin, breakMin, recordVerifiedStudy]);

  function addTask(e) {
    e.preventDefault();
    if (!taskInput.trim()) return;
    setState((s) => ({ ...s, tasks: [...s.tasks, { id: Date.now(), text: taskInput.trim(), done: false }] }));
    setTaskInput("");
  }

  function toggleTask(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task.done) {
      setState((s) => ({ ...s, coins: s.coins + 1, tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: true } : t)) }));
      celebrate("Task completed! +1 coin", "⭐");
    } else {
      setState((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: false } : t)) }));
    }
  }

  function unlockGame(game) {
    const current = state.games.find((g) => g.id === game.id);
    const cost = current.level === 0 ? current.cost : current.nextCost;
    if (state.coins < cost) {
      setToast(`You need ${cost - state.coins} more coins to unlock this level.`);
      return;
    }
    setState((s) => ({
      ...s,
      coins: s.coins - cost,
      games: s.games.map((g) => (g.id === game.id ? { ...g, level: g.level + 1 } : g))
    }));
    setActiveGame(game.id);
    if (game.id === "memory") initMemory();
    if (game.id === "quickmath") newMath();
    if (game.id === "words") setWordAnswer("");
    celebrate(`${game.name} unlocked!`, game.emoji);
  }

  function initMemory() {
    const vals = ["🍋", "🍓", "🍊", "🍇", "🍒", "🍉"];
    setMemoryCards([...vals, ...vals].sort(() => Math.random() - 0.5).map((v, i) => ({ id: i, v })));
    setFlipped([]);
    setMatched([]);
  }

  function flipCard(id) {
    if (flipped.length === 2 || flipped.includes(id) || matched.includes(id)) return;
    const next = [...flipped, id];
    setFlipped(next);
    if (next.length === 2) {
      const a = memoryCards.find((c) => c.id === next[0]);
      const b = memoryCards.find((c) => c.id === next[1]);
      if (a.v === b.v) setMatched((m) => [...m, ...next]);
      setTimeout(() => setFlipped([]), 700);
    }
  }

  function newMath() {
    const a = Math.floor(Math.random() * 12) + 2;
    const b = Math.floor(Math.random() * 10) + 1;
    setMathQuestion({ a, b, op: "+" });
    setMathAnswer("");
  }

  function checkMath() {
    if (Number(mathAnswer) === mathQuestion.a + mathQuestion.b) {
      setState((s) => ({ ...s, coins: s.coins + 1 }));
      celebrate("Correct answer! +1 coin", "🧠");
      newMath();
    } else {
      setToast("Not quite. Try again!");
    }
  }

  const todayKey = getDayKey();
  const weekKey = getWeekKey();
  const todaySeconds = (state.history || [])
    .filter((h) => h.date === todayKey || h.date === new Date().toDateString())
    .reduce((sum, h) => sum + (h.seconds || 0), 0);
  const weekSeconds = (state.history || [])
    .filter((h) => (h.week ? h.week === weekKey : true))
    .reduce((sum, h) => sum + (h.seconds || 0), 0);

  const elapsedHours = (state.totalSeconds / 3600).toFixed(1);
  const todayHours = (todaySeconds / 3600).toFixed(1);
  const weekHours = (weekSeconds / 3600).toFixed(1);
  const weeklyGoalHours = state.weeklyGoalHours || 20;
  const completedTasks = state.tasks.filter((t) => t.done).length;
  const dailyProgress = Math.min(100, (todaySeconds / (8 * 3600)) * 100);
  const weeklyProgress = Math.min(100, (weekSeconds / (weeklyGoalHours * 3600)) * 100);
  const tree = getTreeStage(state.totalSeconds / 3600);

  const formatTime = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
  const timerPercent = Math.max(0, Math.min(100, (seconds / (activeDurationMin * 60)) * 100));
  const gameList = state.games || initialGames;
  const words = [
    { scramble: "C O F U S", answer: "FOCUS", hint: "What you are here to build." },
    { scramble: "N A L P", answer: "PLAN", hint: "A map for your next steps." },
    { scramble: "A E R L N", answer: "LEARN", hint: "What happens when you practise." }
  ];
  const [wordIndex, setWordIndex] = useState(0);

  function checkWord() {
    if (wordAnswer.trim().toUpperCase() === words[wordIndex].answer) {
      setState((s) => ({ ...s, coins: s.coins + 1 }));
      celebrate("Word solved! +1 coin", "🔤");
      setWordIndex((i) => (i + 1) % words.length);
      setWordAnswer("");
    } else {
      setToast("Try rearranging the letters!");
    }
  }

  if (authLoading) return <div className="auth-screen"><div className="auth-card"><div className="brand-mark auth-mark"><Sparkles size={22}/></div><h1>FOCURA</h1><p>Preparing your focus space...</p></div></div>;

  if (!session?.user) return <div className="auth-screen">
    <div className="auth-card">
      <div className="auth-brand"><div className="brand-mark"><Sparkles size={22}/></div><div><b>FOCURA</b><small>make focus feel good</small></div></div>
      <div className="auth-illustration">🦊</div>
      <span className="section-kicker">YOUR PERSONAL FOCUS SPACE</span>
      <h1>{authMode === "login" ? "Welcome back." : "Create your account."}</h1>
      <p className="auth-subtitle">{authMode === "login" ? "Log in to continue building better focus habits." : "Sign up to save your tasks, progress and focus sessions."}</p>
      <form className="auth-form" onSubmit={handleAuthSubmit}>
        {authMode === "signup" && <label>Full name<input value={authName} onChange={e=>setAuthName(e.target.value)} placeholder="Your name" required /></label>}
        <label>Email address<input type="email" value={authEmail} onChange={e=>setAuthEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required /></label>
        <label>Password<input type="password" value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="At least 6 characters" minLength={6} autoComplete={authMode === "login" ? "current-password" : "new-password"} required /></label>
        <button className="primary-btn auth-submit" type="submit" disabled={authBusy}>{authBusy ? "Please wait..." : authMode === "login" ? "Log in" : "Create account"}</button>
      </form>
      {authMessage && <p className="auth-message" role="status">{authMessage}</p>}
      <p className="auth-switch">{authMode === "login" ? "New to FOCURA?" : "Already have an account?"} <button type="button" onClick={()=>{setAuthMode(authMode === "login" ? "signup" : "login");setAuthMessage("");}}> {authMode === "login" ? "Sign up" : "Log in"}</button></p>
      <small className="auth-security">Your account and progress are protected by Supabase authentication.</small>
    </div>
  </div>;

  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? "show" : ""}`}>
      <div className="brand"><div className="brand-mark"><Sparkles size={22}/></div><div><b>FOCURA</b><small>make focus feel good</small></div></div>
      <div className="profile"><div className="avatar">🦊</div><div><b>{session?.user?.user_metadata?.full_name || session?.user?.email?.split("@")[0] || "Learner"}</b><small>Your focus era starts here</small></div></div>
      <div className="nav-label">WORKSPACE</div>
      <button className={`nav-item ${page==="home"?"active":""}`} onClick={()=>{setPage("home");setMenuOpen(false)}}><House size={18}/> Overview</button>
      <button className={`nav-item ${page==="tasks"?"active":""}`} onClick={()=>{setPage("tasks");setMenuOpen(false)}}><ListTodo size={18}/> My to-do list <span className="nav-count">{state.tasks.filter(t=>!t.done).length}</span></button>
      <button className={`nav-item ${page==="games"?"active":""}`} onClick={()=>{setPage("games");setMenuOpen(false)}}><Gamepad2 size={18}/> Focus arcade</button>
      <button className={`nav-item ${page==="progress"?"active":""}`} onClick={()=>{setPage("progress");setMenuOpen(false)}}><Trophy size={18}/> My progress</button>
      <div className="sidebar-bottom"><div className="mini-mascot">🐣</div><b>Small steps count.</b><p>Every focused minute is a vote for your future self.</p><div className="sidebar-stats"><span><Flame size={14}/> Keep showing up</span><span><Heart size={14}/> Be kind to yourself</span></div></div>
      <button className="nav-item logout-button" onClick={handleLogout}><Lock size={17}/> Log out</button><div className="side-footer">FOCURA · ACCOUNT</div>
    </aside>
    <main className="main-area">
      <header className="topbar"><button className="icon-btn mobile-menu" onClick={()=>setMenuOpen(!menuOpen)}><Menu/></button><div className="crumb">Workspace <span>/</span> <b>{page==="home"?"Overview":page==="tasks"?"My to-do list":page==="games"?"Focus arcade":page==="progress"?"My progress":"Game"}</b></div><div className="top-actions"><small title="Cloud sync status" style={{fontSize:10,color:"#8b806f"}}>{cloudStatus}</small><div className="coin-pill"><span>🪙</span><b>{state.coins}</b><small>coins</small></div><button className="icon-btn" title="Settings" onClick={()=>setPage("progress")}><Settings size={18}/></button><div className="top-avatar">🌼</div></div></header>

      {page==="home" && <div className="page-content">
        <section className="welcome-row"><div><div className="eyebrow"><Sparkles size={14}/> YOUR PERSONAL FOCUS SPACE</div><h1>Make room for <span>your goals.</span></h1><p>A little focus today makes tomorrow feel lighter.</p></div><div className="welcome-art"><span className="sun">☀️</span><div className="art-blob">🦊</div><span className="sparkle s1">✦</span><span className="sparkle s2">✧</span></div></section>
        <section className="stats-grid">
          <Stat icon={<Timer/>} label="Focused time" value={`${elapsedHours}h`} note="Total verified focus time" color="lavender"/>
          <Stat icon={<Coins/>} label="Your coins" value={state.coins} note="Earn them, unlock fun" color="butter"/>
          <Stat icon={<CheckCircle2/>} label="Tasks done" value={`${completedTasks}/${state.tasks.length}`} note="One thing at a time" color="mint"/>
          <Stat icon={<Flame/>} label="Daily goal" value={`${todayHours}/8h`} note="Reach 8 hours for +5 coins" color="peach"/>
        </section>

        <section className="dashboard-grid">
          <div className="card timer-card">
            <div className="card-heading">
              <div><span className="section-kicker">FOCUS STUDIO</span><h2>Time to get in the zone</h2></div>
              <span className={`status-badge ${mode==="study"?"study":"break"}`}>
                {mode==="study"?"✦ Study time":mode==="break"?"☕ Short break":"🌿 Long break"}
              </span>
            </div>
            <div className="timer-layout">
              <div className="timer-ring" style={{"--progress":`${timerPercent}%`}}>
                <div className="timer-inner">
                  <span className="timer-emoji">{mode==="study"?"🦊":"🐸"}</span>
                  <strong>{formatTime(seconds)}</strong>
                  <small>{mode==="study"?"Stay with it.":"Recharge a little."}</small>
                </div>
              </div>
              <div className="timer-controls">
                <div className="segmented">
                  <button className={mode==="study"?"selected":""} onClick={()=>{setMode("study");setRunning(false);setAutoPausedByCamera(false);setSeconds(studyMin*60)}}>Focus</button>
                  <button className={mode==="break"?"selected":""} onClick={()=>{setMode("break");setRunning(false);setAutoPausedByCamera(false);setSeconds(breakMin*60)}}>Short</button>
                  <button className={mode==="longBreak"?"selected":""} onClick={()=>{setMode("longBreak");setRunning(false);setAutoPausedByCamera(false);setSeconds(longBreakMin*60)}}>Long</button>
                </div>
                <div className="timer-buttons">
                  <button className="primary-btn" onClick={()=>{setAutoPausedByCamera(false);setRunning(!running)}}>
                    {running?<Pause size={18}/>:<Play size={18} fill="currentColor"/>}
                    {running?"Pause session":"Start focusing"}
                  </button>
                  <button className="round-btn" title="Reset timer" onClick={()=>{setRunning(false);setAutoPausedByCamera(false);setSeconds(activeDurationMin*60)}}>
                    <RotateCcw size={17}/>
                  </button>
                </div>
                <div className="cycle-note"><span>◷</span> Cycle {mode==="study"?"study":"break"} · {cycles} rounds planned</div>
              </div>
            </div>

            <div className="timer-settings">
              <div><label>Study (minutes)</label><select value={studyMin} onChange={e=>setStudyMin(Number(e.target.value))}>{[15,20,25,30,45,50,60,90].map(n=><option key={n} value={n}>{n} min</option>)}</select></div>
              <div><label>Short break</label><select value={breakMin} onChange={e=>setBreakMin(Number(e.target.value))}>{[5,10,15].map(n=><option key={n} value={n}>{n} min</option>)}</select></div>
              <div><label>Long break</label><select value={longBreakMin} onChange={e=>setLongBreakMin(Number(e.target.value))}>{[15,20,25,30].map(n=><option key={n} value={n}>{n} min</option>)}</select></div>
            </div>

            <div className={`presence-box ${cameraEnabled && (!isPresent || cameraError) ? "away" : ""}`}>
              <div className="presence-icon"><Camera size={18}/></div>
              <div className="presence-copy">
                <b>
                  {!cameraEnabled
                    ? "Webcam presence detection is off"
                    : cameraError
                    ? "Camera unavailable"
                    : !cameraReady
                    ? "Starting webcam..."
                    : isPresent
                    ? "You're in the frame"
                    : `Away (${Math.floor(absenceSeconds / 60)}m ${absenceSeconds % 60}s / 10m)`}
                </b>
                <small>
                  {!cameraEnabled
                    ? "Turn on to auto-pause when you step away."
                    : cameraError
                    ? cameraError
                    : !cameraReady
                    ? "Loading local MediaPipe face detector..."
                    : isPresent
                    ? "Timer runs while your face is detected locally."
                    : "Timer paused. Returns automatically if back within 10 min."}
                </small>
              </div>
              <button
                className={`toggle ${cameraEnabled ? "on" : ""}`}
                onClick={() => {
                  const next = !cameraEnabled;
                  setCameraEnabled(next);
                  setAutoPausedByCamera(false);
                  setToast(next ? "Starting webcam presence detection..." : "Webcam presence detection turned off.");
                }}
                aria-label="Toggle webcam presence detection"
              ><span/></button>
            </div>

            {cameraEnabled && !cameraError && (
              <div className="camera-preview-row">
                <video ref={videoRef} className="camera-preview" muted playsInline />
                <span>Frames are processed locally in your browser and never stored.</span>
              </div>
            )}
          </div>

          <div className="right-column">
            <div className="card tasks-card"><div className="card-heading"><div><span className="section-kicker">YOUR NEXT STEPS</span><h2>Today's to-do</h2></div><button className="text-btn" onClick={()=>setPage("tasks")}>See all ↗</button></div><div className="task-progress"><div><span>Daily progress</span><b>{state.tasks.length?Math.round(completedTasks/state.tasks.length*100):0}%</b></div><div className="progress-track"><span style={{width:`${state.tasks.length?completedTasks/state.tasks.length*100:0}%`}}/></div></div><div className="task-list">{state.tasks.slice(0,4).map(t=><TaskRow key={t.id} task={t} onToggle={toggleTask}/>)}</div><form className="quick-add" onSubmit={addTask}><input value={taskInput} onChange={e=>setTaskInput(e.target.value)} placeholder="Add a tiny next step..." aria-label="New task"/><button type="submit"><Plus size={17}/></button></form></div>
            <div className="daily-card"><div className="daily-copy"><span className="section-kicker">FOCUS TREE · {tree.label.toUpperCase()}</span><h3>Progress over<br/>perfect days.</h3><p>{tree.next}</p></div><div className="daily-art">{tree.emoji}</div><span className="daily-star">✦</span></div>
          </div>
        </section>

        <section className="arcade-banner"><div className="arcade-emoji">🎮</div><div><span className="section-kicker">TAKE A BRAIN BREAK</span><h2>Your coins unlock the Focus Arcade</h2><p>Sudoku, memory games, quick maths and more.</p></div><button className="primary-btn" onClick={()=>setPage("games")}>Explore games <Sparkles size={16}/></button></section>
      </div>}

      {page==="tasks" && <div className="page-content narrow-page"><PageIntro eyebrow="YOUR LITTLE WINS" title="To-do list" subtitle="Make the next step small enough to start."/><div className="card"><form className="add-task-form" onSubmit={addTask}><input value={taskInput} onChange={e=>setTaskInput(e.target.value)} placeholder="What do you want to get done?"/><button className="primary-btn" type="submit"><Plus size={17}/> Add task</button></form><div className="task-list full">{state.tasks.map(t=><TaskRow key={t.id} task={t} onToggle={toggleTask} onDelete={()=>setState(s=>({...s,tasks:s.tasks.filter(x=>x.id!==t.id)}))}/>)}</div>{state.tasks.length===0&&<div className="empty-state">📝 Nothing here yet. Add your first task above.</div>}</div><div className="tip-box">✨ <span>Every completed task earns <b>+1 coin</b>. Small wins are still wins.</span></div></div>}

      {page==="games" && <div className="page-content"><PageIntro eyebrow="PLAY WITH PURPOSE" title="Welcome to the Focus Arcade" subtitle="Earn coins through focused work. Spend them to unlock a level and give your brain a different kind of workout."/><div className="arcade-wallet"><div className="wallet-coin">🪙</div><div><small>YOUR WALLET</small><b>{state.coins} coins</b></div><span>Play is earned, not rushed ✨</span></div><div className="games-grid">{gameList.map(g=><div className={`game-card ${g.color}`} key={g.id}><div className="game-top"><span className="game-emoji">{g.emoji}</span><span className="game-tag">{g.tag}</span></div><h3>{g.name}</h3><p>{g.desc}</p><div className="game-bottom"><div><small>{g.level?`Unlocked: ${g.level} level${g.level>1?"s":""}`:"First unlock"}</small><b><Coins size={15}/> {g.level?g.nextCost:g.cost} coins <span>to {g.level?"unlock next level":"unlock"}</span></b></div><button className="game-play" onClick={()=>g.level>0?setActiveGame(g.id):unlockGame(g)}>{g.level>0?"Play":"Unlock"} {g.level===0&&<Lock size={14}/>}</button></div></div>)}</div><div className="game-rule"><CircleHelp size={18}/><div><b>How levels work</b><p>Unlock a game's first level with its listed coin cost. After finishing a level, spend the next-level cost to open the next challenge.</p></div></div></div>}

      {page==="progress" && <div className="page-content narrow-page">
        <PageIntro eyebrow="LOOK HOW FAR YOU'VE COME" title="Your progress" subtitle="Your progress isn't a competition. It's information you can use."/>
        <div className="stats-grid progress-stats">
          <Stat icon={<Timer/>} label="Total focus" value={`${elapsedHours}h`} note="Verified study time" color="lavender"/>
          <Stat icon={<Coins/>} label="Coin balance" value={state.coins} note="Ready to spend" color="butter"/>
          <Stat icon={<CheckCircle2/>} label="Tasks completed" value={completedTasks} note="Tasks checked off" color="mint"/>
          <Stat icon={<Trophy/>} label="Games unlocked" value={gameList.reduce((n,g)=>n+g.level,0)} note="Levels earned" color="peach"/>
        </div>

        <div className="card goal-card">
          <div className="card-heading"><div><span className="section-kicker">DAILY FOCUS GOAL</span><h2>8 hours today ({todayHours}h logged)</h2></div><span className="goal-number">{Math.round(dailyProgress)}%</span></div>
          <div className="progress-track large"><span style={{width:`${dailyProgress}%`}}/></div>
          <p>{todaySeconds>=28800?"You reached today's target! Your +5 coin bonus is in your wallet.":`${Math.max(0,8-todaySeconds/3600).toFixed(1)} hours to go today. Keep your pace realistic and take breaks.`}</p>
          <div className="bonus-pill">🏆 Reach 8 focused hours in a day for +5 bonus coins</div>
        </div>

        <div className="card goal-card">
          <div className="card-heading">
            <div><span className="section-kicker">WEEKLY FOCUS GOAL</span><h2>{weekHours}h / {weeklyGoalHours}h this week</h2></div>
            <select
              aria-label="Weekly goal hours"
              value={weeklyGoalHours}
              onChange={(e) => setState((s) => ({ ...s, weeklyGoalHours: Number(e.target.value) }))}
              className="weekly-select"
            >
              {[10, 15, 20, 25, 30, 40].map((h) => <option key={h} value={h}>{h}h / week</option>)}
            </select>
          </div>
          <div className="progress-track large"><span style={{width:`${weeklyProgress}%`}}/></div>
          <p>{weekSeconds >= weeklyGoalHours * 3600 ? "Weekly goal reached! +20 bonus coins awarded." : `${Math.max(0, weeklyGoalHours - weekSeconds / 3600).toFixed(1)} hours left this week.`}</p>
          <div className="bonus-pill">🌟 Complete your weekly goal for +20 bonus coins</div>
        </div>

        <div className="card goal-card tree-card">
          <div className="card-heading"><div><span className="section-kicker">GROWTH MILESTONE</span><h2>{tree.emoji} {tree.label}</h2></div><span className="goal-number">{elapsedHours}h</span></div>
          <div className="tree-stages">
            {[{h:0,e:"🌱",n:"Seed"},{h:1,e:"🌿",n:"Sprout (1h)"},{h:4,e:"🪴",n:"Sapling (4h)"},{h:10,e:"🌲",n:"Young (10h)"},{h:20,e:"🌳",n:"Tree (20h)"}].map((st) => (
              <div key={st.n} className={`tree-stage ${state.totalSeconds / 3600 >= st.h ? "reached" : ""}`}>
                <span>{st.e}</span>
                <small>{st.n}</small>
              </div>
            ))}
          </div>
        </div>
      </div>}
    </main>

    {celebration && <div className="celebration-layer" key={celebration.id}><div className="confetti">✦ ✧ ✦ ✧ ✦</div><div className="celebration-card"><div className="celebration-character">{celebration.emoji}</div><div className="celebration-stars">✦ ✧ ✦</div><h2>You did it!</h2><p>{celebration.message}</p><span className="celebration-foot">KEEP GROWING, ONE STEP AT A TIME</span></div></div>}
    {toast && <div className="toast"><span>✨</span>{toast}<button onClick={()=>setToast(null)}><X size={15}/></button></div>}
    {activeGame && <div className="modal-backdrop" onClick={()=>setActiveGame(null)}><div className="game-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setActiveGame(null)}><X/></button>
      {activeGame==="sudoku" && <><div className="modal-icon">🔢</div><span className="section-kicker">LEVEL {gameList.find(g=>g.id==="sudoku")?.level || 1}</span><h2>Sudoku practice board</h2><p className="modal-desc">Fill the empty cells with numbers 1–9.</p><div className="sudoku-grid">{Array.from({length:81},(_,i)=><input key={i} maxLength="1" inputMode="numeric" value={sudoku[i]||""} onChange={e=>setSudoku(s=>s.map((v,j)=>j===i?e.target.value.replace(/[^1-9]/g,""):v))} className={`${Math.floor(i/9)%3===2?"bottom-line":""} ${i%9%3===2?"right-line":""}`} aria-label={`Sudoku cell ${i+1}`}/>)}</div><button className="primary-btn modal-action" onClick={()=>{setState(s=>({...s,coins:s.coins+1}));celebrate("Puzzle practice complete! +1 coin","🧩")}}>Finish practice · +1 coin</button></>}
      {activeGame==="memory" && <><div className="modal-icon">🧠</div><span className="section-kicker">MEMORY MATCH</span><h2>Find the matching pairs</h2><p className="modal-desc">Match all six pairs to finish the round.</p><div className="memory-grid">{memoryCards.map(c=><button key={c.id} className={`memory-card ${flipped.includes(c.id)||matched.includes(c.id)?"revealed":""}`} onClick={()=>flipCard(c.id)}>{flipped.includes(c.id)||matched.includes(c.id)?c.v:"✦"}</button>)}</div><div className="game-status">{matched.length===12?"All pairs matched! 🎉":`${matched.length/2} of 6 pairs found`}</div>{matched.length===12&&<button className="primary-btn modal-action" onClick={()=>{setState(s=>({...s,coins:s.coins+1}));initMemory();celebrate("Memory round complete! +1 coin","🧠")}}>Play again · +1 coin</button>}</>}
      {activeGame==="quickmath" && <><div className="modal-icon">➗</div><span className="section-kicker">QUICK MATH</span><h2>Warm up your brain</h2><p className="modal-desc">Solve the equation. Every correct answer earns one coin.</p><div className="math-question">{mathQuestion.a} + {mathQuestion.b} <span>= ?</span></div><form className="math-form" onSubmit={e=>{e.preventDefault();checkMath()}}><input autoFocus value={mathAnswer} onChange={e=>setMathAnswer(e.target.value)} type="number" placeholder="Your answer"/><button className="primary-btn">Check</button></form><button className="text-btn" onClick={newMath}>Skip question ↗</button></>}
      {activeGame==="words" && <><div className="modal-icon">🔤</div><span className="section-kicker">WORD SCRAMBLE</span><h2>Unscramble the word</h2><p className="modal-desc">Hint: {words[wordIndex].hint}</p><div className="scramble-letters">{words[wordIndex].scramble.split(" ").map((c,i)=><span key={i}>{c}</span>)}</div><form className="math-form" onSubmit={e=>{e.preventDefault();checkWord()}}><input autoFocus value={wordAnswer} onChange={e=>setWordAnswer(e.target.value)} placeholder="Type your answer"/><button className="primary-btn">Check</button></form><button className="text-btn" onClick={()=>setWordIndex(i=>(i+1)%words.length)}>Skip word ↗</button></>}
    </div></div>}
  </div>;
}

function Stat({ icon, label, value, note, color }) {
  return <div className="stat-card"><div className={`stat-icon ${color}`}>{icon}</div><div className="stat-label">{label}</div><strong>{value}</strong><small>{note}</small></div>;
}
function PageIntro({ eyebrow, title, subtitle }) {
  return <section className="page-intro"><div className="eyebrow"><Sparkles size={14}/>{eyebrow}</div><h1>{title}</h1><p>{subtitle}</p></section>;
}
function TaskRow({ task, onToggle, onDelete }) {
  return <div className={`task-row ${task.done?"done":""}`}><button className="task-check" onClick={()=>onToggle(task.id)} aria-label={task.done?"Mark incomplete":"Complete task"}>{task.done&&<Check size={14}/>}</button><span className="task-text">{task.text}</span>{task.done?<span className="earned-label">+1 coin ✓</span>:<span className="task-reward">+1 🪙</span>}{onDelete&&<button className="delete-task" onClick={onDelete} aria-label="Delete task"><X size={15}/></button>}</div>;
}

createRoot(document.getElementById("root")).render(<App />);