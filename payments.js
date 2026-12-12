import { createClient } from "@supabase/supabase-js";

const amount = 25;
const brazilDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", dateStyle: "short" });

async function incomeCategory(client, userId) {
  const categories = client.from("categories");
  const find = () => categories.select("id").eq("user_id", userId).eq("type", "income")
    .ilike("name", "Cortes").order("name").limit(1).maybeSingle();
  const { data, error } = await find();
  if (error) throw new Error("Não foi possível consultar a categoria Cortes no MeuSaldo.");
  if (data) return data.id;

  const created = await categories.insert({ user_id: userId, type: "income", name: "Cortes" })
    .select("id").single();
  if (created.data) return created.data.id;
  if (created.error?.code === "23505") {
    const retry = await find();
    if (retry.data) return retry.data.id;
  }
  throw new Error("Não foi possível criar a categoria Cortes no MeuSaldo.");
}

const cutPrefix = "Corte · Malak Du Corte · ";
const legacyCutDescriptions = ["Corte · Malak Du Corte", "Corte pago · Malak Du Corte"];

function describeCut(customer) {
  const name = customer.trim().replace(/\s+/g, " ");
  return Array.from(cutPrefix + name).slice(0, 120).join("");
}

function isCutDescription(description) {
  return typeof description === "string" &&
    (description.startsWith(cutPrefix) || legacyCutDescriptions.includes(description));
}

function transactionFilter(client, payment) {
  return client.from("transactions").select("id, amount, type, is_paid, category_id, description")
    .eq("id", payment.id).eq("user_id", payment.accountId).maybeSingle();
}

function matchesIncome(row, payment, description) {
  return row && Number(row.amount) === amount && row.type === "income"
    && row.category_id === payment.categoryId
    && (row.description === description || (isCutDescription(description) && isCutDescription(row.description)));
}

function pendingFilter(query, payment, description) {
  return query.eq("id", payment.id).eq("user_id", payment.accountId).eq("is_paid", false)
    .eq("category_id", payment.categoryId).eq("type", "income").eq("amount", amount).eq("description", description);
}

async function writeIncome(client, payment, description, paid = true) {
  const transaction = {
    id: payment.id, user_id: payment.accountId, category_id: payment.categoryId,
    description, amount, type: "income", date: payment.date, is_paid: paid
  };
  const failure = "Não foi possível confirmar o lançamento no MeuSaldo. Você pode tentar novamente.";
  const { error } = await client.from("transactions").insert(transaction);
  if (!error) return paid;
  if (error.code !== "23505") throw new Error(failure);
  const { data, error: readError } = await transactionFilter(client, payment);
  if (readError) throw new Error(failure);
  if (!matchesIncome(data, payment, description)) {
    throw new Error("O lançamento já existe no MeuSaldo com informações diferentes. Confira-o antes de tentar novamente.");
  }
  if (data.is_paid) return true;
  const changes = { is_paid: paid, date: payment.date, description };
  const updated = await pendingFilter(client.from("transactions").update(changes), payment, data.description).select("id").maybeSingle();
  if (!updated.error && updated.data) return paid;
  const latest = await transactionFilter(client, payment);
  if (matchesIncome(latest.data, payment, description) && latest.data.is_paid) return true;
  throw new Error(failure);
}

async function removePendingCut(client, payment, description) {
  const failure = "Confira o lançamento no MeuSaldo para finalizar o cancelamento.";
  const existing = await transactionFilter(client, payment);
  if (existing.error) throw new Error(failure);
  if (!existing.data) return false;
  if (!matchesIncome(existing.data, payment, description)) throw new Error(failure);
  if (existing.data.is_paid) return true;
  const { error } = await pendingFilter(client.from("transactions").delete(), payment, existing.data.description);
  if (error) throw new Error("Não foi possível remover o lançamento pendente do MeuSaldo.");
  const latest = await transactionFilter(client, payment);
  if (latest.error || (latest.data && (!matchesIncome(latest.data, payment, description) || !latest.data.is_paid))) {
    throw new Error(failure);
  }
  return !!latest.data?.is_paid;
}

async function updateLegacyCutName(client, payment, description) {
  const { data, error } = await transactionFilter(client, payment);
  if (error) throw new Error("Não foi possível conferir os nomes no MeuSaldo.");
  if (!matchesIncome(data, payment, description) || !legacyCutDescriptions.includes(data.description)) return;

  const result = await client.from("transactions").update({ description })
    .eq("id", payment.id).eq("user_id", payment.accountId).eq("category_id", payment.categoryId)
    .eq("type", "income").eq("amount", amount).eq("description", data.description);
  if (result.error) throw new Error("Não foi possível atualizar o nome no MeuSaldo.");
}

export function initPayments({ $, getState, getSession, getOwner, update, submit, notify, element, button }) {
  const dialog = $("#payment-dialog");
  const form = $("#payment-form");
  let finance;
  let financeUser;
  let selection;
  let scheduleQueue = Promise.resolve();

  const linkForm = $("#finance-link-form");
  const linkDialog = $("#finance-link-dialog");
  const linkButton = $("#settings-meusaldo");
  linkButton.hidden = !__MEUSALDO_URL__;

  const storageKey = (owner = getOwner()) => "malak-meusaldo-" + owner;

  function createFinanceClient() {
    return createClient(__MEUSALDO_URL__, __MEUSALDO_KEY__, {
      auth: { persistSession: true, detectSessionInUrl: false, autoRefreshToken: false, storageKey: storageKey() }
    });
  }

  function scopeCheck(scope) {
    if (!scope || getSession() !== scope) throw new Error("A sessão do Malak Du Corte mudou. Entre novamente.");
  }

  async function restoreAccount(scope) {
    const ownerId = getState().meuSaldoAccountId;
    financeUser = null;
    if (!ownerId) return;
    const client = finance ??= createFinanceClient();
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session) return;
    const { data, error } = await client.auth.getUser();
    scopeCheck(scope);
    if (!error && data.user?.id === ownerId) financeUser = data.user;
  }

  function syncAgenda(report = false) {
    const scope = getSession();
    if (!scope || !__MEUSALDO_URL__) return Promise.resolve();
    const task = scheduleQueue.then(async () => {
      if (scope !== getSession()) return;
      const linked = getState().meuSaldoAccountId;
      if (!linked) {
        if (report) notify("Horário salvo na Agenda. Vincule o MeuSaldo para sincronizar.");
        return;
      }
      const waiting = () => (getState().appointments || []).filter((entry) => {
        const p = entry.payment;
        if (!p || p.paid || (!p.scheduled && !p.syncedDate) || (p.accountId && p.accountId !== linked)) return false;
        return entry.cancelled ? !!p.accountId && !p.removed : p.syncedDate !== entry.date;
      });
      const missingNames = () => (getState().appointments || []).filter((entry) => {
        const p = entry.payment;
        return p?.accountId === linked && p.categoryId && !p.nameSynced &&
          (p.paid || (!entry.cancelled && p.syncedDate));
      });
      if (!waiting().length && !missingNames().length) return;
      await restoreAccount(scope);
      if (financeUser?.id !== linked) {
        if (report) notify("Horário atualizado. Reconecte o MeuSaldo para sincronizar.");
        return;
      }
      const client = finance;
      for (const candidate of waiting()) {
        scopeCheck(scope);
        const categoryId = candidate.payment.categoryId || await incomeCategory(client, linked);
        scopeCheck(scope);
        let action;
        await update((draft) => {
          const entry = (draft.appointments || []).find(({ id }) => id === candidate.id);
          const payment = entry?.payment;
          if (!payment || payment.paid || draft.meuSaldoAccountId !== linked ||
            (payment.accountId && payment.accountId !== linked)) return;
          if (entry.cancelled ? (!payment.accountId || payment.removed) : payment.syncedDate === entry.date) return;
          payment.accountId = linked;
          payment.categoryId ||= categoryId;
          action = { payment: { ...payment, date: entry.date }, cancelled: !!entry.cancelled, description: describeCut(entry.customer) };
        });
        if (!action) continue;
        scopeCheck(scope);
        const paid = action.cancelled
          ? await removePendingCut(client, action.payment, action.description)
          : await writeIncome(client, action.payment, action.description, false);
        scopeCheck(scope);
        await update((draft) => {
          const entry = (draft.appointments || []).find(({ id }) => id === candidate.id);
          const payment = entry?.payment;
          if (payment?.id !== action.payment.id) return;
          if (paid) payment.paid = true;
          else if (action.cancelled) payment.removed = true;
          else {
            payment.syncedDate = action.payment.date;
            payment.nameSynced = true;
            delete payment.removed;
          }
        });
      }
      for (const candidate of missingNames()) {
        scopeCheck(scope);
        await updateLegacyCutName(client, candidate.payment, describeCut(candidate.customer));
        scopeCheck(scope);
        await update((draft) => {
          const entry = (draft.appointments || []).find(({ id }) => id === candidate.id);
          if (entry?.payment?.id === candidate.payment.id) entry.payment.nameSynced = true;
        });
      }
      if (waiting().length) void syncAgenda(report);
    });
    scheduleQueue = task.catch(() => {
      if (scope === getSession() && report) notify("Horário atualizado. A sincronização com o MeuSaldo vai ser tentada de novo.");
    });
    return scheduleQueue;
  }

  async function signInAndLink(values, sourceForm, scope) {
    scopeCheck(scope);
    const client = finance ??= createFinanceClient();
    const email = values.get("email").trim();
    const password = values.get("password");
    sourceForm.elements.password.value = "";
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    scopeCheck(scope);
    if (error || !data.user) throw new Error("Não foi possível entrar no MeuSaldo. Confira e-mail e senha.");
    const user = data.user;
    try {
      await update((draft) => {
        if (draft.meuSaldoAccountId && draft.meuSaldoAccountId !== user.id) {
          throw new Error("Esta conta é diferente da vinculada. Desvincule a anterior em Configurações → MeuSaldo para trocar.");
        }
        draft.meuSaldoAccountId = user.id;
        draft.meuSaldoAccountEmail = user.email;
      });
    } catch (error) {
      await client.auth.signOut({ scope: "local" }).catch(() => {});
      throw error;
    }
    scopeCheck(scope);
    financeUser = user;
    return user;
  }

  function showLinkStatus(loading = false) {
    const linked = getState().meuSaldoAccountId;
    const fields = $("#finance-link-fields");
    const signIn = $("#finance-link-submit");
    const unlink = $("#finance-unlink");
    const status = $("#finance-link-status");
    const showFields = !loading && !financeUser;
    fields.hidden = !showFields;
    linkForm.elements.email.disabled = !showFields;
    linkForm.elements.password.disabled = !showFields;
    signIn.hidden = !showFields;
    signIn.textContent = linked ? "Reconectar conta" : "Vincular conta";
    unlink.hidden = loading || !linked;
    const email = financeUser?.email || getState().meuSaldoAccountEmail;
    status.textContent = loading ? "Verificando o vínculo…"
      : linked ? (email || "Conta do MeuSaldo") + (financeUser ? " · Vinculada" : " · Entre novamente para reconectar")
      : "Vincule sua conta para registrar os pagamentos marcados no Malak Du Corte.";
  }

  linkButton.addEventListener("click", async () => {
    const scope = getSession();
    if (!scope || !__MEUSALDO_URL__) return;
    $("#settings-menu").hidePopover();
    linkForm.reset();
    $("#finance-link-error").hidden = true;
    showLinkStatus(true);
    linkDialog.showModal();
    try {
      await restoreAccount(scope);
    } catch {
      // A form with credentials remains available when the restored session cannot be checked.
    } finally {
      if (getSession() === scope && linkDialog.open) showLinkStatus();
    }
  });

  submit(linkForm, $("#finance-link-error"), async (data, submitter) => {
    const scope = getSession();
    scopeCheck(scope);
    if (submitter?.id === "finance-unlink") {
      if (!confirm("Desvincular esta conta do MeuSaldo?")) return false;
      const owner = getOwner();
      await update((draft) => {
        delete draft.meuSaldoAccountId;
        delete draft.meuSaldoAccountEmail;
      });
      if (finance) await finance.auth.signOut({ scope: "local" }).catch(() => {});
      try { localStorage.removeItem(storageKey(owner)); } catch {}
      scopeCheck(scope);
      finance = null;
      financeUser = null;
      notify("Conta do MeuSaldo desvinculada.");
      return;
    }

    await signInAndLink(data, linkForm, scope);
    notify("Conta do MeuSaldo vinculada.");
    void syncAgenda(true);
  });

  linkDialog.addEventListener("close", () => linkForm.reset());

  function showAccount() {
    const login = $("#payment-login");
    login.hidden = !!financeUser;
    form.elements.email.disabled = !!financeUser;
    form.elements.password.disabled = !!financeUser;
    const account = $("#payment-account");
    account.hidden = !financeUser;
    account.textContent = financeUser ? "Conta do MeuSaldo: " + financeUser.email : "";
  }

  async function open(key, record) {
    if (!getSession() || !__MEUSALDO_URL__) {
      notify("O MeuSaldo ainda não está disponível nesta instalação.");
      return;
    }
    selection = { key, id: record.id, session: getSession() };
    form.reset();
    $("#payment-error").hidden = true;
    $("#payment-item").textContent = (key === "appointments" ? "Corte de " : "Assinatura de ") + record.customer;
    const target = selection;
    const confirmButton = form.querySelector('[type="submit"]');
    confirmButton.disabled = true;
    $("#payment-login").hidden = true;
    $("#payment-account").hidden = false;
    $("#payment-account").textContent = "Verificando conta do MeuSaldo…";
    dialog.showModal();
    try {
      await restoreAccount(target.session);
    } catch {
      // Authentication remains available in the payment dialog.
    } finally {
      if (selection === target) {
        showAccount();
        confirmButton.disabled = false;
      }
    }
  }

  dialog.addEventListener("close", () => {
    form.reset();
    selection = null;
  });

  submit(form, $("#payment-error"), async (data) => {
    const target = selection;
    const checkSession = () => scopeCheck(target?.session);
    checkSession();
    if (!financeUser) {
      await signInAndLink(data, form, target.session);
      showAccount();
    }
    const client = finance;
    const accountId = financeUser.id;

    const find = (state) => (state[target.key] || []).find((record) => record.id === target.id);
    const record = find(getState());
    if (!record?.payment || record.cancelled) throw new Error("Este item não está disponível para lançamento.");
    if (record.payment.paid) return;
    const categoryId = record.payment.categoryId || await incomeCategory(client, accountId);
    checkSession();
    let pending;
    let description;
    await update((draft) => {
      const entry = find(draft);
      if (!entry?.payment || entry.cancelled) throw new Error("Este item não está disponível para lançamento.");
      const payment = entry.payment;
      if (draft.meuSaldoAccountId !== accountId) throw new Error("O vínculo com o MeuSaldo mudou. Confira em Configurações.");
      if (payment.accountId && payment.accountId !== accountId) {
        throw new Error("Este pagamento começou em outra conta do MeuSaldo. Vincule a conta original para conferir.");
      }
      payment.accountId = accountId;
      payment.categoryId ||= categoryId;
      payment.date ||= brazilDate.format(new Date());
      pending = { ...payment };
      description = target.key === "appointments" ? describeCut(entry.customer) : "Pacote pago · Malak Du Corte";
    });
    checkSession();
    if (pending.paid) return;

    await writeIncome(client, pending, description);
    checkSession();
    await update((draft) => {
      const entry = find(draft);
      if (entry?.payment?.id !== pending.id) throw new Error("O lançamento está no MeuSaldo. Não foi possível atualizar o item no Malak Du Corte.");
      entry.payment.paid = true;
    });
    notify("Pago · R$ 25,00 registrados no MeuSaldo.");
    if (target.key === "appointments") void syncAgenda();
  });

  return {
    syncAgenda,
    control(key, record) {
      if (!record.payment || !__MEUSALDO_URL__ || !getSession()) return null;
      if (record.payment.paid) return element("span", "payment-control payment-confirmed", "Pago · MeuSaldo");
      const action = button(record.payment.accountId && !record.payment.syncedDate && !record.payment.scheduled ? "Conferir pagamento" : "Marcar como pago", () => open(key, record));
      action.classList.add("payment-control");
      return action;
    },
    reset() {
      finance = null;
      financeUser = null;
      selection = null;
      form.reset();
    }
  };
}
