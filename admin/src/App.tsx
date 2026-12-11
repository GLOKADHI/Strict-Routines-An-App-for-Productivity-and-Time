import { useEffect, useState } from "react";
import { getRedirectResult, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signInWithRedirect, signOut, type User } from "firebase/auth";
import {
  Bell, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, CircleHelp,
  ClipboardCheck, Cloud, Coins, Database, FileCheck2, FileClock, Gauge, HeartPulse,
  LayoutDashboard, Leaf, LockKeyhole, LogOut, MapPin, Menu, Monitor, Package,
  Search, Settings, Shield, ShieldCheck, Sparkles, X, Youtube, type LucideIcon
} from "lucide-react";
import { api, apiConfigured, verifyAdminSession, type AdminSession } from "./api";
import { auth, firebaseConfigured, googleProvider } from "./firebase";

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
  {id:"notifications",label:"Notifications",group:"Insights",icon:Bell,endpoint:"/api/admin/notifications",description:"Delivery status and important activity alerts."},
  {id:"audit",label:"Audit logs",group:"Security",icon:FileClock,endpoint:"/api/admin/audit",description:"Privileged actions, policy changes and decisions."},
  {id:"settings",label:"Settings",group:"Security",icon:Settings,endpoint:"/api/admin/settings",description:"Trusted administrators, roles, policies and integrations."}
];

function firebaseAuthCode(error:unknown):string {
  return typeof error==="object"&&error!==null&&"code" in error?String((error as {code?:unknown}).code):"";
}
function firebaseAuthMessage(error:unknown,fallback:string):string {
  const messages:Record<string,string>={
    "auth/invalid-credential":"Email or password is incorrect.",
    "auth/user-not-found":"No account was found for this email.",
    "auth/wrong-password":"Email or password is incorrect.",
    "auth/invalid-email":"Enter a valid email address.",
    "auth/user-disabled":"This account is disabled. Contact your administrator.",
    "auth/too-many-requests":"Too many sign-in attempts. Wait a little and try again.",
    "auth/network-request-failed":"Could not reach Firebase. Check your internet connection and retry.",
    "auth/operation-not-allowed":"This sign-in method is not enabled in Firebase Authentication.",
    "auth/unauthorized-domain":"This website is not authorized in Firebase Authentication. Add its domain in Firebase Console.",
    "auth/popup-closed-by-user":"Google sign-in was closed before it finished.",
    "auth/account-exists-with-different-credential":"This email uses a different sign-in method. Use the provider linked to the account."
  };
  return messages[firebaseAuthCode(error)]||fallback;
}

function AuthScreen({error,notice,busy,onEmail,onGoogle,onReset}:{error:string;notice:string;busy:boolean;onEmail:(email:string,password:string)=>void;onGoogle:()=>void;onReset:(email:string)=>void}) {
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
      <form onSubmit={e=>{e.preventDefault();onEmail(email.trim(),password)}}>
        <label>Email address<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="admin@example.com" required/></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password" required/></label>
        <button className="primary" disabled={!firebaseConfigured||busy||!email.trim()||!password}>{busy?"Signing in…":"Sign in securely"}</button>
      </form>
      <button type="button" className="auth-reset" disabled={!firebaseConfigured||busy||!email.trim()} onClick={()=>onReset(email.trim())}>Forgot password?</button>
      {notice&&<div className="alert success" role="status">{notice}</div>}
      {error&&<div className="alert danger" role="alert">{error}</div>}
      <p className="fineprint"><LockKeyhole/> Firebase confirms identity; StrictRecords server authorization grants management access.</p>
    </section>
  </main>;
}

function EmptyState({icon:Icon,title,text,endpoint}:{icon:LucideIcon;title:string;text:string;endpoint:string}) {
  return <div className="empty-state"><span><Icon/></span><h3>{title}</h3><p>{text}</p><code>{endpoint}</code></div>;
}

export default function App() {
  const [user,setUser]=useState<User|null>(null);
  const [role,setRole]=useState<AdminSession|null>(null);
  const [authReady,setAuthReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [section,setSection]=useState("overview");
  const [drawer,setDrawer]=useState(false);
  const [query,setQuery]=useState("");
  const [payload,setPayload]=useState<Record<string,unknown>|null>(null);
  const [loadError,setLoadError]=useState("");
  const [loading,setLoading]=useState(false);
  const [light,setLight]=useState(false);

  useEffect(()=>{
    if(!auth){setAuthReady(true);return;}
    let active=true;
    setError("");
    const redirectResult=getRedirectResult(auth).catch(e=>{
      if(active)setError(firebaseAuthMessage(e,"Google sign-in could not be completed."));
    });
    const unsubscribe=onAuthStateChanged(auth,async current=>{
      if(!active)return;
      setUser(current);setRole(null);
      if(!current){await redirectResult;if(active)setAuthReady(true);return;}
      setAuthReady(false);
      try {
        const session=await verifyAdminSession(await current.getIdToken());
        if(active)setRole(session);
      } catch(e) {
        if(active)setError(e instanceof Error?e.message:"Administrator role could not be verified.");
      } finally {
        if(active)setAuthReady(true);
      }
    });
    return ()=>{active=false;unsubscribe();};
  },[]);

  const active=sections.find(s=>s.id===section)??sections[0];
  useEffect(()=>{
    if(!user||!role||!apiConfigured)return;
    let alive=true;
    setPayload(null);setLoadError("");setLoading(true);
    user.getIdToken().then(token=>api<Record<string,unknown>>(active.endpoint,token))
      .then(value=>{if(alive)setPayload(value);})
      .catch(e=>{if(alive)setLoadError(e instanceof Error?e.message:"Service unavailable.");})
      .finally(()=>{if(alive)setLoading(false);});
    return ()=>{alive=false;};
  },[user,role,active.endpoint]);

  const emailLogin=async(email:string,password:string)=>{
    if(!auth)return;setBusy(true);setError("");setNotice("");
    try{await signInWithEmailAndPassword(auth,email.trim(),password);}
    catch(e){setError(firebaseAuthMessage(e,"Email sign-in failed. Check your details and try again."));}
    finally{setBusy(false);}
  };
  const googleLogin=async()=>{
    if(!auth)return;setBusy(true);setError("");setNotice("");
    try{await signInWithPopup(auth,googleProvider);}
    catch(e){
      const code=firebaseAuthCode(e);
      if(code==="auth/popup-blocked"||code==="auth/operation-not-supported-in-this-environment"){
        try{await signInWithRedirect(auth,googleProvider);return;}
        catch(redirectError){setError(firebaseAuthMessage(redirectError,"Google redirect sign-in failed. Please retry."));}
      } else {
        setError(firebaseAuthMessage(e,"Google sign-in failed. Please retry."));
      }
    } finally{setBusy(false);}
  };
  const resetPassword=async(email:string)=>{
    if(!auth)return;setBusy(true);setError("");setNotice("");
    try{
      await sendPasswordResetEmail(auth,email.trim());
      setNotice("Password reset email sent. Check your inbox for the secure link.");
    } catch(e) {
      setError(firebaseAuthMessage(e,"Could not send the password reset email. Check the address and retry."));
    } finally{setBusy(false);}
  };
  const logout=async()=>{if(auth)await signOut(auth);setUser(null);setRole(null);setError("");};

  if(!authReady)return <div className="boot"><span className="spinner"/>Preparing secure workspace…</div>;
  if(!user)return <AuthScreen error={error} notice={notice} busy={busy} onEmail={emailLogin} onGoogle={googleLogin} onReset={resetPassword}/>;
  if(!role)return <div className="gate"><div className="gate-box"><span className="brand-icon"><ShieldCheck/></span><p className="kicker">IDENTITY VERIFIED · ROLE NOT VERIFIED</p><h1>Administrator authorization required</h1><p>Signed in as <b>{user.email}</b>. StrictRecords has not verified an OWNER, ADMIN or PARENT role for this account.</p><div className="alert warning"><Cloud/> {apiConfigured?error||"The admin session endpoint did not authorize this account.":"The HTTPS admin API is not configured. The local PC server is not reachable from this hosted site."}</div><p className="muted">Management data and controls remain locked until the trusted backend verifies your role.</p><button className="secondary" onClick={logout}><LogOut/> Sign out</button></div></div>;
  if(!apiConfigured)return <div className="gate"><div className="gate-box"><span className="brand-icon"><Cloud/></span><p className="kicker">BACKEND NOT CONNECTED</p><h1>Secure connection required</h1><p>Firebase authenticated your identity, but VITE_STRICTRECORDS_API_BASE_URL is not configured. The existing SQLite service on your PC cannot be reached by Vercel.</p><button className="secondary" onClick={logout}><LogOut/> Sign out</button></div></div>;

  const groups=Array.from(new Set(sections.map(s=>s.group)));
  const metrics=payload?.metrics&&typeof payload.metrics==="object"?Object.entries(payload.metrics as Record<string,unknown>):[];
  const rows=Array.isArray(payload?.items)?payload.items as Record<string,unknown>[]:[];
  return <div className={light?"app light":"app"}>
    <aside className={drawer?"sidebar open":"sidebar"}>
      <div className="sidebar-brand"><span className="brand-icon"><ShieldCheck/></span><div><b>StrictRecords</b><small>Control centre</small></div><button className="icon-btn close-drawer" onClick={()=>setDrawer(false)}><X/></button></div>
      <div className="profile-chip"><div className="avatar">{(user.displayName||user.email||"A").slice(0,1).toUpperCase()}</div><div className="profile-text"><b>{user.displayName||user.email}</b><small>{role.role} · Authorized</small></div><span className="online-dot"/></div>
      <nav>{groups.map(group=><div className="nav-group" key={group}><p>{group}</p>{sections.filter(s=>s.group===group).map(s=>{const Icon=s.icon;return <button key={s.id} className={section===s.id?"nav-link selected":"nav-link"} onClick={()=>{setSection(s.id);setDrawer(false);}}><Icon/><span>{s.label}</span>{section===s.id&&<i/>}</button>;})}</div>)}</nav>
      <div className="sidebar-foot"><div><ShieldCheck/><span>Server-authorized controls<small>Every change is audited</small></span></div><button className="nav-link" onClick={logout}><LogOut/><span>Sign out</span></button></div>
    </aside>
    <section className="main">
      <header className="topbar"><button className="icon-btn open-drawer" onClick={()=>setDrawer(true)}><Menu/></button><div className="breadcrumbs">Control centre <ChevronRight/> <b>{active.label}</b></div><div className="top-right"><span className="api-chip"><i/> API connected</span><button className="icon-btn" aria-label="Toggle theme" onClick={()=>setLight(!light)}>{light?"☾":"☼"}</button><button className="icon-btn" aria-label="Notifications"><Bell/></button><div className="user-tag"><div className="avatar tiny">{(user.displayName||user.email||"A").slice(0,1).toUpperCase()}</div>{user.displayName||user.email}<ChevronDown/></div></div></header>
      <main className="page">
        <div className="page-title"><div><p className="kicker">STRICTRECORDS / {active.group.toUpperCase()}</p><h1>{active.label}</h1><p>{active.description}</p></div><div className="page-tools"><div className="search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a section"/></div><span className="today">{new Date().toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"})}</span></div></div>
        {section==="overview"&&<div className="hero-card"><div><p className="kicker">ADMINISTRATOR OVERVIEW</p><h2>Welcome, {user.displayName?.split(" ")[0]||"there"}.</h2><p>Live operational data from the authoritative StrictRecords backend.</p></div><div className="hero-symbol"><Leaf/></div></div>}
        {loadError&&<div className="alert warning"><Database/><span><b>{active.label} unavailable</b><br/>{loadError}</span></div>}
        {loading?<div className="skeleton-grid">{[1,2,3,4].map(i=><div className="skeleton" key={i}/>)}</div>:section==="overview"&&metrics.length>0?<div className="metrics">{metrics.slice(0,8).map(([key,value])=><div className="metric" key={key}><span>{key.replaceAll("_"," ")}</span><strong>{String(value)}</strong><small>Authoritative backend value</small></div>)}</div>:null}
        {!loading&&!loadError&&section==="overview"&&!metrics.length&&<EmptyState icon={Cloud} title="Waiting for live StrictRecords data" text="The API has not returned overview metrics. No sample totals are inserted into this dashboard." endpoint={active.endpoint}/>}
        {!loading&&!loadError&&section!=="overview"&&<>{rows.length>0?<div className="table-card"><div className="table-wrap"><table><thead><tr>{Object.keys(rows[0]).slice(0,8).map(key=><th key={key}>{key.replaceAll("_"," ")}</th>)}</tr></thead><tbody>{rows.filter(row=>JSON.stringify(row).toLowerCase().includes(query.toLowerCase())).map((row,index)=><tr key={String(row.id??index)}>{Object.values(row).slice(0,8).map((value,index2)=><td key={index2}>{typeof value==="object"?JSON.stringify(value):String(value??"—")}</td>)}</tr>)}</tbody></table></div></div>:<EmptyState icon={active.icon} title="No live records returned" text="This module will display real StrictRecords records once its secure API endpoint is connected. No sample data or unverified controls are shown." endpoint={active.endpoint}/>}</>}
        {section==="overview"&&!loading&&!loadError&&<div className="lower"><div className="surface-card"><div className="card-heading"><div><p className="kicker">ACTIVITY</p><h3>Recent events</h3></div><span className="soft-label">Live records</span></div><div className="empty-row"><CircleHelp/><span>Recent events will appear after the audit feed is connected.</span></div></div><div className="surface-card"><div className="card-heading"><div><p className="kicker">SYSTEM HEALTH</p><h3>Connected services</h3></div></div>{["Gemma model","Windows device","Android device","Evidence pipeline"].map(name=><div className="service-row" key={name}><span><i/>{name}</span><b>Awaiting API</b></div>)}</div></div>}
      </main>
      <footer><span>StrictRecords · Secure control workspace</span><span>{role.email} · {role.role}</span></footer>
    </section>
  </div>;
}
