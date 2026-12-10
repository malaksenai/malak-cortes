# Malak Du Corte

Portfólio de cortes com fotos, categorias editáveis, cronômetro e temas. O app pode ser instalado pela opção **Adicionar à tela inicial** do navegador.

## Publicar com Vercel e Supabase

1. Crie um projeto dedicado chamado **Malak Du Corte** no Supabase. No **SQL Editor**, execute [supabase/schema.sql](supabase/schema.sql). O script cria a tabela do portfólio e o armazenamento privado de fotos. As políticas limitam o acesso aos registros e às fotos do próprio usuário.
2. Na Vercel, importe `malaksenai/malak-cortes` e escolha a branch `main` como produção. Mantenha a raiz do repositório. O `vercel.json` já configura o build e a pasta de saída.
3. Em **Settings → Environment Variables** na Vercel, configure as duas variáveis para **Production**:

   | Variável | Valor no Supabase |
   | --- | --- |
   | `SUPABASE_URL` | Project URL, como `https://seu-projeto.supabase.co` |
   | `SUPABASE_PUBLISHABLE_KEY` | Publishable key, iniciada por `sb_publishable_` |

   A chave publicável é usada no navegador. Use as políticas do schema para controlar o acesso aos dados. Faça um novo deploy se adicionar ou alterar essas variáveis após a primeira publicação.
4. No Supabase, em **Authentication → URL Configuration**, use o endereço HTTPS de produção da Vercel como **Site URL** e adicione esse mesmo endereço em **Redirect URLs**. Mantenha o login por e-mail habilitado.
5. Abra o endereço da Vercel, crie uma conta, confirme o e-mail se solicitado e entre. Cadastre um corte com foto, cronometre e salve o tempo. Entre com a mesma conta em outro navegador para conferir a sincronização.

## Rodar localmente

Use Node.js 22 ou superior, npm e Python 3.

```bash
npm ci
npm run dev
```

Abra [http://localhost:8000](http://localhost:8000). Sem as duas variáveis de ambiente, o app usa IndexedDB e continua funcionando no modo local. Para testar a nuvem localmente, exporte as variáveis de [.env.example](.env.example) antes do build e permita `http://localhost:8000` nos redirecionamentos do Supabase.

O modo nuvem separa os dados por conta e consulta o Supabase ao abrir ou voltar para a aba. Ele exige conexão para carregar ou salvar o portfólio. Os dados de uma instalação anterior em modo local permanecem no navegador de origem e não são copiados automaticamente para a conta.
