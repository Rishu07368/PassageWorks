export type Profile = "GENERAL" | "ELDERLY" | "WHEELCHAIR" | "LOW_VISION" | "STROLLER";
export type Weather = "NORMAL" | "FOG" | "COLD";
export type Layout = "EXISTING" | "PROPOSED" | "ALTERNATIVE";
export type SimulationStatus = "READY" | "RUNNING" | "PAUSED" | "COMPLETED" | "ERROR";

export type SimulationEdge = {
  id?: string;
  from: string;
  to: string;
  distance: number;
  width: number | null;
  capacity: number;
  crossing: boolean;
  stepFree: boolean | null;
  ramp: boolean | null;
  lighting: number | null;
  status?: "OPEN" | "RESTRICTED" | "BLOCKED";
};

export type Agent = {
  id: number;
  profile: Profile;
  origin: string;
  destination: string;
  route: string[];
  edgeIndex: number;
  edgeProgress: number;
  speed: number;
  walkingSpeed: number;
  waitingTime: number;
  travelTime: number;
  completed: boolean;
  unreachable: boolean;
  queued: boolean;
};

export type TimeSeriesPoint = {
  time: number;
  completed: number;
  active: number;
  queue: number;
  congestion: number;
};

export type SimulationSnapshot = {
  status: SimulationStatus;
  time: number;
  duration: number;
  agents: Agent[];
  occupancy: Record<string, number>;
  nodes: Record<string,[number,number,number]>;
  edges: SimulationEdge[];
  generated: number;
  completed: number;
  unreachable: number;
  averageTravelTime: number;
  averageWaitingTime: number;
  maxQueue: number;
  maxCongestion: number;
  throughput: number;
  accessibilityFailures: number;
  congestionLevel: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
  bottlenecks: string[];
  series: TimeSeriesPoint[];
  diagnostic: string;
  configuration: { seed:number; arrivalRate:number; duration:number; startingPopulation:number; weather:Weather; layout:Layout };
};

export const graphNodes: Record<string, [number, number, number]> = {
  A: [-5, 0, 1],
  B: [-2.8, 0, 0],
  C: [-1, 0, -0.8],
  D: [0.8, 0, -2],
  E: [4.2, 0, -1],
  F: [-3.8, 0, 3],
  G: [1.5, 0, 2],
};

export const graphEdges: SimulationEdge[] = [
  { from:"A",to:"B",distance:150,width:2.8,capacity:18,crossing:false,stepFree:true,ramp:true,lighting:1 },
  { from:"A",to:"F",distance:260,width:1.8,capacity:14,crossing:false,stepFree:true,ramp:true,lighting:.5 },
  { from:"B",to:"C",distance:180,width:2.4,capacity:16,crossing:true,stepFree:true,ramp:true,lighting:1 },
  { from:"B",to:"F",distance:150,width:2,capacity:15,crossing:false,stepFree:true,ramp:true,lighting:.8 },
  { from:"C",to:"D",distance:110,width:1.2,capacity:7,crossing:false,stepFree:false,ramp:false,lighting:.3,status:"BLOCKED" },
  { from:"D",to:"E",distance:140,width:2.6,capacity:18,crossing:true,stepFree:true,ramp:true,lighting:1 },
  { from:"D",to:"G",distance:210,width:1.9,capacity:14,crossing:false,stepFree:true,ramp:true,lighting:.7 },
  { from:"E",to:"G",distance:140,width:2.2,capacity:16,crossing:true,stepFree:true,ramp:true,lighting:1 },
  { from:"F",to:"G",distance:240,width:1.6,capacity:12,crossing:true,stepFree:true,ramp:true,lighting:.4 },
];

export const edgeKey = (a:string,b:string) => [a,b].sort().join("-");

const profileSpeed: Record<Profile,number> = {
  GENERAL:1.35, ELDERLY:1.0, WHEELCHAIR:1.12, LOW_VISION:1.05, STROLLER:1.08,
};

function mulberry32(seed:number) {
  return () => {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export class PedestrianSimulationEngine {
  status: SimulationStatus = "READY";
  time = 0;
  duration: number;
  arrivalRate: number;
  weather: Weather;
  layout: Layout;
  startingPopulation: number;
  agents: Agent[] = [];
  occupancy: Record<string,number> = {};
  series: TimeSeriesPoint[] = [];
  blockedEdges = new Set<string>();
  nodes:Record<string,[number,number,number]>;
  edges:SimulationEdge[];
  private readonly baseEdges:SimulationEdge[];
  private readonly baseNodes:Record<string,[number,number,number]>;
  private readonly originNodes:string[];
  private readonly destinationNodes:string[];
  private readonly seed:number;
  private peakQueue=0;
  private peakCongestion=0;
  private peakBottlenecks=new Set<string>();
  private random: () => number;
  private nextId = 1;
  private arrivalRemainder = 0;

  constructor(config:{duration:number;arrivalRate:number;weather:Weather;layout:Layout;startingPopulation:number;seed?:number;network?:{nodes:Record<string,[number,number,number]>;edges:SimulationEdge[];origins?:string[];destinations?:string[]}}) {
    this.duration=config.duration;
    this.arrivalRate=config.arrivalRate;
    this.weather=config.weather;
    this.layout=config.layout;
    this.startingPopulation=config.startingPopulation;
    this.seed=config.seed ?? 20261219;
    this.random=mulberry32(this.seed);
    this.baseNodes=Object.fromEntries(Object.entries(config.network?.nodes||graphNodes).map(([id,pos])=>[id,[...pos] as [number,number,number]]));
    const configuredOrigins=config.network?.origins?.filter(id=>id in this.baseNodes)||[];
    const configuredDestinations=config.network?.destinations?.filter(id=>id in this.baseNodes)||[];
    this.originNodes=configuredOrigins.length?configuredOrigins:["A","A","F","B"].filter(id=>id in this.baseNodes);
    this.destinationNodes=configuredDestinations.length?configuredDestinations:["E","G","D","E"].filter(id=>id in this.baseNodes);
    this.baseEdges=(config.network?.edges||graphEdges).map(edge=>({...edge}));
    this.nodes=Object.fromEntries(Object.entries(this.baseNodes).map(([id,pos])=>[id,[...pos] as [number,number,number]]));
    this.edges=this.baseEdges.map(edge=>({...edge}));
  }

  edgeAccess(edge:SimulationEdge, profile:Profile) {
    if (profile==="WHEELCHAIR" && (edge.stepFree !== true || edge.ramp !== true || edge.width === null || edge.width < 1.5)) return false;
    if (profile==="STROLLER" && (edge.stepFree !== true || edge.width === null || edge.width < 1.4)) return false;
    if (profile==="LOW_VISION" && (edge.lighting === null || edge.lighting < .7)) return false;
    return true;
  }

  findRoute(origin:string,destination:string,profile:Profile) {
    const dist:Record<string,number>={}; const prev:Record<string,string>={}; const queue=new Set(Object.keys(this.nodes));
    Object.keys(this.nodes).forEach(n=>dist[n]=Infinity); dist[origin]=0;
    while(queue.size) {
      let current="";
      let best=Infinity;
      queue.forEach(n=>{if(dist[n]<best){best=dist[n];current=n}});
      if(!current||current===destination)break;
      queue.delete(current);
      this.edges.forEach(edge=>{
        let neighbor="";
        if(edge.from===current)neighbor=edge.to;
        else if(edge.to===current)neighbor=edge.from;
        else return;
        const key=edgeKey(edge.from,edge.to);
        if(this.blockedEdges.has(key)||edge.status==="BLOCKED"||!this.edgeAccess(edge,profile))return;
        const fog=this.weather==="FOG"&&edge.crossing?edge.distance*.012:0;
        const cold=this.weather==="COLD"&&edge.distance>140?edge.distance*.003:0;
        const lowLight=profile==="LOW_VISION"?(1-(edge.lighting??0))*edge.distance*.02:0;
        const widthPenalty=edge.width===null?edge.distance*.12:edge.width<1.5?edge.distance*.08:0;
        const restriction=edge.status==="RESTRICTED"?edge.distance*.35:0;
        const cost=edge.distance+widthPenalty+fog+cold+lowLight+restriction;
        if(dist[current]+cost<dist[neighbor]){dist[neighbor]=dist[current]+cost;prev[neighbor]=current}
      });
    }
    if(!prev[destination]&&origin!==destination)return null;
    const route=[destination];
    while(route[0]!==origin){const n=prev[route[0]];if(!n)return null;route.unshift(n)}
    return route;
  }

  setLayout(layout:Layout) {
    this.layout=layout;
    this.blockedEdges=new Set();
    this.nodes=Object.fromEntries(Object.entries(this.baseNodes).map(([id,pos])=>[id,[...pos] as [number,number,number]]));
    this.edges=this.baseEdges.map(edge=>({...edge}));
    const setEdge=(id:string,updates:Partial<SimulationEdge>)=>{
      const edge=this.edges.find(item=>edgeKey(item.from,item.to)===id);
      if(edge)Object.assign(edge,updates);
    };
    if(layout==="PROPOSED"){
      setEdge("C-D",{status:"OPEN",width:2.7,capacity:27,stepFree:true,ramp:true,lighting:.9});
    }
    if(layout==="ALTERNATIVE"){
      setEdge("D-G",{status:"BLOCKED"});
      setEdge("C-D",{status:"RESTRICTED",width:1.6,capacity:12,stepFree:true,ramp:true,lighting:.8});
    }
    this.edges.forEach(edge=>{if(edge.status==="BLOCKED")this.blockedEdges.add(edgeKey(edge.from,edge.to))});
    this.agents.forEach(agent=>{
      if(agent.completed||agent.unreachable)return;
      const from=agent.route[agent.edgeIndex];
      const to=agent.route[agent.edgeIndex+1];
      const current=this.edges.find(edge=>edgeKey(edge.from,edge.to)===edgeKey(from||"",to||""));
      if(current&&current.status!=="BLOCKED")return;
      const nextNode=current&&agent.edgeProgress>=current.distance/2?current.to:from;
      if(!nextNode){agent.unreachable=true;return}
      const route=this.findRoute(nextNode,agent.destination,agent.profile);
      if(route){agent.route=route;agent.edgeIndex=0;agent.edgeProgress=0}
      else{agent.unreachable=true}
    });
  }

  profileMix():Profile {
    const r=this.random();
    if(r<.55)return "GENERAL"; if(r<.68)return "ELDERLY"; if(r<.82)return "WHEELCHAIR"; if(r<.92)return "LOW_VISION"; return "STROLLER";
  }

  spawnAgent() {
    const origins=this.originNodes.filter(id=>this.nodes[id]);
    const destinations=this.destinationNodes.filter(id=>this.nodes[id]);
    if(!origins.length||!destinations.length){this.status="ERROR";return}
    const origin=origins[Math.floor(this.random()*origins.length)];
    const destination=destinations[Math.floor(this.random()*destinations.length)];
    const profile=this.profileMix();
    const route=this.findRoute(origin,destination,profile);
    this.agents.push({
      id:this.nextId++,profile,origin,destination,route:route||[],edgeIndex:0,edgeProgress:0,
      speed:profileSpeed[profile],walkingSpeed:profileSpeed[profile],waitingTime:0,travelTime:0,
      completed:false,unreachable:!route,queued:false,
    });
  }

  reset() {
    this.status="READY";this.time=0;this.agents=[];this.occupancy={};this.series=[];this.nextId=1;this.arrivalRemainder=0;this.peakQueue=0;this.peakCongestion=0;this.peakBottlenecks.clear();this.random=mulberry32(this.seed);this.setLayout(this.layout);
    for(let i=0;i<this.startingPopulation;i++)this.spawnAgent();
  }

  play(){if(this.status==="COMPLETED"||this.status==="ERROR")return;if(this.status==="READY"&&this.agents.length===0)this.reset();this.status="RUNNING"}
  pause(){if(this.status==="RUNNING")this.status="PAUSED"}
  step(delta=1){if(this.status==="COMPLETED"||this.status==="ERROR")return;if(this.status==="READY")this.status="PAUSED";this.tick(delta,true)}

  private getEdge(a:string,b:string) {
    return this.edges.find(e=>(e.from===a&&e.to===b)||(e.from===b&&e.to===a));
  }

  tick(delta:number,allowPaused=false) {
    if(this.status==="PAUSED"&&!allowPaused)return;
    if(this.status==="READY")this.status="RUNNING";
    if(this.status==="COMPLETED"||this.status==="ERROR")return;
    this.time+=delta;
    this.arrivalRemainder+=this.arrivalRate/60*delta;
    while(this.arrivalRemainder>=1){this.spawnAgent();this.arrivalRemainder-=1}

    for(const key of Object.keys(this.occupancy))this.occupancy[key]=0;
    const edgeAgents:Record<string,Agent[]>={};
    for(const agent of this.agents){
      if(agent.completed||agent.unreachable)continue;
      agent.travelTime+=delta;
      if(!agent.route.length||agent.edgeIndex>=agent.route.length-1){agent.completed=true;continue}
      const from=agent.route[agent.edgeIndex],to=agent.route[agent.edgeIndex+1];
      const edge=this.getEdge(from,to);
      if(!edge){agent.unreachable=true;continue}
      const key=edgeKey(from,to);
      if(this.blockedEdges.has(key)){agent.unreachable=true;continue}
      this.occupancy[key]=(this.occupancy[key]||0)+1;
      (edgeAgents[key] ||= []).push(agent);
    }
    const admissionSlots:Record<string,Set<number>>={};
    for(const [key,agents] of Object.entries(edgeAgents)){
      agents.sort((a,b)=>b.edgeProgress-a.edgeProgress||a.id-b.id);
      const edge=this.edges.find(item=>edgeKey(item.from,item.to)===key);
      admissionSlots[key]=new Set(agents.slice(0,edge?.capacity||0).map(agent=>agent.id));
    }

    for(const agent of this.agents){
      if(agent.completed||agent.unreachable||agent.edgeIndex>=agent.route.length-1)continue;
      const from=agent.route[agent.edgeIndex],to=agent.route[agent.edgeIndex+1];
      const edge=this.getEdge(from,to);if(!edge)continue;
      const key=edgeKey(from,to);
      const occupancy=this.occupancy[key]||0;
      const ratio=occupancy/edge.capacity;
      let crossingWait=0;
      if(this.weather==="FOG"&&edge.crossing)crossingWait=4;
      if(this.weather==="COLD"&&edge.crossing)crossingWait=2;
      if(ratio>=1&&!admissionSlots[key]?.has(agent.id)){
        agent.waitingTime+=delta;agent.queued=true;
      }else{
        agent.queued=false;
        const congestionScale=ratio>.75?.55:ratio>.45?.78:1;
        let movement=agent.walkingSpeed*congestionScale*delta;
        if(crossingWait&&agent.edgeProgress===0)movement=Math.max(0,movement-crossingWait*delta*.05);
        agent.edgeProgress+=movement;
        if(agent.edgeProgress>=edge.distance){agent.edgeProgress=0;agent.edgeIndex++}
      }
    }

    let maxCongestion=0;
    for(const edge of this.edges){
      const count=this.occupancy[edgeKey(edge.from,edge.to)]||0;
      maxCongestion=Math.max(maxCongestion,count/edge.capacity);
      if(count/edge.capacity>.75)this.peakBottlenecks.add(`${edge.from}-${edge.to}`);
    }
    const currentQueue=this.agents.filter(agent=>agent.queued).length;
    this.peakQueue=Math.max(this.peakQueue,currentQueue);
    this.peakCongestion=Math.max(this.peakCongestion,maxCongestion);
    const active=this.agents.filter(a=>!a.completed&&!a.unreachable).length;
    if(this.time%10<delta)this.series.push({time:Math.floor(this.time),completed:this.snapshot().completed,active,queue:currentQueue,congestion:Math.min(100,Math.round(maxCongestion*100))});
    if(this.time>=this.duration){this.status="COMPLETED"}
  }

  snapshot():SimulationSnapshot {
    const completed=this.agents.filter(a=>a.completed);
    const unreachable=this.agents.filter(a=>a.unreachable);
    const average=(values:number[])=>values.length?values.reduce((s,v)=>s+v,0)/values.length:0;
    const maxQueue=this.peakQueue;
    const maxCongestion=this.peakCongestion;
    const timeBin=Math.max(1,Math.floor(this.time/60));
    let maxEdgeRatio=0,bottlenecks:string[]=[];
    this.edges.forEach(edge=>{const c=this.occupancy[edgeKey(edge.from,edge.to)]||0;const r=c/edge.capacity;if(r>maxEdgeRatio)maxEdgeRatio=r;if(r>.75)bottlenecks.push(`${edge.from}-${edge.to}`)});
    const congestionLevel=maxEdgeRatio>=1?"CRITICAL":maxEdgeRatio>=.75?"HIGH":maxEdgeRatio>=.45?"MODERATE":"LOW";
    const accessibilityFailures=unreachable.filter(a=>a.profile==="WHEELCHAIR"||a.profile==="STROLLER"||a.profile==="LOW_VISION").length;
    return {
      status:this.status,time:this.time,duration:this.duration,agents:this.agents.map(a=>({...a})),occupancy:{...this.occupancy},
      nodes:Object.fromEntries(Object.entries(this.nodes).map(([id,pos])=>[id,[...pos] as [number,number,number]])),
      edges:this.edges.map(edge=>({...edge})),generated:this.agents.length,
      completed:completed.length,unreachable:unreachable.length,
      averageTravelTime:average(completed.map(a=>a.travelTime)),averageWaitingTime:average(this.agents.map(a=>a.waitingTime)),
      maxQueue,maxCongestion:congestionLevel==="CRITICAL"?100:maxCongestion,
      throughput:completed.length/timeBin,bottlenecks:[...this.peakBottlenecks],congestionLevel,accessibilityFailures,
      series:this.series.map(p=>({...p})),
      diagnostic:unreachable.length?"One or more agents are unreachable under the current accessibility and construction constraints.":"",
      configuration:{seed:this.seed,arrivalRate:this.arrivalRate,duration:this.duration,startingPopulation:this.startingPopulation,weather:this.weather,layout:this.layout},
    };
  }
}
