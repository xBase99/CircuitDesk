"use strict";
const CircuitSimulation = (() => {
  const fixedRails = new Map([["GND",0],["+3V3",3.3],["+5V",5]]);
  const switchKinds = new Set(["switch","pushbutton","spdt"]);
  const resistor = /^(\d+(?:[.,]\d+)?)\s*([kKmMΩRr]?)(\d*)\s*(?:Ω|ohms?)?$/i;
  function ohms(value) {
    const m = resistor.exec(value.trim());
    if (!m || m[3]&&!m[2]) return NaN;
    const number = Number(m[1].replace(",", "."))+(m[3]?Number("0."+m[3]):0);
    const multiplier = ({m:1e-3,M:1e6,k:1e3,K:1e3})[m[2]]??1;
    return number*multiplier;
  }
  const netsFor = (report,circuit,part) => circuit.library.get(part.Kind).pins.map(pin=>
    report.atNet.get(String(circuit.pinAt(part,pin))));
  function ledNets(report,circuit,part,nets=netsFor(report,circuit,part)){
    const pins=circuit.library.get(part.Kind).pins;
    return ["A","K"].map(role=>nets[pins.findIndex(pin=>pin[3]===role)]);
  }
  function supplyVoltage(value) {
    const match=/^(\d+(?:[.,]\d+)?)\s*V?$/i.exec(value.trim());
    const volts=match?Number(match[1].replace(",",".")):NaN;
    return volts>=0&&volts<=30?volts:NaN;
  }
  function farads(value) {
    const m=/^(\d+(?:[.,]\d+)?)\s*([pnumµμ]?)f$/i.exec(value.trim());
    const unit={p:1e-12,n:1e-9,u:1e-6,m:1e-3,"µ":1e-6,"μ":1e-6};
    return m?Number(m[1].replace(",","."))*(unit[m[2].toLowerCase()]??1):NaN;
  }
  const isCapacitor=(part,circuit)=>["capacitor","polar"].includes(part.Kind)||circuit.library.get(part.Kind).model==="capacitor";
  function estimate(doc,report,circuit,options={}) {
    const leds=doc.Parts.filter(part=>part.Kind==="led"||circuit.library.get(part.Kind).model==="led");
    const active=new Set();
    for(let pass=0;;pass++){
      const result=solveCircuit(doc,report,circuit,options,leds,active);
      if(result.limit||!result.ledNext)return result;
      const next=result.ledNext;
      if(next.size===active.size&&[...next].every(ref=>active.has(ref)))return result;
      if(pass===12){
        return {...result,rows:result.rows.map(({name})=>({name,state:"indeterminate",logic:"—"})),branches:[],
          capDrops:new Map(),omitted:[...new Set([...result.omitted,...leds.map(part=>part.Ref)])]};
      }
      active.clear();
      for(const ref of next)active.add(ref);
    }
  }
  function solveCircuit(doc,report,circuit,{sources=[],closed=[],rails=true,vLogic=3.3,capacitorStep=null},leds,activeLeds) {
    const names=new Set([...report.atNet.values(),...report.nets.map(n=>n.name)]);
    if(names.size>256)return {limit:true,rows:[],branches:[],omitted:[]};
    const ground=names.has("GND")?"GND":Symbol("reference");
    const active=new Set(closed), edges=[], opened=[], omitted=[], values=new Map(), currents=new Map();
    const add=(a,b,type,value,ref,previous=0)=>edges.push({a,b,type,value,ref,previous});
    const dynamic=e=>e.type==="capacitor";
    const resistive=e=>e.type==="resistor"||e.type==="led"||dynamic(e);
    for(const part of doc.Parts) {
      const [a,b,c]=netsFor(report,circuit,part);
      const symbol=circuit.library.get(part.Kind);
      if(switchKinds.has(part.Kind)) {
        const end=part.Kind==="spdt"?(active.has(part.Ref)?c:b):active.has(part.Ref)?b:null;
        if(a&&end)add(a,end,"ideal",0,part.Ref);
        else if(part.Kind!=="spdt"&&a&&b)opened.push({ref:part.Ref,near:[a,b],state:"known",amps:0});
      } else if(part.Kind==="resistor") {
        const r=ohms(part.Value);
        if(a&&b&&Number.isFinite(r))add(a,b,r?"resistor":"ideal",r,part.Ref);
        else omitted.push(part.Ref);
      } else if(part.Kind==="dc-supply"||symbol.model==="supply") {
        const v=supplyVoltage(part.Value);
        if(a&&b&&Number.isFinite(v))add(a,b,"supply",v,part.Ref);
        else omitted.push(part.Ref);
      } else if(part.Kind==="led"||symbol.model==="led") {
        const conducting=activeLeds.has(part.Ref);
        const [anode,cathode]=ledNets(report,circuit,part,[a,b,c]);
        if(anode&&cathode)add(anode,cathode,"led",conducting?10:1e9,part.Ref,conducting?(symbol.forwardVoltage??2):0);
        else omitted.push(part.Ref);
      } else if(isCapacitor(part,circuit)) {
        const c=farads(part.Value), previous=capacitorStep?.previous.get(part.Ref);
        if(a&&b&&capacitorStep&&c>0&&Number.isFinite(previous))add(a,b,"capacitor",capacitorStep.seconds/c,part.Ref,previous);
        else if(a&&b){
          opened.push(capacitorStep?{ref:part.Ref,near:[a,b],state:"indeterminate"}:{ref:part.Ref,near:[a,b],state:"known",amps:0});
          if(!(c>0))omitted.push(part.Ref);
        }
      } else if(part.Kind!=="test-point"&&!circuit.library.get(part.Kind).power) {
        omitted.push(part.Ref);
      }
    }
    for(const [name,v] of fixedRails)if(rails&&name!=="GND"&&names.has(name))add(name,ground,"rail",v);
    for(const {net,returnNet,volts,ref} of sources) {
      if(names.has(net)&&(returnNet===undefined||names.has(returnNet))&&Number.isFinite(volts)&&volts>=0&&volts<=30)
        add(net,returnNet??ground,"supply",volts,ref);
    }
    const graph=new Map([...names,ground].map(n=>[n,[]]));
    for(const edge of edges){graph.get(edge.a).push(edge);if(edge.a!==edge.b)graph.get(edge.b).push(edge);}
    const faults=new Set(report.nets.filter(n=>n.conflict).map(n=>n.name)), seen=new Set(), capDrops=new Map();
    for(const start of graph.keys()) {
      if(seen.has(start))continue;
      const block=[start], links=new Set();seen.add(start);
      for(const node of block)for(const e of graph.get(node)){
        links.add(e);
        const next=e.a===node?e.b:e.a;
        if(!seen.has(next)){seen.add(next);block.push(next);}
      }
      const hasReference=block.includes(ground), reference=hasReference?ground:start;
      const nodes=block.filter(n=>n!==reference), index=new Map(nodes.map((n,i)=>[n,i]));
      const ideal=[...links].filter(e=>!resistive(e)), size=nodes.length+ideal.length;
      if(size>420)return {limit:true,rows:[],branches:[],omitted:[]};
      const matrix=Array.from({length:size},()=>new Float64Array(size+1));
      for(const edge of links) {
        const {a,b,value,previous}=edge;
        if(!resistive(edge)||a===b)continue;
        const i=index.get(a),j=index.get(b),g=1/value;
        if(i!==undefined){matrix[i][i]+=g;matrix[i][size]+=g*previous;if(j!==undefined)matrix[i][j]-=g;}
        if(j!==undefined){matrix[j][j]+=g;matrix[j][size]-=g*previous;if(i!==undefined)matrix[j][i]-=g;}
      }
      ideal.forEach(({a,b,value},k)=>{
        const i=index.get(a),j=index.get(b), row=nodes.length+k;
        if(i!==undefined){matrix[i][row]++;matrix[row][i]++;}
        if(j!==undefined){matrix[j][row]--;matrix[row][j]--;}
        matrix[row][size]=value;
      });
      const solution=block.some(n=>faults.has(n))?null:solve(matrix);
      const voltage=n=>n===reference?0:solution[index.get(n)];
      for(const n of block) {
        if(!solution)values.set(n,{state:"conflict"});
        else if(hasReference&&Number.isFinite(voltage(n)))values.set(n,{state:"known",volts:voltage(n)});
      }
      for(const e of links){
        if(!e.ref)continue;
        const a=solution?voltage(e.a):NaN,b=solution?voltage(e.b):NaN;
        const amps=solution?(resistive(e)?(a-b-e.previous)/e.value:solution[nodes.length+ideal.indexOf(e)]):NaN;
        if(dynamic(e)&&Number.isFinite(a-b))capDrops.set(e.ref,a-b);
        const near=[e.a,e.b].filter(n=>typeof n==="string");
        const base={ref:e.ref,near,supply:e.type==="supply"};
        if(Number.isFinite(amps))currents.set(e,{...base,state:"known",amps});
        else currents.set(e,{...base,state:solution?"indeterminate":"conflict"});
      }
    }
    const rows=[...names].sort((a,b)=>a.localeCompare(b)).map(name=>{
      const result=values.get(name)??{state:"floating"};
      const logic=result.state!=="known"?"—":result.volts>vLogic+.001||result.volts<-.001?"OV":result.volts<=vLogic*.3?"LOW":
        result.volts>=vLogic*.7?"HIGH":"X";
      return {name,...result,logic};
    });
    if(!capacitorStep)for(const part of doc.Parts){
      if(!isCapacitor(part,circuit)||!(farads(part.Value)>0))continue;
      const [a,b]=netsFor(report,circuit,part), va=values.get(a)?.volts,vb=values.get(b)?.volts;
      if(Number.isFinite(va-vb))capDrops.set(part.Ref,va-vb);
    }
    const ledNext=new Set();
    for(const part of leds){
      const [anode,cathode]=ledNets(report,circuit,part);
      const edge=edges.find(edge=>edge.ref===part.Ref);
      const branch=currents.get(edge);
      const vf=circuit.library.get(part.Kind).forwardVoltage??2;
      const bias=values.get(anode)?.volts-values.get(cathode)?.volts;
      const conducts=activeLeds.has(part.Ref)?branch?.amps>=-1e-10:bias>vf+1e-8;
      if(conducts)ledNext.add(part.Ref);
    }
    return {rows,ledNext,branches:[...currents.values(),...opened].sort((a,b)=>a.ref.localeCompare(b.ref)),
      omitted,vLogic,referenceKnown:names.has("GND"),capDrops};
  }
  function solve(rows) {
    const n=rows.length, pivots=[], free=[], tolerance=1e-12;
    for(let col=0;col<n;col++){
      const row=pivots.length;
      let largest=row;
      for(let j=row+1;j<n;j++)if(Math.abs(rows[j][col])>Math.abs(rows[largest][col]))largest=j;
      if(row===n||Math.abs(rows[largest][col])<tolerance){free.push(col);continue;}
      [rows[row],rows[largest]]=[rows[largest],rows[row]];
      const diagonal=rows[row][col];
      for(let k=col;k<=n;k++)rows[row][k]/=diagonal;
      for(let j=0;j<n;j++){
        if(row===j||!rows[j][col])continue;
        const f=rows[j][col];
        for(let k=col;k<=n;k++)rows[j][k]-=f*rows[row][k];
      }
      pivots.push(col);
    }
    if(rows.slice(pivots.length).some(r=>Math.abs(r[n])>tolerance))return null;
    const values=Array(n);
    pivots.forEach((col,row)=>{if(!free.some(k=>Math.abs(rows[row][k])>tolerance))values[col]=rows[row][n];});
    return values;
  }
  function trace(doc,report,circuit,{options,input,duration,hz,rising,continuation=null}) {
    const names=new Set(report.atNet.values()), halfPeriod=.5/hz;
    if(!input||names.size>48||doc.Parts.length>150||duration*hz>8)return null;
    function evaluate(high,capacitorStep) {
      return estimate(doc,report,circuit,{...options,capacitorStep,
        sources:[...(options.sources??[]),{net:input,volts:high?options.vLogic:0}]});
    }
    const initial=continuation?.result??evaluate(!rising);
    if(!initial.capDrops?.size)return null;
    let previous=initial.capDrops,time=continuation?.time??0;
    const stop=time+duration, results=[{time,result:initial}];
    while(time<stop){
      const phase=Math.floor(time/halfPeriod+1e-9);
      const active=(phase%2===0)===rising;
      const nextSwitch=(phase+1)*halfPeriod;
      const end=Math.min(stop,nextSwitch), steps=Math.max(1,Math.ceil((end-time)/Math.min(duration/160,halfPeriod/26)));
      const start=time;
      for(let i=1;i<=steps;i++){
        time=i===steps?end:start+(end-start)*i/steps;
        const result=evaluate(active,{seconds:(end-start)/steps,previous});
        if(!result.capDrops?.size)return null;
        previous=result.capDrops;results.push({time,high:active,result});
      }
    }
    return results;
  }
  return {estimate,trace,ohms,supplyVoltage,switchKinds};
})();
if(typeof module==="object")module.exports=CircuitSimulation;
