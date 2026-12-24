import { initMotion } from "/motion.js";

const slug = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "");
initMotion();
const nav = document.getElementById("nav");
const shotWrap = document.getElementById("shot-wrap");
const shot = document.getElementById("shot");
const eyebrow = document.getElementById("eyebrow");
const name = document.getElementById("name");
const blurb = document.getElementById("blurb");
const meta = document.getElementById("meta");
const detailTags = document.getElementById("detail-tags");
const install = document.getElementById("install");
const download = document.getElementById("download");
const note = document.getElementById("changelog");
const installPanel = document.getElementById("install-panel");
const noteK = document.getElementById("note-k");
const noteBody = document.getElementById("note-body");

const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 8);
addEventListener("scroll", onScroll, { passive: true });
onScroll();

function escapeHtml(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

const format = (n) => new Intl.NumberFormat("en-US").format(n || 0);
const stat = (label, value) => `<li><small>${escapeHtml(label)}</small><b>${escapeHtml(value)}</b></li>`;

async function main() {
  const response = await fetch(`/api/themes/${encodeURIComponent(slug)}`);
  if (!response.ok) {
    document.title = "Theme not found · soniv themes";
    eyebrow.textContent = "Not found";
    name.textContent = "Theme not found";
    install.hidden = true;
    download.hidden = true;
    note.hidden = true;
    installPanel.hidden = true;
    return;
  }
  const { theme } = await response.json();
  const version = await fetch("/api/versions").then((r) => r.json()).catch(() => ({ items: [] }));
  const entry = (version.items || []).find((v) => v.slug === slug);
  const by = theme.owner?.name || theme.owner?.login || entry?.by || "";

  document.title = `${theme.name} · soniv themes`;
  eyebrow.textContent = "Community theme";
  name.textContent = theme.name || slug;
  blurb.textContent = theme.blurb || "";
  const image = theme.image || theme.card;
  if (image && /^\/media\/[0-9a-f]{32}\.(?:png|jpg|webp)$/.test(image)) {
    shot.src = image;
    shot.alt = `${theme.name} preview`;
    shotWrap.hidden = false;
  }
  meta.innerHTML = [
    by ? stat("Creator", by) : "",
    stat("Downloads", format(theme.downloads)),
    entry ? stat("Version", entry.version) : "",
  ].join("");
  detailTags.innerHTML = (theme.tags || []).map((tag) => `<li>${escapeHtml(tag)}</li>`).join("");

  install.href = `soniv://theme/${encodeURIComponent(slug)}`;
  download.href = `/api/themes/${encodeURIComponent(slug)}/download`;
  if (entry?.changelog) {
    noteK.textContent = `what's new in v${entry.version}`;
    noteBody.innerHTML = escapeHtml(entry.changelog);
  } else {
    noteK.textContent = "how to install";
    noteBody.innerHTML = "Press <b>Install in soniv</b> and confirm in the app, or download the theme file and use <b>Settings › Themes › Import theme file</b>.";
  }
}

main();
