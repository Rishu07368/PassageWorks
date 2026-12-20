import "dotenv/config";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { CorridorSnapshot, createDemoSnapshot, recomputeEdgeFromZones, validateCorridorSnapshot } from "./corridorState";
import { ReportStorage } from "./services/reportStorage";

const app = express();
const prisma = new PrismaClient();
const reportStorage = new ReportStorage();
const PORT = Number(process.env.PORT || 4000);
const isProduction = process.env.NODE_ENV === "production";
const configuredJwtSecret = process.env.JWT_SECRET;

if (
  isProduction &&
  (!configuredJwtSecret || configuredJwtSecret.length < 32)
) {
  throw new Error(
    "Production requires a JWT_SECRET of at least 32 characters."
  );
}

const JWT_SECRET =
  configuredJwtSecret || "passageworks-development-secret";

app.use(cors({ origin:process.env.WEB_ORIGIN || "http://localhost:5173", credentials:true }));
app.use(express.json({ limit: "12mb" }));

type Role = "PEDESTRIAN" | "ENGINEER" | "ADMIN";
type AuthRequest = express.Request & { user?: { id: string; role: Role } };

function auth(requiredRoles?: Role[]) {
  return (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
    const header = req.headers.authorization;
    const cookieToken = req.headers.cookie?.split(";").map(item=>item.trim()).find(item=>item.startsWith("pw_session="))?.slice("pw_session=".length);
    const token = header?.startsWith("Bearer ") ? header.slice(7) : cookieToken ? decodeURIComponent(cookieToken) : null;
    if (!token) return res.status(401).json({ error: "Authentication required" });
    try {
      const payload = jwt.verify(token, JWT_SECRET) as { id: string; role: Role };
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

app.get("/api/health", async (_req,res)=>{
  try{
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status:"ok",
      database:"connected",
      aws:reportStorage.status==="AWS_S3_CONFIGURED"?"configured":"not configured",
      reportStorage:reportStorage.status,
      awsStatus:reportStorage.status==="AWS_S3_CONFIGURED"?"adapter configured; no live S3 connectivity check performed":"not configured",
    });
  }catch{
    res.status(503).json({status:"error",database:"unavailable",aws:"not configured",reportStorage:"unknown"});
  }
});
app.post("/api/auth/logout", (_req,res) => {
  res.clearCookie("pw_session",{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/"});
  res.status(204).send();
});

const credentialsSchema = z.object({ email: z.string().email(), password: z.string().min(6) });
const preferencesSchema=z.object({
  pedestrianProfile:z.enum(["general","wheelchair","elderly","low-vision","stroller"]),
  weatherScenario:z.enum(["NORMAL","FOG","COLD"]),
});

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
  res.cookie("pw_session",token,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:8*60*60*1000});
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role, accountStatus: user.accountStatus,preferences:JSON.parse(user.preferencesJson) } });
});

app.get("/api/auth/me", auth(), async (req: AuthRequest, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id },select:{id:true,name:true,email:true,role:true,accountStatus:true,preferencesJson:true} });
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json({ id: user.id, name: user.name, email: user.email, role: user.role, accountStatus: user.accountStatus,preferences:JSON.parse(user.preferencesJson) });
});

app.put("/api/auth/preferences",auth(["PEDESTRIAN","ENGINEER","ADMIN"]),async(req:AuthRequest,res)=>{
  const parsed=preferencesSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"Invalid account preferences",details:parsed.error.flatten()});
  const user=await prisma.user.update({where:{id:req.user!.id},data:{preferencesJson:JSON.stringify(parsed.data)},select:{id:true,preferencesJson:true}});
  res.json({id:user.id,preferences:JSON.parse(user.preferencesJson)});
});

async function canAccessProject(projectId:string,user:{id:string;role:Role}) {
  const project=await prisma.project.findUnique({where:{id:projectId},select:{engineerId:true}});
  return !!project&&(user.role==="ADMIN"||project.engineerId===user.id);
}

async function activeProject(projectId?:string) {
  return prisma.project.findFirst({
    where:projectId?{id:projectId,status:"ACTIVE"}:{status:"ACTIVE",activePublishedVersionId:{not:null}},
    include:{activePublishedVersion:true},
  });
}

async function loadDraft(projectId:string,userId:string) {
  const existing=await prisma.projectDraft.findUnique({where:{projectId}});
  if(existing)return existing;
  const project=await activeProject(projectId);
  if(!project?.activePublishedVersion)return null;
  const version=project.activePublishedVersion;
  return prisma.projectDraft.create({
    data:{projectId,baseVersion:version.versionNumber,snapshotJson:version.snapshotJson,updatedById:userId}
  });
}

app.get("/api/public/projects",async(_req,res)=>{
  const projects=await prisma.project.findMany({
    where:{status:"ACTIVE",activePublishedVersionId:{not:null}},
    select:{id:true,name:true,locationName:true,activePublishedVersion:{select:{versionNumber:true,createdAt:true}}}
  });
  res.json(projects);
});

app.get("/api/public/corridor",async(req,res)=>{
  const projectId=typeof req.query.projectId==="string"?req.query.projectId:undefined;
  const project=await activeProject(projectId);
  if(!project?.activePublishedVersion)return res.status(404).json({error:"No published corridor is available"});
  const snapshot=JSON.parse(project.activePublishedVersion.snapshotJson) as CorridorSnapshot;
  res.json({
    project:{id:project.id,name:project.name,locationName:project.locationName},
    version:{id:project.activePublishedVersion.id,number:project.activePublishedVersion.versionNumber,publishedAt:project.activePublishedVersion.createdAt},
    snapshot,
  });
});

app.get("/api/projects/:id/draft",auth(["ENGINEER","ADMIN"]),async(req:AuthRequest,res)=>{
  const projectId=String(req.params.id);
  if(!await canAccessProject(projectId,req.user!))return res.status(404).json({error:"Project not found"});
  const draft=await loadDraft(projectId,req.user!.id);
  if(!draft)return res.status(404).json({error:"Published project version not found"});
  res.json({baseVersion:draft.baseVersion,snapshot:JSON.parse(draft.snapshotJson),updatedAt:draft.updatedAt});
});

app.put("/api/projects/:id/draft",auth(["ENGINEER","ADMIN"]),async(req:AuthRequest,res)=>{
  const projectId=String(req.params.id);
  if(!await canAccessProject(projectId,req.user!))return res.status(404).json({error:"Project not found"});
  const schema=z.object({baseVersion:z.number().int().positive(),snapshot:z.unknown()});
  const parsed=schema.safeParse(req.body);
  if(!parsed.success||!validateCorridorSnapshot(parsed.data.snapshot))return res.status(400).json({error:"Invalid corridor draft",details:parsed.success?undefined:parsed.error.flatten()});
  const existing=await loadDraft(projectId,req.user!.id);
  if(!existing)return res.status(404).json({error:"Published project version not found"});
  if(existing.baseVersion!==parsed.data.baseVersion)return res.status(409).json({error:"Draft base version changed. Reload the latest project before saving."});
  const draft=await prisma.projectDraft.update({
    where:{projectId},
    data:{snapshotJson:JSON.stringify(parsed.data.snapshot),updatedById:req.user!.id}
  });
  await prisma.projectActivity.create({data:{projectId,actorId:req.user!.id,action:"DRAFT_SAVED",summary:"Saved project corridor draft"}});
  res.json({baseVersion:draft.baseVersion,snapshot:JSON.parse(draft.snapshotJson),updatedAt:draft.updatedAt});
});

app.post("/api/projects/:id/publish",auth(["ENGINEER","ADMIN"]),async(req:AuthRequest,res)=>{
  const projectId=String(req.params.id);
  if(!await canAccessProject(projectId,req.user!))return res.status(404).json({error:"Project not found"});
  const parsed=z.object({summary:z.string().trim().min(3).max(240).default("Published corridor update")}).safeParse(req.body||{});
  if(!parsed.success)return res.status(400).json({error:"Invalid publish summary"});
  try{
    const result=await prisma.$transaction(async tx=>{
      const [project,draft]=await Promise.all([
        tx.project.findUnique({where:{id:projectId},include:{activePublishedVersion:true}}),
        tx.projectDraft.findUnique({where:{projectId}}),
      ]);
      if(!project?.activePublishedVersion||!draft)throw new Error("DRAFT_NOT_FOUND");
      if(project.activePublishedVersion.versionNumber!==draft.baseVersion)throw new Error("VERSION_CONFLICT");
      const snapshot=JSON.parse(draft.snapshotJson);
      if(!validateCorridorSnapshot(snapshot))throw new Error("INVALID_DRAFT");
      const version=await tx.projectVersion.create({
        data:{
          projectId,
          versionNumber:project.activePublishedVersion.versionNumber+1,
          snapshotJson:draft.snapshotJson,
          summary:parsed.data.summary,
          committedById:req.user!.id,
        }
      });
      await tx.constructionZone.deleteMany({where:{projectId}});
      if(snapshot.zones.length){
        const now=new Date();
        await tx.constructionZone.createMany({
          data:snapshot.zones.map(zone=>({
            id:zone.id,projectId,name:zone.name,obstructionType:zone.obstructionType,
            geometry:JSON.stringify({edge:zone.edgeId,clearWidth:zone.clearWidth,covered:zone.covered,lighting:zone.lighting,stepFree:zone.stepFree,ramp:zone.ramp,barrierCount:zone.barrierCount,phase:zone.phase}),
            status:zone.status,startTime:now,endTime:new Date(now.getTime()+30*86400000),
            accessibilityImpact:zone.accessibilityImpact,
          }))
        });
      }
      await tx.project.update({where:{id:projectId},data:{activePublishedVersionId:version.id}});
      await tx.projectDraft.delete({where:{projectId}});
      await tx.projectActivity.create({
        data:{projectId,actorId:req.user!.id,action:"PUBLISHED",summary:`Published version ${version.versionNumber}: ${version.summary}`,entityType:"ProjectVersion",entityId:version.id}
      });
      return version;
    });
    res.status(201).json({id:result.id,version:result.versionNumber,summary:result.summary,publishedAt:result.createdAt});
  }catch(error){
    if(error instanceof Error&&error.message==="VERSION_CONFLICT")return res.status(409).json({error:"A newer project version was published. Reload the latest version and reconcile your draft."});
    if(error instanceof Error&&error.message==="DRAFT_NOT_FOUND")return res.status(404).json({error:"No saved draft was found"});
    if(error instanceof Error&&error.message==="INVALID_DRAFT")return res.status(400).json({error:"Draft data failed corridor validation"});
    throw error;
  }
});

app.get("/api/projects/:id/versions",auth(["ENGINEER","ADMIN"]),async(req:AuthRequest,res)=>{
  const projectId=String(req.params.id);
  if(!await canAccessProject(projectId,req.user!))return res.status(404).json({error:"Project not found"});
  const versions=await prisma.projectVersion.findMany({
    where:{projectId},orderBy:{versionNumber:"desc"},
    select:{id:true,versionNumber:true,summary:true,createdAt:true,committedBy:{select:{id:true,name:true,email:true}}}
  });
  res.json(versions);
});

app.get("/api/projects/:id/activity",auth(["ENGINEER","ADMIN"]),async(req:AuthRequest,res)=>{
  const projectId=String(req.params.id);
  if(!await canAccessProject(projectId,req.user!))return res.status(404).json({error:"Project not found"});
  const rows=await prisma.projectActivity.findMany({
    where:{projectId},orderBy:{createdAt:"desc"},take:30,
    include:{actor:{select:{name:true}}}
  });
  res.json(rows);
});

app.get("/api/weather", async (req, res) => {
  const scenario = String(req.query.scenario || "NORMAL");
  const scenarios: Record<string, { temperature: number; visibility: number; wind: number; precipitation: number }> = {
    NORMAL: { temperature: 8, visibility: 9000, wind: 12, precipitation: 0 },
    FOG: { temperature: 6, visibility: 350, wind: 5, precipitation: 0.1 },
    COLD: { temperature: 2, visibility: 6500, wind: 18, precipitation: 0.3 }
  };
  let fallbackReason="Open-Meteo returned a non-success response";
  try {
    const response = await fetch("https://api.open-meteo.com/v1/forecast?latitude=28.568&longitude=77.251&current=temperature_2m,visibility,wind_speed_10m,precipitation",{signal:AbortSignal.timeout(7000)});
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
  } catch(error) {
    fallbackReason=error instanceof Error?error.message:"Open-Meteo request failed";
  }
  console.warn(`[weather] Using local scenario fallback: ${fallbackReason}`);
  const fallback = scenarios[scenario] || scenarios.NORMAL;
  res.json({
    source: "LOCAL_FALLBACK", scenario, forecastTimestamp: new Date().toISOString(),
    temperature: fallback.temperature, visibility: fallback.visibility,
    windSpeed: fallback.wind, precipitation: fallback.precipitation,
    note: `Fallback scenario for prototype use (${fallbackReason}); forecast visibility is not street-level visibility.`,
    lighting: "UNKNOWN"
  });
});

type Edge = { to: string; distance: number; time: number; width: number | null; light: number; crossing: string; stepFree: boolean | null; ramp: boolean | null; name: string };
const graph: Record<string, Edge[]> = {
  A: [{ to:"B",distance:180,time:3,width:2.8,light:1,crossing:"none",stepFree:true,ramp:true,name:"Station Approach" }, { to:"F",distance:260,time:5,width:1.8,light:0.5,crossing:"none",stepFree:true,ramp:true,name:"West Arcade" }],
  B: [{ to:"A",distance:150,time:3,width:2.8,light:1,crossing:"none",stepFree:true,ramp:true,name:"Station Approach" }, { to:"C",distance:180,time:4,width:2.4,light:1,crossing:"signal",stepFree:true,ramp:true,name:"Market Road" }, { to:"F",distance:150,time:3,width:2.0,light:0.8,crossing:"none",stepFree:true,ramp:true,name:"Lane Link" }],
  C: [{ to:"B",distance:180,time:4,width:2.4,light:1,crossing:"signal",stepFree:true,ramp:true,name:"Market Road" }, { to:"D",distance:110,time:2,width:1.2,light:0.3,crossing:"none",stepFree:false,ramp:false,name:"Central Market Footpath" }],
  D: [{ to:"C",distance:110,time:2,width:1.2,light:0.3,crossing:"none",stepFree:false,ramp:false,name:"Central Market Footpath" }, { to:"E",distance:140,time:3,width:2.6,light:1,crossing:"signal",stepFree:true,ramp:true,name:"East Crossing" }, { to:"G",distance:210,time:4,width:1.9,light:0.7,crossing:"none",stepFree:true,ramp:true,name:"Temporary Arcade" }],
  E: [{ to:"D",distance:190,time:4,width:2.6,light:1,crossing:"signal",stepFree:true,ramp:true,name:"East Crossing" }, { to:"G",distance:140,time:3,width:2.2,light:1,crossing:"signal",stepFree:true,ramp:true,name:"Campus Crossing" }],
  F: [{ to:"A",distance:260,time:5,width:1.8,light:0.5,crossing:"none",stepFree:true,ramp:true,name:"West Arcade" }, { to:"B",distance:150,time:3,width:2.0,light:0.8,crossing:"none",stepFree:true,ramp:true,name:"Lane Link" }, { to:"G",distance:240,time:5,width:1.6,light:0.4,crossing:"signal",stepFree:true,ramp:true,name:"North Pedestrian Route" }],
  G: [{ to:"F",distance:240,time:5,width:1.6,light:0.4,crossing:"signal",stepFree:true,ramp:true,name:"North Pedestrian Route" }, { to:"D",distance:210,time:4,width:1.9,light:0.7,crossing:"none",stepFree:true,ramp:true,name:"Temporary Arcade" }, { to:"E",distance:140,time:3,width:2.2,light:1,crossing:"signal",stepFree:true,ramp:true,name:"Campus Crossing" }]
};

function dijkstra(source: string, destination: string, profile: string, weather: string, closedEdges: Set<string>, obstacleEdges: Set<string>, network:Record<string,Edge[]> = graph) {
  const distances: Record<string, number> = {};
  const previous: Record<string, string> = {};
  const queue = new Set(Object.keys(network));
  Object.keys(network).forEach(n => distances[n] = Infinity);
  distances[source] = 0;
  while (queue.size) {
    let current = "";
    let best = Infinity;
    queue.forEach(n => { if (distances[n] < best) { best = distances[n]; current = n; } });
    if (!current || current === destination) break;
    queue.delete(current);
    for (const edge of network[current]) {
      const pair = [current, edge.to].sort().join("-");
      if (closedEdges.has(pair)) continue;
      if (profile === "wheelchair" && (edge.stepFree !== true || edge.ramp !== true || edge.width === null || edge.width < 1.5)) continue;
      if (profile === "stroller" && (edge.stepFree !== true || edge.width === null || edge.width < 1.4)) continue;
      if (profile === "low-vision" && edge.light < 0.7) continue;
      const fog = weather === "FOG" && edge.crossing !== "none" ? edge.distance * 0.012 : 0;
      const lowLight = weather === "COLD" ? (1-edge.light) * edge.distance * 0.006 : (1-edge.light) * edge.distance * 0.003;
      const accessibility = profile === "wheelchair" ? 0 : profile === "elderly" ? (edge.width === null ? edge.distance * .1 : edge.width < 1.5 ? edge.distance * .05 : edge.distance * 0.015) : 0;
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
    const edge = network[nodes[i]].find(e => e.to === nodes[i+1])!;
    distance += edge.distance; time += edge.time;
    segments.push(edge);
  }
  return { nodes, distance, time, segments, recommended: true };
}

app.get("/api/routes", async (req, res) => {
  const source = String(req.query.source || "A");
  const destination = String(req.query.destination || "E");
  const profile = String(req.query.profile || "general").toLowerCase();
  const projectId=typeof req.query.projectId==="string"?req.query.projectId:undefined;
  const project=await activeProject(projectId);
  if(!project?.activePublishedVersion)return res.status(404).json({error:"No published pedestrian corridor is available"});
  const snapshot=JSON.parse(project.activePublishedVersion.snapshotJson) as CorridorSnapshot;
  if(!validateCorridorSnapshot(snapshot))return res.status(500).json({error:"Published corridor data failed validation"});
  const weather = String(req.query.weather || snapshot.weatherScenario).toUpperCase();
  const nodeIds=new Set(snapshot.nodes.map(node=>node.id));
  if (!nodeIds.has(source) || !nodeIds.has(destination)) return res.status(400).json({ error: "Unknown source or destination" });
  const network:Record<string,Edge[]>={};
  snapshot.nodes.forEach(node=>network[node.id]=[]);
  const closedEdges=new Set<string>();
  const obstacleEdges=new Set<string>();
  const zones=snapshot.zones.filter(zone=>zone.status==="ACTIVE");
  snapshot.edges.forEach(edge=>{
    const key=edge.id;
    const relatedZone=zones.find(zone=>zone.edgeId===key);
    if(edge.status==="BLOCKED"||relatedZone?.obstructionType==="FOOTPATH_CLOSED")closedEdges.add(key);
    if(edge.status==="RESTRICTED"||relatedZone)obstacleEdges.add(key);
    if(closedEdges.has(key))return;
    const item={distance:edge.distance,time:edge.time,width:edge.width,light:edge.lighting==="GOOD"?1:edge.lighting==="POOR"?.35:.5,crossing:edge.crossing.toLowerCase(),stepFree:edge.stepFree,ramp:edge.ramp,name:edge.name};
    network[edge.from].push({to:edge.to,...item});
    network[edge.to].push({to:edge.from,...item});
  });
  const primary = dijkstra(source, destination, profile, weather, closedEdges, obstacleEdges, network);
  if (!primary) return res.status(422).json({ error: "No accessible route available for this pedestrian profile" });
  const alternatives:any[]=[];
  primary.nodes.slice(0,-1).forEach((node,index)=>{
    const excluded=new Set([primary.nodes.slice(0,-1).map((from,i)=>[from,primary.nodes[i+1]].sort().join("-"))[index]]);
    const route=dijkstra(source,destination,profile,weather,new Set([...closedEdges,...excluded]),obstacleEdges,network);
    if(route&&route.nodes.join("")!==primary.nodes.join("")&&!alternatives.some(item=>item.nodes.join("")===route.nodes.join(""))){
      alternatives.push({...route,recommended:false,explanation:"Alternative calculated from the published corridor network and current profile/weather constraints."});
    }
  });
  const decorate=(route:any,recommended:boolean)=>({
    ...route,recommended,
    segments:route.segments.map((segment:Edge,index:number)=>{
      const from=route.nodes[index],to=route.nodes[index+1];
      const sourceEdge=snapshot.edges.find(edge=>edge.id===[from,to].sort().join("-"));
      return {...segment,id:sourceEdge?.id,from,to,status:sourceEdge?.status,width:sourceEdge?.width,lighting:sourceEdge?.lighting};
    }),
    crossings:route.segments.filter((edge:Edge)=>edge.crossing!=="none").length,
  });

  res.json({
    project:{id:project.id,name:project.name,locationName:project.locationName},
    version:project.activePublishedVersion.versionNumber,
    source, destination, profile, weather,
    routes: [
      {...decorate(primary,true),explanation:`Recommended using the published network; ${weather==="FOG"?"fog crossing exposure is weighted.":"winter route costs are applied."}`},
      ...alternatives.map(route=>decorate(route,false)),
    ],
    obstructions: zones.map(zone=>({id:zone.id,name:zone.name,type:zone.obstructionType,impact:zone.accessibilityImpact,status:zone.status,edgeId:zone.edgeId})),
    nodes:snapshot.nodes,
    edges:snapshot.edges,
    corridor:`${project.locationName} (synthetic demonstration corridor; not a survey)`,
    dataStatus:"PUBLISHED PROJECT STATE",
  });
});

app.post("/api/reports", async (req, res) => {
  const schema = z.object({ location:z.string().min(2).max(160), issueType:z.string().min(2).max(80), description:z.string().min(5).max(1200), pedestrianProfile:z.string().max(40).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:"Invalid pedestrian report", details:parsed.error.flatten() });
  const report = await prisma.pedestrianReport.create({ data:{ ...parsed.data, verificationStatus:"PENDING" } });
  res.status(201).json(report);
});

app.post("/api/reports/export", auth(["ENGINEER","ADMIN"]), async (req:AuthRequest,res)=>{
  const schema=z.object({
    projectId:z.string().min(1),
    fileName:z.string().regex(/^[A-Za-z0-9._-]+\.pdf$/).max(120),
    pdfBase64:z.string().min(100).max(16000000),
  });
  const parsed=schema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"Invalid report export",details:parsed.error.flatten()});
  if(!await canAccessProject(parsed.data.projectId,req.user!))return res.status(404).json({error:"Project not found"});
  try{
    const content=Buffer.from(parsed.data.pdfBase64,"base64");
    if(content.length<100||content.subarray(0,4).toString("ascii")!=="%PDF")return res.status(400).json({error:"The uploaded export is not a PDF"});
    const stored=await reportStorage.store(parsed.data.fileName,content);
    await prisma.projectActivity.create({
      data:{projectId:parsed.data.projectId,actorId:req.user!.id,action:"REPORT_EXPORTED",summary:`Engineering report exported to ${stored.storage==="AWS_S3_CONFIGURED"? "configured S3 storage":"local report storage"}`}
    });
    res.status(201).json(stored);
  }catch(error){
    res.status(500).json({error:"Report storage failed",detail:error instanceof Error?error.message:undefined});
  }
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
  const project = await prisma.$transaction(async tx=>{
    const created=await tx.project.create({data:{...parsed.data,engineerId:req.user!.id}});
    const snapshot=createDemoSnapshot();
    const version=await tx.projectVersion.create({data:{
      projectId:created.id,versionNumber:1,snapshotJson:JSON.stringify(snapshot),
      summary:"Initial synthetic corridor",committedById:req.user!.id,
    }});
    await tx.project.update({where:{id:created.id},data:{activePublishedVersionId:version.id}});
    await tx.projectDraft.create({data:{
      projectId:created.id,baseVersion:1,snapshotJson:JSON.stringify(snapshot),updatedById:req.user!.id,
    }});
    await tx.projectActivity.create({data:{
      projectId:created.id,actorId:req.user!.id,action:"PROJECT_CREATED",summary:"Created project and initial corridor version",
    }});
    return {...created,activePublishedVersionId:version.id};
  });
  res.status(201).json(project);
});

app.get("/api/projects/:id", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const projectId=String(req.params.id);
  if(!await canAccessProject(projectId,(req as AuthRequest).user!))return res.status(404).json({error:"Project not found"});
  const project=await prisma.project.findUnique({where:{id:projectId},include:{activePublishedVersion:true,simulations:{orderBy:{createdAt:"desc"}}}});
  if(!project)return res.status(404).json({error:"Project not found"});
  res.json({...project,activePublishedVersion:project.activePublishedVersion?{id:project.activePublishedVersion.id,versionNumber:project.activePublishedVersion.versionNumber,createdAt:project.activePublishedVersion.createdAt}:null});
});
app.put("/api/projects/:id", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const projectId=String(req.params.id);
  if(!await canAccessProject(projectId,(req as AuthRequest).user!))return res.status(404).json({error:"Project not found"});
  const parsed = projectSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:"Invalid project update" });
  const project = await prisma.project.update({ where:{id:projectId}, data:parsed.data });
  res.json(project);
});

app.get("/api/projects/:id/zones", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const projectId=String(req.params.id);
  if(!await canAccessProject(projectId,(req as AuthRequest).user!))return res.status(404).json({error:"Project not found"});
  const draft=await loadDraft(projectId,(req as AuthRequest).user!.id);
  if(!draft)return res.status(404).json({error:"Published project version not found"});
  const snapshot=JSON.parse(draft.snapshotJson) as CorridorSnapshot;
  res.json(snapshot.zones.map(zone=>({
    ...zone,
    projectId,
    geometry:JSON.stringify({edge:zone.edgeId,clearWidth:zone.clearWidth,covered:zone.covered,lighting:zone.lighting,stepFree:zone.stepFree,ramp:zone.ramp,barrierCount:zone.barrierCount}),
    startTime:new Date().toISOString(),
    endTime:new Date(Date.now()+30*86400000).toISOString(),
    accessibilityImpact:zone.accessibilityImpact,
  })));
});
const zoneSchema = z.object({
  name:z.string().min(2),obstructionType:z.enum(["FOOTPATH_CLOSED","CONSTRUCTION_BARRIER","TEMPORARY_WALKWAY","ACCESSIBILITY_RAMP"]),geometry:z.record(z.string(),z.unknown()),
  status:z.enum(["ACTIVE","INACTIVE"]),startTime:z.string().datetime(),endTime:z.string().datetime(),
  accessibilityImpact:z.string(),phase:z.string().optional(),barrierCount:z.number().int().min(0).optional(),
  clearWidth:z.number().min(0).nullable().optional(),covered:z.boolean().nullable().optional(),
  lighting:z.enum(["GOOD","POOR","UNKNOWN"]).nullable().optional(),
  stepFree:z.boolean().nullable().optional(),ramp:z.boolean().nullable().optional(),edgeId:z.string().optional(),
});

async function updateDraftState(projectId:string,userId:string,update:(state:CorridorSnapshot)=>void) {
  const draft=await loadDraft(projectId,userId);
  if(!draft)return null;
  const state=JSON.parse(draft.snapshotJson) as CorridorSnapshot;
  update(state);
  if(!validateCorridorSnapshot(state))return null;
  const saved=await prisma.projectDraft.update({
    where:{projectId},data:{snapshotJson:JSON.stringify(state),updatedById:userId}
  });
  await prisma.projectActivity.create({data:{projectId,actorId:userId,action:"DRAFT_UPDATED",summary:"Updated construction corridor draft"}});
  return {draft:saved,state};
}

app.post("/api/projects/:id/zones", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const projectId=String(req.params.id);const user=(req as AuthRequest).user!;
  if(!await canAccessProject(projectId,user))return res.status(404).json({error:"Project not found"});
  const parsed = zoneSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:"Invalid zone", details:parsed.error.flatten() });
  const d=parsed.data;const geometry=d.geometry;
  const edgeId=d.edgeId||String(geometry.edge||"");
  if(!edgeId)return res.status(400).json({error:"Zone geometry must identify a corridor edge"});
  const id=randomUUID();
  const updated=await updateDraftState(projectId,user.id,state=>{
    const edge=state.edges.find(item=>item.id===edgeId);
    if(!edge)return;
    if(!edge.base){
      edge.base={
        status:edge.status==="BLOCKED"&&state.zones.some(zone=>zone.edgeId===edgeId&&zone.status==="ACTIVE"&&zone.obstructionType==="FOOTPATH_CLOSED")?"OPEN":edge.status,
        width:edge.width,stepFree:edge.stepFree,ramp:edge.ramp,lighting:edge.lighting,
      };
    }
    const zone={
      id,name:d.name,edgeId,obstructionType:d.obstructionType,status:d.status,
      phase:d.phase||"Active works",barrierCount:d.barrierCount??0,
      clearWidth:d.clearWidth??(typeof geometry.clearWidth==="number"?geometry.clearWidth:null),
      covered:d.covered??(typeof geometry.covered==="boolean"?geometry.covered:null),
      lighting:d.lighting??"UNKNOWN",stepFree:d.stepFree??null,ramp:d.ramp??null,
      accessibilityImpact:d.accessibilityImpact,
    };
    state.zones.push(zone);
    recomputeEdgeFromZones(state,edgeId);
  });
  if(!updated)return res.status(400).json({error:"Zone edge does not exist in this corridor"});
  const zone=updated.state.zones.find(item=>item.id===id)!;
  res.status(201).json({...zone,projectId,geometry:JSON.stringify({edge:zone.edgeId,clearWidth:zone.clearWidth}),startTime:d.startTime,endTime:d.endTime});
});
app.put("/api/zones/:id", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const zoneId=String(req.params.id);const user=(req as AuthRequest).user!;
  const parsed = zoneSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error:"Invalid zone update" });
  const located=await prisma.projectDraft.findFirst({where:{snapshotJson:{contains:zoneId}}});
  if(!located||!await canAccessProject(located.projectId,user))return res.status(404).json({error:"Draft construction zone not found"});
  const data=parsed.data;
  const updated=await updateDraftState(located.projectId,user.id,state=>{
    const zone=state.zones.find(item=>item.id===zoneId);if(!zone)return;
    if(data.name!==undefined)zone.name=data.name;
    if(data.obstructionType!==undefined)zone.obstructionType=data.obstructionType;
    if(data.status!==undefined)zone.status=data.status;
    if(data.phase!==undefined)zone.phase=data.phase;
    if(data.barrierCount!==undefined)zone.barrierCount=data.barrierCount;
    if(data.clearWidth!==undefined)zone.clearWidth=data.clearWidth;
    if(data.covered!==undefined)zone.covered=data.covered;
    if(data.lighting!==undefined&&data.lighting!==null)zone.lighting=data.lighting;
    if(data.stepFree!==undefined)zone.stepFree=data.stepFree;
    if(data.ramp!==undefined)zone.ramp=data.ramp;
    if(data.accessibilityImpact!==undefined)zone.accessibilityImpact=data.accessibilityImpact;
    recomputeEdgeFromZones(state,zone.edgeId);
  });
  if(!updated)return res.status(404).json({error:"Draft construction zone not found"});
  res.json(updated.state.zones.find(item=>item.id===zoneId));
});
app.delete("/api/zones/:id", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const zoneId=String(req.params.id);const user=(req as AuthRequest).user!;
  const located=await prisma.projectDraft.findFirst({where:{snapshotJson:{contains:zoneId}}});
  if(!located||!await canAccessProject(located.projectId,user))return res.status(404).json({error:"Draft construction zone not found"});
  const updated=await updateDraftState(located.projectId,user.id,state=>{
    const zone=state.zones.find(item=>item.id===zoneId);if(!zone)return;
    const edgeId=zone.edgeId;
    state.zones=state.zones.filter(item=>item.id!==zoneId);
    recomputeEdgeFromZones(state,edgeId);
  });
  if(!updated)return res.status(404).json({error:"Draft construction zone not found"});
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
  res.json(await prisma.pedestrianReport.findMany({orderBy:{createdAt:"desc"},include:{reviewedBy:{select:{id:true,name:true}},reviewHistory:{orderBy:{createdAt:"desc"},include:{reviewer:{select:{name:true}}}}}}));
});
app.patch("/api/admin/reports/:id", auth(["ADMIN"]), async (req:AuthRequest,res) => {
  const schema=z.object({ verificationStatus:z.enum(["PENDING","VERIFIED","REJECTED","RESOLVED"]),note:z.string().max(1000).optional() });
  const parsed=schema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"Invalid report status"});
  const reportId=String(req.params.id);
  const existing=await prisma.pedestrianReport.findUnique({where:{id:reportId}});
  if(!existing)return res.status(404).json({error:"Report not found"});
  const updated=await prisma.$transaction(async tx=>{
    const report=await tx.pedestrianReport.update({
      where:{id:reportId},
      data:{verificationStatus:parsed.data.verificationStatus,reviewNote:parsed.data.note??null,reviewedById:req.user!.id,reviewedAt:new Date()}
    });
    await tx.reportReview.create({
      data:{reportId,reviewerId:req.user!.id,oldStatus:existing.verificationStatus,newStatus:parsed.data.verificationStatus,note:parsed.data.note}
    });
    return report;
  });
  res.json(updated);
});

app.post("/api/simulations", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const schema=z.object({
    projectId:z.string(),scenario:z.string().min(2),pedestrianCount:z.number().int().nonnegative(),publishedVersionId:z.string().optional(),
    layout:z.enum(["EXISTING","PROPOSED","ALTERNATIVE"]),weather:z.enum(["NORMAL","FOG","COLD"]),
    seed:z.number().int(),configuration:z.object({
      seed:z.number().int(),arrivalRate:z.number().nonnegative(),duration:z.number().positive(),
      startingPopulation:z.number().int().nonnegative(),layout:z.enum(["EXISTING","PROPOSED","ALTERNATIVE"]),
      weather:z.enum(["NORMAL","FOG","COLD"]),
    }),
    engineResults:z.object({
      generated:z.number().int().nonnegative(),completed:z.number().int().nonnegative(),unreachable:z.number().int().nonnegative(),
      averageTravelTime:z.number().nonnegative(),averageWaitingTime:z.number().nonnegative(),
      maxQueue:z.number().int().nonnegative(),maxCongestion:z.number().nonnegative(),
      throughput:z.number().nonnegative(),accessibilityFailures:z.number().int().nonnegative(),
      congestionLevel:z.enum(["LOW","MODERATE","HIGH","CRITICAL"]),bottlenecks:z.array(z.string()),agents:z.array(z.object({completed:z.boolean(),unreachable:z.boolean()}).passthrough()),
    }),
  });
  const parsed=schema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"Invalid simulation",details:parsed.error.flatten()});
  if(parsed.data.seed!==parsed.data.configuration.seed||parsed.data.layout!==parsed.data.configuration.layout||parsed.data.weather!==parsed.data.configuration.weather)return res.status(400).json({error:"Simulation configuration does not match the scenario"});
  if(parsed.data.pedestrianCount!==parsed.data.engineResults.generated)return res.status(400).json({error:"Pedestrian count must match the simulation snapshot"});
  const projectId=parsed.data.projectId;const user=(req as AuthRequest).user!;
  if(!await canAccessProject(projectId,user))return res.status(404).json({error:"Project not found"});
  const project=await prisma.project.findUnique({where:{id:projectId},select:{activePublishedVersionId:true}});
  if(!project)return res.status(404).json({error:"Project not found"});
  const versionId=parsed.data.publishedVersionId||project.activePublishedVersionId;
  if(!versionId)return res.status(409).json({error:"No published corridor version is available"});
  const version=await prisma.projectVersion.findFirst({where:{id:versionId,projectId}});
  if(!version)return res.status(400).json({error:"Published version does not belong to this project"});
  const engineResults=parsed.data.engineResults;
  const active=engineResults.agents.filter(agent=>!agent.completed&&!agent.unreachable).length;
  const bottlenecks=engineResults.bottlenecks.length?engineResults.bottlenecks:["No bottleneck threshold exceeded"];
  const accessibilityIssues=engineResults.accessibilityFailures?[`${engineResults.accessibilityFailures} accessibility-related inaccessible journeys`]:[];
  const resultsJson=JSON.stringify({
    processed:engineResults.completed,generated:engineResults.generated,unreachable:engineResults.unreachable,
    estimatedQueue:engineResults.maxQueue,layout:parsed.data.layout,weather:parsed.data.weather,active,
    averageWaitingTime:engineResults.averageWaitingTime,throughput:engineResults.throughput,
    maxCongestion:engineResults.maxCongestion,simulated:true,
  });
  const result=await prisma.simulationResult.create({data:{
    projectId,scenario:parsed.data.scenario,pedestrianCount:parsed.data.pedestrianCount,
    averageTravelTime:Number(engineResults.averageTravelTime.toFixed(1)),congestionLevel:engineResults.congestionLevel,
    bottlenecks:JSON.stringify(bottlenecks),accessibilityIssues:JSON.stringify(accessibilityIssues),resultsJson,
    seed:parsed.data.seed,configJson:JSON.stringify(parsed.data.configuration),publishedVersionId:version.id,
  }});
  res.status(201).json({...result,bottlenecks,accessibilityIssues,results:JSON.parse(result.resultsJson),configuration:JSON.parse(result.configJson)});
});
app.get("/api/projects/:id/simulations", auth(["ENGINEER","ADMIN"]), async (req,res) => {
  const projectId=String(req.params.id);
  if(!await canAccessProject(projectId,(req as AuthRequest).user!))return res.status(404).json({error:"Project not found"});
  const rows=await prisma.simulationResult.findMany({where:{projectId},orderBy:{createdAt:"desc"}});
  res.json(rows.map(r=>({...r,bottlenecks:JSON.parse(r.bottlenecks),accessibilityIssues:JSON.parse(r.accessibilityIssues),results:JSON.parse(r.resultsJson),configuration:JSON.parse(r.configJson)})));
});

app.use((error:any,_req:express.Request,res:express.Response,_next:express.NextFunction) => {
  console.error(error);
  res.status(500).json({error:"Database or server error"});
});

app.listen(PORT, () => console.log(`PassageWorks API listening on http://localhost:${PORT}`));
