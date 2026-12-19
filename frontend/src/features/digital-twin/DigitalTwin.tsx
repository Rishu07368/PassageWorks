import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";

export type TwinCorridor = {
  nodes:Array<{id:string;name:string;x:number;z:number}>;
  edges:Array<{id:string;from:string;to:string;name:string;width:number|null;crossing:string;status:string}>;
  zones:Array<{id:string;name:string;edgeId:string;obstructionType:string;status:string;barrierCount:number}>;
};

type Props = {
  corridor?:TwinCorridor;
  barriers:boolean;
  walkway:boolean;
  selectedEdgeId:string|null;
  onSelectEdge:(edgeId:string)=>void;
};

export default function DigitalTwin({corridor,barriers,walkway,selectedEdgeId,onSelectEdge}:Props) {
  const nodes=Object.fromEntries((corridor?.nodes||[]).map(node=>[node.id,node]));
  return <Canvas camera={{position:[7,7,10],fov:45}} shadows>
    <color attach="background" args={["#dce6ea"]}/><ambientLight intensity={1.2}/><directionalLight position={[5,10,5]} intensity={1.5} castShadow/>
    <group position={[0,-1,0]}>
      <mesh position={[0,0,0]} receiveShadow><boxGeometry args={[12,.12,5]}/><meshStandardMaterial color="#3d4a52"/></mesh>
      <mesh position={[0,.08,-3.2]} receiveShadow><boxGeometry args={[12,.18,1.4]}/><meshStandardMaterial color="#e9ece9"/></mesh>
      {[-5,-2,1,4].map(x=><mesh key={x} position={[x,1.2,-3.2]}><boxGeometry args={[1.5,2.4,1.2]}/><meshStandardMaterial color="#7f9da8"/></mesh>)}
      {[-4,-1,2,5].map(x=><group key={x} position={[x,1,-1]}><mesh><cylinderGeometry args={[.05,0.05,2]}/><meshStandardMaterial color="#263943"/></mesh><mesh position={[0,1,0]}><sphereGeometry args={[.18]}/><meshStandardMaterial color="#fff5b5"/></mesh></group>)}
      {(corridor?.edges||[]).map(edge=>{
        const from=nodes[edge.from],to=nodes[edge.to];if(!from||!to)return null;
        const dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz);
        const x=(from.x+to.x)/2,z=(from.z+to.z)/2;
        const rotation=-Math.atan2(dx,dz);
        const edgeZones=corridor?.zones.filter(zone=>zone.edgeId===edge.id&&zone.status==="ACTIVE")||[];
        const temporary=edgeZones.some(zone=>zone.obstructionType==="TEMPORARY_WALKWAY");
        const hasBarriers=edgeZones.some(zone=>zone.barrierCount>0)||edge.status==="BLOCKED";
        const color=selectedEdgeId===edge.id?"#14a6c1":edge.status==="BLOCKED"?"#c83f58":edge.status==="RESTRICTED"?"#c47a1b":walkway&&temporary?"#58b8c2":"#9dbbc3";
        return <group key={edge.id}>
          <mesh position={[x,.14,z]} rotation={[0,rotation,0]} onClick={event=>{event.stopPropagation();onSelectEdge(edge.id)}}><boxGeometry args={[Math.max(.2,Math.min(1.1,(edge.width||1)/2.5)),.08,length]}/><meshStandardMaterial color={color} transparent={edge.status==="BLOCKED"} opacity={edge.status==="BLOCKED"?.7:1}/></mesh>
          {barriers&&hasBarriers&&<mesh position={[x,.55,z]} rotation={[0,rotation,0]}><boxGeometry args={[1,.65,.14]}/><meshStandardMaterial color="#d5a62a"/></mesh>}
          {walkway&&temporary&&<mesh position={[x,.22,z]} rotation={[0,rotation,0]}><boxGeometry args={[Math.max(.45,Math.min(1.2,(edge.width||1)/2)),.1,length]}/><meshStandardMaterial color="#5fc0ca"/></mesh>}
          {edge.crossing!=="NONE"&&<mesh position={[x,.19,z]} rotation={[0,rotation,0]}><boxGeometry args={[.45,.02,.08]}/><meshStandardMaterial color="#fff"/></mesh>}
        </group>;
      })}
      {(corridor?.nodes||[]).map(node=><mesh key={node.id} position={[node.x,.25,node.z]}><cylinderGeometry args={[.1,.1,.36,10]}/><meshStandardMaterial color={corridor&&selectedEdgeId&&corridor.edges.some(edge=>edge.id===selectedEdgeId&&(edge.from===node.id||edge.to===node.id))?"#14a6c1":"#17384d"}/></mesh>)}
      {[[-4,-3.7],[-3,-3.8],[-2,-3.6],[3,-3.8],[4,-3.7],[5,-3.9]].map(([x,z],i)=><mesh key={i} position={[x,.4,z]}><sphereGeometry args={[.18]}/><meshStandardMaterial color={i%2?"#0f9dbc":"#ef7d5c"}/></mesh>)}
    </group>
    <OrbitControls enablePan zoomSpeed={.7}/>
  </Canvas>;
}
