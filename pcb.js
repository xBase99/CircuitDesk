"use strict";
const PCB = (() => {
  const limit = 80, travel = 420, linkLimit = 160;
  const key = (ref,pin) => ref+"\0"+pin;
  const partOrder = (a,b) => a.X-b.X || a.Y-b.Y || a.Ref.localeCompare(b.Ref);
  const bounded = n => Number.isInteger(n) && n >= 0 && n <= travel;
  const overlaps = (a,b,gap=0) => Math.abs(a.X-b.X)<a.rx+b.rx+gap && Math.abs(a.Y-b.Y)<a.ry+b.ry+gap;

  function read(raw, parts) {
    if (!raw || raw.Version !== 1 || !Array.isArray(raw.Placement) || raw.Placement.length > limit)
      throw Error("invalidFile");
    const ids = new Set(parts.map(p=>p.Id)), seen = new Set(), placement = [];
    for (const p of raw.Placement) {
      if (!p || typeof p.Id !== "string" || seen.has(p.Id) || !bounded(p.X) || !bounded(p.Y) || ![0,1,2,3].includes(p.Turn))
        throw Error("invalidFile");
      seen.add(p.Id);
      if (ids.has(p.Id)) placement.push({Id:p.Id,X:p.X,Y:p.Y,Turn:p.Turn});
    }
    return {Version:1,Placement:placement};
  }

  function devKitCShape(symbol) {
    if(!/^ESP32-S3-DevKitC-1\b/i.test(symbol.en)||
      !symbol.pins.every(pin=>/^J[13]\.(?:[1-9]|1[0-9]|2[0-2])$/.test(pin[2])))return null;
    const pins=[];
    for(const header of ["J1","J3"])for(let number=1;number<=22;number++){
      const x=header==="J1"?-11:11;
      // The preview router works on integer cells. Use the nearest grid point to each real pin.
      const y=Math.round(-29.8+(number-1)*2.54);
      pins.push({x,y,number:header+"."+number});
    }
    return {w:25.4,d:62.74,h:8.5,overhang:6.3,outline:"devkitc",pins};
  }
  function shape(part, circuit) {
    const s=circuit.library.get(part.Kind), pin=(x,y,index)=>({x,y,number:s.pins[index][2]});
    const devkit=devKitCShape(s);
    if(devkit)return devkit;
    if(s.graphics||s.category==="basic"){
      const pins=s.pins.map((_,i)=>pin((i%2?1:-1)*3.5,2*Math.floor(i/2)-Math.floor((s.pins.length-1)/2),i));
      return {w:5,d:Math.max(3,2*Math.ceil(s.pins.length/2)),h:1.6,outline:"ic",pins};
    }
    if (s.module || part.Kind.startsWith("dip")) {
      const height=Math.max(5,s.height*2);
      return {w:9,d:height,h:1.6,outline:"ic",
        pins:s.pins.map((p,i)=>pin(Math.sign(p[0])*6,p[1],i))};
    }
    if (part.Kind.startsWith("header")) return {w:4.4,d:s.pins.length*2.3,h:3.1,outline:"header",
      pins:s.pins.map((p,i)=>pin(0,p[1],i))};
    if(part.Kind==="test-point")return {w:1.7,d:1.7,h:.55,outline:"flat",pins:[pin(0,0,0)]};
    const footprint=part.Footprint.trim();
    if(s.model==="led")return {w:4,d:4,h:4.1,outline:"led",pins:[pin(-2,0,0),pin(2,0,1)],
      cathodeX:s.pins[0][3]==="K"?-1.45:1.12};
    if (part.Kind==="polar") return {w:5,d:5,h:5.6,outline:"can",pins:[pin(-2,0,0),pin(2,0,1)]};
    if (part.Kind==="inductor") return {w:5.3,d:5,h:2.9,outline:"inductor",pins:[pin(-3,0,0),pin(3,0,1)]};
    if (part.Kind==="resistor" && !footprint.startsWith("Resistor_SMD:"))
      return {w:5,d:2.3,h:1.8,outline:"axial",pins:[pin(-4,0,0),pin(4,0,1)]};
    const button=part.Kind==="switch"||part.Kind==="pushbutton";
    return {w:4.6,d:button?3.8:2.6,h:button?2.2:1.2,
      outline:button?"switch":part.Kind==="capacitor"?"cap":"flat",pins:[pin(-3,0,0),pin(3,0,1)]};
  }

  function ranges(model,turn) {
    const hw=Math.ceil(model.w/2), hd=Math.ceil(model.d/2+(model.overhang??0));
    const rx=Math.max(hw,...model.pins.map(p=>Math.abs(p.x)))+1, ry=Math.max(hd,...model.pins.map(p=>Math.abs(p.y)))+1;
    return turn%2 ? [ry,rx] : [rx,ry];
  }

  function place(doc,circuit) {
    const parts=doc.Parts.filter(p=>!circuit.library.get(p.Kind).power).sort(partOrder).slice(0,limit);
    const saved=new Map((doc.Board?.Placement??[]).map(p=>[p.Id,p]));
    const placed=[], pending=[];
    const target=Math.min(135,Math.max(55,Math.ceil(Math.sqrt(parts.length))*15));
    for(const part of parts) {
      const model=shape(part,circuit), previous=saved.get(part.Id);
      const Turn=previous?.Turn??0, [rx,ry]=ranges(model,Turn);
      const X=Math.max(rx+3,Math.min(travel-rx-3,previous?.X??7+rx));
      const Y=Math.max(ry+3,Math.min(travel-ry-3,previous?.Y??7+ry));
      (previous?placed:pending).push({Id:part.Id,Ref:part.Ref,Kind:part.Kind,Value:part.Value,X,Y,Turn,model,rx,ry});
    }
    pending.sort((a,b)=>Number(b.model.outline==="devkitc")-Number(a.model.outline==="devkitc"));
    for(const part of pending){
      const {rx,ry}=part;
      find: for(let y=7+ry;y<travel-ry-3;y+=3)for(let x=7+rx;x<target-rx;x+=3){
        const candidate={X:x,Y:y,rx,ry};
        if(!placed.some(p=>overlaps(p,candidate,3))){
          part.X=x;part.Y=y;break find;
        }
      }
      placed.push(part);
    }
    // Reserve clearance for every pad and all four corner holes.
    const width=Math.max(50,...placed.map(p=>p.X+p.rx+7)), height=Math.max(34,...placed.map(p=>p.Y+p.ry+7));
    return {width,height,parts:placed};
  }

  function build(doc, report, circuit) {
    const board=place(doc,circuit);
    const {width,height,parts}=board, cellCount=width*height;
    const padOwners=new Int32Array(cellCount), holes=new Uint8Array(cellCount), tracks=new Int32Array(cellCount*2);
    const netId=new Map(), byPin=new Map(), pads=[];
    const index=(x,y)=>y*width+x;
    report.nets.forEach((net,i)=>{
      netId.set(net.name,i+1);
      net.terms.forEach(t=>byPin.set(key(t.ref,t.pin),i+1));
    });
    const cornerHoles=[[3,3],[width-4,3],[3,height-4],[width-4,height-4]];
    for(const [x,y] of cornerHoles) for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)if(i*i+j*j<=5)holes[index(x+i,y+j)]=1;
    const partPads=new Map();
    for(const p of parts) for(const pin of p.model.pins) {
      const [dx,dy]=circuit.rotate([pin.x,pin.y],p.Turn), x=p.X+dx,y=p.Y+dy, cell=index(x,y);
      const owner=byPin.get(key(p.Ref,pin.number))??-1, old=padOwners[cell];
      // Two pads sharing a cell obstruct routing rather than creating an implied joint.
      padOwners[cell]=old===0 ? owner : -2;
      const pad={x,y,number:pin.number,ref:p.Ref,part:p.Id,owner};
      pads.push(pad);partPads.set(key(p.Ref,pin.number),pad);
    }
    function open(cell,owner) {
      const base=cell%cellCount,x=base%width,y=Math.floor(base/width);
      return x>1&&x<width-2&&y>1&&y<height-2&&!holes[base]&&
        (!padOwners[base]||padOwners[base]===owner)&&(!tracks[cell]||tracks[cell]===owner);
    }
    const previous=new Int32Array(cellCount*2), queue=new Int32Array(cellCount*2), seen=new Uint32Array(cellCount*2);
    let stamp=0;
    function route(start,end,owner,layers) {
      const a=index(start.x,start.y), b=index(end.x,end.y);
      if(a===b||padOwners[a]!==owner||padOwners[b]!==owner) return null;
      let read=0,write=0;
      stamp++;queue[write++]=a;seen[a]=stamp;previous[a]=-1;
      function add(next,from) {
        if(seen[next]!==stamp && open(next,owner)){seen[next]=stamp;previous[next]=from;queue[write++]=next;}
      }
      while(read<write) {
        const n=queue[read++], base=n%cellCount;
        if(base===b) {
          const nodes=[];
          for(let k=n;k!==-1;k=previous[k]) {
            tracks[k]=owner;
            const pos=k%cellCount;
            nodes.push([pos%width,Math.floor(pos/width),Math.floor(k/cellCount)]);
          }
          if(nodes.length<3)return nodes.reverse();
          // Collapse collinear grid steps, preserving each transition between copper layers.
          return nodes.filter((p,i)=>!i||i===nodes.length-1||
            nodes[i-1].some((v,j)=>p[j]-v!==nodes[i+1][j]-p[j])).reverse();
        }
        add(n-1,n);add(n+1,n);add(n-width,n);add(n+width,n);
        // Keep a via clear on both layers, including pads owned by other nets.
        const other=n<cellCount?n+cellCount:n-cellCount;
        if(layers&&open(n,owner)&&open(other,owner))add(other,n);
      }
      return null;
    }
    const routes=[], missing=[];
    let attempts=0;
    for(const net of report.nets) {
      const available=net.terms.map(t=>partPads.get(key(t.ref,t.pin))).filter(Boolean);
      if(!available.length)continue;
      const linked=[available.shift()];
      while(available.length) {
        let best=Infinity, dest=0, source=0;
        for(let i=0;i<available.length;i++)for(let j=0;j<linked.length;j++) {
          const d=Math.abs(available[i].x-linked[j].x)+Math.abs(available[i].y-linked[j].y);
          if(d<best){best=d;dest=i;source=j;}
        }
        const end=available.splice(dest,1)[0], start=linked[source], owner=netId.get(net.name);
        const path=!net.conflict&&attempts++<linkLimit&&(route(start,end,owner,false)||route(start,end,owner,true));
        if(path){routes.push({net:net.name,path});linked.push(end);}
        else missing.push({net:net.name,start,end});
      }
    }
    let overlapCount=0;
    for(let i=0;i<parts.length;i++)for(let j=0;j<i;j++){
      if(overlaps(parts[i],parts[j]))overlapCount++;
    }
    return {...board,pads,cornerHoles,routes,missing,overlaps:overlapCount,nets:report.nets.map(n=>n.name),
      omitted:Math.max(0,doc.Parts.filter(p=>!circuit.library.get(p.Kind).power).length-parts.length)};
  }

  function save(layout) {
    return {Version:1,Placement:layout.parts.map(({Id,X,Y,Turn})=>({Id,X,Y,Turn}))};
  }

  function demo(circuit) {
    const p=circuit.empty(), positioning=[];
    function add(kind,value,x,y,X,Y,labels,turn=0) {
      const part=circuit.newPart(p,kind,[x,y],0);
      p.Parts.push(part);part.Value=value; positioning.push({Id:part.Id,X,Y,Turn:turn});
      circuit.library.get(kind).pins.forEach((pin,i)=>{
        if(!labels[i])return;
        const a=circuit.pinAt(part,pin), b=[a[0]+(pin[0]<0?-2:2),a[1]];
        circuit.route(p,a,b,false);p.Labels.push({X:b[0],Y:b[1],Name:labels[i]});
      });
    }
    add("header2","5V IN",-27,-9,12,14,["+5V","GND"]);
    add("polar","47µF",-27,13,15,33,["+5V","GND"]);
    add("capacitor","100nF",-29,24,27,41,["+5V","GND"]);
    for(let i=0;i<3;i++){
      add("resistor","330 Ω",-7,i*10,30,13+i*10,["+5V","LED_"+(i+1)]);
      add("led","LED",14,i*10,52,13+i*10,["LED_"+(i+1),"GND"]);
    }
    p.Board={Version:1,Placement:positioning};return p;
  }
  return {read,build,save,demo,bounded};
})();
if(typeof module==="object")module.exports=PCB;
