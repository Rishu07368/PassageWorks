import assert from "node:assert/strict";
import test from "node:test";
import { createDemoSnapshot, recomputeEdgeFromZones, type CorridorZone } from "../src/corridorState";

function zone(overrides:Partial<CorridorZone>):CorridorZone {
  return {
    id:"test-zone",name:"Test construction feature",edgeId:"C-D",obstructionType:"FOOTPATH_CLOSED",
    status:"ACTIVE",phase:"test",barrierCount:0,clearWidth:null,covered:null,lighting:"UNKNOWN",
    stepFree:null,ramp:null,accessibilityImpact:"test",...overrides,
  };
}

test("temporary accessible walkway overrides closure and deactivation restores the baseline",()=>{
  const state=createDemoSnapshot();
  const walkway=zone({id:"walkway",obstructionType:"TEMPORARY_WALKWAY",clearWidth:2.1,stepFree:true,ramp:true,lighting:"GOOD"});
  state.zones.push(walkway);

  recomputeEdgeFromZones(state,"C-D");
  let edge=state.edges.find(item=>item.id==="C-D");
  assert.ok(edge);
  assert.equal(edge.status,"OPEN");
  assert.equal(edge.width,2.1);
  assert.equal(edge.stepFree,true);

  walkway.status="INACTIVE";
  recomputeEdgeFromZones(state,"C-D");
  edge=state.edges.find(item=>item.id==="C-D");
  assert.ok(edge);
  assert.equal(edge.status,"BLOCKED");
  assert.equal(edge.width,1.2);
  assert.equal(edge.stepFree,false);
});

test("overlapping closure and barrier resolve predictably as each zone is deactivated",()=>{
  const state=createDemoSnapshot();
  const closure=state.zones[0];
  const barrier=zone({id:"barrier",obstructionType:"CONSTRUCTION_BARRIER",barrierCount:2});
  state.zones.push(barrier);

  closure.status="INACTIVE";
  recomputeEdgeFromZones(state,"C-D");
  assert.equal(state.edges.find(item=>item.id==="C-D")?.status,"RESTRICTED");

  barrier.status="INACTIVE";
  recomputeEdgeFromZones(state,"C-D");
  assert.equal(state.edges.find(item=>item.id==="C-D")?.status,"OPEN");
});

test("accessibility ramp restores step-free access without reopening a blocked path",()=>{
  const state=createDemoSnapshot();
  state.zones.push(zone({id:"ramp",obstructionType:"ACCESSIBILITY_RAMP",stepFree:true,ramp:true}));

  recomputeEdgeFromZones(state,"C-D");
  const edge=state.edges.find(item=>item.id==="C-D");
  assert.ok(edge);
  assert.equal(edge.status,"BLOCKED");
  assert.equal(edge.stepFree,true);
  assert.equal(edge.ramp,true);
});
