"use strict";
(() => {
  window.circuitTransport={
    importScan(language) {
      const input=document.createElement("input");
      input.type="file";
      input.accept=".pdf,.jpg,.jpeg,.png,.webp,.bmp,image/jpeg,image/png,image/webp,application/pdf";
      input.hidden=true;
      document.body.append(input);
      return new Promise((resolve,reject)=>{
        input.addEventListener("cancel",()=>{input.remove();resolve(null);},{once:true});
        input.addEventListener("change",()=>{
          const [file]=input.files;input.remove();
          if(!file){resolve(null);return;}
          ScanWeb.open(file,language).then(resolve,err=>{
            if(["scanTooLarge","scanPassword","scanPage","complex"].includes(err?.message))resolve({error:err.message});
            else reject(err);
          });
        },{once:true});
        input.click();
      });
    },
    async save(data, filename) {
      const link=document.createElement("a");
      const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:"application/octet-stream"}));
      link.href=url;link.download=filename;
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),3000);
      return filename;
    }
  };
})();
