import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, StepForward, AlertTriangle, Download, Save } from "lucide-react";
import { PedestrianSimulationEngine, edgeKey } from "./simulationEngine";
import type { Layout, SimulationSnapshot, Weather } from "./simulationEngine";
import { api } from "../../services/api";

type Props = {
  projectId: string;
  projectName: string;
  initialWeather?: Weather;
  onPersist: (snapshot: SimulationSnapshot, layout: Layout, weather: Weather, publishedVersionId:string) => Promise<void>;
};

function SimulationPlan({snapshot,layout,weather}:{snapshot:SimulationSnapshot;layout:Layout;weather:Weather}) {
  const [view,setView]=useState<"OVERVIEW"|"ZONE"|"TOP">("OVERVIEW");
  const point=(id:string)=>{
    const p=snapshot.nodes[id]; if(!p)return [350,250];
    return [70+(p[0]+5)/9.2*560,55+(p[2]+3)/6*390];
  };
  const viewBox=view==="ZONE"?"80 150 460 300":view==="TOP"?"0 0 700 500":"0 0 700 500";
  return <div className="simulation-plan">
    <div className="simulation-plan-toolbar">
      <div><span className={`sim-status-dot ${snapshot.status.toLowerCase()}`}/><b>SIMULATED TOP PLAN</b></div>
      <div className="view-presets">{(["OVERVIEW","ZONE","TOP"] as const).map(preset=><button key={preset} className={view===preset?"active":""} onClick={()=>setView(preset)}>{preset==="TOP"?"Top plan":preset==="ZONE"?"Zone focus":"Overview"}</button>)}</div>
    </div>
    <svg viewBox={viewBox} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Deterministic pedestrian flow simulation">
      <defs>
        <pattern id="winterGrid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="#dbe5e8" strokeWidth="1"/></pattern>
        <filter id="agentShadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity=".22"/></filter>
      </defs>
      <rect width="700" height="500" fill={weather==="FOG"?"#e5eaec":"#edf2f3"}/>
      <rect width="700" height="500" fill="url(#winterGrid)" opacity=".45"/>
      <path d="M30 365 C160 330 230 390 360 340 S540 320 680 280" fill="none" stroke="#ccd7da" strokeWidth="78"/>
      <path d="M30 365 C160 330 230 390 360 340 S540 320 680 280" fill="none" stroke="#9fb0b6" strokeWidth="4" strokeDasharray="12 14"/>
      <g fill="#dde5e7" stroke="#cbd7da" strokeWidth="2">
        {[{x:82,y:72,w:112,h:92},{x:238,y:56,w:150,h:96},{x:430,y:72,w:168,h:92},{x:92,y:236,w:126,h:90},{x:360,y:232,w:196,h:92}].map((b,i)=><rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx="7"/>)}
      </g>
      {snapshot.edges.map(edge=>{
        const [x1,y1]=point(edge.from),[x2,y2]=point(edge.to);
        const blocked=edge.status==="BLOCKED";
        const restricted=edge.status==="RESTRICTED";
        const routeOverlay=layout==="PROPOSED"&&edge.id==="C-D";
        return <g key={edge.id||edgeKey(edge.from,edge.to)}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={blocked?"#d66c66":restricted?"#d5a84a":"#89adb5"} strokeWidth={blocked?11:7} strokeLinecap="round" strokeDasharray={blocked?"14 9":undefined}/>
          {routeOverlay&&<line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#57b7c5" strokeWidth="14" strokeLinecap="round"/>}
          {blocked&&<g transform={`translate(${(x1+x2)/2} ${(y1+y2)/2})`}><rect x="-28" y="-10" width="56" height="20" rx="4" fill="#d9a43f" stroke="#fff" strokeWidth="3"/><path d="M-18 7L18-7M-4 7L18-7" stroke="#5d4a24" strokeWidth="3"/></g>}
        </g>;
      })}
      {snapshot.nodes&&Object.entries(snapshot.nodes).map(([id])=>{
        const [x,y]=point(id);
        return <g key={id}><circle cx={x} cy={y} r="12" fill="#fff" stroke="#17384d" strokeWidth="4"/><text x={x} y={y+4} textAnchor="middle" fontSize="10" fontWeight="800" fill="#17384d">{id}</text></g>;
      })}
      {snapshot.agents.filter(a=>!a.completed&&!a.unreachable).slice(0,150).map(agent=>{
        if(agent.edgeIndex>=agent.route.length-1)return null;
        const from=agent.route[agent.edgeIndex],to=agent.route[agent.edgeIndex+1];
        const [x1,y1]=point(from),[x2,y2]=point(to);
        const edge=snapshot.edges.find(e=>(e.from===from&&e.to===to)||(e.from===to&&e.to===from));
        if(!edge)return null;
        const progress=Math.min(1,agent.edgeProgress/edge.distance);
        const lane=((agent.id%5)-2)*5;
        const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1;
        const x=x1+(x2-x1)*progress-lane*(dy/len),y=y1+(y2-y1)*progress+lane*(dx/len);
        const colors:Record<string,string>={GENERAL:"#168ba5",ELDERLY:"#d0a23a",WHEELCHAIR:"#5c9e67",LOW_VISION:"#9a72aa",STROLLER:"#d87661"};
        return <g key={agent.id} transform={`translate(${x} ${y})`} filter="url(#agentShadow)">
          {agent.queued&&<circle r="9" fill="#f4c96b" opacity=".45"/>}
          <circle r={agent.queued?5.5:5} fill={colors[agent.profile]||"#168ba5"} stroke="#fff" strokeWidth="2"/>
          <path d="M0-8L3-4L-3-4Z" fill="#17384d" transform={`rotate(${Math.atan2(dy,dx)*180/Math.PI+90})`}/>
        </g>;
      })}
      {snapshot.agents.filter(a=>a.completed).slice(-18).map(agent=>{
        const destination=agent.destination;const [x,y]=point(destination);
        return <circle key={`done-${agent.id}`} cx={x+(agent.id%6)*3} cy={y-12-(agent.id%4)*3} r="3" fill="#5b9d78" opacity=".65"/>;
      })}
      {weather==="FOG"&&<rect width="700" height="500" fill="#d4dde0" opacity=".12"/>}
    </svg>
    <div className="simulation-legend">
      <span><i className="agent general"/>Moving</span><span><i className="agent queued"/>Queued</span><span><i className="agent diverted"/>Diverted</span><span><i className="agent complete"/>Completed</span>
    </div>
  </div>;
}

export default function PedestrianSimulation({projectId,projectName,initialWeather="NORMAL",onPersist}:Props) {
  const [arrival,setArrival]=useState(6);
  const [duration,setDuration]=useState(600);
  const [population,setPopulation]=useState(40);
  const [weather,setWeather]=useState<Weather>(initialWeather);
  const [layout,setLayout]=useState<Layout>("EXISTING");
  const [speed,setSpeed]=useState(1);
  const [seed,setSeed]=useState(20261219);
  const [saveMessage,setSaveMessage]=useState("");
  const [viewChanged,setViewChanged]=useState(false);
  const [snapshot,setSnapshot]=useState<SimulationSnapshot|null>(null);
  const [loadError,setLoadError]=useState("");
  const [comparison,setComparison]=useState<SimulationSnapshot[]|null>(null);
  const [comparing,setComparing]=useState(false);
  const engineRef=useRef<PedestrianSimulationEngine|null>(null);
  const networkRef=useRef<{nodes:Record<string,[number,number,number]>;edges:Array<{id:string;from:string;to:string;distance:number;width:number|null;capacity:number;crossing:boolean;stepFree:boolean|null;ramp:boolean|null;lighting:number|null;status:"OPEN"|"RESTRICTED"|"BLOCKED"}>;origins:string[];destinations:string[]}|null>(null);
  const frameRef=useRef<number|null>(null);
  const lastRef=useRef<number>(0);
  const lastRenderRef=useRef<number>(0);
  const persistedRef=useRef(false);
  const publishedVersionRef=useRef("");
  const persistRef=useRef(onPersist);
  persistRef.current=onPersist;

  function createEngine(network:{nodes:Record<string,[number,number,number]>;edges:Array<{id:string;from:string;to:string;distance:number;width:number|null;capacity:number;crossing:boolean;stepFree:boolean|null;ramp:boolean|null;lighting:number|null;status:"OPEN"|"RESTRICTED"|"BLOCKED"}>;origins:string[];destinations:string[]}){
    const engine=new PedestrianSimulationEngine({duration,arrivalRate:arrival,weather,layout,startingPopulation:population,seed,network});
    engine.reset();engineRef.current=engine;lastRenderRef.current=0;setSnapshot(engine.snapshot());
  }
  useEffect(()=>{
    let active=true;
    api.publicCorridor(projectId).then((response:any)=>{
      if(!active)return;
      const nodes=Object.fromEntries(response.snapshot.nodes.map((node:any)=>[node.id,[node.x,0,node.z] as [number,number,number]]));
      const edges=response.snapshot.edges.map((edge:any)=>({
        id:edge.id,from:edge.from,to:edge.to,distance:edge.distance,width:edge.width,
        capacity:edge.capacity,crossing:edge.crossing!=="NONE",stepFree:edge.stepFree,ramp:edge.ramp,
        lighting:edge.lighting==="GOOD"?1:edge.lighting==="POOR"?.35:null,status:edge.status,
      }));
      const origins=response.snapshot.nodes.filter((node:any)=>node.kind==="ENTRANCE").map((node:any)=>node.id);
      const destinations=response.snapshot.nodes.filter((node:any)=>node.kind==="DESTINATION"||node.kind==="CROSSING").map((node:any)=>node.id);
      networkRef.current={nodes,edges,origins,destinations};
      createEngine(networkRef.current);
      publishedVersionRef.current=response.version.id;
      if(["NORMAL","FOG","COLD"].includes(response.snapshot.weatherScenario))setWeather(response.snapshot.weatherScenario);
    }).catch((error:any)=>{if(active)setLoadError(`Published simulation corridor unavailable: ${error.message}`)});
    return()=>{active=false};
  },[projectId]);
  useEffect(()=>()=>{if(frameRef.current!==null)cancelAnimationFrame(frameRef.current)},[]);

  useEffect(()=>{
    const engine=engineRef.current;
    if(!engine)return;
    engine.arrivalRate=arrival;engine.duration=duration;engine.weather=weather;engine.setLayout(layout);setViewChanged(true);setSnapshot(engine.snapshot());
  },[arrival,duration,weather,layout,seed]);

  useEffect(()=>{
    if(engineRef.current)engineRef.current.startingPopulation=population;
  },[population]);

  useEffect(()=>{
    function frame(now:number){
      const engine=engineRef.current;
      if(!engine){frameRef.current=requestAnimationFrame(frame);return}
      if(lastRef.current===0)lastRef.current=now;
      const elapsed=Math.min(.25,(now-lastRef.current)/1000);lastRef.current=now;
      if(engine.status==="RUNNING"){
        engine.tick(elapsed*speed);
        const snapshot=engine.snapshot();
        const completed=snapshot.status==="COMPLETED";
        if(now-lastRenderRef.current>=100||completed){
          setSnapshot(snapshot);
          lastRenderRef.current=now;
        }
        if(completed&&!persistedRef.current){
          persistedRef.current=true;
          void persistRef.current(engine.snapshot(),layout,weather,publishedVersionRef.current).catch(error=>setLoadError(`Could not save simulation: ${error.message}`));
        }
      }
      frameRef.current=requestAnimationFrame(frame);
    }
    frameRef.current=requestAnimationFrame(frame);
    return ()=>{if(frameRef.current!==null)cancelAnimationFrame(frameRef.current);frameRef.current=null;lastRef.current=0};
  },[speed,layout,weather]);

  function play(){const engine=engineRef.current;if(!engine)return;if(engine.status==="COMPLETED")engine.reset();persistedRef.current=false;lastRenderRef.current=0;engine.play();setSnapshot(engine.snapshot())}
  function pause(){engineRef.current?.pause();setSnapshot(engineRef.current?.snapshot()||null)}
  function reset(){persistedRef.current=false;lastRenderRef.current=0;setSaveMessage("");setViewChanged(false);if(networkRef.current)createEngine(networkRef.current)}
  function step(){const engine=engineRef.current;if(!engine)return;engine.step(1);setSnapshot(engine.snapshot())}
  async function saveRun(){
    if(!engineRef.current)return;
    setSaveMessage("Saving actual run…");
    try{
      await persistRef.current(engineRef.current.snapshot(),layout,weather,publishedVersionRef.current);
      setSaveMessage("Run saved to the project history.");
    }catch(error){
      setSaveMessage(`Save failed: ${error instanceof Error?error.message:String(error)}`);
    }
  }
  function exportCsv(){
    if(!s)return;
    const rows=[
      ["time","completed","active","queue","congestion_percent","layout","weather","seed"],
      ...s.series.map(point=>[point.time,point.completed,point.active,point.queue,point.congestion,layout,weather,seed]),
    ];
    const csv=rows.map(row=>row.join(",")).join("\n");
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
    const link=document.createElement("a");
    link.href=url;link.download=`passageworks-simulation-${seed}-${layout.toLowerCase()}.csv`;link.click();
    URL.revokeObjectURL(url);
  }
  async function compareLayouts(){
    const network=networkRef.current;
    if(!network)return;
    setComparing(true);setLoadError("");setComparison(null);
    try{
      const results:SimulationSnapshot[]=[];
      for(const scenarioLayout of ["EXISTING","PROPOSED","ALTERNATIVE"] as const){
        const engine=new PedestrianSimulationEngine({duration,arrivalRate:arrival,weather,layout:scenarioLayout,startingPopulation:population,seed,network});
        engine.reset();
        while(engine.status!=="COMPLETED"&&engine.status!=="ERROR")engine.tick(1);
        const result=engine.snapshot();
        await persistRef.current(result,scenarioLayout,weather,publishedVersionRef.current);
        results.push(result);
      }
      setComparison(results);
    }catch(error){setLoadError(`Could not complete layout comparison: ${error instanceof Error?error.message:String(error)}`)}
    finally{setComparing(false)}
  }

  const s=snapshot;
  if(loadError)return <div className="panel inline-error">{loadError}</div>;
  if(!s)return <div className="panel empty-state">Loading the active published corridor…</div>;
  return <div className="sim-control-room">
    <div className="sim-room-header"><div><span className="eyebrow">PEDESTRIAN FLOW SIMULATION</span><h2>{projectName}</h2></div><div className={`sim-status ${s?.status.toLowerCase()}`}>{s?.status||"READY"} <b>{s?`${Math.floor(s.time)}s / ${s.duration}s`: "0 / 0"}</b></div></div>
    <div className="sim-workspace">
      <div className="sim-canvas"><SimulationPlan snapshot={s} layout={layout} weather={weather}/></div>
      <aside className="sim-controls">
        <h3>Controls</h3>
        <div className="playback"><button onClick={play}><Play size={15}/>Play</button><button onClick={pause}><Pause size={15}/>Pause</button><button onClick={step}><StepForward size={15}/>Step</button><button onClick={reset}><RotateCcw size={15}/>Reset</button></div>
        <label>Playback speed<select value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value={1}>1x</option><option value={2}>2x</option><option value={4}>4x</option></select></label>
        <label>Starting population: {population}<input type="range" min={10} max={80} value={population} disabled={s?.status==="RUNNING"} onChange={e=>setPopulation(Number(e.target.value))}/></label>
        <label>Arrival rate: {arrival} pedestrians/min<input type="range" min={0} max={30} step={1} value={arrival} onChange={e=>setArrival(Number(e.target.value))}/></label>
        <label>Duration: {duration}s<select value={duration} onChange={e=>setDuration(Number(e.target.value))}><option value={300}>5 minutes</option><option value={600}>10 minutes</option><option value={1200}>20 minutes</option></select></label>
        <label>Weather<select value={weather} onChange={e=>setWeather(e.target.value as Weather)}><option value="NORMAL">Normal winter</option><option value="FOG">Dense fog</option><option value="COLD">Cold morning</option></select></label>
        <label>Construction layout<select value={layout} onChange={e=>setLayout(e.target.value as Layout)}><option value="EXISTING">A. Existing layout</option><option value="PROPOSED">B. Proposed walkway</option><option value="ALTERNATIVE">C. Alternative route</option></select></label>
        <label>Deterministic seed<input type="number" min={1} max={999999} value={seed} onChange={e=>setSeed(Number(e.target.value)||20261219)}/></label>
        <div className="profile-mix"><span>Pedestrian mix</span><b>55% general · 13% elderly · 14% wheelchair · 10% low-vision · 8% stroller</b></div>
        {viewChanged&&<div className="config-changed">Configuration changed — restart run for the exact new state.</div>}
        <button className="secondary full" onClick={()=>void compareLayouts()} disabled={comparing||s?.status==="RUNNING"}>{comparing?"Comparing layouts…":"Compare all three layouts"}</button>
        <div className="simulation-actions"><button className="secondary" onClick={()=>void saveRun()}><Save size={14}/>Save run</button><button className="secondary" onClick={exportCsv}><Download size={14}/>Export CSV</button></div>
        {saveMessage&&<div className="status-banner">{saveMessage}</div>}
        {s?.diagnostic&&<div className="inline-error"><AlertTriangle size={15}/>{s.diagnostic}</div>}
      </aside>
    </div>
    <div className="sim-bottom">
      <div className="sim-metrics">
        <div><span>Generated</span><b>{s?.generated||0}</b></div><div><span>Active</span><b>{s?.agents.filter(a=>!a.completed&&!a.unreachable).length||0}</b></div><div><span>Completed</span><b>{s?.completed||0}</b></div><div><span>Unreachable</span><b>{s?.unreachable||0}</b></div>
        <div><span>Avg travel</span><b>{s?.averageTravelTime.toFixed(1)||"0.0"}s</b></div><div><span>Avg wait</span><b>{s?.averageWaitingTime.toFixed(1)||"0.0"}s</b></div><div><span>Max queue</span><b>{s?.maxQueue||0}</b></div><div><span>Congestion</span><b>{s?.congestionLevel||"LOW"}</b></div>
        <div><span>Throughput</span><b>{s?.throughput.toFixed(2)||"0.00"} / min</b></div><div><span>Accessibility failures</span><b>{s?.accessibilityFailures||0}</b></div>
      </div>
      <div className="sim-chart"><h3>Congestion and queue timeline</h3>{s?.series.length?<svg viewBox="0 0 600 100">{s.series.map((p,i,array)=>{
        const x=array.length>1?i/(array.length-1)*600:0;const y1=95-p.congestion*.75;const y2=95-Math.min(p.queue,20)*4;
        return <g key={i}><circle cx={x} cy={y1} r="2" fill="#168ba5"/><circle cx={x} cy={y2} r="2" fill="#d39a32"/></g>
      })}</svg>:<div className="empty-state">Metrics begin after the simulation advances.</div>}</div>
    </div>
    <div className="bottleneck-panel">
      <div><span className="eyebrow">IDENTIFIED BOTTLENECKS</span><b>{s.bottlenecks.length?s.bottlenecks.length:"No active"} constraints</b></div>
      {s.bottlenecks.length?<div className="bottleneck-list">{s.bottlenecks.map(name=>{
        const edge=s.edges.find(item=>edgeKey(item.from,item.to)===(name.includes("-")?name:""));
        const occupancy=edge? s.occupancy[edgeKey(edge.from,edge.to)]||0:0;
        const reason=occupancy/((edge?.capacity||1))>=1?"At or above modeled capacity":occupancy/((edge?.capacity||1))>=.75?"Peak occupancy above 75%":"Observed delay";
        return <div key={name}><span>{name}</span><b>{occupancy}/{edge?.capacity||0}</b><small>{reason}</small></div>;
      })}</div>:<p>No segment is currently exceeding the model's 75% congestion threshold.</p>}
    </div>
    {comparison&&<div className="sim-chart"><h3>Deterministic layout comparison · simulated · same seed and demand</h3><div className="table">{comparison.map(result=><div className="table-row" key={result.configuration.layout}><b>{result.configuration.layout}</b><span>{result.completed} processed</span><span>{result.averageTravelTime.toFixed(1)} s average</span><span>{result.congestionLevel} congestion</span><span>{result.maxQueue} max queue</span><span>{result.accessibilityFailures} access failures</span></div>)}</div></div>}
  </div>;
}
