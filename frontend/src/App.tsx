import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { jsPDF } from "jspdf";
import {
  Accessibility, Activity, AlertTriangle, BarChart3, Building2, ChevronRight,
  CloudFog, Construction, FileDown, LayoutDashboard, LogIn, LogOut,
  MapPin, Plus, Settings, Snowflake, Sun, X
} from "lucide-react";
import { api } from "./services/api";
import PedestrianSimulation from "./features/simulation/PedestrianSimulation";
import type { Layout, SimulationSnapshot, Weather } from "./features/simulation/simulationEngine";

type User = { id:string; name:string; email:string; role:"PEDESTRIAN"|"ENGINEER"|"ADMIN"; accountStatus:string };

function useAuth() {
  const [user,setUser]=useState<User|null>(()=>JSON.parse(localStorage.getItem("pw_user")||"null"));
  const login=async(email:string,password:string)=>{
    const data=await api.login(email,password);
    localStorage.setItem("pw_token",data.token);localStorage.setItem("pw_user",JSON.stringify(data.user));setUser(data.user);return data.user;
  };
  const logout=()=>{localStorage.removeItem("pw_token");localStorage.removeItem("pw_user");setUser(null)};
  return {user,login,logout};
}

function Header({user,logout}:{user:User|null;logout:()=>void}) {
  return <header className="topbar">
    <Link className="brand" to="/"><span className="brand-mark"><Snowflake size={18}/></span><span>PASSAGEWORKS <b>WINTER</b></span></Link>
    <nav>
      <Link to="/">Pedestrian planner</Link>
      {(user?.role==="ENGINEER"||user?.role==="ADMIN")&&<Link to="/engineer">Engineer workspace</Link>}
      {user?<button className="account-button" onClick={logout}><LogOut size={15}/>{user.name}</button>:<Link className="account-button" to="/login"><LogIn size={15}/>Sign in</Link>}
    </nav>
  </header>;
}

function PedestrianPage(_props:{user:User|null}) {
  const [source,setSource]=useState("A");const[destination,setDestination]=useState("E");const[profile,setProfile]=useState("general");const[weather,setWeather]=useState("NORMAL");
  const[weatherData,setWeatherData]=useState<any>(null);const[routes,setRoutes]=useState<any>(null);const[loading,setLoading]=useState(false);const[error,setError]=useState("");
  const[reportOpen,setReportOpen]=useState(false);const[reportForm,setReportForm]=useState({location:"",issueType:"BLOCKED_FOOTPATH",description:""});

  useEffect(()=>{api.weather(weather).then(setWeatherData).catch(()=>setWeatherData(null));},[weather]);
  async function findRoutes(){setLoading(true);setError("");try{const p=new URLSearchParams({source,destination,profile,weather});setRoutes(await api.routes(p));}catch(e:any){setError(e.message)}finally{setLoading(false)}}
  useEffect(()=>{findRoutes()},[]);
  async function submitReport(){try{await api.report(reportForm);setReportOpen(false);setReportForm({location:"",issueType:"BLOCKED_FOOTPATH",description:""})}catch(e:any){setError(e.message)}}
  const names:any={A:"Metro Station Gate",B:"Market Junction",C:"Central Market",D:"Construction Footpath",E:"Campus Access",F:"West Arcade",G:"North Crossing"};

  return <main className="pedestrian-shell">
    <aside className="route-panel">
      <div className="panel-heading"><div><span className="eyebrow">WINTER JOURNEY PLANNER</span><h1>Plan an accessible route</h1></div><MapPin size={22}/></div>
      <label>From
        <select value={source} onChange={e=>setSource(e.target.value)}>{(Object.entries(names) as [string,string][]).map(([k,v])=> <option key={k} value={k}>{v}</option>)}</select>
      </label>
      <label>To
        <select value={destination} onChange={e=>setDestination(e.target.value)}>{(Object.entries(names) as [string,string][]).map(([k,v])=> <option key={k} value={k}>{v}</option>)}</select>
      </label>
      <label>Pedestrian profile
        <select value={profile} onChange={e=>setProfile(e.target.value)}><option value="general">General pedestrian</option><option value="wheelchair">Wheelchair user</option><option value="elderly">Elderly pedestrian</option><option value="low-vision">Low-vision pedestrian</option><option value="stroller">Stroller user</option></select>
      </label>
      <label>Winter scenario
        <select value={weather} onChange={e=>setWeather(e.target.value)}><option value="NORMAL">Normal winter morning</option><option value="FOG">Dense fog</option><option value="COLD">Cold winter morning</option></select>
      </label>
      <button className="primary full" onClick={findRoutes} disabled={loading}>{loading?"Calculating…":"Find winter-aware routes"}<ChevronRight size={17}/></button>
      {error&&<div className="inline-error"><AlertTriangle size={16}/>{error}</div>}

      {routes&&<div className="route-list">
        <div className="list-title"><span>{routes.routes.length} ROUTES FOUND</span><span className="demo-tag">DEMO CORRIDOR</span></div>
        {routes.routes.map((route:any,i:number)=><div className={`route-card ${i===0?"recommended":""}`} key={i}>
          <div className="route-card-head"><span>{i===0?"RECOMMENDED":`ALTERNATIVE ${i}`}</span><b>{route.distance} m</b></div>
          <div className="route-metric"><strong>{route.time} min</strong><span>{route.nodes.join(" → ")}</span></div>
          <p>{route.explanation}</p>
        </div>)}
      </div>}
    </aside>
    <section className="map-area">
      <div className="map-toolbar"><span><span className="status-dot"/> Corridor network</span><span className="legend"><i/> Pedestrian path <i className="closed"/> Construction closure</span></div>
      <div className="map-canvas">
        <svg viewBox="0 0 700 600" role="img" aria-label="Synthetic pedestrian corridor map">
          <rect width="700" height="600" fill="#eef2f4"/><path d="M0 390 C180 350 300 420 700 330" fill="none" stroke="#cbd5dc" strokeWidth="62"/>
          <path d="M110 70 C150 220 180 390 300 560" fill="none" stroke="#dfe6e9" strokeWidth="34"/>
          <g fill="#dde4e7">{[0,1,2,3,4,5].map(i=><rect key={i} x={470+(i%2)*75} y={70+Math.floor(i/2)*120} width="64" height="86" rx="4"/>)}</g>
          <path d="M110 110 L250 210 L390 290 L540 390" fill="none" stroke="#b4dde6" strokeWidth="15" strokeLinecap="round"/>
          <path d="M250 210 L590 130 L540 390" fill="none" stroke="#73aab8" strokeWidth="11" strokeLinecap="round"/>
          <path d="M390 290 L540 390 L590 130" fill="none" stroke="#91bdc7" strokeWidth="11" strokeLinecap="round" strokeDasharray="4 8"/>
          {routes?.routes[0]&&<polyline points={routes.routes[0].nodes.map((n:string)=>({A:"110,110",B:"250,210",C:"390,290",D:"330,430",E:"540,390",F:"590,130",G:"500,260"}[n])).join(" ")} fill="none" stroke="#0f9dbc" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/>}
          {[["A",110,110,"Metro"],["B",250,210,"Market"],["C",390,290,"Central"],["D",330,430,"Construction"],["E",540,390,"Campus"],["F",590,130,"West arcade"],["G",500,260,"North"]].map(([k,x,y,label]:any)=><g key={k}><circle cx={x} cy={y} r="18" fill="#fff" stroke="#17384d" strokeWidth="4"/><text x={x} y={y+5} textAnchor="middle" fontSize="12" fontWeight="700" fill="#17384d">{k}</text><text x={x} y={y+34} textAnchor="middle" fontSize="11" fill="#52636d">{label}</text></g>)}
        </svg>
        {routes&&<div className="obstruction-card"><AlertTriangle size={17}/><div><b>Known construction</b><span>{routes.obstructions.length?routes.obstructions.map((z:any)=>z.name).join(", "):"No active zones"}</span></div></div>}
      </div>
      {weatherData&&<div className="weather-strip"><div><CloudFog size={19}/><span><b>{weatherData.temperature}°C</b><small>{weatherData.source==="OPEN_METEO"?"OPEN-METEO":"LOCAL FALLBACK"}</small></span></div><div><Sun size={19}/><span><b>{weatherData.visibility} m</b><small>Forecast visibility</small></span></div><div><Activity size={19}/><span><b>{weatherData.windSpeed} km/h</b><small>Wind</small></span></div><div><Snowflake size={19}/><span><b>{weatherData.precipitation} mm</b><small>Precipitation</small></span></div></div>}
    </section>
    <button className="report-fab" onClick={()=>setReportOpen(true)}><AlertTriangle size={17}/>Report a problem</button>
    {reportOpen&&<div className="modal-backdrop"><div className="modal"><button className="modal-close" onClick={()=>setReportOpen(false)}><X/></button><h2>Report a pedestrian issue</h2><label>Location<input value={reportForm.location} onChange={e=>setReportForm({...reportForm,location:e.target.value})}/></label><label>Issue type<select value={reportForm.issueType} onChange={e=>setReportForm({...reportForm,issueType:e.target.value})}><option>BLOCKED_FOOTPATH</option><option>MISSING_RAMP</option><option>INACCESSIBLE_CROSSING</option><option>LIGHTING</option></select></label><label>Description<textarea value={reportForm.description} onChange={e=>setReportForm({...reportForm,description:e.target.value})}/></label><button className="primary full" onClick={submitReport} disabled={!reportForm.location||!reportForm.description}>Submit report</button></div></div>}
  </main>;
}

function LoginPage({login}:{login:(email:string,password:string)=>Promise<User>}) {
  const navigate=useNavigate();const[email,setEmail]=useState("engineer@passageworks.demo");const[password,setPassword]=useState("PassageWorks!2026");const[error,setError]=useState("");
  async function handle(e:React.FormEvent){e.preventDefault();setError("");try{const u=await login(email,password);navigate(u.role==="PEDESTRIAN"?"/":"/engineer")}catch(e:any){setError(e.message)}}
  return <main className="login-shell"><form className="login-card" onSubmit={handle}><div className="brand login-brand"><span className="brand-mark"><Snowflake size={18}/></span><span>PASSAGEWORKS <b>WINTER</b></span></div><h1>Engineer access</h1><p>Use a seeded development account or approved engineer account.</p><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label>{error&&<div className="inline-error"><AlertTriangle size={16}/>{error}</div>}<button className="primary full">Sign in</button><div className="demo-credentials"><b>Development-only demo password</b><code>PassageWorks!2026</code></div></form></main>;
}

function DigitalTwin({barriers=true,walkway=true}:{barriers?:boolean;walkway?:boolean}) {
  return <Canvas camera={{position:[7,7,10],fov:45}} shadows>
    <color attach="background" args={["#dce6ea"]}/><ambientLight intensity={1.2}/><directionalLight position={[5,10,5]} intensity={1.5} castShadow/>
    <group position={[0,-1,0]}>
      <mesh position={[0,0,0]} receiveShadow><boxGeometry args={[12,.12,5]}/><meshStandardMaterial color="#3d4a52"/></mesh>
      <mesh position={[0,.08,-3.2]} receiveShadow><boxGeometry args={[12,.18,1.4]}/><meshStandardMaterial color="#e9ece9"/></mesh>
      {[-5,-2,1,4].map(x=><mesh key={x} position={[x,1.2,-3.2]}><boxGeometry args={[1.5,2.4,1.2]}/><meshStandardMaterial color="#7f9da8"/></mesh>)}
      {[-4,-1,2,5].map(x=><group key={x} position={[x,1,-1]}><mesh><cylinderGeometry args={[.05,0.05,2]}/><meshStandardMaterial color="#263943"/></mesh><mesh position={[0,1,0]}><sphereGeometry args={[.18]}/><meshStandardMaterial color="#fff5b5"/></mesh></group>)}
      {[-3,-1.5,0,1.5].map(x=>barriers&&<mesh key={x} position={[x,.55,-2.3]}><boxGeometry args={[1.1,.55,.18]}/><meshStandardMaterial color="#d5a62a"/></mesh>)}
      {walkway&&<mesh position={[2.5,.25,-3.2]}><boxGeometry args={[3.5,.3,.8]}/><meshStandardMaterial color="#62b5c9"/></mesh>}
      {walkway&&<mesh position={[4.15,.18,-2.75]} rotation={[0,0,-.55]}><boxGeometry args={[1.5,.25,.8]}/><meshStandardMaterial color="#62b5c9"/></mesh>}
      {[[-4,-3.7],[-3,-3.8],[-2,-3.6],[3,-3.8],[4,-3.7],[5,-3.9]].map(([x,z],i)=><mesh key={i} position={[x,.4,z]}><sphereGeometry args={[.18]}/><meshStandardMaterial color={i%2?"#0f9dbc":"#ef7d5c"}/></mesh>)}
    </group>
    <OrbitControls enablePan zoomSpeed={.7}/>
  </Canvas>;
}

function EngineerPage({user}:{user:User|null}) {
  const [active,setActive]=useState("Overview");const[projects,setProjects]=useState<any[]>([]);const[project,setProject]=useState<any>(null);const[zones,setZones]=useState<any[]>([]);const[reports,setReports]=useState<any[]>([]);
  const[engineers,setEngineers]=useState<any[]>([]);
  const[simulations,setSimulations]=useState<any[]>([]);const[barriers,setBarriers]=useState(true);const[walkway,setWalkway]=useState(true);const[message,setMessage]=useState("");
  useEffect(()=>{api.projects().then(async ps=>{setProjects(ps);if(ps[0]){setProject(await api.project(ps[0].id));setZones(await api.zones(ps[0].id));setSimulations(await api.simulations(ps[0].id))}}).catch(e=>setMessage(e.message));api.reports().then(setReports).catch(()=>{});if(user?.role==="ADMIN")api.engineers().then(setEngineers).catch(()=>{})},[]);

  async function toggleZone(z:any){try{const zone=await api.updateZone(z.id,{status:z.status==="ACTIVE"?"INACTIVE":"ACTIVE"});setZones(zones.map(x=>x.id===zone.id?zone:x));setMessage("Construction zone updated; pedestrian routing will now read the new status.")}catch(e:any){setMessage(e.message)}}
  async function persistSimulation(snapshot:SimulationSnapshot,selectedLayout:Layout,selectedWeather:Weather){
    if(!project)return;
    const result=await api.runSimulation({
      projectId:project.id,
      scenario:`INTERACTIVE_${selectedLayout}_${selectedWeather}`,
      pedestrianCount:snapshot.generated,
      layout:selectedLayout,
      weather:selectedWeather,
      engineResults:snapshot,
    });
    setSimulations(current=>[result,...current]);
  }
  async function addTemporaryWalkway(){if(!project)return;try{const now=new Date(),end=new Date(Date.now()+86400000*30);const z=await api.createZone(project.id,{name:"Temporary Accessible Walkway",obstructionType:"TEMPORARY_WALKWAY",geometry:{edge:"D-G",walkway:true,ramp:true},status:"ACTIVE",startTime:now.toISOString(),endTime:end.toISOString(),accessibilityImpact:"Step-free temporary route"});setZones([z,...zones]);setWalkway(true);setMessage("Temporary walkway saved in the construction zone database.")}catch(e:any){setMessage(e.message)}}
  async function createProject(){
    const name=window.prompt("Project name","Winter Pedestrian Upgrade");
    if(!name)return;
    const locationName=window.prompt("Demonstration location","Ring Road Corridor");
    if(!locationName)return;
    try{
      const created=await api.createProject({name,locationName,description:"Engineer-created winter pedestrian construction project.",status:"ACTIVE"});
      setProjects([created,...projects]);setProject(created);setMessage("Project created and persisted in SQLite.");
    }catch(e:any){setMessage(e.message)}
  }
  function downloadReport(){
    const doc=new jsPDF();doc.setFontSize(18);doc.text("PassageWorks Winter Engineering Report",14,18);doc.setFontSize(10);doc.text(`Project: ${project?.name||"No project"}`,14,30);doc.text(`Location: ${project?.locationName||"Synthetic corridor"}`,14,36);doc.text("Winter scenario: Selectable in the simulation workspace",14,42);doc.text("Construction zones:",14,52);zones.forEach((z,i)=>doc.text(`${i+1}. ${z.name} — ${z.status} — ${z.accessibilityImpact}`,18,58+i*7));let y=64+zones.length*7;doc.text("Simulation metrics (simulated):",14,y);simulations.slice(0,3).forEach((s,i)=>doc.text(`${i+1}. ${s.congestionLevel} congestion, ${s.averageTravelTime} seconds average`,18,y+7+i*7));doc.text("Data limitations: synthetic network; forecast visibility is not street-level visibility.",14,280);doc.save("passageworks-winter-report.pdf");
  }
  const openReports=reports.filter(r=>r.verificationStatus==="PENDING").length;
  const nav=[["Overview",LayoutDashboard],[ "Projects",Building2],["Digital Twin",Construction],[ "Construction Zones",MapPin],["Simulations",Activity],["Winter Conditions",CloudFog],["Accessibility Analysis",Accessibility],["Reports",FileDown],["Account",Settings]];

  return <main className="engineer-shell">
    <aside className="sidebar"><div className="sidebar-brand"><span className="brand-mark"><Snowflake size={16}/></span><b>PASSAGEWORKS</b></div><div className="sidebar-project"><small>CURRENT PROJECT</small><b>{project?.name||"Loading…"}</b><span>Active / Winter works</span></div><nav>{nav.map(([label,Icon]:any)=><button key={label} className={active===label?"active":""} onClick={()=>setActive(label)}><Icon size={17}/>{label}</button>)}</nav><div className="sidebar-user"><span>{user?.name?.[0]||"E"}</span><div><b>{user?.name}</b><small>{user?.role}</small></div></div></aside>
    <section className="engineer-content">
      <header className="engineer-header"><div><span className="eyebrow">ENGINEER WORKSPACE</span><h1>{active}</h1></div><div className="header-actions"><button className="secondary" onClick={downloadReport}><FileDown size={16}/>Export report</button><button className="primary" onClick={()=>setActive("Digital Twin")}><Plus size={16}/>Modify layout</button></div></header>
      {message&&<div className="status-banner">{message}</div>}
      {active==="Overview"&&<>
        <div className="metric-grid">
          <div className="metric-card"><div className="metric-icon cyan"><Building2/></div><span>Active projects</span><strong>{projects.filter(p=>p.status==="ACTIVE").length}</strong></div>
          <div className="metric-card"><div className="metric-icon amber"><Construction/></div><span>Construction zones</span><strong>{zones.length}</strong></div>
          <div className="metric-card"><div className="metric-icon red"><AlertTriangle/></div><span>Open pedestrian reports</span><strong>{openReports}</strong></div>
          <div className="metric-card"><div className="metric-icon blue"><BarChart3/></div><span>Simulation runs</span><strong>{simulations.length}</strong></div>
        </div>
        <div className="dashboard-grid"><div className="panel"><div className="panel-header"><h2>Active project</h2><button onClick={()=>setActive("Projects")}>View details</button></div>{project&&<div className="project-summary"><div><span>Project</span><b>{project.name}</b></div><div><span>Corridor</span><b>{project.locationName}</b></div><div><span>Status</span><b className="approved">ACTIVE</b></div></div>}<h3>Recent project activity</h3>{zones.slice(0,3).map(z=><div className="activity-row" key={z.id}><Construction size={16}/><span><b>{z.name}</b><small>{z.status} · Updated {new Date(z.updatedAt).toLocaleDateString()}</small></span></div>)}</div><div className="panel"><div className="panel-header"><h2>Winter conditions</h2><span className="demo-tag">SIMULATED</span></div><div className="weather-overview"><CloudFog/><div><b>Dense fog scenario</b><span>350 m forecast visibility</span></div></div><div className="condition-row"><span>Forecast validity</span><b>Model data</b></div><div className="condition-row"><span>Lighting status</span><b>Unknown</b></div><div className="condition-row"><span>Sidewalk slipperiness</span><b>Not inferred</b></div></div></div>
      </>}
      {active==="Digital Twin"&&<div className="twin-layout"><div className="twin-viewport"><CanvasGuard><DigitalTwin barriers={barriers} walkway={walkway}/></CanvasGuard></div><div className="twin-controls"><h2>Layout controls</h2><label><input type="checkbox" checked={barriers} onChange={e=>setBarriers(e.target.checked)}/>Show barriers</label><label><input type="checkbox" checked={walkway} onChange={e=>setWalkway(e.target.checked)}/>Show temporary walkway</label><button className="secondary full" onClick={()=>setWalkway(!walkway)}>Switch construction layout</button><button className="primary full" onClick={addTemporaryWalkway}><Plus size={16}/>Add temporary walkway</button><h3>Active zones</h3>{zones.map(z=><button className="zone-row" key={z.id} onClick={()=>toggleZone(z)}><span className={z.status==="ACTIVE"?"zone-active":"zone-inactive"}/><div><b>{z.name}</b><small>{z.status}</small></div></button>)}</div></div>}
      {(active==="Construction Zones"||active==="Projects")&&<div className="panel"><div className="panel-header"><h2>{active==="Projects"?"Projects":"Construction zones"}</h2>{active==="Projects"&&<button className="primary" onClick={createProject}><Plus size={14}/>Create project</button>}<span>{active==="Projects"?projects.length:zones.length} records</span></div><div className="table">{active==="Projects"?projects.map(p=><div className="table-row" key={p.id}><b>{p.name}</b><span>{p.locationName}</span><span>{p.status}</span></div>):zones.map(z=><div className="table-row" key={z.id}><b>{z.name}</b><span>{z.obstructionType}</span><button onClick={()=>toggleZone(z)}>{z.status==="ACTIVE"?"Close zone":"Activate"}</button></div>)}</div></div>}
      {active==="Simulations"&&<PedestrianSimulation projectName={project?.name||"Lajpat Nagar Winter Corridor"} onPersist={persistSimulation}/>}
      {["Winter Conditions","Accessibility Analysis","Reports","Account"].includes(active)&&<div className="panel"><h2>{active}</h2>{active==="Reports"?<div className="table">{reports.map(r=><div className="table-row" key={r.id}><b>{r.location}</b><span>{r.issueType}</span><select value={r.verificationStatus} onChange={async e=>{const row=await api.updateReport(r.id,e.target.value);setReports(reports.map(x=>x.id===row.id?row:x))}}><option>PENDING</option><option>VERIFIED</option><option>REJECTED</option><option>RESOLVED</option></select></div>)}</div>:active==="Account"?(<><p>Engineer account and role permissions are enforced by the backend.</p>{user?.role==="ADMIN"?<div className="table">{engineers.map(e=><div className="table-row" key={e.id}><b>{e.name}</b><span>{e.email}</span><span>{e.accountStatus}</span>{e.accountStatus==="PENDING"?<button onClick={async()=>{const row=await api.approveEngineer(e.id,true);setEngineers(engineers.map(x=>x.id===row.id?{...x,accountStatus:row.accountStatus}:x))}}>Approve</button>:null}</div>)}</div>:<p>Administrator-only account controls are available to the seeded admin.</p>}</>):<p>Accessibility, winter forecast, and simulation analysis are shown in the workspace panels.</p>}</div>}
    </section>
  </main>;
}

function CanvasGuard({children}:{children:React.ReactNode}) {return <>{children}</>}

export default function App(){
  const auth=useAuth();
  const protectedEngineer=auth.user&&(auth.user.role==="ENGINEER"||auth.user.role==="ADMIN");
  return <>
    <Header user={auth.user} logout={auth.logout}/>
    <Routes>
      <Route path="/" element={<PedestrianPage user={auth.user}/>}/>
      <Route path="/login" element={protectedEngineer?<Navigate to="/engineer"/>:<LoginPage login={auth.login}/>}/>
      <Route path="/engineer" element={protectedEngineer?<EngineerPage user={auth.user}/>:<Navigate to="/login"/>}/>
      <Route path="*" element={<Navigate to="/"/>}/>
    </Routes>
  </>;
}