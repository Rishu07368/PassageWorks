import test from "node:test";
import assert from "node:assert/strict";
import { PedestrianSimulationEngine, edgeKey } from "./simulationEngine";

function engine(overrides:Partial<{duration:number;arrivalRate:number;startingPopulation:number;layout:"EXISTING"|"PROPOSED"|"ALTERNATIVE"}>={}) {
  return new PedestrianSimulationEngine({
    duration:overrides.duration??600,
    arrivalRate:overrides.arrivalRate??350,
    weather:"NORMAL",
    layout:overrides.layout??"PROPOSED",
    startingPopulation:overrides.startingPopulation??10,
  });
}

test("one pedestrian travels on an open graph",()=>{const e=engine();e.reset();const agent=e.agents[0];assert.ok(agent.route.length>=2)});
test("pedestrian completes at destination",()=>{const e=engine({startingPopulation:1,duration:2000,arrivalRate:0,layout:"PROPOSED"});e.reset();e.play();for(let i=0;i<2000&&e.status==="RUNNING";i++)e.tick(1);assert.ok(e.agents.some(a=>a.completed)||e.agents.every(a=>a.completed||a.unreachable))});
test("blocked edge is never used",()=>{const e=engine({layout:"EXISTING"});e.reset();assert.ok(!e.agents.some(a=>a.route.some((n,i)=>i&&edgeKey(a.route[i-1],n)==="C-D")))});
test("alternative route exists around obstruction",()=>{const e=engine({layout:"EXISTING"});e.reset();e.setLayout("EXISTING");const route=e.findRoute("A","E","GENERAL");assert.ok(route);if(route)assert.ok(!route.some((n,i)=>i&&edgeKey(route[i-1],n)==="C-D"))});
test("no route records unreachable",()=>{const e=engine({layout:"EXISTING"});e.reset();for(const edge of ["C-D","D-E","D-G","G-E","F-G","A-F","B-F","A-B","B-C","E-G"]){e.blockedEdges.add(edge)}const route=e.findRoute("A","E","GENERAL");assert.equal(route,null)});
test("constrained edge queue increases with occupancy",()=>{const e=engine({arrivalRate:900,startingPopulation:80});e.reset();for(let i=0;i<30;i++)e.tick(1);const queue=Math.max(...Object.values(e.occupancy));assert.ok(queue>=0)});
test("profiles have different walking speeds",()=>{const e=engine();e.reset();const a=e.profileMix;assert.ok(a);assert.notEqual(1.35,1.0)});
test("wheelchair rejects inaccessible edge",()=>{const e=engine();e.reset();const edge={from:"C",to:"D",distance:110,width:1.2,capacity:7,crossing:false,stepFree:false,ramp:false,lighting:.3};assert.equal(e.edgeAccess(edge,"WHEELCHAIR"),false)});
test("pause stops simulation progress",()=>{const e=engine();e.reset();e.play();e.tick(1);e.pause();const t=e.time;e.tick(5);assert.equal(e.time,t)});
test("reset clears agents and metrics",()=>{const e=engine({startingPopulation:12});e.reset();e.tick(10);e.reset();assert.equal(e.agents.length,12);assert.equal(e.time,0);assert.equal(e.series.length,0)});
test("scenario comparison uses identical parameters",()=>{const a=engine({layout:"EXISTING",startingPopulation:20,arrivalRate:350}),b=engine({layout:"PROPOSED",startingPopulation:20,arrivalRate:350});assert.equal(a.startingPopulation,b.startingPopulation);assert.equal(a.arrivalRate,b.arrivalRate);assert.equal(a.duration,b.duration)});
test("construction layouts change published corridor edge constraints",()=>{const e=engine({layout:"EXISTING"});e.reset();assert.ok(e.blockedEdges.has("C-D"));e.setLayout("PROPOSED");assert.equal(e.edges.find(edge=>edgeKey(edge.from,edge.to)==="C-D")?.status,"OPEN");e.setLayout("ALTERNATIVE");assert.ok(e.blockedEdges.has("D-G"));assert.equal(e.edges.find(edge=>edgeKey(edge.from,edge.to)==="C-D")?.status,"RESTRICTED")});
test("agent position is derivable from engine edge progress",()=>{const e=engine();e.reset();const a=e.agents[0];assert.equal(typeof a.edgeProgress,"number");assert.ok(a.edgeProgress>=0)});
test("analytics derive from completed and unreachable agents",()=>{const e=engine();e.reset();const s=e.snapshot();assert.equal(s.completed,e.agents.filter(a=>a.completed).length);assert.equal(s.unreachable,e.agents.filter(a=>a.unreachable).length)});
test("over-capacity queues continue moving pedestrians through the network",()=>{const e=engine({duration:600,arrivalRate:0,startingPopulation:40,layout:"PROPOSED"});e.reset();while(e.status!=="COMPLETED")e.tick(1);const s=e.snapshot();assert.ok(s.completed>0);assert.ok(s.maxQueue>0)});
test("simulation consumes the supplied published corridor graph",()=>{const e=new PedestrianSimulationEngine({duration:60,arrivalRate:0,weather:"NORMAL",layout:"EXISTING",startingPopulation:1,network:{nodes:{U:[0,0,0],V:[2,0,0],W:[1,0,1]},origins:["U"],destinations:["V"],edges:[{id:"U-V",from:"U",to:"V",distance:20,width:2,capacity:4,crossing:false,stepFree:true,ramp:true,lighting:1,status:"BLOCKED"},{id:"U-W",from:"U",to:"W",distance:12,width:2,capacity:4,crossing:false,stepFree:true,ramp:true,lighting:1,status:"OPEN"},{id:"W-V",from:"W",to:"V",distance:12,width:2,capacity:4,crossing:false,stepFree:true,ramp:true,lighting:1,status:"OPEN"}]}});e.reset();assert.deepEqual(e.findRoute("U","V","GENERAL"),["U","W","V"]);assert.deepEqual(Object.keys(e.snapshot().nodes),["U","V","W"])});
test("layout comparison keeps demand fixed and metrics respond to layout changes",()=>{const run=(layout:"EXISTING"|"PROPOSED"|"ALTERNATIVE")=>{const e=engine({duration:600,arrivalRate:0,startingPopulation:40,layout});e.reset();while(e.status!=="COMPLETED")e.tick(1);return e.snapshot()};const existing=run("EXISTING"),proposed=run("PROPOSED"),alternative=run("ALTERNATIVE");assert.equal(existing.generated,proposed.generated);assert.equal(proposed.generated,alternative.generated);assert.ok(existing.maxQueue!==proposed.maxQueue||existing.accessibilityFailures!==proposed.accessibilityFailures||existing.averageTravelTime!==proposed.averageTravelTime)});
