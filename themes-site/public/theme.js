const slug = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "");
const shot = document.getElementById("shot");
const name = document.getElementById("name");
const blurb = document.getElementById("blurb");
const meta = document.getElementById("meta");
const install = document.getElementById("install");
const download = document.getElementById("download");
const changelog = document.getElementById("changelog");

function escapeHtml(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

const format = (n) => new Intl.NumberFormat("en-US").format(n || 0);

async function main() {
  const response = await fetch(`/api/themes/${encodeURIComponent(slug)}`);
  if (!response.ok) {
    name.textContent = "Theme not found";
    install.hidden = true;
    download.hidden = true;
    return;
  }
  const { theme } = await response.json();
  const version = await fetch("/api/versions").then((r) => r.json()).catch(() => ({ items: [] }));
  const entry = (version.items || []).find((v) => v.slug === slug);
  const by = theme.owner?.name || theme.owner?.login || entry?.by || "";

  document.title = `${theme.name} · soniv themes`;
  name.textContent = theme.name || slug;
  blurb.textContent = theme.blurb || "";
  const image = theme.image || theme.card;
  if (image && /^\/media\/[0-9a-f]{32}\.(?:png|jpg|webp)$/.test(image)) {
    shot.src = image;
    shot.alt = `${theme.name} preview`;
    shot.hidden = false;
  }
  meta.innerHTML = [
    by ? `<span>by <b>${escapeHtml(by)}</b></span>` : "",
    `<span><b>${format(theme.downloads)}</b> downloads</span>`,
    entry ? `<span>version <b>${escapeHtml(entry.version)}</b></span>` : "",
    ...(theme.tags || []).map((tag) => `<span>${escapeHtml(tag)}</span>`),
  ].join("");

  install.href = `soniv://theme/${encodeURIComponent(slug)}`;
  download.href = `/api/themes/${encodeURIComponent(slug)}/download`;
  changelog.innerHTML = entry?.changelog
    ? `<b>What's new in version ${escapeHtml(entry.version)}:</b> ${escapeHtml(entry.changelog)}`
    : "<b>How to install:</b> press Install in soniv and confirm in the app, or download the theme file and use Settings › Themes › Import theme file.";
}

main();
