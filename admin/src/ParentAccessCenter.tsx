import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, CheckCircle2, Clock3, Link2, LogOut, Mail, RefreshCw, ShieldCheck, Users, X, XCircle } from "lucide-react";
import { api } from "./api";
import type { User } from "firebase/auth";
import type { AdminSession } from "./api";

type AccessRequest = {
  id: string;
  parentUid: string;
  parentEmail: string;
  parentName?: string;
  childEmail: string;
  status: string;
  requestedScopes?: string[];
  approvedScopes?: string[];
  createdAt?: string | null;
  expiresAt?: string | null;
};
type ActiveLink = {
  id: string;
  parentUid: string;
  parentEmail: string;
  childUid: string;
  childEmail: string;
  childName?: string;
  status: string;
  approvedScopes?: string[];
  acceptedAt?: string | null;
};
type AccessData = { incoming: AccessRequest[]; outgoing: AccessRequest[]; activeLinks: ActiveLink[]; scopes: string[] };

const scopeLabels: Record<string,string> = {
  "profile:read":"Profile and account summary",
  "proofs:read":"View submitted proof images and results",
  "proofs:review":"Review and decide eligible proofs",
  "points:read":"View points and transaction history",
  "points:adjust":"Manage child points under StrictRecords rules",
  "schedules:read":"View routines and schedules",
  "schedules:manage":"Manage child-specific schedules",
  "attendance:read":"View hourly and college attendance",
  "diet:read":"View meals and nutrition",
  "diet:manage":"Manage food entries and corrections",
  "hydration:read":"View water-intake evidence",
  "hydration:manage":"Manage hydration records",
  "workouts:read":"View gym and workout history",
  "workouts:manage":"Manage workout records and Gym Mode",
  "sleep:read":"View sleep records",
  "locations:read":"View registered places and location evidence",
  "locations:manage":"Manage child-specific registered places",
  "devices:read":"View Android and PC status",
  "devices:manage":"Manage child device settings and approved commands",
  "platform-access:read":"View social and music access",
  "platform-access:manage":"Manage child platform allow/block requests",
  "bookings:read":"View travel, movie and exam bookings",
  "bookings:manage":"Manage child bookings",
  "chat-history:read":"View StrictRecords assistant conversations",
  "chat-responses:manage":"Manage child chat permissions and responses",
  "statistics:read":"View daily, weekly and monthly statistics",
};

export default function ParentAccessCenter({
  user, session, onRefreshSession, onLogout,
}:{
  user:User;
  session:AdminSession;
  onRefreshSession:()=>Promise<void>;
  onLogout:()=>void;
}) {
  const [data,setData]=useState<AccessData>({incoming:[],outgoing:[],activeLinks:[],scopes:[]});
  const [childEmail,setChildEmail]=useState(import.meta.env.VITE_DEFAULT_STUDENT_EMAIL || "");
  const [loading,setLoading]=useState(false);
  const [working,setWorking]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [accepted,setAccepted]=useState<Record<string,boolean>>({});

  const refresh=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const token=await user.getIdToken();
      const result=await api<AccessData>("/api/parent-access",token);
      setData(result);
    }catch(e){setError(e instanceof Error?e.message:"Could not load parent-access requests.");}
    finally{setLoading(false);}
  },[user]);

  useEffect(()=>{void refresh();},[refresh]);

  const sendRequest=async(e:FormEvent)=>{
    e.preventDefault();setWorking(true);setError("");setNotice("");
    try{
      const token=await user.getIdToken();
      const result=await api<{message:string;status:string;childEmail:string}>("/api/parent-access",token,{
        method:"POST",body:JSON.stringify({action:"request",childEmail:childEmail.trim()}),
      });
      setNotice(result.message);
      setChildEmail("");
      await refresh();
    }catch(e){setError(e instanceof Error?e.message:"Could not send the access request.");}
    finally{setWorking(false);}
  };

  const perform=async(action:"accept"|"decline"|"cancel"|"revoke",item:AccessRequest|ActiveLink)=>{
    setWorking(true);setError("");setNotice("");
    try{
      const token=await user.getIdToken();
      const body=action==="revoke"
        ? {action,linkId:(item as ActiveLink).id}
        : {action,requestId:(item as AccessRequest).id,approvedScopes:action==="accept"?(item as AccessRequest).requestedScopes||[]:undefined};
      const result=await api<{message?:string;status:string}>("/api/parent-access",token,{method:"POST",body:JSON.stringify(body)});
      setNotice(result.message||("Request "+result.status.toLowerCase()+"."));
      await refresh();
      await onRefreshSession();
    }catch(e){setError(e instanceof Error?e.message:"The access request could not be processed.");}
    finally{setWorking(false);}
  };

  const isParent = session.role==="PARENT" || session.role==="OWNER" || session.role==="ADMIN";
  const visibleScopes = data.scopes.length ? data.scopes : Object.keys(scopeLabels);
  return <main className="parent-access-page">
    <header className="pa-header">
      <div className="pa-brand"><span className="brand-icon"><ShieldCheck/></span><div><b>StrictRecords</b><small>Parent & child account access</small></div></div>
      <div className="pa-account"><span className="pa-verified"><CheckCircle2/> Email verified</span><span>{user.email}</span><button className="pa-icon-button" onClick={onLogout} title="Sign out"><LogOut/></button></div>
    </header>

    <section className="pa-hero">
      <div><p className="kicker">CONSENT-BASED FAMILY ACCESS</p><h1>{isParent?"Your linked child account":"Connect a parent or guardian"}</h1><p>{isParent?"Manage the child accounts that have explicitly shared their StrictRecords data with you.":"A parent can request access to your StrictRecords account. You decide whether to accept or decline."}</p></div>
      <div className="pa-hero-symbol"><Users/></div>
    </section>

    {notice&&<div className="pa-alert success"><CheckCircle2/>{notice}</div>}
    {error&&<div className="pa-alert error"><XCircle/>{error}</div>}

    {isParent&&<section className="pa-card">
      <div className="pa-card-head"><div><p className="kicker">PARENT REQUEST</p><h2>Request access to the student account</h2><p>The student email is prefilled. The student must sign in to StrictRecords with that exact verified email and explicitly approve the requested access.</p></div><Mail/></div>
      <form className="pa-form" onSubmit={sendRequest}>
        <label>Student's verified account email<input type="email" value={childEmail} onChange={e=>setChildEmail(e.target.value)} placeholder="student@example.com" required/></label>
        <div className="pa-consent-summary"><b>Requested data access</b><p>All child-owned data categories and selected child-specific management controls are requested. The child sees this list and must explicitly approve it. This does not include passwords, authentication tokens, global marketplace configuration or global owner credentials.</p><div className="pa-scope-grid">{visibleScopes.map(s=><span key={s}>{scopeLabels[s]||s}</span>)}</div></div>
        <button className="pa-primary" disabled={working||!childEmail.trim()}>{working?"Sending request…":"Send parent access request"}</button>
      </form>
      <p className="pa-footnote">Only verified accounts can request or approve access. Requests expire after 30 days. No data is shared until the child accepts.</p>
    </section>}

    {data.incoming.length>0&&<section className="pa-card">
      <div className="pa-card-head"><div><p className="kicker">AWAITING YOUR DECISION</p><h2>Incoming parent requests</h2><p>Review the requesting parent's verified email and requested categories before accepting.</p></div><Clock3/></div>
      <div className="pa-list">{data.incoming.map(item=><article className="pa-item" key={item.id}>
        <div className="pa-item-top"><div><b>{item.parentName||item.parentEmail}</b><small>{item.parentEmail}</small></div><span className="pa-status pending">Pending</span></div>
        <p className="pa-request-text">This parent is requesting access to your StrictRecords records and selected controls:</p>
        <div className="pa-scope-grid">{(item.requestedScopes||[]).map(s=><span key={s}>{scopeLabels[s]||s}</span>)}</div>
        <label className="pa-check"><input type="checkbox" checked={!!accepted[item.id]} onChange={e=>setAccepted(v=>({...v,[item.id]:e.target.checked}))}/><span>I understand these categories may include health records, location history, proof images, device information and chat history. I consent to sharing the selected categories with this parent account.</span></label>
        <div className="pa-actions"><button className="pa-primary" disabled={working||!accepted[item.id]} onClick={()=>perform("accept",item)}><Check/> Accept and share</button><button className="pa-secondary" disabled={working} onClick={()=>perform("decline",item)}><X/> Decline</button></div>
      </article>)}</div>
    </section>}

    <section className="pa-card">
      <div className="pa-card-head"><div><p className="kicker">ACCOUNT CONNECTIONS</p><h2>{isParent?"Linked child accounts":"Current parent access"}</h2><p>{isParent?"These accounts have granted you access. You can revoke access at any time.":"You can see the parent account connected to you and revoke access whenever you choose."}</p></div><Link2/></div>
      {data.activeLinks.length===0?<div className="pa-empty"><Users/><b>No active parent-child link</b><span>{isParent?"No child account has accepted a request yet.":"No parent has been connected to your account."}</span></div>:<div className="pa-list">{data.activeLinks.map(link=>{
        const parentSide=link.parentUid===user.uid;
        return <article className="pa-item" key={link.id}><div className="pa-item-top"><div><b>{parentSide?(link.childName||link.childEmail):link.parentEmail}</b><small>{parentSide?"Child account":"Parent account"} · {parentSide?link.childEmail:link.parentEmail}</small></div><span className="pa-status active">Active</span></div><p className="pa-request-text">Shared categories: {(link.approvedScopes||[]).map(s=>scopeLabels[s]||s).join(", ")||"None"}</p><button className="pa-danger" disabled={working} onClick={()=>perform("revoke",link)}><XCircle/> Revoke access</button></article>;
      })}</div>}
    </section>

    {data.outgoing.length>0&&<section className="pa-card">
      <div className="pa-card-head"><div><p className="kicker">REQUEST HISTORY</p><h2>Requests you sent</h2></div><RefreshCw/></div>
      <div className="pa-list">{data.outgoing.map(item=><article className="pa-item compact" key={item.id}><div className="pa-item-top"><div><b>{item.childEmail}</b><small>Sent {item.createdAt?new Date(item.createdAt).toLocaleString():"recently"}</small></div><span className={"pa-status "+(item.status==="ACCEPTED"?"active":"pending")}>{item.status}</span></div>{item.status==="PENDING"&&<button className="pa-secondary" disabled={working} onClick={()=>perform("cancel",item)}>Cancel request</button>}</article>)}</div>
    </section>}

    <div className="pa-bottom"><span>Access is verified server-side and every request, acceptance and revocation is recorded.</span><button onClick={()=>void refresh()} disabled={loading||working}><RefreshCw/> {loading?"Refreshing…":"Refresh status"}</button></div>
    <div className="pa-warning"><b>Important about data sharing</b><p>Accepting a link grants scoped parent access; it does not move ownership or physically copy records into the parent's account. The child remains the record owner. Actual child records will appear in the parent dashboard when the Android/Windows sync service publishes them to the shared cloud data API. That cloud data integration is a separate remaining step in this project.</p></div>
  </main>;
}
