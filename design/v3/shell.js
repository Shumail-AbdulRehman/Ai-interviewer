const P={mic:'<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',check:'<path d="M20 6 9 17l-5-5"/>',back:'<path d="m15 18-6-6 6-6"/>',next:'<path d="m9 18 6-6-6-6"/>',home:'<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',grid:'<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',chart:'<path d="M4 20V11M10 20V4M16 20v-6M21 20H3"/>',file:'<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/><circle cx="9" cy="7" r="4"/>',link:'<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.700 1.700M14 11a5 5 0 0 0-7.500-.500l-3 3a5 5 0 0 0 7 7l1.700-1.700"/>',plus:'<path d="M12 5v14M5 12h14"/>',down:'<path d="m6 9 6 6 6-6"/>',updown:'<path d="m7 15 5 5 5-5M7 9l5-5 5 5"/>',dl:'<path d="M12 3v12m-5-5 5 5 5-5M4 21h16"/>',play:'<path d="M6 4v16l14-8z"/>',repeat:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',pause:'<path d="M9 5v14M15 5v14"/>',out:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'};
const ic=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const mark='<span class="mark" aria-hidden="true"><i></i><i></i></span>';
document.querySelectorAll("[data-i]").forEach(e=>{e.outerHTML=ic(e.dataset.i)});
document.querySelectorAll("[data-brand]").forEach(e=>{e.className="brand";e.innerHTML=mark+(e.dataset.brand||"viva")});

/* one sidebar for both roles: the current course is open, the others are one click away */
const s=document.querySelector("[data-side]");
if(s){
  const [role,course,at]=s.dataset.side.split(":"),T=role==="t";
  const C=T?[["ds","DS","Data Structures","CS-212",42,6],["os","OS","Operating Systems","CS-330",38,0],["de","DE","Data Structures, evening","CS-212E",29,1],["cc","CC","Compiler Construction","CS-401",24,0]]
           :[["ds","DS","Data Structures","CS-212",1,0],["os","OS","Operating Systems","CS-330",1,0],["db","DB","Database Systems","CS-315",0,0]];
  const cur=b=>b?' aria-current="page"':"";
  const sub=(k,h,i,t,n)=>`<a href="${h}"${cur(at===k)}>${ic(i)}${t}${n?`<span class="n">${n}</span>`:""}</a>`;
  const item=([id,m,n,code,x,todo])=>{const on=id===course,href=T?(id==="ds"?"home.html":"#"):(id==="ds"?"student-course.html":"#");
    const badge=T?(todo?`<span class="pill" title="${todo} things need you">${todo}</span>`:""):"";
    const note=T?`${code} · ${x} students`:code+(x?` · <em>${x} open</em>`:"");
    return `<li class="${on?"on":""}"><a class="crs" href="${href}"${cur(on&&!T)}><span class="tile" aria-hidden="true">${m}</span><span class="ct"><b>${n}</b><small>${note}</small></span>${on&&T?"":badge}</a>${on&&T?`<div class="sub">${sub("home","home.html","chart","Overview")}${sub("as","assignments.html","file","Assignments",6)}${sub("st","students.html","users","Students",42)}</div>`:""}</li>`};
  const nav=`<nav aria-label="Main"><a class="top-l" href="${T?"courses.html":"student-home.html"}"${cur(at==="all")}>${ic(T?"grid":"home")}${T?"All courses":"Home"}</a></nav>
    <nav aria-label="Courses"><h2 class="grp">${T?"Courses":"Your courses"}</h2><ul class="crss">${C.map(item).join("")}</ul><a class="add" href="${T?"#":"join.html"}"${cur(at==="join")}><span class="tile">${ic("plus")}</span>${T?"New course":"Join a course"}</a></nav>`;
  const acct=`<details class="acct menu"><summary><span class="av">${T?"AS":"HR"}</span><span class="ct"><b>${T?"Dr. Siddiqui":"Hamza Raza"}</b><small>${T?"Teacher":"Student"}</small></span>${ic("updown")}</summary><div class="pop"><a href="sign-in.html">${ic("out")}Log out</a></div></details>`;
  const home=T?"courses.html":"student-home.html";
  s.className="side";s.setAttribute("aria-label","Sidebar");
  s.innerHTML=`<a class="brand" href="${home}">${mark}viva</a><div class="scroll">${nav}</div>${acct}`;
  const name=course?C.find(c=>c[0]===course)[2]:(T?"All courses":"Home");
  const m=document.createElement("header");m.className="mnav";
  m.innerHTML=`<a class="brand" href="${home}" aria-label="Viva home">${mark}</a><details class="menu mm"><summary><b>${name}</b>${ic("down")}</summary><div class="pop">${nav}${acct.replace("acct menu","acct")}</div></details>${T&&course?`<nav class="mt" aria-label="Course pages">${sub("home","home.html","chart","Overview")}${sub("as","assignments.html","file","Assignments")}${sub("st","students.html","users","Students")}</nav>`:""}`;
  s.after(m);
}
document.querySelectorAll("[data-bars]").forEach(e=>{e.innerHTML=[.25,.5,.8,.45,1,.7,.35,.9,.55,.3,.65,.2].slice(0,+e.dataset.bars).map(l=>`<i style="--l:${l}"></i>`).join("")});

/* charts */
const svg=(w,h,x,l)=>`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${l?`role="img" aria-label="${l}"`:'aria-hidden="true"'}>${x}</svg>`;
const V=n=>`var(--${n})`;
function line(el){ // median with the middle half of the class behind it
  const d=JSON.parse(el.dataset.line),W=el.clientWidth,H=232,L=26,R=44,T=14,B=30,n=d.length,x=i=>L+(W-L-R)*(n>1?i/(n-1):.5),y=v=>T+(H-T-B)*(1-v/10);
  const low=d.reduce((a,b,i)=>b.m<d[a].m?i:a,0);let g="";
  for(const t of[0,5,10])g+=`<line x1="${L}" x2="${W-R+14}" y1="${y(t)}" y2="${y(t)}" stroke="${V("line")}"/><text x="${L-9}" y="${y(t)+4}" text-anchor="end" class="tk">${t}</text>`;
  g+=`<path d="M${d.map((p,i)=>`${x(i)},${y(p.hi)}`).join("L")}L${d.map((p,i)=>`${x(i)},${y(p.lo)}`).reverse().join("L")}Z" fill="${V("blue")}" opacity=".1"/>`;
  g+=`<polyline points="${d.map((p,i)=>`${x(i)},${y(p.m)}`).join(" ")}" fill="none" stroke="${V("blue")}" stroke-width="2" stroke-linejoin="round"/>`;
  d.forEach((p,i)=>{const k=W<460&&p.s?p.s:p.n;g+=`<g class="pt" tabindex="0" data-tip="<b>${p.n}</b><br>Median ${p.m.toFixed(1)}<br>Middle half of the class: ${p.lo} to ${p.hi}"><rect x="${x(i)-26}" y="${T}" width="52" height="${H-T}" fill="transparent"/><circle cx="${x(i)}" cy="${y(p.m)}" r="5" fill="${V("blue")}" stroke="#fff" stroke-width="2"/></g><text x="${x(i)}" y="${H-6}" text-anchor="${i?i===n-1?"end":"middle":"start"}" ${i===n-1?`dx="22"`:i?"":`dx="-8"`} class="tk">${k}</text>`;
    if(i===low||i===n-1)g+=`<text x="${i===n-1?x(i)+12:x(i)}" y="${i===n-1?y(p.m)+5:y(p.m)-13}" text-anchor="${i===n-1?"start":"middle"}" class="vl">${p.m.toFixed(1)}</text>`});
  el.innerHTML=svg(W,H,g,"Median mark by assignment: "+d.map(p=>p.n+" "+p.m).join(", "));
}
function spark(el){ // marks 2 to 10, faint line at 5
  const d=JSON.parse(el.dataset.spark),W=+el.dataset.w||96,H=+el.dataset.h||40,x=i=>6+(W-12)*(d.length>1?i/(d.length-1):1),y=v=>6+(H-12)*(1-(Math.max(2,v)-2)/8),e=d.length-1;
  el.innerHTML=svg(W,H,`<line x1="0" x2="${W}" y1="${y(5)}" y2="${y(5)}" stroke="${V("line-strong")}" stroke-width="1"/><polyline points="${d.map((v,i)=>`${x(i)},${y(v)}`).join(" ")}" fill="none" stroke="${V("ink-2")}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(e)}" cy="${y(d[e])}" r="4.500" fill="${d[e]<5?V("red"):V("blue")}" stroke="#fff" stroke-width="2"/>`,"Marks over time: "+d.join(", "));
}
const draw=()=>{document.querySelectorAll("[data-line]").forEach(line);document.querySelectorAll("[data-spark]").forEach(spark)};
draw();let rz;addEventListener("resize",()=>{clearTimeout(rz);rz=setTimeout(draw,80)});

/* tooltip, by pointer and by keyboard */
const tip=document.createElement("div");tip.className="tip";tip.setAttribute("role","status");tip.hidden=true;document.body.append(tip);
const show=e=>{const t=e.target.closest?.("[data-tip]");if(!t){tip.hidden=true;return}tip.innerHTML=t.dataset.tip;tip.hidden=false;const r=(t.querySelector("circle")||t).getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;tip.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+"px";tip.style.top=(r.top-h-10<8?r.bottom+10:r.top-h-10)+"px"};
addEventListener("pointerover",show);addEventListener("focusin",show);addEventListener("focusout",()=>tip.hidden=true);addEventListener("scroll",()=>tip.hidden=true,true);
document.querySelectorAll(".tabs").forEach(t=>t.onclick=e=>{const b=e.target.closest("button");if(!b)return;t.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));const k=b.dataset.f;if(k!==undefined)document.querySelectorAll("[data-k]").forEach(r=>r.hidden=!!k&&!r.dataset.k.split(" ").includes(k))});
