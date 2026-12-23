// Shareable, self-contained PNGs of the current visual, never a viewport screenshot.
// Tables keep every displayed column (including horizontally hidden ones), row order,
// filtering and pagination. Charts are redrawn at a consistent export resolution.
const SELECTOR = "table,.chart,.bars";
const targets = new WeakMap(), controls = new WeakMap();
const ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M5 11v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const C = { bg:"#0d1310",panel:"#121915",alt:"#17201b",line:"#2b3830",ink:"#eef2ee",muted:"#9fb0a6",gold:"#d9b24c",green:"#2f8f64",bad:"#b9553d" };
const FONT = "Barlow, Arial, sans-serif";
const textOf = el => {
  if (!el) return "";
  const copy = el.cloneNode(true);
  copy.querySelectorAll(".av,.tip,svg,[data-visual-share],[aria-hidden=true]").forEach(x=>x.remove());
  copy.querySelectorAll("br").forEach(x=>x.replaceWith(" "));
  copy.querySelectorAll("small").forEach(x=>x.prepend(" "));
  return copy.textContent.replace(/\s+/g," ").trim();
};
const headingOf = target => {
  const panel = target.closest(".panel");
  const title = textOf(panel?.querySelector(":scope > .ph h2"));
  const label = target.getAttribute("aria-label") || target.closest(".scroll")?.getAttribute("aria-label");
  const page = textOf(target.closest("main")?.querySelector("h1"));
  return title || (label && !["Table","Chart","Heatmap"].includes(label) ? label : "") || page || (target.tagName==="TABLE"?"Table":"Chart");
};

// Idempotent; called after route changes and each local table redraw.
export function installVisualShares(root) {
  for (const target of root.querySelectorAll(SELECTOR)) {
    if (controls.get(target)?.isConnected) continue;
    const isTable = target.tagName==="TABLE", tableBox = target.closest(".tbl"), panel = target.closest(".panel");
    let toolbar = tableBox?.querySelector(".tt");
    if (!toolbar && !tableBox && panel?.querySelectorAll(SELECTOR).length===1) toolbar=panel.querySelector(":scope > .ph");
    if (!toolbar) {
      toolbar=document.createElement("div");
      toolbar.className=tableBox?"tt visual-sharebar":"visual-sharebar";
      const block=isTable?(target.closest(".scroll")||target):target;
      block.before(toolbar);
    }
    const button=document.createElement("button");
    button.type="button";button.className="visual-share-icon";button.dataset.visualShare="";
    const label="Share "+(isTable?"table":"chart")+": "+headingOf(target);
    button.setAttribute("aria-label",label);button.title=label;
    button.innerHTML=ICON;
    toolbar.append(button);targets.set(button,target);controls.set(target,button);
  }
}
export const visualShareTarget = button => targets.get(button);
const contextOf = target => {
  const main=target.closest("main"), page=textOf(main?.querySelector("h1")), title=headingOf(target);
  const params=[...(main?.querySelectorAll("form.filters select,form[data-cmp] select")||[])].map(s=>s.selectedOptions[0]?.textContent.trim()).filter(v=>v&&v!=="—");
  const scenario=textOf(main?.querySelector(".goat-scenario-summary"));
  return [page!==title?page:"",scenario,...params.slice(0,5)].filter(Boolean).join(" · ");
};
const cellModel = (cell, heat) => ({
  text:textOf(cell),span:Math.max(1,cell.colSpan||1),
  header:cell.tagName==="TH",sorted:cell.hasAttribute("aria-sort"),
  gold:cell.classList.contains("best")||cell.classList.contains("gold")||!!cell.querySelector(".best,.gold"),
  fill:heat&&!cell.classList.contains("nil")&&cell.tagName==="TD"?getComputedStyle(cell).backgroundColor:null
});
export function snapshotTable(table) {
  const heat=table.classList.contains("heat"), header=[...(table.tHead?.rows||[])].map(r=>[...r.cells].map(c=>cellModel(c,heat)));
  const rows=[...table.tBodies].flatMap(b=>[...b.rows]).map(r=>[...r.cells].map(c=>cellModel(c,heat)));
  if (header[0]?.[0]&&!header[0][0].text) header[0][0].text=heat?"Manager":"Metric";
  if (table.classList.contains("vs")&&!header.length) {
    const names=[...(table.closest("main")?.querySelectorAll(".score > div h2")||[])].map(textOf);
    header.push([names[0]||"First manager","Statistic",names[1]||"Second manager"].map(text=>({text,span:1,header:true})));
  }
  return {header,rows,heat};
}
export function snapshotBars(list) {
  return {diverging:list.classList.contains("two"),rows:[...list.querySelectorAll(":scope > li")].map(li=>{
    const bar=li.querySelector(".tr i");
    return {label:textOf(li.firstElementChild),value:textOf(li.lastElementChild),fraction:Math.min(1,Math.max(0,parseFloat(bar?.style.width||"0")/100)),negative:bar?.classList.contains("neg")||false,hot:bar?.classList.contains("hot")||false};
  })};
}
export function exportFilename(title) {
  return (title.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,75)||"league-visual")+".png";
}
const setFont=(ctx,size=16,weight=500)=>{ctx.font=weight+" "+size+"px "+FONT;};
export function wrapShareText(ctx,text,max) {
  const output=[];let line="";
  for (const word of String(text||"").split(/\s+/)) {
    if (!word) continue;
    const next=line?line+" "+word:word;
    if (ctx.measureText(next).width<=max) {line=next;continue;}
    if (line) output.push(line);
    line="";
    for (const ch of word) {
      if (line && ctx.measureText(line+ch).width>max) {output.push(line);line="";}
      line+=ch;
    }
  }
  if (line) output.push(line);
  return output.length?output:[""];
}
// Place span-aware cells. Text never vanishes behind mobile sticky columns.
export function layoutTable(ctx, model) {
  const all=[...model.header,...model.rows], count=Math.max(1,...all.map(row=>row.reduce((n,c)=>n+c.span,0)));
  const widths=Array.from({length:count},()=>76);
  for (const row of all) {
    let col=0;
    for(const cell of row) {
      if(cell.span===1) {
        setFont(ctx,16,cell.header?700:500);
        widths[col]=Math.max(widths[col],Math.min(col===0?270:220,Math.ceil(ctx.measureText(cell.text).width)+28));
      }
      col+=cell.span;
    }
  }
  const total=widths.reduce((a,b)=>a+b,0);
  if(total<656) widths[widths.length-1]+=656-total;
  const measure=(cells,head)=>{
    let column=0;
    const placed=cells.map(cell=>{
      const w=widths.slice(column,column+cell.span).reduce((a,b)=>a+b,0);
      const x=widths.slice(0,column).reduce((a,b)=>a+b,0);
      const left=column===0||cell.header&&!head||(!model.heat&&/[A-Za-z]/.test(cell.text)&&!/^[+-]?\d/.test(cell.text));
      column+=cell.span;
      setFont(ctx,16,head||cell.header?700:500);
      return {...cell,x,w,left,lines:wrapShareText(ctx,cell.text,Math.max(24,w-24))};
    });
    return {head,cells:placed,height:Math.max(42,...placed.map(c=>c.lines.length*21+18))};
  };
  const items=[...model.header.map(r=>measure(r,true)),...model.rows.map(r=>measure(r,false))];
  return {width:widths.reduce((a,b)=>a+b,0),height:items.reduce((a,r)=>a+r.height,0),items};
}
function createFrame(W,H) {
  // Bounded pixel count works even on phone browsers with strict canvas limits.
  const scale=Math.min(2,4096/Math.max(W,H),Math.sqrt(12e6/(W*H)));
  const canvas=document.createElement("canvas");
  canvas.width=Math.ceil(W*scale);canvas.height=Math.ceil(H*scale);
  const ctx=canvas.getContext("2d");
  if(!ctx)throw Error("Canvas unavailable");
  ctx.scale(scale,scale);ctx.fillStyle=C.bg;ctx.fillRect(0,0,W,H);
  return {canvas,ctx};
}
function fit(ctx,text,x,y,width,size=32,weight=700,color=C.ink) {
  let px=size;setFont(ctx,px,weight);
  while(ctx.measureText(text).width>width&&px>12)setFont(ctx,--px,weight);
  ctx.fillStyle=color;ctx.textAlign="left";ctx.fillText(text,x,y,width);
}
function metaFrame(ctx,W,H,meta,footerY) {
  ctx.fillStyle=C.green;ctx.fillRect(0,0,W,7);ctx.fillStyle=C.gold;ctx.fillRect(24,0,88,7);
  fit(ctx,meta.league,24,30,W-48,15,700,C.gold);
  fit(ctx,meta.title,24,69,W-48,32,700,C.ink);
  fit(ctx,meta.context||meta.kind,24,94,W-48,16,500,C.muted);
  ctx.fillStyle=C.line;ctx.fillRect(24,footerY,W-48,1);
  fit(ctx,[meta.scope,meta.updated?"Data "+meta.updated:""].filter(Boolean).join(" · "),24,H-25,W-48,14,500,C.muted);
}
function drawTable(ctx,layout,model,startX,startY) {
  let y=startY;
  layout.items.forEach((row,i)=>{
    const fill=row.head?"#223029":i%2?C.panel:C.alt;
    ctx.fillStyle=fill;ctx.fillRect(startX,y,layout.width,row.height);
    for(const cell of row.cells){
      const x=startX+cell.x;
      if(cell.fill&&cell.fill!=="rgba(0, 0, 0, 0)"&&cell.fill!=="transparent"){ctx.fillStyle=cell.fill;ctx.fillRect(x+2,y+2,cell.w-4,row.height-4);}
      ctx.fillStyle=C.line;ctx.fillRect(x,y,1,row.height);
      setFont(ctx,16,row.head||cell.header?700:500);ctx.fillStyle=cell.gold||cell.sorted?C.gold:row.head?C.muted:C.ink;
      ctx.textAlign=cell.left?"left":model.heat?"center":"right";
      const tx=cell.left?x+12:model.heat?x+cell.w/2:x+cell.w-12;
      const first=y+(row.height-cell.lines.length*21)/2+16;
      cell.lines.forEach((line,j)=>ctx.fillText(line,tx,first+j*21,Math.max(1,cell.w-24)));
    }
    ctx.fillStyle=C.line;ctx.fillRect(startX,y+row.height-1,layout.width,1);y+=row.height;
  });
}
function legendLayout(ctx,legend,W) {
  setFont(ctx,15,600);
  let x=24,y=114;
  const items=legend.map(item=>{
    const w=ctx.measureText(item.name).width+34;
    if(x>24&&x+w>W-24){x=24;y+=26;}
    const pos={...item,x,y};x+=w;return pos;
  });
  return {items,height:items.length?y-114+30:0};
}
async function drawSvg(ctx,model,x,y) {
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+model.width+'" height="'+model.height+'" viewBox="0 0 '+model.width+' '+model.height+'" fill="none"><style>text{fill:#a3b3a9;font:500 13px Arial,sans-serif}.nm{fill:#eef2ee}.g{stroke:#ffffff12}.mk{stroke:#ffffff5c;stroke-dasharray:5 5}</style>'+model.markup+'</svg>';
  const uri=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml;charset=utf-8"}));
  try {
    const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error("Chart image could not be rendered"));i.src=uri;});
    ctx.drawImage(img,x,y,model.width,model.height);
  } finally {URL.revokeObjectURL(uri);}
}
export async function renderVisualImage(target,{league="League history",updated="",chartModel=null}={}) {
  try{await document.fonts?.load("600 16px Barlow");}catch{}
  const isTable=target.tagName==="TABLE", isBars=target.classList.contains("bars");
  const title=headingOf(target);
  const meta={title,league,updated,context:contextOf(target),kind:isTable?"Table":"Chart",scope:isTable?"Current table view":"Chart"};
  const probe=document.createElement("canvas").getContext("2d");
  if(!probe)throw Error("Canvas unavailable");
  let W,H,frame;
  if(isTable){
    const model=snapshotTable(target), layout=layoutTable(probe,model);
    W=layout.width+48;H=118+layout.height+62;
    const page=textOf(target.closest(".tbl")?.querySelector(".pg span"));
    meta.scope=page?"Rows "+page+" · current table page":model.rows.length+" displayed rows";
    frame=createFrame(W,H);metaFrame(frame.ctx,W,H,meta,H-54);drawTable(frame.ctx,layout,model,24,112);
  } else if(isBars){
    const model=snapshotBars(target), rows=model.rows;W=960;H=118+Math.max(1,rows.length)*44+62;
    frame=createFrame(W,H);const x=frame.ctx;metaFrame(x,W,H,meta,H-54);
    rows.forEach((r,i)=>{
      const y=113+i*44,left=232,track=W-left-132,mid=left+track/2;
      fit(x,r.label,24,y+23,192,16,600);
      x.fillStyle=C.alt;x.fillRect(left,y+10,track,14);
      if(model.diverging){x.fillStyle="#77857d";x.fillRect(mid,y+9,1,16);}
      x.fillStyle=r.negative?C.bad:r.hot?C.gold:C.green;
      const length=track*r.fraction;
      x.fillRect(model.diverging?(r.negative?mid-length:mid):left,y+10,length,14);
      setFont(x,17,700);x.textAlign="right";x.fillStyle=C.ink;x.fillText(r.value,W-24,y+23,100);
    });
  } else {
    if(!chartModel)throw Error("No rendered chart available");
    W=chartModel.width+48;
    const legend=legendLayout(probe,chartModel.legend||[],W);
    H=112+legend.height+chartModel.height+62;frame=createFrame(W,H);
    metaFrame(frame.ctx,W,H,meta,H-54);
    for(const l of legend.items){frame.ctx.fillStyle=l.color;frame.ctx.fillRect(l.x,l.y,12,12);fit(frame.ctx,l.name,l.x+19,l.y+12,W-l.x-40,15,600);}
    await drawSvg(frame.ctx,chartModel,24,112+legend.height);
  }
  return {url:frame.canvas.toDataURL("image/png"),title,filename:exportFilename(title),note:isTable?"Includes every displayed column and the currently displayed rows.":"Includes the plotted data and chart legend (when applicable).",alt:title+" — "+meta.context};
}
