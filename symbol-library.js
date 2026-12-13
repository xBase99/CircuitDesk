"use strict";
const SymbolLibrary = (() => {
  const format = "CircuitDeskSymbolLibrary", maxBytes = 8_000_000;
  const text = (s,max) => typeof s === "string" && s.length <= max && !/[\u0000-\u001f\u007f-\u009f]/u.test(s);
  const coord = n => Number.isFinite(n) && Math.abs(n) <= 400;
  const key = () => "custom-"+Array.from(crypto.getRandomValues(new Uint8Array(16)), n=>n.toString(16).padStart(2,"0")).join("");
  const box = (x1,y1,x2,y2) => ["rect",x1,y1,x2,y2];
  const shapes = {rect:4,circle:3,arc:6};
  function normalize(raw) {
    const {key,ko,en,prefix,value,footprint,pins,graphics} = raw ?? {};
    if (!/^custom-[0-9a-f]{32}$/.test(key) || !text(ko,120) || !ko.trim() || !text(en,120) || !en.trim() ||
        typeof prefix !== "string" || !/^[a-z][a-z0-9_]{0,15}$/i.test(prefix) ||
        !text(value,120) || !text(footprint,160) || !Array.isArray(pins) || pins.length<1 || pins.length>256 ||
        !Array.isArray(graphics) || graphics.length>300) throw Error("invalid");
    const seen=new Set();
    const checkedPins=pins.map(pin=>{
      if (!Array.isArray(pin) || pin.length!==7) throw Error("invalid");
      const [x,y,num,name,,ex,ey]=pin;
      if (![x,y].every(n=>coord(n)&&Number.isInteger(n)) || ![ex,ey].every(coord) ||
          !text(num,32) || !/^\S+$/u.test(num) || seen.has(num) || !text(name,120)) throw Error("invalid");
      seen.add(num); return [x||0,y||0,num,name,"",ex||0,ey||0];
    });
    const checkedGraphics=graphics.map(g=>{
      if (!Array.isArray(g)) throw Error("invalid");
      const [kind,...data]=g;
      const count=data.length;
      if (!(kind==="line" ? count>=4 && count<=512 && count%2===0 : Object.hasOwn(shapes,kind)&&count===shapes[kind]) ||
          !data.every(coord) || kind==="circle"&&data[2]<=0) throw Error("invalid");
      return [kind,...data.map(n=>n||0)];
    });
    return {key,ko:ko.trim(),en:en.trim(),prefix,value,footprint,pins:checkedPins,graphics:checkedGraphics};
  }
  function dimensions(s) {
    let halfWidth=2,height=2;
    const include=(x,y)=>{halfWidth=Math.max(halfWidth,Math.abs(x));height=Math.max(height,Math.abs(y));};
    if(!s.graphics.length)for(const [x,y,,,,ex,ey] of s.pins){include(x,y);include(ex,ey);}
    for(const [type,...points] of s.graphics){
      if(type==="circle"){include(Math.abs(points[0])+points[2],Math.abs(points[1])+points[2]);continue;}
      for(let i=0;i<points.length;i+=2)include(points[i],points[i+1]);
    }
    return {halfWidth,height};
  }
  function unpack(raw) {
    if (raw?.format!==format || raw.version!==1 || !Array.isArray(raw.symbols) || raw.symbols.length>1000) throw Error("invalid");
    return raw.symbols.map(normalize);
  }
  const pack = symbols => ({format,version:1,symbols});
  function sexpr(input) {
    const scan=/"(?:[^"\\]|\\[\s\S])*"|[()]|[^\s()"]+/gy;
    const space=/\s*/gy, root=[], stack=[root];
    let i=0;
    while(i<input.length){
      space.lastIndex=i;space.exec(input);i=space.lastIndex;
      if(i===input.length)break;
      scan.lastIndex=i;
      const match=scan.exec(input); if(!match) throw Error("invalid");
      i=scan.lastIndex;
      const token=match[0], block=stack.at(-1);
      if(token==="("){if(stack.length>48)throw Error("invalid");const row=[];block.push(row);stack.push(row);}
      else if(token===")"){if(stack.length===1)throw Error("invalid");stack.pop();}
      else block.push(token[0]==='"' ? token.slice(1,-1).replace(/\\(["\\])/g,"$1").replace(/\\[nr]/g," ") : token);
    }
    if(stack.length!==1||root.length!==1||root[0][0]!=="kicad_symbol_lib") throw Error("invalid");
    return root[0];
  }
  const nodes = (node, tag) => node.filter(e=>Array.isArray(e)&&e[0]===tag);
  const find = (node, tag) => nodes(node,tag)[0];
  const convert = (n, sign=1) => Math.round(Number(n)*sign/1.27*100)/100;
  const xy = row => [convert(row?.[1]),convert(row?.[2],-1)];
  function graphic(row) {
    switch(row[0]){
      case "polyline": return ["line",...nodes(find(row,"pts")??[],"xy").flatMap(xy)];
      case "rectangle": return ["rect",...xy(find(row,"start")),...xy(find(row,"end"))];
      case "circle": return ["circle",...xy(find(row,"center")),convert(find(row,"radius")?.[1])];
      case "arc": return ["arc",...xy(find(row,"start")),...xy(find(row,"mid")),...xy(find(row,"end"))];
      default: return null;
    }
  }
  function importKiCad(input) {
    const defs=new Map(nodes(sexpr(input),"symbol").filter(row=>typeof row[1]==="string"&&row[1]).map(row=>[row[1],row]));
    const items=[]; let skipped=0;
    for(const [fullName,definition] of defs){
      const ancestry=[definition];
      const seen=new Set([fullName]);
      let base=definition;
      while(find(base,"extends")){
        const parent=find(base,"extends")[1];
        if(seen.has(parent)||!defs.has(parent)){base=null;break;}
        seen.add(parent);base=defs.get(parent);ancestry.push(base);
      }
      if(!base){skipped++;continue;}
      const property = name => ancestry.flatMap(row=>nodes(row,"property")).find(row=>row[1]===name)?.[2];
      const groups=nodes(base,"symbol").map(row=>({row, id:/_(\d+)_(\d+)$/.exec(typeof row[1]==="string"?row[1]:"")}))
        .filter(({id})=>id&&Number(id[2])<=1);
      const units=[...new Set(groups.map(({id})=>Number(id[1])).filter(Boolean))];
      for(const unit of units.length?units:[0]){
        const rows=[base,...groups.filter(({id})=>Number(id[1])===0||Number(id[1])===unit).map(({row})=>row)];
        const name=fullName.split(":").at(-1)+(units.length>1?" · "+String.fromCharCode(64+unit):"");
        try{
          const pins=new Map();
          for(const pin of rows.flatMap(row=>nodes(row,"pin"))){
            const at=find(pin,"at"), [x,y]=xy(at), a=Number(at?.[3]??0)*Math.PI/180;
            const length=convert(find(pin,"length")?.[1]), num=find(pin,"number")?.[1], label=find(pin,"name")?.[1];
            const contact=[Math.round(x),Math.round(y),num,label==="~"?"":label,"",
              Math.round((x+Math.cos(a)*length)*100)/100,Math.round((y-Math.sin(a)*length)*100)/100];
            const earlier=pins.get(num);
            if(earlier && (earlier[0]!==contact[0] || earlier[1]!==contact[1])) throw Error("invalid");
            pins.set(num,contact);
          }
          const graphics=rows.flatMap(row=>row.filter(Array.isArray).map(graphic).filter(Boolean));
          items.push(normalize({key:key(),ko:name,en:name,prefix:property("Reference")?.replace(/^#/,"")||"U",
            value:property("Value")||name,footprint:property("Footprint")||"",pins:[...pins.values()],graphics}));
        }catch{skipped++;}
      }
    }
    if(items.length>1000)throw Error("limit");
    return {items,skipped};
  }
  const basic = [
    ["npn","NPN 트랜지스터","NPN transistor","Q",["B","C","E"],"npn"],
    ["pnp","PNP 트랜지스터","PNP transistor","Q",["B","C","E"],"pnp"],
    ["nmos","N채널 MOSFET","N-channel MOSFET","Q",["G","D","S"],"nmos"],
    ["pmos","P채널 MOSFET","P-channel MOSFET","Q",["G","D","S"],"pmos"],
    ["njfet","N채널 JFET","N-channel JFET","Q",["G","D","S"],"njfet"],
    ["pjfet","P채널 JFET","P-channel JFET","Q",["G","D","S"],"pjfet"],
    ["pot","가변 저항","Potentiometer","RV",["1","2","W"],"pot"],
    ["spdt","전환 스위치 (SPDT)","Switch (SPDT)","SW",["COM","NC","NO"],"spdt"],
    ["opamp","연산 증폭기","Operational amplifier","U",["−","+","OUT","V+","V−"],"opamp"]
  ].map(([key,ko,en,prefix,names,art])=>{
    const coords=art==="opamp"?[[-5,-2],[-5,2],[5,0],[0,-5],[0,5]]:
      art==="pot"?[[-5,0],[5,0],[0,4]]:art==="spdt"?[[-5,0],[5,-2],[5,2]]:[[-5,0],[2,-5],[2,5]];
    const inner=art==="opamp"?[[-2.6,-2],[-2.6,2],[3,0],[0,-1.55],[0,1.55]]:
      art==="pot"?[[-2,0],[2,0],[0,1.85]]:art==="spdt"?[[-2,0],[2.1,-2],[2.1,2]]:[[-1,0],[2,-2.1],[2,2.1]];
    const line=(...points)=>["line",...points];
    let graphics;
    if(art==="opamp") graphics=[line(-2.6,-3,-2.6,3,3,0,-2.6,-3),line(-2,-2,-1.15,-2),
      line(-2,2,-1.15,2),line(-1.575,1.58,-1.575,2.42)];
    else if(art==="pot") graphics=[box(-2,-.68,2,.68),line(0,1.85,0,.8),line(-.45,1.25,0,.8,.45,1.25)];
    else if(art==="spdt") graphics=[["circle",-1.8,0,.2],["circle",1.9,-2,.2],["circle",1.9,2,.2],line(-1.6,0,1.55,-1.8)];
    else if(art.endsWith("pn")||art==="pnp") {
      graphics=[line(-1,-1.8,-1,1.8),line(-1,-.78,2,-2.1),line(-1,.78,2,2.1),
        art==="npn"?line(.65,2.07,1.62,1.93,1.06,1.15):line(.52,.83,-.44,1.03,.08,1.77)];
    } else {
      const jfet=art.endsWith("jfet"), n=art.startsWith("n");
      graphics=[line(2,-2.1,0,-2.1),line(2,2.1,0,2.1)];
      if(jfet)graphics.push(line(-1,0,0,0),line(0,-2.1,0,2.1),n?line(-.66,-.38,0,0,-.66,.38):line(-.34,-.38,-1,0,-.34,.38));
      else graphics.push(line(-1,-1.73,-1,1.73),line(0,-2.1,0,-1.38),line(0,-.64,0,.64),line(0,1.38,0,2.1),
        line(0,0,2,0,2,2.1),n?line(.7,-.48,0,0,.7,.48):line(.7,-.48,1.4,0,.7,.48));
    }
    return {key,ko,en,prefix,value:en,footprint:"",category:"basic",halfWidth:3,height:3,graphics,
      pins:coords.map(([x,y],i)=>[x,y,String(i+1),names[i],"",...inner[i]])};
  });
  return {maxBytes,key,box,normalize,dimensions,pack,unpack,importKiCad,basic};
})();
if(typeof module==="object") module.exports=SymbolLibrary;
