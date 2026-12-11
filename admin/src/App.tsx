import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import {
  Bell, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, CircleHelp,
  ClipboardCheck, Cloud, Coins, Database, FileCheck2, FileClock, Gauge, HeartPulse,
  LayoutDashboard, Leaf, LockKeyhole, LogOut, MapPin, Menu, Monitor, Package,
  Search, Settings, Shield, ShieldCheck, Sparkles, Users, X, Youtube, type LucideIcon
} from "lucide-react";
import { api, apiConfigured, verifyAdminSession, type AdminSession } from "./api";
import { auth, firebaseConfigured, authPersistenceReady, completeGoogleRedirect, friendlyFirebaseError, sendAdminPasswordReset, sendVerificationEmail, refreshVerifiedUser, signInWithEmail, signInWithGoogle } from "./firebase";
import ParentAccessCenter from "./ParentAccessCenter";

type Section = {
  id: string; label: string; group: string; icon: LucideIcon; endpoint: string; description: string;
};
const sections: Section[] = [
  {id:"overview",label:"Overview",group:"Workspace",icon:LayoutDashboard,endpoint:"/api/admin/overview",description:"Live activity, evidence flow and connected-device health."},
  {id:"proofs",label:"Proof management",group:"Workspace",icon:FileCheck2,endpoint:"/api/admin/proofs",description:"Review original evidence, AI decisions and points-ledger linkage."},
  {id:"assistant",label:"AI assistant",group:"Workspace",icon:Sparkles,endpoint:"/api/admin/assistant",description:"Gemma conversations, model health and tool execution history."},
  {id:"points",label:"Points & rewards",group:"Management",icon:Coins,endpoint:"/api/admin/points",description:"Inspect the authoritative points ledger and adjustments."},
  {id:"marketplace",label:"Marketplace",group:"Management",icon:Package,endpoint:"/api/admin/marketplace",description:"Manage packages, prices, availability and redemption history."},
  {id:"locations",label:"Locations",group:"Management",icon:MapPin,endpoint:"/api/admin/locations",description:"Registered places, coordinates and geofence policies."},
  {id:"platforms",label:"Social & music",group:"Management",icon:Youtube,endpoint:"/api/admin/policies/platform-access",description:"Platform allow/block policies and temporary entitlements."},
  {id:"devices",label:"PC & Android",group:"Management",icon:Monitor,endpoint:"/api/admin/devices",description:"Device heartbeats, permissions, commands and sync health."},
  {id:"health",label:"Diet & health",group:"Management",icon:HeartPulse,endpoint:"/api/admin/health",description:"Food, hydration, workouts, sleep and wearable data."},
  {id:"bookings",label:"Prebooking",group:"Management",icon:CalendarDays,endpoint:"/api/admin/bookings",description:"Travel, movie, exam and activity bookings."},
  {id:"attendance",label:"Hourly attendance",group:"Management",icon:ClipboardCheck,endpoint:"/api/admin/attendance",description:"Hourly slots, attendance evidence and eligible points."},
  {id:"statistics",label:"Statistics",group:"Insights",icon:Gauge,endpoint:"/api/admin/statistics",description:"Daily, weekly and monthly performance analytics."},
  {id:"family-access",label:"Family access",group:"Security",icon:Users,endpoint:"/api/parent-access",description:"Request verified access to the student account and manage consent links."},
  {id:"notifications",label:"Notifications",group:"Insights",icon:Bell,endpoint:"/api/admin/notifications",description:"Delivery status and important activity alerts."},
  {id:"audit",label:"Audit logs",group:"Security",icon:FileClock,endpoint:"/api/admin/audit",description:"Privileged actions, policy changes and decisions."},
  {id:"settings",label:"Settings",group:"Security",icon:Settings,endpoint:"/api/admin/settings",description:"Trusted administrators, roles, policies and integrations."}
];

function AuthScreen({error,busy,success,onEmail,onGoogle,onReset}:{error:string;busy:boolean;success:string;onEmail:(email:string,password:string)=>void;onGoogle:()=>void;onReset:(email:string)=>void}) {
  const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
  return <main className="auth-layout">
    <section className="auth-story">
      <div className="brand"><span className="brand-icon"><ShieldCheck/></span><span>Strict<span>Records</span></span></div>
      <p className="kicker">ADMIN & PARENT CONTROL</p>
      <h1>Every routine.<br/><i>One clear view.</i></h1>
      <p className="story-copy">A secure workspace for evidence, schedules, rewards and connected devices — built around the StrictRecords forest-green identity.</p>
      <div className="story-points"><span><CheckCircle2/> Evidence integrity</span><span><Monitor/> Device oversight</span><span><Shield/> Auditable controls</span></div>
    </section>
    <section className="auth-panel">
      <div className="panel-head"><span className="kicker">SECURE SIGN IN</span><h2>Welcome back</h2><p>Use an authorized administrator or parent account.</p></div>
      {!firebaseConfigured&&<div className="alert warning"><Cloud/> Firebase web configuration is missing. Add the variables listed in <code>admin/.env.example</code>.</div>}
      <button className="google-button" disabled={!firebaseConfigured||busy} onClick={onGoogle}><b className="google-g">G</b> Continue with Google</button>
      <div className="separator"><span/>or use email<span/></div>
      <form onSubmit={e=>{e.preventDefault();onEmail(email,password)}}>
        <label>Email address<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="admin@example.com" required/></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password" required/></label>
        <button className="primary" disabled={!firebaseConfigured||busy||!email||!password}>{busy?"Signing in…":"Sign in securely"}</button>
      </form>
      <button type="button" className="text-button" disabled={!firebaseConfigured||busy||!email.trim()} onClick={()=>onReset(email)}>Forgot password? Send reset email</button>
      {success&&<div className="alert success">{success}</div>}
      {error&&<div className="alert danger">{error}</div>}
      <p className="fineprint"><LockKeyhole/> Firebase confirms identity; StrictRecords server authorization grants management access.</p>
    </section>
  </main>;
}

function EmptyState({icon:Icon,title,text,endpoint}:{icon:LucideIcon;title:string;text:string;endpoint:string}) {
  return <div className="empty-state"><span><Icon/></span><h3>{title}</h3><p>{text}</p><code>{endpoint}</code></div>;
}
function VerifyEmailScreen({user,onResend,onCheck,onLogout}:{user:User;onResend:()=>Promise<void>;onCheck:()=>Promise<void>;onLogout:()=>void}) {
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const run=async(action:()=>Promise<void>,success:string)=>{
    setBusy(true);setError("");setNotice("");
    try{await action();setNotice(success);}
    catch(e){setError(friendlyFirebaseError(e));}
    finally{setBusy(false);}
  };
  return <div className="gate"><div className="gate-box">
    <span className="brand-icon"><ShieldCheck/></span>
    <p className="kicker">EMAIL VERIFICATION REQUIRED</p>
    <h1>Verify your email before parent access</h1>
    <p>We signed you in as <b>{user.email}</b>. StrictRecords requires a verified email before you can request parent access, approve a request or view a linked account.</p>
    <div className="alert warning"><Cloud/> Open the verification link sent by Firebase, then return here and select “I have verified”.</div>
    {notice&&<div className="alert success">{notice}</div>}
    {error&&<div className="alert danger">{error}</div>}
    <button className="primary" disabled={busy} onClick={()=>void run(onResend,"Verification email sent. Check your inbox and spam folder.")}>{busy?"Please wait…":"Resend verification email"}</button>
    <button className="secondary" disabled={busy} onClick={()=>void run(onCheck,"Email verified. Loading your account permissions…")}>I have verified — check again</button>
    <button className="text-button" disabled={busy} onClick={onLogout}>Sign out</button>
  </div></div>;
}

export default function App() {
  const [user,setUser]=useState<User|null>(null);
  const [role,setRole]=useState<AdminSession|null>(null);
  const [authReady,setAuthReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");
  const [section,setSection]=useState("overview");
  const [drawer,setDrawer]=useState(false);
  const [query,setQuery]=useState("");
  const [payload,setPayload]=useState<Record<string,unknown>|null>(null);
  const [loadError,setLoadError]=useState("");
  const [loading,setLoading]=useState(false);
  const [light,setLight]=useState(false);

  useEffect(()=>{
    const firebaseAuth=auth;
    if(!firebaseAuth){setAuthReady(true);return;}
    let active=true;
    let unsubscribe:(()=>void)|null=null;
    const start=async()=>{
      try{
        await authPersistenceReady;
        await completeGoogleRedirect();
      }catch(e){
        if(active)setError(friendlyFirebaseError(e));
      }
      if(!active)return;
      unsubscribe=onAuthStateChanged(firebaseAuth,async current=>{
        if(!active)return;
        setAuthReady(false);
        setUser(current);
        setRole(null);
        setError("");
        setSuccess("");
        if(current&&apiConfigured){
          try{
            // The APK may have just assigned OWNER custom claims. Force-refresh so the web
            // portal sees the newly assigned server-side role without requiring sign-out.
            const token=await current.getIdToken(true);
            const verified=await verifyAdminSession(token);
            if(active)setRole(verified);
          }catch(e){
            if(active)setError(e instanceof Error?e.message:"Administrator role could not be verified.");
          }
        }else if(current&&!apiConfigured){
          setError("Firebase sign-in succeeded, but the secure StrictRecords admin HTTPS API is not configured.");
        }
        if(active)setAuthReady(true);
      },e=>{
        if(active){setError(friendlyFirebaseError(e));setAuthReady(true);}
      });
    };
    void start();
    return ()=>{active=false;unsubscribe?.();};
  },[]);

  const active=sections.find(s=>s.id===section)??sections[0];
  useEffect(()=>{
    if(!user||!role||!apiConfigured||section==="family-access")return;
    let alive=true;
    setPayload(null);setLoadError("");setLoading(true);
    user.getIdToken().then(token=>api<Record<string,unknown>>(active.endpoint,token))
      .then(value=>{if(alive)setPayload(value);})
      .catch(e=>{if(alive)setLoadError(e instanceof Error?e.message:"Service unavailable.");})
      .finally(()=>{if(alive)setLoading(false);});
    return ()=>{alive=false;};
  },[user,role,active.endpoint,section]);

  const emailLogin=async(email:string,password:string)=>{
    if(!auth)return;setBusy(true);setError("");setSuccess("");
    try{await signInWithEmail(email,password);}
    catch(e){setError(friendlyFirebaseError(e));}
    finally{setBusy(false);}
  };
  const googleLogin=async()=>{
    if(!auth)return;setBusy(true);setError("");setSuccess("");
    try{await signInWithGoogle();}
    catch(e){setError(friendlyFirebaseError(e));setBusy(false);}
  };
  const resetPassword=async(email:string)=>{
    if(!auth)return;setBusy(true);setError("");setSuccess("");
    try{await sendAdminPasswordReset(email);setSuccess("If this email belongs to a Firebase account, a password reset link has been sent.");}
    catch(e){setError(friendlyFirebaseError(e));}
    finally{setBusy(false);}
  };
  const logout=async()=>{if(auth)await signOut(auth);setUser(null);setRole(null);setError("");};

  if(!authReady)return <div className="boot"><span className="spinner"/>Preparing secure workspace…</div>;
  if(!user)return <AuthScreen error={error} busy={busy} success={success} onEmail={emailLogin} onGoogle={googleLogin} onReset={resetPassword}/>;
  if(!user.emailVerified)return <VerifyEmailScreen user={user} onResend={()=>sendVerificationEmail(user)} onCheck={async()=>{const verified=await refreshVerifiedUser(user);if(!verified)throw new Error("Firebase still reports this email as unverified. Open the latest verification email and try again.");const next=await verifyAdminSession(await user.getIdToken(true));setRole(next);}} onLogout={logout}/>;
  if(!role)return <div className="gate"><div className="gate-box"><span className="brand-icon"><ShieldCheck/></span><p className="kicker">IDENTITY VERIFIED · SERVER SETUP REQUIRED</p><h1>Parent access is not configured yet</h1><p>Signed in as <b>{user.email}</b>. Your email is verified, but the secure Firebase Admin service must be configured before requests can be created or approved.</p><div className="alert warning"><Cloud/> {error||"Add FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY to Vercel, then redeploy."}</div><p className="muted">After the server is configured, ordinary verified accounts can request or approve parent access here. No admin role is granted by signing in alone.</p><button className="secondary" onClick={logout}><LogOut/> Sign out</button></div></div>;
  if(role.role==="USER"||role.role==="PARENT"){
    const refreshSession=async()=>{const token=await user.getIdToken(true);setRole(await verifyAdminSession(token));};
    return <ParentAccessCenter user={user} session={role} onRefreshSession={refreshSession} onLogout={logout}/>;
  }
  if(!apiConfigured)return <div className="gate"><div className="gate-box"><span className="brand-icon"><Cloud/></span><p className="kicker">BACKEND NOT CONNECTED</p><h1>Secure connection required</h1><p>Firebase authenticated your identity, but VITE_STRICTRECORDS_API_BASE_URL is not configured. The existing SQLite service on your PC cannot be reached by Vercel.</p><button className="secondary" onClick={logout}><LogOut/> Sign out</button></div></div>;

  const groups=Array.from(new Set(sections.map(s=>s.group)));
  const metrics=payload?.metrics&&typeof payload.metrics==="object"?Object.entries(payload.metrics as Record<string,unknown>):[];
  const rows=Array.isArray(payload?.items)?payload.items as Record<string,unknown>[]:[];
  return <div className={light?"app light":"app"}>
    <aside className={drawer?"sidebar open":"sidebar"}>
      <div className="sidebar-brand"><span className="brand-icon"><ShieldCheck/></span><div><b>StrictRecords</b><small>Control centre</small></div><button className="icon-btn close-drawer" onClick={()=>setDrawer(false)}><X/></button></div>
      <div className="profile-chip"><div className="avatar">{(user.displayName||user.email||"A").slice(0,1).toUpperCase()}</div><div className="profile-text"><b>{user.displayName||user.email}</b><small>{role.accountType || role.role} · {role.role} · Authorized</small></div><span className="online-dot"/></div>
      <nav>{groups.map(group=><div className="nav-group" key={group}><p>{group}</p>{sections.filter(s=>s.group===group).map(s=>{const Icon=s.icon;return <button key={s.id} className={section===s.id?"nav-link selected":"nav-link"} onClick={()=>{setSection(s.id);setDrawer(false);}}><Icon/><span>{s.label}</span>{section===s.id&&<i/>}</button>;})}</div>)}</nav>
      <div className="sidebar-foot"><div><ShieldCheck/><span>Server-authorized controls<small>Every change is audited</small></span></div><button className="nav-link" onClick={logout}><LogOut/><span>Sign out</span></button></div>
    </aside>
    <section className="main">
      <header className="topbar"><button className="icon-btn open-drawer" onClick={()=>setDrawer(true)}><Menu/></button><div className="breadcrumbs">Control centre <ChevronRight/> <b>{active.label}</b></div><div className="top-right"><span className="api-chip"><i/> Session verified</span><button className="icon-btn" aria-label="Toggle theme" onClick={()=>setLight(!light)}>{light?"☾":"☼"}</button><button className="icon-btn" aria-label="Notifications"><Bell/></button><div className="user-tag"><div className="avatar tiny">{(user.displayName||user.email||"A").slice(0,1).toUpperCase()}</div>{user.displayName||user.email}<ChevronDown/></div></div></header>
      <main className="page">
        <div className="page-title"><div><p className="kicker">STRICTRECORDS / {active.group.toUpperCase()}</p><h1>{active.label}</h1><p>{active.description}</p></div><div className="page-tools"><div className="search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a section"/></div><span className="today">{new Date().toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"})}</span></div></div>
        {section==="family-access" ? <ParentAccessCenter user={user} session={role} onRefreshSession={async()=>{const token=await user.getIdToken(true);setRole(await verifyAdminSession(token));}} onLogout={logout}/> : <>
        {section==="overview"&&<div className="hero-card"><div><p className="kicker">ADMINISTRATOR OVERVIEW</p><h2>Welcome, {user.displayName?.split(" ")[0]||"there"}.</h2><p>Live operational data from the authoritative StrictRecords backend.</p></div><div className="hero-symbol"><Leaf/></div></div>}
        {loadError&&<div className="alert warning"><Database/><span><b>{active.label} unavailable</b><br/>{loadError}</span></div>}
        {loading?<div className="skeleton-grid">{[1,2,3,4].map(i=><div className="skeleton" key={i}/>)}</div>:section==="overview"&&metrics.length>0?<div className="metrics">{metrics.slice(0,8).map(([key,value])=><div className="metric" key={key}><span>{key.replaceAll("_"," ")}</span><strong>{String(value)}</strong><small>Authoritative backend value</small></div>)}</div>:null}
        {!loading&&!loadError&&section==="overview"&&!metrics.length&&<EmptyState icon={Cloud} title="Waiting for live StrictRecords data" text="The API has not returned overview metrics. No sample totals are inserted into this dashboard." endpoint={active.endpoint}/>}
        {!loading&&!loadError&&section!=="overview"&&<>{rows.length>0?<div className="table-card"><div className="table-wrap"><table><thead><tr>{Object.keys(rows[0]).slice(0,8).map(key=><th key={key}>{key.replaceAll("_"," ")}</th>)}</tr></thead><tbody>{rows.filter(row=>JSON.stringify(row).toLowerCase().includes(query.toLowerCase())).map((row,index)=><tr key={String(row.id??index)}>{Object.values(row).slice(0,8).map((value,index2)=><td key={index2}>{typeof value==="object"?JSON.stringify(value):String(value??"—")}</td>)}</tr>)}</tbody></table></div></div>:<EmptyState icon={active.icon} title="No live records returned" text="This module will display real StrictRecords records once its secure API endpoint is connected. No sample data or unverified controls are shown." endpoint={active.endpoint}/>}</>}
        {section==="overview"&&!loading&&!loadError&&<div className="lower"><div className="surface-card"><div className="card-heading"><div><p className="kicker">ACTIVITY</p><h3>Recent events</h3></div><span className="soft-label">Live records</span></div><div className="empty-row"><CircleHelp/><span>Recent events will appear after the audit feed is connected.</span></div></div><div className="surface-card"><div className="card-heading"><div><p className="kicker">SYSTEM HEALTH</p><h3>Connected services</h3></div></div>{["Gemma model","Windows device","Android device","Evidence pipeline"].map(name=><div className="service-row" key={name}><span><i/>{name}</span><b>Awaiting API</b></div>)}</div></div>}
        </>}
      </main>
      <footer><span>StrictRecords · Secure control workspace</span><span>{role.email} · {role.role}</span></footer>
    </section>
  </div>;
}
