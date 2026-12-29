export function downloadText(text: string, name: string, type: string) { const url=URL.createObjectURL(new Blob([text],{type})); const a=document.createElement("a"); a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),500); }
export const downloadSvg = (svg:string,name:string) => downloadText(svg,name,"image/svg+xml");
export async function svgToPng(svg:string,name:string) { const image=new Image(), url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"})); await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=reject;image.src=url;}); const canvas=document.createElement("canvas");canvas.width=image.width*2;canvas.height=image.height*2;canvas.getContext("2d")!.drawImage(image,0,0,canvas.width,canvas.height);URL.revokeObjectURL(url);canvas.toBlob(blob=>{if(blob){const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),500);}},"image/png"); }
export async function svgToJpeg(svg:string,name:string) { const image=new Image(), url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"})); await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=reject;image.src=url;}); const canvas=document.createElement("canvas");canvas.width=image.width*2;canvas.height=image.height*2;const context=canvas.getContext("2d")!;context.fillStyle="#ffffff";context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);URL.revokeObjectURL(url);canvas.toBlob(blob=>{if(blob){const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),500);}},"image/jpeg",.95); }
export function svgToPdf(svg:string,name:string,page:"letter"|"a4") {
  return worksheetsToPdf([svg],name,page);
}

export async function worksheetsToPdf(pages:Iterable<string>|AsyncIterable<string>, name:string, page:"letter"|"a4",
  progress?:(index:number)=>void, signal?:AbortSignal) {
  const { jsPDF }=await import("jspdf");
  const pdf=new jsPDF({unit:"pt",format:page});
  const size=pdf.internal.pageSize;
  const canvas=document.createElement("canvas");
  let index=0;
  for await(const svg of pages) {
    signal?.throwIfAborted();
    const image=new Image();
    const url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}));
    try {
      image.src=url;
      await image.decode();
      canvas.width=image.width*2;
      canvas.height=image.height*2;
      canvas.getContext("2d")!.drawImage(image,0,0,canvas.width,canvas.height);
      if(index) pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/png"),"PNG",0,0,size.getWidth(),size.getHeight(),String(index),"FAST");
      progress?.(++index);
    } finally {
      URL.revokeObjectURL(url);
    }
    if(progress) await new Promise(resolve=>setTimeout(resolve,0));
  }
  signal?.throwIfAborted();
  pdf.save(name);
}
