export type CorridorNode = {
  id: string;
  name: string;
  kind: "INTERSECTION" | "ENTRANCE" | "CROSSING" | "DESTINATION";
  x: number;
  z: number;
};

export type CorridorEdge = {
  id: string;
  from: string;
  to: string;
  name: string;
  distance: number;
  time: number;
  width: number | null;
  capacity: number;
  crossing: "NONE" | "SIGNAL" | "UNCONTROLLED";
  stepFree: boolean | null;
  ramp: boolean | null;
  lighting: "GOOD" | "POOR" | "UNKNOWN";
  status: "OPEN" | "RESTRICTED" | "BLOCKED";
  base?: {
    status:"OPEN"|"RESTRICTED"|"BLOCKED";
    width:number|null;
    stepFree:boolean|null;
    ramp:boolean|null;
    lighting:"GOOD"|"POOR"|"UNKNOWN";
  };
};

export type CorridorZone = {
  id: string;
  name: string;
  edgeId: string;
  obstructionType: string;
  status: "ACTIVE" | "INACTIVE";
  phase: string;
  barrierCount: number;
  clearWidth: number | null;
  covered: boolean | null;
  lighting: "GOOD" | "POOR" | "UNKNOWN";
  stepFree: boolean | null;
  ramp: boolean | null;
  accessibilityImpact: string;
};

export type CorridorSnapshot = {
  schemaVersion: 1;
  weatherScenario: "NORMAL" | "FOG" | "COLD";
  nodes: CorridorNode[];
  edges: CorridorEdge[];
  zones: CorridorZone[];
};

export function createDemoSnapshot(): CorridorSnapshot {
  const nodes: CorridorNode[] = [
    { id:"A", name:"Metro Station Gate", kind:"ENTRANCE", x:-5, z:1 },
    { id:"B", name:"Market Junction", kind:"INTERSECTION", x:-2.8, z:0 },
    { id:"C", name:"Central Market", kind:"INTERSECTION", x:-1, z:-.8 },
    { id:"D", name:"South Market Crossing", kind:"CROSSING", x:.8, z:-2 },
    { id:"E", name:"Campus Access", kind:"DESTINATION", x:4.2, z:-1 },
    { id:"F", name:"West Arcade", kind:"ENTRANCE", x:-3.8, z:3 },
    { id:"G", name:"North Crossing", kind:"CROSSING", x:1.5, z:2 },
  ];
  const edges: CorridorEdge[] = [
    { id:"A-B", from:"A", to:"B", name:"Station Approach", distance:150, time:3, width:2.8, capacity:18, crossing:"NONE", stepFree:true, ramp:true, lighting:"GOOD", status:"OPEN" },
    { id:"A-F", from:"A", to:"F", name:"West Arcade", distance:260, time:5, width:1.8, capacity:14, crossing:"NONE", stepFree:true, ramp:true, lighting:"POOR", status:"OPEN" },
    { id:"B-C", from:"B", to:"C", name:"Market Road", distance:180, time:4, width:2.4, capacity:16, crossing:"SIGNAL", stepFree:true, ramp:true, lighting:"GOOD", status:"OPEN" },
    { id:"B-F", from:"B", to:"F", name:"Lane Link", distance:150, time:3, width:2.0, capacity:15, crossing:"NONE", stepFree:true, ramp:true, lighting:"GOOD", status:"OPEN" },
    { id:"C-D", from:"C", to:"D", name:"Central Market Footpath", distance:110, time:2, width:1.2, capacity:7, crossing:"NONE", stepFree:false, ramp:false, lighting:"POOR", status:"BLOCKED" },
    { id:"D-E", from:"D", to:"E", name:"East Crossing", distance:140, time:3, width:2.6, capacity:18, crossing:"SIGNAL", stepFree:true, ramp:true, lighting:"GOOD", status:"OPEN" },
    { id:"D-G", from:"D", to:"G", name:"Temporary Arcade", distance:210, time:4, width:1.9, capacity:14, crossing:"NONE", stepFree:true, ramp:true, lighting:"GOOD", status:"OPEN" },
    { id:"E-G", from:"E", to:"G", name:"Campus Crossing", distance:140, time:3, width:2.2, capacity:16, crossing:"SIGNAL", stepFree:true, ramp:true, lighting:"GOOD", status:"OPEN" },
    { id:"F-G", from:"F", to:"G", name:"North Pedestrian Route", distance:240, time:5, width:1.6, capacity:12, crossing:"SIGNAL", stepFree:true, ramp:true, lighting:"POOR", status:"OPEN" },
  ];
  edges.forEach(edge=>{
    edge.base={
      status:edge.id==="C-D"?"OPEN":edge.status,
      width:edge.width,
      stepFree:edge.stepFree,
      ramp:edge.ramp,
      lighting:edge.lighting,
    };
  });
  const zones: CorridorZone[] = [{
    id:"zone-central-market",
    name:"Central Market Footpath Closure",
    edgeId:"C-D",
    obstructionType:"FOOTPATH_CLOSED",
    status:"ACTIVE",
    phase:"Utility excavation",
    barrierCount:6,
    clearWidth:0,
    covered:false,
    lighting:"UNKNOWN",
    stepFree:false,
    ramp:false,
    accessibilityImpact:"Footpath blocked; use a signed accessible diversion.",
  }];
  return { schemaVersion:1, weatherScenario:"NORMAL", nodes, edges, zones };
}

export function recomputeEdgeFromZones(state:CorridorSnapshot,edgeId:string) {
  const edge=state.edges.find(item=>item.id===edgeId);
  if(!edge)return;
  const edgeZones=state.zones.filter(zone=>zone.edgeId===edgeId);
  if(!edge.base){
    edge.base={
      status:edge.status==="BLOCKED"&&edgeZones.some(zone=>zone.status==="ACTIVE"&&zone.obstructionType==="FOOTPATH_CLOSED")?"OPEN":edge.status,
      width:edge.width,stepFree:edge.stepFree,ramp:edge.ramp,lighting:edge.lighting,
    };
  }
  const active=edgeZones.filter(zone=>zone.status==="ACTIVE");
  const walkway=active.find(zone=>zone.obstructionType==="TEMPORARY_WALKWAY");
  const closed=active.some(zone=>zone.obstructionType==="FOOTPATH_CLOSED");
  const barrier=active.some(zone=>zone.obstructionType==="CONSTRUCTION_BARRIER");
  const ramp=active.some(zone=>zone.obstructionType==="ACCESSIBILITY_RAMP");
  edge.status=walkway?"OPEN":closed?"BLOCKED":barrier?"RESTRICTED":edge.base.status;
  edge.width=edge.base.width;
  edge.stepFree=edge.base.stepFree;
  edge.ramp=edge.base.ramp;
  edge.lighting=edge.base.lighting;
  if(ramp){edge.stepFree=true;edge.ramp=true}
  if(walkway){
    if(walkway.clearWidth!==null)edge.width=walkway.clearWidth;
    if(walkway.stepFree!==null)edge.stepFree=walkway.stepFree;
    if(walkway.ramp!==null)edge.ramp=walkway.ramp;
    edge.lighting=walkway.lighting;
  }
}

export function validateCorridorSnapshot(value: unknown): value is CorridorSnapshot {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<CorridorSnapshot>;
  if (data.schemaVersion !== 1 || !Array.isArray(data.nodes) || !Array.isArray(data.edges) || !Array.isArray(data.zones)) return false;
  const nodes=data.nodes;
  const edges=data.edges;
  const zones=data.zones;
  const nodeIds = new Set(nodes.map(node => node.id));
  if (nodeIds.size !== nodes.length) return false;
  return edges.every(edge =>
    typeof edge.id === "string" &&
    nodeIds.has(edge.from) &&
    nodeIds.has(edge.to) &&
    Number.isFinite(edge.distance) &&
    edge.distance > 0 &&
    Number.isInteger(edge.capacity) &&
    edge.capacity > 0 &&
    (edge.width === null || (Number.isFinite(edge.width) && edge.width >= 0)) &&
    (!edge.base || (
      ["OPEN","RESTRICTED","BLOCKED"].includes(edge.base.status) &&
      (edge.base.width===null||(Number.isFinite(edge.base.width)&&edge.base.width>=0)) &&
      ["GOOD","POOR","UNKNOWN"].includes(edge.base.lighting) &&
      (edge.base.stepFree===null||typeof edge.base.stepFree==="boolean") &&
      (edge.base.ramp===null||typeof edge.base.ramp==="boolean")
    )) &&
    ["OPEN","RESTRICTED","BLOCKED"].includes(edge.status)
  ) && zones.every(zone => edges.some(edge => edge.id === zone.edgeId));
}
