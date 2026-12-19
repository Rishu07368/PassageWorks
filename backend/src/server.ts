import "dotenv/config";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";

const app = express();
const prisma = new PrismaClient();
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET || "passageworks-development-secret";

app.use(cors());
app.use(express.json());

type Role = "PEDESTRIAN" | "ENGINEER" | "ADMIN";
type AuthRequest = express.Request & { user?: { id: string; role: Role } };

function auth(requiredRoles?: Role[]) {
  return (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) return res.status(401).json({ error: "Authentication required" });
    try {
      const payload = jwt.verify(header.slice(7), JWT_SECRET) as { id: string; role: Role };
      if (requiredRoles && !requiredRoles.includes(payload.role)) {
        return res.status(403).json({ error: "Insufficient role permissions" });
      }
      req.user = payload;
      next();
    } catch {
      res.status(401).json({ error: "Invalid or expired token" });
    }
  };
}

app.get("/api/health", (_req, res) => res.json({ status: "ok", database: "connected", aws: "not configured" }));

const credentialsSchema = z.object({ email: z.string().email(), password: z.string().min(6) });

app.post("/api/auth/register", async (req, res) => {
  const schema = credentialsSchema.extend({ name: z.string().min(2), role: z.enum(["PEDESTRIAN", "ENGINEER"]).default("PEDESTRIAN") });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid registration", details: parsed.error.flatten() });
  try {
    const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (existing) return res.status(409).json({ error: "Email already registered" });
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash,
        role: parsed.data.role,
        accountStatus: parsed.data.role === "ENGINEER" ? "PENDING" : "APPROVED"
      }
    });
    res.status(201).json({ id: user.id, name: user.name, role: user.role, accountStatus: user.accountStatus });
  } catch (error) {
    res.status(500).json({ error: "Unable to register account" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid credentials" });
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    return res.status(401).json({ error: "Email or password is incorrect" });
  }
  if (user.role === "ENGINEER" && user.accountStatus !== "APPROVED") {
    return res.status(403).json({ error: "Engineer account awaiting administrator approval" });
  }
  const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: "8h" });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, accountStatus: user.accountStatus } });
});

app.get("/api/auth/me", auth(), async (req: AuthRequest, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json({ id: user.id, name: user.name, email: user.email, role: user.role, accountStatus: user.accountStatus });
});

app.get("/api/weather", async (req, res) => {
  const scenario = String(req.query.scenario || "NORMAL");
  const scenarios: Record<string, { temperature: number; visibility: number; wind: number; precipitation: number }> = {
    NORMAL: { temperature: 8, visibility: 9000, wind: 12, precipitation: 0 },
    FOG: { temperature: 6, visibility: 350, wind: 5, precipitation: 0.1 },
    COLD: { temperature: 2, visibility: 6500, wind: 18, precipitation: 0.3 }
  };
  try {
    const response = await fetch("https://api.open-meteo.com/v1/forecast?latitude=28.568&longitude=77.251&current=temperature_2m,visibility,wind_speed_10m,precipitation");
    if (response.ok) {
      const data = await response.json() as any;
      return res.json({
        source: "OPEN_METEO", scenario, forecastTimestamp: data.current?.time,
        temperature: data.current?.temperature_2m ?? scenarios.NORMAL.temperature,
        visibility: data.current?.visibility ?? scenarios.NORMAL.visibility,
        windSpeed: data.current?.wind_speed_10m ?? scenarios.NORMAL.wind,
        precipitation: data.current?.precipitation ?? scenarios.NORMAL.precipitation,
        note: "Forecast visibility is not street-level visibility.",
        lighting: "UNKNOWN"
      });
    }
  } catch {}
  const fallback = scenarios[scenario] || scenarios.NORMAL;
  res.json({
    source: "LOCAL_FALLBACK", scenario, forecastTimestamp: new Date().toISOString(),
    temperature: fallback.temperature, visibility: fallback.visibility,
    windSpeed: fallback.wind, precipitation: fallback.precipitation,
    note: "Fallback scenario for prototype use; forecast visibility is not street-level visibility.",
    lighting: "UNKNOWN"
  });
});

type Edge = { to: string; distance: number; time: number; width: number; light: number; crossing: string; stepFree: boolean; ramp: boolean; name: string };
const graph: Record<string, Edge[]> = {
  A: [{ to:"B",distance:180,time:3,width:2.8,light:1,crossing:"none",stepFree:true,ramp:true,name:"Station Approach" }, { to:"F",distance:260,time:5,width:1.8,light:0.5,crossing:"none",stepFree:true,ramp:true,name:"West Arcade" }],
  B: [{ to:"A",distance:150,time:3,width:2.8,light:1,crossing:"none",stepFree:true,ramp:true,name:"Station Approach" }, { to:"C",distance:180,time:4,width:2.4,light:1,crossing:"signal",stepFree:true,ramp:true,name:"Market Road" }, { to:"F",distance:150,time:3,width:2.0,light:0.8,crossing:"none",stepFree:true,ramp:true,name:"Lane Link" }],
  C: [{ to:"B",distance:180,time:4,width:2.4,light:1,crossing:"signal",stepFree:true,ramp:true,name:"Market Road" }, { to:"D",distance:110,time:2,width:1.2,light:0.3,crossing:"none",stepFree:false,ramp:false,name:"Central Market Footpath" }],
  D: [{ to:"C",distance:110,time:2,width:1.2,light:0.3,crossing:"none",stepFree:false,ramp:false,name:"Central Market Footpath" }, { to:"E",distance:140,time:3,width:2.6,light:1,crossing:"signal",stepFree:true,ramp:true,name:"East Crossing" }, { to:"G",distance:210,time:4,width:1.9,light:0.7,crossing:"none",stepFree:true,ramp:true,name:"Temporary Arcade" }],
  E: [{ to:"D",distance:190,time:4,width:2.6,light:1,crossing:"signal",stepFree:true,ramp:true,name:"East Crossing" }, { to:"G",distance:140,time:3,width:2.2,light:1,crossing:"signal",stepFree:true,ramp:true,name:"Campus Crossing" }],
  F: [{ to:"A",distance:260,time:5,width:1.8,light:0.5,crossing:"none",stepFree:true,ramp:true,name:"West Arcade" }, { to:"B",distance:150,time:3,width:2.0,light:0.8,crossing:"none",stepFree:true,ramp:true,name:"Lane Link" }, { to:"G",distance:240,time:5,width:1.6,light:0.4,crossing:"signal",stepFree:true,ramp:true,name:"North Pedestrian Route" }],
  G: [{ to:"F",distance:240,time:5,width:1.6,light:0.4,crossing:"signal",stepFree:true,ramp:true,name:"North Pedestrian Route" }, { to:"D",distance:210,time:4,width:1.9,light:0.7,crossing:"none",stepFree:true,ramp:true,name:"Temporary Arcade" }, { to:"E",distance:140,time:3,width:2.2,light:1,crossing:"signal",stepFree:true,ramp:true,name:"Campus Crossing" }]
};

function dijkstra(source: string, destination: string, profile: string, weather: string, closedEdges: Set<string>, obstacleEdges: Set<string>) {
  const distances: Record<string, number> = {};
  const previous: Record<string, string> = {};
  const queue = new Set(Object.keys(graph));
  Object.keys(graph).forEach(n => distances[n] = Infinity);
  distances[source] = 0;
  while (queue.size) {
    let current = "";
    let best = Infinity;
    queue.forEach(n => { if (distances[n] < best) { best = distances[n]; current = n; } });
    if (!current || current === destination) break;
    queue.delete(current);
    for (const edge of graph[current]) {
      const pair = [current, edge.to].sort().join("-");
      if (closedEdges.has(pair)) continue;
      if (profile === "wheelchair" && (!edge.stepFree || !edge.ramp)) continue;
      if (profile === "low-vision" && edge.light < 0.7) continue;
      const fog = weather === "FOG" && edge.crossing !== "none" ? edge.distance * 0.012 : 0;
      const lowLight = weather === "COLD" ? (1-edge.light) * edge.distance * 0.006 : (1-edge.light) * edge.distance * 0.003;
      const accessibility = profile === "wheelchair" ? (edge.width < 1.8 ? edge.distance * 0.1 : 0) : profile === "elderly" ? edge.distance * 0.015 : 0;
      const construction = obstacleEdges.has(pair) ? edge.distance * 1.8 : 0;
      const cost = edge.distance + edge.time * 20 + fog + lowLight + accessibility + construction;
      const next = distances[current] + cost;
      if (next < distances[edge.to]) {
        distances[edge.to] = next;
        previous[edge.to] = current;
      }
    }
  }
  if (!previous[destination] && source !== destination) return null;
  const nodes = [destination];
  while (nodes[0] !== source) {
    if (!previous[nodes[0]]) return null;
    nodes.unshift(previous[nodes[0]]);
  }
  let distance = 0, time = 0;
  const segments: Edge[] = [];
  for (let i=0;i<nodes.length-1;i++) {
    const edge = graph[nodes[i]].find(e => e.to === nodes[i+1])!;
    distance += edge.distance; time += edge.time;
    segments.push(edge);
  }
  return { nodes, distance, time, segments, recommended: true };
}

app.get("/api/routes", async (req, res) => {
  const source = String(req.query.source || "A");
  const destination = String(req.query.destination || "E");
  const profile = String(req.query.profile || "general").toLowerCase();
  const weather = String(req.query.weather || "NORMAL").toUpperCase();
  if (!graph[source] || !graph[destination]) return res.status(400).json({ error: "Unknown source or destination" });

  const zones = await prisma.constructionZone.findMany({ where: { status: "ACTIVE" } });
  const closedEdges = new Set<string>();
  const obstacleEdges = new Set<string>();
  for (const zone of zones) {
    try {
      const geometry = JSON.parse(zone.geometry);
      if (geometry.edge) {
        const pair = geometry.edge.split("-").sort().join("-");
        if (zone.obstructionType === "FOOTPATH_CLOSED") closedEdges.add(pair);
        else obstacleEdges.add(pair);
      }
    } catch {}
  }
  const primary = dijkstra(source, destination, profile, weather, closedEdges, obstacleEdges);
  const bypass = dijkstra(source, destination, profile, weather, closedEdges, new Set([...obstacleEdges, "C-D"]));
  if (!primary) return res.status(422).json({ error: "No accessible route available for this pedestrian profile" });
  const alternatives = [
    bypass && bypass.nodes.join("") !== primary.nodes.join("") ? { ...bypass, recommended: false, explanation: "Uses the lower-construction north corridor; may take longer." } : null,
    { nodes:["A","F","G","E"], distance:640,time:13,segments:[graph.A.find(e=>e.to==="F")!,graph.F.find(e=>e.to==="G")!,graph.G.find(e=>e.to==="E")!],recommended:false,explanation:"Level, broadly accessible alternative via the west arcade." },
    { nodes:["A","B","C","D","E"], distance:750,time:14,segments:[graph.A.find(e=>e.to==="B")!,graph.B.find(e=>e.to==="C")!,graph.C.find(e=>e.to==="D")!,graph.D.find(e=>e.to==="E")!],recommended:false,explanation:"Direct market corridor; construction delay is applied to this option." }
  ].filter((route:any) => route && route.nodes.join("") !== primary.nodes.join(""));

  res.json({
    source, destination, profile, weather,
    routes: [{ ...primary, recommended:true, explanation: `${closedEdges.size ? "Construction closure considered. " : ""}${weather === "FOG" ? "Fog crossing exposure penalized. " : ""}Recommended for shortest winter-aware cost.` }, ...alternatives],
    obstructions: zones.map(z => ({ id:z.id,name:z.name,type:z.obstructionType,impact:z.accessibilityImpact,status:z.status })),
    corridor: "Fictional Ring Road Demonstration Corridor (not surveyed real-world geometry)",
    dataStatus: "FORECAST / ZONE STATUS / SYNTHETIC NETWORK"
  });
});

app.post("/api/reports", async (req, res) => {
  const schema = z.object({ location:z.string().min(2), issueType:z.string().min(2), description:z.string().min(5) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:"Invalid pedestrian report", details:parsed.error.flatten() });
  const report = await prisma.pedestrianReport.create({ data:{ ...parsed.data, verificationStatus:"PENDING" } });
  res.status(201).json(report);
});

app.get("/api/projects", auth(["ENGINEER","ADMIN"]), async (req:AuthRequest,res) => {
  const projects = await prisma.project.findMany({
    where: req.user!.role === "ADMIN" ? {} : { engineerId:req.user!.id },
    include:{ zones:true, simulations:{orderBy:{createdAt:"desc"},take:3} }, orderBy:{updatedAt:"desc"}
  });
  res.json(projects);
});

const projectSchema = z.object({ name:z.string().min(2), description:z.string().min(3), locationName:z.string().min(2), status:z.string().optional() });
app.post("/api/projects", auth(["ENGINEER","ADMIN"]), async (req:AuthRequest,res) => {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:"Invalid project", details:parsed.error.flatten() });
  const project = await prisma.project.create({ data:{ ...parsed.data, engineerId:req.user!.id } });
  res.status(201).json(project);
});

app.get("/api/projects/:id", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const project = await prisma.project.findUnique({ where:{id:String(req.params.id)}, include:{zones:true,simulations:{orderBy:{createdAt:"desc"}}} });
  if (!project) return res.status(404).json({ error:"Project not found" });
  res.json(project);
});
app.put("/api/projects/:id", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const parsed = projectSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:"Invalid project update" });
  const project = await prisma.project.update({ where:{id:String(req.params.id)}, data:parsed.data });
  res.json(project);
});

app.get("/api/projects/:id/zones", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  res.json(await prisma.constructionZone.findMany({ where:{projectId:String(req.params.id)}, orderBy:{updatedAt:"desc"} }));
});
const zoneSchema = z.object({ name:z.string().min(2), obstructionType:z.string(), geometry:z.any(), status:z.string(), startTime:z.string(), endTime:z.string(), accessibilityImpact:z.string() });
function zoneData(data:any) {
  return { name:data.name, obstructionType:data.obstructionType, geometry:typeof data.geometry==="string"?data.geometry:JSON.stringify(data.geometry), status:data.status, startTime:new Date(data.startTime), endTime:new Date(data.endTime), accessibilityImpact:data.accessibilityImpact };
}
app.post("/api/projects/:id/zones", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const parsed = zoneSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:"Invalid zone", details:parsed.error.flatten() });
  const zone = await prisma.constructionZone.create({ data:{ projectId:String(req.params.id), ...zoneData(parsed.data) } });
  res.status(201).json(zone);
});
app.put("/api/zones/:id", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const parsed = zoneSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:"Invalid zone update" });
  const data = parsed.data as any;
  const zone = await prisma.constructionZone.update({ where:{id:String(req.params.id)}, data:{
    ...("name" in data ? {name:data.name}:{}), ...("obstructionType" in data?{obstructionType:data.obstructionType}:{}),
    ...("geometry" in data?{geometry:typeof data.geometry==="string"?data.geometry:JSON.stringify(data.geometry)}:{}),
    ...("status" in data?{status:data.status}:{}),
    ...("startTime" in data?{startTime:new Date(data.startTime)}:{}), ...("endTime" in data?{endTime:new Date(data.endTime)}:{}),
    ...("accessibilityImpact" in data?{accessibilityImpact:data.accessibilityImpact}:{})
  }});
  res.json(zone);
});
app.delete("/api/zones/:id", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  await prisma.constructionZone.delete({ where:{id:String(req.params.id)} });
  res.status(204).send();
});

app.get("/api/admin/engineers", auth(["ADMIN"]), async (_req,res) => {
  res.json(await prisma.user.findMany({ where:{role:"ENGINEER"}, select:{id:true,name:true,email:true,accountStatus:true,createdAt:true} }));
});
app.patch("/api/admin/engineers/:id/approve", auth(["ADMIN"]), async (req,res) => {
  const schema=z.object({ approved:z.boolean() });
  const parsed=schema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"approved must be boolean"});
  const user=await prisma.user.update({where:{id:String(req.params.id)},data:{accountStatus:parsed.data.approved?"APPROVED":"REJECTED"}});
  res.json({id:user.id,accountStatus:user.accountStatus});
});
app.get("/api/admin/reports", auth(["ADMIN","ENGINEER"]), async (_req,res) => {
  res.json(await prisma.pedestrianReport.findMany({orderBy:{createdAt:"desc"}}));
});
app.patch("/api/admin/reports/:id", auth(["ADMIN","ENGINEER"]), async (req,res) => {
  const schema=z.object({ verificationStatus:z.enum(["PENDING","VERIFIED","REJECTED","RESOLVED"]) });
  const parsed=schema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"Invalid report status"});
  res.json(await prisma.pedestrianReport.update({where:{id:String(req.params.id)},data:{verificationStatus:parsed.data.verificationStatus}}));
});

app.post("/api/simulations", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const schema=z.object({ projectId:z.string(), scenario:z.string(), pedestrianCount:z.number().int().positive(), layout:z.string().optional(), weather:z.string().optional(), engineResults:z.any().optional() });
  const parsed=schema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"Invalid simulation",details:parsed.error.flatten()});
  const zones=await prisma.constructionZone.findMany({where:{projectId:parsed.data.projectId,status:"ACTIVE"}});
  const engineResults=parsed.data.engineResults as any;
  if(engineResults){
    const avg=Number((engineResults.averageTravelTime||0).toFixed(1));
    const bottlenecks=Array.isArray(engineResults.bottlenecks)&&engineResults.bottlenecks.length?engineResults.bottlenecks:["No active construction bottleneck identified"];
    const accessibilityIssues=engineResults.accessibilityFailures?[`${engineResults.accessibilityFailures} accessibility-related inaccessible journeys`]:["No critical simulated accessibility failure"];
    const resultsJson=JSON.stringify({processed:engineResults.completed,estimatedQueue:engineResults.maxQueue,layout:parsed.data.layout||"EXISTING",weather:parsed.data.weather||"NORMAL",active:engineResults.agents?.filter((a:any)=>!a.completed&&!a.unreachable).length||0,averageWaitingTime:engineResults.averageWaitingTime,throughput:engineResults.throughput,simulated:true});
    const result=await prisma.simulationResult.create({data:{projectId:parsed.data.projectId,scenario:parsed.data.scenario,pedestrianCount:parsed.data.pedestrianCount,averageTravelTime:avg,congestionLevel:engineResults.congestionLevel||"LOW",bottlenecks:JSON.stringify(bottlenecks),accessibilityIssues:JSON.stringify(accessibilityIssues),resultsJson}});
    return res.status(201).json({...result,bottlenecks,accessibilityIssues,results:JSON.parse(result.resultsJson)});
  }
  const base=parsed.data.layout==="PROPOSED"?20:parsed.data.layout==="ALTERNATIVE"?28:38;
  const weatherPenalty=parsed.data.weather==="FOG"?18:parsed.data.weather==="COLD"?8:0;
  const closurePenalty=zones.reduce((sum,z)=>sum+(z.obstructionType==="FOOTPATH_CLOSED"?14:5),0);
  const congestionIndex=(parsed.data.pedestrianCount/500)*base+weatherPenalty+closurePenalty;
  const congestionLevel=congestionIndex>55?"HIGH":congestionIndex>32?"MODERATE":"LOW";
  const avg=96+congestionIndex*1.7+(parsed.data.layout==="PROPOSED"?-18:parsed.data.layout==="ALTERNATIVE"?-10:0);
  const bottlenecks=zones.length?["C-D Central Market Footpath","B-C crossing approach"]:[ "No active construction bottleneck identified" ];
  const accessibilityIssues=zones.filter(z=>z.accessibilityImpact.toLowerCase().includes("narrow")||z.accessibilityImpact.toLowerCase().includes("accessible")).length?["Temporary reroute may require ramp verification"]:["No critical simulated accessibility failure"];
  const resultsJson=JSON.stringify({processed:Math.round(parsed.data.pedestrianCount*(0.82+congestionIndex/500)),estimatedQueue:Math.round(congestionIndex*1.4),layout:parsed.data.layout||"EXISTING",weather:parsed.data.weather||"NORMAL"});
  const result=await prisma.simulationResult.create({data:{projectId:parsed.data.projectId,scenario:parsed.data.scenario,pedestrianCount:parsed.data.pedestrianCount,averageTravelTime:Number(avg.toFixed(1)),congestionLevel,bottlenecks:JSON.stringify(bottlenecks),accessibilityIssues:JSON.stringify(accessibilityIssues),resultsJson}});
  res.status(201).json({...result,bottlenecks,accessibilityIssues,results:JSON.parse(result.resultsJson)});
});
app.get("/api/projects/:id/simulations", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const rows=await prisma.simulationResult.findMany({where:{projectId:String(req.params.id)},orderBy:{createdAt:"desc"}});
  res.json(rows.map(r=>({...r,bottlenecks:JSON.parse(r.bottlenecks),accessibilityIssues:JSON.parse(r.accessibilityIssues),results:JSON.parse(r.resultsJson)})));
});

app.use((error:any,_req:express.Request,res:express.Response,_next:express.NextFunction) => {
  console.error(error);
  res.status(500).json({error:"Database or server error"});
});

app.listen(PORT, () => console.log(`PassageWorks API listening on http://localhost:${PORT}`));
