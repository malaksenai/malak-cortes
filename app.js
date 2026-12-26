import { cloudPortfolio, supabase } from "./cloud.js";
import { initPackages } from "./packages.js";
import { initAgenda } from "./agenda.js";
import { initPayments } from "./payments.js";

const $ = (selector) => document.querySelector(selector);
const icons = {
  wallet: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M21 10h-6a2 2 0 0 0 0 4h6m-5-2h.01"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.55V21a2 2 0 0 1-4 0v-.08a1.7 1.7 0 0 0-1.04-1.55 1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.88 1.7 1.7 0 0 0-1.55-1.03H3a2 2 0 0 1 0-4h.08a1.7 1.7 0 0 0 1.55-1.04 1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.7 1.7 0 0 0 1.88.34 1.7 1.7 0 0 0 1.03-1.55V3a2 2 0 0 1 4 0v.08a1.7 1.7 0 0 0 1.04 1.55 1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.88 1.7 1.7 0 0 0 1.55 1.03H21a2 2 0 0 1 0 4h-.08A1.7 1.7 0 0 0 19.4 15Z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  "more-vertical-two": '<circle cx="12" cy="8" r="1.4"/><circle cx="12" cy="16" r="1.4"/>',
  package: '<path d="M3 7l9-4 9 4v10l-9 4-9-4V7zm0 0l9 4 9-4m-9 4v10M7.5 5l9 4"/>',
  columns: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  square: '<rect x="3" y="4" width="18" height="16" rx="2"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
  cut: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8 8 12 12M8 16 20 4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  timer: '<circle cx="12" cy="14" r="8"/><path d="M10 2h4m-2 8v4l3 2m3-9 2-2"/>',
  tags: '<path d="M3 4h8l9 9-7 7-10-9z"/><circle cx="7.5" cy="8.5" r="1"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 1-4 1 1 0 0 1 1-2h2a3 3 0 0 0 3-3 9 9 0 0 0-9-9Z"/><path d="M7 11h.01M10 7h.01M15 7h.01M18 10h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  moon: '<path d="M20 15a8 8 0 0 1-11-11 9 9 0 1 0 11 11Z"/>'
};
const svg = (name) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = svg(el.dataset.icon); });

const blankTimer = () => ({ started: null, spent: 0 });
const defaults = () => ({
  categories: [
    { id: "degrade", name: "Degradê", color: "#7350d8" },
    { id: "tesoura", name: "Tesoura", color: "#148969" },
    { id: "social", name: "Social", color: "#266ac7" }
  ],
  cuts: [],
  cutGuides: {},
  timer: blankTimer(),
  theme: "brand",
  accent: "azul",
  gridSize: "large"
});
let state = defaults();
let database;
let cloud;
let activeUser;
let cloudLoad = 0;
let cloudQueue = Promise.resolve();
const cloudPhotos = new Map();
let cutId;
let categoryId;
let noticeTimeout;
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
const pages = { portfolio: "Portfólio", cortes: "Cortes", cronometro: "Cronômetro", categorias: "Categorias e clientes", agenda: "Agenda", pacotes: "Pacotes", aparencia: "Aparência", admin: "Admin" };
const photoUrls = [];
let canAdmin = false;
let appearanceClicks = 0;
let unlockedPast = false;
let visitorPage;
let visitorRequest = 0;
const visitorUrls = [];
const changes = typeof BroadcastChannel === "function" ? new BroadcastChannel("malak-cortes") : null;

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("malak-cortes", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("data");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function readState() {
  return new Promise((resolve, reject) => {
    const request = database.transaction("data").objectStore("data").get("portfolio");
    request.onsuccess = () => resolve(request.result || defaults());
    request.onerror = () => reject(request.error);
  });
}

function writeState(change) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("data", "readwrite");
    const store = transaction.objectStore("data");
    const request = store.get("portfolio");
    let next;
    let error;
    request.onsuccess = () => {
      try {
        next = request.result || defaults();
        change(next);
        store.put(next, "portfolio");
      } catch (reason) {
        error = reason;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(next);
    transaction.onabort = () => reject(error || transaction.error || new Error("Falha ao salvar."));
  });
}

async function update(change) {
  if (supabase) {
    const destination = cloud;
    if (!destination) throw new Error("Entre na sua conta para salvar.");
    await enqueueCloud(async () => {
      if (cloud !== destination) throw new Error("A sessão mudou. Entre novamente.");
      const next = await destination.write(change);
      if (cloud === destination) {
        state = next;
        render();
      }
    });
    return;
  }
  if (!database) throw new Error("O armazenamento local está indisponível.");
  state = await writeState(change);
  render();
  changes?.postMessage("updated");
}

function enqueueCloud(action) {
  const task = cloudQueue.then(action);
  cloudQueue = task.catch(() => {});
  return task;
}

function photoUrl(photo) {
  if (typeof photo !== "string") {
    const url = URL.createObjectURL(photo);
    photoUrls.push(url);
    return Promise.resolve(url);
  }
  if (!cloud) return Promise.reject(new Error("Foto indisponível."));
  if (!cloudPhotos.has(photo)) {
    const destination = cloud;
    const entry = {};
    entry.promise = destination.download(photo).then((blob) => {
      if (cloud !== destination || cloudPhotos.get(photo) !== entry) throw new Error("Foto indisponível.");
      if (!blob) return null;
      entry.url = URL.createObjectURL(blob);
      return entry.url;
    }).catch((error) => {
      if (cloudPhotos.get(photo) === entry) cloudPhotos.delete(photo);
      throw error;
    });
    cloudPhotos.set(photo, entry);
  }
  return cloudPhotos.get(photo).promise;
}

function releaseCloudPhoto(path) {
  const entry = cloudPhotos.get(path);
  if (entry?.url) URL.revokeObjectURL(entry.url);
  cloudPhotos.delete(path);
}

function removeCloudPhoto(path, destination) {
  if (typeof path !== "string" || !destination) return;
  releaseCloudPhoto(path);
  destination.remove(path).catch(() => notify("A alteração foi salva, mas a foto antiga não pôde ser removida do armazenamento."));
}

function notify(message) {
  const notice = $("#notice");
  notice.textContent = message;
  notice.hidden = false;
  if (!reducedMotion.matches) {
    notice.getAnimations().forEach((animation) => animation.cancel());
    notice.animate([{ opacity: 0, translate: "0 8px" }, { opacity: 1, translate: "0 0" }],
      { duration: 210, easing: "ease-out" });
  }
  clearTimeout(noticeTimeout);
  noticeTimeout = setTimeout(() => { notice.hidden = true; }, 4500);
}

function message(error) {
  return error.name === "QuotaExceededError"
    ? "O armazenamento do navegador está cheio. Libere espaço e tente novamente."
    : error.message || "Não foi possível salvar. Tente novamente.";
}

function page() {
  const requested = location.hash.slice(1);
  return Object.hasOwn(pages, requested) && (requested !== "admin" || canAdmin) ? requested : "portfolio";
}

let previousPage;
let secretRequest = 0;
let secretSource;
let secretLocalUrl;
const secretPhotoTabs = ["portfolio", "cronometro", "categorias"];
const secretBackground = $("#secret-background");
const tabOrder = Object.keys(pages);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function route() {
  const active = page();
  if (active === previousPage) return;
  const direction = previousPage ? Math.sign(tabOrder.indexOf(active) - tabOrder.indexOf(previousPage)) : 0;
  document.documentElement.style.setProperty("--tab-enter-x", direction * 16 + "px");
  previousPage = active;
  document.documentElement.dataset.page = active;
  for (const [id, label] of Object.entries(pages)) {
    $("#" + id).hidden = id !== active;
    const link = $('.navigation a[href="#' + id + '"], .topbar a[href="#' + id + '"]');
    if (id === active) {
      link.setAttribute("aria-current", "page");
      $("#breadcrumb").textContent = label;
      document.title = label + " · Malak Du Corte";
    } else {
      link.removeAttribute("aria-current");
    }
  }
  renderSecretBackground();
  if (active === "agenda") renderAgenda();
  if (active === "pacotes") renderPackages();
  if (active === "admin") void loadAdminAccounts();
}

const pressTargets = ".navigation a, button, .grid-options label, .brand[href]";

function showPress(event) {
  if (reducedMotion.matches || event.button !== 0) return;
  const target = event.target.closest(pressTargets);
  if (!target || target.matches(":disabled")) return;
  const { left, top, width, height } = target.getBoundingClientRect();
  const x = event.type === "click" ? width / 2 : event.clientX - left;
  const y = event.type === "click" ? height / 2 : event.clientY - top;
  const size = 2 * Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  target.querySelector(".press-feedback")?.remove();
  const wave = document.createElement("span");
  wave.className = "press-feedback";
  wave.setAttribute("aria-hidden", "true");
  wave.style.setProperty("--press-x", x + "px");
  wave.style.setProperty("--press-y", y + "px");
  wave.style.setProperty("--press-size", size + "px");
  target.append(wave);
  wave.addEventListener("animationend", () => wave.remove(), { once: true });
  setTimeout(() => wave.remove(), 500);
}

document.addEventListener("pointerdown", showPress);
document.addEventListener("click", (event) => {
  if (event.detail === 0) showPress(event);
});

async function renderSecretBackground() {
  const tab = page() === "aparencia" ? "categorias" : page();
  const photo = state.theme === "secret"
    ? state.secretPhotos?.[tab] || (cloud ? "passado:" + tab : null)
    : null;
  if (photo && secretSource === photo) return;
  secretSource = photo;
  const request = ++secretRequest;
  secretBackground.parentElement.hidden = true;
  secretBackground.removeAttribute("src");
  if (secretLocalUrl) URL.revokeObjectURL(secretLocalUrl);
  secretLocalUrl = null;
  if (!photo) return;
  try {
    const url = typeof photo === "string" ? await photoUrl(photo) : (secretLocalUrl = URL.createObjectURL(photo));
    if (request !== secretRequest || !url) return;
    secretBackground.src = url;
    await secretBackground.decode();
    if (request === secretRequest) secretBackground.parentElement.hidden = false;
  } catch {
    if (request === secretRequest) secretSource = null;
  }
}

function applyTheme() {
  const setting = state.theme;
  const branded = setting === "brand" || setting === "celebration" || setting === "secret";
  const theme = branded ? "dark" : setting === "system" ? (systemTheme.matches ? "dark" : "light") : setting;
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.brandTheme = branded ? setting : "custom";
  document.documentElement.dataset.accent = branded ? "azul" : state.accent;
  const pastOption = $('#theme option[value="secret"]');
  pastOption.hidden = !unlockedPast;
  pastOption.disabled = pastOption.hidden;
  $("#secret-settings").hidden = setting !== "secret" || !unlockedPast;
  $("#theme").value = setting === "secret" && !unlockedPast ? "active-private" : setting;
  void renderSecretBackground();
  $("#accent").value = state.accent;
  $("#accent").disabled = branded;
  const logo = setting === "celebration" ? "./logo-fim-de-ano.webp" : "./logo-fkl.webp";
  document.querySelectorAll(".brand-logo").forEach((image) => {
    if (image.getAttribute("src") !== logo) image.setAttribute("src", logo);
  });
  const gridSize = ["compact", "medium", "large"].includes(state.gridSize) ? state.gridSize : "large";
  $("#gallery").dataset.grid = gridSize;
  document.querySelector('input[name="grid-size"][value="' + gridSize + '"]').checked = true;
  $("#quick-theme").innerHTML = '<i>' + svg(theme === "dark" ? "sun" : "moon") + '</i>';
  $("#quick-theme").setAttribute("aria-label", theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro");
}

function elapsed(timer = state.timer, now = Date.now()) {
  return timer.spent + (timer.started === null ? 0 : Math.max(0, now - timer.started));
}

function duration(ms) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((unit) => String(unit).padStart(2, "0")).join(":");
}

function fillSelect(select, records, placeholder, value = select.value) {
  select.replaceChildren(new Option(placeholder, ""), ...records.map(({ id, name }) => new Option(name, id)));
  if (records.some((entry) => entry.id === value)) select.value = value;
}

function element(tag, className, content) {
  const item = document.createElement(tag);
  item.className = className;
  if (content !== undefined) item.textContent = content;
  return item;
}

function button(label, action) {
  const item = element("button", "", label);
  item.type = "button";
  item.addEventListener("click", action);
  return item;
}

function dot(color) {
  const item = element("span", "dot");
  item.style.background = color;
  item.setAttribute("aria-hidden", "true");
  return item;
}

function empty(title, description, iconName) {
  const box = element("div", "panel empty");
  const icon = element("i", "tile");
  icon.innerHTML = svg(iconName);
  box.append(icon, element("h2", "", title), element("p", "", description));
  return box;
}

const pendingPhotos = new WeakMap();
const galleryObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    galleryObserver.unobserve(entry.target);
    entry.target.classList.add("card-arrived");
    const photo = pendingPhotos.get(entry.target);
    if (!photo) continue;
    pendingPhotos.delete(entry.target);
    loadCardPhoto(entry.target.querySelector("img"), photo);
  }
}, { rootMargin: "120px 0px" });

function loadCardPhoto(image, photo) {
  photoUrl(photo).then((url) => {
    if (image.isConnected) image.src = url;
  }).catch(() => {
    if (!image.isConnected) return;
    image.alt = "Foto indisponível: " + image.alt;
    image.classList.add("photo-unavailable");
  });
}

const photoDialog = $("#photo-dialog");
const fullPhoto = $("#photo-full");
const photoStatus = $("#photo-status");
fullPhoto.parentElement.addEventListener("contextmenu", (event) => event.preventDefault());
let fullPhotoUrl;
let photoRequest = 0;

async function expandPhoto(cut, publicView = false) {
  const request = ++photoRequest;
  if (fullPhotoUrl) URL.revokeObjectURL(fullPhotoUrl);
  fullPhotoUrl = null;
  fullPhoto.removeAttribute("src");
  fullPhoto.hidden = true;
  fullPhoto.alt = cut.name;
  $("#photo-title").textContent = cut.name;
  photoStatus.textContent = "Carregando imagem…";
  photoStatus.hidden = false;
  if (!photoDialog.open) photoDialog.showModal();
  try {
    const photo = publicView ? await requestPublicPhoto(cut.photo) : cut.photo;
    if (!photoDialog.open || request !== photoRequest) return;
    const url = typeof photo === "string"
      ? await photoUrl(photo)
      : (fullPhotoUrl = URL.createObjectURL(photo));
    if (!photoDialog.open || request !== photoRequest) return;
    fullPhoto.src = url;
    await fullPhoto.decode();
    if (!photoDialog.open || request !== photoRequest) return;
    photoStatus.hidden = true;
    fullPhoto.hidden = false;
  } catch {
    if (photoDialog.open && request === photoRequest) photoStatus.textContent = "Não foi possível abrir esta imagem.";
  }
}

photoDialog.addEventListener("close", () => {
  if (photoDialog.open) return;
  photoRequest++;
  fullPhoto.removeAttribute("src");
  if (fullPhotoUrl) URL.revokeObjectURL(fullPhotoUrl);
  fullPhotoUrl = null;
});

function listenForPhotoHold(surface, openPhoto) {
  let press;
  function cancel() {
    clearTimeout(press?.timer);
    press = null;
  }
  surface.addEventListener("pointerdown", (event) => {
    cancel();
    if (event.pointerType !== "touch" || !event.isPrimary) return;
    press = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      timer: setTimeout(() => {
        if (surface.isConnected && !surface.closest("[hidden]")) openPhoto();
      }, 500)
    };
  });
  surface.addEventListener("pointermove", (event) => {
    if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) cancel();
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    surface.addEventListener(name, (event) => {
      if (press?.id === event.pointerId) cancel();
    });
  }
  surface.addEventListener("contextmenu", (event) => event.preventDefault());
}

function positionCutMenu(menu) {
  const { right, bottom, top } = menu.previousElementSibling.getBoundingClientRect();
  const menuHeight = menu.children.length * 42 + 12;
  menu.style.left = Math.max(8, right - 184) + "px";
  menu.style.top = (innerHeight - bottom < menuHeight + 14 ? Math.max(8, top - menuHeight - 6) : bottom + 6) + "px";
}

function card(cut, { publicView = false } = {}) {
  const article = element("article", publicView ? "panel card card-arrived" : "panel card");
  const openPhoto = () => { void expandPhoto(cut, publicView); };
  const preview = element(cut.photo ? "img" : "div", cut.photo ? "" : "placeholder");
  let media = preview;
  if (cut.photo) {
    preview.alt = cut.name;
    preview.decoding = "async";
    preview.draggable = false;
    media = element("div", "photo-surface");
    media.append(preview);
    listenForPhotoHold(media, openPhoto);
    preview.addEventListener("load", () => preview.classList.add("photo-ready"), { once: true });
    if (publicView) {
      preview.dataset.path = cut.photo;
      publicPhotoObserver.observe(preview);
    } else {
      pendingPhotos.set(article, cut.photo);
    }
  } else {
    preview.innerHTML = '<i>' + svg("cut") + '</i>';
    preview.setAttribute("aria-hidden", "true");
  }
  const details = element("div", "card-details");
  if (publicView && !cut.photo) {
    details.append(element("h3", "", cut.name));
    article.append(media, details);
    return article;
  }
  const options = element("div", "cut-options");
  const toggle = button("", () => menu.togglePopover());
  toggle.className = "icon-button cut-options-toggle";
  toggle.innerHTML = '<i>' + svg("more") + '</i>';
  toggle.setAttribute("aria-label", "Opções de " + cut.name);
  toggle.setAttribute("aria-expanded", "false");
  const menu = element("div", "cut-menu");
  menu.id = (publicView ? "public-cut-options-" : "cut-options-") + cut.id;
  menu.popover = "auto";
  toggle.setAttribute("aria-controls", menu.id);
  menu.addEventListener("beforetoggle", ({ newState }) => {
    const open = newState === "open";
    toggle.setAttribute("aria-expanded", String(open));
    if (open) positionCutMenu(menu);
  });
  function option(label, action) {
    return button(label, () => {
      menu.hidePopover();
      action();
    });
  }
  if (cut.photo) {
    menu.append(option("Expandir imagem", () => {
      toggle.focus({ preventScroll: true });
      openPhoto();
    }));
  }
  if (!publicView) {
    menu.append(option("Editar título e foto", () => openCut(cut)));
    if (cut.photo) menu.append(option("Remover foto", () => deletePhoto(cut)));
    const remove = option("Excluir corte", () => deleteCut(cut));
    remove.classList.add("danger-option");
    menu.append(remove);
  }
  options.append(toggle, menu);
  const heading = element("div", "card-heading");
  heading.append(element("h3", "", cut.name), options);
  details.append(heading);
  if (!publicView) details.append(element("p", "muted", cut.duration == null ? "Sem tempo registrado" : duration(cut.duration)));
  article.append(media, details);
  return article;
}

function searchText(value) {
  return value.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function renderGallery() {
  const gallery = $("#gallery");
  galleryObserver.disconnect();
  gallery.replaceChildren();
  photoUrls.splice(0).forEach((url) => URL.revokeObjectURL(url));
  const term = searchText($("#search").value);
  const filter = $("#filter").value;
  const groups = new Map();
  for (const cut of state.cuts) {
    if ((filter && cut.category !== filter) || (term && !searchText(cut.name).includes(term))) continue;
    if (!groups.has(cut.category)) groups.set(cut.category, []);
    groups.get(cut.category).push(cut);
  }
  if (!groups.size) {
    const box = state.cuts.length
      ? empty("Nenhum corte encontrado", "Tente outro nome ou categoria.", "search")
      : empty("Seu portfólio está vazio", "Adicione um corte para guardar o nome, a categoria e a foto.", "cut");
    gallery.append(box);
    return;
  }
  for (const category of state.categories) {
    const cuts = groups.get(category.id);
    if (!cuts) continue;
    const group = element("div", "group");
    const heading = element("h2", "", category.name);
    heading.prepend(dot(category.color));
    const grid = element("div", "grid");
    const cards = cuts.map((cut) => card(cut));
    grid.append(...cards);
    group.append(heading, grid);
    gallery.append(group);
    cards.forEach((article, index) => {
      article.style.setProperty("--card-delay", Math.min(index, 4) * 25 + "ms");
      galleryObserver.observe(article);
    });
  }
}

function renderCategories() {
  const list = $("#category-list");
  list.replaceChildren();
  for (const category of state.categories) {
    const row = element("div", "category-row");
    const count = state.cuts.filter((cut) => cut.category === category.id).length;
    const remove = button("Excluir", () => deleteCategory(category));
    remove.setAttribute("aria-label", "Excluir categoria " + category.name);
    const edit = button("Editar", () => openCategory(category));
    edit.setAttribute("aria-label", "Editar categoria " + category.name);
    row.append(dot(category.color), element("h3", "", category.name),
      element("span", "muted", count + (count === 1 ? " corte" : " cortes")), edit, remove);
    list.append(row);
  }
  if (!state.categories.length) {
    list.append(element("p", "empty", "Nenhuma categoria cadastrada."));
  }
}

const elapsedDisplay = $("#elapsed");
let timerTick;

function renderElapsed(time = elapsed()) {
  const label = duration(time);
  if (elapsedDisplay.textContent !== label) elapsedDisplay.textContent = label;
}

function scheduleTimer() {
  clearTimeout(timerTick);
  if (state.timer.started === null || page() !== "cronometro" || document.hidden || $("#cronometro").closest(".workspace").hidden) return;
  const time = elapsed();
  renderElapsed(time);
  timerTick = setTimeout(scheduleTimer, 1000 - time % 1000);
}

function scheduledCuts(data = state) {
  return (data.appointments || []).filter((entry) => !entry.cancelled);
}

function renderTimer() {
  const time = elapsed();
  const running = state.timer.started !== null;
  renderElapsed(time);
  $(".stopwatch").classList.toggle("timer-running", running);
  scheduleTimer();
  $("#timer-state").textContent = running ? "Em andamento" : time ? "Pausado" : "Pronto para iniciar";
  $("#toggle-timer").textContent = running ? "Pausar" : time ? "Continuar" : "Iniciar";
  $("#reset-timer").disabled = !running && !time;
  const appointments = scheduledCuts();
  const cut = appointments.find((item) => item.id === $("#target-cut").value);
  $("#save-time").disabled = running || time < 1000 || !cut;
  $("#time-help").textContent = !appointments.length ? "Marque um corte na Agenda para vincular um tempo."
    : running ? "Pause o cronômetro para salvar."
    : cut?.duration != null ? "Este corte já tem " + duration(cut.duration) + " registrado."
    : "Pause após cronometrar pelo menos um segundo e selecione o corte.";
}

function render() {
  applyTheme();
  $("#cut-count").textContent = state.cuts.length;
  $("#category-count").textContent = state.categories.length;
  const times = [...state.cuts, ...scheduledCuts()].filter((cut) => cut.duration != null).map((cut) => cut.duration);
  $("#average").textContent = times.length ? duration(times.reduce((total, time) => total + time, 0) / times.length) : "—";
  fillSelect($("#filter"), state.categories, "Todas as categorias");
  const timerTargets = scheduledCuts()
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
    .map((cut) => ({
      id: cut.id,
      name: cut.customer + " · " + cut.date.split("-").reverse().join("/") + " às " + cut.time
    }));
  fillSelect($("#target-cut"), timerTargets, "Selecione um corte da Agenda");
  renderGallery();
  renderGuides();
  renderCategories();
  renderPackages();
  renderAgenda();
  renderTimer();
}


let selectedGuideCutId = null;
let guideView = "steps";
let guidePortfolioCutId = null;

function renderGuides() {
  const library = $("#cuts-library");
  if (!library) return;
  library.replaceChildren();
  const term = searchText($("#guide-search").value);
  const category = $("#guide-category-filter").value;
  fillSelect($("#guide-category-filter"), state.categories, "Todas as categorias", category);
  const cuts = state.cuts.filter((cut) =>
    (!category || cut.category === category) && (!term || searchText(cut.name).includes(term))
  );
  $("#guide-count").textContent = state.cuts.length + (state.cuts.length === 1 ? " corte cadastrado" : " cortes cadastrados");
  if (!cuts.length) {
    $("#cut-guide-detail").hidden = true;
    library.append(empty(state.cuts.length ? "Nenhum corte encontrado" : "Nenhum corte cadastrado",
      state.cuts.length ? "Tente outro nome ou categoria." : "Cadastre cortes no Portfólio. Eles aparecerão automaticamente nesta biblioteca.", "cut"));
    return;
  }
  for (const cut of cuts) {
    const categoryName = state.categories.find((item) => item.id === cut.category)?.name || "Sem categoria";
    const item = element("button", "guide-library-card" + (cut.id === selectedGuideCutId ? " selected" : ""));
    item.type = "button";
    const image = element(cut.photo ? "img" : "span", cut.photo ? "guide-library-photo" : "guide-library-placeholder");
    if (cut.photo) {
      image.alt = cut.name;
      image.loading = "lazy";
      image.draggable = false;
      photoUrl(cut.photo).then((url) => { if (image.isConnected) image.src = url; }).catch(() => {});
    } else {
      image.textContent = "✂";
    }
    const info = element("span", "guide-library-info");
    info.append(element("strong", "", cut.name), element("small", "", categoryName));
    item.append(image, info, element("span", "guide-open-indicator", "›"));
    item.addEventListener("click", () => {
      selectedGuideCutId = cut.id;
      guidePortfolioCutId = cut.id;
      guideView = "steps";
      renderGuides();
    });
    library.append(item);
  }
  const selected = cuts.find((cut) => cut.id === selectedGuideCutId) || cuts[0];
  if (selected.id !== selectedGuideCutId) selectedGuideCutId = selected.id;
  $("#cut-guide-detail").hidden = false;
  $("#guide-cut-name").textContent = selected.name;
  $("#guide-cut-category").textContent = state.categories.find((item) => item.id === selected.category)?.name || "Sem categoria";
  renderGuideView();
}

function openGuideEditor() {
  const cut = state.cuts.find((item) => item.id === selectedGuideCutId);
  if (!cut) return;
  const guide = state.cutGuides?.[cut.id] || {};
  const form = $("#guide-form");
  form.reset();
  form.elements.steps.value = guide.steps || "";
  form.elements.notes.value = guide.notes || "";
  form.elements.referenceUrl.value = guide.referenceUrl || "";
  $("#guide-error").hidden = true;
  $("#guide-dialog-title").textContent = "Guia · " + cut.name;
  $("#guide-dialog").showModal();
}

function renderGuideView() {
  const cut = state.cuts.find((item) => item.id === selectedGuideCutId);
  if (!cut) return;
  const guide = state.cutGuides?.[cut.id] || {};
  const content = $("#guide-view-content");
  content.replaceChildren();
  document.querySelectorAll("[data-guide-view]").forEach((tab) => {
    const active = tab.dataset.guideView === guideView;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  if (guideView === "steps") {
    const title = element("h3", "", "Desenho técnico — marcações dos pentes");
    content.append(title);
    const diagram = element("div", "clipper-guide-diagram");
    diagram.setAttribute("role", "img");
    diagram.setAttribute("aria-label", "Desenho lateral de uma cabeça com as faixas de trabalho dos pentes 0, 0.5, 1, 1.5 e 2");
    diagram.innerHTML = '<svg viewBox="0 0 760 430" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><linearGradient id="guide-skin" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e7b58e"/><stop offset="1" stop-color="#9d6249"/></linearGradient><linearGradient id="guide-hair" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#35302f"/><stop offset="1" stop-color="#090a0c"/></linearGradient><clipPath id="guide-head-clip"><path d="M178 353 Q160 322 166 270 Q171 222 203 180 Q227 145 275 133 Q342 111 397 153 Q438 185 432 240 L423 310 Q419 341 446 370 L446 405 L211 405 Q196 382 178 353Z"/></clipPath></defs><path d="M178 353 Q160 322 166 270 Q171 222 203 180 Q227 145 275 133 Q342 111 397 153 Q438 185 432 240 L423 310 Q419 341 446 370 L446 405 L211 405 Q196 382 178 353Z" fill="url(#guide-skin)" stroke="#f1c6a5" stroke-width="3"/><path d="M170 254 Q158 182 220 125 Q279 72 362 99 Q433 122 448 190 Q421 167 397 174 Q365 149 335 167 Q293 182 267 167 Q224 177 208 223Z" fill="url(#guide-hair)" stroke="#5b514d" stroke-width="3"/><ellipse cx="385" cy="268" rx="25" ry="34" fill="#bd8063" stroke="#754b3c" stroke-width="4"/><g clip-path="url(#guide-head-clip)" fill="none" stroke-width="15" opacity=".92"><path d="M160 335 Q260 318 440 336" stroke="#e3b34e"/><path d="M158 310 Q264 293 441 311" stroke="#d58b45"/><path d="M158 285 Q264 268 442 286" stroke="#b96d43"/><path d="M160 260 Q267 243 442 261" stroke="#8b6048"/><path d="M163 235 Q273 220 442 237" stroke="#5b514a"/></g><g fill="#f6f1e9" font-family="Arial,sans-serif" font-size="16" font-weight="700"><text x="485" y="118">PENTE 2</text><text x="485" y="143" font-size="13" font-weight="400">Conectar com o topo</text><text x="485" y="177">PENTE 1.5</text><text x="485" y="202" font-size="13" font-weight="400">Suavizar a transição</text><text x="485" y="236">PENTE 1</text><text x="485" y="261" font-size="13" font-weight="400">Trabalhar o meio</text><text x="485" y="295">PENTE 0.5</text><text x="485" y="320" font-size="13" font-weight="400">Apagar a linha</text><text x="485" y="354">PENTE 0</text><text x="485" y="379" font-size="13" font-weight="400">Marcação inicial</text></g><g stroke="#d8b15d" stroke-width="2" fill="none"><path d="M435 237 L470 124"/><path d="M435 261 L470 183"/><path d="M435 286 L470 242"/><path d="M435 311 L470 301"/><path d="M435 336 L470 360"/></g><text x="28" y="34" fill="#d8b15d" font-family="Arial,sans-serif" font-size="15" font-weight="700">VISTA LATERAL • ESQUEMA ILUSTRATIVO</text><text x="28" y="407" fill="#a9a9ad" font-family="Arial,sans-serif" font-size="12">As alturas variam conforme o tipo de degradê e o formato da cabeça.</text></svg>';
    const steps = String(guide.steps || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (!steps.length) {
      content.append(empty("Guia ainda não configurado", "Adicione a sequência de pentes e suas regulagens para este corte.", "tags"));
    } else {
      const list = element("ol", "guide-steps");
      steps.forEach((step) => list.append(element("li", "", step)));
      content.append(list);
    }
    if (guide.notes) {
      const notes = element("div", "guide-notes");
      notes.append(element("h3", "", "Observações técnicas"), element("p", "", guide.notes));
      content.append(notes);
    }
    content.append(button("Editar sequência e observações", openGuideEditor));
  } else if (guideView === "internet") {
    content.append(element("h3", "", "Referência do resultado final"));
    const searchUrl = "https://www.google.com/search?tbm=isch&q=" + encodeURIComponent(cut.name + " haircut result");
    const search = element("a", "guide-search-link", "Pesquisar imagens deste corte na internet ↗");
    search.href = searchUrl;
    search.target = "_blank";
    search.rel = "noopener noreferrer";
    content.append(search);
    const reference = safeGuideUrl(guide.referenceUrl);
    if (reference) {
      const image = element("img", "guide-reference-image");
      image.src = reference;
      image.alt = "Referência do resultado final: " + cut.name;
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => {
        image.replaceWith(element("p", "muted", "Não foi possível carregar esta imagem. Confira o link salvo no guia."));
      }, { once: true });
      content.append(image);
    } else {
      content.append(element("p", "muted", "Ainda não há uma imagem de referência salva. Pesquise o corte na internet, copie o endereço direto da imagem e adicione em “Editar guia”."));
    }
    content.append(button("Adicionar ou alterar imagem de referência", openGuideEditor));
  } else {
    content.append(element("h3", "", "Comparar com o portfólio"));
    const select = element("select", "guide-portfolio-select");
    select.setAttribute("aria-label", "Escolher corte do portfólio");
    const options = state.cuts.map((item) => new Option(item.name, item.id));
    select.replaceChildren(...options);
    if (state.cuts.some((item) => item.id === guidePortfolioCutId)) select.value = guidePortfolioCutId;
    else select.value = cut.id;
    guidePortfolioCutId = select.value;
    select.addEventListener("change", () => {
      guidePortfolioCutId = select.value;
      renderGuideView();
    });
    content.append(select);
    const portfolioCut = state.cuts.find((item) => item.id === select.value);
    if (portfolioCut?.photo) {
      const image = element("img", "guide-reference-image");
      image.alt = portfolioCut.name + " — foto do portfólio";
      image.loading = "lazy";
      content.append(image);
      photoUrl(portfolioCut.photo).then((url) => { if (image.isConnected) image.src = url; }).catch(() => {
        if (image.isConnected) image.alt = "Foto indisponível";
      });
    } else {
      content.append(empty("Este corte não tem foto", "Adicione uma foto ao corte no Portfólio para visualizá-la aqui.", "cut"));
    }
    content.append(element("p", "muted", "Imagem original cadastrada no seu Portfólio: " + portfolioCut.name));
  }
}

function safeGuideUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

const cutForm = $("#cut-form");
const categoryForm = $("#category-form");
let previewUrl;
let previewRequest = 0;
function cutPreview(file) {
  const request = ++previewRequest;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
  const image = $("#photo-preview");
  image.hidden = true;
  image.removeAttribute("src");
  if (!file) return;
  const source = typeof file === "string" ? photoUrl(file) : Promise.resolve(previewUrl = URL.createObjectURL(file));
  source.then((url) => {
    if (request !== previewRequest) return;
    image.src = url;
    image.hidden = false;
  }).catch(() => {});
}

function openCut(cut) {
  if (!state.categories.length) {
    location.hash = "categorias";
    notify("Crie uma categoria antes de cadastrar o corte.");
    openCategory();
    return;
  }
  cutId = cut?.id;
  cutForm.reset();
  $("#cut-error").hidden = true;
  $("#cut-title").textContent = cut ? "Editar corte" : "Novo corte";
  cutForm.elements.name.value = cut?.name || "";
  fillSelect(cutForm.elements.category, state.categories, "Selecione o tipo de corte", cut?.category || $("#filter").value);
  $("#remove-photo-row").hidden = !cut?.photo;
  cutPreview(cut?.photo);
  $("#cut-dialog").showModal();
}

function openCategory(category) {
  categoryId = category?.id;
  categoryForm.reset();
  $("#category-error").hidden = true;
  $("#category-title").textContent = category ? "Editar categoria" : "Nova categoria";
  categoryForm.elements.name.value = category?.name || "";
  categoryForm.elements.color.value = category?.color || "#7350d8";
  $("#category-dialog").showModal();
}

async function resizePhoto(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const ratio = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const photo = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", .87));
    if (!photo) throw new Error();
    return photo;
  } catch {
    throw new Error("Não foi possível abrir a foto. Escolha uma imagem JPG, PNG ou WebP.");
  } finally {
    bitmap?.close();
  }
}

function submit(form, errorBox, save) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const controls = [...form.querySelectorAll("button")];
    controls.forEach((control) => { control.disabled = true; });
    errorBox.hidden = true;
    try {
      const result = await save(new FormData(form), event.submitter);
      if (result !== false) form.closest("dialog").close();
    } catch (error) {
      errorBox.textContent = message(error);
      errorBox.hidden = false;
    } finally {
      controls.forEach((control) => { control.disabled = false; });
    }
  });
}

submit(cutForm, $("#cut-error"), async (data) => {
  const id = cutId;
  const name = data.get("name").trim();
  const category = data.get("category");
  if (!name) throw new Error("Informe o nome do corte.");
  const file = data.get("photo");
  const destination = cloud;
  const resized = file?.size ? await resizePhoto(file) : null;
  const photo = resized && destination ? await destination.upload(resized) : resized;
  if (supabase && (!destination || destination !== cloud)) throw new Error("A sessão mudou. Entre novamente.");
  let oldPhoto;
  await update((draft) => {
    if (!draft.categories.some((item) => item.id === category)) throw new Error("A categoria não está mais disponível.");
    const cut = draft.cuts.find((item) => item.id === id);
    if (id && !cut) throw new Error("O corte não está mais disponível.");
    const nextPhoto = photo || (data.has("removePhoto") ? null : cut?.photo || null);
    oldPhoto = cut?.photo !== nextPhoto ? cut?.photo : null;
    if (cut) Object.assign(cut, { name, category, photo: nextPhoto });
    else draft.cuts.unshift({ id: crypto.randomUUID(), name, category, photo: nextPhoto, duration: null });
  });
  removeCloudPhoto(oldPhoto, destination);
  notify(id ? "Corte atualizado." : "Corte adicionado.");
});

submit(categoryForm, $("#category-error"), async (data) => {
  const id = categoryId;
  const name = data.get("name").trim();
  const color = data.get("color");
  if (!name) throw new Error("Informe o nome da categoria.");
  await update((draft) => {
    if (draft.categories.some((item) => item.id !== id && searchText(item.name) === searchText(name))) {
      throw new Error("Já existe uma categoria com esse nome.");
    }
    const category = draft.categories.find((item) => item.id === id);
    if (id && !category) throw new Error("A categoria não está mais disponível.");
    if (category) Object.assign(category, { name, color });
    else draft.categories.push({ id: crypto.randomUUID(), name, color });
  });
  notify(id ? "Categoria atualizada." : "Categoria adicionada.");
});

async function deletePhoto(cut) {
  if (!confirm('Remover a foto de "' + cut.name + '"?')) return;
  const destination = cloud;
  let photo;
  try {
    await update((draft) => {
      const current = draft.cuts.find((item) => item.id === cut.id);
      if (!current?.photo) throw new Error("Este corte não tem mais uma foto.");
      if (typeof cut.photo === "string" && current.photo !== cut.photo) {
        throw new Error("A foto mudou em outro dispositivo. Confira a imagem e tente novamente.");
      }
      photo = current.photo;
      current.photo = null;
    });
    removeCloudPhoto(photo, destination);
    notify("Foto removida. O corte continua no portfólio.");
  } catch (error) {
    notify(message(error));
  }
}

async function deleteCut(cut) {
  if (!confirm('Excluir o corte "' + cut.name + '"?')) return;
  const destination = cloud;
  let photo;
  await update((draft) => {
    photo = draft.cuts.find((item) => item.id === cut.id)?.photo;
    draft.cuts = draft.cuts.filter((item) => item.id !== cut.id);
  }).then(() => {
    removeCloudPhoto(photo, destination);
    notify("Corte excluído.");
  }).catch((error) => notify(message(error)));
}

async function deleteCategory(category) {
  if (state.cuts.some((item) => item.category === category.id)) {
    notify("Mova os cortes para outra categoria antes de excluir esta.");
    return;
  }
  if (!confirm('Excluir a categoria "' + category.name + '"?')) return;
  await update((draft) => {
    if (draft.cuts.some((item) => item.category === category.id)) throw new Error("Esta categoria tem cortes cadastrados.");
    draft.categories = draft.categories.filter((item) => item.id !== category.id);
  }).then(() => notify("Categoria excluída.")).catch((error) => notify(message(error)));
}

$("#toggle-timer").addEventListener("click", () => {
  const running = state.timer.started !== null;
  update((draft) => {
    if (running && draft.timer.started !== null) draft.timer = { started: null, spent: elapsed(draft.timer) };
    if (!running && draft.timer.started === null) draft.timer.started = Date.now();
  }).catch((error) => notify(message(error)));
});
$("#reset-timer").addEventListener("click", () => {
  if (elapsed() >= 1000 && !confirm("Zerar o tempo atual?")) return;
  update((draft) => { draft.timer = blankTimer(); }).catch((error) => notify(message(error)));
});
$("#link-time").addEventListener("submit", async (event) => {
  event.preventDefault();
  const id = $("#target-cut").value;
  const previous = scheduledCuts().find((item) => item.id === id)?.duration;
  if (previous != null && !confirm("Substituir o tempo registrado neste corte?")) return;
  try {
    await update((draft) => {
      const cut = scheduledCuts(draft).find((item) => item.id === id);
      if (!cut) throw new Error("Selecione um corte disponível.");
      if (cut.duration !== previous) throw new Error("O tempo do corte mudou. Confira e tente novamente.");
      if (draft.timer.started !== null || draft.timer.spent < 1000) throw new Error("Pause o cronômetro após pelo menos um segundo.");
      cut.duration = draft.timer.spent;
      draft.timer = blankTimer();
    });
    notify("Tempo salvo na Agenda.");
  } catch (error) {
    notify(message(error));
  }
});

$("#new-cut").addEventListener("click", () => openCut());
$("#guide-search").addEventListener("input", renderGuides);
$("#guide-category-filter").addEventListener("change", renderGuides);
$("#edit-cut-guide").addEventListener("click", openGuideEditor);
$("#guide-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const error = $("#guide-error");
  const save = form.querySelector('button[type="submit"]');
  save.disabled = true;
  error.hidden = true;
  try {
    const cut = state.cuts.find((item) => item.id === selectedGuideCutId);
    if (!cut) throw new Error("Selecione um corte do portfólio.");
    const data = new FormData(form);
    const referenceUrl = String(data.get("referenceUrl") || "").trim();
    if (referenceUrl && !/^https?:\/\//i.test(referenceUrl)) throw new Error("Informe um link HTTPS ou HTTP válido.");
    await update((draft) => {
      draft.cutGuides ||= {};
      draft.cutGuides[cut.id] = {
        steps: String(data.get("steps") || "").trim(),
        notes: String(data.get("notes") || "").trim(),
        referenceUrl
      };
    });
    $("#guide-dialog").close();
    guideView = "steps";
    renderGuides();
    notify("Guia de " + cut.name + " salvo.");
  } catch (reason) {
    error.textContent = message(reason);
    error.hidden = false;
  } finally {
    save.disabled = false;
  }
});
document.querySelectorAll("[data-guide-view]").forEach((tab) => {
  tab.addEventListener("click", () => {
    guideView = tab.dataset.guideView;
    renderGuideView();
  });
});

$("#new-category").addEventListener("click", () => openCategory());
$("#search").addEventListener("input", renderGallery);
$("#filter").addEventListener("change", renderGallery);
$("#target-cut").addEventListener("change", renderTimer);
cutForm.elements.photo.addEventListener("change", () => {
  cutPreview(cutForm.elements.photo.files[0] || state.cuts.find((cut) => cut.id === cutId)?.photo);
});
$("#cut-dialog").addEventListener("close", () => cutPreview(null));
document.querySelectorAll("dialog").forEach((dialog) => {
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    if (dialog.querySelector('button[type="submit"]')?.disabled) event.preventDefault();
  });
});
document.querySelectorAll('input[name="grid-size"]').forEach((control) => {
  control.addEventListener("change", () => {
    $("#gallery").dataset.grid = control.value;
    update((draft) => { draft.gridSize = control.value; }).catch((error) => {
      applyTheme();
      notify(message(error));
    });
  });
});
function repositionOpenCutMenu() {
  const menu = $(".cut-options .cut-menu:popover-open");
  if (!menu) return;
  const { bottom, top } = menu.previousElementSibling.getBoundingClientRect();
  if (bottom < 0 || top > innerHeight) menu.hidePopover();
  else positionCutMenu(menu);
}

window.addEventListener("resize", repositionOpenCutMenu);
document.addEventListener("scroll", repositionOpenCutMenu, { passive: true });
function countAppearanceClick() {
  if (unlockedPast || ++appearanceClicks < 5) return;
  unlockedPast = true;
  applyTheme();
  notify("O tema Passado está disponível na lista de temas.");
}

const settingsMenu = $("#settings-menu");
settingsMenu.addEventListener("beforetoggle", ({ newState }) => {
  if (newState !== "open") return;
  const { right, bottom } = $("#settings-toggle").getBoundingClientRect();
  settingsMenu.style.left = Math.max(8, right - 184) + "px";
  settingsMenu.style.top = bottom + 6 + "px";
});
$("#settings-appearance").addEventListener("click", () => {
  settingsMenu.hidePopover();
  countAppearanceClick();
});
$("#appearance-title").addEventListener("click", countAppearanceClick);

const secretForm = $("#secret-settings");
secretForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(secretForm);
  const errorField = $("#secret-error");
  const save = secretForm.querySelector("button");
  const destination = cloud;
  const session = cloudLoad;
  const replacements = {};
  let replaced = [];
  save.disabled = true;
  errorField.hidden = true;
  try {
    if (secretPhotoTabs.some((tab) => !data.get(tab)?.size && !state.secretPhotos?.[tab])) {
      throw new Error("Escolha uma imagem para cada um dos três fundos.");
    }
    for (const tab of secretPhotoTabs) {
      const file = data.get(tab);
      if (!file?.size) continue;
      const blob = await resizePhoto(file);
      if (session !== cloudLoad) return;
      replacements[tab] = destination ? await destination.upload(blob) : blob;
    }
    if (session !== cloudLoad || destination !== cloud) return;
    await update((draft) => {
      replaced = Object.keys(replacements).map((tab) => draft.secretPhotos?.[tab]);
      draft.secretPhotos = { ...draft.secretPhotos, ...replacements };
      draft.theme = "secret";
    });
    if (session !== cloudLoad) return;
    replaced.forEach((photo) => removeCloudPhoto(photo, destination));
    secretForm.reset();
    notify("Tema passado ativado.");
  } catch (error) {
    if (session !== cloudLoad) return;
    errorField.textContent = message(error);
    errorField.hidden = false;
  } finally {
    save.disabled = false;
  }
});

for (const setting of ["theme", "accent"]) {
  $("#" + setting).addEventListener("change", (event) => {
    const value = event.target.value;
    update((draft) => { draft[setting] = value; }).catch((error) => {
      applyTheme();
      notify(message(error));
    });
  });
}
$("#quick-theme").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  update((draft) => { draft.theme = theme; }).catch((error) => notify(message(error)));
});
systemTheme.addEventListener("change", applyTheme);
const payments = initPayments({ $, getState: () => state, getSession: () => cloud, getOwner: () => activeUser, update, submit, notify, element, button });
const renderAgenda = initAgenda({ $, getState: () => state, update, submit, notify, element, button, payments, duration });
const renderPackages = initPackages({ $, getState: () => state, update, submit, notify, element, button, payments });

window.addEventListener("hashchange", () => {
  if (supabase && !cloud) updateVisitor();
  route();
  scheduleTimer();
});
document.addEventListener("visibilitychange", scheduleTimer);
route();
render();

function authMessage(text) {
  const field = $("#auth-message");
  field.textContent = text;
  field.hidden = !text;
}

const visitorPhotos = new Map();

function requestPublicPhoto(path) {
  if (!visitorPhotos.has(path)) {
    const request = supabase.storage.from("malak-photos").download(path).then(({ data, error }) => {
      if (error) throw error;
      return data;
    }).catch((error) => {
      if (visitorPhotos.get(path) === request) visitorPhotos.delete(path);
      throw error;
    });
    visitorPhotos.set(path, request);
  }
  return visitorPhotos.get(path);
}

const publicPhotoObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const img = entry.target;
    publicPhotoObserver.unobserve(img);
    void requestPublicPhoto(img.dataset.path).then((data) => {
      if (!img.isConnected) return;
      if (!data) {
        img.classList.add("photo-unavailable");
        return;
      }
      const url = URL.createObjectURL(data);
      visitorUrls.push(url);
      img.src = url;
    }).catch(() => { img.classList.add("photo-unavailable"); });
  }
}, { rootMargin: "120px" });

function clearVisitorGallery() {
  visitorRequest++;
  publicPhotoObserver.disconnect();
  visitorPhotos.clear();
  $("#visitor-gallery").replaceChildren();
  visitorUrls.splice(0).forEach((url) => URL.revokeObjectURL(url));
}

async function loadVisitorPortfolio() {
  const request = visitorRequest;
  const status = $("#visitor-status");
  status.textContent = "Carregando cortes…";
  status.hidden = false;
  try {
    const { data, error } = await supabase.rpc("malak_public_cuts");
    if (error) throw error;
    if (request !== visitorRequest) return;
    status.hidden = !!data.length;
    status.textContent = data.length ? "" : "Ainda não há cortes no portfólio.";
    const groups = new Map();
    data.forEach((cut, index) => {
      if (!groups.has(cut.category)) groups.set(cut.category, []);
      groups.get(cut.category).push({ ...cut, id: index });
    });
    for (const [category, cuts] of groups) {
      const group = element("section", "group");
      const grid = element("div", "grid");
      grid.append(...cuts.map((cut) => card(cut, { publicView: true })));
      group.append(element("h2", "", category), grid);
      $("#visitor-gallery").append(group);
    }
  } catch {
    if (request === visitorRequest) status.textContent = "Não foi possível carregar o portfólio. Atualize a página para tentar novamente.";
  }
}

function updateVisitor() {
  const hash = location.hash;
  const view = hash === "#entrar" ? "login" : hash === "#portfolio-publico" ? "portfolio" : "home";
  if (view === visitorPage) return;
  visitorPage = view;
  clearVisitorGallery();
  $("#auth-screen").hidden = view !== "login";
  $("#visitor-screen").hidden = view === "login";
  $("#visitor-home").hidden = view !== "home";
  $("#visitor-portfolio").hidden = view !== "portfolio";
  document.title = view === "portfolio" ? "Portfólio público · Malak Du Corte" : "Malak Du Corte";
  if (view === "portfolio") void loadVisitorPortfolio();
}

let adminRequest = 0;
async function loadAdminAccounts() {
  if (!canAdmin) return;
  const request = ++adminRequest;
  const status = $("#admin-status");
  const reload = $("#reload-accounts");
  status.textContent = "Carregando contas…";
  reload.disabled = true;
  try {
    const { data, error } = await supabase.rpc("malak_admin_accounts");
    if (error) throw error;
    if (request !== adminRequest || !canAdmin) return;
    const dates = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" });
    $("#admin-accounts").replaceChildren(...data.map((account) => {
      const row = document.createElement("tr");
      for (const value of [account.email || "Sem e-mail", dates.format(new Date(account.created_at)), account.confirmed ? "Confirmado" : "Pendente"]) {
        row.append(element("td", "", value));
      }
      return row;
    }));
    status.textContent = data.length + (data.length === 1 ? " conta cadastrada" : " contas cadastradas");
  } catch {
    if (request === adminRequest) status.textContent = "Não foi possível carregar as contas. Tente atualizar.";
  } finally {
    if (request === adminRequest) reload.disabled = false;
  }
}
$("#reload-accounts").addEventListener("click", loadAdminAccounts);

function showLogin(show) {
  $(".workspace").hidden = show;
  $(".sidebar").hidden = show;
  if (show) {
    updateVisitor();
  } else {
    $("#auth-screen").hidden = true;
    $("#visitor-screen").hidden = true;
    visitorPage = undefined;
    clearVisitorGallery();
    if (["#inicio", "#entrar", "#portfolio-publico"].includes(location.hash)) {
      history.replaceState(null, "", "#portfolio");
    }
    previousPage = undefined;
    route();
  }
  scheduleTimer();
}

async function syncSession(user) {
  const userId = user?.id || null;
  if (activeUser === userId && cloud) return;
  activeUser = userId;
  const request = ++cloudLoad;
  canAdmin = false;
  adminRequest++;
  $("#admin-accounts").replaceChildren();
  $("#admin-status").textContent = "";
  $("#admin-shortcut").hidden = true;
  unlockedPast = false;
  appearanceClicks = 0;
  secretForm.reset();
  $("#secret-error").hidden = true;
  cloud = null;
  payments.reset();
  for (const path of cloudPhotos.keys()) releaseCloudPhoto(path);
  document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
  state = defaults();
  render();
  showLogin(true);
  if (!userId) return;
  authMessage("Carregando portfólio…");
  const destination = cloudPortfolio(userId, defaults);
  try {
    const { data: verified, error: authError } = await supabase.auth.getUser();
    if (request !== cloudLoad) return;
    if (authError || verified.user?.id !== userId) throw new Error("Sessão inválida.");
    const isAdmin = verified.user.email?.toLowerCase() === "malakducorte@gmail.com"
      ? supabase.rpc("malak_is_admin").then(({ data }) => data === true, () => false)
      : false;
    const [next, allowed] = await Promise.all([destination.read(), isAdmin]);
    if (request !== cloudLoad) return;
    canAdmin = allowed;
    $("#admin-shortcut").hidden = !canAdmin;
    cloud = destination;
    state = next;
    render();
    showLogin(false);
    authMessage("");
    void payments.syncAgenda();
  } catch {
    if (request === cloudLoad) authMessage("O portfólio não pôde ser carregado. Confira a conexão e a configuração do Supabase e tente entrar novamente.");
  }
}

function startCloud() {
  showLogin(true);
  $("#logout").hidden = false;
  const authViews = {
    login: $("#login-form"),
    signup: $("#signup-form"),
    confirmation: $("#auth-confirmation")
  };

  function selectAuthView(mode, email = "") {
    for (const [name, view] of Object.entries(authViews)) view.hidden = name !== mode;
    for (const form of [authViews.login, authViews.signup]) {
      form.reset();
      form.elements.email.value = email;
    }
    authMessage("");
    if (mode === "confirmation") {
      $("#confirmation-email").textContent = email;
    }
    const title = authViews[mode].querySelector("h1");
    title.tabIndex = -1;
    title.focus();
  }

  document.querySelectorAll("[data-auth-mode]").forEach((control) => {
    control.addEventListener("click", () => {
      const email = control.closest("form")?.elements.email.value || $("#confirmation-email").textContent;
      selectAuthView(control.dataset.authMode, email);
    });
  });

  for (const mode of ["login", "signup"]) {
    const authForm = authViews[mode];
    authForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const values = new FormData(authForm);
      const credentials = { email: values.get("email").trim(), password: values.get("password") };
      const signup = mode === "signup";
      if (signup && credentials.password.length < 12) {
        authMessage("Use pelo menos 12 caracteres na senha.");
        authForm.elements.password.focus();
        return;
      }
      if (signup && credentials.password !== values.get("confirmation")) {
        authMessage("As senhas precisam ser iguais.");
        authForm.elements.confirmation.focus();
        return;
      }
      const controls = [...authForm.querySelectorAll("button")];
      controls.forEach((control) => { control.disabled = true; });
      authMessage(signup ? "Criando conta…" : "Entrando…");
      try {
        const { data, error } = signup
          ? await supabase.auth.signUp({ ...credentials, options: { emailRedirectTo: location.origin } })
          : await supabase.auth.signInWithPassword(credentials);
        if (error) throw error;
        authForm.reset();
        if (signup && !data.session) selectAuthView("confirmation", credentials.email);
        if (data.session) {
          selectAuthView("login");
          await syncSession(data.session.user);
        }
      } catch (error) {
        authMessage(error.code === "invalid_credentials" ? "E-mail ou senha incorretos."
          : error.code === "email_not_confirmed" ? "Confirme a conta pelo e-mail antes de entrar."
          : error.code === "weak_password" ? "Escolha uma senha mais forte."
          : error.code === "over_email_send_rate_limit" ? "Aguarde antes de solicitar outro e-mail."
          : signup ? "Não foi possível criar a conta. Confira os dados e tente novamente."
          : "Não foi possível entrar. Confira os dados e tente novamente.");
      } finally {
        controls.forEach((control) => { control.disabled = false; });
      }
    });
  }
  $("#logout").addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) notify("Não foi possível sair. Tente novamente.");
  });
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "SIGNED_OUT") {
      setTimeout(() => { void syncSession(session?.user); }, 0);
    }
  });
  window.addEventListener("online", () => { void payments.syncAgenda(); });
  window.addEventListener("focus", () => {
    const destination = cloud;
    if (!destination) return;
    enqueueCloud(async () => {
      if (cloud !== destination) return;
      const next = await destination.read();
      if (cloud === destination) {
        state = next;
        render();
        void payments.syncAgenda();
      }
    }).catch(() => notify("Sem conexão com o portfólio na nuvem."));
  });
}

async function startLocal() {
  try {
    database = await openDatabase();
    state = await readState();
    render();
    if (changes) changes.onmessage = async () => {
      try {
        state = await readState();
        render();
      } catch (error) {
        notify(message(error));
      }
    };
  } catch {
    notify("O navegador não conseguiu abrir o armazenamento local.");
  }
}

function start() {
  if (supabase) startCloud();
  else void startLocal();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch((error) => console.warn("Service worker:", error));
  }
}
start();
