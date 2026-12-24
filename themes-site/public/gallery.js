const grid = document.getElementById("grid");
const search = document.getElementById("search");
const sort = document.getElementById("sort");
const tags = document.getElementById("tags");
const count = document.getElementById("count");

let items = [];
let activeTag = "";

function escapeHtml(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

function picture(item) {
  const path = item.card || item.image;
  return path && /^\/media\/[0-9a-f]{32}\.(?:png|jpg|webp)$/.test(path) ? path : null;
}

function render() {
  const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter((item) => {
    if (activeTag && !(item.tags || []).includes(activeTag)) return false;
    const hay = [item.name, item.blurb, item.owner?.name, item.owner?.login, ...(item.tags || [])].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  count.textContent = `${shown.length} theme${shown.length === 1 ? "" : "s"}`;
  if (!shown.length) {
    grid.innerHTML = '<p class="empty-state">No themes match that search.</p>';
    return;
  }
  grid.innerHTML = shown.map((item) => {
    const image = picture(item);
    const by = item.owner?.name || item.owner?.login || "";
    const format = (n) => new Intl.NumberFormat("en-US").format(n || 0);
    return `<a class="card" href="/theme/${encodeURIComponent(item.slug)}">
      ${image ? `<img class="shot" src="${image}" alt="${escapeHtml(item.name)} preview" loading="lazy" />` : '<div class="shot empty">No preview</div>'}
      <div class="body">
        <h2>${escapeHtml(item.name)}</h2>
        <div class="meta">${by ? `by ${escapeHtml(by)} · ` : ""}${format(item.downloads)} downloads</div>
        <div class="tags-mini">${(item.tags || []).slice(0, 4).map((t) => `<i>${escapeHtml(t)}</i>`).join("")}</div>
      </div>
    </a>`;
  }).join("");
}

async function load(sortBy) {
  const response = await fetch(`/api/themes?sort=${encodeURIComponent(sortBy)}&page=0&limit=100`);
  if (!response.ok) return;
  items = (await response.json()).items || [];
  const popular = new Map();
  for (const item of items) {
    for (const tag of item.tags || []) popular.set(tag, (popular.get(tag) || 0) + 1);
  }
  const top = [...popular.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([tag]) => tag);
  tags.innerHTML = ['<button class="tag on" data-tag="">All</button>', ...top.map((tag) => `<button class="tag" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`)].join("");
  render();
}

search.addEventListener("input", render);
sort.addEventListener("change", () => load(sort.value));
tags.addEventListener("click", (event) => {
  const button = event.target.closest(".tag");
  if (!button) return;
  activeTag = button.dataset.tag || "";
  for (const el of tags.querySelectorAll(".tag")) el.classList.toggle("on", el === button);
  render();
});

load(sort.value);
