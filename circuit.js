"use strict";
const Circuit = (() => {
  const pcb = typeof PCB==="object" ? PCB : typeof require==="function" ? require("./pcb.js") : null;
  const profiles = typeof CircuitProfiles==="object" ? CircuitProfiles : typeof require==="function" ? require("./profiles.js") : null;
  const custom = typeof SymbolLibrary==="object" ? SymbolLibrary : require("./symbol-library.js");
  const diagrams = typeof BoardDiagrams==="object" ? BoardDiagrams : require("./board-diagrams.js");
  const two = (key, ko, en, prefix, value, footprint = "", flip = false) => ({
    key, ko, en, prefix, value, footprint, pins: [[-4, 0, flip ? "2" : "1"], [4, 0, flip ? "1" : "2"]]
  });
  const diode=(key,ko,en,value,footprint="")=>({
    ...two(key,ko,en,"D",value,footprint,true), model:key,
    pins:[[-4,0,"2","A"],[4,0,"1","K"]]
  });
  const header = (n, left = false) => ({
    key: "header" + n + (left ? "-left" : ""), ko: n + "핀 커넥터" + (left ? " (왼쪽 단자)" : ""),
    en: n + "-pin header" + (left ? " (pins left)" : ""), prefix: "J",
    value: "Conn_01x" + String(n).padStart(2,"0"), height: n, connector:true,
    footprint: "Connector_PinHeader_2.54mm:PinHeader_1x" + String(n).padStart(2,"0") + "_P2.54mm_Vertical",
    pins: Array.from({length: n}, (_, i) => [left ? -4 : 4, 2*i - n + 1, String(i + 1)])
  });
  const dip = n => ({
    key: "dip" + n, ko: "IC DIP-" + n, en: "DIP-" + n + " IC", prefix: "U", value: "DIP-" + n, height: n/2,
    footprint: "Package_DIP:DIP-" + n + "_W7.62mm",
    pins: Array.from({length: n}, (_, i) => [i < n/2 ? -4 : 4, 2*(i < n/2 ? i : n - 1 - i) - n/2 + 1, String(i + 1)])
  });
  const power = (key, ko, en, name) => ({key, ko, en, power: name, prefix: "#PWR", value: name, footprint: "", pins: [[0, 0, "1"]]});
  const symbols = [
    two("resistor", "저항", "Resistor", "R", "1k", "Resistor_THT:R_Axial_DIN0207_L6.3mm_D2.5mm_P7.62mm_Horizontal"),
    two("capacitor", "커패시터", "Capacitor", "C", "100nF"), two("polar", "극성 커패시터", "Polar capacitor", "C", "10µF"),
    two("inductor", "인덕터", "Inductor", "L", "10µH"), diode("diode", "다이오드", "Diode", "Diode"),
    diode("led", "LED", "LED", "LED", "LED_THT:LED_D5.0mm"),
    two("switch", "스위치 (SPST)", "Switch (SPST)", "SW", "SW_SPST"),
    two("pushbutton", "누름 버튼 (NO)", "Momentary pushbutton (NO)", "SW", "SW_Push"),
    {key:"test-point",ko:"테스트 포인트",en:"Test point",prefix:"TP",value:"Test point",footprint:"",pins:[[-4,0,"1"]]},
    two("fuse", "퓨즈", "Fuse", "F", "Fuse"),
    ...[2,3,4,6,8,10,12,16].flatMap(n => [header(n),header(n,true)]),
    dip(8), dip(14), dip(16), {...dip(28),footprint:""},
    power("ground", "접지 (GND)", "Ground (GND)", "GND"), power("vcc", "전원 (+5V)", "Power (+5V)", "+5V"),
    power("v33", "전원 (+3.3V)", "Power (+3.3V)", "+3V3"),
    ...custom.basic, ...(profiles?.symbols ?? [])
  ];
  const library = new Map(symbols.map(s => [s.key, s]));
  const definitions = new Map();
  function registerSymbol(raw) {
    const definition=custom.normalize(raw), old=definitions.get(definition.key);
    if(old && JSON.stringify(old)!==JSON.stringify(definition))throw Error("invalid");
    if(!old) {
      definitions.set(definition.key,definition);
      library.set(definition.key,{...definition,...custom.dimensions(definition),category:"custom"});
    }
    return definition;
  }
  function syncSymbols(p) {
    const embedded=[...new Set(p.Parts.map(part=>part.Kind))].flatMap(kind=>definitions.has(kind)?[definitions.get(kind)]:[]);
    if(embedded.length)p.Symbols=embedded;
    else delete p.Symbols;
  }
  const empty = () => ({Version: 1, Parts: [], Wires: [], Labels: [], Junctions: []});
  const rotate = ([x, y], turn) => [[x, y], [-y, x], [-x, -y], [y, -x]][turn];
  const origin = p => [p.X, p.Y];
  const ends = w => [[w.X1, w.Y1], [w.X2, w.Y2]];
  const pinAt = (p, pin) => {const [x,y] = rotate(pin, p.Turn); return [p.X+x, p.Y+y];};
  const equal = (a,b) => a[0] === b[0] && a[1] === b[1];
  const within = (x,a,b) => x >= Math.min(a,b) && x <= Math.max(a,b);
  const onWire = ([x,y],w) => (w.X1 === w.X2 && x === w.X1 && within(y,w.Y1,w.Y2)) ||
    (w.Y1 === w.Y2 && y === w.Y1 && within(x,w.X1,w.X2));
  const netName = s => typeof s === "string" && /^\S{1,60}$/u.test(s) && !/[\u0000-\u001F\u007F-\u009F]/.test(s);
  const refName = s => typeof s === "string" && /^#?[a-z][a-z0-9_]{0,31}$/i.test(s);
  const validText = (s,n) => typeof s === "string" && s.length <= n && !/[\u0000-\u001f\u007f-\u009f]/.test(s);
  const coord=x=>Number.isInteger(x)&&Math.abs(x)<=20000;
  function parse(text) {
    const raw = JSON.parse(text);
    const bad = () => { throw new Error("invalidFile"); };
    if (!raw || raw.Version !== 1 || !["Parts","Wires","Labels","Junctions"].every(k => Array.isArray(raw[k]))) bad();
    const p = empty(), ids = new Set(), refs = new Set(), embedded = new Map();
    if(raw.Symbols!==undefined){
      if(!Array.isArray(raw.Symbols)||raw.Symbols.length>1000)bad();
      for(const entry of raw.Symbols){
        let definition;
        try{definition=custom.normalize(entry);}catch{bad();}
        const old=definitions.get(definition.key);
        if(embedded.has(definition.key)||old&&JSON.stringify(old)!==JSON.stringify(definition))bad();
        embedded.set(definition.key,definition);
      }
    }
    const point = o => o && coord(o.X) && coord(o.Y);
    if (raw.Parts.length > 1000 || raw.Wires.length > 4000 || raw.Labels.length + raw.Junctions.length > 2000) bad();
    for (const part of raw.Parts) {
      if (!point(part) || !(embedded.has(part.Kind)||library.has(part.Kind)&&!definitions.has(part.Kind)) || !refName(part.Ref) || refs.has(part.Ref.toUpperCase()) ||
          typeof part.Id !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(part.Id) || ids.has(part.Id.toLowerCase()) ||
          ![0,1,2,3].includes(part.Turn) || !validText(part.Value,120) || !validText(part.Footprint,160)) bad();
      const {Id, Kind, Ref, Value, Footprint, X, Y, Turn} = part;
      p.Parts.push({Id, Kind, Ref, Value, Footprint, X, Y, Turn});
      ids.add(Id.toLowerCase()); refs.add(Ref.toUpperCase());
    }
    for (const w of raw.Wires) {
      if (!w || ![w.X1,w.Y1,w.X2,w.Y2].every(coord) || (w.X1 === w.X2) === (w.Y1 === w.Y2)) bad();
      const {X1,Y1,X2,Y2} = w;
      p.Wires.push({X1,Y1,X2,Y2});
    }
    for (const m of raw.Labels) {
      if (!point(m) || !netName(m.Name)) bad();
      p.Labels.push({X:m.X,Y:m.Y,Name:m.Name});
    }
    for (const m of raw.Junctions) {
      if (!point(m)) bad();
      p.Junctions.push({X:m.X,Y:m.Y,Name:null});
    }
    if (raw.Frames !== undefined) {
      if (!Array.isArray(raw.Frames) || raw.Frames.length > 100 || raw.Frames.some(f=>!diagrams.validFrame(f,validText))) bad();
      if (raw.Frames.length) p.Frames = raw.Frames.map(({X,Y,W,H,Name,Grid})=>({X,Y,W,H,Name,Grid}));
    }
    if (raw.Board !== undefined) p.Board=pcb.read(raw.Board,p.Parts);
    for(const part of p.Parts)if(embedded.has(part.Kind)&&!definitions.has(part.Kind))registerSymbol(embedded.get(part.Kind));
    syncSymbols(p);
    return p;
  }
  function newPart(p, kind, [X,Y], Turn) {
    const symbol = library.get(kind);
    const refs = new Set(p.Parts.map(o => o.Ref.toUpperCase()));
    let n = 1;
    while (refs.has((symbol.prefix+n).toUpperCase())) n++;
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const h = Array.from(bytes, v => v.toString(16).padStart(2,"0")).join("");
    const id = [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join("-");
    return {Id:id, Kind:kind, Ref:symbol.prefix+n, Value:symbol.value, Footprint:symbol.footprint, X,Y,Turn};
  }
  function route(p,a,b,vertical) {
    const corner = vertical ? [a[0],b[1]] : [b[0],a[1]];
    for (const [from,to] of [[a,corner],[corner,b]]) {
      if (equal(from,to) || p.Wires.some(w => {
        const [u,v] = ends(w);
        return equal(from,u) && equal(to,v) || equal(from,v) && equal(to,u);
      })) continue;
      p.Wires.push({X1:from[0],Y1:from[1],X2:to[0],Y2:to[1]});
    }
  }
  function editWire(doc,index,coordinate,turn=false,before=check(doc)) {
    const wire=doc.Wires[index];
    if(!wire)return {error:"moveObject"};
    const [a,b]=ends(wire), vertical=a[0]===b[0], axis=vertical?0:1;
    if(!turn&&a[axis]===coordinate)return {unchanged:true};
    const originalIsland=before.islandAt.get(String(a)), name=before.wireNames.get(wire);
    const otherWires=doc.Wires.filter((_,i)=>i!==index);
    const endpoints=new Set([...doc.Labels,...doc.Junctions].map(mark=>String(origin(mark))));
    for(const part of doc.Parts)for(const pin of library.get(part.Kind).pins)endpoints.add(String(pinAt(part,pin)));
    const attached=point=>endpoints.has(String(point))||otherWires.some(existing=>onWire(point,existing));
    const anchors=[...before.islandAt.entries()].filter(([,island])=>island===originalIsland)
      .map(([key])=>key.split(",").map(Number))
      .filter(point=>onWire(point,wire)&&(!equal(point,a)&&!equal(point,b)||attached(point)));
    if(turn&&anchors.length)return {error:"rotateConnectedWire"};
    const projectAt=point=>axis===0?[coordinate,point[1]]:[point[0],coordinate];
    const first=turn?a:projectAt(a), last=turn?[a[0]-(b[1]-a[1]),a[1]+b[0]-a[0]]:projectAt(b);
    if(![...first,...last].every(coord))return {error:"wireBounds"};
    const candidate={...doc,Wires:otherWires};
    route(candidate,first,last,false);
    const selected=candidate.Wires.findIndex(w=>{
      const [u,v]=ends(w);
      return equal(u,first)&&equal(v,last)||equal(u,last)&&equal(v,first);
    });
    for(const point of anchors)route(candidate,point,projectAt(point),false);
    if(candidate.Wires.length>4000)return {error:"wiresLimit"};
    const after=check(candidate), moved=after.islandAt.get(String(first));
    for(const [key,island] of before.islandAt){
      if(island===originalIsland||after.islandAt.get(key)!==moved)continue;
      if(!name||before.atNet.get(key)!==name)return {error:"wireMoveConflict"};
    }
    return {wires:candidate.Wires,selected};
  }
  function check(p) {
    const anchors = new Map(), rows = new Map(), cols = new Map(), issues = [], nets = [], dots = [], open = [], assigned = new Map();
    function anchor(at) {
      const key = String(at);
      if (!anchors.has(key)) {
        const a = {at, names: new Set(), terms: [], directions: 0};
        a.parent = a;
        anchors.set(key,a);
        for (const [map,k] of [[cols,at[0]],[rows,at[1]]]) {
          if (!map.has(k)) map.set(k,[]);
          map.get(k).push(a);
        }
      }
      return anchors.get(key);
    }
    function root(a) {
      let r = a;
      while (r.parent !== r) r = r.parent;
      while (a.parent !== r) {const next = a.parent; a.parent = r; a = next;}
      return r;
    }
    const join = (a,b) => {root(b).parent = root(a);};
    for (const w of p.Wires) ends(w).forEach(anchor);
    p.Junctions.forEach(m => anchor(origin(m)));
    p.Labels.forEach(m => anchor(origin(m)).names.add(m.Name));
    for (const part of p.Parts) {
      const s = library.get(part.Kind);
      if (!s.power && !part.Footprint.trim()) issues.push(["missing",part.Ref]);
      for (const pin of s.pins) {
        const a = anchor(pinAt(part,pin));
        if (s.power) a.names.add(s.power);
        else a.terms.push({ref:part.Ref, pin:pin[2], at:a.at, role:pin[4], optional:s.module});
      }
    }
    for (const w of p.Wires) {
      const start = anchor(ends(w)[0]), vertical = w.X1 === w.X2;
      for (const a of (vertical ? cols.get(w.X1) : rows.get(w.Y1))) {
        if (!onWire(a.at,w)) continue;
        join(start,a);
        if (vertical) {
          if (a.at[1] > Math.min(w.Y1,w.Y2)) a.directions |= 1;
          if (a.at[1] < Math.max(w.Y1,w.Y2)) a.directions |= 2;
        } else {
          if (a.at[0] > Math.min(w.X1,w.X2)) a.directions |= 4;
          if (a.at[0] < Math.max(w.X1,w.X2)) a.directions |= 8;
        }
      }
    }
    const physicalGroups=new Map(), islandAt=new Map();
    for(const [key,a] of anchors){
      const r=root(a);
      if(!physicalGroups.has(r))physicalGroups.set(r,physicalGroups.size);
      islandAt.set(key,physicalGroups.get(r));
    }
    const names = new Map(), groups = new Map();
    for (const a of anchors.values()) {
      if ([7,11,13,14,15].includes(a.directions)) dots.push(a.at);
      for (const n of a.names) {if (names.has(n)) join(a,names.get(n)); else names.set(n,a);}
    }
    const reserved = new Set(names.keys());
    for (const a of anchors.values()) {
      const r = root(a);
      if (!groups.has(r)) groups.set(r,{names:new Set(),terms:[]});
      const g = groups.get(r);
      a.names.forEach(n => g.names.add(n));
      g.terms.push(...a.terms);
    }
    for (const g of groups.values()) {
      const named = Array.from(g.names).sort();
      g.displayName = named[0]??"";
      if (named.length > 1) issues.push(["conflict",named.join(" / ")]);
      const is5v = g.names.has("+5V") || g.terms.some(term=>term.role==="rail5");
      const is3v = g.names.has("+3V3") || g.terms.some(term=>term.role==="rail3");
      if (is5v && is3v) issues.push(["mixedRails",named[0] ?? g.terms[0]?.ref ?? ""]);
      if (is5v) g.terms.filter(term=>term.role==="logic3v3").forEach(term=>issues.push(["fiveAtGpio",term.ref,term.pin]));
      if (g.terms.length === 1 && !g.terms[0].optional) {
        const [term] = g.terms;
        issues.push(["unconnected",term.ref,term.pin]); open.push(term.at);
      }
      if (g.terms.length < 2) continue;
      g.terms.sort((a,b) => a.ref.localeCompare(b.ref) || a.pin.localeCompare(b.pin));
      const [first] = g.terms, stem = "Net-(" + first.ref + "-Pad" + first.pin + ")";
      let name = named[0] ?? stem;
      if (!named.length) {for (let n = 2; reserved.has(name); n++) name = stem + "_" + n; reserved.add(name);}
      g.displayName=name;
      nets.push({name,terms:g.terms,conflict:named.length>1});
      g.terms.forEach(a => assigned.set(a.ref + "." + a.pin,name));
    }
    const atNet=new Map();
    for(const [key,a] of anchors) {
      const name=groups.get(root(a)).displayName;
      if(name)atNet.set(key,name);
    }
    const wireNames=new Map(p.Wires.map(w=>[w,atNet.get(String(ends(w)[0]))]));
    const dotKeys=new Set(dots.map(String)), bridges=new Map();
    const horizontal=p.Wires.filter(w=>w.Y1===w.Y2),vertical=p.Wires.filter(w=>w.X1===w.X2);
    if(horizontal.length*vertical.length<=350000) {
      for(const w of horizontal)for(const v of vertical) {
        const x=v.X1,y=w.Y1;
        if(x>Math.min(w.X1,w.X2)&&x<Math.max(w.X1,w.X2)&&y>Math.min(v.Y1,v.Y2)&&y<Math.max(v.Y1,v.Y2)&&!dotKeys.has(x+","+y)){
          if(!bridges.has(w))bridges.set(w,[]);
          bridges.get(w).push(x);
        }
      }
    }
    return {issues, nets, dots, open, assigned, atNet, wireNames, bridges, islandAt};
  }
  function real(p) {return p.Parts.filter(o => !library.get(o.Kind).power).sort((a,b) => a.Ref.localeCompare(b.Ref));}
  function netlist(p,report,source) {
    const q = s => JSON.stringify(s);
    const components = real(p).map(o => "    (comp (ref " + q(o.Ref) + ") (value " + q(o.Value) +
      ") (footprint " + q(o.Footprint) + ") (sheetpath (names \"/\") (tstamps \"/\")) (tstamps " + q(o.Id) + "))");
    const nets = report.nets.map(({name,terms},i) => "    (net (code " + (i+1) + ") (name " + q(name) + ")\n" +
      terms.map(a => "      (node (ref " + q(a.ref) + ") (pin " + q(a.pin) + "))").join("\n") + "\n    )");
    return "(export (version \"E\")\n  (design (source " + q(source) + ") (tool \"Circuit Desk\"))\n  (components\n" +
      components.join("\n") + "\n  )\n  (nets\n" + nets.join("\n") + "\n  )\n)\n";
  }
  function bom(p) {
    const cell = s => '"' + (/^\s*[=+@-]/u.test(s) ? "'" : "") + s.replaceAll('"','""') + '"';
    return "\uFEFFReference,Value,Footprint\r\n" + real(p).map(o => [o.Ref,o.Value,o.Footprint].map(cell).join(",") + "\r\n").join("");
  }
  function example() {
    const p = empty();
    for (const [kind,at,turn] of [["header2",[-16,0],0],["resistor",[-3,-6],0],["led",[9,0],1],
      ["vcc",[-10,-9],0],["ground",[-10,8],0]]) p.Parts.push(newPart(p,kind,at,turn));
    p.Parts[0].Value = "5V IN"; p.Parts[1].Value = "330 Ω";
    for (const [a,b] of [[[-12,-1],[-10,-6]],[[-10,-6],[-7,-6]],[[-10,-6],[-10,-9]],
      [[1,-6],[9,-4]],[[9,4],[9,6]],[[9,6],[-10,6]],[[-12,1],[-10,8]]]) route(p,a,b,false);
    p.Labels.push({X:4,Y:-6,Name:"LED_A"});
    return p;
  }
  return {symbols,library,definitions,registerSymbol,syncSymbols,empty,parse,newPart,example,check,real,netlist,bom,rotate,origin,ends,pinAt,equal,onWire,netName,refName,validText,route,editWire};
})();
if (typeof module === "object") module.exports = Circuit;
