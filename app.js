"use strict";

const $ = (selector) => document.querySelector(selector);
const icons = {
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
  timer: blankTimer(),
  theme: "system",
  accent: "roxo"
});
let state = defaults();
let database;
let cutId;
let categoryId;
let noticeTimeout;
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
const pages = { portfolio: "Portfólio", cronometro: "Cronômetro", categorias: "Categorias", aparencia: "Aparência" };
const photoUrls = [];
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
  if (!database) throw new Error("O armazenamento local está indisponível.");
  state = await writeState(change);
  render();
  changes?.postMessage("updated");
}

function notify(message) {
  const notice = $("#notice");
  notice.textContent = message;
  notice.hidden = false;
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
  return Object.hasOwn(pages, requested) ? requested : "portfolio";
}

function route() {
  const active = page();
  for (const [id, label] of Object.entries(pages)) {
    $("#" + id).hidden = id !== active;
    const link = $('.navigation a[href="#' + id + '"]');
    if (id === active) {
      link.setAttribute("aria-current", "page");
      $("#breadcrumb").textContent = label;
      document.title = label + " · Malak Cortes";
    } else {
      link.removeAttribute("aria-current");
    }
  }
}

function applyTheme() {
  const theme = state.theme === "system" ? (systemTheme.matches ? "dark" : "light") : state.theme;
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.accent = state.accent;
  $("#theme").value = state.theme;
  $("#accent").value = state.accent;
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

function card(cut) {
  const article = element("article", "panel card");
  const preview = element(cut.photo ? "img" : "div", cut.photo ? "" : "placeholder");
  if (cut.photo) {
    preview.alt = cut.name;
    preview.src = URL.createObjectURL(cut.photo);
    photoUrls.push(preview.src);
  } else {
    preview.innerHTML = '<i>' + svg("cut") + '</i>';
    preview.setAttribute("aria-hidden", "true");
  }
  const details = element("div", "card-details");
  const actions = element("div", "actions");
  const edit = button("Editar", () => openCut(cut));
  edit.setAttribute("aria-label", "Editar corte " + cut.name);
  const remove = button("Excluir", () => deleteCut(cut));
  remove.setAttribute("aria-label", "Excluir corte " + cut.name);
  actions.append(edit, remove);
  details.append(element("h3", "", cut.name),
    element("p", "muted", cut.duration == null ? "Sem tempo registrado" : duration(cut.duration)), actions);
  article.append(preview, details);
  return article;
}

function searchText(value) {
  return value.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function renderGallery() {
  const gallery = $("#gallery");
  gallery.replaceChildren();
  photoUrls.splice(0).forEach((url) => URL.revokeObjectURL(url));
  const term = searchText($("#search").value);
  const filter = $("#filter").value;
  const matches = state.cuts.filter((cut) => (!filter || cut.category === filter) && searchText(cut.name).includes(term));
  if (!matches.length) {
    const box = state.cuts.length
      ? empty("Nenhum corte encontrado", "Tente outro nome ou categoria.", "search")
      : empty("Seu portfólio está vazio", "Adicione um corte para guardar o nome, a categoria e a foto.", "cut");
    gallery.append(box);
    return;
  }
  for (const category of state.categories) {
    const cuts = matches.filter((cut) => cut.category === category.id);
    if (!cuts.length) continue;
    const group = element("div", "group");
    const heading = element("h2", "", category.name);
    heading.prepend(dot(category.color));
    const grid = element("div", "grid");
    grid.append(...cuts.map(card));
    group.append(heading, grid);
    gallery.append(group);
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

function renderTimer() {
  const time = elapsed();
  const running = state.timer.started !== null;
  $("#elapsed").textContent = duration(time);
  $("#timer-state").textContent = running ? "Em andamento" : time ? "Pausado" : "Pronto para iniciar";
  $("#toggle-timer").textContent = running ? "Pausar" : time ? "Continuar" : "Iniciar";
  $("#reset-timer").disabled = !running && !time;
  const cut = state.cuts.find((item) => item.id === $("#target-cut").value);
  $("#save-time").disabled = running || time < 1000 || !cut;
  $("#time-help").textContent = !state.cuts.length ? "Cadastre um corte no portfólio para vincular um tempo."
    : running ? "Pause o cronômetro para salvar."
    : cut?.duration != null ? "Este corte já tem " + duration(cut.duration) + " registrado."
    : "Pause após cronometrar pelo menos um segundo e selecione o corte.";
}

function render() {
  applyTheme();
  $("#cut-count").textContent = state.cuts.length;
  $("#category-count").textContent = state.categories.length;
  const times = state.cuts.filter((cut) => cut.duration != null).map((cut) => cut.duration);
  $("#average").textContent = times.length ? duration(times.reduce((total, time) => total + time, 0) / times.length) : "—";
  fillSelect($("#filter"), state.categories, "Todas as categorias");
  fillSelect($("#target-cut"), state.cuts, "Selecione um corte");
  renderGallery();
  renderCategories();
  renderTimer();
}

const cutForm = $("#cut-form");
const categoryForm = $("#category-form");
let previewUrl;
function cutPreview(file) {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = file ? URL.createObjectURL(file) : null;
  const image = $("#photo-preview");
  image.hidden = !previewUrl;
  if (previewUrl) image.src = previewUrl;
  else image.removeAttribute("src");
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
      await save(new FormData(form));
      form.closest("dialog").close();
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
  const photo = file?.size ? await resizePhoto(file) : null;
  await update((draft) => {
    if (!draft.categories.some((item) => item.id === category)) throw new Error("A categoria não está mais disponível.");
    const cut = draft.cuts.find((item) => item.id === id);
    if (id && !cut) throw new Error("O corte não está mais disponível.");
    const nextPhoto = photo || (data.has("removePhoto") ? null : cut?.photo || null);
    if (cut) Object.assign(cut, { name, category, photo: nextPhoto });
    else draft.cuts.unshift({ id: crypto.randomUUID(), name, category, photo: nextPhoto, duration: null });
  });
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

async function deleteCut(cut) {
  if (!confirm('Excluir o corte "' + cut.name + '"?')) return;
  await update((draft) => {
    draft.cuts = draft.cuts.filter((item) => item.id !== cut.id);
  }).then(() => notify("Corte excluído.")).catch((error) => notify(message(error)));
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
  const previous = state.cuts.find((item) => item.id === id)?.duration;
  if (previous != null && !confirm("Substituir o tempo registrado neste corte?")) return;
  try {
    await update((draft) => {
      const cut = draft.cuts.find((item) => item.id === id);
      if (!cut) throw new Error("Selecione um corte disponível.");
      if (cut.duration !== previous) throw new Error("O tempo do corte mudou. Confira e tente novamente.");
      if (draft.timer.started !== null || draft.timer.spent < 1000) throw new Error("Pause o cronômetro após pelo menos um segundo.");
      cut.duration = draft.timer.spent;
      draft.timer = blankTimer();
    });
    notify("Tempo salvo no corte.");
  } catch (error) {
    notify(message(error));
  }
});

$("#new-cut").addEventListener("click", () => openCut());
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
    if (dialog.querySelector('button[type="submit"]').disabled) event.preventDefault();
  });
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
window.addEventListener("hashchange", route);
route();
render();

async function start() {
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
  setInterval(() => {
    if (state.timer.started !== null && page() === "cronometro") renderTimer();
  }, 200);
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch((error) => console.warn("Service worker:", error));
  }
}
start();
