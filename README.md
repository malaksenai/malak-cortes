# Malak Cortes

Aplicativo web instalável em português para guardar fotos de cortes, organizar o portfólio por tipo e registrar a duração de cada atendimento. O layout responsivo segue a referência visual do MeuSaldo.

## Rodar no computador

Com Python 3 instalado, execute na pasta do projeto:

```bash
python -m http.server 8000
```

Abra [http://localhost:8000](http://localhost:8000). O app usa HTML, CSS e JavaScript sem dependências de instalação.

## Usar o aplicativo

- **Portfólio** — cadastre um nome e um tipo de corte. A foto é opcional. Filtre por categoria ou pesquise pelo nome.
- **Cronômetro** — inicie, pause ou continue a medição. Pause, selecione o corte e salve o tempo. Ao gravar, o cronômetro é zerado.
- **Categorias** — crie tipos de corte e edite seus nomes e cores. Para excluir uma categoria em uso, mova primeiro os cortes dela.
- **Aparência** — escolha o tema claro, escuro ou do sistema e a cor de destaque.

Os dados ficam no IndexedDB do navegador. Cada navegador e endereço tem seu próprio portfólio. Limpar os dados do site apaga os registros locais. Depois da primeira visita completa, o app também abre sem conexão.

## Publicar

O projeto é estático e pode ser servido pelo GitHub Pages ou por outro host HTTPS. No GitHub Pages, configure a publicação a partir da raiz da branch principal. Após abrir o endereço publicado, use **Instalar app** ou **Adicionar à Tela de Início** no navegador, quando disponível.
