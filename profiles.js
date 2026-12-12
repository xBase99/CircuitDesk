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
  const symbols = [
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
  const categories = [
    ["all","모든 부품","All symbols"],["esp","ESP32","ESP32"],["pi","Raspberry Pi","Raspberry Pi"],
    ["radio","라디오","Radio"],["ham","햄 수신기","HAM receiver"],["tv","LED TV","LED TV"]
  ];
  const starters = [
    ["sample","기본 LED","Basic LED"],
    ["esp","ESP32 · I²C 연결","ESP32 · I²C interface"],
    ["pi","Raspberry Pi · I²C 연결","Raspberry Pi · I²C interface"],
    ["radio","라디오 · FM 오디오 경로","Radio · FM audio path"],
    ["ham","햄 · RF 수신 경로","HAM · RF receive path"],
    ["tv","LED TV · 백라이트 신호","LED TV · Backlight signals"]
  ];
  function starter(category,c) {
    if (category==="sample") return c.example();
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
    if (category==="esp" || category==="pi") {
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
  return {symbols,categories,starters,starter};
})();
if (typeof module==="object") module.exports=CircuitProfiles;
