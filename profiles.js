"use strict";
const CircuitProfiles = (() => {
  const pinGroup = (entries, x, numbered) => entries.map((name,i) => {
    const type = name.startsWith("GPIO") || /^(IO\d+|EN|VP|VN|TX|RX)$/.test(name) ? "logic3v3" :
      name === "5V" ? "rail5" : name === "3V3" ? "rail3" : "";
    return [x,2*i-entries.length+1,numbered(i),name,type];
  });
  const module = (key, category, ko, en, model, left, right, numbering = [i=>String(i+1), i=>String(i+left.length+1)]) => {
    const height = Math.max(left.length,right.length);
    return {key, category, ko, en, value:model, prefix:"U", footprint:"", height, halfWidth:6, module:true,
      pins:[...pinGroup(left,-9,numbering[0]),...pinGroup(right,9,numbering[1])]};
  };
  const pinsPi = [
    "3V3","5V","GPIO2 SDA","5V","GPIO3 SCL","GND","GPIO4","GPIO14 TXD","GND","GPIO15 RXD",
    "GPIO17","GPIO18","GPIO27","GND","GPIO22","GPIO23","3V3","GPIO24","GPIO10 MOSI","GND",
    "GPIO9 MISO","GPIO25","GPIO11 SCLK","GPIO8 CE0","GND","GPIO7 CE1","GPIO0 ID_SD","GPIO1 ID_SC","GPIO5","GND",
    "GPIO6","GPIO12","GPIO13","GND","GPIO19","GPIO16","GPIO26","GPIO20","GND","GPIO21"
  ];
  const espAudioLeft=[1,2,3,4,5,7,8,9,12,13,14,15,16,17,18,19,25,38,32];
  const espAudioRight=[6,11,10,36,35,34,20,21,22,23,24,26,27,28,29,30,31,33,37];
  const espNames="GND 3V3 EN VP VN GPIO34 GPIO35 GPIO32 GPIO33 GPIO25 GPIO26 GPIO27 GPIO14 GPIO12 GND GPIO13 SD2 SD3 CMD CLK SD0 SD1 GPIO15 GPIO2 GPIO0 GPIO4 GPIO16 GPIO17 GPIO5 GPIO18 GPIO19 NC GPIO21 RX TX GPIO22 GPIO23 GND".split(" ");
  const symbols = [
    module("esp32-s-ai","esp","Ai-Thinker ESP32-S","Ai-Thinker ESP32-S","ESP32-S (Ai-Thinker)",[
      "GND","3V3","EN","VP","VN","GPIO34","GPIO35","GPIO32","GPIO33","GPIO25","GPIO26","GPIO27","GPIO14",
      "GPIO12","GND","GPIO13","SD2","SD3","CMD"
    ],["GND","GPIO23","GPIO22","TX","RX","GPIO21","NC","GPIO19","GPIO18","GPIO5","GPIO17","GPIO16","GPIO4",
      "GPIO0","GPIO2","GPIO15","SD1","SD0","CLK"],[i=>String(i+1),i=>String(38-i)]),
    module("inmp441-mic","esp","INMP441 I²S 마이크","INMP441 I²S microphone","INMP441 6-pin breakout",
      ["3V3","GND","SCK","WS","L/R"],["SD"],[i=>["VDD","GND","SCK","WS","LR"][i],()=>"SD"]),
    module("max98357a-amp","esp","MAX98357A I²S 앰프","MAX98357A I²S amplifier","Adafruit MAX98357A Mono",
      ["5V","GND","BCLK","LRC","DIN","GAIN","SD"],["OUT+","OUT-"],
      [i=>["VIN","GND","BCLK","LRC","DIN","GAIN","SD"][i],i=>["OUT+","OUT-"][i]]),
    module("d24v10f3-buck","esp","D24V10F3 3.3V 전원","D24V10F3 3.3 V regulator","Pololu D24V10F3",
      ["5V","GND","SHDN"],["3V3","PG"],[i=>["3","4","2"][i],i=>["5","1"][i]]),
    module("speaker-8ohm","esp","8Ω 스피커","8 Ω speaker","8 Ω / 2 W moving-coil speaker",
      ["+","−"],[],[i=>String(i+1),()=>null]),
    module("esp32-s-ai-audio","esp","ESP32-S (오디오 핀 그룹)","ESP32-S (audio pin group)","Ai-Thinker ESP32-S",
      espAudioLeft.map(i=>espNames[i-1]),espAudioRight.map(i=>espNames[i-1]),[
        i=>String(espAudioLeft[i]),i=>String(espAudioRight[i])]),
    module("inmp441-mic-bus","esp","INMP441 (클록 왼쪽)","INMP441 (clock left)","INMP441",
      ["SD","SCK","WS"],["3V3","GND","L/R"],[i=>["SD","SCK","WS"][i],i=>["VDD","GND","LR"][i]]),
    module("max98357a-amp-bus","esp","MAX98357A (오디오 배선용)","MAX98357A (audio layout)","Adafruit MAX98357A Mono",
      ["BCLK","LRC","DIN"],["5V","GND","OUT+","OUT−","GAIN","SD"],
      [i=>["BCLK","LRC","DIN"][i],i=>["VIN","GND","OUT+","OUT-","GAIN","SD"][i]]),
    module("esp-devkitc-v4","esp","ESP32-DevKitC V4","ESP32-DevKitC V4","DevKitC V4 (WROOM)",[
      "3V3","EN","VP","VN","IO34","IO35","IO32","IO33","IO25","IO26","IO27","IO14","IO12","GND","IO13","D2","D3","CMD","5V"
    ],["GND","IO23","IO22","TX","RX","IO21","GND","IO19","IO18","IO5","IO17","IO16","IO4","IO0","IO2","IO15","D1","D0","CLK"],[
      i=>"J2."+(i+1),i=>"J3."+(i+1)
    ]),
    module("pi-gpio-40","pi","Raspberry Pi 40핀 GPIO","Raspberry Pi 40-pin GPIO","Raspberry Pi J8",
      pinsPi.filter((_,i)=>i%2===0),pinsPi.filter((_,i)=>i%2===1),[i=>String(2*i+1),i=>String(2*i+2)]),
    module("i2c-port","shared","I²C 모듈 커넥터","I²C module connector","I²C 3.3V module",["3V3","GND","SDA","SCL"],[]),
    module("fm-tuner","radio","FM 튜너 블록","FM tuner block","FM tuner · generic",["VCC","GND","ANT","SDA","SCL"],["L","R"]),
    module("audio-out","radio","스테레오 오디오 출력","Stereo audio output","Audio out · generic",["L","R","GND"],[]),
    module("rf-in","ham","안테나 입력 블록","Antenna input block","RF input · generic",[],["RF","GND"]),
    module("rx-filter","ham","수신 필터 블록","Receive filter block","RX filter · generic",["RF IN","GND"],["RF OUT"]),
    module("rx-front-end","ham","RF 수신부 블록","RF receiver block","RF receiver · generic",["RF IN","GND","VCC"],["IF OUT"]),
    module("tv-main","tv","TV 메인보드 블록","TV main board block","TV main · generic",["VCC","GND"],["BL_EN","DIM"]),
    module("tv-led-driver","tv","TV 백라이트 드라이버 블록","TV backlight driver block","LED driver · generic",
      ["VCC","GND","EN","DIM"],["LED+","LED-"]),
    module("tv-led-strip","tv","LED 스트링 블록","LED string block","LED backlight · generic",["LED+","LED-"],[])
  ];
  symbols.find(s=>s.key==="i2c-port").prefix="J";
  symbols.find(s=>s.key==="pi-gpio-40").prefix="J";
  symbols.find(s=>s.key==="speaker-8ohm").prefix="LS";
  symbols.find(s=>s.key==="speaker-8ohm").art="speaker";
  symbols.find(s=>s.key==="inmp441-mic-bus").art="microphone";
  symbols.find(s=>s.key==="max98357a-amp-bus").art="amp";
  symbols.find(s=>s.key==="d24v10f3-buck").art="buck";
  for(const s of symbols.filter(s=>s.key==="esp32-s-ai"||s.key==="esp32-s-ai-audio"))s.pinOne=true;
  const categories = [
    ["all","모든 부품","All symbols"],["basic","기본 소자","Basic devices"],["custom","내 라이브러리","My library"],["esp","ESP32","ESP32"],["pi","Raspberry Pi","Raspberry Pi"],
    ["radio","라디오","Radio"],["ham","햄 수신기","HAM receiver"],["tv","LED TV","LED TV"],["boards","기판 결선","Board wiring"]
  ];
  for (const [key,ko,en,model,left,right,art] of [
    ["panel-control","타이머 제어 블록","Timer control block","Control",[],["DATA","CLK","LATCH","KEY","V+","GND"],""],
    ["panel-display","4자리 7세그먼트 블록","4-digit seven-segment block","Display",["DATA","CLK","LATCH","V+","GND"],[],"digits"],
    ["seven-segment","1자리 7세그먼트","Single-digit seven-segment","7-segment · generic",["a","b","c","d","e","f","g","dp"],["COM"],"digit"],
    ["panel-keypad","3×4 키패드","3×4 keypad","Keypad",[],["R1","R2","R3","R4","C1","C2","C3"],"keypad"],
    ["panel-relay","릴레이 SPDT","SPDT relay","Relay",["COIL +","COIL −"],["NO","COM","NC"],"relay"],
    ["panel-terminal","2핀 나사 단자","2-pin screw terminal","Terminal",["1","2"],[],"terminal"]
  ]) {
    const s=module(key,"boards",ko,en,model,left,right);
    s.art=art;
    if (key==="panel-relay") s.prefix="K";
    if (key==="panel-terminal") s.prefix="J";
    symbols.push(s);
  }
  const cells = [
    ["battery-15","1.5 V 배터리","1.5 V battery","1.5 V"],
    ["battery-3","3 V 배터리","3 V battery","3 V"],
    ["battery-45","4.5 V 배터리","4.5 V battery","4.5 V"],
    ["battery-6","6 V 배터리","6 V battery","6 V"],
    ["battery-9","9 V 배터리","9 V battery","9 V"],
    ["battery-12","12 V 배터리","12 V battery","12 V"],
    ["battery-coin","리튬 코인전지","Lithium coin cell","3 V"],
    ["battery-li-ion","리튬이온 배터리","Lithium-ion battery","3.6 V"],
    ["battery-lipo","리튬 폴리머 배터리","Lithium polymer battery","3.7 V"]
  ];
  for(const [key,ko,en,value] of cells)symbols.push({key,ko,en,value,category:"power-storage",model:"supply",prefix:"BT",
    footprint:"",height:1.5,pins:[[-4,0,"1","+"],[4,0,"2","−"]]});
  symbols.push({key:"supercapacitor",ko:"슈퍼커패시터",en:"Supercapacitor",category:"power-storage",model:"capacitor",
    prefix:"C",value:"1 F",footprint:"",pins:[[-4,0,"1","+"],[4,0,"2","−"]]});
  for(const [key,ko,en,value,forwardVoltage] of [
    ["led-red","빨간 LED","Red LED","Red LED · 1.8 V",1.8],
    ["led-green","초록 LED","Green LED","Green LED · 2.1 V",2.1],
    ["led-blue","파란 LED","Blue LED","Blue LED · 3.0 V",3]
  ]) symbols.push({key,ko,en,value,model:"led",forwardVoltage,prefix:"D",footprint:"LED_THT:LED_D5.0mm",
    pins:[[-4,0,"1","K"],[4,0,"2","A"]]});
  categories.push(["power-storage","전원·배터리","Power and batteries"],["sensors","센서","Sensors"],
    ["keyboards","키보드·입력","Keypads and controls"],["motors","모터","Motors"]);
  for(const [key,category,ko,en,left,right,prefix,art] of [
    ["sensor-light","sensors","조도 센서","Analog light sensor",["VCC","GND"],["OUT"],"U"],
    ["sensor-ntc","sensors","NTC 온도 센서","NTC temperature sensor",["1"],["2"],"TH"],
    ["sensor-hall","sensors","홀 센서","Hall effect sensor",["VCC","GND"],["OUT"],"U"],
    ["sensor-climate","sensors","I²C 온습도 센서","I²C temperature and humidity",["VCC","GND"],["SDA","SCL"],"U"],
    ["sensor-ultrasonic","sensors","초음파 거리 센서","Ultrasonic distance sensor",["VCC","GND","TRIG"],["ECHO"],"U"],
    ["sensor-pir","sensors","PIR 움직임 센서","PIR motion sensor",["VCC","GND"],["OUT"],"U"],
    ["keypad-2x2","keyboards","2×2 키패드","2×2 keypad",["R1","R2"],["C1","C2"],"SW","keypad"],
    ["keypad-3x4","keyboards","3×4 키패드","3×4 keypad",["R1","R2","R3","R4"],["C1","C2","C3"],"SW","keypad"],
    ["keypad-4x4","keyboards","4×4 키패드","4×4 keypad",["R1","R2","R3","R4"],["C1","C2","C3","C4"],"SW","keypad"],
    ["encoder-ab","keyboards","회전 엔코더·버튼","Rotary encoder with push switch",["C","SW1"],["A","B","SW2"],"SW"],
    ["motor-dc","motors","브러시 DC 모터","Brushed DC motor",["+"],["−"],"M"],
    ["motor-servo","motors","PWM 서보 모터","PWM servo motor",["VCC","GND","PWM"],[],"M"],
    ["motor-stepper","motors","바이폴라 스테퍼 모터","Bipolar stepper motor",["A+","A−"],["B+","B−"],"M"],
    ["motor-bldc","motors","3상 BLDC 모터","3-phase brushless motor",["U","V","W"],[],"M"],
    ["motor-vibration","motors","진동 모터","Vibration motor",["+"],["−"],"M"]
  ]) {
    const symbol=module(key,category,ko,en,en,left,right);
    symbol.prefix=prefix;
    symbol.art=art;
    symbols.push(symbol);
  }
  const starters = [
    ["led-lab","LED 실습 · 배터리·스위치·펄스","LED lab · Battery, switch and pulse"],
    ["sample","기본 LED","Basic LED"],
    ["esp","ESP32 · I²C 연결","ESP32 · I²C interface"],
    ["esp32-audio","ESP32-S · 버튼 녹음기","ESP32-S · Push-to-record voice memo"],
    ["pi","Raspberry Pi · I²C 연결","Raspberry Pi · I²C interface"],
    ["radio","라디오 · FM 오디오 경로","Radio · FM audio path"],
    ["ham","햄 · RF 수신 경로","HAM · RF receive path"],
    ["tv","LED TV · 백라이트 신호","LED TV · Backlight signals"],
    ["board-diagrams","기판 결선 · 타이머 패널","Board wiring · Timer panel"]
  ];
  function starter(category,c) {
    if (category==="led-lab") return ledLab(c);
    if (category==="sample") return c.example();
    if (category==="board-diagrams") return boardExample(c);
    const p=c.empty();
    function add(kind,x,y) {
      const part=c.newPart(p,kind,[x,y],0);
      p.Parts.push(part);
      return part;
    }
    function label(part,number,name) {
      const pin=c.library.get(part.Kind).pins.find(pin=>pin[2]===number);
      const at=c.pinAt(part,pin), end=[at[0]+(pin[0]<0?-3:3),at[1]];
      c.route(p,at,end,false);
      p.Labels.push({Name:name,X:end[0],Y:end[1]});
    }
    function connect(entries) {for(const [part,pin,name] of entries) label(part,pin,name);}
    if (category==="esp32-audio") {
      // Net labels match the named signal columns in the construction guide.
      function part(kind,ref,value,x,y,turn=0) {
        const part=add(kind,x,y); part.Ref=ref; part.Value=value; part.Turn=turn;return part;
      }
      function terminals(component,entries) {
        for(const [number,name] of entries) {
          const pin=c.library.get(component.Kind).pins.find(pin=>pin[2]===number);
          const at=c.pinAt(component,pin), [dx,dy]=c.rotate([pin[0]<0?-6:3,0],component.Turn);
          const end=[at[0]+dx,at[1]+dy];
          c.route(p,at,end,false);
          p.Labels.push({Name:name,X:end[0],Y:end[1]});
        }
      }
      const esp=part("esp32-s-ai-audio","U1","Ai-Thinker ESP32-S",-12,0);
      const reg=part("d24v10f3-buck","U2","D24V10F3",-56,-23);
      const mic=part("inmp441-mic-bus","U3","INMP441",31,-16);
      const amp=part("max98357a-amp-bus","U4","MAX98357A",48,6);
      const speaker=part("speaker-8ohm","LS1","8 Ω / 2 W",85,6);
      const input=part("header2","J1","5 V / 2 A DC",-89,-23);
      const serial=part("header3","J2","3.3 V UART",33,31);
      terminals(esp,[["1","GND"],["2","+3V3"],["3","EN"],["12","RECORD"],["15","GND"],["25","BOOT"],
        ["34","U0RX"],["35","U0TX"],["38","GND"]]);
      terminals(reg,[["3","+5V"],["4","GND"],["5","+3V3"]]);
      terminals(mic,[["VDD","+3V3"],["GND","GND"],["LR","GND"]]);
      // Amplifier power leaves to a label; speaker pins are directly wired below it.
      terminals(amp,[["VIN","+5V"],["GND","GND"]]); terminals(input,[["1","+5V"],["2","GND"]]);
      terminals(serial,[["1","GND"],["2","U0TX"],["3","U0RX"]]);
      const pin=(part,number)=>c.pinAt(part,c.library.get(part.Kind).pins.find(pin=>pin[2]===number));
      function straight(...points){for(let i=1;i<points.length;i++)c.route(p,points[i-1],points[i],false);}
      function mark(name,at){p.Labels.push({Name:name,X:at[0],Y:at[1]});}
      const micLine=pin(esp,"6");
      straight(micLine,pin(mic,"SD")); mark("MIC_SD",micLine);
      for(const [name,e,m,a,x] of [["I2S_BCLK","11","SCK","BCLK",9],["I2S_WS","10","WS","LRC",15]]){
        const start=pin(esp,e), end=pin(amp,a), branch=[x,start[1]];
        straight(start,pin(mic,m));
        straight(branch,[x,end[1]],end);
        p.Junctions.push({X:branch[0],Y:branch[1],Name:null});
        mark(name,start);
      }
      const data=pin(esp,"36"), din=pin(amp,"DIN");
      straight(data,[5,data[1]],[5,din[1]],din);mark("AMP_DIN",[5,din[1]]);
      for(const [number,source,name] of [["1","OUT+","SPK+"],["2","OUT-","SPK-"]]){
        const a=pin(amp,source), b=pin(speaker,number);
        // Route the upper and lower outputs on separate levels to avoid overlaps.
        const x=number==="1"?68:70;
        straight(a,[x,a[1]],[x,b[1]],b);mark(name,[x,b[1]]);
      }
      for(const [kind,ref,value,x,y,a,b] of [
        ["resistor","R1","10 kΩ",-75,-4,"+3V3","EN"],["capacitor","C1","1 µF",-48,-4,"EN","GND"],
        ["pushbutton","SW2","RESET (NO)",-75,3,"EN","GND"],
        ["resistor","R2","10 kΩ",-75,12,"+3V3","BOOT"],["pushbutton","SW3","BOOT (NO)",-48,12,"BOOT","GND"],
        ["resistor","R3","10 kΩ",-75,24,"+3V3","RECORD"],["pushbutton","SW1","REC (NO)",-48,24,"RECORD","GND"],
        ["resistor","R4","100 kΩ",71,-18,"MIC_SD","GND"],["capacitor","C4","100 nF",71,-11,"+3V3","GND"],
        ["capacitor","C2","10 µF",-75,-36,"+3V3","GND"],["capacitor","C3","100 nF",-48,-36,"+3V3","GND"],
        ["polar","C5","220 µF / 10 V",69,21,"+5V","GND"],
        ["resistor","R5","1 kΩ",-76,33,"+3V3","PWR_LED"],
        ["led","D1","Red LED",-49,33,"GND","PWR_LED"]
      ]) terminals(part(kind,ref,value,x,y),[["1",a],["2",b]]);
      for(const [i,name] of ["+5V","+3V3","GND"].entries())terminals(part("test-point","TP"+(i+1),name,-76+16*i,43),[["1",name]]);
    } else if (category==="esp" || category==="pi") {
      const esp=category==="esp";
      const board=add(esp?"esp-devkitc-v4":"pi-gpio-40",-18,0), port=add("i2c-port",22,0);
      connect([[board,esp?"J2.1":"1","+3V3"],[board,esp?"J2.14":"9","GND"],
        [board,esp?"J3.6":"3","SDA"],[board,esp?"J3.3":"5","SCL"],
        [port,"1","+3V3"],[port,"2","GND"],[port,"3","SDA"],[port,"4","SCL"]]);
    } else if (category==="radio") {
      const tuner=add("fm-tuner",-14,0), out=add("audio-out",20,0);
      connect([[tuner,"6","AUDIO_L"],[tuner,"7","AUDIO_R"],[tuner,"2","GND"],
        [out,"1","AUDIO_L"],[out,"2","AUDIO_R"],[out,"3","GND"]]);
    } else if (category==="ham") {
      const antenna=add("rf-in",-32,0), filter=add("rx-filter",0,0), receiver=add("rx-front-end",32,0);
      connect([[antenna,"1","ANT_RF"],[filter,"1","ANT_RF"],[filter,"3","RX_RF"],[receiver,"1","RX_RF"],
        [antenna,"2","RF_GND"],[filter,"2","RF_GND"],[receiver,"2","RF_GND"]]);
    } else if (category==="tv") {
      const board=add("tv-main",-32,0), driver=add("tv-led-driver",0,0), string=add("tv-led-strip",32,0);
      connect([[board,"3","BL_EN"],[board,"4","DIM"],[board,"2","GND"],
        [driver,"3","BL_EN"],[driver,"4","DIM"],[driver,"2","GND"],
        [driver,"5","LED_PLUS"],[driver,"6","LED_MINUS"],[string,"1","LED_PLUS"],[string,"2","LED_MINUS"]]);
    }
    return p;
  }
  function ledLab(c) {
    const p=c.empty();
    const add=(kind,x,y,turn,value)=>{
      const part=c.newPart(p,kind,[x,y],turn);
      if(value)part.Value=value;
      p.Parts.push(part);return part;
    };
    const route=(...points)=>{for(let i=1;i<points.length;i++)c.route(p,points[i-1],points[i],false);};
    const mark=(Name,X,Y)=>p.Labels.push({Name,X,Y});
    const dot=(X,Y)=>p.Junctions.push({X,Y,Name:null});
    add("battery-6",-29,-9,2);
    add("switch",-11,-9,0);
    add("resistor",6,-9,0,"330 Ω");
    add("led-red",20,-9,2);
    add("resistor",6,2,0,"470 Ω");
    add("led-green",20,2,2);
    route([-33,-9],[-37,-9],[-37,7],[27,7],[27,-9],[24,-9]);
    route([-25,-9],[-15,-9]); route([-7,-9],[2,-9]); route([10,-9],[16,-9]);
    route([-1,-9],[-1,2],[2,2]); route([10,2],[16,2]); route([24,2],[27,2]);
    dot(-1,-9);dot(27,2);
    mark("BAT_6V",-21,-9);mark("LED_RAIL",-5,-9);mark("RED_A",13,-9);mark("GREEN_A",13,2);mark("GND",-34,7);
    add("test-point",-29,18,2,"Pulse input");
    add("resistor",-11,18,0,"220 Ω");
    add("led-blue",20,18,2);
    add("capacitor",6,24,1,"470 nF");
    route([-25,18],[-15,18]);route([-7,18],[16,18]);
    route([6,18],[6,20]);route([6,28],[6,31],[27,31],[27,18],[24,18]);route([27,7],[27,18]);
    dot(6,18);dot(27,18);dot(27,7);
    mark("LED_TEST",-25,18);mark("LED_NODE",1,18);
    return p;
  }
  function boardExample(c) {
    const diagrams=typeof BoardDiagrams==="object"?BoardDiagrams:require("./board-diagrams.js");
    const p=c.empty();
    p.Frames=[
      {X:-49,Y:-29,W:38,H:56,Name:"CONTROL BOARD",Grid:true},
      {X:12,Y:-29,W:48,H:28,Name:"DISPLAY / KEYPAD",Grid:true},
      {X:12,Y:5,W:48,H:22,Name:"RELAY / TERMINALS",Grid:true}
    ];
    function part(kind,x,y,ref) {
      const item=c.newPart(p,kind,[x,y],0);
      if (ref) item.Ref=ref;
      p.Parts.push(item);
      return item;
    }
    const control=part("panel-control",-37,-14,"U1");
    const display=part("panel-display",32,-16,"U2");
    part("panel-keypad",50,-15,"U3");
    part("panel-relay",32,17,"K1");
    part("panel-terminal",50,17,"J5");
    const a=part("header8",-16,-15,"J1"), b=part("header8-left",17,-15,"J2");
    const d=part("header4",-16,17,"J3"), e=part("header4-left",17,17,"J4");
    p.Wires.push(...diagrams.cable(p,a,b,c),...diagrams.cable(p,d,e,c));
    for (const [device,pins] of [
      [control,["DATA","CLK","LATCH","KEY","V+","GND"]],
      [display,["DATA","CLK","LATCH","V+","GND"]]
    ]) {
      pins.forEach((Name,i)=>{const [X,Y]=c.pinAt(device,c.library.get(device.Kind).pins[i]);p.Labels.push({X,Y,Name});});
    }
    ["DATA","CLK","LATCH","KEY","V+","GND"].forEach((Name,i)=>{
      const [X,Y]=c.pinAt(a,c.library.get(a.Kind).pins[i]);
      p.Labels.push({X,Y,Name});
    });
    return p;
  }
  return {symbols,categories,starters,starter};
})();
if (typeof module==="object") module.exports=CircuitProfiles;
