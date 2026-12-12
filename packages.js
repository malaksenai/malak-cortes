const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const businessDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", dateStyle: "short" });

function displayDate(date) {
  return date.split("-").reverse().join("/");
}

function expiryDate(start, days) {
  const expiry = new Date(start + "T00:00:00Z");
  expiry.setUTCDate(expiry.getUTCDate() + days);
  return expiry.toISOString().slice(0, 10);
}

function priceInCents(value) {
  if (!/^\d{1,7}([,.]\d{1,2})?$/.test(value.trim())) throw new Error("Informe um valor válido, por exemplo 40,00.");
  return Math.round(Number(value.trim().replace(",", ".")) * 100);
}

export function initPackages({ $, getState, update, submit, notify, element, button, payments }) {
  const planForm = $("#plan-form");
  const subscriptionForm = $("#subscription-form");
  const filter = $("#package-filter");
  const actions = $("#package-actions");
  const editActions = $("#package-edit-actions");
  let editingId;
  const plans = (state = getState()) => state.packagePlans || [];
  const subscriptions = (state = getState()) => state.packageSubscriptions || [];

  function fillPlans(select, label, selected) {
    select.replaceChildren(new Option(label, ""), ...plans().map(({ id, name }) => new Option(name, id)));
    if (plans().some((plan) => plan.id === selected)) select.value = selected;
  }

  function openPlan(plan) {
    actions.hidePopover();
    editingId = plan?.id;
    planForm.reset();
    $("#plan-title").textContent = plan ? "Editar plano" : "Novo plano";
    $("#plan-error").hidden = true;
    if (plan) {
      planForm.elements.name.value = plan.name;
      planForm.elements.price.value = (plan.priceCents / 100).toFixed(2).replace(".", ",");
      planForm.elements.days.value = plan.days;
    }
    $("#plan-dialog").showModal();
  }

  function openSubscription(id = filter.value) {
    subscriptionForm.reset();
    $("#subscription-error").hidden = true;
    const today = businessDate.format(new Date());
    subscriptionForm.elements.start.max = today;
    subscriptionForm.elements.start.value = today;
    fillPlans(subscriptionForm.elements.plan, "Selecione um plano", id);
    $("#subscription-dialog").showModal();
  }

  function renderSubscriptions() {
    const today = businessDate.format(new Date());
    const currentNames = new Map(plans().map(({ id, name }) => [id, name]));
    const active = $("#active-subscriptions");
    const expired = $("#expired-subscriptions");
    active.replaceChildren();
    expired.replaceChildren();
    const records = subscriptions().filter((record) => !filter.value || record.planId === filter.value)
      .sort((a, b) => a.expiresOn.localeCompare(b.expiresOn));
    for (const record of records) {
      const isActive = record.expiresOn > today;
      const row = element("div", "subscription-row");
      const plan = currentNames.get(record.planId) || record.planName;
      row.append(element("strong", "", record.customer),
        element("p", "muted", plan + " · " + money.format(record.priceCents / 100)),
        element("p", "muted", "Início: " + displayDate(record.startOn) + " · " +
          (isActive ? "Vence em " : "Venceu em ") + displayDate(record.expiresOn)));
      const action = payments.control("packageSubscriptions", record);
      if (action) row.append(action);
      (isActive ? active : expired).append(row);
    }
    $("#active-count").textContent = active.childElementCount;
    $("#expired-count").textContent = expired.childElementCount;
    if (!active.childElementCount) active.append(element("p", "muted", "Nenhuma assinatura ativa."));
    if (!expired.childElementCount) expired.append(element("p", "muted", "Nenhuma assinatura vencida."));
  }

  function render() {
    const list = $("#package-plans");
    list.replaceChildren();
    editActions.replaceChildren();
    $("#new-subscription").disabled = !plans().length;
    if (!plans().length) {
      const empty = element("div", "panel settings");
      empty.append(element("p", "muted", "Cadastre um plano para começar a registrar assinaturas."));
      list.append(empty);
    }
    for (const plan of plans()) {
      const card = element("article", "panel settings");
      editActions.append(button("Editar plano " + plan.name, () => openPlan(plan)));
      card.append(element("h2", "", plan.name),
        element("p", "", money.format(plan.priceCents / 100) + " · " + plan.days + (plan.days === 1 ? " dia" : " dias")),
        button("Adicionar assinatura", () => openSubscription(plan.id)));
      list.append(card);
    }
    fillPlans(filter, "Todos os planos", filter.value);
    renderSubscriptions();
  }

  $("#new-plan").addEventListener("click", () => openPlan());
  $("#new-subscription").addEventListener("click", () => openSubscription());
  filter.addEventListener("change", renderSubscriptions);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !$("#pacotes").hidden) renderSubscriptions();
  });

  submit(planForm, $("#plan-error"), async (data) => {
    const id = editingId;
    const name = data.get("name").trim();
    const priceCents = priceInCents(data.get("price"));
    const days = Number(data.get("days"));
    if (!name) throw new Error("Informe o nome do plano.");
    if (!Number.isInteger(days) || days < 1 || days > 3650) throw new Error("Informe a duração em dias inteiros, de 1 a 3650.");
    await update((draft) => {
      const entries = draft.packagePlans ??= [];
      const plan = entries.find((entry) => entry.id === id);
      if (id && !plan) throw new Error("Este plano não está mais disponível.");
      if (plan) Object.assign(plan, { name, priceCents, days });
      else entries.push({ id: crypto.randomUUID(), name, priceCents, days });
    });
    notify(id ? "Plano atualizado." : "Plano cadastrado.");
  });

  submit(subscriptionForm, $("#subscription-error"), async (data) => {
    const customer = data.get("customer").trim();
    const planId = data.get("plan");
    const startOn = data.get("start");
    const today = businessDate.format(new Date());
    if (!customer) throw new Error("Informe o nome do cliente.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startOn) || startOn < "1900-01-01" || startOn > today) {
      throw new Error("Informe uma data de início válida até hoje.");
    }
    await update((draft) => {
      const plan = plans(draft).find((entry) => entry.id === planId);
      if (!plan) throw new Error("Selecione um plano disponível.");
      (draft.packageSubscriptions ??= []).push({
        id: crypto.randomUUID(), customer, planId, planName: plan.name, priceCents: plan.priceCents,
        startOn, expiresOn: expiryDate(startOn, plan.days), payment: { id: crypto.randomUUID() }
      });
    });
    notify("Assinatura cadastrada.");
  });

  return render;
}
