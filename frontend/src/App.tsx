import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import {
  Accessibility, Activity, AlertTriangle, BarChart3, Building2, ChevronRight,
  CloudFog, Construction, FileDown, LayoutDashboard, LogIn, LogOut,
  ArrowRight, Route as RouteIcon, ShieldCheck, MapPin, Plus, Settings, Snowflake, Sun, X
} from "lucide-react";
import { api } from "./services/api";
import type { Layout, SimulationSnapshot, Weather } from "./features/simulation/simulationEngine";

const PedestrianSimulation=lazy(()=>import("./features/simulation/PedestrianSimulation"));
const DigitalTwin=lazy(()=>import("./features/digital-twin/DigitalTwin"));

type User = { id:string; name:string; email:string; role:"PEDESTRIAN"|"ENGINEER"|"ADMIN"; accountStatus:string;preferences?:{pedestrianProfile:string;weatherScenario:Weather} };
type ConstructionFeature="FOOTPATH_CLOSED"|"CONSTRUCTION_BARRIER"|"TEMPORARY_WALKWAY"|"ACCESSIBILITY_RAMP";

function useAuth() {
  const [user,setUser]=useState<User|null>(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    api.me().then((current:User)=>setUser(current)).catch(()=>setUser(null)).finally(()=>setReady(true));
  },[]);
  const login=async(email:string,password:string)=>{
    const data=await api.login(email,password);
    setUser(data.user);return data.user;
  };
  const logout=async()=>{try{await api.logout()}finally{setUser(null)}};
  return {user,login,logout,ready};
}

function Header({user,logout}:{user:User|null;logout:()=>void}) {
  const navigate=useNavigate();
  return <header className="topbar">
    <Link className="brand" to="/"><span className="brand-mark"><Snowflake size={18}/></span><span>PASSAGEWORKS <b>WINTER</b></span></Link>
    <nav>
      <Link to="/pedestrian">Pedestrian planner</Link>
      {(user?.role==="ENGINEER"||user?.role==="ADMIN")&&<Link to="/engineer">Engineer workspace</Link>}
      {user?<button className="account-button" onClick={()=>{logout();navigate("/")}}><LogOut size={15}/>{user.name}</button>:<Link className="account-button" to="/login"><LogIn size={15}/>Sign in</Link>}
    </nav>
  </header>;
}

function LandingPage({user}:{user:User|null}) {
  const [project,setProject]=useState<any>(null);
  const [corridor,setCorridor]=useState<any>(null);
  const [weather,setWeather]=useState<any>(null);

  useEffect(()=>{
    api.publicProjects().then(async(items:any[])=>{
      if(!items.length)return;
      setProject(items[0]);
      const published=await api.publicCorridor(items[0].id);
      setCorridor(published);
      setWeather(await api.weather(published.snapshot.weatherScenario).catch(()=>null));
    }).catch(()=>{});
  },[]);

  const openZones=corridor?.snapshot?.zones?.filter((zone:any)=>zone.status==="ACTIVE").length||0;
  const blockedEdges=corridor?.snapshot?.edges?.filter((edge:any)=>edge.status==="BLOCKED").length||0;
  const nodes=corridor?.snapshot?.nodes||[];

  return <main className="landing-page">
    <section className="landing-hero">
      <div className="landing-copy">
        <div className="landing-kicker"><span/> WINTER MOBILITY INFRASTRUCTURE</div>
        <h1>Engineering safer pedestrian movement through winter.</h1>
        <p>Connect construction states, winter-aware route planning and accessibility analysis in one operational corridor workspace.</p>
        <div className="landing-actions">
          <Link className="landing-primary" to="/pedestrian"><RouteIcon size={18}/> Explore as Pedestrian <ArrowRight size={17}/></Link>
          <Link className="landing-secondary" to={user?(user.role==="PEDESTRIAN"?"/login":"/engineer"):"/login"}><ShieldCheck size={18}/> Engineer Workspace</Link>
        </div>
      </div>
      <div className="landing-network" aria-label="Live published corridor network preview">
        <div className="network-toolbar"><div><span className="status-light"/>PUBLISHED NETWORK</div><b>{corridor?.version?.number ? `V${corridor.version.number}` : "Loading"}</b></div>
        <svg viewBox="0 0 620 430" role="img">
          <rect width="620" height="430" rx="12" fill="#102f43"/>
          <g fill="#1a4054">
            {[{x:70,y:74,w:92,h:74},{x:205,y:52,w:118,h:82},{x:370,y:74,w:150,h:66},{x:94,y:248,w:122,h:84},{x:350,y:246,w:188,h:94},{x:257,y:164,w:74,h:58}].map((b,i)=><rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx="5"/>)}
          </g>
          <g stroke="#315769" strokeWidth="7" fill="none">
            <path d="M52 188 C170 188 184 128 304 128 S438 188 568 188"/>
            <path d="M96 358 C150 310 230 300 312 300 S430 246 536 246"/>
            <path d="M304 128 L312 300"/>
          </g>
          {(corridor?.snapshot?.edges||[
            {id:"demo-a",from:"A",to:"F",status:"OPEN"},
            {id:"demo-b",from:"F",to:"G",status:"OPEN"},
          ]).slice(0,9).map((edge:any,i:number)=>{
            const from=nodes.find((node:any)=>node.id===edge.from);
            const to=nodes.find((node:any)=>node.id===edge.to);
            if(!from||!to)return null;
            const x1=70+(from.x+5)/9.2*490,y1=58+(from.z+3)/6*300;
            const x2=70+(to.x+5)/9.2*490,y2=58+(to.z+3)/6*300;
            return <line key={edge.id||i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={edge.status==="BLOCKED"?"#e0955b":edge.status==="RESTRICTED"?"#d8b66a":"#64b8c7"} strokeWidth="5" strokeLinecap="round" strokeDasharray={edge.status==="BLOCKED"?"8 8":undefined}/>;
          })}
          {(corridor?.snapshot?.nodes||[]).map((node:any)=>{
            const x=70+(node.x+5)/9.2*490,y=58+(node.z+3)/6*300;
            return <g key={node.id}><circle cx={x} cy={y} r="9" fill="#d9edf1" stroke="#65bac8" strokeWidth="4"/><text x={x} y={y+26} textAnchor="middle" fill="#9ec0ca" fontSize="10" fontWeight="700">{node.name}</text></g>;
          })}
        </svg>
        <div className="network-status">
          <div><span>ACTIVE CORRIDOR</span><b>{project?.name||"Loading published project…"}</b></div>
          <div><span>CONSTRUCTION</span><b>{openZones} active zones</b></div>
          <div><span>BLOCKED SEGMENTS</span><b>{blockedEdges}</b></div>
        </div>
      </div>
    </section>
    <section className="landing-status-strip">
      <div><small>PUBLIC ACCESS</small><b>Pedestrian planning · No login</b></div>
      <div><small>ENGINEERING</small><b>Draft · Publish · Verify</b></div>
      <div><small>WINTER CONDITIONS</small><b>{weather?.source==="OPEN_METEO"?"Open-Meteo forecast":"Scenario fallback"}{weather?.temperature!=null?` · ${weather.temperature}°C`:""}</b></div>
      <div><small>DATA STATE</small><b>{corridor?"Active published version":"Connecting to corridor"}</b></div>
    </section>
    <footer className="landing-footer"><span>PassageWorks Winter · Synthetic demonstration corridor</span><nav><Link to="/pedestrian">Pedestrian</Link><Link to="/login">Engineer sign-in</Link></nav></footer>
  </main>;
}

function PedestrianPage({user}:{user:User|null}) {
  const [source,setSource]=useState("A");const[destination,setDestination]=useState("E");const[profile,setProfile]=useState("general");const[weather,setWeather]=useState("NORMAL");
  const[weatherData,setWeatherData]=useState<any>(null);const[routes,setRoutes]=useState<any>(null);const[loading,setLoading]=useState(false);const[error,setError]=useState("");const[projects,setProjects]=useState<any[]>([]);const[projectId,setProjectId]=useState("");const[corridor,setCorridor]=useState<any>(null);const[selectedRoute,setSelectedRoute]=useState(0);const[reportMessage,setReportMessage]=useState("");const[preferencesMessage,setPreferencesMessage]=useState("");
  const[reportOpen,setReportOpen]=useState(false);const[reportForm,setReportForm]=useState({location:"",issueType:"BLOCKED_FOOTPATH",description:""});
  const lastPublishedVersion=useRef<number|null>(null);

  useEffect(()=>{if(user?.preferences){setProfile(user.preferences.pedestrianProfile);setWeather(user.preferences.weatherScenario)}},[user?.id,user?.preferences?.pedestrianProfile,user?.preferences?.weatherScenario]);
  useEffect(()=>{api.weather(weather).then(setWeatherData).catch(()=>setWeatherData(null));},[weather]);
  useEffect(()=>{api.publicProjects().then((items:any[])=>{setProjects(items);if(items[0])setProjectId(items[0].id)}).catch((e:any)=>setError(e.message))},[]);
  async function findRoutes(){if(!projectId)return;setLoading(true);setError("");try{const p=new URLSearchParams({source,destination,profile,weather,projectId});const data=await api.routes(p);setRoutes(data);setSelectedRoute(0)}catch(e:any){setError(e.message)}finally{setLoading(false)}}
  async function savePreferences(){try{await api.savePreferences({pedestrianProfile:profile,weatherScenario:weather});setPreferencesMessage("Your default profile and winter scenario were saved.")}catch(e:any){setPreferencesMessage(e.message)}}
  useEffect(()=>{
    if(!projectId)return;
    let active=true;
    const refresh=async()=>{
      try{
        const published=await api.publicCorridor(projectId);
        if(!active)return;
        const changed=published.version.number!==lastPublishedVersion.current;
        lastPublishedVersion.current=published.version.number;
        setCorridor(published);
        if(changed){
          const query=new URLSearchParams({source,destination,profile,weather,projectId});
          const routeData=await api.routes(query);
          if(active){setRoutes(routeData);setSelectedRoute(0)}
        }
      }catch(e:any){if(active)setError(`Published corridor unavailable: ${e.message}`)}
    };
    void refresh();
    const timer=window.setInterval(()=>void refresh(),15000);
    return()=>{active=false;window.clearInterval(timer)};
  },[projectId,source,destination,profile,weather]);
  async function submitReport(){try{await api.report({...reportForm,pedestrianProfile:profile});setReportOpen(false);setReportMessage("Report submitted as pending and unverified.");setReportForm({location:"",issueType:"BLOCKED_FOOTPATH",description:""})}catch(e:any){setError(e.message)}}
  const names:Record<string,string>=Object.fromEntries((corridor?.snapshot?.nodes||[]).map((node:any)=>[node.id,node.name]));
  const mapPoint=(nodeId:string)=>{
    const node=corridor?.snapshot?.nodes?.find((item:any)=>item.id===nodeId);
    if(!node)return "0,0";
    return `${100+(node.x+5)/9.2*500},${95+(node.z+2.5)/5.5*390}`;
  };
  const selected=routes?.routes?.[selectedRoute];

  return <main className="pedestrian-shell">
    <aside className="route-panel">
      <div className="panel-heading"><div><span className="eyebrow">WINTER JOURNEY PLANNER</span><h1>Plan an accessible route</h1></div><MapPin size={22}/></div>
      <label>Published corridor
        <select value={projectId} onChange={e=>{lastPublishedVersion.current=null;setProjectId(e.target.value);setRoutes(null)}}>
          {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label>From
        <select value={source} onChange={e=>setSource(e.target.value)}>{Object.entries(names).map(([k,v])=> <option key={k} value={k}>{v}</option>)}</select>
      </label>
      <label>To
        <select value={destination} onChange={e=>setDestination(e.target.value)}>{Object.entries(names).map(([k,v])=> <option key={k} value={k}>{v}</option>)}</select>
      </label>
      <label>Pedestrian profile
        <select value={profile} onChange={e=>setProfile(e.target.value)}><option value="general">General pedestrian</option><option value="wheelchair">Wheelchair user</option><option value="elderly">Elderly pedestrian</option><option value="low-vision">Low-vision pedestrian</option><option value="stroller">Stroller user</option></select>
      </label>
      <label>Winter scenario
        <select value={weather} onChange={e=>setWeather(e.target.value)}><option value="NORMAL">Normal winter morning</option><option value="FOG">Dense fog</option><option value="COLD">Cold winter morning</option></select>
      </label>
      <button className="primary full" onClick={findRoutes} disabled={loading}>{loading?"Calculating…":"Find winter-aware routes"}<ChevronRight size={17}/></button>
      {user&&<><button className="secondary full" onClick={()=>void savePreferences()}>Save these as my defaults</button>{preferencesMessage&&<div className="status-banner">{preferencesMessage}</div>}</>}
      {error&&<div className="inline-error"><AlertTriangle size={16}/>{error}</div>}
      {reportMessage&&<div className="status-banner">{reportMessage}</div>}
      {corridor&&<div className="published-label">Published version {corridor.version.number} · refreshed every 15 seconds</div>}

      {routes&&<div className="route-list">
        <div className="list-title"><span>{routes.routes.length} ROUTES FOUND</span><span className="demo-tag">PUBLISHED DATA</span></div>
        {routes.routes.map((route:any,i:number)=><button className={`route-card ${i===0?"recommended":""} ${selectedRoute===i?"selected":""}`} key={i} onClick={()=>setSelectedRoute(i)}>
          <div className="route-card-head"><span>{i===0?"RECOMMENDED":`ALTERNATIVE ${i}`}</span><b>{route.distance} m</b></div>
          <div className="route-metric"><strong>{route.time} min</strong><span>{route.crossings} crossings</span></div>
          <small>{route.nodes.map((id:string)=>names[id]||id).join(" → ")}</small>
          <p>{route.explanation}</p>
        </button>)}
      </div>}
    </aside>
    <section className="map-area">
      <div className="map-toolbar"><span><span className="status-dot"/> {corridor?.project?.name||"Published corridor"}</span><span className="legend"><i/> Pedestrian path <i className="closed"/> Blocked</span></div>
      <div className="map-canvas">
        <svg viewBox="0 0 700 600" role="img" aria-label="Published pedestrian corridor network">
          <rect width="700" height="600" fill="#eef2f4"/><path d="M20 400 C180 365 400 430 680 340" fill="none" stroke="#cbd5dc" strokeWidth="68"/>
          <path d="M20 450 C180 420 410 482 685 390" fill="none" stroke="#e0e6e9" strokeWidth="20"/>
          <g fill="#dde4e7">{[0,1,2,3,4,5].map(i=><rect key={i} x={470+(i%2)*75} y={70+Math.floor(i/2)*120} width="64" height="86" rx="4"/>)}</g>
          {corridor?.snapshot?.edges.map((edge:any)=>{
            const [x1,y1]=mapPoint(edge.from).split(",").map(Number);const[x2,y2]=mapPoint(edge.to).split(",").map(Number);
            return <line key={edge.id} x1={x1} y1={y1} x2={x2} y2={y2} stroke={edge.status==="BLOCKED"?"#c83f58":edge.status==="RESTRICTED"?"#c47a1b":"#83abb5"} strokeWidth={edge.status==="BLOCKED"?8:6} strokeDasharray={edge.status==="BLOCKED"?"7 5":undefined}/>;
          })}
          {selected&&<polyline points={selected.nodes.map((node:string)=>mapPoint(node)).join(" ")} fill="none" stroke="#079bb5" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round"/>}
          {corridor?.snapshot?.nodes.map((node:any)=>{
            const [x,y]=mapPoint(node.id).split(",").map(Number);
            return <g key={node.id}><circle cx={x} cy={y} r="16" fill="#fff" stroke="#17384d" strokeWidth="4"/><text x={x} y={y+5} textAnchor="middle" fontSize="12" fontWeight="700" fill="#17384d">{node.id}</text><text x={x} y={y+30} textAnchor="middle" fontSize="10" fill="#52636d">{node.name}</text></g>;
          })}
        </svg>
        {routes?.obstructions?.some((zone:any)=>zone.status==="ACTIVE")&&<div className="obstruction-card"><AlertTriangle size={17}/><div><b>Active construction</b><span>{routes.obstructions.filter((zone:any)=>zone.status==="ACTIVE").map((zone:any)=>zone.name).join(", ")}</span></div></div>}
      </div>
      {weatherData&&<div className="weather-strip"><div><CloudFog size={19}/><span><b>{weatherData.temperature}°C</b><small>{weatherData.source==="OPEN_METEO"?"OPEN-METEO":"LOCAL FALLBACK"}</small></span></div><div><Sun size={19}/><span><b>{weatherData.visibility} m</b><small>Forecast visibility</small></span></div><div><Activity size={19}/><span><b>{weatherData.windSpeed} km/h</b><small>Wind</small></span></div><div><Snowflake size={19}/><span><b>{weatherData.precipitation} mm</b><small>Precipitation</small></span></div></div>}
    </section>
    <button className="report-fab" onClick={()=>setReportOpen(true)}><AlertTriangle size={17}/>Report a problem</button>
    {reportOpen&&<div className="modal-backdrop"><div className="modal"><button className="modal-close" onClick={()=>setReportOpen(false)}><X/></button><h2>Report a pedestrian issue</h2><label>Location<input value={reportForm.location} onChange={e=>setReportForm({...reportForm,location:e.target.value})}/></label><label>Issue type<select value={reportForm.issueType} onChange={e=>setReportForm({...reportForm,issueType:e.target.value})}><option>BLOCKED_FOOTPATH</option><option>MISSING_RAMP</option><option>INACCESSIBLE_CROSSING</option><option>LIGHTING</option></select></label><label>Description<textarea value={reportForm.description} onChange={e=>setReportForm({...reportForm,description:e.target.value})}/></label><button className="primary full" onClick={submitReport} disabled={!reportForm.location||!reportForm.description}>Submit pending report</button></div></div>}
  </main>;
}

function LoginPage({login}:{login:(email:string,password:string)=>Promise<User>}) {
  const navigate=useNavigate();const[email,setEmail]=useState("engineer@passageworks.demo");const[password,setPassword]=useState("PassageWorks!2026");const[name,setName]=useState("");const[register,setRegister]=useState(false);const[error,setError]=useState("");const[message,setMessage]=useState("");const[busy,setBusy]=useState(false);
  async function handle(e:React.FormEvent){e.preventDefault();setError("");setMessage("");setBusy(true);try{if(register){await api.register({name,email,password,role:"ENGINEER"});setRegister(false);setMessage("Engineer account created. Administrator approval is required before sign in.")}else{const u=await login(email,password);navigate(u.role==="PEDESTRIAN"?"/":"/engineer")}}catch(e:any){setError(e.message)}finally{setBusy(false)}}
  return <main className="login-shell">
    <section className="login-aside">
      <Link className="brand login-brand" to="/"><span className="brand-mark"><Snowflake size={18}/></span><span>PASSAGEWORKS <b>WINTER</b></span></Link>
      <div><span className="landing-kicker"><span/> ENGINEER OPERATIONS</span><h2>Plan, publish and verify corridor changes.</h2><p>Private drafts, published versions and construction data remain protected by server-side authorization.</p></div>
      <Link className="login-return" to="/"><ArrowRight size={16}/> Return to entry</Link>
    </section>
    <section className="login-form-area">
      <form className="login-card" onSubmit={handle}>
        <span className="eyebrow">{register?"NEW ENGINEER ACCOUNT":"SECURE WORKSPACE"}</span>
        <h1>{register?"Request engineering access":"Sign in to PassageWorks"}</h1>
        <p>{register?"Create an account. Administrator approval is required before you can access the workspace.":"Use an approved engineer account or the development account."}</p>
        {register&&<label>Full name<input value={name} onChange={e=>setName(e.target.value)} required minLength={2} placeholder="Your name"/></label>}
        <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="name@organization.com"/></label>
        <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} placeholder="Enter your password"/></label>
        {error&&<div className="inline-error"><AlertTriangle size={16}/>{error}</div>}
        {message&&<div className="status-banner">{message}</div>}
        <button className="primary full" disabled={busy}>{busy?"Please wait…":register?"Request engineer account":"Sign in"}<ArrowRight size={16}/></button>
        <button type="button" className="secondary full" onClick={()=>{setRegister(!register);setError("");setMessage("")}}>{register?"Back to sign in":"Create engineer account"}</button>
        {!register&&<div className="demo-credentials"><b>Development account</b><code>engineer@passageworks.demo</code><code>PassageWorks!2026</code></div>}
      </form>
    </section>
  </main>;
}

function EngineerPage({user}:{user:User|null}) {
  const [active,setActive]=useState("Overview");const[projects,setProjects]=useState<any[]>([]);const[project,setProject]=useState<any>(null);const[zones,setZones]=useState<any[]>([]);const[reports,setReports]=useState<any[]>([]);const[reportNotes,setReportNotes]=useState<Record<string,string>>({});const[reportStatuses,setReportStatuses]=useState<Record<string,string>>({});
  const[engineers,setEngineers]=useState<any[]>([]);
  const[simulations,setSimulations]=useState<any[]>([]);const[barriers,setBarriers]=useState(true);const[walkway,setWalkway]=useState(true);const[message,setMessage]=useState("");const[draft,setDraft]=useState<any>(null);const[versions,setVersions]=useState<any[]>([]);const[activity,setActivity]=useState<any[]>([]);
  const[analysisCorridor,setAnalysisCorridor]=useState<any>(null);const[weatherScenario,setWeatherScenario]=useState<Weather>("NORMAL");const[forecast,setForecast]=useState<any>(null);const[forecastError,setForecastError]=useState("");const[selectedEdgeId,setSelectedEdgeId]=useState<string|null>(null);const[zoneType,setZoneType]=useState<ConstructionFeature>("TEMPORARY_WALKWAY");
  const[reportFilter,setReportFilter]=useState("ALL");const[accessibilityProfile,setAccessibilityProfile]=useState("wheelchair");const[layoutAnalysis,setLayoutAnalysis]=useState("CURRENT");
  useEffect(()=>{api.projects().then(async ps=>{setProjects(ps);if(ps[0]){const p=await api.project(ps[0].id);setProject(p);setZones(await api.zones(ps[0].id));setSimulations(await api.simulations(ps[0].id));setDraft(await api.draft(ps[0].id));setVersions(await api.versions(ps[0].id));setActivity(await api.activity(ps[0].id))}}).catch(e=>setMessage(e.message));api.reports().then(setReports).catch(()=>{});if(user?.role==="ADMIN")api.engineers().then(setEngineers).catch(()=>{})},[]);
  useEffect(()=>{
    if(!project)return;
    let active=true;
    api.publicCorridor(project.id).then((value:any)=>{if(active){setAnalysisCorridor(value);setWeatherScenario(value.snapshot.weatherScenario)}}).catch((error:any)=>{if(active)setMessage(error.message)});
    return()=>{active=false};
  },[project?.id]);
  useEffect(()=>{let active=true;setForecastError("");api.weather(weatherScenario).then((value:any)=>{if(active)setForecast(value)}).catch((error:any)=>{if(active){setForecast(null);setForecastError(error.message)}});return()=>{active=false}},[weatherScenario]);

  async function refreshDraft(){if(!project)return;const next=await api.draft(project.id);setDraft(next);setZones(await api.zones(project.id))}
  async function toggleZone(z:any){try{await api.updateZone(z.id,{status:z.status==="ACTIVE"?"INACTIVE":"ACTIVE"});await refreshDraft();setMessage("Draft saved privately. Pedestrian routes change after Commit & Publish.")}catch(e:any){setMessage(e.message)}}
  async function saveDraft(){if(!project||!draft)return;try{const saved=await api.saveDraft(project.id,{baseVersion:draft.baseVersion,snapshot:draft.snapshot});setDraft(saved);setActivity(await api.activity(project.id));setMessage("Draft saved to the backend. It is not visible to pedestrians.")}catch(e:any){setMessage(e.message)}}
  async function publishDraft(){if(!project)return;try{const published=await api.publish(project.id,"Published construction and corridor update");const p=await api.project(project.id);setProject(p);setDraft(await api.draft(project.id));setZones(await api.zones(project.id));setAnalysisCorridor(await api.publicCorridor(project.id));setVersions(await api.versions(project.id));setActivity(await api.activity(project.id));setMessage(`Published version ${published.version}. Pedestrian clients will refresh the active corridor.`)}catch(e:any){setMessage(e.message)}}
  async function persistSimulation(snapshot:SimulationSnapshot,selectedLayout:Layout,selectedWeather:Weather,publishedVersionId:string){
    if(!project)return;
    const result=await api.runSimulation({
      projectId:project.id,
      scenario:`INTERACTIVE_${selectedLayout}_${selectedWeather}`,
      pedestrianCount:snapshot.generated,
      layout:selectedLayout,
      weather:selectedWeather,
      seed:snapshot.configuration.seed,
      configuration:snapshot.configuration,
      publishedVersionId,
      engineResults:snapshot,
    });
    setSimulations(current=>[result,...current]);
  }
  async function reviewReport(reportId:string,verificationStatus:string,note:string){
    try{const row=await api.updateReport(reportId,verificationStatus,note);setReports(current=>current.map(item=>item.id===row.id?row:item));setReportNotes(current=>({...current,[reportId]:note}));setReportStatuses(current=>({...current,[reportId]:verificationStatus}));setMessage("Report status and review note saved.")}
    catch(error:any){setMessage(error.message)}
  }
  async function reviewEngineer(engineerId:string,approved:boolean){
    try{const row=await api.approveEngineer(engineerId,approved);setEngineers(current=>current.map(item=>item.id===row.id?{...item,accountStatus:row.accountStatus}:item))}
    catch(error:any){setMessage(error.message)}
  }
  async function addConstructionFeature(){
    if(!project||!selectedEdgeId||!draft){setMessage("Select a corridor path before adding a construction feature.");return}
    const edge=draft.snapshot.edges.find((item:any)=>item.id===selectedEdgeId);
    if(!edge){setMessage("The selected path is no longer in this draft. Reload the corridor.");return}
    const now=new Date(),end=new Date(Date.now()+86400000*30);
    const labels:Record<ConstructionFeature,string>={FOOTPATH_CLOSED:"Footpath closure",CONSTRUCTION_BARRIER:"Construction barrier",TEMPORARY_WALKWAY:"Temporary accessible walkway",ACCESSIBILITY_RAMP:"Accessibility ramp"};
    const accessible=zoneType==="TEMPORARY_WALKWAY"||zoneType==="ACCESSIBILITY_RAMP";
    try{
      await api.createZone(project.id,{
        name:`${labels[zoneType]} · ${edge.name}`,obstructionType:zoneType,
        geometry:{edge:selectedEdgeId},status:"ACTIVE",startTime:now.toISOString(),endTime:end.toISOString(),
        accessibilityImpact:zoneType==="FOOTPATH_CLOSED"?"Path closed; accessible diversion required":zoneType==="CONSTRUCTION_BARRIER"?"Reduced clear width; keep barriers outside the accessible route":accessible?"Step-free access feature; confirm dimensions on site":"Construction feature",
        edgeId:selectedEdgeId,clearWidth:zoneType==="TEMPORARY_WALKWAY"?Math.max(2.1,edge.width||0):edge.width,
        covered:zoneType==="TEMPORARY_WALKWAY",lighting:accessible?"GOOD":edge.lighting,
        stepFree:accessible?true:edge.stepFree,ramp:accessible?true:edge.ramp,
        barrierCount:zoneType==="FOOTPATH_CLOSED"?4:zoneType==="CONSTRUCTION_BARRIER"?2:0,
      });
      await refreshDraft();setWalkway(true);setMessage(`${labels[zoneType]} added to the draft on ${edge.name}; publish to change public routes.`);
    }catch(error:any){setMessage(error.message)}
  }
  async function createProject(){
    const name=window.prompt("Project name","Winter Pedestrian Upgrade");
    if(!name)return;
    const locationName=window.prompt("Demonstration location","Ring Road Corridor");
    if(!locationName)return;
    try{
      const created=await api.createProject({name,locationName,description:"Engineer-created winter pedestrian construction project.",status:"ACTIVE"});
      const fullProject=await api.project(created.id);
      setProjects([fullProject,...projects]);setProject(fullProject);setDraft(await api.draft(created.id));setZones(await api.zones(created.id));setSimulations([]);setVersions(await api.versions(created.id));setActivity(await api.activity(created.id));setMessage("Project and its initial published corridor were created in SQLite.");
    }catch(e:any){setMessage(e.message)}
  }
  async function downloadReport(){
    try{
    const {jsPDF}=await import("jspdf");
    const doc=new jsPDF();let y=20;
    const section=(title:string,lines:string[])=>{
      if(y>270){doc.addPage();y=18}
      doc.setFont("helvetica","bold");doc.setFontSize(12);doc.text(title,14,y);y+=7;
      doc.setFont("helvetica","normal");doc.setFontSize(9);
      for(const line of lines){
        for(const wrapped of doc.splitTextToSize(line,180)){
          if(y>280){doc.addPage();y=18}
          doc.text(wrapped,16,y);y+=5;
        }
      }
      y+=4;
    };
    const latest=simulations[0];
    section("Project details",[
      `Project: ${project?.name||"No project selected"}`,
      `Location: ${project?.locationName||"Synthetic demonstration corridor"}`,
      `Status: ${project?.status||"Unknown"} · Published version ${project?.activePublishedVersion?.versionNumber??"not available"}`,
      `Report generated: ${new Date().toLocaleString()}`,
    ]);
    section(`Construction-zone layout · draft based on version ${draft?.baseVersion??"unknown"}`,zones.length?zones.map((zone:any)=>`${zone.name} · ${zone.status} · ${zone.obstructionType} · edge ${zone.edgeId} · ${zone.accessibilityImpact}`):["No construction zones are recorded in the current draft."]);
    section("Winter conditions",[
      `Scenario: ${latest?.results?.weather||analysisCorridor?.snapshot?.weatherScenario||weatherScenario}`,
      `Forecast source: ${forecast?.source||"unavailable"} · timestamp: ${forecast?.forecastTimestamp||"unavailable"}`,
      `Temperature ${forecast?.temperature??"unknown"}°C · visibility ${forecast?.visibility??"unknown"} m · wind ${forecast?.windSpeed??"unknown"} km/h · precipitation ${forecast?.precipitation??"unknown"} mm`,
      "Forecast visibility is not street-level visibility. Precipitation alone does not establish slippery pavement.",
    ]);
    section("Accessibility screening",[
      `${stepFreeEdges.length} open segments meet the prototype's step-free, ramp-known and 1.5 m width screening threshold.`,
      `${blockedEdges.length} segments are blocked; ${unknownAccessEdges.length} have unknown access attributes; ${unknownLightingEdges.length} have unknown lighting.`,
      ...corridorEdges.filter((edge:any)=>edge.status==="BLOCKED"||edge.stepFree!==true||edge.ramp!==true||edge.width===null||edge.width<1.5||edge.lighting!=="GOOD").map((edge:any)=>`${edge.name}: ${edge.status}; width ${edge.width===null?"unknown":`${edge.width} m`}; step-free ${edge.stepFree===null?"unknown":edge.stepFree}; ramp ${edge.ramp===null?"unknown":edge.ramp}; lighting ${edge.lighting}.`),
    ]);
    section("Simulation metrics (simulated)",latest?[
      `Scenario ${latest.scenario} · layout ${latest.results?.layout||"unknown"} · weather ${latest.results?.weather||"unknown"} · seed ${latest.seed} · source version ${versions.find((version:any)=>version.id===latest.publishedVersionId)?.versionNumber||latest.publishedVersionId||"unknown"}`,
      `${latest.pedestrianCount} generated · ${latest.results?.processed??0} completed · ${latest.results?.unreachable??0} unreachable`,
      `Average travel time ${latest.averageTravelTime} seconds · average waiting ${latest.results?.averageWaitingTime??0} seconds · maximum queue ${latest.results?.estimatedQueue??0}`,
      `Congestion ${latest.congestionLevel} · bottlenecks ${(latest.bottlenecks||[]).join(", ")||"none exceeded the model threshold"}`,
      `Accessibility issues ${(latest.accessibilityIssues||[]).join(", ")||"none recorded"}`,
    ]:["No completed simulation result is stored for this project."]);
    const improvements:string[]=[];
    if(blockedEdges.length)improvements.push("Maintain a signed, step-free diversion around blocked segments and verify it before publishing.");
    if(corridorEdges.some((edge:any)=>edge.width!==null&&edge.width<1.5))improvements.push("Review narrow segments against the chosen accessibility profile and confirm usable clear width on site.");
    if(corridorEdges.some((edge:any)=>edge.lighting!=="GOOD"))improvements.push("Field-check poor or unknown lighting, especially along routes intended for low-vision pedestrians.");
    if(latest?.bottlenecks?.length)improvements.push(`Review simulated bottlenecks: ${latest.bottlenecks.join(", ")}.`);
    section("Proposed engineering checks",improvements.length?improvements:["No corridor-specific improvement was inferred from the available attributes."]);
    section("Data limitations",[
      "The corridor geometry and attributes are synthetic demonstrations, not surveyed measurements.",
      "Simulation outputs are deterministic model estimates, not observed pedestrian counts or travel times.",
      "Weather is forecast/scenario data and does not establish local sidewalk or crossing conditions.",
      "Validate construction geometry, lighting, crossing operation and temporary accessible paths in the field before operational use.",
    ]);
    const fileName="passageworks-winter-report.pdf";
    doc.save(fileName);
    if(project){
      const pdfDataUrl=doc.output("datauristring") as string;
      const pdfBase64=pdfDataUrl.split(",")[1];
      try{
        const stored=await api.exportReport({projectId:project.id,fileName,pdfBase64});
        setMessage(`Report downloaded. Server storage: ${stored.storage==="AWS_S3_CONFIGURED"?"configured S3 adapter":"local fallback"}.`);
      }catch(error:any){setMessage(`Report downloaded, but server storage failed: ${error.message}`)}
    }
    }catch(error){setMessage(`Report export failed: ${error instanceof Error?error.message:String(error)}`)}
  }
  const openReports=reports.filter(r=>r.verificationStatus==="PENDING").length;
  const corridorEdges=analysisCorridor?.snapshot?.edges||[];
  const blockedEdges=corridorEdges.filter((edge:any)=>edge.status==="BLOCKED");
  const stepFreeEdges=corridorEdges.filter((edge:any)=>edge.status!=="BLOCKED"&&edge.stepFree===true&&edge.ramp===true&&edge.width!==null&&edge.width>=1.5);
  const unknownAccessEdges=corridorEdges.filter((edge:any)=>edge.stepFree===null||edge.ramp===null||edge.width===null);
  const unknownLightingEdges=corridorEdges.filter((edge:any)=>edge.lighting==="UNKNOWN");
  const nav=[["Overview",LayoutDashboard],[ "Projects",Building2],["Digital Twin",Construction],[ "Construction Zones",MapPin],["Simulations",Activity],["Winter Conditions",CloudFog],["Accessibility Analysis",Accessibility],["Reports",FileDown],["Account",Settings]];

  return <main className="engineer-shell">
    <aside className="sidebar"><div className="sidebar-brand"><span className="brand-mark"><Snowflake size={16}/></span><b>PASSAGEWORKS</b></div><div className="sidebar-project"><small>CURRENT PROJECT</small><b>{project?.name||"Loading…"}</b><span>Active / Winter works</span></div><nav>{nav.map(([label,Icon]:any)=><button key={label} className={active===label?"active":""} onClick={()=>setActive(label)}><Icon size={17}/>{label}</button>)}</nav><div className="sidebar-user"><span>{user?.name?.[0]||"E"}</span><div><b>{user?.name}</b><small>{user?.role}</small></div></div></aside>
    <section className="engineer-content">
      <header className="engineer-header"><div><span className="eyebrow">ENGINEER WORKSPACE</span><h1>{active}</h1>{project?.activePublishedVersion&&<small>Published version {project.activePublishedVersion.versionNumber}</small>}</div><div className="header-actions">{project&&<><button className="secondary" disabled={!draft} onClick={()=>void saveDraft()}>Save draft</button><button className="primary" disabled={!draft} onClick={()=>void publishDraft()}>Commit &amp; Publish</button></>}<button className="secondary" onClick={downloadReport}><FileDown size={16}/>Export report</button><button className="primary" onClick={()=>setActive("Digital Twin")}><Plus size={16}/>Modify layout</button></div></header>
      {message&&<div className="status-banner">{message}</div>}
      {active==="Overview"&&<>
        <div className="metric-grid">
          <div className="metric-card"><div className="metric-icon cyan"><Building2/></div><span>Active projects</span><strong>{projects.filter(p=>p.status==="ACTIVE").length}</strong></div>
          <div className="metric-card"><div className="metric-icon amber"><Construction/></div><span>Construction zones</span><strong>{zones.length}</strong></div>
          <div className="metric-card"><div className="metric-icon red"><AlertTriangle/></div><span>Open pedestrian reports</span><strong>{openReports}</strong></div>
          <div className="metric-card"><div className="metric-icon blue"><BarChart3/></div><span>Simulation runs</span><strong>{simulations.length}</strong></div>
        </div>
        <div className="dashboard-grid"><div className="panel"><div className="panel-header"><h2>Active project</h2><button onClick={()=>setActive("Projects")}>View details</button></div>{project&&<div className="project-summary"><div><span>Project</span><b>{project.name}</b></div><div><span>Corridor</span><b>{project.locationName}</b></div><div><span>Status</span><b className="approved">ACTIVE</b></div></div>}<h3>Recent project activity</h3>{activity.length?activity.slice(0,5).map((item:any)=><div className="activity-row" key={item.id}><Construction size={16}/><span><b>{item.summary}</b><small>{item.actor?.name||"System"} · {new Date(item.createdAt).toLocaleString()}</small></span></div>):<p>No recorded project activity.</p>}<h3>Published versions</h3>{versions.slice(0,3).map((version:any)=><div className="activity-row" key={version.id}><Activity size={16}/><span><b>Version {version.versionNumber}</b><small>{version.summary} · {new Date(version.createdAt).toLocaleDateString()}</small></span></div>)}</div><div className="panel"><div className="panel-header"><h2>Winter conditions</h2><span className="demo-tag">{forecast?.source==="OPEN_METEO"?"FORECAST":"FALLBACK"}</span></div><div className="weather-overview"><CloudFog/><div><b>{weatherScenario} scenario · {forecast?.temperature??"—"}°C</b><span>{forecast?.visibility??"—"} m forecast visibility</span></div></div><div className="condition-row"><span>Forecast timestamp</span><b>{forecast?.forecastTimestamp||"Unavailable"}</b></div><div className="condition-row"><span>Unknown lighting segments</span><b>{unknownLightingEdges.length}</b></div><div className="condition-row"><span>Sidewalk slipperiness</span><b>Not inferred from forecast</b></div></div></div>
      </>}
      {active==="Digital Twin"&&<div className="twin-layout"><div className="twin-viewport"><CanvasGuard><Suspense fallback={<div className="empty-state">Loading corridor model…</div>}><DigitalTwin corridor={draft?.snapshot||analysisCorridor?.snapshot} barriers={barriers} walkway={walkway} selectedEdgeId={selectedEdgeId} onSelectEdge={setSelectedEdgeId}/></Suspense></CanvasGuard></div><div className="twin-controls"><h2>Layout controls</h2><p>Draft corridor: select a path or zone to inspect it. Changes remain private until published.</p><label><input type="checkbox" checked={barriers} onChange={e=>setBarriers(e.target.checked)}/>Show barriers</label><label><input type="checkbox" checked={walkway} onChange={e=>setWalkway(e.target.checked)}/>Show temporary walkways</label><label>Corridor path<select value={selectedEdgeId||""} onChange={event=>setSelectedEdgeId(event.target.value||null)}><option value="">Select a path</option>{(draft?.snapshot?.edges||[]).map((edge:any)=><option key={edge.id} value={edge.id}>{edge.name} · {edge.status}</option>)}</select></label><label>Construction feature<select value={zoneType} onChange={event=>setZoneType(event.target.value as ConstructionFeature)}><option value="TEMPORARY_WALKWAY">Temporary accessible walkway</option><option value="FOOTPATH_CLOSED">Close footpath</option><option value="CONSTRUCTION_BARRIER">Add barriers / restrict path</option><option value="ACCESSIBILITY_RAMP">Add accessibility ramp</option></select></label><button className="primary full" disabled={!selectedEdgeId} onClick={()=>void addConstructionFeature()}><Plus size={16}/>Add feature to selected path</button><h3>Construction zones</h3>{zones.map(zone=><div className={`zone-row ${selectedEdgeId===zone.edgeId?"selected":""}`} key={zone.id}><button className="zone-select" onClick={()=>setSelectedEdgeId(zone.edgeId)}><span className={zone.status==="ACTIVE"?"zone-active":"zone-inactive"}/><span><b>{zone.name}</b><small>{zone.status} · {zone.edgeId}</small></span></button><button className="zone-toggle" onClick={()=>toggleZone(zone)}>{zone.status==="ACTIVE"?"Close":"Activate"}</button></div>)}</div></div>}
      {(active==="Construction Zones"||active==="Projects")&&<div className="panel"><div className="panel-header"><h2>{active==="Projects"?"Projects":"Construction zones"}</h2>{active==="Projects"&&<button className="primary" onClick={createProject}><Plus size={14}/>Create project</button>}<span>{active==="Projects"?projects.length:zones.length} records</span></div><div className="table">{active==="Projects"?projects.map(p=><div className="table-row" key={p.id}><b>{p.name}</b><span>{p.locationName}</span><span>{p.status}</span></div>):zones.map(z=><div className="table-row" key={z.id}><b>{z.name}</b><span>{z.obstructionType}</span><button onClick={()=>toggleZone(z)}>{z.status==="ACTIVE"?"Close zone":"Activate"}</button></div>)}</div></div>}
      {active==="Simulations"&&project&&<Suspense fallback={<div className="panel empty-state">Loading simulation workspace…</div>}><PedestrianSimulation key={project.id} projectId={project.id} projectName={project.name} onPersist={persistSimulation}/></Suspense>}
      {active==="Winter Conditions"&&<div className="panel"><div className="panel-header"><h2>Winter conditions</h2><span className="demo-tag">{forecast?.source==="OPEN_METEO"?"OPEN-METEO FORECAST":"LOCAL SCENARIO"}</span></div><label>Scenario<select value={weatherScenario} onChange={event=>setWeatherScenario(event.target.value as Weather)}><option value="NORMAL">Normal winter morning</option><option value="FOG">Dense fog</option><option value="COLD">Cold winter morning</option></select></label>{forecastError&&<div className="inline-error">{forecastError}</div>}<div className="metric-grid"><div className="metric-card"><span>Temperature</span><strong>{forecast?`${forecast.temperature}°C`:"—"}</strong></div><div className="metric-card"><span>Forecast visibility</span><strong>{forecast?`${forecast.visibility} m`:"—"}</strong></div><div className="metric-card"><span>Wind speed</span><strong>{forecast?`${forecast.windSpeed} km/h`:"—"}</strong></div><div className="metric-card"><span>Precipitation</span><strong>{forecast?`${forecast.precipitation} mm`:"—"}</strong></div></div><p>{forecast?.note||"Forecast visibility is not street-level visibility. Unknown lighting remains unknown, and precipitation alone does not establish that a footpath is slippery."}</p><div className="condition-row"><span>Forecast timestamp</span><b>{forecast?.forecastTimestamp||"Unavailable"}</b></div><div className="condition-row"><span>Corridor lighting marked unknown</span><b>{unknownLightingEdges.length} segments</b></div><div className="condition-row"><span>Winter scenario in published corridor</span><b>{analysisCorridor?.snapshot?.weatherScenario||"Not loaded"}</b></div></div>}
      {active==="Accessibility Analysis"&&<div className="panel accessibility-panel"><div className="panel-header"><div><span className="eyebrow">PUBLISHED CORRIDOR AUDIT</span><h2>Accessibility screening</h2></div><span className="demo-tag">PROTOTYPE ASSUMPTIONS</span></div><p>This screen uses published edge attributes only. Unknown values remain unknown and are not treated as accessible.</p><div className="analysis-controls"><label>Pedestrian profile<select value={accessibilityProfile} onChange={event=>setAccessibilityProfile(event.target.value)}><option value="general">General pedestrian</option><option value="wheelchair">Wheelchair user</option><option value="elderly">Elderly pedestrian</option><option value="low-vision">Low-vision pedestrian</option><option value="stroller">Stroller user</option></select></label><label>Route condition<select value={layoutAnalysis} onChange={event=>setLayoutAnalysis(event.target.value)}><option value="CURRENT">Current state</option><option value="TEMPORARY">Temporary walkway</option><option value="SOUTH">South diversion</option></select></label></div><div className="metric-grid"><div className="metric-card"><div className="metric-icon cyan"><Accessibility/></div><span>Open step-free segments</span><strong>{stepFreeEdges.length}</strong></div><div className="metric-card"><div className="metric-icon amber"><MapPin/></div><span>Blocked segments</span><strong>{blockedEdges.length}</strong></div><div className="metric-card"><div className="metric-icon red"><AlertTriangle/></div><span>Unknown access attributes</span><strong>{unknownAccessEdges.length}</strong></div><div className="metric-card"><div className="metric-icon blue"><CloudFog/></div><span>Unknown lighting</span><strong>{unknownLightingEdges.length}</strong></div></div><div className="accessibility-summary"><div><span>PROFILE</span><b>{accessibilityProfile.replace("-"," ")}</b></div><div><span>CONFIGURATION</span><b>{layoutAnalysis==="CURRENT"?"Published corridor":layoutAnalysis==="TEMPORARY"?"Temporary walkway width ≥2.1 m":"South service lane"}</b></div><div><span>PRIMARY RESTRICTION</span><b>{blockedEdges[0]?.name||"No active blocked edge in published state"}</b></div></div><div className="table accessibility-table"><div className="table-row table-heading"><b>Segment</b><span>Clear width / status</span><span>Profile impact</span></div>{corridorEdges.map((edge:any)=>{
        const width=layoutAnalysis==="TEMPORARY"&&edge.id==="D-G"?2.1:edge.width;
        const stepFree=layoutAnalysis==="TEMPORARY"&&edge.id==="D-G"?true:edge.stepFree;
        const ramp=layoutAnalysis==="TEMPORARY"&&edge.id==="D-G"?true:edge.ramp;
        const inadequate=(accessibilityProfile==="wheelchair"||accessibilityProfile==="stroller")&&(edge.status==="BLOCKED"||width===null||width<1.5||stepFree!==true||ramp!==true);
        const lowVision=accessibilityProfile==="low-vision"&&(edge.lighting==="UNKNOWN"||edge.lighting==="POOR");
        const impact=edge.status==="BLOCKED"?"Excluded — blocked segment":inadequate?"Restricted — fails configured width/step-free threshold":lowVision?"Unknown/poor lighting — field verification required":"Suitable under published attributes";
        return <div className="table-row" key={edge.id}><b>{edge.name}</b><span>{edge.status} · {width===null?"width unknown":`${width} m`} · {stepFree===null?"step-free unknown":stepFree?"step-free":"not step-free"} · {ramp===null?"ramp unknown":ramp?"ramp known":"no ramp"}</span><span className={inadequate||lowVision||edge.status==="BLOCKED"?"impact-restricted":"impact-suitable"}>{impact}</span></div>
      })}</div><p className="data-limit">Minimum prototype thresholds: 1.5 m clear width and known step-free/ramp attributes. These are not legal or regulatory certifications.</p></div>}
      {active==="Reports"&&<div className="panel"><div className="panel-header"><div><span className="eyebrow">PUBLIC ISSUE WORKFLOW</span><h2>Pedestrian reports</h2></div><span>{reports.length} records</span></div><p>Submissions start pending and unverified. Notes and status changes are audited by the reviewing administrator.</p><div className="report-filters">{["ALL","PENDING","VERIFIED","REJECTED","RESOLVED"].map(status=><button key={status} className={reportFilter===status?"active":""} onClick={()=>setReportFilter(status)}>{status}</button>)}</div><div className="report-review-list">{reports.filter(report=>reportFilter==="ALL"||report.verificationStatus===reportFilter).map(report=><article className="report-review" key={report.id}><div><b>{report.location}</b><span>{report.issueType} · {report.description}</span><small>#{report.id.slice(-8).toUpperCase()} · Submitted {new Date(report.createdAt).toLocaleString()} · {report.pedestrianProfile?`Profile: ${report.pedestrianProfile}`:"Profile not supplied"} · Current state: {report.verificationStatus}{report.reviewedBy?` · Reviewed by ${report.reviewedBy.name}`:""}</small></div><label>Review note<textarea maxLength={1000} disabled={user?.role!=="ADMIN"} value={reportNotes[report.id]??report.reviewNote??""} onChange={event=>setReportNotes(current=>({...current,[report.id]:event.target.value}))}/></label><div className="report-review-actions"><select disabled={user?.role!=="ADMIN"} value={reportStatuses[report.id]??report.verificationStatus} onChange={event=>setReportStatuses(current=>({...current,[report.id]:event.target.value}))}><option>PENDING</option><option>VERIFIED</option><option>REJECTED</option><option>RESOLVED</option></select><button className="primary" disabled={user?.role!=="ADMIN"} onClick={()=>void reviewReport(report.id,reportStatuses[report.id]??report.verificationStatus,reportNotes[report.id]??report.reviewNote??"")}>Save review</button></div>{report.reviewHistory?.length>0&&<details><summary>Review history ({report.reviewHistory.length})</summary>{report.reviewHistory.map((review:any)=><p key={review.id}>{review.oldStatus} → {review.newStatus} · {review.reviewer?.name||"Admin"} · {review.note||"No note"} · {new Date(review.createdAt).toLocaleString()}</p>)}</details>}</article>)}</div>{reports.filter(report=>reportFilter==="ALL"||report.verificationStatus===reportFilter).length===0&&<div className="empty-state">No reports match this filter.</div>}</div>}
      {active==="Account"&&<div className="panel"><div className="panel-header"><div><span className="eyebrow">AUTHENTICATED SESSION</span><h2>Account and access</h2></div><span className="demo-tag">SERVER VERIFIED</span></div><div className="accessibility-summary"><div><span>NAME</span><b>{user?.name}</b></div><div><span>EMAIL</span><b>{user?.email}</b></div><div><span>ROLE / STATUS</span><b>{user?.role} · {user?.accountStatus}</b></div></div><p>Role permissions and project ownership are enforced by the backend. Pedestrian mode remains available without exposing private drafts.</p>{user?.role==="ADMIN"?<div className="table"><div className="panel-header"><h2>Engineer accounts</h2></div>{engineers.map(engineer=><div className="table-row" key={engineer.id}><b>{engineer.name}</b><span>{engineer.email}</span><span>{engineer.accountStatus}</span>{engineer.accountStatus==="PENDING"?<><button onClick={()=>void reviewEngineer(engineer.id,true)}>Approve</button><button onClick={()=>void reviewEngineer(engineer.id,false)}>Reject</button></>:null}</div>)}</div>:<p>Administrator-only engineer approval controls are available to the admin account.</p>}</div>}
    </section>
  </main>;
}

function CanvasGuard({children}:{children:React.ReactNode}) {return <>{children}</>}

export default function App(){
  const auth=useAuth();
  const protectedEngineer=auth.user&&(auth.user.role==="ENGINEER"||auth.user.role==="ADMIN");
  if(!auth.ready)return <div className="loading-screen">Restoring your secure session…</div>;
  return <>
    <Header user={auth.user} logout={auth.logout}/>
    <Routes>
      <Route path="/" element={<LandingPage user={auth.user}/>}/>
      <Route path="/pedestrian" element={<PedestrianPage user={auth.user}/>}/>
      <Route path="/login" element={protectedEngineer?<Navigate to="/engineer"/>:<LoginPage login={auth.login}/>}/>
      <Route path="/engineer" element={protectedEngineer?<EngineerPage user={auth.user}/>:<Navigate to="/login"/>}/>
      <Route path="*" element={<Navigate to="/"/>}/>
    </Routes>
  </>;
}