import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Pause, Play, RotateCcw, StepForward, AlertTriangle } from "lucide-react";
import { PedestrianSimulationEngine, edgeKey } from "./simulationEngine";
import type { Layout, SimulationSnapshot, Weather } from "./simulationEngine";
import { api } from "../../services/api";

type Props = {
  projectId: string;
  projectName: string;
  initialWeather?: Weather;
  onPersist: (snapshot: SimulationSnapshot, layout: Layout, weather: Weather, publishedVersionId:string) => Promise<void>;
};

const profileColors:Record<string,string> = {
  GENERAL:"#2cadd1",ELDERLY:"#d6a84b",WHEELCHAIR:"#8ac66b",LOW_VISION:"#b27cc7",STROLLER:"#e77865",
};

function AgentModel({snapshot}:{snapshot:SimulationSnapshot}) {
  const coords:Record<string,[number,number,number]> = {};
  Object.entries(snapshot.nodes).forEach(([node,p])=>coords[node]=p);
  return <>{snapshot.agents.filter(a=>!a.completed&&!a.unreachable).slice(0,80).map(agent=>{
    if(agent.edgeIndex>=agent.route.length-1)return null;
    const from=agent.route[agent.edgeIndex],to=agent.route[agent.edgeIndex+1];
    const start=coords[from],end=coords[to];
    const edge=snapshot.edges.find(e=>(e.from===from&&e.to===to)||(e.from===to&&e.to===from));
    if(!start||!end||!edge)return null;
    const progress=Math.min(1,agent.edgeProgress/edge.distance);
    const position:[number,number,number]=[
      start[0]+(end[0]-start[0])*progress,
      .45,
      start[2]+(end[2]-start[2])*progress,
    ];
    const angle=Math.atan2(end[0]-start[0],end[2]-start[2]);
    return <group key={agent.id} position={position} rotation={[0,angle,0]}>
      <mesh position={[0,.55,0]}><sphereGeometry args={[.10,8,8]}/><meshStandardMaterial color={profileColors[agent.profile]}/></mesh>
      <mesh position={[0,.23,0]}><capsuleGeometry args={[.09,.32,4,8]}/><meshStandardMaterial color={profileColors[agent.profile]}/></mesh>
    </group>;
  })}</>;
}

function Simulation3D({snapshot,layout,weather}:{snapshot:SimulationSnapshot;layout:Layout;weather:Weather}) {
  return <Canvas camera={{position:[8,8,9],fov:42}} shadows>
    <color attach="background" args={[weather==="FOG"?"#cbd5d8":"#dce6ea"]}/>
    <ambientLight intensity={weather==="FOG"?1:.9}/><directionalLight position={[5,10,5]} intensity={1.4} castShadow/>
    {weather==="FOG"&&<fog attach="fog" args={["#cbd5d8",7,18]}/>}
    <mesh position={[0,-.05,0]} receiveShadow rotation={[0,0,0]}><boxGeometry args={[12,.12,8]}/><meshStandardMaterial color="#3e5058"/></mesh>
    <mesh position={[0,.05,-3.2]} receiveShadow><boxGeometry args={[12,.14,1.2]}/><meshStandardMaterial color="#e9ece9"/></mesh>
    {snapshot.edges.map(edge=>{
      const a=snapshot.nodes[edge.from],b=snapshot.nodes[edge.to];
      if(!a||!b)return null;
      const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.sqrt(dx*dx+dz*dz);
      const blocked=edge.status==="BLOCKED";
      const restricted=edge.status==="RESTRICTED";
      const position:[number,number,number]=[(a[0]+b[0])/2,.08,(a[2]+b[2])/2];
      const rotation:[number,number,number]=[0,-Math.atan2(dx,dz),0];
      const pathWidth=Math.max(.35,Math.min(1.2,(edge.width||1)/2.5));
      return <group key={edgeKey(edge.from,edge.to)}>
        <mesh position={position} rotation={rotation}><boxGeometry args={[pathWidth,.06,length]}/><meshStandardMaterial color={blocked?"#c83f58":restricted?"#c47a1b":edge.id==="D-G"&&layout==="PROPOSED"?"#5daebd":"#9ec0c8"} transparent={blocked} opacity={blocked?.75:1}/></mesh>
        {blocked&&<mesh position={[position[0],.48,position[2]]} rotation={rotation}><boxGeometry args={[pathWidth+.25,.75,.12]}/><meshStandardMaterial color="#d5a62a"/></mesh>}
      </group>;
    })}
    {Object.entries(snapshot.nodes).map(([key,p])=><mesh key={key} position={[p[0],.28,p[2]]}><cylinderGeometry args={[.08,.08,.45,8]}/><meshStandardMaterial color="#17384d"/></mesh>)}
    <AgentModel snapshot={snapshot}/>
    <OrbitControls enablePan zoomSpeed={.7}/>
  </Canvas>;
}

export default function PedestrianSimulation({projectId,projectName,initialWeather="NORMAL",onPersist}:Props) {
  const [arrival,setArrival]=useState(6);
  const [duration,setDuration]=useState(600);
  const [population,setPopulation]=useState(40);
  const [weather,setWeather]=useState<Weather>(initialWeather);
  const [layout,setLayout]=useState<Layout>("EXISTING");
  const [speed,setSpeed]=useState(1);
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
    const engine=new PedestrianSimulationEngine({duration,arrivalRate:arrival,weather,layout,startingPopulation:population,seed:20261219,network});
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
    engine.arrivalRate=arrival;engine.duration=duration;engine.weather=weather;engine.setLayout(layout);setSnapshot(engine.snapshot());
  },[arrival,duration,weather,layout]);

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
  function reset(){persistedRef.current=false;lastRenderRef.current=0;if(engineRef.current){engineRef.current.duration=duration;engineRef.current.arrivalRate=arrival;engineRef.current.weather=weather;engineRef.current.layout=layout;engineRef.current.startingPopulation=population;engineRef.current.reset();setSnapshot(engineRef.current.snapshot())}}
  function step(){const engine=engineRef.current;if(!engine)return;engine.step(1);setSnapshot(engine.snapshot())}
  async function compareLayouts(){
    const network=networkRef.current;
    if(!network)return;
    setComparing(true);setLoadError("");setComparison(null);
    try{
      const results:SimulationSnapshot[]=[];
      for(const scenarioLayout of ["EXISTING","PROPOSED","ALTERNATIVE"] as const){
        const engine=new PedestrianSimulationEngine({duration,arrivalRate:arrival,weather,layout:scenarioLayout,startingPopulation:population,seed:20261219,network});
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
      <div className="sim-canvas"><Simulation3D snapshot={s} layout={layout} weather={weather}/></div>
      <aside className="sim-controls">
        <h3>Controls</h3>
        <div className="playback"><button onClick={play}><Play size={15}/>Play</button><button onClick={pause}><Pause size={15}/>Pause</button><button onClick={step}><StepForward size={15}/>Step</button><button onClick={reset}><RotateCcw size={15}/>Reset</button></div>
        <label>Playback speed<select value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value={1}>1x</option><option value={2}>2x</option><option value={4}>4x</option></select></label>
        <label>Starting population: {population}<input type="range" min={10} max={80} value={population} disabled={s?.status==="RUNNING"} onChange={e=>setPopulation(Number(e.target.value))}/></label>
        <label>Arrival rate: {arrival} pedestrians/min<input type="range" min={0} max={30} step={1} value={arrival} onChange={e=>setArrival(Number(e.target.value))}/></label>
        <label>Duration: {duration}s<select value={duration} onChange={e=>setDuration(Number(e.target.value))}><option value={300}>5 minutes</option><option value={600}>10 minutes</option><option value={1200}>20 minutes</option></select></label>
        <label>Weather<select value={weather} onChange={e=>setWeather(e.target.value as Weather)}><option value="NORMAL">Normal winter</option><option value="FOG">Dense fog</option><option value="COLD">Cold morning</option></select></label>
        <label>Construction layout<select value={layout} onChange={e=>setLayout(e.target.value as Layout)}><option value="EXISTING">A. Existing layout</option><option value="PROPOSED">B. Proposed walkway</option><option value="ALTERNATIVE">C. Alternative route</option></select></label>
        <button className="secondary full" onClick={()=>void compareLayouts()} disabled={comparing||s?.status==="RUNNING"}>{comparing?"Comparing layouts…":"Compare all three layouts"}</button>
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
    {comparison&&<div className="sim-chart"><h3>Deterministic layout comparison · simulated · same seed and demand</h3><div className="table">{comparison.map(result=><div className="table-row" key={result.configuration.layout}><b>{result.configuration.layout}</b><span>{result.completed} processed</span><span>{result.averageTravelTime.toFixed(1)} s average</span><span>{result.congestionLevel} congestion</span><span>{result.maxQueue} max queue</span><span>{result.accessibilityFailures} access failures</span></div>)}</div></div>}
  </div>;
}
