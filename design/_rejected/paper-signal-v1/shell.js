// Prototype only: injects the shared sidebar so every screen file stays short.
// <aside class="side" data-shell="teacher|student" data-current="home|students|new|a3|a4|a2|a1|mine"></aside>
(() => {
  const ic = {
    home: '<path d="M3.5 10.5 12 4l8.5 6.5V20h-6v-6h-5v6h-6z"/>',
    students: '<circle cx="9" cy="8.5" r="3.5"/><path d="M3 19.5c.7-3.2 3.1-5 6-5s5.3 1.8 6 5M16 5a3.5 3.5 0 0 1 0 7M18.5 14.6c1.4.8 2.2 2.4 2.5 4.9"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    book: '<path d="M4.5 5.5c2.5-1 5-1 7.5.5 2.5-1.5 5-1.5 7.5-.5v13c-2.5-1-5-1-7.5.5-2.5-1.5-5-1.5-7.5-.5z"/><path d="M12 6v13"/>',
  };
  const svg = k => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ic[k]}</svg>`;
  const cur = (el, k) => (el.dataset.current === k ? ' aria-current="page"' : "");
  document.querySelectorAll("[data-shell]").forEach(el => {
    if (el.dataset.shell === "student") {
      el.innerHTML = `<a class="brand" href="index.html"><i></i>viva</a>
        <nav class="nav" aria-label="Main" style="margin-top:20px">
          <a href="my-interview.html"${cur(el, "mine")}>${svg("mic")}My interviews</a>
          <a href="#">${svg("book")}Courses</a></nav>
        <div class="me"><span class="av dark">HR</span><span><b>Hamza Raza</b><small>BSCS-22-041</small></span></div>`;
      return;
    }
    const item = (k, href, title, right, sub, tick, on) => `<a class="item" href="${href}"${cur(el, k)}>
        <div class="t">${title}<span>${right}</span></div><div class="s${on ? " on" : ""}">${sub}</div>${tick || ""}</a>`;
    el.innerHTML = `<a class="brand" href="index.html"><i></i>viva</a>
      <button class="course" type="button" aria-haspopup="listbox"><span><small>Course</small>CS-212 Data Structures</span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 10l4 4 4-4"/></svg></button>
      <nav class="nav" aria-label="Main">
        <a href="home.html"${cur(el, "home")}>${svg("home")}Home<span class="count" aria-label="3 need attention">3</span></a>
        <a href="#"${cur(el, "students")}>${svg("students")}Students</a>
        <a href="create.html"${cur(el, "new")}>${svg("plus")}New assignment</a>
      </nav>
      <div class="group">Interviewing</div>
      ${item("a3", "results.html", "A3 · Hash tables", "31/42", "2 interviewing now", '<div class="tick"><i class="done" style="flex:31"></i><i class="miss" style="flex:2"></i><i style="flex:9"></i></div>', true)}
      <div class="group">Coming up</div>
      ${item("a4", "plan.html", "A4 · Heaps", "22 Dec", "Topics ready")}
      <div class="group">Finished</div>
      ${item("a2", "#", "A2 · Linked lists", "40/41", "Median 7.0", '<div class="tick"><i class="done" style="flex:40"></i><i class="miss" style="flex:1"></i></div>')}
      ${item("a1", "#", "A1 · Arrays", "42/42", "Median 7.5", '<div class="tick"><i class="done"></i></div>')}
      <div class="me"><span class="av dark">AS</span><span><b>Dr. Ayesha Siddiqui</b><small>Professor</small></span></div>`;
  });
})();
