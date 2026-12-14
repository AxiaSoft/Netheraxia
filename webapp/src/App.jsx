import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Glass, Button, TabBar, Menu, Progress, Dialog, Modal } from 'glisse';
import BgMedia from './BgMedia.jsx';
import HeightBox from './HeightBox.jsx';
import useDismiss from './useDismiss.js';
import ErrorBoundary from './ErrorBoundary.jsx';
import Toast from './Toast.jsx';
import Modals from './Modals.jsx';
import {
  Ban, Check, Clipboard, Clock, Crown, Download, FileText, Flag, Gamepad, Home, Key, Lock, LogOut, Moon, Plus, Shield, Sun, Trash, User, UserPlus, Users, Wifi, Wrench, X, XCircle
} from './icons.jsx';
import {
  MAX_MEMBERS, MAX_TEAMS_FALLBACK, STATUS_PRESETS, DEFAULT_TEXTS, DEFAULT_STATUS,
  toFa, faDate, stripEmoji, fetchJson, dataSigOf, authEnabled, nxAuth,
  getTeamTotalMembers, downscaleFlag
} from './nx.js';

const SECTION_ORDER = ['home', 'teams', 'rules'];

/* ---- live-data type safety ----------------------------------------
   Whatever the backend answers with, values that reach JSX must have a
   guaranteed type. A non-string name or a non-array members list is a
   render crash (React #31 / .charAt on an object), and the soft boundary
   then blanks the whole page — the classic «everything but the header
   disappears». Coercing at the ingestion boundary removes the mechanism
   for every shape, not just the ones seen so far. */
const txt = (v) => (typeof v === 'string' ? v : (typeof v === 'number' ? String(v) : ''));
const bool = (v) => v === true || v === 1;
const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);

function normalizeProfile(prof) {
  const p = obj(prof);
  if (!p) return null;
  return {
    ...p,
    mc_username: txt(p.mc_username),
    handle: txt(p.handle),
    email: txt(p.email),
    avatar: txt(p.avatar),
    is_admin: bool(p.is_admin),
    is_banned: bool(p.is_banned),
    join_requests: arr(p.join_requests),
    default_team_data: obj(p.default_team_data) || {}
  };
}

function normalizeMembership(mine) {
  const m = obj(mine);
  if (!m) return null;
  return {
    ...m,
    team_id: txt(m.team_id),
    team_name: txt(m.team_name),
    is_leader: bool(m.is_leader)
  };
}

function normalizeTeamRow(r) {
  return {
    ...r,
    id: txt(r.id),
    name: txt(r.name),
    emoji: txt(r.emoji),
    description: txt(r.description),
    flag: txt(r.flag),
    color: txt(r.color),
    owner_id: txt(r.owner_id),
    owner_name: txt(r.owner_name),
    members: arr(r.members).filter((m) => obj(m)).map((m) => ({
      ...m,
      user_id: txt(m.user_id),
      name: txt(m.name),
      is_leader: bool(m.is_leader),
      joined_at: txt(m.joined_at)
    })),
    member_count: Number(r.member_count) || 0
  };
}

const STATUS_ICONS = { wifi: Wifi, 'x-circle': XCircle, wrench: Wrench, clipboard: Clipboard, clock: Clock };

export default function App() {
  // ---- data ----
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState(DEFAULT_STATUS);
  const [texts, setTexts] = useState({ ...DEFAULT_TEXTS });
  const [teamsData, setTeamsData] = useState({ teams: [] });
  const [rulesData, setRulesData] = useState({ rules: [] });
  const [logo, setLogo] = useState('');
  // ---- accounts ----
  const [liveTeams, setLiveTeams] = useState(null);   // null = static mode
  const [liveConfig, setLiveConfig] = useState(null);
  const [myProfile, setMyProfile] = useState(null);
  const [myTeam, setMyTeam] = useState(null);
  const [lastProfileError, setLastProfileError] = useState(null);
  // ---- ui ----
  const [section, setSection] = useState('home');
  const [toast, setToast] = useState(null);
  const [swipeHint, setSwipeHint] = useState(false);
  const [confirmState, setConfirmState] = useState(null); // {title, desc, danger, onConfirm}
  const [modal, setModal] = useState(null); // 'connect' | 'auth' | 'profile' | 'team' | 'recovery' | 'mcdownload'
  const [flagView, setFlagView] = useState(null); // {src, name} — glisse flag viewer
  const busyRef = useRef(false);
  // controlled glisse dialogs only notify on dismiss — stray clicks that
  // land on the scrim are ignored (useDismiss), so the dialog stays up
  const allowDismiss = useDismiss();
  const askConfirm = (cfg) => setConfirmState(cfg);

  const nxToast = useCallback((msg, kind, title) => {
    setToast({ id: Date.now() + Math.random(), msg, kind: kind || null, title: title || null });
  }, []);

  // ==================== data loading + live refresh ====================
  const loadInFlight = useRef(null);
  const loadData = useCallback(async () => {
    // concurrent callers (boot + tick + chase) share one in-flight load —
    // slow networks must never see duplicate request bursts
    if (loadInFlight.current) return loadInFlight.current;
    const run = (async () => {
    // all five files in parallel — one wait, not five round-trips
    const [img, teams, rules, status, texts] = await Promise.all([
      fetchJson('images.json').catch(() => null),
      fetchJson('teams.json').catch(() => null),
      fetchJson('rules.json').catch(() => null),
      fetchJson('status.json').catch(() => null),
      fetchJson('texts.json').catch(() => null)
    ]);
    const next = {
      status, texts, teams, rules,
      logo: img ? (img.logo || '') : null
    };
    // Admin preview override: only in the editing browser, until publish lands.
    try {
      const raw = localStorage.getItem('nthx_status');
      const isAdminPreview = localStorage.getItem('nthx_preview') === '1';
      if (raw && isAdminPreview) next.status = JSON.parse(raw);
      else if (raw && !isAdminPreview) localStorage.removeItem('nthx_status');
    } catch (e) {}
    if (next.logo != null) setLogo(next.logo);
    if (next.teams) setTeamsData(next.teams);
    if (next.rules) setRulesData(next.rules);
    setStatus((prev) => ({ ...DEFAULT_STATUS, ...prev, ...(next.status || {}) }));
    if (next.texts) setTexts({ ...DEFAULT_TEXTS, ...next.texts });
    return next;
    })();
    loadInFlight.current = run;
    try {
      return await run;
    } finally {
      loadInFlight.current = null;
    }
  }, []);

  const dataSig = useCallback((d) => dataSigOf(d), []);

  const sigRef = useRef('');

  // ==================== accounts ====================
  const refreshAccountState = useCallback(async () => {
    const NX = nxAuth();
    if (!NX || !NX.isConfigured || !NX.isConfigured()) return;
    let cfg = null;
    try { cfg = await NX.getConfig(); } catch (e) {}
    setLiveConfig(obj(cfg));
    if (NX.isLoggedIn()) {
      try {
        const prof = await NX.myProfile();
        setMyProfile(normalizeProfile(prof));
        setLastProfileError(null);
      } catch (e) {
        setMyProfile(null);
        setLastProfileError(e.message || 'خطا در خواندن پروفایل');
      }
      try {
        // normalize whatever shape the backend answers with
        let mine = await NX.myMembership();
        if (Array.isArray(mine)) mine = mine.find((m) => obj(m)) || null;
        setMyTeam(normalizeMembership(mine));
      } catch (e) { setMyTeam(null); }
    } else {
      setMyProfile(null); setMyTeam(null); setLastProfileError(null);
    }
  }, []);

  const refreshLiveTeams = useCallback(async () => {
    const NX = nxAuth();
    if (!NX || !NX.isConfigured || !NX.isConfigured()) { setLiveTeams(null); return false; }
    try {
      const rows = await NX.listTeams();
      // defensive: never let a null/junk row reach the renderers
      setLiveTeams(arr(rows).filter((r) => obj(r)).map(normalizeTeamRow));
      return true;
    } catch (e) {
      setLiveTeams(null);
      return false;
    }
  }, []);

  const reloadTeamsUI = useCallback(async () => {
    await refreshLiveTeams();
    await refreshAccountState();
  }, [refreshLiveTeams, refreshAccountState]);

  // ==================== boot ====================
  useEffect(() => {
    let alive = true;
    // failsafe: whatever happens in the boot chain, the page content
    // must become visible — a stuck boot leaves only the header otherwise
    const showFailsafe = setTimeout(() => {
      if (!alive) return;
      setLoaded(true);
      if (window.__nx_hideLoading) window.__nx_hideLoading();
    }, 4000);
    (async () => {
      try {
      const d = await loadData();
      if (!alive) return;
      // wait for the webfont (bounded) so the swap doesn't shift the page
      try {
        if (document.fonts && document.fonts.ready) {
          await Promise.race([
            document.fonts.ready,
            new Promise((r) => setTimeout(r, 900))
          ]);
        }
      } catch (e) {}
      sigRef.current = dataSig(d);
      setTimeout(() => {
        if (!alive) return;
        setLoaded(true);
        if (window.__nx_hideLoading) window.__nx_hideLoading();
      }, 150);
      // accounts
      const NX = nxAuth();
      if (NX && NX.init) {
        try { await NX.init(); } catch (e) {}
        if (NX.isConfigured && NX.isConfigured()) {
          // recovery link first, before anything reads the session
          try {
            const res = NX.consumeRecoveryLink && NX.consumeRecoveryLink();
            if (res) {
              if (res.error) nxToast(res.error, 'error');
              else setModal('recovery');
            }
          } catch (e) {}
          await refreshLiveTeams();
          await refreshAccountState();
          // liquid-glass welcome-back when a session was restored
          if (NX.isLoggedIn()) {
            const u = NX.user && NX.user();
            const nm = u && u.user_metadata && u.user_metadata.mc_username;
            nxToast(nm ? ('خوش برگشتی، ' + nm + '!') : 'خوش برگشتی!', 'welcome', 'دوباره سلام');
          }
        }
      }
      } catch (e) { try { console.error('[Netheraxia] boot', e); } catch (e2) {} }
    })();
    return () => { alive = false; clearTimeout(showFailsafe); };
  }, [loadData, dataSig, refreshLiveTeams, refreshAccountState, nxToast]);

  // live refresh: poll every 20s while visible + focus/online + publish events
  useEffect(() => {
    const tick = async () => {
      if (document.hidden) return;
      try {
        const d = await loadData();
        const after = dataSig(d);
        if (sigRef.current !== after) sigRef.current = after;
      } catch (e) {}
    };
    const t = setInterval(tick, 20000);
    const vis = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('focus', tick);
    window.addEventListener('online', tick);
    let bc = null;
    let chaseTimer = null;
    const chase = () => {
      if (chaseTimer) clearInterval(chaseTimer);   // re-arm, never stack
      let tries = 0;
      chaseTimer = setInterval(async () => {
        tries++;
        try {
          const d = await loadData();
          const after = dataSig(d);
          if (after !== sigRef.current) {
            sigRef.current = after;
            clearInterval(chaseTimer);
            chaseTimer = null;
          } else if (tries >= 12) {
            clearInterval(chaseTimer);
            chaseTimer = null;
          }
        } catch (e) {
          if (tries >= 12) { clearInterval(chaseTimer); chaseTimer = null; }
        }
      }, 5000);
    };
    try {
      bc = new BroadcastChannel('nthx_sync');
      bc.onmessage = (e) => { if (e && e.data === 'published') chase(); };
    } catch (e) {}
    const onStorage = (e) => { if (e.key === 'nthx_published_at') chase(); };
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(t);
      if (chaseTimer) clearInterval(chaseTimer);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('focus', tick);
      window.removeEventListener('online', tick);
      window.removeEventListener('storage', onStorage);
      if (bc) bc.close();
    };
  }, [loadData, dataSig]);

  // test hook (harmless in production)
  useEffect(() => {
    window.__setLive = (teams, cfg, mine) => {
      setLiveTeams(teams); setLiveConfig(cfg); setMyTeam(mine);
    };
  }, []);

  // ==================== theme (circular reveal from the toggle) ====================
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('nthx_theme') || 'dark'; } catch (e) { return 'dark'; }
  });
  const applyTheme = useCallback((next) => {
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('nthx_theme', next); } catch (e) {}
    setTheme(next);
  }, []);

  const toggleTheme = useCallback((e) => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    const btn = e.currentTarget;
    const rect = btn.getBoundingClientRect();
    const x = e.clientX || (rect.left + rect.width / 2);
    const y = e.clientY || (rect.top + rect.height / 2);
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    if (!document.startViewTransition) { applyTheme(next); return; }
    const t = document.startViewTransition(() => applyTheme(next));
    t.ready.then(() => {
      document.documentElement.animate(
        { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'] },
        { duration: 650, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(() => {});
  }, [applyTheme]);

  useEffect(() => {
    let saved = 'dark';
    try { saved = localStorage.getItem('nthx_theme') || 'dark'; } catch (e) {}   // storage can throw (private mode)
    document.documentElement.setAttribute('data-theme', saved);
    // runtime fps probe: whatever the device claims, if it can't hold
    // ~38fps in the first seconds, drop the effects anyway
    try {
      if (document.documentElement.dataset.perf === 'low') return;
      let frames = 0;
      const t0 = performance.now();
      const tick = () => {
        frames += 1;
        const elapsed = performance.now() - t0;
        if (elapsed < 2500) requestAnimationFrame(tick);
        else if (frames / (elapsed / 1000) < 38) document.documentElement.dataset.perf = 'low';
      };
      requestAnimationFrame(tick);
    } catch (e) {}
  }, []);

  // ==================== sections + swipe ====================
  const currentRef = useRef('home');
  const sectionsRef = useRef({});
  const touchRef = useRef({});

  const updateSectionPositions = useCallback((offset) => {
    const cur = currentRef.current;
    const curIdx = SECTION_ORDER.indexOf(cur);
    const W = window.innerWidth;
    const progress = Math.abs(offset) / W;
    SECTION_ORDER.forEach((name, index) => {
      const el = sectionsRef.current[name];
      if (!el) return;
      if (index === curIdx) {
        el.style.transform = 'translateX(' + offset + 'px)';
        el.style.opacity = String(Math.max(0.15, 1 - progress * 0.7));
      } else if (index === curIdx + 1 && offset < 0) {
        el.style.transform = 'translateX(' + (W + offset) + 'px)';
        el.style.opacity = String(Math.min(1, progress * 1.3));
        el.style.position = 'absolute'; el.style.top = '0'; el.style.left = '0'; el.style.width = '100%';
      } else if (index === curIdx - 1 && offset > 0) {
        el.style.transform = 'translateX(' + (-W + offset) + 'px)';
        el.style.opacity = String(Math.min(1, progress * 1.3));
        el.style.position = 'absolute'; el.style.top = '0'; el.style.left = '0'; el.style.width = '100%';
      } else {
        const dir = index > curIdx ? 1 : -1;
        el.style.transform = 'translateX(' + dir * W + 'px)';
        el.style.opacity = '0';
      }
    });
  }, []);

  const resetAllSections = useCallback((activeName) => {
    SECTION_ORDER.forEach((name) => {
      const el = sectionsRef.current[name];
      if (!el) return;
      el.style.position = ''; el.style.top = ''; el.style.left = '';
      el.style.width = ''; el.style.transform = ''; el.style.opacity = ''; el.style.transition = '';
    });
    const active = sectionsRef.current[activeName];
    if (active) { active.style.position = 'relative'; }
  }, []);

  const animatingRef = useRef(false);
  const animateSectionTransition = useCallback((fromName, toName, dir) => {
    const fromEl = sectionsRef.current[fromName];
    const toEl = sectionsRef.current[toName];
    if (!fromEl || !toEl) return;
    animatingRef.current = true;
    const W = window.innerWidth;
    const ease = 'cubic-bezier(0.32, 0.72, 0, 1)';
    const duration = 380;
    toEl.style.position = 'absolute'; toEl.style.top = '0'; toEl.style.left = '0'; toEl.style.width = '100%';
    toEl.style.transform = 'translateX(' + dir * W + 'px)';
    toEl.style.opacity = '0.1';
    requestAnimationFrame(() => {
      [fromEl, toEl].forEach((el) => { el.style.transition = 'transform ' + duration + 'ms ' + ease + ', opacity ' + duration + 'ms ease'; });
      fromEl.style.transform = 'translateX(' + (-dir * W * 0.3) + 'px)';
      fromEl.style.opacity = '0';
      toEl.style.transform = 'translateX(0)';
      toEl.style.opacity = '1';
      setTimeout(() => {
        currentRef.current = toName;
        setSection(toName);
        resetAllSections(toName);
        animatingRef.current = false;
      }, duration);
    });
  }, [resetAllSections]);

  const showSection = useCallback((name) => {
    if (animatingRef.current || name === currentRef.current) return;
    const dir = SECTION_ORDER.indexOf(name) > SECTION_ORDER.indexOf(currentRef.current) ? 1 : -1;
    setSection(name);   // tab bar selection follows immediately
    animateSectionTransition(currentRef.current, name, dir);
  }, [animateSectionTransition]);

  const onTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    touchRef.current = {
      x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY,
      lastX: t.clientX, lastT: Date.now(), v: 0, swiping: false, horizontal: false
    };
  };
  const onTouchMove = (e) => {
    if (e.touches.length !== 1) return;
    const st = touchRef.current;
    if (!st.x0 && st.x0 !== 0) return;
    const t = e.touches[0];
    st.x = t.clientX; st.y = t.clientY;
    const dx = st.x - st.x0, dy = st.y - st.y0;
    if (!st.swiping) {
      if (Math.abs(dx) > 8) {
        if (Math.abs(dx) > Math.abs(dy) * 1.2) { st.horizontal = true; st.swiping = true; }
        else st.swiping = true;
      }
    }
    if (st.horizontal) {
      e.preventDefault();
      const now = Date.now();
      st.v = (st.x - st.lastX) / Math.max(1, now - st.lastT);
      st.lastX = st.x; st.lastT = now;
      const curIdx = SECTION_ORDER.indexOf(currentRef.current);
      let offset = dx;
      if (offset > 0 && curIdx === 0) offset = Math.pow(Math.abs(offset), 0.6) * Math.sign(offset) * 0.7;
      else if (offset < 0 && curIdx === SECTION_ORDER.length - 1) offset = Math.pow(Math.abs(offset), 0.6) * Math.sign(offset) * 0.7;
      else offset = Math.max(-window.innerWidth * 0.9, Math.min(window.innerWidth * 0.9, offset));
      updateSectionPositions(offset);
      setSwipeHint(Math.abs(dx) > 20);
    }
  };
  const onTouchEnd = () => {
    const st = touchRef.current;
    setSwipeHint(false);
    if (!st.horizontal) { st.swiping = false; return; }
    const dx = st.x - st.x0;
    const effectiveDX = dx + st.v * 80;
    const curIdx = SECTION_ORDER.indexOf(currentRef.current);
    let target = null;
    if (effectiveDX < -70 && curIdx < SECTION_ORDER.length - 1) target = SECTION_ORDER[curIdx + 1];
    else if (effectiveDX > 70 && curIdx > 0) target = SECTION_ORDER[curIdx - 1];
    if (target) {
      const dir = SECTION_ORDER.indexOf(target) > curIdx ? 1 : -1;
      animateSectionTransition(currentRef.current, target, dir);
    } else {
      SECTION_ORDER.forEach((name) => {
        const el = sectionsRef.current[name];
        if (el) el.style.transition = 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.35s ease';
      });
      resetAllSections(currentRef.current);
      setTimeout(() => SECTION_ORDER.forEach((name) => {
        const el = sectionsRef.current[name];
        if (el) el.style.transition = '';
      }), 400);
    }
    st.swiping = false; st.horizontal = false;
  };

  // ==================== team actions ====================
  const doJoin = async (teamId) => {
    if (busyRef.current) return; busyRef.current = true;
    try {
      await nxAuth().joinTeam(teamId);
      nxToast('به تیم اضافه شدی!', 'success');
      await reloadTeamsUI();
    } catch (e) { nxToast(e.message, 'error'); }
    finally { busyRef.current = false; }
  };
  const doLeave = (teamId) => askConfirm({
    title: 'از این تیم خارج می‌شوی؟', danger: false,
    onConfirm: async () => {
      if (busyRef.current) return; busyRef.current = true;
      try {
        await nxAuth().leaveTeam(teamId);
        nxToast('از تیم خارج شدی.', 'success');
        await reloadTeamsUI();
      } catch (e) { nxToast(e.message, 'error'); }
      finally { busyRef.current = false; setConfirmState(null); }
    }
  });
  const doKick = (teamId, userId) => askConfirm({
    title: 'این بازیکن از تیم اخراج شود؟', danger: true,
    onConfirm: async () => {
      if (busyRef.current) return; busyRef.current = true;
      try {
        await nxAuth().kickMember(teamId, userId);
        nxToast('بازیکن اخراج شد.', 'success');
        await reloadTeamsUI();
      } catch (e) { nxToast(e.message, 'error'); }
      finally { busyRef.current = false; setConfirmState(null); }
    }
  });
  const doDeleteTeam = (teamId) => askConfirm({
    title: 'کل تیم حذف شود؟', desc: 'این کار برگشت‌پذیر نیست.', danger: true,
    onConfirm: async () => {
      if (busyRef.current) return; busyRef.current = true;
      try {
        await nxAuth().deleteTeam(teamId);
        nxToast('تیم حذف شد.', 'success');
        await reloadTeamsUI();
      } catch (e) { nxToast(e.message, 'error'); }
      finally { busyRef.current = false; setConfirmState(null); }
    }
  });

  // The glisse Menu closes on pointerdown; the follow-up click then lands
  // on whatever appeared under the cursor — if that is a freshly opened
  // modal's scrim, it dismisses instantly. Deferring past the click avoids it.
  const defer = (fn) => () => setTimeout(fn, 150);

  const onLogout = () => askConfirm({
    title: 'از حساب خارج می‌شوی؟',
    desc: 'برای ورود دوباره باید دوباره وارد حسابت بشی.',
    danger: false, confirmLabel: 'خروج',
    onConfirm: async () => {
      if (busyRef.current) return; busyRef.current = true;
      try {
        await nxAuth().signOut();
        nxToast('از حساب خارج شدی.');
        await reloadTeamsUI();
      } finally { busyRef.current = false; setConfirmState(null); }
    }
  });

  const openAuth = () => setModal('auth');

  const openCreateTeam = () => {
    const NX = nxAuth();
    if (!NX.isLoggedIn()) { openAuth(); return; }
    setModal('team');
  };

  // ==================== derived ====================
  const preset = STATUS_PRESETS[status.status] || STATUS_PRESETS.online;
  const StatusIcon = STATUS_ICONS[preset.icon] || Wifi;

  let totalTeams, totalMembers = 0;
  if (liveTeams !== null) {
    totalTeams = liveTeams.length;
    liveTeams.forEach((t) => { if (t) totalMembers += Array.isArray(t.members) ? t.members.length : 0; });
  } else {
    totalTeams = teamsData.teams.length;
    teamsData.teams.forEach((t) => { totalMembers += getTeamTotalMembers(t); });
  }
  const stats = { totalTeams, totalMembers };

  const loggedIn = authEnabled() && nxAuth().isLoggedIn();
  const maxTeams = (liveConfig && liveConfig.max_teams) || MAX_TEAMS_FALLBACK;
  const maxMembers = (liveConfig && liveConfig.max_members) || MAX_MEMBERS;

  // ==================== render ====================
  return (
    <>
      <BgMedia status={status} theme={theme} />

      {/* the purple loading screen lives in index.html (static, pre-bundle) */}

      {/* navbar */}
      {/* RTL flex: first child sits at the RIGHT edge — theme toggle;
          last child at the LEFT edge — auth/user; the tab bar is absolutely
          centered on the page. */}
      <div className="navbar-wrap">
        <div className="navbar-side">
          <Button
            icon={theme === 'dark' ? <Sun /> : <Moon />}
            aria-label="تغییر تم"
            onClick={toggleTheme}
          />
        </div>
        {/* dir="ltr": the lens/thumb positions are physical (translateX),
            so the bar must lay out left-to-right; items are ordered to keep
            the requested visual: home left, rules right. */}
        <TabBar
          className="nav-tabs"
          dir="ltr"
          aria-label="ناوبری"
          items={[
            { value: 'home', label: 'خانه', icon: <Home /> },
            { value: 'teams', label: 'تیم‌ها', icon: <Users /> },
            { value: 'rules', label: 'قوانین', icon: <FileText /> }
          ]}
          value={section}
          onValueChange={showSection}
        />
        <div className="navbar-side">
          {loggedIn ? (
            <ErrorBoundary soft>
            <Menu
              aria-label={(myProfile && myProfile.mc_username) || 'حساب کاربری'}
              icon={<User />}
              items={[
                { label: ((myProfile && myProfile.mc_username) || '—') + (myTeam ? ' • ' + (myTeam.is_leader ? 'کاپیتان ' : 'عضو ') + myTeam.team_name : ' • بدون تیم'), disabled: true },
                'separator',
                { label: 'پروفایل من', icon: <User />, onSelect: defer(() => setModal('profile')) },
                ...(myTeam ? [{ label: 'تیم من', icon: <Users />, onSelect: () => showSection('teams') }] : []),
                'separator',
                { label: 'خروج از حساب', icon: <LogOut />, destructive: true, onSelect: defer(onLogout) }
              ]}
            />
            </ErrorBoundary>
          ) : (
            <Button icon={<Key />} onClick={() => {
              if (!authEnabled()) { nxToast('سیستم حساب کاربری هنوز پیکربندی نشده است.', 'error'); return; }
              openAuth();
            }}><span className="auth-label">ورود</span></Button>
          )}
        </div>
      </div>

      {/* swipe hint */}
      <Glass className={'swipe-hint' + (swipeHint ? ' show' : '')} style={{ borderRadius: 999 }}>برای جابه‌جایی بکش</Glass>

      {/* main content — a crash here must stay visible and recoverable,
          never a silent «header only» page */}
      <ErrorBoundary soft retryable name="main" resetKey={loggedIn}
        fallback={({ error, retry }) => (
          <div className="main-content visible">
            <div className="nx-content-fallback">
              <b>محتوای صفحه نتوانست بارگذاری شود</b>
              {error ? <span className="nx-crash-err">{error}</span> : null}
              <button onClick={retry}>تلاش مجدد</button>
            </div>
          </div>
        )}>
      <div
        className={'main-content' + (loaded ? ' visible' : '')}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <div className="sections-container">

          {/* ===== Home ===== */}
          <div id="home" className={'section' + (section === 'home' ? ' active' : '')} ref={(el) => { sectionsRef.current.home = el; }}>
            <div className="hero">
              <div className="hero-logo-wrap">
                <div className="hero-logo-glow" />
                {logo ? <img className="hero-logo" src={logo} alt="Netheraxia" decoding="async" width={340} height={340} /> : null}
              </div>
              <Glass className="hero-status-bar" style={{ borderRadius: 999 }} variant="clear">
                <span className="hero-status-dot" />{status.headline || preset.label}
              </Glass>
              <p className="hero-desc">
                سرور وایت‌لیستی و کاملاً خصوصی بر پایه احترام، صداقت و سرگرمی.
                تجربه‌ای ناب و منحصر به فرد از دنیای ماینکرفت.
              </p>

              <HeightBox>
              {status.showPanel !== false ? (
                <Glass className="server-panel" style={{ borderRadius: 24, padding: '22px 24px' }}>
                  <div className="server-panel-head">
                    <span className="server-panel-title">SERVER STATUS</span>
                    <span className="server-badge">
                      <StatusIcon />{preset.label}
                    </span>
                  </div>
                  {status.message ? <div className="server-note">{status.message}</div> : null}
                  {status.showVersion !== false && status.version ? (
                    <div className="server-meta">
                      <Glass className="server-meta-item" style={{ borderRadius: 14 }}>
                        <div className="server-meta-label">نسخه سرور</div>
                        <div className="server-meta-value mono">{status.version}</div>
                      </Glass>
                    </div>
                  ) : null}
                </Glass>
              ) : null}
              </HeightBox>

              {(status.showConnectBtn !== false || status.mcDownloadShow !== false) ? (
                <div className="hero-cta">
                  {status.showConnectBtn !== false ? (
                    <Button variant="filled" size="lg" icon={<Gamepad />} onClick={() => setModal('connect')}>
                      {status.connectBtnText || 'بزن بریم!'}
                    </Button>
                  ) : null}
                  {status.mcDownloadShow !== false ? (
                    <Button size="lg" icon={<Download />} onClick={() => setModal('mcdownload')}>
                      {status.mcDownloadBtnText || 'دانلود ماینکرافت'}
                    </Button>
                  ) : null}
                </div>
              ) : null}

              <div className="stats-row">
                <StatChip icon={<Users />} value={stats.totalTeams} label="تیم" />
                <StatChip icon={<User />} value={stats.totalMembers} label="بازیکن" />
              </div>
            </div>
            <div className="footer"><p>© {new Date().getFullYear()} Netheraxia</p></div>
          </div>

          {/* ===== Teams ===== */}
          <div id="teams" className={'section' + (section === 'teams' ? ' active' : '')} ref={(el) => { sectionsRef.current.teams = el; }}>
            <div className="section-inner">
              <div className="section-header">
                <SectionLabel icon={<Users />} text={texts.teamsLabel} />
                <h2 className="section-title">{stripEmoji(texts.teamsTitle)}</h2>
                {stripEmoji(texts.teamsSubtitle) ? <p className="section-subtitle">{stripEmoji(texts.teamsSubtitle)}</p> : null}
              </div>
              <div className="stats-row" style={{ marginTop: 0, marginBottom: 36 }}>
                <StatChip icon={<Users />} value={stats.totalTeams} label="تیم" />
                <StatChip icon={<User />} value={stats.totalMembers} label="بازیکن" />
              </div>

              <HeightBox>
              {liveTeams !== null ? (
                <div className="teams-toolbar">
                  <CreateTeamButton
                    liveConfig={liveConfig}
                    loggedIn={loggedIn}
                    myTeam={myTeam}
                    count={liveTeams.length}
                    maxTeams={maxTeams}
                    onClick={openCreateTeam}
                  />
                  <span className="teams-counter">{toFa(liveTeams.length)} از {toFa(maxTeams)} تیم • حداکثر {toFa(maxMembers)} نفر در هر تیم</span>
                </div>
              ) : null}

              <div className="teams-grid">
                {liveTeams !== null ? (
                  liveTeams.length === 0 ? (
                    <Empty text="هنوز تیمی ساخته نشده — اولین نفر باش!" />
                  ) : liveTeams.filter(Boolean).map((team) => (
                    <LiveTeamCard
                      key={team.id} team={team} maxMembers={maxMembers}
                      loggedIn={loggedIn} myTeam={myTeam}
                      joinClosed={liveConfig && liveConfig.join_open === false}
                      onJoin={doJoin} onLeave={doLeave} onKick={doKick} onDelete={doDeleteTeam}
                      onNeedLogin={openAuth}
                      onFlag={(src, name) => setFlagView({ src, name })}
                    />
                  ))
                ) : (
                  teamsData.teams.length === 0 ? (
                    <Empty text="هیچ تیمی ثبت نشده است" />
                  ) : teamsData.teams.map((team, i) => (
                    <StaticTeamCard key={i} team={team} onFlag={(src, name) => setFlagView({ src, name })} />
                  ))
                )}
              </div>
              </HeightBox>
            </div>
            <div className="footer"><p>© {new Date().getFullYear()} Netheraxia</p></div>
          </div>

          {/* ===== Rules ===== */}
          <div id="rules" className={'section' + (section === 'rules' ? ' active' : '')} ref={(el) => { sectionsRef.current.rules = el; }}>
            <div className="section-inner">
              <div className="section-header">
                <SectionLabel icon={<FileText />} text={texts.rulesLabel} />
                <h2 className="section-title">{stripEmoji(texts.rulesTitle)}</h2>
                {stripEmoji(texts.rulesSubtitle) ? <p className="section-subtitle">{stripEmoji(texts.rulesSubtitle)}</p> : null}
              </div>
              <div className="rules-feed">
                {rulesData.rules.length === 0 ? (
                  <Empty text="هیچ قانونی ثبت نشده است" />
                ) : rulesData.rules.map((rule, i) => (
                  <Glass className="rule-card" key={i} style={{ borderRadius: 24 }}>
                    <div className="rule-card-title">
                      <span className="rule-card-num">{i + 1}</span>{rule.title}
                    </div>
                    {(rule.items || []).map((item, j) => <div className="rule-item" key={j}>{item}</div>)}
                  </Glass>
                ))}
              </div>
            </div>
            <div className="footer"><p>© {new Date().getFullYear()} Netheraxia</p></div>
          </div>

        </div>
      </div>

      </ErrorBoundary>

      <ErrorBoundary soft name="toast"><Toast toast={toast} /></ErrorBoundary>

      <ErrorBoundary soft name="modals">
      <Modals
        modal={modal}
        setModal={setModal}
        status={status}
        liveConfig={liveConfig}
        nxToast={nxToast}
        reloadTeamsUI={reloadTeamsUI}
        refreshAccountState={refreshAccountState}
        myProfile={myProfile}
        myTeam={myTeam}
        lastProfileError={lastProfileError}
        liveTeams={liveTeams}
      />

      <Modal
        open={!!flagView}
        onOpenChange={(o) => { if (!o) setFlagView(null); }}
        title={flagView && flagView.name ? 'پرچم ' + flagView.name : 'پرچم تیم'}
      >
        {flagView ? <img className="flag-view-img" src={flagView.src} alt="" /> : null}
      </Modal>

      <Dialog
        open={!!confirmState}
        onOpenChange={(o) => { if (!o && allowDismiss()) setConfirmState(null); }}
        title={confirmState?.title || ''}
        description={confirmState?.desc}
        actions={<>
          <Button onClick={() => setConfirmState(null)}>انصراف</Button>
          <Button
            variant={confirmState?.danger ? 'glass' : 'filled'}
            destructive={!!confirmState?.danger}
            onClick={() => confirmState && confirmState.onConfirm()}
          >{confirmState?.confirmLabel || 'بله'}</Button>
        </>}
      />
      </ErrorBoundary>
    </>
  );
}

/* ==================== small pieces ==================== */

function StatChip({ icon, value, label }) {
  return (
    <Glass className="stat-chip" style={{ borderRadius: 18 }}>
      <div className="stat-chip-icon">{icon}</div>
      <div className="stat-chip-info">
        <div className="stat-chip-value">{value}</div>
        <div className="stat-chip-label">{label}</div>
      </div>
    </Glass>
  );
}

function SectionLabel({ icon, text }) {
  const t = stripEmoji(text);
  if (!t) return null;
  return <Glass className="section-label" variant="clear" style={{ borderRadius: 999, padding: '8px 18px' }}>{icon}<span>{t}</span></Glass>;
}

function Empty({ text }) {
  return <div style={{ textAlign: 'center', padding: 60, color: 'var(--text-tertiary)' }}>{text}</div>;
}

function CreateTeamButton({ liveConfig, loggedIn, myTeam, count, maxTeams, onClick }) {
  let icon, text, disabled = false;
  const closed = liveConfig && liveConfig.team_creation_open === false;
  if (closed) { icon = <Lock />; text = 'ساخت تیم بسته است'; disabled = true; }
  else if (!loggedIn) { icon = <Key />; text = 'برای ساخت تیم وارد شو'; }
  else if (myTeam) { icon = <Check />; text = 'تو عضو یک تیم هستی'; disabled = true; }
  else if (count >= maxTeams) { icon = <Ban />; text = 'ظرفیت تیم‌ها پر است'; disabled = true; }
  else { icon = <Plus />; text = 'ساخت تیم جدید'; }
  return (
    <Button variant="filled" icon={icon} disabled={disabled} onClick={onClick}>
      {text}
    </Button>
  );
}

function TeamLimit({ count, max }) {
  const pct = Math.min(1, count / max);
  const full = count >= max;
  const color = full ? '#ef4444' : (count >= max - 2 ? '#f59e0b' : '#22c55e');
  return (
    <div className="team-limit-bar">
      <div style={{ flex: 1, ['--lg-fill']: color }}>
        <Progress aria-label="ظرفیت تیم" value={pct} />
      </div>
      <span className="team-limit-text">{toFa(count)}/{toFa(max)}</span>
    </div>
  );
}

function LiveTeamCard({ team, maxMembers, loggedIn, myTeam, joinClosed, onJoin, onLeave, onKick, onDelete, onNeedLogin, onFlag }) {
  if (!team) return null;
  const members = Array.isArray(team.members) ? team.members.filter(Boolean) : [];
  const count = members.length;
  const isFull = count >= maxMembers;
  const NX = nxAuth();
  const uid = NX && NX.user() ? NX.user().id : null;
  const mine = !!(uid && members.some((m) => m.user_id === uid));
  const iAmOwner = !!(uid && team.owner_id === uid);

  let foot;
  if (!loggedIn) {
    foot = <Button icon={<Key />} onClick={onNeedLogin}>برای عضویت وارد شو</Button>;
  } else if (mine) {
    foot = iAmOwner
      ? <Button icon={<Trash />} destructive onClick={() => onDelete(team.id)}>حذف تیم</Button>
      : <Button icon={<LogOut />} onClick={() => onLeave(team.id)}>خروج از تیم</Button>;
  } else if (myTeam) {
    foot = <Button disabled>عضو تیم دیگری هستی</Button>;
  } else if (isFull) {
    foot = <Button icon={<Ban />} disabled>تیم پر است</Button>;
  } else if (joinClosed) {
    foot = <Button icon={<Lock />} disabled>عضویت بسته است</Button>;
  } else {
    foot = <Button icon={<Plus />} onClick={() => onJoin(team.id)}>عضویت در تیم</Button>;
  }

  return (
    <Glass className="team-card" style={{ borderRadius: 24 }}>
      <div className="team-card-accent" />
      <div className="team-card-head">
        <div className="team-card-name">
          {team.flag
            ? (
              <img
                className="team-flag-img" src={team.flag} alt="" loading="lazy" decoding="async"
                role="button" tabIndex={0} title="نمایش کامل پرچم"
                onClick={() => onFlag && onFlag(team.flag, team.name)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onFlag && onFlag(team.flag, team.name); } }}
              />
            )
            : <span className="team-emoji">{team.emoji || '🛡️'}</span>}
          <span>{team.name}</span>
          {mine ? <span className="team-mine-tag">تیم تو</span> : null}
        </div>
        <span className={'team-card-badge' + (isFull ? ' full-badge' : '')}>{toFa(count)} نفر</span>
      </div>
      {team.description ? <div className="team-desc">{team.description}</div> : null}
      <TeamLimit count={count} max={maxMembers} />
      <div className="team-card-body">
        {members.map((m) => (
          <div className={'member-row' + (m.is_leader ? ' leader' : '')} key={m.user_id}>
            <span className="member-name">
              {m.is_leader ? <span className="member-crown"><Crown /></span> : null}
              {m.name}
              {uid && m.user_id === uid ? <span className="member-you">تو</span> : null}
            </span>
            {iAmOwner && m.user_id !== uid ? (
              <Button size="sm" icon={<X />} aria-label="اخراج" onClick={() => onKick(team.id, m.user_id)} style={{ marginInlineStart: 'auto' }} />
            ) : null}
          </div>
        ))}
      </div>
      <div className="team-card-foot">{foot}</div>
    </Glass>
  );
}

function StaticTeamCard({ team, onFlag }) {
  const memberCount = getTeamTotalMembers(team);
  const isFull = memberCount >= MAX_MEMBERS;
  return (
    <Glass className="team-card" style={{ borderRadius: 24 }}>
      <div className="team-card-accent" />
      <div className="team-card-head">
        <div className="team-card-name">
          {team.flag
            ? (
              <img
                className="team-flag-img" src={team.flag} alt="" loading="lazy" decoding="async"
                role="button" tabIndex={0} title="نمایش کامل پرچم"
                onClick={() => onFlag && onFlag(team.flag, team.name)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onFlag && onFlag(team.flag, team.name); } }}
              />
            )
            : <span className="team-emoji">{team.hasStates ? <Flag /> : <Shield />}</span>}
          <span>{team.name}</span>
        </div>
        <span className={'team-card-badge' + (isFull ? ' full-badge' : '') + (team.hasStates ? ' state' : '')}>{memberCount} نفر</span>
      </div>
      <TeamLimit count={memberCount} max={MAX_MEMBERS} />
      <div className="team-card-body">
        {team.hasStates && team.states ? team.states.map((state, i) => (
          <Glass className="state-block" key={i} style={{ borderRadius: 14 }}>
            <div className="state-block-title">
              {state.flag ? (
                <img
                  className="state-flag-img" src={state.flag} alt=""
                  role="button" tabIndex={0} title="نمایش کامل پرچم"
                  onClick={() => onFlag && onFlag(state.flag, state.name)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onFlag && onFlag(state.flag, state.name); } }}
                />
              ) : <Flag />} {state.name}
            </div>
            {(state.members || []).map((m, j) => (
              <div className={'member-row' + (m.isLeader ? ' leader' : '')} key={j}>
                <span className="member-name">
                  {m.isLeader ? <span className="member-crown"><Crown /></span> : null}{m.name}
                </span>
              </div>
            ))}
          </Glass>
        )) : (team.members || []).map((m, j) => (
          <div className={'member-row' + (m.isLeader ? ' leader' : '')} key={j}>
            <span className="member-name">
              {m.isLeader ? <span className="member-crown"><Crown /></span> : null}{m.name}
            </span>
          </div>
        ))}
      </div>
    </Glass>
  );
}
