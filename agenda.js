const brazilDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", dateStyle: "short" });
const monthLabel = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "long", year: "numeric" });
const fullLabel = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortLabel = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "2-digit", month: "short" });
const weekdays = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

const today = () => brazilDate.format(new Date());
const asDate = (iso) => new Date(iso + "T00:00:00Z");
const isoDate = (date) => date.toISOString().split("T")[0];

function addDays(iso, count) {
  const date = asDate(iso);
  date.setUTCDate(date.getUTCDate() + count);
  return isoDate(date);
}

function weekStart(iso) {
  return addDays(iso, -((asDate(iso).getUTCDay() + 6) % 7));
}

function shiftMonth(iso, count) {
  const date = asDate(iso);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + count);
  return isoDate(date);
}

function validDate(iso) {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && iso >= "0001-01-01"
    && Number.isFinite(asDate(iso).getTime()) && isoDate(asDate(iso)) === iso;
}

const newClient = "new-client";
const nameKey = (name) => name.trim().normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");

function availableClients(state) {
  const saved = state.agendaClients || [];
  const knownNames = new Set(saved.map((client) => nameKey(client.name)));
  const clients = [...saved];
  for (const entry of state.appointments || []) {
    const key = nameKey(entry.customer);
    if (!key || knownNames.has(key)) continue;
    knownNames.add(key);
    clients.push({ id: "legacy:" + key, name: entry.customer, phone: "" });
  }
  return clients.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

function normalizePhone(value) {
  if (!value.trim()) return "";
  if (!/^[+()\d .-]+$/.test(value)) throw new Error("Informe um WhatsApp válido com DDD.");
  let digits = value.replace(/\D/g, "");
  if (/^55\d{10,11}$/.test(digits)) digits = digits.slice(2);
  if (!/^[1-9]\d{9,10}$/.test(digits)) throw new Error("Informe um WhatsApp válido com DDD.");
  return "55" + digits;
}

function saveClient(state, name, phone) {
  const clients = state.agendaClients ??= [];
  const key = nameKey(name);
  const client = clients.find((item) => nameKey(item.name) === key && (item.phone === phone || !item.phone));
  if (client) {
    if (phone) client.phone = phone;
    return client;
  }
  const created = { id: crypto.randomUUID(), name, phone };
  clients.push(created);
  return created;
}

export function initAgenda({ $, getState, update, submit, notify, element, button, payments, duration }) {
  let selected = today();
  let mode = "week";
  let editingId;
  let editingClientId;
  const clientOptions = $("#category-client-options");
  const clientActions = $("#category-client-actions");
  const registration = $("#client-registration-form");
  const calendar = $("#agenda-calendar");
  const form = $("#appointment-form");

  function contactLink(client) {
    if (!/^55\d{10,11}$/.test(client.phone)) return null;
    const contact = element("a", "visitor-action", "Chamar no WhatsApp");
    contact.href = "https://wa.me/" + client.phone;
    contact.target = "_blank";
    contact.rel = "noopener noreferrer";
    contact.setAttribute("aria-label", "Chamar " + client.name + " no WhatsApp");
    return contact;
  }

  function openClientDetails(client) {
    $("#client-details-name").textContent = client.name;
    const contact = $("#client-details-contact");
    const link = contactLink(client);
    contact.replaceChildren(element("p", "muted", link
      ? "WhatsApp: +" + client.phone
      : "WhatsApp não cadastrado."));
    if (link) contact.append(link);
    const history = $("#client-details-appointments");
    const appointments = (getState().appointments || []).filter((entry) => entry.clientId
      ? entry.clientId === client.id
      : nameKey(entry.customer) === nameKey(client.name))
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    history.replaceChildren(...appointments.map((entry) => element("li", "",
      shortLabel.format(asDate(entry.date)) + " de " + entry.date.slice(0, 4) + " · " + entry.time
      + (entry.cut ? " · " + entry.cut : "") + (entry.duration != null ? " · Tempo: " + duration(entry.duration) : "")
      + (entry.cancelled ? " · Cancelado" : ""))));
    if (!appointments.length) history.append(element("li", "muted", "Nenhum agendamento."));
    $("#client-details-dialog").showModal();
  }

  function renderClientList(prefix, showDetails) {
    const list = $("#" + prefix + "-client-list");
    const clients = availableClients(getState());
    const query = nameKey($("#" + prefix + "-client-search").value);
    $("#" + prefix + "-client-count").textContent = "(" + clients.length + ")";
    list.replaceChildren();
    const matches = clients.filter((client) => nameKey(client.name).includes(query));
    if (!matches.length) {
      list.append(element("p", "muted", query ? "Nenhum cliente encontrado." : "Nenhum cliente cadastrado."));
      return;
    }
    for (const client of matches) {
      const row = element("div", "agenda-directory-row");
      row.append(element("strong", "", client.name));
      if (showDetails) {
        const details = button("Ver informações", () => openClientDetails(client));
        details.setAttribute("aria-label", "Ver informações de " + client.name);
        row.append(details);
      } else {
        const contact = contactLink(client);
        if (contact) row.append(contact);
      }
      list.append(row);
    }
  }

  function renderClients() {
    renderClientList("agenda", false);
    renderClientList("category", true);
    const clients = availableClients(getState());
    clientOptions.disabled = !clients.length;
    clientActions.replaceChildren(...clients.map((client) =>
      button("Editar " + client.name, () => openClientForm(client))));
  }

  function openClientForm(client) {
    clientActions.hidePopover();
    editingClientId = client?.id;
    registration.reset();
    $("#client-registration-title").textContent = client ? "Editar cliente" : "Cadastrar cliente";
    $("#client-registration-error").hidden = true;
    if (client) {
      registration.elements.name.value = client.name;
      registration.elements.phone.value = client.phone ? "+" + client.phone : "";
    }
    $("#client-registration-dialog").showModal();
  }

  function toggleNewClient() {
    const adding = form.elements.client.value === newClient;
    $("#appointment-new-client").hidden = !adding;
    form.elements.customer.required = adding;
    form.elements.customer.disabled = !adding;
    form.elements.phone.disabled = !adding;
  }

  function openAppointment(date, appointment) {
    editingId = appointment?.id;
    $("#remove-appointment").hidden = !appointment;
    form.reset();
    $("#appointment-title").textContent = appointment ? "Editar horário" : "Marcar corte";
    $("#appointment-error").hidden = true;
    form.elements.date.value = date;
    const clients = availableClients(getState());
    form.elements.client.replaceChildren(
      new Option("Selecione um cliente", ""),
      ...clients.map((client) => new Option(client.name, client.id)),
      new Option("+ Cadastrar novo cliente", newClient)
    );
    if (!clients.length) form.elements.client.value = newClient;
    if (appointment) {
      const previous = clients.find((client) => client.id === appointment.clientId)
        || clients.find((client) => nameKey(client.name) === nameKey(appointment.customer));
      form.elements.client.value = previous?.id || newClient;
      form.elements.customer.value = previous ? "" : appointment.customer;
      form.elements.cut.value = appointment.cut;
      form.elements.time.value = appointment.time;
    }
    toggleNewClient();
    $("#appointment-dialog").showModal();
  }

  function renderAppointments(container, date, entries) {
    container.replaceChildren();
    if (!entries.length) container.append(element("p", "muted agenda-empty", "Nenhum corte marcado."));
    for (const entry of entries) {
      const edit = button(entry.time + " · " + entry.customer, () => openAppointment(date, entry));
      edit.className = "agenda-appointment";
      if (entry.cut) edit.append(element("span", "muted", entry.cut));
      if (entry.duration != null) edit.append(element("span", "muted", "Tempo: " + duration(entry.duration)));
      container.append(edit);
      const action = payments.control("appointments", entry);
      if (action) container.append(action);
    }
  }

  function render() {
    renderClients();
    if (!validDate(selected)) selected = today();
    const current = today();
    const byDate = new Map();
    for (const entry of getState().appointments || []) {
      if (entry.cancelled) continue;
      if (!byDate.has(entry.date)) byDate.set(entry.date, []);
      byDate.get(entry.date).push(entry);
    }
    for (const entries of byDate.values()) entries.sort((a, b) => a.time.localeCompare(b.time));
    calendar.replaceChildren();
    $("#agenda-week").setAttribute("aria-pressed", String(mode === "week"));
    $("#agenda-month").setAttribute("aria-pressed", String(mode === "month"));
    $("#agenda-selected").hidden = mode === "week";
    const monday = weekStart(selected);

    if (mode === "week") {
      const sunday = addDays(monday, 6);
      $("#agenda-period").textContent = shortLabel.format(asDate(monday)) + " – " + shortLabel.format(asDate(sunday)) + " · " + sunday.slice(0, 4);
      const days = element("div", "agenda-week-grid");
      for (let i = 0; i < 7; i++) {
        const date = addDays(monday, i);
        const day = element("article", "panel agenda-day");
        if (date === current) day.dataset.today = "";
        const heading = element("div", "agenda-day-heading");
        const add = button("+", () => openAppointment(date));
        add.setAttribute("aria-label", "Marcar corte em " + fullLabel.format(asDate(date)));
        heading.append(element("h3", "", weekdays[i] + " · " + shortLabel.format(asDate(date))), add);
        const appointments = element("div", "agenda-day-appointments");
        renderAppointments(appointments, date, byDate.get(date) || []);
        day.append(heading, appointments);
        days.append(day);
      }
      calendar.append(days);
      return;
    }

    const first = selected.slice(0, 7) + "-01";
    const next = shiftMonth(first, 1);
    const start = weekStart(first);
    $("#agenda-period").textContent = monthLabel.format(asDate(first));
    const month = element("div", "panel agenda-month-grid");
    for (const name of weekdays) month.append(element("span", "muted agenda-weekday", name));
    for (let date = start; asDate(date) < asDate(next) || asDate(date).getUTCDay() !== 1; date = addDays(date, 1)) {
      const count = byDate.get(date)?.length || 0;
      const day = button(String(asDate(date).getUTCDate()), () => {
        selected = date;
        render();
        calendar.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
      });
      day.className = "agenda-month-day";
      day.setAttribute("aria-label", fullLabel.format(asDate(date)) +
        (count ? " · " + count + (count === 1 ? " corte" : " cortes") : ""));
      day.setAttribute("aria-pressed", String(date === selected));
      if (date === current) day.setAttribute("aria-current", "date");
      if (date < first || date >= next) day.dataset.outside = "";
      if (count) {
        const badge = element("span", "agenda-date-count", String(count));
        badge.setAttribute("aria-hidden", "true");
        day.append(badge);
      }
      month.append(day);
    }
    calendar.append(month);
    $("#agenda-selected-date").textContent = fullLabel.format(asDate(selected));
    renderAppointments($("#agenda-selected-appointments"), selected, byDate.get(selected) || []);
  }

  function move(direction) {
    const target = mode === "week" ? addDays(selected, direction * 7) : shiftMonth(selected, direction);
    if (validDate(target)) selected = target;
    render();
  }

  $("#agenda-prev").addEventListener("click", () => move(-1));
  $("#agenda-next").addEventListener("click", () => move(1));
  $("#agenda-today").addEventListener("click", () => { selected = today(); render(); });
  $("#agenda-week").addEventListener("click", () => { mode = "week"; render(); });
  $("#agenda-month").addEventListener("click", () => { mode = "month"; render(); });
  $("#new-appointment").addEventListener("click", () => openAppointment(selected));
  $("#agenda-selected-add").addEventListener("click", () => openAppointment(selected));

  form.elements.client.addEventListener("change", () => {
    toggleNewClient();
    if (form.elements.client.value === newClient) form.elements.customer.focus();
  });
  $("#agenda-client-search").addEventListener("input", () => renderClientList("agenda", false));
  $("#category-client-search").addEventListener("input", () => renderClientList("category", true));
  clientActions.addEventListener("beforetoggle", ({ newState }) => {
    if (newState !== "open") return;
    const anchor = clientOptions.getBoundingClientRect();
    const width = Math.min(250, innerWidth - 16);
    clientActions.style.left = Math.max(8, Math.min(anchor.left, innerWidth - width - 8)) + "px";
    clientActions.style.setProperty("--client-menu-top", Math.min(anchor.bottom + 6, Math.max(8, innerHeight - 180)) + "px");
  });
  $("#new-category-client").addEventListener("click", () => openClientForm());
  submit(registration, $("#client-registration-error"), async (data) => {
    const id = editingClientId;
    const name = data.get("name").trim();
    const phone = normalizePhone(data.get("phone"));
    if (!name) throw new Error("Informe o nome do cliente.");
    await update((draft) => {
      if (!id) {
        saveClient(draft, name, phone);
        return;
      }
      const current = availableClients(draft).find((client) => client.id === id);
      if (!current) throw new Error("Este cliente não está mais disponível.");
      const clients = draft.agendaClients ??= [];
      const saved = clients.find((client) => client.id === id);
      const previousName = nameKey(current.name);
      const canLinkLegacy = clients.filter((client) => nameKey(client.name) === previousName).length <= 1;
      const client = saved || { id: crypto.randomUUID() };
      Object.assign(client, { name, phone });
      if (!saved) clients.push(client);
      for (const appointment of draft.appointments || []) {
        if (appointment.clientId === id ||
          (!appointment.clientId && canLinkLegacy && nameKey(appointment.customer) === previousName)) {
          appointment.clientId = client.id;
          appointment.customer = name;
        }
      }
    });
    notify(id ? "Cliente atualizado." : "Cliente salvo.");
  });

  submit(form, $("#appointment-error"), async (data, submitter) => {
    const id = editingId;
    if (submitter?.id === "remove-appointment") {
      if (!id || !confirm("Remover este horário da Agenda?")) return false;
      await update((draft) => {
        const entry = (draft.appointments || []).find((item) => item.id === id);
        if (!entry) throw new Error("Este horário já não está disponível.");
        entry.cancelled = true;
      });
      notify("Horário removido da Agenda.");
      void payments.syncAgenda(true);
      return;
    }
    const selectedClient = data.get("client");
    const name = data.get("customer")?.trim();
    const phone = selectedClient === newClient ? normalizePhone(data.get("phone") || "") : "";
    const cut = data.get("cut").trim();
    const date = data.get("date");
    const time = data.get("time");
    if (selectedClient === newClient && !name) throw new Error("Informe o nome do cliente.");
    if (!validDate(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      throw new Error("Informe uma data e um horário válidos.");
    }
    await update((draft) => {
      const clients = draft.agendaClients ??= [];
      const options = availableClients(draft);
      let client = options.find((item) => item.id === selectedClient);
      if (selectedClient === newClient) client = saveClient(draft, name, phone);
      if (!client) throw new Error("Selecione um cliente disponível.");
      if (client.id.startsWith("legacy:")) client = { ...client, id: crypto.randomUUID() };
      if (!clients.some((item) => item.id === client.id)) clients.push(client);

      const entries = draft.appointments ??= [];
      const entry = entries.find((item) => item.id === id);
      if (id && (!entry || entry.cancelled)) throw new Error("Este horário já não está disponível.");
      const fields = { clientId: client.id, customer: client.name, cut, date, time };
      if (entry) Object.assign(entry, fields);
      else entries.push({ id: crypto.randomUUID(), ...fields, payment: { id: crypto.randomUUID(), scheduled: true } });
    });
    selected = date;
    render();
    notify(id ? "Horário atualizado." : "Corte marcado.");
    void payments.syncAgenda(true);
  });

  return render;
}
