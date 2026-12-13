import React, { useEffect, useRef, useState } from 'react';
import { Modal, Button, Input, SegmentedControl, Glass } from 'glisse';
import {
  Check, Copy, Crown, Download, Gamepad, ImageIcon, Key, Lock, Rocket, Shield, Trash, User, UserPlus, Users
} from './icons.jsx';
import { toFa, faDate, nxAuth, downscaleFlag } from './nx.js';
import HeightBox from './HeightBox.jsx';
import useDismiss from './useDismiss.js';

export default function Modals({
  modal, setModal, status, liveConfig, nxToast,
  reloadTeamsUI, refreshAccountState,
  myProfile, myTeam, lastProfileError, liveTeams
}) {
  // deliberate outside-taps dismiss; stray clicks that merely land on the
  // scrim (menu selects, mis-taps during height animations) never do
  const allowDismiss = useDismiss();
  const close = () => setModal(null);
  const dismiss = () => { if (allowDismiss()) setModal(null); };
  return (
    <>
      <ConnectModal open={modal === 'connect'} onClose={close} onDismiss={dismiss} status={status} />
      <McDownloadModal open={modal === 'mcdownload'} onClose={close} onDismiss={dismiss} status={status} />
      <AuthModal
        open={modal === 'auth'} onClose={close} onDismiss={dismiss} liveConfig={liveConfig}
        nxToast={nxToast} reloadTeamsUI={reloadTeamsUI} />
      <TeamModal
        open={modal === 'team'} onClose={close} onDismiss={dismiss} liveConfig={liveConfig}
        nxToast={nxToast} reloadTeamsUI={reloadTeamsUI} />
      <ProfileModal
        open={modal === 'profile'} onClose={close} onDismiss={dismiss}
        myProfile={myProfile} myTeam={myTeam} lastProfileError={lastProfileError}
        liveTeams={liveTeams} nxToast={nxToast} refreshAccountState={refreshAccountState} />
      <RecoveryModal
        open={modal === 'recovery'} onClose={close} onDismiss={dismiss}
        nxToast={nxToast} reloadTeamsUI={reloadTeamsUI} />
    </>
  );
}

function Field({ label, icon, children }) {
  return (
    <div className="field">
      <label className={'field-label' + (icon ? ' key' : '')}>{icon}{label}</label>
      {children}
    </div>
  );
}

function ErrorBox({ msg, ok }) {
  if (!msg) return null;
  return (
    <Glass
      className={'auth-error' + (ok ? ' ok' : '')}
      tint={ok ? 'rgba(34,197,94,0.14)' : 'rgba(239,68,68,0.14)'}
      style={{ borderRadius: 14 }}
    >{msg}</Glass>
  );
}

/* ==================== Connect ==================== */
function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      icon={copied ? <Check /> : <Copy />}
      onClick={() => {
        const done = () => { setCopied(true); setTimeout(() => setCopied(false), 1500); };
        const fallback = () => {
          // non-secure contexts: select the text and use execCommand
          try {
            const el = document.createElement('div');
            el.textContent = text;
            el.style.cssText = 'position:fixed;opacity:0;';
            document.body.appendChild(el);
            const range = document.createRange();
            range.selectNode(el);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
            document.execCommand('copy');
            sel.removeAllRanges();
            document.body.removeChild(el);
          } catch (e) {}
          done();
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(fallback);
        } else { fallback(); }
      }}
    >{copied ? 'کپی شد!' : 'کپی'}</Button>
  );
}

function ConnectModal({ open, onClose, status , onDismiss }) {
  return (
    <Modal open={open} onOpenChange={(o) => { if (!o) (onDismiss || onClose)(); }} title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Gamepad /> اتصال به سرور</span>}>
      <Glass className="modal-address" style={{ borderRadius: 16, padding: '13px 16px' }}>
        <span className="modal-address-label">جاوا ادیشن</span>
        <span className="modal-address-value">{status.javaAddress}</span>
        <CopyButton text={status.javaAddress} />
      </Glass>
      <Glass className="modal-address" style={{ borderRadius: 16, padding: '13px 16px' }}>
        <span className="modal-address-label">بدراک ادیشن</span>
        <span className="modal-address-value">{status.bedrockAddress}</span>
        <CopyButton text={status.bedrockAddress} />
      </Glass>
      <div className="port-line">پورت: <b>{status.bedrockPort}</b></div>
      <a
        href={'minecraft://?addExternalServer=Netheraxia|' + status.javaAddress}
        className="modal-bedrock-btn"
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9,
          width: '100%', padding: 15, borderRadius: 14,
          background: 'linear-gradient(135deg, #7c3aed, #a855f7 45%, #d946ef)',
          color: '#fff', fontFamily: 'var(--font-main)', fontSize: '14.5px',
          fontWeight: 900, textDecoration: 'none'
        }}
      ><Rocket /> ورود مستقیم (بدراک)</a>
      <div className="modal-sub">با کلیک، بازی باز شده و به سرور متصل می‌شوید</div>
    </Modal>
  );
}

/* ==================== Auth (login / register) ==================== */
function AuthModal({ open, onClose, liveConfig, nxToast, reloadTeamsUI , onDismiss }) {
  const [tab, setTab] = useState('login');
  const [err, setErr] = useState(null);      // {msg, ok}
  const [loginId, setLoginId] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [regUser, setRegUser] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPass, setRegPass] = useState('');
  const [hint, setHint] = useState({ cls: 'field-hint', text: '۳ تا ۱۶ کاراکتر؛ حروف انگلیسی، عدد و _' });
  const [busy, setBusy] = useState(false);
  const [regClosed, setRegClosed] = useState(false);
  const timerRef = useRef(null);

  // registration lock (refreshed when the register tab opens)
  useEffect(() => {
    let alive = true;
    if (open && tab === 'register') {
      (async () => {
        let cfg = liveConfig;
        if (!cfg && nxAuth() && nxAuth().isConfigured && nxAuth().isConfigured()) {
          try { cfg = await nxAuth().getConfig(); } catch (e) {}
        }
        if (alive) setRegClosed(!!(cfg && cfg.registration_open === false));
      })();
    }
    return () => { alive = false; };
  }, [open, tab, liveConfig]);

  // live username check
  const onUserChange = (v) => {
    setRegUser(v);
    clearTimeout(timerRef.current);
    const val = v.trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(val)) {
      setHint({
        cls: 'field-hint' + (val ? ' bad' : ''),
        text: val ? 'فقط حروف انگلیسی، عدد و _ (۳ تا ۱۶ کاراکتر)' : '۳ تا ۱۶ کاراکتر؛ حروف انگلیسی، عدد و _'
      });
      return;
    }
    setHint({ cls: 'field-hint', text: 'در حال بررسی...' });
    timerRef.current = setTimeout(async () => {
      try {
        const free = await nxAuth().checkUsername(val);
        setHint({
          cls: 'field-hint ' + (free ? 'ok' : 'bad'),
          text: free ? 'این نام آزاد است' : 'این نام قبلاً گرفته شده',
          icon: free ? 'check' : 'x'
        });
      } catch (e) { setHint({ cls: 'field-hint', text: '' }); }
    }, 450);
  };

  const doLogin = async () => {
    if (busy) return; setBusy(true);
    try {
      await nxAuth().signIn(loginId, loginPass);
      onClose();
      setLoginPass('');
      await reloadTeamsUI();
      nxToast('خوش اومدی به ندرکسیا' + (loginId ? '، ' + loginId : '') + '!', 'welcome', 'خوش‌آمدی');
    } catch (e) { setErr({ msg: e.message }); }
    finally { setBusy(false); }
  };

  const doRegister = async () => {
    if (busy) return; setBusy(true);
    try {
      const res = await nxAuth().signUp({ username: regUser, email: regEmail, password: regPass });
      if (res.session) {
        onClose();
        await reloadTeamsUI();
        nxToast('حساب ساخته شد و وارد شدی؛ خوش اومدی به ندرکسیا!', 'welcome', 'خوش‌آمدی');
      } else {
        setErr({ msg: 'حساب ساخته شد. لینک تأیید به ایمیلت فرستاده شد؛ بعد از تأیید وارد شو.', ok: true });
        setTab('login');
      }
    } catch (e) { setErr({ msg: e.message }); }
    finally { setBusy(false); }
  };

  const doForgot = async () => {
    const id = loginId.trim();
    if (!id) { setErr({ msg: 'اول ایمیل حسابت را در کادر بالا بنویس.' }); return; }
    if (id.indexOf('@') === -1) {
      setErr({ msg: 'برای بازیابی رمز باید ایمیل حسابت را بنویسی (نه نام ماینکرفت).' });
      return;
    }
    try {
      await nxAuth().resetPassword(id);
      setErr({ msg: 'لینک بازیابی به ایمیلت فرستاده شد. اگر نبود، پوشه‌ی اسپم را ببین.', ok: true });
    } catch (e) { setErr({ msg: e.message }); }
  };

  return (
    <Modal
      open={open} onOpenChange={(o) => { if (!o) { (onDismiss || onClose)(); setErr(null); } }}
      title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        {tab === 'login' ? <><Gamepad /> ورود به حساب</> : <><UserPlus /> ساخت حساب جدید</>}
      </span>}
      footer={<div className="modal-actions">
        {tab === 'login'
          ? <Button variant="filled" loading={busy} onClick={doLogin}>ورود</Button>
          : <Button variant="filled" loading={busy} disabled={regClosed} onClick={doRegister}>ساخت حساب</Button>}
      </div>}
    >
      {/* dir="ltr": the thumb positions physically (translateX); the order
          keeps ورود on the right as in the RTL page. */}
      <SegmentedControl
        dir="ltr"
        aria-label="نوع ورود"
        items={[
          { value: 'register', label: regClosed ? 'ثبت‌نام (بسته)' : 'ثبت‌نام' },
          { value: 'login', label: 'ورود' }
        ]}
        value={tab}
        onValueChange={(v) => { setTab(v); setErr(null); }}
      />
      <HeightBox>
      <div style={{ height: 18 }} />
      <ErrorBox msg={err && err.msg} ok={err && err.ok} />

      {tab === 'login' ? (
        <>
          <Field label="نام ماینکرفت یا ایمیل">
            <Input value={loginId} onValueChange={setLoginId} placeholder="Steve یا steve@mail.com" autoComplete="username" />
          </Field>
          <Field label="رمز عبور">
            <Input type="password" value={loginPass} onValueChange={setLoginPass} placeholder="••••••••" autoComplete="current-password" />
          </Field>
          <div className="auth-switch">
            رمز را فراموش کردی؟ <span className="auth-link" onClick={doForgot}>بازیابی رمز</span>
          </div>
        </>
      ) : (
        <>
          {regClosed ? (
            <Glass className="reg-closed-note" tint="rgba(245,158,11,0.14)" style={{ borderRadius: 14 }}>
              <Lock /> <b>ثبت‌نام در حال حاضر بسته است.</b><br />
              مدیر سرور ثبت‌نام بازیکن جدید را موقتاً غیرفعال کرده است.
              اگر از قبل حساب داری، از تب «ورود» وارد شو.
            </Glass>
          ) : null}
          <Field label="نام ماینکرافت" icon={<User />}>
            <Input value={regUser} onValueChange={onUserChange} placeholder="Steve" maxLength={16} autoComplete="username" disabled={regClosed} />
            <Glass className="reg-wl-note" tint="rgba(var(--accent-rgb), 0.12)" style={{ borderRadius: 14 }}>
              <Shield />
              <span><b>این نام باید دقیقاً نام اکانت ماینکرافتت باشد.</b> نامی که اینجا وارد می‌کنی در <b>وایت‌لیست سرور</b> ثبت می‌شود و ورود به سرور فقط با همین نام امکان‌پذیر است؛ در وارد کردن آن دقت کن.</span>
            </Glass>
            <div className={hint.cls}>{hint.text}</div>
          </Field>
          <Field label="ایمیل">
            <Input type="email" value={regEmail} onValueChange={setRegEmail} placeholder="steve@mail.com" autoComplete="email" disabled={regClosed} />
          </Field>
          <Field label="رمز عبور">
            <Input type="password" value={regPass} onValueChange={setRegPass} placeholder="حداقل ۶ کاراکتر" autoComplete="new-password" disabled={regClosed} />
          </Field>
          <div className="auth-switch">با ثبت‌نام، قوانین سرور را می‌پذیری.</div>
        </>
      )}
      </HeightBox>
    </Modal>
  );
}

/* ==================== Download Minecraft ==================== */
function McDownloadModal({ open, onClose, status , onDismiss }) {
  const st = status || {};
  const link = st.mcDownloadLink || 'https://www.minecraft.net/download';
  const title = st.mcDownloadTitle || 'دانلود ماینکرافت';
  const text = st.mcDownloadText || '';
  return (
    <Modal
      open={open} onOpenChange={(o) => { if (!o) (onDismiss || onClose)(); }}
      title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Download /> {title}</span>}
      footer={<div className="modal-actions">
        <Button variant="filled" icon={<Rocket />} onClick={() => window.open(link, '_blank', 'noopener')}>دانلود</Button>
        <Button onClick={onClose}>بستن</Button>
      </div>}
    >
      <img className="mc-modal-logo" src="images/minecraft-block.png" alt="Minecraft" width={112} height={112} />
      {text ? (
        <div className="mc-modal-desc">
          {text.split('\n').map((line, i) => <p key={i}>{line || '\u00A0'}</p>)}
        </div>
      ) : null}
    </Modal>
  );
}

/* ==================== Create team ==================== */
function TeamModal({ open, onClose, liveConfig, nxToast, reloadTeamsUI , onDismiss }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [emoji, setEmoji] = useState('🛡️');
  const [flag, setFlag] = useState(null);       // pending data URL
  const [hint, setHint] = useState({ cls: 'field-hint', text: 'یا به‌جای عکس، یک ایموji بنویس:' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const onFile = async (f) => {
    if (!f) return;
    setHint({ cls: 'field-hint', text: 'در حال پردازش تصویر...' });
    try {
      const dataUrl = await downscaleFlag(f, 256);
      setFlag(dataUrl);
      const kb = Math.round(dataUrl.length / 1024);
      setHint({ cls: 'field-hint ok', text: 'آماده شد (' + toFa(kb) + ' کیلوبایت)' });
    } catch (e) {
      setFlag(null);
      setHint({ cls: 'field-hint bad', text: e.message });
    }
  };

  const submit = async () => {
    if (busy) return; setBusy(true);
    try {
      await nxAuth().createTeam({
        name, description: desc,
        emoji: emoji.trim() || '🛡️',
        flag
      });
      onClose();
      setName(''); setDesc(''); setFlag(null); setEmoji('🛡️');
      setHint({ cls: 'field-hint', text: 'یا به‌جای عکس، یک ایموji بنویس:' });
      await reloadTeamsUI();
      const warn = nxAuth().takeWarning && nxAuth().takeWarning();
      nxToast(warn || 'تیمت ساخته شد!', warn ? 'error' : 'success');
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  return (
    <Modal
      open={open} onOpenChange={(o) => { if (!o) { (onDismiss || onClose)(); setErr(null); } }}
      title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Users /> ساخت تیم جدید</span>}
      footer={<div className="modal-actions"><Button variant="filled" loading={busy} onClick={submit}>ساخت تیم</Button></div>}
    >
      <HeightBox>
      <ErrorBox msg={err} />
      <Field label="نام تیم">
        <Input value={name} onValueChange={setName} placeholder="مثلاً: شوالیه‌های نتر" maxLength={24} />
      </Field>
      <Field label="توضیح کوتاه (اختیاری)">
        <Input value={desc} onValueChange={setDesc} placeholder="تیم ما اهل ساخت‌وساز است" maxLength={120} />
      </Field>
      <div className="field">
        <label className="field-label">پرچم تیم</label>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{
            width: 72, height: 72, borderRadius: 16, display: 'flex',
            alignItems: 'center', justifyContent: 'center', fontSize: 30,
            background: 'rgba(var(--accent-rgb), 0.12)', overflow: 'hidden', flexShrink: 0
          }}>
            {flag ? <img src={flag} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (emoji || '🛡️')}
          </div>
          <div style={{ flex: 1, minWidth: 180 }}>
            <input
              ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }}
              onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; onFile(f); }}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <Button size="sm" icon={<ImageIcon />} onClick={() => fileRef.current && fileRef.current.click()}>آپلود عکس پرچم</Button>
              {flag ? (
                <Button size="sm" icon={<Trash />} onClick={() => {
                  setFlag(null);
                  setHint({ cls: 'field-hint', text: 'یا به‌جای عکس، یک ایموji بنویس:' });
                }}>حذف عکس</Button>
              ) : null}
            </div>
            <div className={hint.cls}>{hint.text}</div>
            {!flag ? (
              <Input
                value={emoji} onValueChange={(v) => setEmoji(v)}
                placeholder="🛡️" maxLength={4}
                style={{ textAlign: 'center', fontSize: 20, marginTop: 6 }}
              />
            ) : null}
          </div>
        </div>
      </div>
      <div className="auth-switch">تو کاپیتان این تیم می‌شوی و اولین عضو آن خواهی بود.</div>
          </HeightBox>
    </Modal>
  );
}

/* ==================== Profile ==================== */
function ProfileModal({ open, onClose, myProfile, myTeam, lastProfileError, liveTeams, nxToast, refreshAccountState , onDismiss }) {
  const [newPass, setNewPass] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setNewPass(''); setErr(lastProfileError ? { msg: lastProfileError } : null);
      refreshAccountState().then(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const savePass = async () => {
    if (busy) return; setBusy(true);
    try {
      await nxAuth().updatePassword(newPass);
      setNewPass('');
      setErr({ msg: 'رمز عبور با موفقیت عوض شد.', ok: true });
    } catch (e) { setErr({ msg: e.message }); }
    finally { setBusy(false); }
  };

  const name = myProfile ? (myProfile.mc_username || '—') : 'در حال بارگذاری...';
  const uid = nxAuth() && nxAuth().user() ? nxAuth().user().id : null;
  const team = (liveTeams || []).find((t) => myTeam && t.id === myTeam.team_id);
  const members = team && Array.isArray(team.members) ? team.members.filter(Boolean) : null;

  return (
    <Modal
      open={open} onOpenChange={(o) => { if (!o) (onDismiss || onClose)(); }}
      title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><User /> پروفایل من</span>}
      footer={<div className="modal-actions">
        <Button variant="filled" loading={busy} onClick={savePass}>ذخیره رمز جدید</Button>
      </div>}
    >
      <HeightBox>
      <Glass className="profile-head" style={{ borderRadius: 18, padding: 16 }}>
        <div className="profile-avatar">{myProfile && myProfile.mc_username ? String(myProfile.mc_username).charAt(0).toUpperCase() : '…'}</div>
        <div className="profile-ident">
          <div className="profile-name">{name}</div>
          <div className="profile-mail">{myProfile ? myProfile.email || '' : ''}</div>
          <div style={{ marginTop: 6 }}>
            {myProfile && myProfile.is_admin ? <span className="profile-badge gold">مدیر سرور</span> : null}
            {myProfile && myProfile.is_banned ? <span className="profile-badge">مسدود</span> : null}
            {myTeam && myTeam.is_leader ? <span className="profile-badge gold"><Crown /> کاپیتان</span> : null}
          </div>
        </div>
      </Glass>

      <div className="profile-grid">
        <Glass className="profile-stat" style={{ borderRadius: 14 }}>
          <div className="profile-stat-label">تیم</div>
          <div className="profile-stat-value">{myTeam ? myTeam.team_name : myProfile ? 'بدون تیم' : '—'}</div>
        </Glass>
        <Glass className="profile-stat" style={{ borderRadius: 14 }}>
          <div className="profile-stat-label">نقش</div>
          <div className="profile-stat-value">{myTeam ? (myTeam.is_leader ? 'کاپیتان' : 'عضو') : '—'}</div>
        </Glass>
        <Glass className="profile-stat" style={{ borderRadius: 14 }}>
          <div className="profile-stat-label">عضویت از</div>
          <div className="profile-stat-value">{myProfile ? faDate(myProfile.created_at) : '—'}</div>
        </Glass>
        <Glass className="profile-stat" style={{ borderRadius: 14 }}>
          <div className="profile-stat-label">هم‌تیمی‌ها</div>
          <div className="profile-stat-value">{members ? toFa(Math.max(0, members.length - 1)) + ' نفر' : '—'}</div>
        </Glass>
      </div>

      {members ? (
        <>
          <div className="profile-sec-title"><Users /> اعضای تیم</div>
          <div className="profile-members">
            {members.map((m) => (
              <Glass className={'profile-member' + (m.user_id === uid ? ' me' : '')} style={{ borderRadius: 999 }} key={m.user_id}>
                {m.is_leader ? <Crown /> : <User />} {m.name}
              </Glass>
            ))}
          </div>
        </>
      ) : null}

      <div className="profile-divider" />
      <div className="profile-sec">
        <div className="profile-sec-title"><Key /> تغییر رمز عبور</div>
        <ErrorBox msg={err && err.msg} ok={err && err.ok} />
        <Field label="رمز عبور جدید">
          <Input type="password" value={newPass} onValueChange={setNewPass} placeholder="حداقل ۶ کاراکتر" autoComplete="new-password" />
        </Field>
      </div>
          </HeightBox>
    </Modal>
  );
}

/* ==================== Recovery (set a new password) ==================== */
function RecoveryModal({ open, onClose, nxToast, reloadTeamsUI , onDismiss }) {
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (p1 !== p2) { setErr({ msg: 'دو رمز یکسان نیستند.' }); return; }
    if (p1.length < 6) { setErr({ msg: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' }); return; }
    if (busy) return; setBusy(true);
    try {
      await nxAuth().updatePassword(p1);
      onClose();
      await reloadTeamsUI();
      nxToast('رمز عبور عوض شد. حالا وارد شو!', 'success', 'انجام شد');
    } catch (e) { setErr({ msg: e.message }); }
    finally { setBusy(false); }
  };

  return (
    <Modal
      open={open} onOpenChange={(o) => { if (!o) (onDismiss || onClose)(); }}
      title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Lock /> انتخاب رمز عبور جدید</span>}
      footer={<div className="modal-actions"><Button variant="filled" loading={busy} onClick={submit}>ثبت رمز جدید</Button></div>}
    >
      <HeightBox>
      <ErrorBox msg={err && err.msg} />
      <p className="modal-lead">لینک بازیابی تأیید شد. حالا یک رمز عبور جدید انتخاب کن.</p>
      <Field label="رمز عبور جدید">
        <Input type="password" value={p1} onValueChange={setP1} placeholder="حداقل ۶ کاراکتر" autoComplete="new-password" />
      </Field>
      <Field label="تکرار رمز عبور">
        <Input type="password" value={p2} onValueChange={setP2} placeholder="دوباره وارد کن" autoComplete="new-password" />
      </Field>
          </HeightBox>
    </Modal>
  );
}
