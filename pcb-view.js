"use strict";
const PCBView = (() => {
  const accent="#ffe28e", traceColors=["#bd9852","#d4b269","#8cd1a4","#e7bf73","#8fbcbc","#cf9e64"];
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const tau=Math.PI*2, laminate=-1.4, topTilt=Math.PI/2-.006;
  const cameraTilt=n=>clamp(n,-topTilt,topTilt);

  function attach({words,getProject,getReport,setBoard,demo,saveImage}) {
    const $=id=>document.getElementById(id);
    const dialog=$("pcb-dialog"), canvas=$("pcb-canvas"), ctx=canvas.getContext("2d");
    const camera={angle:-.36,tilt:.54,zoom:1};
    const neutral={angle:-.36,tilt:.54,zoom:1};
    let layout=null, selected="", net="", layer="both", play=false, spin=false, move=false, wiringOnly=false;
    let pointer=null, animation=0, notice="";
    let width=0,height=0,dpr=1, projection=null, hits=[];
    const label=(key,...values)=>words(key,...values);
    const boardPart=()=>layout?.parts.find(p=>p.Id===selected);

    function open() {
      if(dialog.open)return;
      dialog.showModal();
      rebuild(true);
    }
    function rebuild(reset=false) {
      if(!dialog.open)return;
      layout=PCB.build(getProject(),getReport(),Circuit);
      if(!layout.routes.length)play=false;
      if(reset){Object.assign(camera,neutral);notice="";setLayer("both");}
      if(!layout.parts.some(p=>p.Id===selected))selected=layout.parts[0]?.Id??"";
      if(!layout.nets.includes(net))net="";
      describe(true);measure();draw(performance.now());
    }
    function describe(refreshOptions) {
      if(!layout)return;
      $("pcb-count").textContent=label("pcbCount",layout.parts.length,layout.routes.length,layout.missing.length);
      if(refreshOptions){
        $("pcb-net").replaceChildren(new Option(label("pcbAllNets"),""),...layout.nets.map(n=>new Option(n,n)));
        $("pcb-net").value=net;
        $("pcb-part").replaceChildren(...layout.parts.map(p=>new Option(p.Ref+(p.Value?" · "+p.Value:""),p.Id)));
        $("pcb-part").value=selected;
      }
      $("pcb-flow").disabled=!layout.routes.length;
      $("pcb-net").disabled=!layout.nets.length;
      $("pcb-png").disabled=!layout.parts.length;
      const p=boardPart();
      for(const id of ["part","x","y","move","rotate","apply"])$("pcb-"+id).disabled=!p||wiringOnly;
      $("pcb-wiring-only").setAttribute("aria-pressed",wiringOnly);
      $("pcb-x").value=p?.X??"";$("pcb-y").value=p?.Y??"";
      $("pcb-flow").setAttribute("aria-pressed",play);
      $("pcb-spin").setAttribute("aria-pressed",spin);
      $("pcb-move").setAttribute("aria-pressed",move);
      canvas.style.cursor=move?"move":"grab";
      const notes=[];
      if(layout.omitted)notes.push(label("pcbOmitted",layout.omitted));
      if(layout.overlaps)notes.push(label("pcbOverlap",layout.overlaps));
      if(layout.missing.length)notes.push(label("pcbIncomplete",layout.missing.length));
      if(notice)notes.push(label(notice));
      $("pcb-status").textContent=notes.join(" ");
    }
    function measure() {
      if(!dialog.open)return;
      const rect=canvas.getBoundingClientRect();
      width=rect.width;height=rect.height;
      dpr=Math.min(2,devicePixelRatio||1);
      const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    }
    function cameraPlane() {
      const diagonal=Math.hypot(layout.width,layout.height), scale=Math.min(width/(diagonal*1.04),height/(diagonal*.86))*camera.zoom;
      const cos=Math.cos(camera.angle), sin=Math.sin(camera.angle), ct=Math.cos(camera.tilt),st=Math.sin(camera.tilt);
      const distance=diagonal*2.7, cx=width/2, cy=height*.48;
      return {
        project([x,y,z=0]) {
          const a=x-layout.width/2,b=y-layout.height/2,u=cos*a-sin*b,v=sin*a+cos*b;
          const depth=ct*v+st*z, factor=distance/(distance-depth);
          return {x:cx+scale*factor*u,y:cy+scale*factor*(st*v-ct*z),depth};
        },
        ground(x,y) {
          const sy=(y-cy)/scale,sx=(x-cx)/scale;
          const v=sy/(st+sy*ct/distance),u=sx*(1-v*ct/distance);
          return [cos*u+sin*v+layout.width/2,-sin*u+cos*v+layout.height/2];
        },
        scale
      };
    }

    function polygon(points,fill,outline=null,lineWidth=1) {
      if(!points.length)return;
      ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
      for(const p of points.slice(1))ctx.lineTo(p.x,p.y);
      ctx.closePath();
      if(fill){ctx.fillStyle=fill;ctx.fill();}
      if(outline){ctx.strokeStyle=outline;ctx.lineWidth=lineWidth;ctx.stroke();}
    }
    function stroke(points,color,lineWidth,dashes=[]) {
      if(points.length<2)return;
      ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
      for(const p of points.slice(1))ctx.lineTo(p.x,p.y);
      ctx.setLineDash(dashes);ctx.lineWidth=lineWidth;ctx.strokeStyle=color;ctx.stroke();ctx.setLineDash([]);
    }
    const quad=(x,y,w,h,z)=>[[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]];
    function circle(x,y,r,z,n=24) {
      return Array.from({length:n},(_,i)=>[x+r*Math.cos(tau*i/n),y+r*Math.sin(tau*i/n),z]);
    }
    function faces(out,bottom,top,colors,topColor) {
      for(let i=0;i<bottom.length;i++){
        const j=(i+1)%bottom.length;
        out.push({verts:[bottom[i],bottom[j],top[j],top[i]],fill:colors[i%colors.length]});
      }
      out.push({verts:top,fill:topColor});
    }
    function meshes(list,project) {
      const projected=list.map(({verts,fill})=>{
        const pts=verts.map(project);
        return {pts,fill,z:pts.reduce((a,b)=>a+b.depth,0)/pts.length};
      }).sort((a,b)=>a.z-b.z);
      for(const f of projected)polygon(f.pts,f.fill);
    }
    function silkscreen(text,point,font,color) {
      ctx.font=font;ctx.lineWidth=2.8;ctx.strokeStyle="#10262daf";
      ctx.strokeText(text,point.x,point.y);ctx.fillStyle=color;ctx.fillText(text,point.x,point.y);
    }
    function draw(now) {
      if(!dialog.open||!layout||width<1||height<1)return;
      const {project,scale}=projection=cameraPlane(), {parts,pads,routes,missing,cornerHoles}=layout;
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.lineCap="round";ctx.lineJoin="round";
      const grad=ctx.createLinearGradient(0,0,width,height);
      grad.addColorStop(0,"#2b4352");grad.addColorStop(.53,"#172a36");grad.addColorStop(1,"#0b131d");
      ctx.fillStyle=grad;ctx.fillRect(0,0,width,height);
      const bottom=camera.tilt<0, side=bottom?1:0, z=bottom?laminate:0, facing=bottom?-1:1;
      $("pcb-top").setAttribute("aria-pressed",!bottom);
      $("pcb-bottom").setAttribute("aria-pressed",bottom);
      const surface=quad(0,0,layout.width,layout.height,z);
      const shade=surface.map(([x,y])=>project([x,y,z-facing*2.6])).map(p=>({x:p.x+7,y:p.y+12}));
      ctx.save();ctx.shadowColor="#02090d";ctx.shadowBlur=24;polygon(shade,"#071218");ctx.restore();
      const board=[];
      faces(board,quad(0,0,layout.width,layout.height,laminate),quad(0,0,layout.width,layout.height,0),
        ["#527468","#173e34","#345f4c","#274b3b"],"#164f3d");
      meshes(board.slice(0,-1),project);
      polygon(surface.map(project),bottom?"#244b49":"#155a46","#5b997b",1);
      polygon(quad(.8,.8,layout.width-1.6,layout.height-1.6,z+facing*.01).map(project),null,"#77bda05c",.85);
      for(const [x,y] of cornerHoles) {
        polygon(circle(x,y,1.7,z+facing*.04).map(project),"#d0ab63");
        polygon(circle(x,y,1.0,z+facing*.06).map(project),"#10212a","#725833",.8);
      }
      const colorFor=n=>traceColors[layout.nets.indexOf(n)%traceColors.length]||traceColors[0];
      const pathZ=i=>z+facing*(i===side?.052:.019);
      for(const route of routes) {
        if(pointer?.part)break;
        const active=!net||net===route.net, color=active?colorFor(route.net):"#517766";
        for(let i=1;i<route.path.length;i++) {
          const a=route.path[i-1],b=route.path[i],same=a[2]===b[2];
          if(!same) {
            if(layer==="both"||+layer===side){
              polygon(circle(a[0],a[1],.46,z+facing*.09,10).map(project),active?"#ddb572":"#77958b");
              polygon(circle(a[0],a[1],.18,z+facing*.11,8).map(project),"#263938");
            }
            continue;
          }
          if(layer!=="both"&&+layer!==a[2])continue;
          const pp=[a,b].map(p=>project([p[0],p[1],pathZ(p[2])]));
          const remote=a[2]!==side, base=remote?(active?"#92abac":"#577069"):color;
          stroke(pp,base,clamp(scale*.22,1.0,2.9),remote?[4,3]:[]);
          if(play&&active) {
            const [u,v]=pp, len=Math.hypot(v.x-u.x,v.y-u.y);
            const period=24, offset=(now/32+i*5)%period;
            for(let t=offset-period;t<len;t+=period) {
              const s0=clamp(t/len,0,1),s1=clamp((t+8)/len,0,1);
              if(s1<=s0)continue;
              const at=f=>({x:u.x+(v.x-u.x)*f,y:u.y+(v.y-u.y)*f});
              ctx.save();ctx.shadowColor=accent;ctx.shadowBlur=8;
              stroke([at(s0),at(s1)],accent,clamp(scale*.48,1.8,4.3));ctx.restore();
            }
          }
        }
      }
      if(!pointer?.part)for(const {net:n,start,end} of missing) if(!net||net===n)
        stroke([[start.x,start.y,z+facing*.11],[end.x,end.y,z+facing*.11]].map(project),"#ffaf73",1.2,[5,5]);
      for(const pad of pads) {
        const dragging=pointer?.part?.Id===pad.part,dx=dragging?pointer.x-pointer.part.X:0,dy=dragging?pointer.y-pointer.part.Y:0;
        polygon(circle(pad.x+dx,pad.y+dy,.53,z+facing*.11,12).map(project),pad.owner>0?"#d9b66c":"#a98e60");
        polygon(circle(pad.x+dx,pad.y+dy,.18,z+facing*.14,8).map(project),"#263938");
      }
      const components=[], devkits=[], headerMarks=[];
      hits=[];
      if(bottom||wiringOnly)return;
      for(const p of parts) {
        const dragging=pointer?.part?.Id===p.Id;
        const X=dragging?pointer.x:p.X,Y=dragging?pointer.y:p.Y;
        const m=p.model, toWorld=([x,y,z])=>{const [a,b]=Circuit.rotate([x,y],p.Turn);return [X+a,Y+b,z];};
        let targetFaces=components;
        const box=(x,y,w,d,z,h,fill,sides)=>{
          const at=level=>quad(x,y,w,d,level).map(toWorld);
          faces(targetFaces,at(z),at(h),sides,fill);
        };
        const cyl=(r,z,h,fill,sides)=>{
          const at=level=>circle(0,0,r,level,20).map(toWorld);
          faces(components,at(z),at(h),sides,fill);
        };
        if(p.Id===selected)polygon(quad(-m.w/2-.65,-m.d/2-.65,m.w+1.3,m.d+1.3,.16).map(toWorld).map(project),null,"#b3ffcb",1.3);
        if(m.outline==="devkitc"){
          const t=-m.d/2, end=m.d/2;
          const material={
            pcb:["#30423f","#1a3430","#203e36","#132e29"],
            metal:["#637276","#829093","#78878a","#424f55"],
            dark:["#17272d","#243740","#1c2c34","#13242b"],
            pin:["#a57c3c","#b99856"]
          };
          const bare=[], mounted=[], surfaceDetails=[];
          devkits.push([bare,mounted,surfaceDetails]);
          // Draw the long daughterboard before its raised hardware to avoid depth-sorting it over the module.
          targetFaces=bare;
          box(-m.w/2,t,m.w,m.d,3.1,4.7,"#273c39",material.pcb);
          targetFaces=mounted;
          box(-9,t-m.overhang,18,25.5,4.7,5.7,"#2d4540",material.pcb);
          for(const x of [-11,11]){
            box(x-1.08,m.pins[0].y-1.24,2.16,m.pins[21].y-m.pins[0].y+2.48,4.7,7,"#233039",material.dark);
          }
          targetFaces=surfaceDetails;
          box(-8.5,t+.55,17,17.8,5.7,7.3,"#b9c3c4",material.metal);
          const antenna=t-4.9;
          box(-7.8,antenna-.7,15.6,4.65,5.70,5.72,"#24443d",material.pcb);
          for(let row=0;row<3;row++){
            const edge=antenna+row*1.25;
            box(-6.4,edge,12.8,.29,5.72,5.76,"#bf9850",material.pin);
            if(row<2)box(row%2?-6.4:6.1,edge,.29,1.5,5.72,5.76,"#bf9850",material.pin);
          }
          for(const q of m.pins){
            const first=q.number.endsWith(".1");
            box(q.x-.32,q.y-.32,.64,.64,0,7.75,first?"#fff0ad":"#d6b16b",material.pin);
          }
          for(const x of [-6.5,6.5]){
            box(x-4, end-7.55,8,8.1,4.7,8.5,"#c5ced0",material.metal);
            box(x-3.15,end+.48,6.3,.13,5.12,7.56,"#23363c",material.dark);
            box(x-2.6,end+.63,5.2,.10,5.88,6.2,"#8a9497",material.metal);
            box(x-2.25,end-13,4.5,3.2,4.7,5.75,"#778287",material.metal);
            box(x-1,end-12.45,2,2.1,5.75,6.15,"#202e34",material.dark);
          }
          for(const [x,y,w,h] of [[-3.3,3,6.6,5.6],[3.4,11,4,3],[-7.3,11.7,3.4,2.6]])
            box(x,y,w,h,4.7,5.7,"#34424a",material.dark);
          box(.7,16,1.65,1.6,4.7,5.55,"#e6eee0",material.dark);
          for(const q of [m.pins[0],m.pins[22]]){
            const dx=q.x<0?2:-2;
            headerMarks.push({point:project(toWorld([q.x+dx,q.y+.25,6.0])),text:q.number});
          }
        } else if(m.outline==="led"||m.outline==="can") {
          const led=m.outline==="led";
          cyl(m.w/2+.16,.13,.36,led?"#a1423d":"#787c7b",["#3d4545","#6c7372"]);
          cyl(m.w/2,.36,m.h,led?"#f26758":"#b8c6cc",led?["#982e36","#8a2830","#ac3a3b","#dd5549"]:["#607478","#405054","#546366","#8d9ba0"]);
          if(led)box(m.cathodeX,-.58,.33,1.16,m.h+.01,m.h+.022,"#fce0cc",["#fce0cc"]);
          else box(-.12,-m.d*.27,.24,m.d*.54,m.h+.01,m.h+.016,"#829498",["#829498"]);
        } else if(m.outline==="header"){
          box(-m.w/2,-m.d/2,m.w,m.d,.15,m.h,"#e7e8db",["#aaa99a","#a5a692","#b9bcb0","#c7c9bc"]);
          for(const q of m.pins) {
            box(-.53,q.y-.44,1.06,.88,m.h,m.h+.08,"#3d433a",["#8b8e7e"]);
            box(-.20,q.y-.18,.40,.36,m.h+.07,m.h+.65,"#e2c781",["#a38443","#bb9948"]);
          }
        } else {
          const skins={
            axial:["#dbbf86",["#a48757","#887147","#c1a472"]], ic:["#37464f",["#1e2a33","#202931","#2a3840"]],
            cap:["#cb9e72",["#956d44","#ac8157","#be9166"]], inductor:["#626a70",["#43494e","#37434a"]],
            switch:["#d4d9d7",["#6a7a86","#a0acac"]],flat:["#46555e",["#253640","#313f43"]]
          };
          const [color,sides]=skins[m.outline];
          for(const q of m.pins) {
            const edge=Math.sign(q.x)*m.w*.46, x=Math.min(edge,q.x);
            if(Math.abs(edge-q.x)>.15)box(x,q.y-.23,Math.abs(edge-q.x),.46,.18,.38,"#dab96d",["#805f33","#a98751"]);
          }
          box(-m.w/2,-m.d/2,m.w,m.d,.35,m.h,color,sides);
          if(m.outline==="axial")for(const [x,color] of [[-1.6,"#bc5a35"],[-.85,"#835239"],[-.12,"#433c30"],[1.55,"#ba8856"]])
            box(x,-m.d/2,.34,m.d,m.h,m.h+.025,color,[color]);
          if(m.outline==="ic")box(-m.w/2+.6,-m.d/2+.5,1.0,.68,m.h,m.h+.025,"#71858b",["#71858b"]);
          if(m.outline==="switch")box(-.75,-.68,1.5,1.36,m.h,m.h+.75,"#667b84",["#455861"]);
        }
        const b=quad(-m.w/2,-m.d/2,m.w,m.d,m.h).map(toWorld).map(project);
        hits.push({p,projected:b,depth:b.reduce((a,o)=>a+o.depth,0)/b.length,anchor:project([X,Y,m.h+.72])});
      }
      meshes(components,project);
      for(const group of devkits)for(const tier of group)meshes(tier,project);
      ctx.textAlign="center";ctx.textBaseline="bottom";
      for(const entry of hits){
        if(scale<2.2&&entry.p.Id!==selected)continue;
        silkscreen(entry.p.Ref,entry.anchor,`600 ${clamp(scale*1.05,8,13)}px Segoe UI, sans-serif`,entry.p.Id===selected?"#d2ffdf":"#e5efe3");
      }
      if(scale>=2.2)for(const mark of headerMarks)
        silkscreen(mark.text,mark.point,"600 9px Segoe UI, sans-serif","#ffe5a2");
      if(!parts.length)silkscreen(label("pcbEmpty"),{x:width/2,y:height*.40},"600 15px Segoe UI, sans-serif","#d7f1e9");
    }

    let lastFrame=0;
    const loop=now=>{
      animation=0;
      if(!dialog.open)return;
      if(now-lastFrame>=28){
        if(spin)camera.angle=(camera.angle+Math.min(now-lastFrame,50)*.00055)%tau;
        draw(now);lastFrame=now;
      }
      if(play||spin)animation=requestAnimationFrame(loop);
    };
    function redraw() {if(play||spin){if(!animation)animation=requestAnimationFrame(loop);}else draw(performance.now());}
    function zoom(f) {camera.zoom=clamp(camera.zoom*f,.55,3.4);redraw();}
    function select(id){selected=id;notice="";describe(false);$("pcb-part").value=id;redraw();}
    function commit(p,x,y,turn) {
      if(!p||!PCB.bounded(x)||!PCB.bounded(y)){notice="pcbBadPosition";describe(false);return;}
      const placement=PCB.save(layout);
      const next=placement.Placement.find(item=>item.Id===p.Id);
      next.X=x;next.Y=y;next.Turn=turn;
      notice="";setBoard(placement);
    }
    function hit(x,y) {
      const inside=pts=>{
        let state=false;
        for(let i=0,j=pts.length-1;i<pts.length;j=i++){
          const a=pts[i],b=pts[j];
          if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)state=!state;
        }
        return state;
      };
      return hits.filter(o=>inside(o.projected)).sort((a,b)=>b.depth-a.depth)[0]?.p;
    }
    const point=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
    canvas.addEventListener("pointerdown",e=>{
      if(e.button!==0||!projection||pointer)return;
      canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});
      const [x,y]=point(e), p=hit(x,y);
      if(p)select(p.Id);
      const [a,b]=projection.ground(x,y);
      pointer={id:e.pointerId,start:[x,y],last:[x,y],ground:[a,b],part:move?p:null,x:p?.X,y:p?.Y,moved:false};
    });
    canvas.addEventListener("pointermove",e=>{
      if(!pointer||pointer.id!==e.pointerId)return;
      const [x,y]=point(e),[ox,oy]=pointer.last;
      if(Math.hypot(x-pointer.start[0],y-pointer.start[1])>3)pointer.moved=true;
      if(pointer.moved&&pointer.part){
        const [a,b]=projection.ground(x,y);
        if(Number.isFinite(a)&&Number.isFinite(b)){
          pointer.x=clamp(Math.round(pointer.part.X+a-pointer.ground[0]),0,420);
          pointer.y=clamp(Math.round(pointer.part.Y+b-pointer.ground[1]),0,420);
        }
      } else if(pointer.moved) {
        camera.angle+=.009*(x-ox);setTilt(camera.tilt+.008*(y-oy));
      }
      pointer.last=[x,y];redraw();
    });
    const release=(e,cancel)=>{
      if(pointer?.id!==e.pointerId)return;
      const last=pointer;pointer=null;
      if(!cancel&&last.part&&last.moved)commit(last.part,last.x,last.y,last.part.Turn);
      redraw();
    };
    canvas.addEventListener("pointerup",e=>release(e,false));
    canvas.addEventListener("pointercancel",e=>release(e,true));
    canvas.addEventListener("lostpointercapture",e=>release(e,true));
    canvas.addEventListener("wheel",e=>{e.preventDefault();zoom(e.deltaY<0?1.13:1/1.13);},{passive:false});
    canvas.addEventListener("keydown",e=>{
      const key=e.key;
      if(key.startsWith("Arrow")){
        e.preventDefault();
        const dx=key==="ArrowLeft"?-1:key==="ArrowRight"?1:0,dy=key==="ArrowUp"?-1:key==="ArrowDown"?1:0;
        const p=boardPart();
        if(move&&p)commit(p,clamp(p.X+dx,0,420),clamp(p.Y+dy,0,420),p.Turn);
        else {camera.angle+=dx*.15;setTilt(camera.tilt+dy*.1);redraw();}
      }
      if(["+","=","-"].includes(key)){e.preventDefault();zoom(key==="-"?1/1.16:1.16);}
    });
    new ResizeObserver(()=>{measure();redraw();}).observe(canvas);
    $("pcb-close").addEventListener("click",()=>dialog.close());
    dialog.addEventListener("close",()=>{play=false;spin=false;move=false;pointer=null;if(animation)cancelAnimationFrame(animation);animation=0;});
    $("pcb-demo").addEventListener("click",demo);
    function setLayer(value){layer=value;$("pcb-layer").value=value;}
    function setTilt(value){
      const wasBottom=camera.tilt<0;
      camera.tilt=cameraTilt(value);
      const bottom=camera.tilt<0;
      if(bottom!==wasBottom&&layer!=="both")setLayer(bottom?"1":"0");
    }
    function showFace(bottom){
      camera.angle=0;camera.tilt=bottom?-topTilt:topTilt;
      setLayer(bottom?"1":"0");
      if(bottom)move=false;
      describe(false);redraw();
    }
    $("pcb-orbit").addEventListener("click",()=>{Object.assign(camera,neutral);setLayer("both");redraw();});
    $("pcb-top").addEventListener("click",()=>showFace(false));
    $("pcb-bottom").addEventListener("click",()=>showFace(true));
    const turnBoard=amount=>{camera.angle=(camera.angle+amount)%tau;redraw();};
    $("pcb-left").addEventListener("click",()=>turnBoard(-Math.PI/2));
    $("pcb-right").addEventListener("click",()=>turnBoard(Math.PI/2));
    $("pcb-spin").addEventListener("click",()=>{spin=!spin;describe(false);redraw();});
    $("pcb-minus").addEventListener("click",()=>zoom(1/1.16));
    $("pcb-plus").addEventListener("click",()=>zoom(1.16));
    $("pcb-net").addEventListener("change",e=>{net=e.target.value;redraw();});
    $("pcb-layer").addEventListener("change",e=>{layer=e.target.value;redraw();});
    $("pcb-part").addEventListener("change",e=>select(e.target.value));
    $("pcb-flow").addEventListener("click",()=>{play=!play;describe(false);redraw();});
    $("pcb-wiring-only").addEventListener("click",()=>{
      wiringOnly=!wiringOnly;
      if(wiringOnly){move=false;pointer=null;}
      describe(false);redraw();
    });
    $("pcb-move").addEventListener("click",()=>{move=!move;describe(false);canvas.focus({preventScroll:true});});
    $("pcb-rotate").addEventListener("click",()=>{const p=boardPart();if(p)commit(p,p.X,p.Y,(p.Turn+1)%4);});
    $("pcb-apply").addEventListener("click",()=>commit(boardPart(),$("pcb-x").valueAsNumber,$("pcb-y").valueAsNumber,boardPart()?.Turn));
    $("pcb-png").addEventListener("click",()=>canvas.toBlob(async blob=>{
      if(!blob)return;
      try {if(await saveImage(blob))notice="pcbSaved";}
      catch {notice="exportError";}
      describe(false);
    },"image/png"));
    return {open,rebuild,isOpen:()=>dialog.open,translate:()=>{if(dialog.open){describe(true);redraw();}}};
  }
  return {attach};
})();
