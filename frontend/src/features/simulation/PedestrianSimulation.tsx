import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Pause, Play, RotateCcw, StepForward, AlertTriangle } from "lucide-react";
import { PedestrianSimulationEngine, graphNodes, edgeKey, graphEdges } from "./simulationEngine";
import type { Layout, SimulationSnapshot, Weather } from "./simulationEngine";

type Props = {
  projectName: string;
  onPersist: (snapshot: SimulationSnapshot, layout: Layout, weather: Weather) => Promise<void>;
};

const profileColors:Record<string,string> = {
  GENERAL:"#2cadd1",ELDERLY:"#d6a84b",WHEELCHAIR:"#8ac66b",LOW_VISION:"#b27cc7",STROLLER:"#e77865",
};

function AgentModel({snapshot}:{snapshot:SimulationSnapshot}) {
  const coords:Record<string,[number,number,number]> = {};
  graphNodes.A && Object.entries(graphNodes).forEach(([node,p])=>coords[node]=p);
  return <>{snapshot.agents.filter(a=>!a.completed&&!a.unreachable).slice(0,80).map(agent=>{
    if(agent.edgeIndex>=agent.route.length-1)return null;
    const from=agent.route[agent.edgeIndex],to=agent.route[agent.edgeIndex+1];
    const start=coords[from],end=coords[to];
    const edge=graphEdges.find(e=>(e.from===from&&e.to===to)||(e.from===to&&e.to===from));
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
    {graphEdges.map(edge=>{
      const a=graphNodes[edge.from],b=graphNodes[edge.to];
      const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.sqrt(dx*dx+dz*dz);
      const closed=edgeKey(edge.from,edge.to)==="C-D";
      return <mesh key={edgeKey(edge.from,edge.to)} position={[(a[0]+b[0])/2,.08,(a[2]+b[2])/2]} rotation={[0,-Math.atan2(dx,dz),0]}><boxGeometry args={[.9,.06,length]}/><meshStandardMaterial color={closed&&layout==="EXISTING"?"#d8a72f":"#9ec0c8"} transparent={closed&&layout==="EXISTING"} opacity={closed&&layout==="EXISTING"?.85:1}/></mesh>;
    })}
    {layout!=="EXISTING"&&<mesh position={[1.3,.18,-.3]}><boxGeometry args={[2.8,.24,.7]}/><meshStandardMaterial color="#62b5c9"/></mesh>}
    {layout==="EXISTING"&&<>
      <mesh position={[-.2,.55,-1.4]}><boxGeometry args={[.9,.6,.12]}/><meshStandardMaterial color="#d5a62a"/></mesh>
      <mesh position={[.2,.55,-1.4]}><boxGeometry args={[.9,.6,.12]}/><meshStandardMaterial color="#d5a62a"/></mesh>
    </>}
    {Object.entries(graphNodes).map(([key,p])=><mesh key={key} position={[p[0],.28,p[2]]}><cylinderGeometry args={[.08,.08,.45,8]}/><meshStandardMaterial color="#17384d"/></mesh>)}
    <AgentModel snapshot={snapshot}/>
    <OrbitControls enablePan zoomSpeed={.7}/>
  </Canvas>;
}

export default function PedestrianSimulation({projectName,onPersist}:Props) {
  const [arrival,setArrival]=useState(350);
  const [duration,setDuration]=useState(600);
  const [population,setPopulation]=useState(40);
  const [weather,setWeather]=useState<Weather>("NORMAL");
  const [layout,setLayout]=useState<Layout>("EXISTING");
  const [speed,setSpeed]=useState(1);
  const [snapshot,setSnapshot]=useState<SimulationSnapshot|null>(null);
  const engineRef=useRef<PedestrianSimulationEngine|null>(null);
  const frameRef=useRef<number|null>(null);
  const lastRef=useRef<number>(0);
  const persistedRef=useRef(false);

  function createEngine(){
    const engine=new PedestrianSimulationEngine({duration,arrivalRate:arrival,weather,layout,startingPopulation:population,seed:20261219});
    engine.reset();engineRef.current=engine;setSnapshot(engine.snapshot());
  }
  useEffect(()=>{createEngine()},[]);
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
        setSnapshot(engine.snapshot());
        const snapshot=engine.snapshot();
        if(snapshot.status==="COMPLETED"&&!persistedRef.current){
          persistedRef.current=true;
          onPersist(engine.snapshot(),layout,weather).catch(()=>undefined);
        }
      }
      frameRef.current=requestAnimationFrame(frame);
    }
    frameRef.current=requestAnimationFrame(frame);
    return ()=>{if(frameRef.current!==null)cancelAnimationFrame(frameRef.current);frameRef.current=null;lastRef.current=0};
  },[speed,layout,weather,onPersist]);

  function play(){if(!engineRef.current)createEngine();const engine=engineRef.current!;if(engine.status==="COMPLETED")engine.reset();persistedRef.current=false;engine.play();setSnapshot(engine.snapshot())}
  function pause(){engineRef.current?.pause();setSnapshot(engineRef.current?.snapshot()||null)}
  function reset(){persistedRef.current=false;if(engineRef.current){engineRef.current.duration=duration;engineRef.current.arrivalRate=arrival;engineRef.current.weather=weather;engineRef.current.layout=layout;engineRef.current.startingPopulation=population;engineRef.current.reset();setSnapshot(engineRef.current.snapshot())}}
  function step(){const engine=engineRef.current;if(!engine)return;engine.step(1);setSnapshot(engine.snapshot())}

  const s=snapshot;
  return <div className="sim-control-room">
    <div className="sim-room-header"><div><span className="eyebrow">PEDESTRIAN FLOW SIMULATION</span><h2>{projectName}</h2></div><div className={`sim-status ${s?.status.toLowerCase()}`}>{s?.status||"READY"} <b>{s?`${Math.floor(s.time)}s / ${s.duration}s`: "0 / 0"}</b></div></div>
    <div className="sim-workspace">
      <div className="sim-canvas"><Simulation3D snapshot={s||engineRef.current?.snapshot()||{agents:[],occupancy:{},series:[]} as any} layout={layout} weather={weather}/></div>
      <aside className="sim-controls">
        <h3>Controls</h3>
        <div className="playback"><button onClick={play}><Play size={15}/>Play</button><button onClick={pause}><Pause size={15}/>Pause</button><button onClick={step}><StepForward size={15}/>Step</button><button onClick={reset}><RotateCcw size={15}/>Reset</button></div>
        <label>Playback speed<select value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value={1}>1x</option><option value={2}>2x</option><option value={4}>4x</option></select></label>
        <label>Starting population: {population}<input type="range" min={10} max={80} value={population} disabled={s?.status==="RUNNING"} onChange={e=>setPopulation(Number(e.target.value))}/></label>
        <label>Arrival rate: {arrival}/hr<input type="range" min={60} max={900} step={10} value={arrival} onChange={e=>setArrival(Number(e.target.value))}/></label>
        <label>Duration: {duration}s<select value={duration} onChange={e=>setDuration(Number(e.target.value))}><option value={300}>5 minutes</option><option value={600}>10 minutes</option><option value={1200}>20 minutes</option></select></label>
        <label>Weather<select value={weather} onChange={e=>setWeather(e.target.value as Weather)}><option value="NORMAL">Normal winter</option><option value="FOG">Dense fog</option><option value="COLD">Cold morning</option></select></label>
        <label>Construction layout<select value={layout} onChange={e=>setLayout(e.target.value as Layout)}><option value="EXISTING">A. Existing layout</option><option value="PROPOSED">B. Proposed walkway</option><option value="ALTERNATIVE">C. Alternative route</option></select></label>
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
  </div>;
}
