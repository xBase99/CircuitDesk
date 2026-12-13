"use strict";
const ScanWeb = (() => {
  function imageCanvas(width,height) {
    const c=document.createElement("canvas"); c.width=width; c.height=height; return c;
  }
  function scaled(w,h,allowUpscale=false) {
    const k=Math.min(1800/Math.max(w,h),allowUpscale?4:1);
    return [Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))];
  }
  async function raster(file,language) {
    if (file.size>100_000_000) throw Error("scanTooLarge");
    if (/\.pdf$/i.test(file.name) || file.type==="application/pdf") {
      const pdfjs=window.circuitPdf?await window.circuitPdf.load():await import("./pdfjs/pdf.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc=window.circuitPdf?.workerSrc??new URL("./pdfjs/pdf.worker.mjs",document.baseURI).href;
      const task=pdfjs.getDocument({data:await file.arrayBuffer(),useWasm:false,isEvalSupported:false,stopAtErrors:true});
      try {
        const pdf=await task.promise;
        let index=1;
        if(pdf.numPages>1) {
          const picked=prompt(language==="ko"?`변환할 PDF 페이지 (1–${pdf.numPages})`:`PDF page to trace (1–${pdf.numPages})`,"1");
          if(picked===null) return null;
          index=Number(picked);
          if(!Number.isInteger(index)||index<1||index>pdf.numPages) throw Error("scanPage");
        }
        const page=await pdf.getPage(index), initial=page.getViewport({scale:1});
        const [w,h]=scaled(initial.width,initial.height,true);
        const canvas=imageCanvas(w,h);
        await page.render({canvas,canvasContext:canvas.getContext("2d"),viewport:page.getViewport({scale:w/initial.width})}).promise;
        return canvas;
      } catch(e) {
        if(e?.name==="PasswordException") throw Error("scanPassword");
        throw e;
      } finally {await task.destroy();}
    }
    const bitmap=await createImageBitmap(file);
    try {
      const canvas=imageCanvas(...scaled(bitmap.width,bitmap.height)), ctx=canvas.getContext("2d");
      ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      return canvas;
    } finally {bitmap.close();}
  }
  function threshold(gray) {
    const hist=new Uint32Array(256);
    let sum=0;
    for(const c of gray) {hist[c]++;sum+=c;}
    let weight=0,total=0,best=0,cut=127;
    for(let i=0;i<250;i++){
      weight+=hist[i];total+=i*hist[i];
      if(!weight||weight===gray.length)continue;
      const between=(total/weight-(sum-total)/(gray.length-weight))**2*weight*(gray.length-weight);
      if(between>best){best=between;cut=i;}
    }
    return Math.min(211,Math.max(45,cut));
  }
  function grayCanvas(canvas) {
    const {width:w,height:h}=canvas;
    const rgba=canvas.getContext("2d",{willReadFrequently:true}).getImageData(0,0,w,h).data, gray=new Uint8Array(w*h);
    for(let i=0,j=0;i<gray.length;i++,j+=4) gray[i]=(rgba[j]*77+rgba[j+1]*150+rgba[j+2]*29)>>8;
    return {gray,w,h};
  }
  function level(canvas) {
    const {gray,w,h}=grayCanvas(canvas), cut=threshold(gray), points=[];
    for(let y=3;y<h-3;y+=2) for(let x=3;x<w-3;x+=2) if(gray[y*w+x]<=cut) points.push([x,y]);
    if(points.length<50 || points.length>w*h*.057) return canvas;
    const step=Math.max(1,Math.floor(points.length/34000)), dim=w+h;
    let best=-1,bestScore=0,flat=0;
    for(let half=-18;half<=18;half++){
      const tilt=Math.tan(half*Math.PI/360), rows=new Uint16Array(dim), cols=new Uint16Array(dim);
      for(let i=0;i<points.length;i+=step){const [x,y]=points[i];rows[Math.round(y-x*tilt+dim/3)]++;cols[Math.round(x+y*tilt+dim/3)]++;}
      const score=rows.reduce((a,n)=>a+n*n,0)+cols.reduce((a,n)=>a+n*n,0);
      if(!half)flat=score;
      if(score>bestScore){bestScore=score;best=half;}
    }
    if(!best||bestScore<flat*1.10) return canvas;
    const dest=imageCanvas(w,h), ctx=dest.getContext("2d");
    ctx.fillStyle="white";ctx.fillRect(0,0,w,h);
    ctx.translate(w/2,h/2);ctx.rotate(-best*Math.PI/360);ctx.drawImage(canvas,-w/2,-h/2);
    return dest;
  }
  function strokeRuns(ink,w,h,min,vertical,gap) {
    const count=vertical?w:h, length=vertical?h:w, answer=[];
    let previous=[];
    const offset=(a,b)=>vertical?b*w+a:a*w+b;
    for(let axis=0;axis<count;axis++){
      const current=[];
      let start=-1,last=-1;
      function finish() {
        if(last-start+1<min)return;
        const found=previous.find(r=>Math.abs(r[0]-start)<=5&&Math.abs(r[1]-last)<=5);
        if(found) {found[0]=Math.round((found[0]+start)/2);found[1]=Math.round((found[1]+last)/2);found[3]=axis;current.push(found);}
        else {const r=[start,last,axis,axis];answer.push(r);current.push(r);}
      }
      for(let at=0;at<length;at++) {
        if(ink[offset(axis,at)]) {if(start<0)start=at;last=at;}
        else if(start>=0&&at-last>gap){finish();start=-1;}
      }
      if(start>=0)finish();
      previous=current;
    }
    return answer;
  }
  function holes(ink,w,h) {
    const seen=new Uint8Array(ink.length), queue=new Int32Array(ink.length), result=[];
    for(let at=0;at<ink.length;at++){
      if(ink[at]||seen[at])continue;
      seen[at]=1;queue[0]=at;
      let read=0,write=1, xmin=w,ymin=h,xmax=-1,ymax=-1;
      function add(k){if(!seen[k]&&!ink[k]){seen[k]=1;queue[write++]=k;}}
      while(read<write){
        const i=queue[read++],x=i%w,y=Math.floor(i/w);
        xmin=Math.min(x,xmin);xmax=Math.max(x,xmax);ymin=Math.min(y,ymin);ymax=Math.max(y,ymax);
        if(x>0)add(i-1);if(x<w-1)add(i+1);if(y>0)add(i-w);if(y<h-1)add(i+w);
      }
      const a=xmax-xmin+1,b=ymax-ymin+1;
      if(xmin>0&&ymin>0&&xmax<w-1&&ymax<h-1&&write>=a*b*.84)result.push([xmin,ymin,xmax,ymax]);
    }
    return result;
  }
  function trace(gray,w,h) {
    if(Math.min(w,h)<48) throw Error("scanUnreadable");
    const cut=threshold(gray), ink=Uint8Array.from(gray,c=>+(c<=cut)), clean=ink.slice(), components=[];
    const short=Math.min(w,h), minimum=Math.max(10,Math.round(short/42));
    const h0=strokeRuns(ink,w,h,minimum,false,0), v0=strokeRuns(ink,w,h,minimum,true,0);
    const thickness=[...h0,...v0].filter(r=>r[1]-r[0]>short/9).map(r=>r[3]-r[2]+1).sort((a,b)=>a-b);
    const stroke=Math.min(10,Math.max(1,thickness[Math.floor(thickness.length/2)]??2));
    const pixel=(x,y)=>x>=0&&y>=0&&x<w&&y<h?ink[y*w+x]:0;
    function lead(a,b,axis,vertical) {
      let good=0;
      for(let at=a;at<b;at++) for(let d=-stroke;d<=stroke;d++){
        if(vertical?pixel(axis+d,at):pixel(at,axis+d)){good++;break;}
      }
      return b>a&&good>=(b-a)*.70;
    }
    const pad=Math.max(3,Math.ceil(stroke*1.7));
    for(const [x0,y0,x1,y1] of holes(ink,w,h)){
      const a=x1-x0+1,b=y1-y0+1,vertical=b>a,long=Math.max(a,b),wide=Math.min(a,b);
      if(long<Math.max(15,stroke*6)||long>short/3||wide<5||long/wide<1.85||long/wide>6)continue;
      const x=Math.round((x0+x1)/2),y=Math.round((y0+y1)/2), left=(vertical?y0:x0)-pad,right=(vertical?y1:x1)+pad;
      const span=Math.max(6,Math.round(long*.28)),axis=vertical?x:y;
      if(lead(left-span,left,axis,vertical)&&lead(right,right+span,axis,vertical))
        components.push({kind:"resistor",x,y,vertical,body:[x0-pad,y0-pad,x1+pad,y1+pad],pitch:(long+2*pad)/3.3});
    }
    function findCaps(plates,vertical) {
      const list=plates.filter(r=>r[3]-r[2]<=stroke*2&&r[1]-r[0]<short/3).sort((a,b)=>a[2]-b[2]);
      for(let i=0;i<list.length;i++){
        const [lo,hi,left,last]=list[i], length=hi-lo+1;
        for(let j=i+1;j<list.length;j++){
          const [a,b,right,edge]=list[j], gap=right-last-1;
          if(gap>length*.68)break;
          if(gap<Math.max(2,stroke)||gap<length*.18||Math.abs(lo-a)>length*.16||Math.abs(hi-b)>length*.16)continue;
          const mid=Math.round((lo+hi+a+b)/4), center=Math.round((left+edge)/2), span=Math.max(7,Math.round(length*.58));
          if(!lead(left-span,left,mid,vertical)||!lead(edge+1,edge+1+span,mid,vertical)) continue;
          let filled=false;
          for(let c=last+1;c<right&&!filled;c++) for(let p=Math.max(lo,a);p<=Math.min(hi,b);p++)
            if(vertical?pixel(p,c):pixel(c,p)){filled=true;break;}
          if(filled)continue;
          const x=vertical?mid:center,y=vertical?center:mid, L=left-1,R=edge+1,T=Math.min(lo,a)-1,B=Math.max(hi,b)+1;
          if(!components.some(s=>Math.abs(s.x-x)<length/2&&Math.abs(s.y-y)<length/2))
            components.push({kind:"capacitor",x,y,vertical,body:vertical?[T,L,B,R]:[L,T,R,B],pitch:length/2});
          break;
        }
      }
    }
    const plateMinimum=Math.max(8,Math.floor(minimum/2));
    findCaps(strokeRuns(ink,w,h,plateMinimum,true,0),false);
    findCaps(strokeRuns(ink,w,h,plateMinimum,false,0),true);
    if(components.length>300) throw Error("complex");
    const pitches=(components.some(s=>s.kind==="resistor")?components.filter(s=>s.kind==="resistor"):components)
      .map(s=>s.pitch).sort((a,b)=>a-b);
    const pitch=Math.max(2.5,Math.min(short/12,pitches[Math.floor(pitches.length/2)]??Math.max(3,short/125,stroke*1.2)));
    for(const {body:[x0,y0,x1,y1]} of components)
      for(let y=Math.max(y0,0);y<=Math.min(h-1,y1);y++) clean.fill(0,y*w+Math.max(0,x0),y*w+Math.min(w,x1+1));
    const strokes=vertical=>strokeRuns(clean,w,h,Math.max(minimum,stroke*4),vertical,Math.min(3,stroke))
      .filter(r=>r[3]-r[2]<=Math.max(5,stroke*3)).map(([a,b,c,d])=>[a,b,Math.round((c+d)/2)]);
    const hor=strokes(false),vert=strokes(true),tol=Math.max(2,stroke);
    if(hor.length+vert.length>900)throw Error("complex");
    for(const [one,other] of [[hor,vert],[vert,hor]])for(const seg of one)for(const i of [0,1]){
      const candidates=other.filter(b=>Math.abs(b[2]-seg[i])<=tol&&b[0]-tol<=seg[2]&&seg[2]<=b[1]+tol);
      if(candidates.length)seg[i]=candidates.sort((a,b)=>Math.abs(a[2]-seg[i])-Math.abs(b[2]-seg[i]))[0][2];
    }
    for(const s of components){
      const [x0,y0,x1,y1]=s.body, at=s.vertical?s.y:s.x, axis=s.vertical?s.x:s.y;
      for(const [dir,edge,index] of [[-1,s.vertical?y0:x0,1],[1,s.vertical?y1:x1,0]]){
        const candidates=(s.vertical?vert:hor).filter(r=>Math.abs(r[2]-axis)<=stroke+2&&
          Math.abs(r[index]-edge)<=stroke+6&&dir*(r[1-index]-at)>pitch*4);
        candidates.sort((a,b)=>Math.abs(a[index]-edge)+Math.abs(a[2]-axis)-Math.abs(b[index]-edge)-Math.abs(b[2]-axis));
        if(candidates.length){candidates[0][index]=at+dir*pitch*4;candidates[0][2]=axis;}
      }
    }
    const px=x=>Math.round((x-w/2)/pitch),py=y=>Math.round((y-h/2)/pitch), project=Circuit.empty();
    const wires=new Set(),dots=new Set();
    for(const [vertical,segments] of [[false,hor],[true,vert]])for(const [start,end,axis] of segments){
      const [a,b]=[start,end].sort((a,b)=>a-b);
      const k=vertical?[px(axis),py(a),px(axis),py(b)]:[px(a),py(axis),px(b),py(axis)];
      if((k[0]!==k[2]||k[1]!==k[3])&&!wires.has(String(k))) {
        wires.add(String(k));project.Wires.push({X1:k[0],Y1:k[1],X2:k[2],Y2:k[3]});
      }
    }
    const r=Math.max(2,Math.ceil(stroke*.8));
    for(const [a,b,y] of hor)for(const [c,d,x] of vert){
      if(!(a+2*stroke<x&&x<b-2*stroke&&c+2*stroke<y&&y<d-2*stroke))continue;
      const dark=[[-1,-1],[-1,1],[1,-1],[1,1]].every(([dx,dy])=>{
        for(let i=-Math.floor(r/2);i<=Math.floor(r/2);i++)for(let j=-Math.floor(r/2);j<=Math.floor(r/2);j++)
          if(pixel(x+dx*2*r+i,y+dy*2*r+j))return true;
        return false;
      });
      const X=px(x),Y=py(y),key=String([X,Y]);
      if(dark&&!dots.has(key)){dots.add(key);project.Junctions.push({X,Y,Name:null});}
    }
    for(const s of components){
      const part=Circuit.newPart(project,s.kind,[px(s.x),py(s.y)],+s.vertical);
      part.Footprint="";part.Value="";project.Parts.push(part);
    }
    return {project,extent:{left:-w/(2*pitch),top:-h/(2*pitch),w:w/pitch,h:h/pitch}};
  }
  async function open(file,language) {
    const input=await raster(file,language);
    if(!input)return null;
    const canvas=level(input), {gray,w,h}=grayCanvas(canvas);
    return {...trace(gray,w,h),source:canvas.toDataURL("image/png"),title:file.name.replace(/\.[^.]+$/,"")+".cdesk"};
  }
  return {open,trace};
})();
if (typeof module==="object") module.exports=ScanWeb;
