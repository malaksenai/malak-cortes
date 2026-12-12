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

async function writeIncome(client, payment, description) {
  const transaction = {
    id: payment.id, user_id: payment.accountId, category_id: payment.categoryId,
    description, amount, type: "income", date: payment.date, is_paid: true
  };
  const { error } = await client.from("transactions").insert(transaction);
  if (!error) return;
  if (error.code === "23505") {
    const { data } = await client.from("transactions").select("id, amount, type, is_paid, category_id")
      .eq("id", payment.id).eq("user_id", payment.accountId).maybeSingle();
    if (data && Number(data.amount) === amount && data.type === "income" && data.is_paid &&
        data.category_id === payment.categoryId) return;
    throw new Error("O lançamento já existe no MeuSaldo com informações diferentes. Confira-o antes de tentar novamente.");
  }
  throw new Error("Não foi possível confirmar o lançamento no MeuSaldo. Você pode tentar novamente.");
}

export function initPayments({ $, getState, getSession, getOwner, update, submit, notify, element, button }) {
  const dialog = $("#payment-dialog");
  const form = $("#payment-form");
  let finance;
  let financeUser;
  let selection;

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
    });
    checkSession();
    if (pending.paid) return;

    const description = target.key === "appointments" ? "Corte pago · Malak Du Corte" : "Pacote pago · Malak Du Corte";
    await writeIncome(client, pending, description);
    checkSession();
    await update((draft) => {
      const entry = find(draft);
      if (entry?.payment?.id !== pending.id) throw new Error("O lançamento está no MeuSaldo. Não foi possível atualizar o item no Malak Du Corte.");
      entry.payment.paid = true;
    });
    notify("Pago · R$ 25,00 registrados no MeuSaldo.");
  });

  return {
    control(key, record) {
      if (!record.payment || !__MEUSALDO_URL__ || !getSession()) return null;
      if (record.payment.paid) return element("span", "payment-control payment-confirmed", "Pago · MeuSaldo");
      const action = button(record.payment.accountId ? "Conferir pagamento" : "Marcar como pago", () => open(key, record));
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
