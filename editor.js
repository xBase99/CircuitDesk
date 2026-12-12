"use strict";
(() => {
  const {symbols, library, empty, parse, check, real, netlist, bom, rotate, origin, ends, pinAt, equal, onWire} = Circuit;
  const $ = id => document.getElementById(id);
  const all = query => Array.from(document.querySelectorAll(query));
  const sheet = $("sheet"), g = sheet.getContext("2d");
  const copy = p => JSON.stringify(p);
  const projectKey = "circuit-desk.project.v1";
  const languageKey = "circuit-desk.language";
  const storage = {
    get(key) {try {return localStorage.getItem(key);} catch {return null;}},
    set(key, val) {try {localStorage.setItem(key,val); return true;} catch {return false;}}
  };
  const words = {
    subtitle:["PCB 회로도 편집기","PCB schematic editor"], new:["새 작업","New"], open:["열기","Open"], save:["저장","Save"],
    scan:["스캔 가져오기","Trace scan"], scanOverlay:["원본 겹쳐 보기","Show scan"],
    scanReview:["스캔에서 가져온 초안입니다. 원본과 대조해 배선·접점·부품을 확인하세요.","This is a traced draft. Check wires, junctions, and symbols against the scan."],
    scanBusy:["스캔을 읽고 배선과 기호를 찾는 중입니다.","Tracing wires and symbols…"],
    scanDone:["배선 {0}개와 부품 {1}개를 그렸습니다. 원본과 대조해 주세요.","Traced {0} wire segments and {1} symbols. Review against the original."],
    scanEmpty:["인식된 배선이나 부품이 없습니다. 원본을 보면서 직접 그릴 수 있습니다.","No wires or symbols detected. Use the scan as a drawing reference."],
    scanUnreadable:["PDF나 이미지를 읽을 수 없습니다.","Unable to read the PDF or image."],
    scanPassword:["암호가 설정된 PDF입니다. 암호를 해제한 사본을 열어 주세요.","This PDF is password-protected. Open an unlocked copy."],
    scanTooLarge:["100MB 이하의 파일을 골라 주세요.","Choose a file no larger than 100 MB."],
    scanPage:["PDF에 있는 페이지 번호를 입력해 주세요.","Enter a page number that exists in the PDF."],
    complex:["겹치는 선이 너무 많습니다. 회로도 부분만 잘라서 다시 열어 주세요.","Too many lines detected. Crop to the schematic and try again."],
    toolbar:["편집 도구","Editing tools"], select:["선택","Select"], part:["부품","Part"], wire:["배선","Wire"], label:["라벨","Label"],
    junction:["접점","Junction"], rotate:["회전","Rotate"], move:["이동","Move"], delete:["삭제","Delete"],
    undo:["실행 취소","Undo"], redo:["다시 실행","Redo"], sample:["LED 예제","LED example"], export:["내보내기","Export"],
    exportNet:["KiCad 넷리스트 (.net)","KiCad netlist (.net)"], exportCsv:["부품 목록 (.csv)","Bill of materials (.csv)"], exportPng:["회로도 이미지 (.png)","Schematic image (.png)"],
    library:["부품 라이브러리","Symbol library"], search:["부품 검색","Find symbols"], schematic:["회로도 캔버스","Schematic canvas"],
    profiles:["부품 분야","Symbol category"], templates:["분야별 예제","Starter circuits"],
    templateLoaded:["{0} 예제를 열었습니다. 선택한 기기의 핀과 풋프린트를 확인하세요.","Opened {0}. Verify the pin mapping and footprint for your hardware."],
    fiveAtGpio:["{0} · {1}번 핀이 5V 네트에 연결됨","{0} · Pin {1} is connected to a 5 V net"],
    mixedRails:["3.3V와 5V가 같은 네트에 연결됨 · {0}","3.3 V and 5 V rails are tied together · {0}"],
    openExample:["LED 예제 열기","Open LED example"], fit:["전체 보기","Fit"], zoomOut:["축소","Zoom out"], zoomIn:["확대","Zoom in"],
    properties:["속성","Properties"], reference:["참조 번호","Reference"], value:["부품 값","Value"], footprint:["KiCad 풋프린트","KiCad footprint"],
    apply:["적용","Apply"], pin:["핀","Pin"], net:["네트","Net"], checks:["연결 검사","Connection check"], netName:["네트 이름","Net name"],
    cancel:["취소","Cancel"], noSelection:["선택된 항목 없음","Nothing selected"], untitled:["제목 없는 프로젝트","Untitled project"],
    saved:["프로젝트를 저장했습니다.","Project saved."], saveError:["프로젝트를 저장할 수 없습니다.","Unable to save the project."],
    opened:["프로젝트를 열었습니다.","Project opened."],
    exportDone:["파일을 내보냈습니다.","File exported."], exportError:["파일을 내보낼 수 없습니다.","Unable to export the file."],
    invalidFile:["지원되는 .cdesk 프로젝트 파일을 열어 주세요.","Open a valid .cdesk project file."],
    partsLimit:["부품은 1,000개까지 배치할 수 있습니다.","A project supports up to 1,000 parts."],
    wiresLimit:["배선 구간이 최대 개수에 도달했습니다.","The project has reached its wire-segment limit."],
    marksLimit:["라벨과 접점이 최대 개수에 도달했습니다.","The project has reached its label and junction limit."],
    selectHint:["클릭해 선택 · 휠로 확대 · 휠 버튼이나 두 손가락으로 화면 이동","Click to select · Wheel to zoom · Middle-drag or use two fingers to pan"],
    partHint:["{0} · 클릭해 배치 · R로 회전","{0} · Click to place · R to rotate"],
    wireHint:["배선의 시작점을 클릭하세요.","Click a wire start point."],
    endHint:["끝점을 클릭하세요. 배선 버튼을 다시 누르거나 Tab으로 꺾임을 바꾸세요.","Click the end. Press Wire again or Tab to flip the bend."],
    labelHint:["격자점을 클릭해 네트 이름을 입력하세요. 같은 이름은 연결됩니다.","Choose an anchor. Matching net names connect electrically."],
    junctionHint:["배선 위를 클릭해 접점을 추가하세요. 중간에서 교차하는 배선은 접점으로 연결됩니다.","Click a wire to add a junction. A junction connects crossing wires."],
    needWire:["배선 위의 격자점을 클릭하세요.","Choose a grid point on a wire."],
    moveHint:["부품의 새 위치를 클릭하세요. 배선은 제자리에 남습니다.","Choose the part’s new position. Wires stay in place."],
    pickPart:["먼저 부품을 선택하세요.","Select a part first."], example:["5V 전원에서 저항을 거쳐 LED에 연결하는 예제입니다.","A 5 V supply powers the LED through a series resistor."],
    missing:["{0} · 풋프린트 미지정","{0} · Footprint missing"], unconnected:["{0} · {1}번 핀 미연결","{0} · Pin {1} is unconnected"],
    conflict:["서로 다른 네트 이름이 연결됨 · {0}","Different net names connected · {0}"],
    counts:["부품 {0} · 네트 {1} · 알림 {2}","{0} parts · {1} nets · {2} notices"],
    noIssues:["발견된 연결 문제가 없습니다.","No connection issues found."],
    empty:["부품을 배치해 주세요.","Place a part to begin."], noSymbols:["검색 결과가 없습니다.","No matching symbols."],
    openPin:["미연결","Unconnected"], badRef:["참조 번호는 영문자로 시작하고, 영문자·숫자·밑줄을 사용하며 중복될 수 없습니다.","Use a unique reference starting with a letter, followed by letters, digits, or underscores."],
    badNet:["공백 없이 1~60자로 입력하세요.","Enter 1–60 characters without spaces."], badText:["값과 풋프린트에 줄바꿈이나 제어 문자를 넣을 수 없습니다.","Values and footprints cannot include line breaks or control characters."],
    replace:["현재 변경 사항을 파일로 저장하지 않았습니다. 새 프로젝트로 바꿀까요?","There are unsaved changes. Replace this project?"],
    exportConflict:["연결 검사에서 서로 다른 네트 이름이 연결된 곳을 먼저 수정해 주세요.","Resolve conflicting net names before exporting."],
    exportMissing:["풋프린트가 비어 있는 부품이 {0}개 있습니다. 계속 내보낼까요?","{0} part(s) have no footprint. Export anyway?"],
    exportEmpty:["내보낼 실제 부품이 없습니다.","Place a physical part before exporting a netlist."],
    storageError:["작업을 자동 저장할 수 없습니다. 저장 버튼으로 파일에 저장하세요.","Autosave is unavailable. Use Save to write a project file."]
  };
  let lang = storage.get(languageKey) === "en" ? "en" : "ko";
  const t = (key,...args) => words[key][lang === "en" ? 1 : 0].replace(/\{(\d+)\}/g, (_,i) => args[i] ?? "");
  let project = empty(), filename = "", baseline = copy(project);
  try {
    const draft = JSON.parse(storage.get(projectKey) ?? "null");
    if (draft) {
      project = parse(draft.document);
      filename = typeof draft.filename === "string" ? draft.filename : "";
      baseline = typeof draft.baseline === "string" ? draft.baseline : copy(project);
    }
  } catch { /* A malformed draft does not prevent opening a project file. */ }
  let report = check(project), selection = null, tool = "select", kind = "resistor", turn = 0, start = null, hover = null, category = "all";
  let vertical = false, pendingLabel = null, notice = null, ready = false, underlay = null;
  const undo = [], redo = [], pointers = new Map();
  let view = {w:0,h:0,scale:18,x:0,y:0,dpr:1}, dragAt = null, gesture = false, down = null;
  const dirty = () => baseline !== copy(project);
  const name = () => filename || t("untitled");
  const fileStem = () => (filename ? filename.replace(/\.cdesk$/i,"") : "Circuit Desk").slice(0,122);
  const symbolName = s => s[lang];
  const chosen = () => selection && project[selection.list][selection.index];
  function setNotice(key,...args) {notice = [key,args]; status();}
  function persist() {
    if (!storage.set(projectKey,JSON.stringify({document:copy(project), filename, baseline}))) setNotice("storageError");
  }
  function status() {
    const hint = notice ?? (
      tool === "part" ? ["partHint",[symbolName(library.get(kind))]] :
      tool === "wire" ? [start ? "endHint" : "wireHint",[]] :
      [({select:"selectHint", label:"labelHint", junction:"junctionHint", move:"moveHint"})[tool],[]]);
    $("status").textContent = t(hint[0],...hint[1]);
    $("coords").textContent = hover ? "X " + hover[0] + "   Y " + hover[1] : "";
  }
  function heading() {
    $("project-name").textContent = name() + (dirty() ? "  •" : "");
    $("project-name").title = name();
    $("start-sample").hidden = !!underlay || Object.values(project).some(v => Array.isArray(v) && v.length) || tool !== "select";
    $("underlay").hidden = !underlay;
    $("underlay").setAttribute("aria-pressed",!!underlay?.visible);
    $("scan-review").hidden = !underlay;
  }
  function setLanguage(next) {
    lang = next;
    document.documentElement.lang = lang;
    storage.set(languageKey, lang);
    all("[data-t]").forEach(e => {e.textContent = t(e.dataset.t);});
    all("[data-label]").forEach(e => {e.setAttribute("aria-label",t(e.dataset.label));});
    all("[data-placeholder]").forEach(e => {e.placeholder = t(e.dataset.placeholder);});
    all("[data-lang]").forEach(e => e.setAttribute("aria-pressed",e.dataset.lang === lang));
    const locale = lang==="en"?2:1;
    $("profile").replaceChildren(...CircuitProfiles.categories.map(item=>new Option(item[locale],item[0])));
    $("profile").value=category;
    $("starter-options").replaceChildren(...CircuitProfiles.starters.map(item=>{
      const b=document.createElement("button"); b.dataset.starter=item[0]; b.textContent=item[locale]; return b;
    }));
    renderLibrary(); renderInspector(true); heading(); status();
  }
  function renderLibrary() {
    const query = $("search").value.trim().toLowerCase(), items = [];
    for (const s of symbols) {
      if (category!=="all" && s.category!==category && !(s.category==="shared" && ["esp","pi"].includes(category))) continue;
      if (query && ![s.en,s.ko,s.prefix,s.value,...s.pins.map(pin=>pin[3]??"")].join(" ").toLowerCase().includes(query)) continue;
      const b = document.createElement("button"), code = document.createElement("span"), title = document.createElement("span");
      b.className = "symbol"; b.dataset.kind = s.key;
      b.setAttribute("aria-pressed",tool === "part" && kind === s.key);
      code.textContent = s.power || s.prefix; title.textContent = symbolName(s);
      b.append(code,title); items.push(b);
    }
    if (!items.length) {const p = document.createElement("p"); p.textContent = t("noSymbols"); items.push(p);}
    $("parts").replaceChildren(...items);
  }
  function renderInspector(preserve = false) {
    const item = chosen(), part = selection?.list === "Parts", label = selection?.list === "Labels";
    const symbol = part && library.get(item.Kind), realPart = part && !symbol.power;
    $("selection").textContent = part ? symbolName(symbol) : label ? t("label") : item ?
      t(selection.list === "Wires" ? "wire" : "junction") : t("noSelection");
    $("reference-label").textContent = t(label ? "netName" : "reference");
    if (!preserve) {
      $("reference").value = part ? item.Ref : label ? item.Name : "";
      $("value").value = part ? item.Value : "";
      $("footprint").value = part ? item.Footprint : "";
    }
    $("reference").disabled = !(realPart || label);
    $("value").disabled = $("footprint").disabled = !realPart;
    $("apply").disabled = !(realPart || label);
    $("pin-table").hidden = !part;
    $("pin-rows").replaceChildren(...(part ? symbol.pins.map(pin => {
      const row = document.createElement("tr");
      row.insertCell().textContent = pin[2] + (pin[3] ? " · "+pin[3] : "");
      row.insertCell().textContent = symbol.power || report.assigned.get(item.Ref+"."+pin[2]) || t("openPin");
      return row;
    }) : []));
    $("counts").textContent = t("counts", real(project).length,report.nets.length, report.issues.length);
    const issues = report.issues.length ? report.issues : [[project.Parts.length ? "noIssues" : "empty"]];
    $("issues").replaceChildren(...issues.map(([key,...args]) => {
      const li = document.createElement("li"); li.textContent = t(key,...args); if (!report.issues.length) li.className = "ok"; return li;
    }));
  }
  function controls() {
    all("[data-tool]").forEach(e => e.setAttribute("aria-pressed",e.dataset.tool === tool));
    all(".symbol").forEach(e => e.setAttribute("aria-pressed",tool === "part" && e.dataset.kind === kind));
    for (const [action,disabled] of Object.entries({undo:!undo.length, redo:!redo.length, delete:!chosen()}))
      document.querySelector('[data-action="'+action+'"]').disabled = disabled;
  }
  function render(preserve = false) {heading(); controls(); renderInspector(preserve); status(); paint();}
  function setTool(next) {tool=next; start=null; notice=null; heading(); controls(); status(); paint();}
  function change(action) {
    const before = copy(project); action();
    if (copy(project) !== before) {
      undo.push(before); if (undo.length > 40) undo.shift(); redo.length = 0;
      report = check(project); notice = null; persist();
    }
    render();
  }
  function history(from,to) {
    if (!from.length) return;
    to.push(copy(project)); project = parse(from.pop()); selection = null;
    report = check(project); setTool("select"); persist(); render();
  }
  function replace(doc, title, isExample = false) {
    project = doc; filename = title; baseline = isExample ? copy(empty()) : copy(doc); underlay = null;
    report = check(project); selection = null; undo.length = 0; redo.length = 0;
    setTool("select"); fit(); persist(); render();
  }
  function clearAllowed() {return !dirty() || confirm(t("replace"));}
  function pick(list, test) {
    const index = project[list].findLastIndex(test);
    return index < 0 ? null : {list,index};
  }
  function hit(at) {
    return pick("Labels",m => equal(at, origin(m))) ?? pick("Junctions",m => equal(at,origin(m))) ??
      pick("Parts",p => {
        const [x,y] = rotate([at[0]-p.X, at[1]-p.Y],(4-p.Turn)%4);
        const symbol = library.get(p.Kind);
        return Math.abs(x) <= (symbol.halfWidth ?? 2) && Math.abs(y) <= (symbol.height ?? 1);
      }) ?? pick("Wires",w => onWire(at,w));
  }
  function flip() {vertical = !vertical; paint();}
  function pointAction(at) {
    if (tool === "select") {selection = hit(at); notice = null; render(); return;}
    if (tool === "part") {
      if (project.Parts.length >= 1000) return setNotice("partsLimit");
      change(() => {project.Parts.push(Circuit.newPart(project,kind,at,turn)); selection = {list:"Parts",index:project.Parts.length-1};});
      return;
    }
    if (tool === "wire") {
      if (!start) {start=at; status(); paint(); return;}
      if (equal(start,at)) return;
      if (project.Wires.length > 3998) return setNotice("wiresLimit");
      const from = start; start = null;
      change(() => Circuit.route(project,from,at,vertical));
      return;
    }
    if (tool === "move") {
      const part = selection?.list === "Parts" && chosen();
      if (part) change(() => {[part.X,part.Y] = at;});
      setTool("select"); return;
    }
    if (project.Labels.length + project.Junctions.length >= 2000) return setNotice("marksLimit");
    if (tool === "label") {
      pendingLabel = at; $("label-input").value = ""; $("label-input").setCustomValidity("");
      $("label-dialog").showModal(); $("label-input").focus();
      return;
    }
    if (!project.Wires.some(w => onWire(at,w))) return setNotice("needWire");
    const existing = pick("Junctions",m => equal(at,origin(m)));
    if (existing) {selection = existing; notice = null; render(); return;}
    change(() => {
      project.Junctions.push({X:at[0],Y:at[1],Name:null});
      selection = {list:"Junctions",index:project.Junctions.length-1};
    });
  }
  function remove() {
    if (!chosen()) return;
    change(() => {project[selection.list].splice(selection.index,1); selection=null; if (tool === "move") tool="select";});
  }
  function turnPart() {
    if (tool === "part") {turn=(turn+1)%4; paint(); return;}
    if (selection?.list !== "Parts") return setNotice("pickPart");
    change(() => {const p = chosen(); p.Turn = (p.Turn+1)%4;});
  }
  let fileOperation = false;
  async function importScan() {
    if (fileOperation || !clearAllowed()) return;
    fileOperation = true;
    setNotice("scanBusy");
    try {
      const result = await window.circuitTransport.importScan(lang);
      if (!result) {notice = null; status(); return;}
      if (result.error) return setNotice(result.error);
      const doc = parse(JSON.stringify(result.project));
      const image = new Image();
      image.src = result.source;
      await image.decode();
      replace(doc,result.title,true);
      underlay = {image, ...result.extent, visible:true};
      fit(); render();
      if (doc.Wires.length || doc.Parts.length) setNotice("scanDone",doc.Wires.length,doc.Parts.length);
      else setNotice("scanEmpty");
    } catch {setNotice("scanUnreadable");}
    finally {fileOperation = false;}
  }
  async function save() {
    if (fileOperation) return;
    fileOperation = true;
    const original = project, snapshot = copy(project);
    try {
      const savedAs = await window.circuitTransport.save(snapshot,fileStem()+".cdesk",lang);
      if (!savedAs || project !== original) return;
      filename = savedAs; baseline = snapshot;
      heading(); setNotice("saved"); persist();
    } catch {setNotice("saveError");}
    finally {fileOperation = false;}
  }
  async function exportFile(format) {
    $("exports").open = false;
    if (fileOperation) return;
    fileOperation = true;
    try {
      let data;
      const file = fileStem()+"."+format;
      if (format === "net") {
        if (!real(project).length) return setNotice("exportEmpty");
        if (report.issues.some(i => i[0] === "conflict")) return setNotice("exportConflict");
        const missing = report.issues.filter(i => i[0] === "missing").length;
        if (missing && !confirm(t("exportMissing",missing))) return;
        data = netlist(project,report,filename || "Circuit Desk");
      } else if (format === "csv") data = bom(project);
      else {
        const bounds = drawingBounds(), scale = Math.min(22, 3600/Math.max(bounds.w,bounds.h));
        const image = document.createElement("canvas");
        image.width = Math.ceil(bounds.w*scale); image.height = Math.ceil(bounds.h*scale);
        const ctx = image.getContext("2d");
        ctx.fillStyle = "white"; ctx.fillRect(0,0,image.width,image.height);
        draw(ctx,at => [(at[0]-bounds.left)*scale,(at[1]-bounds.top)*scale],scale,false);
        data = await new Promise(resolve => image.toBlob(resolve,"image/png"));
        if (!data) return setNotice("exportError");
      }
      if (await window.circuitTransport.save(data,file,lang)) setNotice("exportDone");
    } catch {setNotice("exportError");}
    finally {fileOperation = false;}
  }
  const actions = {
    new: () => {if (!fileOperation && clearAllowed()) replace(empty(),"");},
    open: () => {if (!fileOperation && clearAllowed()) $("file").click();}, save, scan: importScan, delete: remove, rotate: turnPart,
    underlay: () => {if (underlay) {underlay.visible = !underlay.visible; heading(); paint();}},
    move: () => {if (selection?.list === "Parts") setTool("move"); else setNotice("pickPart");},
    undo: () => history(undo,redo), redo: () => history(redo,undo),
    sample: () => {if (!fileOperation && clearAllowed()) {replace(Circuit.example(),"",true); setNotice("example");}},
    fit: () => {fit(); paint();}, plus: () => zoom(1.22), minus: () => zoom(1/1.22),
    net: () => exportFile("net"), csv: () => exportFile("csv"), png: () => exportFile("png")
  };
  document.addEventListener("click",e => {
    const button = e.target.closest("button");
    if (!button) return;
    const {lang:next,kind:symbol,tool:mode,action,starter} = button.dataset;
    if (next) {setLanguage(next); return;}
    if (symbol) {if (kind !== symbol) turn=0; kind=symbol; setTool("part"); sheet.focus({preventScroll:true});}
    if (mode) {if (mode === "wire" && tool === "wire" && start) flip(); else setTool(mode); sheet.focus({preventScroll:true});}
    if (action) actions[action]();
    if (starter && !fileOperation && clearAllowed()) {
      $("starters").open=false;
      replace(CircuitProfiles.starter(starter,Circuit), "", true);
      if(starter!=="sample") {
        category=starter; $("profile").value=category; renderLibrary();
      }
      const title=CircuitProfiles.starters.find(item=>item[0]===starter)[lang==="en"?2:1];
      setNotice("templateLoaded",title);
    }
  });
  $("search").addEventListener("input",renderLibrary);
  $("profile").addEventListener("change",e=>{category=e.target.value; renderLibrary();});
  $("file").addEventListener("change",async e => {
    const [file] = e.target.files;
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 8_000_000) throw new Error("invalidFile");
      replace(parse(await file.text()),file.name); setNotice("opened");
    } catch {setNotice("invalidFile");}
  });
  $("properties").addEventListener("submit",e => {
    e.preventDefault();
    const item = chosen(), ref = $("reference").value.trim(), value = $("value").value.trim(), footprint = $("footprint").value.trim();
    if (selection?.list === "Labels") {
      if (!Circuit.netName(ref)) return setNotice("badNet");
      change(() => {item.Name = ref;}); return;
    }
    if (selection?.list !== "Parts" || library.get(item.Kind).power) return;
    if (!Circuit.refName(ref) || ref.startsWith("#") ||
      project.Parts.some(o => o !== item && o.Ref.toUpperCase() === ref.toUpperCase())) return setNotice("badRef");
    if (!Circuit.validText(value,120) || !Circuit.validText(footprint,160)) return setNotice("badText");
    change(() => Object.assign(item,{Ref:ref,Value:value,Footprint:footprint}));
  });
  $("label-input").addEventListener("input",e => e.target.setCustomValidity(""));
  $("label-cancel").addEventListener("click",() => $("label-dialog").close());
  $("label-form").addEventListener("submit",e => {
    e.preventDefault();
    const input = $("label-input"), label = input.value.trim();
    if (!Circuit.netName(label)) {input.setCustomValidity(t("badNet")); input.reportValidity(); return;}
    const [X,Y] = pendingLabel;
    $("label-dialog").close();
    change(() => {project.Labels.push({X,Y,Name:label}); selection = {list:"Labels",index:project.Labels.length-1};});
    sheet.focus({preventScroll:true});
  });
  document.addEventListener("keydown",e => {
    if ($("label-dialog").open || e.target.matches("input, textarea")) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      const action = ({s:"save",o:"open",z:e.shiftKey?"redo":"undo",y:"redo"})[key];
      if (action) {e.preventDefault(); actions[action]();}
      return;
    }
    if (e.altKey || e.target !== sheet && (key === " " || key === "tab")) return;
    const mode = ({v:"select",p:"part",w:"wire",l:"label",j:"junction"})[key];
    const action = ({m:"move",r:"rotate",f:"fit",delete:"delete"})[key];
    if (mode) {e.preventDefault(); if (key === "w" && tool === "wire" && start) flip(); else setTool(mode);}
    else if (action) {e.preventDefault(); actions[action]();}
    else if (key === "escape") {if (start) setTool("wire"); else if (tool !== "select") setTool("select"); else {selection=null; render();}}
    else if ((key === "tab" || key === " ") && tool === "wire" && start) {e.preventDefault(); flip();}
  });

  function drawingBounds() {
    const points = project.Parts.flatMap(p => [origin(p),...library.get(p.Kind).pins.map(pin => pinAt(p,pin))])
      .concat(project.Wires.flatMap(ends),project.Junctions.map(origin),
        project.Labels.flatMap(m => [origin(m),[m.X+Math.min(48,m.Name.length*0.65+2),m.Y]]));
    if (!points.length) return underlay ? {left:underlay.left,top:underlay.top,w:underlay.w,h:underlay.h} : {left:-14,top:-10,w:28,h:20};
    const xs = points.map(at => at[0]), ys = points.map(at => at[1]);
    const left = Math.min(...xs)-5, top = Math.min(...ys)-5;
    return {left,top,w:Math.max(...xs)+5-left,h:Math.max(...ys)+5-top};
  }
  function fit() {
    const b = drawingBounds();
    view.scale = Math.max(.007,Math.min(25,(view.w-28)/b.w,(view.h-28)/b.h));
    view.x = -(b.left+b.w/2)*view.scale; view.y = -(b.top+b.h/2)*view.scale;
  }
  const screen = ([x,y]) => [view.w/2+view.x+x*view.scale,view.h/2+view.y+y*view.scale];
  const clamp = n => Math.max(-19990,Math.min(19990,Math.round(n)));
  const grid = ([x,y]) => [clamp((x-view.w/2-view.x)/view.scale),clamp((y-view.h/2-view.y)/view.scale)];
  function zoom(ratio, at=[view.w/2,view.h/2]) {
    const old = view.scale;
    view.scale = Math.max(.007,Math.min(46,old*ratio));
    const x=at[0]-view.w/2,y=at[1]-view.h/2;
    view.x=x+(view.x-x)*view.scale/old; view.y=y+(view.y-y)*view.scale/old;
    paint();
  }
  function point(e) {const b = sheet.getBoundingClientRect(); return [e.clientX-b.left,e.clientY-b.top];}
  function midpoint() {
    const a = Array.from(pointers.values());
    return a.length === 1 ? a[0] : [(a[0][0]+a[1][0])/2,(a[0][1]+a[1][1])/2];
  }
  sheet.addEventListener("pointerdown",e => {
    if (e.button === 2) {setTool(start ? "wire" : "select"); return;}
    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault(); sheet.focus({preventScroll:true}); sheet.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,point(e));
    if (pointers.size === 1) {gesture=e.button===1 || e.altKey; down=point(e);}
    if (pointers.size > 1) gesture=true;
    dragAt=midpoint();
  });
  sheet.addEventListener("pointermove",e => {
    const at=point(e);
    if (pointers.has(e.pointerId)) {
      pointers.set(e.pointerId,at);
      if (e.pointerType === "touch" && down && Math.hypot(at[0]-down[0],at[1]-down[1]) > 9) gesture=true;
      const next=midpoint();
      if (gesture && dragAt) {view.x+=next[0]-dragAt[0]; view.y+=next[1]-dragAt[1];}
      dragAt=next;
    }
    hover=grid(at); status(); paint();
  });
  function pointerEnd(e) {
    if (!pointers.delete(e.pointerId)) return;
    const finish = !pointers.size && !gesture && e.type === "pointerup" && e.button === 0;
    dragAt = pointers.size ? midpoint() : null;
    if (finish) pointAction(grid(point(e)));
    if (e.pointerType === "touch" && !pointers.size) {hover=null; status(); paint();}
  }
  sheet.addEventListener("pointerup",pointerEnd);
  sheet.addEventListener("pointercancel",pointerEnd);
  sheet.addEventListener("lostpointercapture",pointerEnd);
  sheet.addEventListener("pointerleave",() => {if (!pointers.size) {hover=null; status(); paint();}});
  sheet.addEventListener("contextmenu",e => e.preventDefault());
  sheet.addEventListener("wheel",e => {e.preventDefault(); zoom(e.deltaY < 0 ? 1.14 : 1/1.14,point(e));},{passive:false});
  new ResizeObserver(() => {
    const {width:w,height:h} = sheet.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (!w || !h) return;
    const resized = view.w !== w || view.h !== h;
    const previousWidth = view.w;
    Object.assign(view,{w,h,dpr});
    sheet.width = Math.round(w*dpr); sheet.height = Math.round(h*dpr);
    if (!ready || (resized && (w < 450) !== (previousWidth < 450))) fit();
    ready=true; paint();
  }).observe(sheet);

  function path(ctx, points) {ctx.beginPath(); ctx.moveTo(...points[0]); for (const point of points.slice(1)) ctx.lineTo(...point); ctx.stroke();}
  function circle(ctx, [x,y], radius, fill) {
    ctx.beginPath(); ctx.arc(x,y,radius,0,Math.PI*2); if (fill) ctx.fill(); else ctx.stroke();
  }
  function drawPart(ctx,p,map,scale,color,caption) {
    const s = library.get(p.Kind), [x,y] = map(origin(p));
    ctx.save(); ctx.translate(x,y); ctx.rotate(p.Turn*Math.PI/2); ctx.scale(scale,scale);
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = Math.max(.088,1.3/scale);
    const line = (a,b,c,d) => path(ctx,[[a,b],[c,d]]);
    const box = (a,b,w,h) => {ctx.save(); ctx.fillStyle="white"; ctx.fillRect(a,b,w,h); ctx.restore(); ctx.strokeRect(a,b,w,h);};
    if (s.power) {
      if (p.Kind === "ground") {line(0,0,0,1.1); line(-1,1.1,1,1.1); line(-.68,1.45,.68,1.45); line(-.3,1.8,.3,1.8);}
      else {line(0,0,0,-1.7); path(ctx,[[-.62,-1.1],[0,-1.72],[.62,-1.1]]);}
    } else if (s.module) {
      box(-s.halfWidth,-s.height,s.halfWidth*2,s.height*2);
      for (const [px,py,,name] of s.pins) {
        line(px,py,Math.sign(px)*s.halfWidth,py);
        if (caption && scale>=5) {
          ctx.font="1.02px Segoe UI, sans-serif"; ctx.textAlign=px<0?"left":"right";
          ctx.fillText(name,Math.sign(px)*(s.halfWidth-.43),py+.32);
        }
      }
    } else if (p.Kind.startsWith("header")) {
      box(-1.35,-s.height,2.7,2*s.height);
      for (const [,py] of s.pins) {circle(ctx,[0,py],.19,true); line(0,py,4,py);}
    } else if (p.Kind.startsWith("dip")) {
      box(-2,-s.height,4,2*s.height);
      ctx.beginPath(); ctx.arc(0,-s.height,.48,0,Math.PI); ctx.stroke();
      for (const [px,py] of s.pins) line(px/2,py,px,py);
    } else {
      line(-4,0,-1.65,0); line(1.65,0,4,0);
      switch (p.Kind) {
        case "resistor": case "fuse":
          box(-1.65,-.53,3.3,1.06);
          if (p.Kind === "fuse") line(-1.65,0,1.65,0);
          break;
        case "capacitor": case "polar":
          line(-1.65,0,-.42,0); line(.42,0,1.65,0); line(-.42,-1,-.42,1); line(.42,-1,.42,1);
          if (p.Kind === "polar") {line(-1.3,-.85,-.75,-.85); line(-1.025,-1.12,-1.025,-.58);}
          break;
        case "inductor":
          for (let i=0;i<4;i++) {ctx.beginPath(); ctx.ellipse(-1.65+(i+.5)*.825,0,.4125,.57,0,Math.PI,2*Math.PI); ctx.stroke();}
          break;
        case "diode": case "led":
          line(-1.65,0,-.87,0); line(.88,0,1.65,0);
          path(ctx,[[-.87,-.8],[.88,0],[-.87,.8],[-.87,-.8]]); line(.88,-.9,.88,.9);
          if (p.Kind === "led") for (const dx of [-.4,.4]) {
            line(dx,-.85,dx+.56,-1.5); path(ctx,[[dx+.14,-1.47],[dx+.56,-1.5],[dx+.57,-1.07]]);
          }
          break;
        case "switch":
          circle(ctx,[-1.47,0],.18,false); circle(ctx,[1.47,0],.18,false); line(-1.29,-.1,1.1,-.85);
          break;
      }
    }
    ctx.restore();
    if (!caption || scale < 6) return;
    const bold = Math.min(18,Math.max(9,scale*.77)), small = Math.min(15,Math.max(8,scale*.64)), font = "px Segoe UI, Malgun Gothic, sans-serif";
    ctx.fillStyle=color; ctx.font="bold "+bold+font; ctx.textAlign="center";
    if (s.power) {
      const [a,b]=rotate([0,p.Kind==="ground"?3:-3],p.Turn);
      ctx.fillText(s.power,x+a*scale,y+b*scale+bold/3); return;
    }
    const horizontal = p.Turn%2===0;
    const tx = horizontal ? x : x+2*scale;
    const ty = horizontal ? y-Math.max(s.height??1,p.Kind==="led"?1.75:1.3)*scale-bold : y-2;
    ctx.textAlign=horizontal?"center":"left"; ctx.fillText(p.Ref,tx,ty);
    ctx.font=small+font; ctx.fillText(p.Value,tx,ty+small+3);
    if (scale < 12) return;
    for (const pin of s.pins) {
      const [sx,sy]=map(pinAt(p,pin)), [dx,dy]=rotate([pin[0]>0?-.78:.78,0],p.Turn);
      ctx.textAlign=horizontal?"center":"right";
      ctx.fillText(pin[2],sx+dx*scale-(horizontal?0:4),sy+dy*scale+(horizontal?-4:small/3));
    }
  }
  function draw(ctx,map,scale,interactive) {
    const signal="#087764", selectedColor="#215ac5", ink="#213b44", active=interactive?chosen():null;
    ctx.lineCap="round"; ctx.lineJoin="round";
    for (const w of project.Wires) {
      ctx.strokeStyle=w===active?selectedColor:signal; ctx.lineWidth=w===active?3:1.8;
      path(ctx,ends(w).map(map));
    }
    if (scale < 2) return;
    ctx.fillStyle=signal;
    if (scale >= 4) {
      for (const at of report.dots) circle(ctx,map(at),3.3,true);
      ctx.lineWidth=1.35; ctx.strokeStyle="#ad651c";
      for (const at of report.open) circle(ctx,map(at),3.6,false);
    }
    for (const p of project.Parts) drawPart(ctx,p,map,scale,p===active?selectedColor:ink,true);
    for (const j of project.Junctions) {ctx.fillStyle=j===active?selectedColor:signal; circle(ctx,map(origin(j)),3.5,true);}
    if (scale < 6) return;
    ctx.font="bold "+Math.min(17,Math.max(9,scale*.75))+"px Segoe UI, Malgun Gothic, sans-serif";
    ctx.textAlign="left";
    for (const m of project.Labels) {
      const [x,y]=map(origin(m)), w=ctx.measureText(m.Name).width;
      ctx.fillStyle=ctx.strokeStyle=m===active?selectedColor:signal; ctx.lineWidth=1.6;
      path(ctx,[[x,y],[x+10,y-7],[x+15+w,y-7]]);
      ctx.fillText(m.Name,x+13,y-11);
    }
  }
  function paint() {
    if (!ready) return;
    g.setTransform(view.dpr,0,0,view.dpr,0,0);
    g.clearRect(0,0,view.w,view.h);
    const step = view.scale;
    if (underlay?.visible) {
      const [x,y] = screen([underlay.left,underlay.top]);
      g.save();
      g.globalAlpha = .34;
      g.drawImage(underlay.image,x,y,underlay.w*step,underlay.h*step);
      g.restore();
    }
    if (step >= 8) {
      const [a,b] = screen([0,0]);
      g.fillStyle="#cfddda";
      for (let x=(a%step+step)%step;x<view.w;x+=step)
        for (let y=(b%step+step)%step;y<view.h;y+=step) g.fillRect(x,y,1.25,1.25);
    }
    draw(g,screen,step,true);
    if (!hover || tool==="select" || gesture && pointers.size) return;
    const [x,y]=screen(hover);
    g.strokeStyle="#215ac5"; g.lineWidth=1.5;
    path(g,[[x-5,y],[x+5,y]]); path(g,[[x,y-5],[x,y+5]]);
    if (tool==="wire" && start) {
      const elbow=vertical?[start[0],hover[1]]:[hover[0],start[1]];
      g.setLineDash([5,4]); path(g,[start,elbow,hover].map(screen)); g.setLineDash([]);
    }
    if (step >= 2 && (tool==="part" || (tool==="move" && selection?.list==="Parts"))) drawPart(g,
      {Kind:tool==="part"?kind:chosen().Kind,Turn:tool==="part"?turn:chosen().Turn,X:hover[0],Y:hover[1]},screen,step,"#215ac5",false);
  }
  render();
  setLanguage(lang);
})();
