import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import './styles.css';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
const money = value => new Intl.NumberFormat('fr-FR').format(Number(value || 0)) + ' FCFA';
const date = value => value ? new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const statusNames = { pending: 'En attente', assigned: 'Livreur trouvé', accepted: 'Acceptée', picked_up: 'En cours', delivered: 'Livrée', cancelled: 'Annulée', failed: 'Échec' };

function App() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [profile, setProfile] = useState(null);
  const [tab, setTab] = useState('overview');
  const [data, setData] = useState({ deliveries: [], profiles: [], riders: [], zones: [], fares: [], payments: [], ledger: [] });
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [zoneName, setZoneName] = useState('');
  const [coordinates, setCoordinates] = useState('');
  const [fare, setFare] = useState({ zone_id: '', name: 'Tarif standard', base_fare_xof: '1000', per_km_xof: '250', minimum_fare_xof: '1500', commission_percent: '15' });
  const [filter, setFilter] = useState('all');

  const loadData = useCallback(async () => {
    if (!supabase || !session) return;
    setLoading(true); setError('');
    try {
      const requests = await Promise.all([
        supabase.from('deliveries').select('id,public_reference,status,pickup_label,dropoff_label,quoted_fare_xof,created_at,customer_id,rider_id').order('created_at', { ascending: false }).limit(100),
        supabase.from('profiles').select('id,full_name,phone_e164,role,created_at').order('created_at', { ascending: false }).limit(300),
        supabase.from('rider_profiles').select('user_id,is_approved,is_available,vehicle_type,last_location_at,created_at').order('created_at', { ascending: false }).limit(200),
        supabase.from('service_zones').select('id,name,is_active,created_at').order('created_at', { ascending: false }),
        supabase.from('fare_rules').select('id,zone_id,name,base_fare_xof,per_km_xof,minimum_fare_xof,commission_percent,is_active,effective_from,effective_until').order('created_at', { ascending: false }),
        supabase.from('payment_transactions').select('id,delivery_id,provider,amount_xof,currency,status,created_at').order('created_at', { ascending: false }).limit(100),
        supabase.from('financial_ledger').select('id,delivery_id,user_id,entry_type,amount_xof,description,created_at').order('created_at', { ascending: false }).limit(100)
      ]);
      const keys = ['livraisons','profils','livreurs','zones','tarifs','paiements','grand livre'];
      const next = {};
      requests.forEach((result, i) => {
        if (!result.error) next[['deliveries','profiles','riders','zones','fares','payments','ledger'][i]] = result.data || [];
      });
      const failed = requests.map((r, i) => r.error ? keys[i] : null).filter(Boolean);
      if (failed.length) setError('Données incomplètes : ' + failed.join(', ') + '. Vérifiez les autorisations administrateur puis actualisez.');
      setData(current => ({ ...current, ...next }));
    } catch (e) {
      setError(e?.message || 'Impossible de charger les données. Vérifiez votre connexion puis actualisez.');
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data: auth }) => setSession(auth.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    async function verify() {
      if (!session) { setProfile(null); return; }
      const { data: row, error: profileError } = await supabase.from('profiles').select('id,full_name,role').eq('id', session.user.id).maybeSingle();
      if (!active) return;
      if (profileError || row?.role !== 'admin') {
        setProfile(null);
        setError('Ce compte ne dispose pas du rôle administrateur YOBBUKO.');
        await supabase.auth.signOut();
        return;
      }
      setProfile(row);
    }
    verify();
    return () => { active = false; };
  }, [session]);

  useEffect(() => { if (profile) loadData(); }, [profile, loadData]);

  const act = async (action, payload, label) => {
    if (!supabase || !session) return;
    setBusy(label); setError(''); setNotice('');
    try {
      const { data: result, error: invokeError } = await supabase.functions.invoke('admin-operations', { body: { action, ...payload } });
      if (invokeError) throw invokeError;
      if (result?.error) throw new Error(result.error);
      if (result?.ok === false) {
        setNotice(result?.message || 'Aucune modification effectuée.');
        return false;
      }
      setNotice(result?.message || 'Action effectuée.');
      await loadData();
      return true;
    } catch (e) {
      setError(e?.message || 'L’action a échoué. Actualisez puis réessayez.');
      return false;
    } finally { setBusy(''); }
  };

  const signIn = async event => {
    event.preventDefault(); setError(''); setBusy('login');
    try {
      if (!supabase) throw new Error('Configuration Supabase manquante.');
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (authError) throw new Error('Connexion impossible. Vérifiez votre adresse et votre mot de passe.');
    } catch (e) {
      setError(e?.message || 'Connexion impossible. Vérifiez votre connexion puis réessayez.');
    } finally {
      setBusy('');
    }
  };

  const signOut = async () => {
    setError(''); setNotice('');
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      setSession(null); setProfile(null);
    } catch (e) {
      setError(e?.message || 'Déconnexion impossible. Réessayez.');
    }
  };

  const counts = useMemo(() => ({
    total: data.deliveries.length,
    pending: data.deliveries.filter(x => x.status === 'pending').length,
    active: data.deliveries.filter(x => ['assigned','accepted','picked_up'].includes(x.status)).length,
    delivered: data.deliveries.filter(x => x.status === 'delivered').length,
    ridersPending: data.riders.filter(x => !x.is_approved).length,
    ridersOnline: data.riders.filter(x => x.is_approved && x.is_available).length,
    revenue: data.ledger.filter(x => x.entry_type === 'platform_commission').reduce((sum, x) => sum + Number(x.amount_xof || 0), 0)
  }), [data]);

  if (!supabase) return <main className="login-shell"><section className="login-card"><Brand /><h1>Configuration nécessaire</h1><p>Les variables VITE_SUPABASE_URL et VITE_SUPABASE_PUBLISHABLE_KEY doivent être configurées sur Vercel.</p></section></main>;

  if (!session || !profile) return <main className="login-shell"><section className="login-card"><Brand /><span className="eyebrow">ESPACE ADMINISTRATEUR</span><h1>Console des opérations</h1><p>Connectez-vous avec votre compte administrateur YOBBUKO.</p><form onSubmit={signIn}><label>Adresse e-mail<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label><label>Mot de passe<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label><button className="primary wide" disabled={busy === 'login'}>{busy === 'login' ? 'Connexion…' : 'Se connecter'}</button></form>{error && <p className="alert error">{error}</p>}<p className="muted tiny">Accès réservé au personnel autorisé. Les actions administratives sont journalisées.</p></section></main>;

  const visibleDeliveries = filter === 'all' ? data.deliveries : data.deliveries.filter(d => d.status === filter);
  const nav = [['overview','Vue générale'],['deliveries','Livraisons'],['riders','Livreurs'],['zones','Zones & tarifs'],['payments','Paiements']];
  return <div className="app-shell">
    <aside className="sidebar"><Brand /><div className="side-label">GESTION</div>{nav.map(([id,label]) => <button key={id} className={'nav-link '+(tab===id?'selected':'')} onClick={() => setTab(id)}><span className="nav-dot" />{label}</button>)}<div className="side-bottom"><div className="avatar">{(profile.full_name || 'A').slice(0,1).toUpperCase()}</div><div className="user-meta"><b>{profile.full_name || 'Administrateur'}</b><small>Administrateur</small></div><button className="logout" onClick={signOut} title="Déconnexion">↗</button></div></aside>
    <main className="main">
      <header className="topbar"><div><span className="eyebrow">YOBBUKO / OPÉRATIONS</span><h1>{nav.find(x=>x[0]===tab)?.[1]}</h1></div><div className="top-actions"><span className="live-dot">Connecté</span><button className="secondary" onClick={loadData} disabled={loading}>{loading?'Actualisation…':'↻ Actualiser'}</button></div></header>
      {error && <div className="alert error">{error}</div>}{notice && <div className="alert success">{notice}</div>}
      {tab === 'overview' && <>
        <div className="welcome"><div><span className="eyebrow light">TABLEAU DE BORD</span><h2>Bonjour {profile.full_name?.split(' ')[0] || 'Admin'}.</h2><p>Suivez les opérations YOBBUKO en temps réel.</p></div><div className="welcome-mark">Y</div></div>
        <div className="metric-grid"><Metric label="Livraisons enregistrées" value={counts.total} /><Metric label="En attente" value={counts.pending} accent /><Metric label="En cours" value={counts.active} /><Metric label="Terminées" value={counts.delivered} /></div>
        <div className="metric-grid secondary-grid"><Metric label="Livreurs approuvés en ligne" value={counts.ridersOnline} /><Metric label="Candidatures à valider" value={counts.ridersPending} accent={counts.ridersPending>0} /><Metric label="Zones actives" value={data.zones.filter(z=>z.is_active).length} /><Metric label="Commissions enregistrées" value={money(counts.revenue)} /></div>
        <Panel title="Dernières livraisons" action={<button className="text-button" onClick={()=>setTab('deliveries')}>Tout voir →</button>}><DeliveryTable rows={data.deliveries.slice(0,6)} profiles={data.profiles} /></Panel>
      </>}
      {tab === 'deliveries' && <Panel title="Suivi des livraisons" subtitle="Les changements de statut sont effectués par les fonctions sécurisées du backend." action={<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tous les statuts</option>{Object.entries(statusNames).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select>}><DeliveryTable rows={visibleDeliveries} profiles={data.profiles} onAssign={id=>act('assign_pending_delivery',{delivery_id:id},'assign-'+id)} busy={busy} /></Panel>}
      {tab === 'riders' && <Panel title="Réseau de livreurs" subtitle="Validation et disponibilité des livreurs."><div className="table-wrap"><table><thead><tr><th>Livreur</th><th>Téléphone</th><th>Véhicule</th><th>Disponibilité</th><th>Validation</th><th>Action</th></tr></thead><tbody>{data.riders.map(r=>{const p=data.profiles.find(x=>x.id===r.user_id)||{};return <tr key={r.user_id}><td><b>{p.full_name||'Profil'}</b><small className="subcell">{r.user_id.slice(0,8)}…</small></td><td>{p.phone_e164||'—'}</td><td>{r.vehicle_type}</td><td><Pill tone={r.is_available?'green':'gray'}>{r.is_available?'En ligne':'Hors ligne'}</Pill></td><td><Pill tone={r.is_approved?'green':'amber'}>{r.is_approved?'Approuvé':'À valider'}</Pill></td><td>{r.is_approved?<button className="danger small-btn" disabled={!!busy} onClick={()=>act('suspend_rider',{rider_id:r.user_id},'suspend-'+r.user_id)}>Suspendre</button>:<button className="primary small-btn" disabled={!!busy} onClick={()=>act('approve_rider',{rider_id:r.user_id},'approve-'+r.user_id)}>Approuver</button>}</td></tr>})}{!data.riders.length&&<Empty colSpan={6} />}</tbody></table></div></Panel>}
      {tab === 'zones' && <>
        <Panel title="Zones de service" subtitle="Une zone reste inactive jusqu’à validation de son périmètre géographique."><div className="form-grid"><label>Nom de la zone<input value={zoneName} onChange={e=>setZoneName(e.target.value)} placeholder="Ex. Dakar Plateau" /></label><label className="span-2">Coordonnées du polygone (longitude,latitude par ligne)<textarea rows="4" value={coordinates} onChange={e=>setCoordinates(e.target.value)} placeholder="-17.48,14.68&#10;-17.42,14.68&#10;-17.42,14.74&#10;-17.48,14.74&#10;-17.48,14.68" /></label><div><button className="primary" disabled={!!busy||!zoneName.trim()||!coordinates.trim()} onClick={async()=>{const saved=await act('create_service_zone',{name:zoneName,coordinates},'zone-create');if(saved){setZoneName('');setCoordinates('');}}}>Créer une zone brouillon</button></div></div><div className="table-wrap"><table><thead><tr><th>Zone</th><th>Statut</th><th>Créée le</th><th>Action</th></tr></thead><tbody>{data.zones.map(z=><tr key={z.id}><td><b>{z.name}</b></td><td><Pill tone={z.is_active?'green':'amber'}>{z.is_active?'Active':'Brouillon / inactive'}</Pill></td><td>{date(z.created_at)}</td><td><button className={z.is_active?'danger small-btn':'secondary small-btn'} disabled={!!busy} onClick={()=>act('set_service_zone_active',{zone_id:z.id,is_active:!z.is_active},'zone-'+z.id)}>{z.is_active?'Désactiver':'Activer'}</button></td></tr>)}</tbody></table></div></Panel>
        <Panel title="Règles tarifaires" subtitle="Les nouveaux tarifs sont enregistrés en brouillon."><div className="form-grid"><label>Zone<select value={fare.zone_id} onChange={e=>setFare({...fare,zone_id:e.target.value})}><option value="">Sélectionner une zone</option>{data.zones.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select></label><label>Nom du tarif<input value={fare.name} onChange={e=>setFare({...fare,name:e.target.value})}/></label><label>Prix de base (FCFA)<input type="number" min="0" value={fare.base_fare_xof} onChange={e=>setFare({...fare,base_fare_xof:e.target.value})}/></label><label>Prix par km (FCFA)<input type="number" min="0" value={fare.per_km_xof} onChange={e=>setFare({...fare,per_km_xof:e.target.value})}/></label><label>Tarif minimum (FCFA)<input type="number" min="1" value={fare.minimum_fare_xof} onChange={e=>setFare({...fare,minimum_fare_xof:e.target.value})}/></label><label>Commission plateforme (%)<input type="number" min="0" max="50" step="0.1" value={fare.commission_percent} onChange={e=>setFare({...fare,commission_percent:e.target.value})}/></label><div><button className="primary" disabled={!!busy||!fare.zone_id} onClick={()=>act('create_fare_rule',{...fare,base_fare_xof:Number(fare.base_fare_xof),per_km_xof:Number(fare.per_km_xof),minimum_fare_xof:Number(fare.minimum_fare_xof),commission_percent:Number(fare.commission_percent)},'fare-create')}>Enregistrer le tarif</button></div></div><div className="table-wrap"><table><thead><tr><th>Règle</th><th>Zone</th><th>Base</th><th>Par km</th><th>Minimum</th><th>Commission</th><th>Statut</th><th>Action</th></tr></thead><tbody>{data.fares.map(f=><tr key={f.id}><td><b>{f.name}</b></td><td>{data.zones.find(z=>z.id===f.zone_id)?.name||'—'}</td><td>{money(f.base_fare_xof)}</td><td>{money(f.per_km_xof)}</td><td>{money(f.minimum_fare_xof)}</td><td>{f.commission_percent}%</td><td><Pill tone={f.is_active?'green':'amber'}>{f.is_active?'Active':'Brouillon'}</Pill></td><td><button className={f.is_active?'danger small-btn':'secondary small-btn'} disabled={!!busy} onClick={()=>act('set_fare_rule_active',{rule_id:f.id,is_active:!f.is_active},'fare-'+f.id)}>{f.is_active?'Désactiver':'Activer'}</button></td></tr>)}</tbody></table></div></Panel>
      </>}
      {tab === 'payments' && <><Panel title="Transactions de paiement" subtitle="Suivi des paiements Wave, Orange Money et espèces."><div className="table-wrap"><table><thead><tr><th>Référence livraison</th><th>Prestataire</th><th>Montant</th><th>Statut</th><th>Date</th></tr></thead><tbody>{data.payments.map(p=><tr key={p.id}><td>{data.deliveries.find(d=>d.id===p.delivery_id)?.public_reference||p.delivery_id.slice(0,8)}</td><td>{p.provider}</td><td><b>{money(p.amount_xof)}</b></td><td><Pill tone={p.status==='succeeded'?'green':p.status==='failed'?'red':'amber'}>{p.status}</Pill></td><td>{date(p.created_at)}</td></tr>)}</tbody></table></div></Panel><Panel title="Grand livre financier" subtitle="Écritures comptables enregistrées par le backend."><div className="table-wrap"><table><thead><tr><th>Type</th><th>Montant</th><th>Description</th><th>Date</th></tr></thead><tbody>{data.ledger.map(l=><tr key={l.id}><td>{l.entry_type}</td><td><b>{money(l.amount_xof)}</b></td><td>{l.description||'—'}</td><td>{date(l.created_at)}</td></tr>)}</tbody></table></div></Panel></>}
      <footer>YOBBUKO · Console interne sécurisée · Données XOF</footer>
    </main>
  </div>;
}

function Brand(){return <div className="brand"><div className="brand-mark">Y</div><div><b>YOBBUKO</b><small>CONSOLE OPÉRATIONS</small></div></div>}
function Metric({label,value,accent}){return <div className={'metric '+(accent?'metric-accent':'')}><span>{label}</span><strong>{value}</strong></div>}
function Panel({title,subtitle,action,children}){return <section className="panel"><div className="panel-head"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>{children}</section>}
function Pill({tone='gray',children}){return <span className={'pill '+tone}>{children}</span>}
function Empty({colSpan=5}){return <tr><td colSpan={colSpan} className="empty-cell">Aucune donnée disponible pour le moment.</td></tr>}
function DeliveryTable({rows,profiles,onAssign,busy}){return <div className="table-wrap"><table><thead><tr><th>Référence</th><th>Trajet</th><th>Client</th><th>Montant</th><th>Statut</th><th>Date</th>{onAssign&&<th>Action</th>}</tr></thead><tbody>{rows.map(d=><tr key={d.id}><td><b>{d.public_reference}</b></td><td><span>{d.pickup_label}</span><small className="subcell">↓ {d.dropoff_label}</small></td><td>{profiles.find(p=>p.id===d.customer_id)?.full_name||'—'}</td><td><b>{money(d.quoted_fare_xof)}</b></td><td><Pill tone={d.status==='delivered'?'green':d.status==='failed'?'red':d.status==='pending'?'amber':'blue'}>{statusNames[d.status]||d.status}</Pill></td><td>{date(d.created_at)}</td>{onAssign&&<td>{d.status==='pending'?<button className="secondary small-btn" disabled={!!busy} onClick={()=>onAssign(d.id)}>Attribuer au plus proche</button>:'—'}</td>}</tr>)}{!rows.length&&<Empty colSpan={onAssign?7:6}/>}</tbody></table></div>}
function AppRoot(){return <App/>}
createRoot(document.getElementById('root')).render(<AppRoot/>);