import { initMotion } from "/motion.js";

const grid = document.getElementById("grid");
const search = document.getElementById("search");
const clear = document.getElementById("clear");
const sort = document.getElementById("sort");
const sortTabs = [...sort.querySelectorAll("[data-sort]")];
const tags = document.getElementById("tags");
const count = document.getElementById("count");
const nav = document.getElementById("nav");
const marquee = document.getElementById("marquee");

const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 8);
addEventListener("scroll", onScroll, { passive: true });
onScroll();

const { refreshGlow, observeRise } = initMotion();

let items = [];
let activeTag = "";
let sortBy = sortTabs.find((b) => b.getAttribute("aria-selected") === "true")?.dataset.sort || "popular";
let marqueeReady = false;

function escapeHtml(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

function picture(item) {
  const path = item.card || item.image;
  return path && /^\/media\/[0-9a-f]{32}\.(?:png|jpg|webp)$/.test(path) ? path : null;
}

function buildMarquee() {
  if (marqueeReady || !marquee) return;
  const urls = [...new Set(items.map(picture).filter(Boolean))].slice(0, 25);
  if (urls.length < 5) return;
  const durations = [46, 60, 52, 66, 56];
  marquee.innerHTML = durations.map((dur, col) => {
    const set = urls.slice(col * 5, col * 5 + 5);
    const imgs = Array.from({ length: 4 }, () => set).flat()
      .map((src) => `<img src="${src}" alt="" width="480" height="300" decoding="async" />`).join("");
    return `<div class="marquee3d__col" style="--dur:${dur}s">${imgs}</div>`;
  }).join("");
  marqueeReady = true;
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
    return `<a class="card" data-glow data-rise href="/theme/${encodeURIComponent(item.slug)}">
      <div class="card__shot">
        ${image ? `<img src="${image}" alt="${escapeHtml(item.name)} preview" loading="lazy" />` : '<div class="card__empty">No preview</div>'}
      </div>
      <div class="card__body">
        <h3 class="card__title">${escapeHtml(item.name)}</h3>
        <div class="card__meta">${by ? `by ${escapeHtml(by)} · ` : ""}${format(item.downloads)} downloads</div>
        ${(item.tags || []).length ? `<ul class="card__tags">${(item.tags || []).slice(0, 4).map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul>` : ""}
      </div>
    </a>`;
  }).join("");
  refreshGlow();
  observeRise(grid);
}

async function load(sortBy) {
  const response = await fetch(`/api/themes?sort=${encodeURIComponent(sortBy)}&page=0&limit=100`);
  if (!response.ok) return;
  items = (await response.json()).items || [];
  buildMarquee();
  const popular = new Map();
  for (const item of items) {
    for (const tag of item.tags || []) popular.set(tag, (popular.get(tag) || 0) + 1);
  }
  const top = [...popular.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([tag]) => tag);
  tags.innerHTML = [
    '<button class="tag" type="button" data-tag="" aria-pressed="true">All</button>',
    ...top.map((tag) => `<button class="tag" type="button" data-tag="${escapeHtml(tag)}" aria-pressed="false">${escapeHtml(tag)}</button>`),
  ].join("");
  render();
}

function selectSort(button) {
  sortBy = button.dataset.sort;
  for (const el of sortTabs) {
    const on = el === button;
    el.setAttribute("aria-selected", String(on));
    el.tabIndex = on ? 0 : -1;
  }
  load(sortBy);
}

search.addEventListener("input", () => {
  clear.hidden = !search.value;
  render();
});
clear.addEventListener("click", () => {
  search.value = "";
  clear.hidden = true;
  render();
  search.focus();
});
sort.addEventListener("click", (event) => {
  const button = event.target.closest("[data-sort]");
  if (button) selectSort(button);
});
sort.addEventListener("keydown", (event) => {
  const keys = { ArrowLeft: -1, ArrowRight: 1, Home: "first", End: "last" };
  if (!(event.key in keys)) return;
  const current = sortTabs.findIndex((b) => b.getAttribute("aria-selected") === "true");
  const delta = keys[event.key];
  const next = delta === "first" ? 0 : delta === "last" ? sortTabs.length - 1 : (current + delta + sortTabs.length) % sortTabs.length;
  event.preventDefault();
  sortTabs[next].focus();
  selectSort(sortTabs[next]);
});
tags.addEventListener("click", (event) => {
  const button = event.target.closest(".tag");
  if (!button) return;
  activeTag = button.dataset.tag || "";
  for (const el of tags.querySelectorAll(".tag")) el.setAttribute("aria-pressed", String(el === button));
  render();
});

load(sortBy);
