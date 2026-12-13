"use strict";
const SymbolEditor = (() => {
  const labels = {
    title:["부품 라이브러리 관리","Manage symbol library"], library:["부품 선택","Choose symbol"],
    new:["새 부품","New symbol"], import:["파일 가져오기","Import library"], export:["내 라이브러리 내보내기","Export my library"],
    close:["닫기","Close"], ko:["한국어 이름","Korean name"], en:["영어 이름","English name"],
    prefix:["참조 접두사","Reference prefix"], value:["기본 값","Default value"], footprint:["풋프린트 이름","Footprint name"],
    pins:["핀 편집","Edit pins"], number:["번호","Number"], name:["이름","Name"], x:["접점 X","Contact X"], y:["접점 Y","Contact Y"],
    ex:["몸체 X","Body X"], ey:["몸체 Y","Body Y"], remove:["삭제","Remove"], addPin:["핀 추가","Add pin"],
    drawing:["심볼 그림","Symbol artwork"], line:["선","Line"], rect:["사각형","Rectangle"], circle:["원","Circle"],
    undo:["마지막 도형 지우기","Remove last shape"], help:["도형을 고르고 미리 보기 위에서 드래그하세요.","Choose a shape and drag on the preview."],
    save:["내 라이브러리에 저장","Save to my library"], delete:["라이브러리에서 삭제","Delete from my library"],
    revision:["저장한 버전은 다음 배치부터 적용됩니다. 회로도에 이미 배치한 핀과 배선은 유지됩니다.",
      "Saved revisions apply to new placements. Existing placements and wiring keep their pin definitions."],
    valid:["이름, 접두사, 핀 번호와 좌표를 확인하세요. 접점은 정수이며 핀 번호는 서로 달라야 합니다.",
      "Check the names, prefix, pin numbers and coordinates. Contacts use integer coordinates and pin numbers must be unique."],
    choose:["부품을 선택하거나 새로 만드세요.","Choose a symbol or create one."], builtin:["기본 제공","Built-in"],
    mine:["내 라이브러리","My library"], project:["현재 프로젝트","Current project"],
    saved:["저장했습니다.","Symbol saved."], temporary:["이번 실행에서 사용할 수 있습니다. 보관하려면 라이브러리를 내보내세요.",
      "Available for this session. Export your library to keep it."],
    bad:["라이브러리 파일을 읽을 수 없습니다. .kicad_sym 또는 .cdesklib 파일을 선택하세요.",
      "Could not read the library. Choose a .kicad_sym or .cdesklib file."],
    limit:["라이브러리 한도는 1,000개 및 8 MB입니다.","The library limit is 1,000 symbols and 8 MB."],
    discard:["저장하지 않은 편집을 버릴까요?","Discard unsaved edits?"],
    confirmDelete:["이 부품을 내 라이브러리에서 삭제할까요?","Delete this symbol from your library?"],
    exported:["라이브러리를 내보냈습니다.","Library exported."], exportError:["파일을 저장할 수 없습니다.","The file could not be saved."],
    fileTypes:["KiCad .kicad_sym · Circuit Desk .cdesklib","KiCad .kicad_sym · Circuit Desk .cdesklib"]
  };
  function attach({storage,lang,draw,refresh,projectSymbols}) {
    const $=id=>document.getElementById(id), dialog=$("symbol-dialog");
    const t=k=>labels[k][lang()==="en"?1:0], storeKey="circuit-desk.symbol-library.v1";
    const button=(id,key)=>'<button type="button" id="sym-'+id+'" data-sym-text="'+key+'"></button>';
    const fields=["ko","en","prefix","value","footprint"], pinFields=["number","name","x","y","ex","ey"];
    dialog.innerHTML=`
      <header class="symbol-head"><h2 id="symbol-title" data-sym-text="title"></h2>
        <div>${button("new","new")}${button("import","import")}${button("export","export")}${button("close","close")}</div>
      </header>
      <div class="symbol-content">
        <label><span data-sym-text="library"></span><select id="sym-choice"></select></label>
        <p data-sym-text="fileTypes"></p>
        <input id="sym-file" type="file" accept=".kicad_sym,.cdesklib" hidden>
        <form id="sym-form" hidden>
          <div class="symbol-details">
            ${fields.map((field,i)=>'<label><span data-sym-text="'+field+'"></span><input id="sym-'+field+'" maxlength="'+[120,120,16,120,160][i]+'"></label>').join("")}
          </div>
          <div class="symbol-work">
            <section>
              <h3 data-sym-text="pins"></h3>
              <div class="symbol-pin-scroll"><table><thead><tr>${pinFields.map(field=>'<th data-sym-text="'+field+'"></th>').join("")}<th></th></tr></thead><tbody id="sym-pins"></tbody></table></div>
              ${button("addPin","addPin")}
            </section>
            <section>
              <h3 data-sym-text="drawing"></h3>
              <canvas id="sym-preview" width="640" height="420" aria-label="Symbol preview"></canvas>
              <div class="symbol-shapes">${["line","rect","circle","undo"].map(id=>button(id,id)).join("")}</div>
              <p data-sym-text="help"></p>
            </section>
          </div>
          <div class="symbol-commit"><button id="sym-save" data-sym-text="save"></button>${button("delete","delete")}</div>
          <p data-sym-text="revision"></p>
        </form>
        <p id="sym-message" role="status"></p>
      </div>`;
    let items=[];
    try{
      const raw=storage.get(storeKey);
      if(raw)items=SymbolLibrary.unpack(JSON.parse(raw)).map(Circuit.registerSymbol);
    }catch{items=[];}
    let original="", draft=null, dirty=false, start=null, shape="line", frame=null;
    const control=id=>$("sym-"+id), choice=control("choice"), form=control("form"), canvas=control("preview");
    const msg=message=>{control("message").textContent=message;};
    const mayDiscard=()=>!dirty||confirm(t("discard"));
    function choices(selected) {
      const group=(name,rows)=>{
        const tag=document.createElement("optgroup");tag.label=t(name);
        tag.append(...rows.map(s=>new Option(s[lang()],s.key)));return tag;
      };
      const mine=new Set(items.map(s=>s.key));
      const local=projectSymbols().filter(s=>!mine.has(s.key));
      choice.replaceChildren(new Option(t("choose"),""),group("mine",items),
        ...(local.length?[group("project",local)]:[]),group("builtin",Circuit.symbols.filter(s=>!s.power)));
      choice.value=selected;
      control("export").disabled=!items.length;
    }
    function cloneSymbol(s){
      if(s.key.startsWith("custom-"))return structuredClone(Circuit.definitions.get(s.key));
      const w=s.halfWidth??2, h=s.height??1.4;
      return {key:SymbolLibrary.key(),ko:s.ko,en:s.en,prefix:s.prefix,value:s.value,footprint:s.footprint,
        graphics:s.graphics?structuredClone(s.graphics):[SymbolLibrary.box(-w,-h,w,h)],
        pins:s.pins.map(([x,y,n,name,,ex,ey])=>[x,y,n,name??"","",ex??Math.max(-w,Math.min(w,x)),ey??Math.max(-h,Math.min(h,y))])};
    }
    function load(id,create=false){
      original=id;
      const s=Circuit.library.get(id);
      draft=s?cloneSymbol(s):create?{key:SymbolLibrary.key(),ko:"",en:"",prefix:"U",value:"",footprint:"",
        pins:[[-5,0,"1","", "",-2,0],[5,0,"2","","",2,0]],graphics:[SymbolLibrary.box(-2,-1.5,2,1.5)]}:null;
      dirty=false;start=null;choice.value=id;form.hidden=!draft;
      control("delete").hidden=!items.some(s=>s.key===id);
      if(draft){fields.forEach(k=>{control(k).value=draft[k];});pinRows();paint();}
    }
    function pinRows(){
      const target=control("pins");
      target.replaceChildren(...draft.pins.map((p,i)=>{
        const row=document.createElement("tr");
        for(const [index,label] of [[2,"number"],[3,"name"],[0,"x"],[1,"y"],[5,"ex"],[6,"ey"]]){
          const input=document.createElement("input");
          input.setAttribute("aria-label",t(label)+" "+(i+1));
          if(index!==2&&index!==3){input.type="number";input.step=index<2?"1":"any";input.min=-400;input.max=400;}
          else input.maxLength=index===2?32:120;
          input.value=p[index];
          input.addEventListener("input",()=>{p[index]=input.type==="number"?input.valueAsNumber:input.value;dirty=true;paint();});
          row.insertCell().append(input);
        }
        const deletePin=document.createElement("button");
        deletePin.type="button";deletePin.textContent="×";deletePin.setAttribute("aria-label",t("remove")+" "+(i+1));
        deletePin.addEventListener("click",()=>{draft.pins.splice(i,1);dirty=true;pinRows();paint();});
        row.insertCell().append(deletePin);
        return row;
      }));
    }
    function paint(preview){
      const ctx=canvas.getContext("2d"), w=canvas.width, h=canvas.height;
      const s={...draft,pins:draft.pins.filter(p=>[p[0],p[1],p[5],p[6]].every(Number.isFinite))};
      ctx.clearRect(0,0,w,h);
      if(!preview){
        const size=SymbolLibrary.dimensions(s);
        for(const [x,y,,,,ex,ey] of s.pins){
          size.halfWidth=Math.max(size.halfWidth,Math.abs(x),Math.abs(ex));
          size.height=Math.max(size.height,Math.abs(y),Math.abs(ey));
        }
        frame={scale:Math.min(38,(w-48)/(size.halfWidth*2+3),(h-36)/(size.height*2+3)),cx:w/2,cy:h/2};
      }
      const {scale,cx,cy}=frame, map=([x,y])=>[cx+x*scale,cy+y*scale];
      ctx.fillStyle="#d2e4e0";
      if(scale>=7)for(let x=cx%scale;x<w;x+=scale)for(let y=cy%scale;y<h;y+=scale)ctx.fillRect(x,y,1.4,1.4);
      if(preview)s.graphics=[...s.graphics,preview];
      draw(ctx,{X:0,Y:0,Turn:0,Kind:draft.key,Ref:"",Value:""},map,scale,"#172f36",true,s);
      for(const [x,y] of s.pins){
        const [a,b]=map([x,y]);
        ctx.fillStyle="#9c3a25";ctx.fillRect(a-3,b-3,6,6);
      }
    }
    function point(event){
      const rect=canvas.getBoundingClientRect(), {scale,cx,cy}=frame;
      return [Math.round(((event.clientX-rect.left)*canvas.width/rect.width-cx)/scale),
        Math.round(((event.clientY-rect.top)*canvas.height/rect.height-cy)/scale)].map(n=>Math.min(400,Math.max(-400,n)));
    }
    function mark(end){
      if(start[0]===end[0]&&start[1]===end[1])return null;
      if(shape==="circle")return ["circle",...start,Math.min(400,Math.round(Math.hypot(end[0]-start[0],end[1]-start[1])*100)/100)];
      return [shape,...start,...end];
    }
    canvas.addEventListener("pointerdown",e=>{
      if(e.button!==0||draft.graphics.length>=300)return;
      canvas.setPointerCapture(e.pointerId);start=point(e);
    });
    canvas.addEventListener("pointermove",e=>{if(start){const next=mark(point(e));if(next)paint(next);}});
    canvas.addEventListener("pointerup",e=>{
      if(!start)return;
      const graphic=mark(point(e));start=null;
      if(graphic){draft.graphics.push(graphic);dirty=true;}
      paint();
    });
    canvas.addEventListener("pointercancel",()=>{start=null;paint();});
    const serialize = entries => JSON.stringify(SymbolLibrary.pack(entries));
    function commit(next){
      const payload=serialize(next);
      if(next.length>1000||new Blob([payload]).size>SymbolLibrary.maxBytes)throw Error("limit");
      items=next.map(Circuit.registerSymbol);
      const saved=storage.set(storeKey,payload);
      refresh(true);return saved;
    }
    $("manage-symbols").addEventListener("click",()=>{
      dialog.querySelectorAll("[data-sym-text]").forEach(e=>{e.textContent=t(e.dataset.symText);});
      choices(original);load(choice.value);msg("");dialog.showModal();if(draft)paint();
    });
    dialog.addEventListener("cancel",e=>{if(!mayDiscard())e.preventDefault();});
    control("close").onclick=()=>{if(mayDiscard())dialog.close();};
    control("new").onclick=()=>{if(mayDiscard()){load("",true);msg("");control("ko").focus();}};
    choice.onchange=()=>{if(mayDiscard()){load(choice.value);msg("");}else choice.value=original;};
    control("import").onclick=()=>{if(mayDiscard())control("file").click();};
    control("file").onchange=async e=>{
      const [file]=e.currentTarget.files;
      e.currentTarget.value="";
      if(!file)return;
      try{
        if(file.size>SymbolLibrary.maxBytes)throw Error("limit");
        const input=await file.text();
        const imported=file.name.toLowerCase().endsWith(".kicad_sym")?SymbolLibrary.importKiCad(input):
          {items:SymbolLibrary.unpack(JSON.parse(input)),skipped:0};
        if(!imported.items.length)throw Error("invalid");
        const next=new Map(items.map(s=>[s.key,s])), added=[];
        for(const entry of imported.items){
          const old=Circuit.definitions.get(entry.key)??next.get(entry.key);
          if(old&&JSON.stringify(old)!==JSON.stringify(entry))entry.key=SymbolLibrary.key();
          next.set(entry.key,entry);added.push(entry);
        }
        const saved=commit([...next.values()]);
        choices(added[0].key);load(added[0].key);
        const message=lang()==="en"?`Imported ${added.length} · Skipped ${imported.skipped}`:`${added.length}개 가져옴 · ${imported.skipped}개 건너뜀`;
        msg(saved?message:message+" · "+t("temporary"));
      }catch(err){msg(t(err.message==="limit"?"limit":"bad"));}
    };
    control("export").onclick=async()=>{
      try{if(await window.circuitTransport.save(serialize(items),"CircuitDesk.cdesklib",lang()))msg(t("exported"));}
      catch{msg(t("exportError"));}
    };
    for(const id of ["line","rect","circle"])control(id).onclick=()=>{
      shape=id;
      for(const type of ["line","rect","circle"])control(type).setAttribute("aria-pressed",type===id);
    };
    control("line").click();
    control("undo").onclick=()=>{if(draft.graphics.length){draft.graphics.pop();dirty=true;paint();}};
    control("addPin").onclick=()=>{
      if(draft.pins.length>=256)return;
      let num=1;
      while(draft.pins.some(p=>p[2]===String(num)))num++;
      const y=Math.min(390,2*draft.pins.length);
      draft.pins.push([-5,y,String(num),"","",-2,y]);dirty=true;pinRows();paint();
      control("pins").lastElementChild.querySelector("input").focus();
    };
    form.addEventListener("input",()=>{dirty=true;});
    form.onsubmit=e=>{
      e.preventDefault();
      try{
        const edited=SymbolLibrary.normalize({...draft,...Object.fromEntries(fields.map(k=>[k,control(k).value.trim()])),key:SymbolLibrary.key()});
        const saved=commit([...items.filter(s=>s.key!==original),edited]);
        choices(edited.key);load(edited.key);msg(t(saved?"saved":"temporary"));
      }catch(err){msg(t(err.message==="limit"?"limit":"valid"));}
    };
    control("delete").onclick=()=>{
      if(!confirm(t("confirmDelete")))return;
      const saved=commit(items.filter(s=>s.key!==original));
      choices("");load("");msg(saved?"":t("temporary"));
    };
    return {items:()=>items};
  }
  return {attach};
})();
