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

export function initPayments({ $, getState, getSession, update, submit, notify, element, button }) {
  const dialog = $("#payment-dialog");
  const form = $("#payment-form");
  let finance;
  let financeUser;
  let selection;

  function createFinanceClient() {
    return createClient(__MEUSALDO_URL__, __MEUSALDO_KEY__, {
      auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken: false, storageKey: "malak-meusaldo-session" }
    });
  }

  function showAccount() {
    const login = $("#payment-login");
    login.hidden = !!financeUser;
    form.elements.email.disabled = !!financeUser;
    form.elements.password.disabled = !!financeUser;
    const account = $("#payment-account");
    account.hidden = !financeUser;
    account.textContent = financeUser ? "Conta do MeuSaldo: " + financeUser.email : "";
  }

  function open(key, record) {
    if (!getSession() || !__MEUSALDO_URL__) {
      notify("O MeuSaldo ainda não está disponível nesta instalação.");
      return;
    }
    selection = { key, id: record.id, session: getSession() };
    form.reset();
    $("#payment-error").hidden = true;
    $("#payment-item").textContent = (key === "appointments" ? "Corte de " : "Assinatura de ") + record.customer;
    showAccount();
    dialog.showModal();
  }

  dialog.addEventListener("close", () => {
    form.reset();
    selection = null;
  });

  submit(form, $("#payment-error"), async (data) => {
    const target = selection;
    const checkSession = () => {
      if (!target || getSession() !== target.session) throw new Error("A sessão do Malak Du Corte mudou. Entre novamente.");
    };
    checkSession();
    const client = finance ??= createFinanceClient();
    if (!financeUser) {
      const email = data.get("email").trim();
      const password = data.get("password");
      form.elements.password.value = "";
      const { data: auth, error } = await client.auth.signInWithPassword({ email, password });
      checkSession();
      if (error || !auth.user) throw new Error("Não foi possível entrar no MeuSaldo. Confira e-mail e senha.");
      financeUser = auth.user;
      showAccount();
    }
    const accountId = financeUser.id;
    const linked = getState().meuSaldoAccountId;
    if (linked && linked !== accountId) {
      finance = null;
      financeUser = null;
      showAccount();
      throw new Error("Este Malak Du Corte já está vinculado a outra conta do MeuSaldo. Entre com a conta vinculada.");
    }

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
      const owner = payment.accountId || draft.meuSaldoAccountId;
      if (owner && owner !== accountId) throw new Error("Entre com a conta do MeuSaldo já vinculada.");
      draft.meuSaldoAccountId = accountId;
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
