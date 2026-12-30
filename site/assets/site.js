(() => {
  const dialog = document.querySelector("#project-dialog");
  const title = document.querySelector("#dialog-title");
  const kind = document.querySelector("#dialog-kind");
  const content = document.querySelector("#dialog-content");
  const close = document.querySelector("#dialog-close");
  const projects = [...document.querySelectorAll(".project")];
  const filters = document.querySelector(".filters");
  const filterStatus = document.querySelector("#filter-status");
  let opener;

  if (typeof dialog.showModal === "function") {
    for (const project of projects) {
      const details = project.querySelector("details");
      const summary = details.querySelector("summary");
      summary.setAttribute("aria-haspopup", "dialog");
      summary.addEventListener("click", (event) => {
        event.preventDefault();
        opener = summary;
        title.textContent = project.querySelector("h3").textContent;
        kind.textContent = project.querySelector(".project-kind").textContent;
        content.replaceChildren(details.querySelector(".details-content").cloneNode(true));
        dialog.showModal();
      });
    }
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => opener?.focus());
  }

  filters.hidden = false;
  filters.addEventListener("click", (event) => {
    const button = event.target.closest("[data-filter]");
    if (!button) return;
    const filter = button.dataset.filter;
    for (const control of filters.querySelectorAll("button")) {
      control.setAttribute("aria-pressed", String(control === button));
    }
    let visible = 0;
    for (const project of projects) {
      const matches = filter === "all" || project.dataset.category.split(" ").includes(filter);
      project.hidden = !matches;
      visible += Number(matches);
    }
    filterStatus.textContent = `${visible} ${visible === 1 ? "project" : "projects"} shown`;
  });

  const toggle = document.querySelector("#scene-toggle");
  const status = document.querySelector("#scene-status");
  const root = document.documentElement;
  let loading;
  function loadScene() {
    if (loading || root.classList.contains("live-3d")) return;
    root.classList.add("loading-3d");
    toggle.hidden = true;
    status.hidden = false;
    status.textContent = "Loading 3D";
    loading = new Promise((resolve, reject) => {
      if (window.startPortfolioScene) return resolve();
      if (typeof window.inlinePortfolioScene === "function") {
        window.inlinePortfolioScene();
        resolve();
      } else {
        const bundle = document.createElement("script");
        bundle.src = "./assets/scene.js";
        bundle.onload = resolve;
        bundle.onerror = reject;
        document.head.append(bundle);
      }
    }).then(() => window.startPortfolioScene())
      .catch((error) => {
        console.warn("The interactive portfolio scene could not start.", error);
        status.hidden = true;
        toggle.hidden = false;
      }).finally(() => {
        root.classList.remove("loading-3d");
        loading = undefined;
      });
  }
  toggle.addEventListener("click", loadScene);
  root.classList.add("loading-3d");
  requestAnimationFrame(() => setTimeout(loadScene, 0));
})();
