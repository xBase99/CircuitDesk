"use strict";
const WireView = (() => {
  function layout(report,doc,circuit) {
    const partByRef=new Map(doc.Parts.map(p=>[p.Ref,p]));
    const rails=new Map([["+5V",1],["+3V3",2],["GND",3]]);
    const nets=report.nets.slice().sort((a,b)=>(rails.get(a.name)??4)-(rails.get(b.name)??4)||a.name.localeCompare(b.name));
    let y=0;
    const lanes=nets.map(net=>{
      const rows=[];
      for(let i=0;i<net.terms.length;i+=5)rows.push(net.terms.slice(i,i+5).map(term=>{
        const part=partByRef.get(term.ref);
        const name=part&&circuit.library.get(part.Kind).pins.find(pin=>pin[2]===term.pin)?.[3];
        return {ref:term.ref+"."+term.pin,name};
      }));
      const lane={name:net.name,conflict:net.conflict,top:y,rows,height:4+rows.length*9};
      y+=lane.height;
      return lane;
    });
    return {lanes,bounds:{left:-5,top:-5,w:138,h:Math.max(20,y+9)}};
  }
  function paint(ctx,map,scale,diagram,selected) {
    const point=(x,y)=>map([x,y]), edge=(x,y,w,h)=>{
      const [a,b]=point(x,y);ctx.fillRect(a,b,w*scale,h*scale);
    };
    const route=(points)=>{
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(...point(x,y)):ctx.moveTo(...point(x,y)));ctx.stroke();
    };
    ctx.save();
    ctx.textAlign="left";ctx.textBaseline="middle";ctx.lineCap="round";
    for(const lane of diagram.lanes) {
      const {top,rows,name}=lane, base=top+5.7, highlight=selected===name;
      if(highlight){ctx.fillStyle="#e7f0ff";edge(-2,top-.5,132,lane.height);}
      ctx.fillStyle=ctx.strokeStyle=lane.conflict?"#a0331c":highlight?"#165bc0":"#173b42";
      const labelSize=Math.max(10,Math.min(44,2.35*scale));
      ctx.font="bold "+labelSize+"px Segoe UI, sans-serif";
      ctx.fillText(name,...point(0,top+1.5),126*scale);
      ctx.lineWidth=highlight?Math.max(3.4,.42*scale):Math.max(2,.32*scale);
      if(rows.length>1)route([[1,base],[1,base+9*(rows.length-1)]]);
      rows.forEach((row,r)=>{
        const y=base+r*9;
        route([[1,y],[13+(row.length-1)*24,y]]);
        row.forEach(({ref,name:pin},column)=>{
          const x=13+column*24;
          route([[x,y],[x,y+1]]);
          ctx.beginPath();ctx.arc(...point(x,y),highlight?Math.max(3.1,.46*scale):Math.max(2.1,.33*scale),0,2*Math.PI);ctx.fill();
          const ink=ctx.fillStyle;ctx.fillStyle="#fff";edge(x-8,y+1,16,4.8);ctx.fillStyle=ink;
          ctx.strokeRect(...point(x-8,y+1),16*scale,4.8*scale);
          ctx.textAlign="center";ctx.font="bold "+Math.max(8,Math.min(31,1.8*scale))+"px Segoe UI, sans-serif";
          ctx.fillText(ref,...point(x,y+(pin?2.45:3.4)),15*scale);
          if(pin){
            ctx.font=Math.max(7,Math.min(24,1.45*scale))+"px Segoe UI, sans-serif";
            ctx.fillText(pin,...point(x,y+4.3),15*scale);
          }
          ctx.textAlign="left";
        });
      });
    }
    ctx.restore();
  }
  return {layout,paint};
})();
if(typeof module==="object")module.exports=WireView;
