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

export function initAgenda({ $, getState, update, submit, notify, element, button }) {
  let selected = today();
  let mode = "week";
  let editingId;
  const calendar = $("#agenda-calendar");
  const form = $("#appointment-form");

  function openAppointment(date, appointment) {
    editingId = appointment?.id;
    form.reset();
    $("#appointment-title").textContent = appointment ? "Editar horário" : "Marcar corte";
    $("#appointment-error").hidden = true;
    form.elements.date.value = date;
    if (appointment) {
      form.elements.customer.value = appointment.customer;
      form.elements.cut.value = appointment.cut;
      form.elements.time.value = appointment.time;
    }
    $("#appointment-dialog").showModal();
  }

  function renderAppointments(container, date, entries) {
    container.replaceChildren();
    if (!entries.length) container.append(element("p", "muted agenda-empty", "Nenhum corte marcado."));
    for (const entry of entries) {
      const edit = button(entry.time + " · " + entry.customer, () => openAppointment(date, entry));
      edit.className = "agenda-appointment";
      if (entry.cut) edit.append(element("span", "muted", entry.cut));
      container.append(edit);
    }
  }

  function render() {
    if (!validDate(selected)) selected = today();
    const current = today();
    const byDate = new Map();
    for (const entry of getState().appointments || []) {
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

  submit(form, $("#appointment-error"), async (data) => {
    const id = editingId;
    const customer = data.get("customer").trim();
    const cut = data.get("cut").trim();
    const date = data.get("date");
    const time = data.get("time");
    if (!customer) throw new Error("Informe o nome do cliente.");
    if (!validDate(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      throw new Error("Informe uma data e um horário válidos.");
    }
    await update((draft) => {
      const entries = draft.appointments ??= [];
      const entry = entries.find((item) => item.id === id);
      if (id && !entry) throw new Error("Este horário já não está disponível.");
      if (entry) Object.assign(entry, { customer, cut, date, time });
      else entries.push({ id: crypto.randomUUID(), customer, cut, date, time });
    });
    selected = date;
    render();
    notify(id ? "Horário atualizado." : "Corte marcado.");
  });

  return render;
}
