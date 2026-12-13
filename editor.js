"use strict";
(() => {
  const {symbols, library, empty, parse, check, real, netlist, bom, rotate, origin, ends, pinAt, equal, onWire} = Circuit;
  const $ = id => document.getElementById(id);
  const all = query => Array.from(document.querySelectorAll(query));
  const sheet = $("sheet"), g = sheet.getContext("2d");
  const copy = p => JSON.stringify(p);
  const starterProject = document.body.dataset.starterProject;
  const bundledProject=$("bundled-project");
  const projectVariant=bundledProject?.dataset.key??starterProject;
  const projectKey=projectVariant?"circuit-desk.project.v1.layout-v2."+projectVariant:"circuit-desk.project.v1";
  const languageKey = "circuit-desk.language";
  const storage = {
    get(key) {try {return localStorage.getItem(key);} catch {return null;}},
    set(key, val) {try {localStorage.setItem(key,val); return true;} catch {return false;}}
  };
  const words = {
    boardFrame:["기판 구역","Board area"], frameEdit:["이름·크기 편집","Edit name and size"],
    frameName:["구역 이름","Area name"], frameWidth:["너비 (눈금)","Width (grid units)"],
    frameHeight:["높이 (눈금)","Height (grid units)"], frameGrid:["만능기판 점 표시","Show perfboard dots"],
    frameStart:["기판 구역의 첫 모서리를 누르세요.","Click the first corner of the board area."],
    frameEnd:["반대쪽 모서리를 누르세요.","Click the opposite corner."],
    frameInvalid:["이름과 작업 영역 안의 크기(최소 4×4)를 확인하세요.","Enter a name and keep the area inside the workspace, at least 4×4."],
    frameLimit:["기판 구역은 최대 100개입니다.","A drawing can contain at most 100 board areas."],
    cable:["커넥터 결선","Connector wiring"], cableFrom:["첫 커넥터","First connector"], cableTo:["두 번째 커넥터","Second connector"],
    cableHelp:["핀 수가 같은 좌·우 커넥터를 마주 보게 배치하세요. 같은 번호끼리 개별 배선으로 잇습니다.","Place matching left- and right-facing headers opposite each other. Equal pin numbers are wired individually."],
    cableSize:["서로 다른 두 커넥터를 선택하고 핀 수를 맞추세요.","Select two different connectors with equal pin counts."],
    cableFacing:["핀의 방향과 순서가 맞도록 좌·우 커넥터를 배치하세요.","Use opposite-facing headers with pins in matching order."],
    cableSpace:["높이가 다른 커넥터 사이에 더 넓은 공간이 필요합니다.","Leave more space between headers at different heights."],
    cableBlocked:["배선 경로가 기존 단자 또는 배선 끝과 겹칩니다. 위치를 조정하거나 수동으로 연결하세요.","The path touches a terminal or wire end. Reposition the headers or wire them manually."],
    cableConflict:["연결하면 서로 다른 네트 이름이 합쳐집니다.","These connections would merge different named nets."],
    cableDone:["커넥터 결선을 추가했습니다.","Connector wires added."],
    moveObject:["이동할 부품, 배선 또는 기판 구역을 선택하세요.","Select a part, wire or board area to move."],
    pan:["화면 이동","Pan"], panHint:["드래그해 회로도 화면을 움직이세요. Ctrl+휠로 확대·축소합니다.","Drag to pan the sheet. Ctrl+wheel zooms."],
    netTrace:["연결 강조","Highlight net"], allSignals:["모든 연결","All nets"], netPins:["{0} · {1}개 핀","{0} · {1} pins"], netFit:["연결 보기","Fit net"],
    pcbOpen:["3D PCB","3D PCB"], pcbDemo:["3D 예제","3D example"], pcbPng:["PNG 저장","Save PNG"], pcbClose:["회로도로 돌아가기","Back to schematic"],
    pcbCanvas:["3D 기판 캔버스","3D board canvas"], pcbCount:["부품 {0}개 · 연결 {1}개 · 미배선 {2}개","{0} parts · {1} routed · {2} unrouted"],
    pcbLeft:["↶ 기판 90°","↶ Board 90°"], pcbRight:["↷ 기판 90°","↷ Board 90°"], pcbSpin:["자동 회전","Auto-rotate"],
    pcbOrbit:["기본 각도","Reset view"], pcbTop:["윗면 보기","Top view"], pcbBottom:["뒷면 보기","Bottom view"], pcbRoutes:["배선 보기","Trace view"],
    pcbLayers:["배선 레이어","Trace layers"], pcbBoth:["앞·뒷면","Both layers"], pcbFront:["앞면","Front"], pcbBack:["뒷면","Back"],
    pcbWiringOnly:["배선만 보기","Wiring only"],
    pcbAllNets:["모든 네트","All nets"], pcbFlow:["경로 애니메이션","Animate paths"], pcbPlacement:["부품 배치","Placement"],
    pcbMove:["끌어서 이동","Drag to move"], pcbHint:["끌어서 회전하고 휠로 확대합니다. 뒷면 보기에서 하부 패드와 배선을 확인합니다.","Drag to orbit or scroll to zoom. Use Bottom view to inspect underside pads and traces."],
    pcbPreview:["패키지와 배선은 개략 미리보기입니다. 경로 움직임은 연결 표시이며 전기 시뮬레이션은 지원하지 않습니다.","Packages and traces are approximate. The animation shows connections without simulating the circuit."],
    pcbEmpty:["회로도에 부품을 넣거나 3D 예제를 여세요.","Add parts to the schematic or open the 3D example."],
    pcbBadPosition:["X와 Y는 0~420 사이의 정수로 입력하세요.","Use whole numbers from 0 to 420 for X and Y."],
    pcbOmitted:["미리보기에서 부품 {0}개가 생략되었습니다.","Preview omitted {0} parts."],
    pcbOverlap:["부품 {0}쌍의 배치가 겹칩니다.","{0} pairs of parts overlap."],
    pcbIncomplete:["점선으로 표시된 미배선 연결이 {0}개 있습니다.","Dashed lines mark {0} unrouted connections."],
    pcbSaved:["3D 기판 이미지를 저장했습니다.","3D board image saved."],
    subtitle:["PCB 회로도 편집기","PCB schematic editor"], new:["새 작업","New"], open:["열기","Open"], save:["저장","Save"],
    scan:["스캔 가져오기","Trace scan"], scanOverlay:["스캔 원본 표시 전환","Toggle scan image"], scanOn:["스캔 원본 ON","Scan image ON"], scanOff:["스캔 원본 OFF","Scan image OFF"], scanOverlayEmpty:["먼저 JPG·PNG·PDF를 가져오세요","Import a JPG, PNG or PDF first"],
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
    manageSymbols:["라이브러리 관리","Manage library"],
    simulate:["시뮬레이터 · 스코프","Simulator · Scope"], share:["온라인 QR","Online QR"],
    wireView:["연속 배선 보기","Continuous wiring"], wireViewHint:["선을 클릭해 연결을 강조합니다. 연속 배선 보기를 끄면 원래 회로도를 편집할 수 있습니다.","Click a line to highlight the connection. Turn continuous wiring off to edit the original schematic."],
    espPinOne:["Ai-Thinker ESP32-S 모듈의 1번은 GND입니다. 모듈 윗면에서 안테나를 위로 두면 왼쪽 맨 위 패드입니다.","Ai-Thinker ESP32-S pin 1 is GND. Viewed from above with the antenna up, it is the uppermost pad on the left."],
    profiles:["부품 분야","Symbol category"], templates:["분야별 예제","Starter circuits"],
    templateLoaded:["{0} 예제를 열었습니다. 선택한 기기의 핀과 풋프린트를 확인하세요.","Opened {0}. Verify the pin mapping and footprint for your hardware."],
    fiveAtGpio:["{0} · {1}번 핀이 5V 네트에 연결됨","{0} · Pin {1} is connected to a 5 V net"],
    mixedRails:["3.3V와 5V가 같은 네트에 연결됨 · {0}","3.3 V and 5 V rails are tied together · {0}"],
    openExample:["LED 예제 열기","Open LED example"], fit:["전체 보기","Fit"], zoomOut:["축소","Zoom out"], zoomIn:["확대","Zoom in"],
    partConnections:["핀별 연결","Pin connections"], netAndTargets:["네트 · 연결 대상","Net and endpoints"],
    connectionGuide:["연결 가이드","Connection guides"], connectionNote:["점선은 같은 이름의 네트로 이어진 핀을 나타냅니다.","Dashed guides connect endpoints joined by net name."],
    noTarget:["다른 연결 대상 없음","No other endpoint"], scopePanel:["스코프","Scope"],
    partHighlight:["{0} · {1}개 네트 강조","{0} · {1} nets highlighted"],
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
    selectHint:["선 클릭: 연결 강조 · 드래그·휠: 화면 이동 · Ctrl+휠: 확대·축소","Click a wire to highlight · Drag or scroll to pan · Ctrl+wheel to zoom"],
    partHint:["{0} · 클릭해 배치 · R로 회전","{0} · Click to place · R to rotate"],
    wireHint:["배선의 시작점을 클릭하세요.","Click a wire start point."],
    endHint:["끝점을 클릭하세요. 배선 버튼을 다시 누르거나 Tab으로 꺾임을 바꾸세요.","Click the end. Press Wire again or Tab to flip the bend."],
    labelHint:["격자점을 클릭해 네트 이름을 입력하세요. 같은 이름은 연결됩니다.","Choose an anchor. Matching net names connect electrically."],
    junctionHint:["배선 위를 클릭해 접점을 추가하세요. 중간에서 교차하는 배선은 접점으로 연결됩니다.","Click a wire to add a junction. A junction connects crossing wires."],
    needWire:["배선 위의 격자점을 클릭하세요.","Choose a grid point on a wire."],
    moveHint:["옮길 위치를 클릭하세요. 부품을 옮긴 뒤 핀 배선을 확인하세요.","Click a new position. Check the pin wiring after moving a part."],
    moveWireHint:["배선을 옆으로 끌거나 새 위치를 클릭하세요. 연결점은 유지합니다.","Drag the wire sideways or click a new position. Existing connection points are kept."],
    wireMoveConflict:["이 위치에서는 다른 배선과 닿습니다. 위치를 바꿔 주세요.","This position would touch a different connection. Choose another position."],
    rotateConnectedWire:["연결된 배선은 옆으로 이동할 수 있습니다. 방향을 바꾸려면 배선을 다시 그리세요.","Connected wires can slide sideways. Redraw the segment to change its direction."],
    wireBounds:["배선이 편집 범위를 벗어납니다.","The wire would leave the editable area."],
    pickPart:["먼저 부품 또는 배선 한 구간을 선택하세요.","Select a component or wire segment first."], example:["5V 전원에서 저항을 거쳐 LED에 연결하는 예제입니다.","A 5 V supply powers the LED through a series resistor."],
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
  let project=bundledProject?parse(bundledProject.textContent):starterProject?CircuitProfiles.starter(starterProject,Circuit):empty();
  let filename=bundledProject?.dataset.filename??
    (starterProject==="esp32-audio"?"ESP32-S-VoiceMemo.cdesk":starterProject==="led-lab"?"LED-Lab.cdesk":"");
  let baseline=copy(project);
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
  let frameStart = null, pendingFrame = null;
  let selectedNet="", spacePan=false, pinchSpan=0, labelHits=[];
  let continuous=starterProject==="esp32-audio", wireDiagram=null, previousView=null;
  const undo = [], redo = [], pointers = new Map();
  let view = {w:0,h:0,scale:18,x:0,y:0,dpr:1}, dragAt = null, gesture = false, down = null, objectDrag = null;
  const dirty = () => baseline !== copy(project);
  const name = () => filename || t("untitled");
  const fileStem = () => (filename ? filename.replace(/\.cdesk$/i,"") : "Circuit Desk").slice(0,122);
  const symbolName = s => s[lang];
  const chosen = () => selection && project[selection.list]?.[selection.index];
  let guideEnabled=true;
  function pinConnections(part) {
    const nets=new Map(report.nets.map(net=>[net.name,net]));
    return library.get(part.Kind).pins.map(pin=>{
      const at=pinAt(part,pin), key=String(at), net=report.atNet.get(key), island=report.islandAt.get(key);
      const targets=(nets.get(net)?.terms??[]).filter(end=>end.ref!==part.Ref||end.pin!==pin[2]);
      return {pin,at,island,net,targets};
    });
  }
  const pickedPart=()=>selection?.list==="Parts"?chosen():null;
  function guideTargets(from) {
    const nearest=new Map();
    const distance=to=>Math.hypot(to.at[0]-from.at[0],to.at[1]-from.at[1]);
    for(const end of from.targets){
      const island=report.islandAt.get(String(end.at));
      if(island!==from.island&&(!nearest.has(island)||distance(end)<distance(nearest.get(island))))nearest.set(island,end);
    }
    return nearest.values();
  }
  function setNotice(key,...args) {notice = [key,args]; status();}
  function persist() {
    if (!storage.set(projectKey,JSON.stringify({document:copy(project), filename, baseline}))) setNotice("storageError");
  }
  function status() {
    const hint = notice ?? (
      tool === "part" ? ["partHint",[symbolName(library.get(kind))]] :
      tool === "wire" ? [start ? "endHint" : "wireHint",[]] :
      tool === "frame" ? [frameStart ? "frameEnd" : "frameStart",[]] :
      [({select:"selectHint", hand:"panHint", label:"labelHint", junction:"junctionHint", move:selection?.list==="Wires"?"moveWireHint":"moveHint"})[tool],[]]);
    $("status").textContent = continuous&&!notice?t("wireViewHint"):t(hint[0],...hint[1]);
    $("coords").textContent = hover ? "X " + hover[0] + "   Y " + hover[1] : "";
  }
  function heading() {
    $("project-name").textContent = name() + (dirty() ? "  •" : "");
    $("project-name").title = name();
    $("start-sample").hidden = !!underlay || Object.values(project).some(v => Array.isArray(v) && v.length) || tool !== "select";
    const scanVisible=!!underlay?.visible&&!continuous;
    $("underlay").disabled = !underlay;
    $("underlay").textContent = t(scanVisible ? "scanOn" : "scanOff");
    $("underlay").title = t(underlay ? "scanOverlay" : "scanOverlayEmpty");
    $("underlay").setAttribute("aria-pressed",scanVisible);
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
    renderLibrary(); renderInspector(true); renderNets(); heading(); status(); boardView.translate(); releaseTools.relabel();
  }
  function renderLibrary() {
    const query = $("search").value.trim().toLowerCase(), items = [];
    for (const s of [...symbols,...symbolEditor.items().map(item=>library.get(item.key))]) {
      const group=s.category??"basic";
      if (category!=="all" && group!==category && !(category==="boards" && (s.connector || s.key==="dip28")) &&
          !(group==="shared" && ["esp","pi"].includes(category))) continue;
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
    const symbol = part && library.get(item.Kind), realPart = part && !symbol.power, frame = selection?.list === "Frames";
    $("frame-edit").hidden = !frame;
    $("selection").textContent = part ? symbolName(symbol) : label ? t("label") : frame ? item.Name : item ?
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
    $("part-connections").hidden = !part;
    $("connection-note").hidden = !guideEnabled;
    $("connection-guide").setAttribute("aria-pressed",guideEnabled);
    $("pin-one-note").hidden = !symbol?.pinOne;
    $("pin-rows").replaceChildren(...(part ? pinConnections(item).map(from => {
      const {pin,net,targets}=from;
      const row=document.createElement("tr"), info=row.insertCell();
      info.textContent=pin[2]+(pin[3]?" · "+pin[3]:"");
      const destinations=row.insertCell(), name=document.createElement(net?"button":"span");
      name.textContent=net||t("openPin");
      if(net){
        name.type="button";name.className="net-link";
        name.dataset.pinNet=net;
        name.setAttribute("aria-pressed",selectedNet===net);
      }
      destinations.append(name);
      const peers=document.createElement("div");peers.className="connection-targets";
      for(const end of targets){
        const peer=document.createElement("button");peer.type="button";peer.className="peer-link";
        peer.dataset.partRef=end.ref;peer.dataset.pinNet=net;peer.textContent=end.ref+"."+end.pin;
        peers.append(peer);
      }
      if(!targets.length)peers.textContent=t("noTarget");
      destinations.append(peers);
      return row;
    }) : []));
    $("counts").textContent = t("counts", real(project).length,report.nets.length, report.issues.length);
    const issues = report.issues.length ? report.issues : [[project.Parts.length ? "noIssues" : "empty"]];
    $("issues").replaceChildren(...issues.map(([key,...args]) => {
      const li=document.createElement("li"), text=t(key,...args);
      const target=["missing","unconnected","fiveAtGpio"].includes(key)?args[0]:"";
      if(target){
        const button=document.createElement("button");
        button.type="button";button.textContent=text;
        button.dataset.partRef=target;
        if(key!=="missing")button.dataset.partPin=args[1];
        li.append(button);
      }else li.textContent=text;
      if(!report.issues.length)li.className="ok";
      return li;
    }));
  }
  function controls() {
    sheet.style.cursor=objectDrag?.active?"move":gesture&&pointers.size?"grabbing":spacePan||tool==="hand"?"grab":tool==="select"?"default":"crosshair";
    all("[data-tool]").forEach(e => e.setAttribute("aria-pressed",e.dataset.tool === tool));
    all(".symbol").forEach(e => e.setAttribute("aria-pressed",tool === "part" && e.dataset.kind === kind));
    for (const [action,disabled] of Object.entries({undo:!undo.length, redo:!redo.length, delete:!chosen()}))
      document.querySelector('[data-action="'+action+'"]').disabled = disabled;
    document.querySelector('[data-action="wire-view"]').setAttribute("aria-pressed",continuous);
  }
  function describeNet() {
    const net=report.nets.find(item=>item.name===selectedNet), area=$("net-description");
    const part=pickedPart();
    area.textContent=selectedNet?t("netPins",selectedNet,net?.terms.length??0):
      part?t("partHighlight",part.Ref,new Set(pinConnections(part).map(pin=>pin.net).filter(Boolean)).size):"";
    area.title=net?.terms.map(term=>term.ref+"."+term.pin).join(", ")??"";
    $("net-trace").value=selectedNet;
    $("net-fit").hidden=!selectedNet;
  }
  function renderNets() {
    const nets=[...new Set([...report.nets.map(n=>n.name),...report.atNet.values()])].sort();
    if(!nets.includes(selectedNet))selectedNet="";
    $("net-trace").replaceChildren(new Option(t("allSignals"),""),...nets.map(name=>new Option(name,name)));
    $("net-trace").disabled=!nets.length;
    describeNet();
  }
  function render(preserve = false, resetBoard = false) {wireDiagram=null;heading(); controls(); renderInspector(preserve); renderNets(); status(); paint(); boardView.rebuild(resetBoard); releaseTools.sync();}
  function setTool(next) {
    if(continuous&&next!=="select"&&next!=="hand")setContinuous(false);
    tool=next; start=null; frameStart=null; notice=null; heading(); controls(); status(); paint();
  }
  function setContinuous(next) {
    continuous=next;
    if(next){
      previousView={x:view.x,y:view.y,scale:view.scale};
      selection=null;tool="select";start=null;fit();
    }else if(previousView){Object.assign(view,previousView);previousView=null;}
    else fit();
    render();
  }
  function change(action) {
    const before = copy(project); action();
    Circuit.syncSymbols(project);
    if(project.Board) {
      const ids=new Set(project.Parts.map(part=>part.Id));
      project.Board.Placement=project.Board.Placement.filter(item=>ids.has(item.Id));
    }
    if (copy(project) !== before) {
      undo.push(before); if (undo.length > 40) undo.shift(); redo.length = 0;
      report = check(project); notice = null; persist();
    }
    render();
  }
  function history(from,to) {
    if (!from.length) return;
    to.push(copy(project)); project = parse(from.pop()); selection = null;
    report = check(project); selectedNet=""; setTool("select"); persist(); render();
  }
  function replace(doc, title, isExample = false) {
    project = doc; filename = title; baseline = isExample ? copy(empty()) : copy(doc); underlay = null;
    continuous=false;wireDiagram=null;previousView=null;
    report = check(project); selection = null; selectedNet=""; undo.length = 0; redo.length = 0;
    setTool("select"); fit(); persist(); render(false,true);
  }
  function clearAllowed() {return !dirty() || confirm(t("replace"));}
  function pick(list, test) {
    const index = project[list]?.findLastIndex(test) ?? -1;
    return index < 0 ? null : {list,index};
  }
  function hit(at,pixel) {
    const legend=pixel&&labelHits.find(({box:[x,y,w,h]})=>pixel[0]>=x&&pixel[0]<=x+w&&pixel[1]>=y&&pixel[1]<=y+h);
    return (legend?{list:"Labels",index:legend.index}:null) ??
      pick("Labels",m => equal(at, origin(m))) ?? pick("Junctions",m => equal(at,origin(m))) ??
      pick("Parts",p => {
        const [x,y] = rotate([at[0]-p.X, at[1]-p.Y],(4-p.Turn)%4);
        const symbol = library.get(p.Kind);
        return Math.abs(x) <= (symbol.halfWidth ?? 2) && Math.abs(y) <= (symbol.height ?? 1);
      }) ?? pick("Wires",w => {
        if(onWire(at,w))return true;
        if(!pixel)return false;
        const [[x,y],[a,b]]=ends(w).map(screen);
        const [u,v]=pixel;
        return Math.hypot(u-Math.max(Math.min(x,a),Math.min(u,Math.max(x,a))),
          v-Math.max(Math.min(y,b),Math.min(v,Math.max(y,b))))<=6;
      }) ?? pick("Frames",f => at[0]>=f.X && at[0]<=f.X+f.W && at[1]>=f.Y && at[1]<=f.Y+f.H);
  }
  function flip() {vertical = !vertical; paint();}
  function pointAction(at,pixel) {
    if(tool==="hand")return;
    if(continuous){
      const line=getWireDiagram().lanes.find(lane=>at[1]>=lane.top&&at[1]<lane.top+lane.height&&at[0]>=-2&&at[0]<=130);
      selectedNet=line?.name??"";renderNets();paint();return;
    }
    if (tool === "select") {
      selection = hit(at,pixel); notice = null;
      const item=chosen();
      selectedNet=selection?.list==="Wires"?(report.wireNames.get(item)??""):
        selection?.list==="Labels"||selection?.list==="Junctions"?(report.atNet.get(String(origin(item)))??""):"";
      render();
      if (selectedNet) releaseTools.probe(selectedNet);
      return;
    }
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
    if (tool === "move") {commitMove(at);return;}
    if (tool === "frame") {
      if ((project.Frames?.length ?? 0)>=100) return setNotice("frameLimit");
      if (!frameStart) {frameStart=at;status();paint();return;}
      const X=Math.min(frameStart[0],at[0]), Y=Math.min(frameStart[1],at[1]);
      const W=Math.abs(frameStart[0]-at[0]), H=Math.abs(frameStart[1]-at[1]);
      if (W<4 || H<4) return setNotice("frameInvalid");
      openFrame({X,Y,W,H,Name:"",Grid:false},null);
      return;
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
    change(() => {project[selection.list].splice(selection.index,1);if (!project.Frames?.length) delete project.Frames;
      selection=null; if (tool === "move") tool="select";});
  }
  function applyWireEdit(coordinate,turnWire=false) {
    const result=Circuit.editWire(project,selection.index,coordinate,turnWire,report);
    if(result.error){setNotice(result.error);return false;}
    if(!result.unchanged)change(()=>{
      project.Wires=result.wires;
      selection={list:"Wires",index:result.selected};
    });
    return true;
  }
  function commitMove(at) {
    const item=chosen();
    if(!item)return;
    if(selection.list==="Wires"){
      if(!applyWireEdit(at[item.X1===item.X2?0:1]))return;
    }else if(selection.list==="Frames"){
      const frame={...item,X:at[0],Y:at[1]};
      if(!BoardDiagrams.validFrame(frame,Circuit.validText))return setNotice("frameInvalid");
      if(item.X!==at[0]||item.Y!==at[1])change(()=>Object.assign(item,frame));
    }else if(selection.list==="Parts"&&(item.X!==at[0]||item.Y!==at[1])){
      change(()=>{[item.X,item.Y]=at;});
    }
    setTool("select");
  }
  function turnPart() {
    if (tool === "part") {turn=(turn+1)%4; paint(); return;}
    if(selection?.list==="Wires"){applyWireEdit(null,true);return;}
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
        ctx.font="12px Segoe UI, sans-serif";ctx.fillStyle="#38545a";ctx.textAlign="left";
        ctx.fillText("© Evergreen26 · v0.91 Beta",8,image.height-7);
        data = await new Promise(resolve => image.toBlob(resolve,"image/png"));
        if (!data) return setNotice("exportError");
      }
      if (await window.circuitTransport.save(data,file,lang)) setNotice("exportDone");
    } catch {setNotice("exportError");}
    finally {fileOperation = false;}
  }
  function openFrame(frame, index) {
    pendingFrame={frame,index};
    $("frame-name").value=frame.Name;
    $("frame-width").value=frame.W;
    $("frame-height").value=frame.H;
    $("frame-grid").checked=frame.Grid;
    $("frame-name").setCustomValidity("");
    $("frame-dialog").showModal();
    $("frame-name").focus();
  }
  function openCable() {
    const connectors=project.Parts.filter(part=>library.get(part.Kind).connector);
    if (connectors.length<2) return setNotice("cableSize");
    for (const id of ["cable-from","cable-to"]) {
      $(id).replaceChildren(...connectors.map(part=>new Option(part.Ref+" · "+symbolName(library.get(part.Kind)),part.Id)));
    }
    $("cable-to").selectedIndex=1;
    $("cable-error").textContent="";
    $("cable-dialog").showModal();
  }
  for (const id of ["frame-name","frame-width","frame-height"]) {
    $(id).addEventListener("input",()=>$("frame-name").setCustomValidity(""));
  }
  $("frame-form").addEventListener("submit",e=>{
    e.preventDefault();
    const {frame,index}=pendingFrame;
    const next={...frame,Name:$("frame-name").value.trim(),W:$("frame-width").valueAsNumber,
      H:$("frame-height").valueAsNumber,Grid:$("frame-grid").checked};
    if (!BoardDiagrams.validFrame(next,Circuit.validText)) {
      $("frame-name").setCustomValidity(t("frameInvalid"));$("frame-name").reportValidity();
      return;
    }
    $("frame-dialog").close();
    setTool("select");
    change(()=>{
      const frames=(project.Frames??=[]);
      const i=index??frames.length;
      frames[i]=next;
      selection={list:"Frames",index:i};
      selectedNet="";
    });
    sheet.focus({preventScroll:true});
  });
  $("frame-dialog").addEventListener("close",()=>{frameStart=null; pendingFrame=null; status();paint();});
  $("cable-form").addEventListener("submit",e=>{
    e.preventDefault();
    const [a,b]=["cable-from","cable-to"].map(id=>project.Parts.find(p=>p.Id===$(id).value));
    let wires;
    try {wires=BoardDiagrams.cable(project,a,b,Circuit);}
    catch (error) {$("cable-error").textContent=t(Object.hasOwn(words,error.message)?error.message:"cableBlocked");return;}
    $("cable-dialog").close();
    setTool("select");
    change(()=>{project.Wires.push(...wires);selection=null;selectedNet="";});
    setNotice("cableDone");sheet.focus({preventScroll:true});
  });
  const actions = {
    new: () => {if (!fileOperation && clearAllowed()) replace(empty(),"");},
    open: () => {if (!fileOperation && clearAllowed()) $("file").click();}, save, scan: importScan, delete: remove, rotate: turnPart,
    board:()=>boardView.open(),
    simulate:()=>releaseTools.openSim(selectedNet), share:()=>releaseTools.openQR(),
    "wire-view":()=>setContinuous(!continuous),
    underlay: () => {
      if(!underlay)return;
      if(continuous){underlay.visible=true;actions["wire-view"]();return;}
      underlay.visible=!underlay.visible;heading();paint();
    },
    move: () => {if (["Parts","Wires","Frames"].includes(selection?.list)) setTool("move"); else setNotice("moveObject");},
    cable: openCable,
    "cable-cancel": () => $("cable-dialog").close(),
    "frame-edit": () => {if (selection?.list==="Frames") openFrame(chosen(),selection.index);},
    "frame-cancel": () => $("frame-dialog").close(),
    undo: () => history(undo,redo), redo: () => history(redo,undo),
    sample: () => {if (!fileOperation && clearAllowed()) {replace(CircuitProfiles.starter("led-lab",Circuit),"LED-Lab.cdesk",true); setNotice("example");}},
    fit: () => {fit(); paint();}, plus: () => zoom(1.22), minus: () => zoom(1/1.22),
    net: () => exportFile("net"), csv: () => exportFile("csv"), png: () => exportFile("png")
  };
  document.addEventListener("click",e => {
    const button = e.target.closest("button");
    if (!button) return;
    const {lang:next,kind:symbol,tool:mode,action,starter} = button.dataset;
    if (next) {setLanguage(next); return;}
    if (symbol) {if (kind !== symbol) turn=0; kind=symbol; setTool("part"); setPanel(""); sheet.focus({preventScroll:true});}
    if(button.dataset.panel) {
      const pane=button.dataset.panel, current=document.querySelector("main").dataset.openPanel;
      setPanel(current===pane?"":pane);
    }
    if (mode) {if (mode === "wire" && tool === "wire" && start) flip(); else setTool(mode); sheet.focus({preventScroll:true});}
    if (action) actions[action]();
    if (starter && !fileOperation && clearAllowed()) {
      $("starters").open=false;
      replace(CircuitProfiles.starter(starter,Circuit), "", true);
      if(starter!=="sample") {
        category=starter==="esp32-audio"?"esp":starter==="board-diagrams"?"boards":starter; $("profile").value=category; renderLibrary();
      }
      if(starter==="esp32-audio")setContinuous(true);
      const title=CircuitProfiles.starters.find(item=>item[0]===starter)[lang==="en"?2:1];
      setNotice("templateLoaded",title);
    }
  });
  $("search").addEventListener("input",renderLibrary);
  function setPanel(pane) {
    document.querySelector("main").dataset.openPanel=pane;
    all("[data-panel]").forEach(b=>b.setAttribute("aria-expanded",b.dataset.panel===pane));
  }
  function locatePart(ref,net,pinNumber) {
    const index=project.Parts.findIndex(p=>p.Ref===ref);
    if(index<0)return;
    if(continuous)setContinuous(false);
    selection={list:"Parts",index};
    tool="select";start=null;frameStart=null;notice=null;
    const part=chosen(), points=pinConnections(part);
    selectedNet=net||points.find(from=>from.pin[2]===pinNumber)?.net||"";
    const [x,y]=screen([part.X,part.Y]);
    if(x<24||y<24||x>view.w-24||y>view.h-24){view.x+=view.w/2-x;view.y+=view.h/2-y;}
    render();
    sheet.focus({preventScroll:true});
    if(selectedNet)releaseTools.probe(selectedNet);
  }
  function followConnection(event) {
    const button=event.target.closest("button");
    if(!button)return;
    const {partRef,pinNet,partPin}=button.dataset;
    if(partRef){locatePart(partRef,pinNet,partPin);return;}
    if(pinNet){
      selectedNet=selectedNet===pinNet?"":pinNet;
      $("pin-rows").querySelectorAll(".net-link").forEach(el=>el.setAttribute("aria-pressed",el.dataset.pinNet===selectedNet));
      describeNet();paint();
      if(selectedNet)releaseTools.probe(selectedNet);
    }
  }
  $("pin-rows").addEventListener("click",followConnection);
  $("issues").addEventListener("click",followConnection);
  $("connection-guide").onclick=()=>{
    guideEnabled=!guideEnabled;
    $("connection-guide").setAttribute("aria-pressed",guideEnabled);
    $("connection-note").hidden=!guideEnabled;
    paint();
  };
  $("net-trace").addEventListener("change",e=>{selectedNet=e.target.value;selection=null;render();if(selectedNet)releaseTools.probe(selectedNet);});
  $("net-fit").addEventListener("click",()=>{
    if(continuous){
      const lane=getWireDiagram().lanes.find(lane=>lane.name===selectedNet);
      if(lane){fit({left:-3,top:lane.top-4,w:134,h:lane.height+8});paint();}
      sheet.focus({preventScroll:true});return;
    }
    const points=[...report.atNet].filter(([,n])=>n===selectedNet).map(([p])=>p.split(",").map(Number));
    if(!points.length)return;
    fit(viewBounds(points,8));paint();sheet.focus({preventScroll:true});
  });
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
    if (e.defaultPrevented || e.target.closest("#simulation-dialog") || $("label-dialog").open || $("frame-dialog").open || $("cable-dialog").open || $("symbol-dialog").open || $("share-dialog").open ||
        e.target.matches("input, textarea, select, [contenteditable]")) return;
    const key = e.key.toLowerCase();
    if(boardView.isOpen()&&!e.ctrlKey&&!e.metaKey)return;
    if (e.ctrlKey || e.metaKey) {
      const action = ({s:"save",o:"open",z:e.shiftKey?"redo":"undo",y:"redo"})[key];
      if (action) {e.preventDefault(); actions[action]();}
      return;
    }
    if (e.altKey || e.target !== sheet && (key === " " || key === "tab")) return;
    if(key===" "&&e.target===sheet){
      e.preventDefault(); spacePan=true; controls(); return;
    }
    if(key.startsWith("arrow")&&e.target===sheet){
      const delta=e.shiftKey?125:42;
      view.x+=key==="arrowleft"?delta:key==="arrowright"?-delta:0;
      view.y+=key==="arrowup"?delta:key==="arrowdown"?-delta:0;
      e.preventDefault();paint();return;
    }
    const mode = ({v:"select",h:"hand",p:"part",w:"wire",l:"label",j:"junction",b:"frame"})[key];
    const action = ({m:"move",r:"rotate",f:"fit",delete:"delete"})[key];
    if (mode) {e.preventDefault(); if (key === "w" && tool === "wire" && start) flip(); else setTool(mode);}
    else if (action) {e.preventDefault(); actions[action]();}
    else if (key === "escape") {setPanel("");if (start) setTool("wire"); else if (tool !== "select") setTool("select"); else {selection=null; selectedNet=""; render();}}
    else if (key === "tab" && tool === "wire" && start) {e.preventDefault(); flip();}
  });
  function resetPan(){spacePan=false;controls();}
  document.addEventListener("keyup",e=>{if(e.key===" "&&spacePan)resetPan();});
  window.addEventListener("blur",resetPan);

  const getWireDiagram=()=>wireDiagram??=WireView.layout(report,project,Circuit);
  function drawingBounds() {
    if(continuous)return getWireDiagram().bounds;
    const points = project.Parts.flatMap(p => {
      const s=library.get(p.Kind), pins=s.pins.map(pin=>pinAt(p,pin));
      if(s.graphics)for(const x of [-s.halfWidth,s.halfWidth])for(const y of [-s.height,s.height])pins.push(pinAt(p,[x,y]));
      return [origin(p),...pins];
    })
      .concat(project.Wires.flatMap(ends),project.Junctions.map(origin),
        (project.Frames??[]).flatMap(({X,Y,W,H})=>[[X,Y],[X+W,Y+H]]),
        project.Labels.flatMap(m => [origin(m),[m.X+Math.min(48,m.Name.length*0.65+2),m.Y]]));
    if (!points.length) return underlay ? {left:underlay.left,top:underlay.top,w:underlay.w,h:underlay.h} : {left:-14,top:-10,w:28,h:20};
    return viewBounds(points,5);
  }
  function viewBounds(points,padding) {
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const [x,y] of points){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
    return {left:x0-padding,top:y0-padding,w:x1-x0+2*padding,h:y1-y0+2*padding};
  }
  function fit(b=drawingBounds()) {
    view.scale = Math.max(.007,Math.min(25,(view.w-28)/b.w,(view.h-100)/b.h));
    view.x = -(b.left+b.w/2)*view.scale; view.y = -(b.top+b.h/2)*view.scale+16;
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
  function dragTarget(editing,at) {
    return editing.origin.map((value,i)=>clamp(value+at[i]-editing.at[i]));
  }
  function midpoint() {
    const a = Array.from(pointers.values());
    return a.length === 1 ? a[0] : [(a[0][0]+a[1][0])/2,(a[0][1]+a[1][1])/2];
  }
  function span() {
    const [a,b]=pointers.values();
    return a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):0;
  }
  sheet.addEventListener("pointerdown",e => {
    if (e.button === 2) {setTool(start ? "wire" : "select"); return;}
    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault(); sheet.focus({preventScroll:true}); sheet.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,point(e));
    if(e.pointerType==="touch"&&pointers.size>2){pointers.delete(e.pointerId);return;}
    if(pointers.size===1){
      gesture=e.button===1||e.altKey||spacePan||tool==="hand";down=point(e);
      objectDrag=null;
      if(!gesture&&!continuous&&(tool==="select"||tool==="move")){
        const at=grid(down), target=tool==="move"?selection:hit(at,down);
        if(["Parts","Wires","Frames"].includes(target?.list)&&(target.list!=="Frames"||tool==="move")){
          const item=project[target.list][target.index];
          const origin=target.list==="Wires"?[item.X1,item.Y1]:[item.X,item.Y];
          objectDrag={target,origin,at,active:false};
        }
      }
    }
    if(pointers.size>1){gesture=true;objectDrag=null;}
    dragAt=midpoint();
    pinchSpan=span();controls();
  });
  sheet.addEventListener("pointermove",e => {
    const at=point(e);
    if (pointers.has(e.pointerId)) {
      pointers.set(e.pointerId,at);
      if(down&&Math.hypot(at[0]-down[0],at[1]-down[1])>(e.pointerType==="touch"?8:5)){
        if(objectDrag){objectDrag.active=true;sheet.style.cursor="move";}
        else gesture=true;
      }
      const next=midpoint();
      if (gesture && dragAt) {
        const spread=span();
        if(spread>16&&pinchSpan>16)zoom(spread/pinchSpan,dragAt);
        pinchSpan=spread;
        view.x+=next[0]-dragAt[0]; view.y+=next[1]-dragAt[1];
        sheet.style.cursor="grabbing";
      }
      dragAt=next;
    }
    hover=grid(at); status(); paint();
  });
  function pointerEnd(e) {
    if (!pointers.delete(e.pointerId)) return;
    const finish = !pointers.size && !gesture && e.type === "pointerup" && e.button === 0;
    dragAt = pointers.size ? midpoint() : null;
    pinchSpan=span();
    if(!pointers.size){
      const editing=objectDrag;objectDrag=null;
      if(finish){
        const pixel=point(e), at=grid(pixel);
        if(editing?.active){
          selection=editing.target;selectedNet="";
          render();commitMove(dragTarget(editing,at));
        }else pointAction(at,pixel);
      }
    }
    controls(); paint();
    if (e.pointerType === "touch" && !pointers.size) {hover=null; status(); paint();}
  }
  sheet.addEventListener("pointerup",pointerEnd);
  sheet.addEventListener("pointercancel",pointerEnd);
  sheet.addEventListener("lostpointercapture",pointerEnd);
  sheet.addEventListener("pointerleave",() => {if (!pointers.size) {hover=null; status(); paint();}});
  sheet.addEventListener("contextmenu",e => e.preventDefault());
  sheet.addEventListener("wheel",e => {
    e.preventDefault();
    const unit=e.deltaMode===1?17:e.deltaMode===2?view.h:1;
    if(e.ctrlKey||e.metaKey)zoom(Math.exp(Math.max(-.55,Math.min(.55,-e.deltaY*unit*.0026))),point(e));
    else {
      view.x-=(e.deltaX||(e.shiftKey?e.deltaY:0))*unit;
      if(!e.shiftKey)view.y-=e.deltaY*unit;
      hover=grid(point(e));status();paint();
    }
  },{passive:false});
  new ResizeObserver(() => {
    const {width:w,height:h} = sheet.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (!w || !h) return;
    Object.assign(view,{w,h,dpr});
    sheet.width = Math.round(w*dpr); sheet.height = Math.round(h*dpr);
    if (!ready) fit();
    ready=true; paint();
  }).observe(sheet);

  function path(ctx, points) {ctx.beginPath(); ctx.moveTo(...points[0]); for (const point of points.slice(1)) ctx.lineTo(...point); ctx.stroke();}
  function circle(ctx, [x,y], radius, fill) {
    ctx.beginPath(); ctx.arc(x,y,radius,0,Math.PI*2); if (fill) ctx.fill(); else ctx.stroke();
  }
  function drawPart(ctx,p,map,scale,color,caption,s=library.get(p.Kind)) {
    const [x,y] = map(origin(p));
    ctx.save(); ctx.translate(x,y); ctx.rotate(p.Turn*Math.PI/2); ctx.scale(scale,scale);
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = Math.max(.088,1.3/scale);
    const line = (a,b,c,d) => path(ctx,[[a,b],[c,d]]);
    const box = (a,b,w,h) => {ctx.save(); ctx.fillStyle="white"; ctx.fillRect(a,b,w,h); ctx.restore(); ctx.strokeRect(a,b,w,h);};
    if (s.power) {
      if (p.Kind === "ground") {line(0,0,0,1.1); line(-1,1.1,1,1.1); line(-.68,1.45,.68,1.45); line(-.3,1.8,.3,1.8);}
      else {line(0,0,0,-1.7); path(ctx,[[-.62,-1.1],[0,-1.72],[.62,-1.1]]);}
    } else if(s.art==="speaker") {
      line(-9,-1,-2.3,-1);line(-9,1,-2.3,1);
      box(-2.3,-1,1.8,2);
      path(ctx,[[-.5,-1],[2.6,-2.0],[2.6,2],[-.5,1]]);
      ctx.beginPath();ctx.arc(2.5,0,2.05,-.73,.73);ctx.stroke();
      ctx.beginPath();ctx.arc(2.5,0,2.92,-.66,.66);ctx.stroke();
    } else if(p.Kind==="test-point"){
      line(-4,0,-1.08,0);circle(ctx,[0,0],1.08,false);circle(ctx,[0,0],.28,true);
    } else if(s.model==="supply"){
      line(-4,0,-1.2,0);line(1.2,0,4,0);
      line(-1.2,-1.1,-1.2,1.1);line(-.45,-.65,-.45,.65);
      line(.45,-1.1,.45,1.1);line(1.2,-.65,1.2,.65);
      line(-2.35,-.55,-1.7,-.55);line(-2.025,-.875,-2.025,-.225);
    } else if (s.graphics) {
      for(const [shape,...a] of s.graphics){
        if(shape==="rect")ctx.strokeRect(a[0],a[1],a[2]-a[0],a[3]-a[1]);
        else if(shape==="circle")circle(ctx,a,a[2],false);
        else if(shape==="arc") {
          const [ax,ay,bx,by,cx,cy]=a, ux=bx-ax, uy=by-ay, vx=cx-ax, vy=cy-ay;
          const determinant=2*(ux*vy-uy*vx);
          if(Math.abs(determinant)<.001){path(ctx,[[ax,ay],[bx,by],[cx,cy]]);continue;}
          const u=ux*ux+uy*uy, v=vx*vx+vy*vy;
          const ox=(vy*u-uy*v)/determinant, oy=(ux*v-vx*u)/determinant;
          const angle=(x,y)=>Math.atan2(y-oy,x-ox), start=angle(0,0), end=angle(vx,vy), mid=angle(ux,uy);
          const delta=(angle)=>(angle-start+Math.PI*2)%(Math.PI*2);
          ctx.beginPath();ctx.arc(ax+ox,ay+oy,Math.hypot(ox,oy),start,end,delta(mid)>delta(end));ctx.stroke();
        } else path(ctx,Array.from({length:a.length/2},(_,i)=>[a[2*i],a[2*i+1]]));
      }
      for(const [px,py,num,name,,ex,ey] of s.pins){
        line(px,py,ex,ey);
        if(caption&&scale>=5){
          ctx.font="bold 1.05px Segoe UI, sans-serif";
          const horizontal=Math.abs(ex-px)>=Math.abs(ey-py);
          ctx.textAlign=horizontal?(ex>=px?"left":"right"):"center";
          ctx.fillText(name||num,horizontal?ex+(ex>=px?.18:-.18):px,ey+(horizontal?-.3:ey>py?-.32:.97));
        }
      }
    } else if (s.module) {
      box(-s.halfWidth,-s.height,s.halfWidth*2,s.height*2);
      for (const [px,py,num,name] of s.pins) {
        line(px,py,Math.sign(px)*s.halfWidth,py);
        if (caption && s.pinOne && num==="1") {
          ctx.save();ctx.fillStyle=ctx.strokeStyle="#ad3920";
          circle(ctx,[Math.sign(px)*(s.halfWidth+.69),py],.39,true);
          ctx.font="bold "+Math.max(1.3,9/scale)+"px Segoe UI, sans-serif";ctx.textAlign="left";
          ctx.fillText("1 · "+name,-s.halfWidth+.42,py+.4);ctx.restore();
        } else if (caption && scale>=5) {
          ctx.font="1.02px Segoe UI, sans-serif"; ctx.textAlign=px<0?"left":"right";
          ctx.fillText(s.pinOne?num+" · "+name:name,Math.sign(px)*(s.halfWidth-.43),py+.32);
        }
      }
      if(s.art==="microphone") {
        circle(ctx,[0,0],1.19,false);line(-.59,-.76,-.59,.76);line(.59,-.76,.59,.76);
      }
      if(s.art==="amp")path(ctx,[[-1.15,-1.1],[1.55,0],[-1.15,1.1],[-1.15,-1.1]]);
      if(s.art==="buck")path(ctx,[[-1.5,.45],[-1.5,-.65],[-.45,-.65],[-.45,.45],[.62,.45],[.62,-.65],[1.65,-.65]]);
      if(s.art==="digits"||s.art==="digit")for(const x of s.art==="digits"?[-2.4,-.8,.8,2.4]:[0]) {
        for(const y of [-.95,0,.95])line(x-.34,y,x+.34,y);
        for(const dx of [-.43,.43]){line(x+dx,-.85,x+dx,-.12);line(x+dx,.12,x+dx,.85);}
      }
      if(s.art==="keypad")for(let row=0;row<4;row++)for(let col=0;col<3;col++)ctx.strokeRect(-2.1+1.5*col,-2.8+1.5*row,1.15,1.15);
      if(s.art==="relay") {
        for(let i=0;i<3;i++) {ctx.beginPath();ctx.arc(-2.2+i*.58,-.4,.29,Math.PI,0);ctx.stroke();}
        line(-2.7,.2,-.6,.2);line(.72,.68,2.3,-.78);
        for(const at of [[.7,.7],[2.4,-1],[2.4,1]])circle(ctx,at,.17,false);
      }
      if(s.art==="terminal")for(const y of [-1,1]){
        circle(ctx,[0,y],.57,false);line(-.38,y+.38,.38,y-.38);
      }
    } else if (p.Kind.startsWith("header")) {
      box(-1.35,-s.height,2.7,2*s.height);
      for (const [px,py,num] of s.pins) {
        const side=Math.sign(px);
        line(side*.85,py,px,py);
        if(num==="1") {ctx.save();ctx.fillStyle="#ad3920";circle(ctx,[side*.91,py],.24,true);ctx.restore();}
        if(caption&&scale>=4.5){
          ctx.font="1.15px Segoe UI, sans-serif";ctx.textAlign="center";
          ctx.fillText(num,-side*.18,py+.4);
        }
      }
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
        case "capacitor": case "polar": case "supercapacitor":
          line(-1.65,0,-.42,0); line(.42,0,1.65,0); line(-.42,-1,-.42,1); line(.42,-1,.42,1);
          if (p.Kind === "polar" || p.Kind === "supercapacitor") {line(-1.3,-.85,-.75,-.85); line(-1.025,-1.12,-1.025,-.58);}
          break;
        case "inductor":
          for (let i=0;i<4;i++) {ctx.beginPath(); ctx.ellipse(-1.65+(i+.5)*.825,0,.4125,.57,0,Math.PI,2*Math.PI); ctx.stroke();}
          break;
        case "diode": case "led": case "led-red": case "led-green": case "led-blue": {
          const side=Math.sign(s.pins.find(pin=>pin[3]==="K")[0]);
          line(-1.65,0,-.88,0); line(.88,0,1.65,0);
          path(ctx,[[-side*.88,-.8],[side*.88,0],[-side*.88,.8],[-side*.88,-.8]]);
          line(side*.88,-.9,side*.88,.9);
          if(s.model==="led")for(const dx of [-.4,.4]){
            line(dx,-.9,dx+.56,-1.6);path(ctx,[[dx+.14,-1.55],[dx+.56,-1.6],[dx+.57,-1.18]]);
          }
          break;
        }
        case "switch":
          circle(ctx,[-1.47,0],.18,false); circle(ctx,[1.47,0],.18,false); line(-1.29,-.1,1.1,-.85);
          break;
        case "pushbutton":
          circle(ctx,[-1.47,0],.18,false); circle(ctx,[1.47,0],.18,false);
          line(-1.1,-.57,1.1,-.57); line(0,-.57,0,-1.22); line(-.62,-1.22,.62,-1.22);
          break;
      }
    }
    ctx.restore();
    if (!caption || scale < 4.2) return;
    const bold = Math.min(18,Math.max(9,scale*.77)), small = Math.min(15,Math.max(8,scale*.64)), font = "px Segoe UI, Malgun Gothic, sans-serif";
    ctx.fillStyle=color; ctx.font="bold "+bold+font; ctx.textAlign="center";
    if (s.power) {
      const [a,b]=rotate([0,p.Kind==="ground"?3:-3],p.Turn);
      ctx.fillText(s.power,x+a*scale,y+b*scale+bold/3); return;
    }
    const horizontal = p.Turn%2===0;
    const tx = horizontal ? x : x+2*scale;
    const captionGap = s.connector || s.category==="boards" ? small+3 : 0;
    const ty = horizontal ? y-Math.max(s.height??1,s.art==="speaker"?2.06:(p.Kind==="led"||s.model==="led")?1.75:1.3)*scale-bold-captionGap : y-2;
    ctx.textAlign=horizontal?"center":"left"; ctx.fillText(p.Ref,tx,ty);
    ctx.font=small+font; ctx.fillText(p.Value,tx,ty+small+3);
    if(s.model==="led"||s.model==="diode"){
      ctx.font=Math.max(8,Math.min(12,scale*.62))+font;
      ctx.textAlign="center";
      for(const pin of s.pins){
        const [lx,ly]=rotate([pin[0]*.63,0],p.Turn), [sx,sy]=map([p.X+lx,p.Y+ly]);
        ctx.fillText(pin[3],sx+(horizontal?0:-scale),sy+(horizontal?scale*1.35:0));
      }
      return;
    }
    if (scale < 12 || s.pinOne || s.connector) return;
    for (const pin of s.pins) {
      const [sx,sy]=map(pinAt(p,pin)), [dx,dy]=rotate([pin[0]>0?-.78:.78,0],p.Turn);
      ctx.textAlign=horizontal?"center":"right";
      ctx.fillText(pin[2],sx+dx*scale-(horizontal?0:4),sy+dy*scale+(horizontal?-4:small/3));
    }
  }
  const colors={
    I2S_BCLK:"#1864aa",I2S_WS:"#793bb0",MIC_SD:"#9b4b0a",AMP_DIN:"#a21b67","SPK+":"#08736a","SPK-":"#2546ae",
    "+5V":"#ac2f27","+3V3":"#a64b18",GND:"#436276",RECORD:"#17634f",EN:"#354d87",BOOT:"#765718"
  };
  function drawFrame(ctx,map,scale,frame,selected,preview=false) {
    const [x,y]=map([frame.X,frame.Y]), [right,bottom]=map([frame.X+frame.W,frame.Y+frame.H]);
    ctx.save();
    ctx.fillStyle=preview?"rgba(45,110,148,.12)":"rgba(102,157,183,.08)";
    ctx.fillRect(x,y,right-x,bottom-y);
    ctx.strokeStyle=selected?"#1256c0":"#547b91";
    ctx.lineWidth=selected?2.1:1.25;
    ctx.setLineDash(preview?[4,3]:frame.Grid?[]:[7,4]);
    ctx.strokeRect(x,y,right-x,bottom-y);
    ctx.setLineDash([]);
    if(frame.Grid&&scale>=5&&frame.W*frame.H<=30000) {
      ctx.fillStyle="rgba(52,99,121,.28)";
      ctx.beginPath();
      for(let row=2;row<frame.H;row+=2)for(let column=2;column<frame.W;column+=2) {
        const px=x+column*scale,py=y+row*scale;
        ctx.moveTo(px+1.15,py);ctx.arc(px,py,1.15,0,2*Math.PI);
      }
      ctx.fill();
    }
    if(frame.Name && right-x>20){
      const size=Math.max(9,Math.min(16,scale*.9)), width=right-x-12;
      ctx.font="bold "+size+"px Segoe UI, Malgun Gothic, sans-serif";
      ctx.fillStyle="#f5f9fc";
      ctx.fillRect(x+4,y+4,Math.min(width+4,ctx.measureText(frame.Name).width+8),size+6);
      ctx.fillStyle=selected?"#1256c0":"#28485c";ctx.textAlign="left";
      ctx.fillText(frame.Name,x+8,y+size+4,width);
    }
    ctx.restore();
  }
  function draw(ctx,map,scale,interactive) {
    if(continuous){WireView.paint(ctx,map,scale,getWireDiagram(),interactive?selectedNet:"");return;}
    const signal="#087764", selectedColor="#1256c0", ink="#213b44", active=interactive?chosen():null;
    const focus=interactive?selectedNet:"", pick=interactive?pickedPart():null;
    const connections=pick?pinConnections(pick):[];
    const nets=new Set(focus?[focus]:connections.map(from=>from.net).filter(Boolean));
    const islands=new Set(focus?[]:connections.map(from=>from.island));
    const emphasized=(net,at)=>nets.has(net)||(!net&&islands.has(report.islandAt.get(String(at))));
    const tracing=nets.size>0||islands.size>0;
    const color=(net,fallback=signal)=>nets.has(net)?colors[net]??"#1256c0":
      tracing?"#b1bdbe":Object.hasOwn(colors,net)?colors[net]:fallback;
    if(interactive)labelHits=[];
    for(const frame of project.Frames??[])drawFrame(ctx,map,scale,frame,frame===active);
    if(interactive&&tool==="frame"&&frameStart&&hover){
      const X=Math.min(frameStart[0],hover[0]),Y=Math.min(frameStart[1],hover[1]);
      drawFrame(ctx,map,scale,{X,Y,W:Math.abs(hover[0]-frameStart[0]),H:Math.abs(hover[1]-frameStart[1])},false,true);
    }
    ctx.lineCap="round"; ctx.lineJoin="round";
    for (const w of project.Wires) {
      const net=report.wireNames.get(w), mark=emphasized(net,[w.X1,w.Y1]);
      ctx.strokeStyle=(mark&&!net)||(w===active&&!tracing)?selectedColor:color(net);
      ctx.lineWidth=mark?4.0:w===active?3.2:scale>=4?2.35:1.45;
      const [a,b]=ends(w).map(map), gaps=(report.bridges.get(w)??[]).map(x=>map([x,w.Y1])[0]).sort((a,b)=>a-b);
      if(!gaps.length||scale<2.8)path(ctx,[a,b]);
      else {
        let x=Math.min(a[0],b[0]);
        const y=a[1], gap=Math.min(3.4,scale*.65);
        for(const gx of gaps){if(gx-gap>x)path(ctx,[[x,y],[gx-gap,y]]);x=gx+gap;}
        if(x<Math.max(a[0],b[0]))path(ctx,[[x,y],[Math.max(a[0],b[0]),y]]);
      }
    }
    if(guideEnabled&&connections.length){
      ctx.save();ctx.setLineDash([5,5]);ctx.lineWidth=1.8;ctx.strokeStyle="#ae6118";
      for(const from of connections){
        if(focus&&from.net!==focus)continue;
        for(const end of guideTargets(from))path(ctx,[map(from.at),map(end.at)]);
      }
      ctx.restore();
    }
    if (scale < 2) return;
    ctx.fillStyle=signal;
    if (scale >= 4) {
      for (const at of report.dots){ctx.fillStyle=color(report.atNet.get(String(at)));circle(ctx,map(at),3.3,true);}
      ctx.lineWidth=1.35; ctx.strokeStyle="#ad651c";
      for (const at of report.open) circle(ctx,map(at),3.6,false);
    }
    for (const p of project.Parts) {
      drawPart(ctx,p,map,scale,p===active?selectedColor:ink,true);
      if(tracing)for(const pin of library.get(p.Kind).pins){
        const at=pinAt(p,pin), net=report.atNet.get(String(at));
        if(emphasized(net,at)){
          ctx.fillStyle=net?color(net):selectedColor;circle(ctx,map(at),3.15,true);
          if(p===pick&&!net){ctx.strokeStyle="#a16015";ctx.lineWidth=1.65;circle(ctx,map(at),6,false);}
        }
      }
    }
    for (const j of project.Junctions) {ctx.fillStyle=j===active?selectedColor:signal; circle(ctx,map(origin(j)),3.5,true);}
    if (scale < 3.5) return;
    const fontSize=Math.min(18,Math.max(9,scale*.76));
    ctx.font="bold "+fontSize+"px Segoe UI, Malgun Gothic, sans-serif";
    ctx.textAlign="left";
    for (const [index,m] of project.Labels.entries()) {
      const [x,y]=map(origin(m)), w=ctx.measureText(m.Name).width;
      const name=report.atNet.get(String(origin(m))), mark=nets.has(name);
      const dx=Math.min(9,scale),dy=Math.min(8,scale*.85);
      ctx.fillStyle=mark?"#e0ecff":interactive?"#f6f9f8":"#fff";
      ctx.fillRect(x+dx,y-dy-fontSize-2,w+6,fontSize+1);
      ctx.fillStyle=ctx.strokeStyle=m===active&&!focus?selectedColor:color(name);ctx.lineWidth=mark?2.8:1.35;
      path(ctx,[[x,y],[x+dx,y-dy],[x+dx+w+6,y-dy]]);
      ctx.fillText(m.Name,x+dx+2,y-dy-3);
      if(interactive)labelHits.push({index,box:[x+dx,y-dy-fontSize-2,w+6,fontSize+3]});
    }
  }
  function paint() {
    if (!ready) return;
    g.setTransform(view.dpr,0,0,view.dpr,0,0);
    g.clearRect(0,0,view.w,view.h);
    const step = view.scale;
    if (!continuous && underlay?.visible) {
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
    if(continuous||!hover||tool==="hand"||spacePan||gesture&&pointers.size)return;
    const moving=objectDrag?.active?objectDrag.target:tool==="move"?selection:null;
    if(tool==="select"&&!moving)return;
    const item=moving&&project[moving.list][moving.index];
    const at=objectDrag?.active?dragTarget(objectDrag,hover):hover;
    if(item&&moving.list==="Wires"){
      const axis=item.X1===item.X2?0:1, previous=axis===0?item.X1:item.Y1;
      const line=ends(item).map(end=>end.map((value,i)=>i===axis?value+at[axis]-previous:value));
      g.save();g.strokeStyle="#1256c0";g.lineWidth=3;g.setLineDash([6,4]);path(g,line.map(screen));g.restore();
      return;
    }
    const [x,y]=screen(hover);
    g.strokeStyle="#215ac5"; g.lineWidth=1.5;
    path(g,[[x-5,y],[x+5,y]]); path(g,[[x,y-5],[x,y+5]]);
    if (tool==="wire" && start) {
      const elbow=vertical?[start[0],hover[1]]:[hover[0],start[1]];
      g.setLineDash([5,4]); path(g,[start,elbow,hover].map(screen)); g.setLineDash([]);
    }
    if(step>=2&&(tool==="part"||item&&moving.list==="Parts"))drawPart(g,
      {Kind:tool==="part"?kind:item.Kind,Turn:tool==="part"?turn:item.Turn,X:at[0],Y:at[1]},screen,step,"#215ac5",false);
  }
  const boardView=PCBView.attach({
    words:t, getProject:()=>project, getReport:()=>report,
    setBoard:placement=>change(()=>{project.Board=placement;}),
    demo:()=>{if(!fileOperation&&clearAllowed())replace(PCB.demo(Circuit),"",true);},
    saveImage:async blob=>{
      if(fileOperation)return false;
      fileOperation=true;
      try {return await window.circuitTransport.save(blob,fileStem()+"-PCB.png",lang);}
      finally {fileOperation=false;}
    }
  });
  const symbolEditor=SymbolEditor.attach({
    storage, lang:()=>lang, draw:drawPart, projectSymbols:()=>project.Symbols??[],
    refresh:(focus=false)=>{
      if(focus){$("search").value="";category="custom";$("profile").value=category;}
      renderLibrary();
    }
  });
  const releaseTools=ReleaseTools.attach({lang:()=>lang,storage,project:()=>project,report:()=>report,
    showDock:(open=true)=>{
      const button=document.querySelector('[data-panel="library"]');
      button.dataset.t=open?"scopePanel":"library";
      button.textContent=t(button.dataset.t);
    }
  });
  render();
  setLanguage(lang);
})();
