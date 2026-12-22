# A nossa casa

App para gerir a casa a dois: despensa, carne e peixe, lista de compras, contas e receitas mensais (quanto entra, sai e sobra), calendário e alertas.
Os dados ficam no Firebase Firestore e aparecem logo nos dois telemóveis. A app instala-se no ecrã principal do iPhone,
funciona sem rede e envia notificações.

**Endereço da app:** <https://luis331martins-cyber.github.io/Casa-Martins/> (fica ativo depois do passo 7).

Tudo é gratuito e sem cartão: o Firebase fica no plano **Spark** e as notificações são enviadas pelo **GitHub Actions**.

```
docs/                     ← a app (publicada no GitHub Pages)
  index.html              ← a app
  casa-firebase.js        ← ligação ao Firebase (código da casa, dados, notificações)
  firebase-config.js      ← ⚠️ preenche com os dados do teu projeto Firebase
  sw.js                   ← service worker (funcionamento offline e notificações)
  manifest.json, icons/
notificacoes/index.js     ← envia as notificações (corre no GitHub Actions)
.github/workflows/notificacoes.yml ← agenda: de 15 em 15 minutos
firestore.rules           ← regras de segurança do Firestore
```

## Rumo, o GPS (`docs/gps/`)

App separada, com ícone próprio: <https://luis331martins-cyber.github.io/Casa-Martins/gps/>. Mapa, pesquisa de moradas, percurso
(carro, a pé, bicicleta) e botões para abrir o destino no Google Maps, Waze ou Apple Maps, que são os que aparecem no CarPlay e no Android Auto.

- Os destinos recentes e os avisos marcados ficam só no aparelho. A exceção é a **Polícia**: partilha-se com a casa durante uma hora, com a conta da app da casa (`households/{código}/files`, com `file:"gps"`).
- Serviços gratuitos sem chave: OpenFreeMap (mapa), Photon e, se falhar, Nominatim (moradas; recebem a zona aproximada) e OSRM da FOSSGIS (percursos;
  recebe a posição e o destino), Overpass (limites de velocidade; recebe a zona por onde passas). Não têm trânsito; esse vem do TomTom.
- **Ir** segue o percurso na própria app, com voz do aparelho e velocímetro. Casa e Trabalho ficam guardados só no aparelho.
- **Definições** (botão ao lado da pesquisa): cor, mapa de dia/noite, vista, letras grandes, voz, velocidade, evitar portagens e locais. Ficam só no aparelho.
- **Setup para rádios Android**: o APK cria-se com [`android/criar.sh`](android/criar.sh) e abre o GPS publicado no site.
- **Trânsito** (opcional): botão do semáforo no mapa. Precisa de uma chave grátis do TomTom, que cada um cola no seu aparelho; não a ponhas no
  repositório, que é público. Com ela, os percursos de carro contam com as demoras e são revistos de 3 em 3 minutos.
- A localização só funciona com a app aberta no ecrã.
- Os números das portas em Portugal (`docs/gps/portas/`) são moradas do INE, licença CC BY 4.0, via OpenAddresses e Overture Maps. Para atualizar: [`ferramentas/portas.py`](ferramentas/portas.py).
- Ao mudar ficheiros, sobe a versão em [`docs/gps/sw.js`](docs/gps/sw.js) e em `VERSAO`, em [`docs/gps/gps.js`](docs/gps/gps.js): é assim que o botão **Atualizar** sabe que há uma nova.

## Sintonia, a rádio (`docs/radio/`)

App separada, com ícone próprio: <https://luis331martins-cyber.github.io/Casa-Martins/radio/>. Rádios portuguesas e de todo o mundo, favoritas num
mostrador, pesquisa, país e género, e desligar sozinho.

- **Instalar**, como no Rumo: botão **Instalar** na app. No iPhone descarrega `Sintonia.mobileconfig`; no Android, `Sintonia.apk`.
- As portuguesas estão em [`docs/radio/portugal.js`](docs/radio/portugal.js) (endereços da lista M3UPT). As do mundo vêm do Radio Browser, grátis e sem chave, que
  recebe o que pesquisas e, para as rádios dele, a que ouves. Favoritas e ouvidas ficam só no aparelho.
- Se um endereço falhar, a app tenta os outros da mesma rádio e depois procura no Radio Browser; se a emissão cair, volta a ligar.
- **Com o GPS**: enquanto o Rumo (ou outro GPS) fala, a rádio baixa e depois sobe sozinha; numa chamada cala-se e retoma. No Android trata disso o serviço do APK;
  no iPhone é o iOS que decide, com `navigator.audioSession`.
- O browser e o iPhone recusam emissões `http`. O APK toca-as e mostra mais algumas regionais.
- **APK**: código em [`android/radio`](android/radio), cria-se com `android/criar.sh saida.apk radio`. Precisa sempre da mesma chave (`sintonia-chave.p12`): sem ela, uma versão nova
  só instala depois de apagar a antiga. A chave nunca vai para o repositório. O que muda no site chega ao APK sem instalar outra vez.
- Ao mudar ficheiros, sobe a versão em [`docs/radio/sw.js`](docs/radio/sw.js) e em `VERSAO`, em [`docs/radio/radio.js`](docs/radio/radio.js).

## Contas e código da casa

- Cada pessoa entra com **nome de utilizador e PIN de 6 números**. Por trás é uma conta de e-mail do
  Firebase Authentication com um endereço interno (`<utilizador>@casa-martins.invalid`, que não recebe e-mails).
- **Mudar o PIN:** ⚙️ → Conta → **Mudar PIN**.
- **Face ID:** ⚙️ → Conta → **Face ID** (em cada telemóvel). Usa uma chave do próprio iPhone (WebAuthn) para pedir o Face ID ao abrir a app ou ao voltar depois de 3 minutos; "Entrar com o PIN" termina a sessão para entrar de novo.
- **Esqueceu-se do PIN:** no GitHub, **Actions → Repor PIN → Run workflow**, escreve o nome de utilizador e toca em
  **Run workflow**. É gerado um PIN temporário que chega **por notificação** aos telemóveis da casa (só a quem tem as
  notificações ativas). O PIN nunca aparece nos registos do Actions, que são públicos. Depois entra-se com ele e muda-se na ⚙️.
- **Anexos (PDF e fotografias)** no Carro, nos Documentos e na Saúde: ficam no Firestore em `households/{código}/files`,
  em partes de ~900 KB (o plano grátis já não inclui Cloud Storage). Só se descarregam quando se abrem. PDFs até 5 MB;
  as fotografias são reduzidas no telemóvel. Precisa das regras atuais de [`firestore.rules`](firestore.rules) (com `files`), que o workflow **Publicar regras** publica sozinho sempre que o ficheiro muda.
- **Cópia de segurança:** ⚙️ → **Cópia de segurança → Exportar** guarda um ficheiro com tudo (tem dados pessoais:
  guarda-o no iCloud e não o partilhes). **Repor** volta a pôr o que estava na cópia (o que foi criado depois fica).
- Ao **criar a conta** escreve-se logo o nome e o **código da casa** (quem ainda não tem casa deixa vazio e cria-a a seguir);
  o código fica guardado na conta
  (`users/{uid}`), por isso noutro telemóvel basta entrar com a conta.
- Sessões anónimas de versões anteriores passam a conta sem perder nada (o utilizador mantém-se).
- Para isto funcionar: **Authentication → Método de login → E-mail/senha → Ativar** e as regras de
  [`firestore.rules`](firestore.rules) publicadas no Firestore.

## Como funciona o "código da casa"

- Cada telemóvel entra no Firebase com **autenticação anónima** (sem email nem palavra-passe).
- O primeiro telemóvel toca em **Criar casa nova** e recebe um código como `ZX5Y-QEFE-NURZ`.
  O que já estiver guardado nesse telemóvel passa para a casa.
- No segundo telemóvel escreve-se esse código uma vez e toca-se em **Entrar**.
- Os dados ficam em `households/{código}/items`, `.../bills` e `.../events`, com os mesmos campos de antes.
- As regras do Firestore só deixam ler e escrever a quem se registou nessa casa com o código.
  Não é possível listar casas, por isso o código funciona como uma chave: **não o publiques**.
  Com 12 caracteres aleatórios é impossível de adivinhar.

---

## Passo a passo (o que tens de fazer manualmente)

Só precisas do browser e da tua conta Google. Não é preciso instalar nada no computador.

### 1. Criar o projeto no Firebase

1. Abre <https://console.firebase.google.com> e toca em **Criar um projeto**.
2. Nome: por exemplo `casa-martins`.
3. O Google Analytics não é preciso: podes desativá-lo.
4. O projeto fica no plano **Spark (gratuito)**. Não mudes de plano nem associes cartão.

### 2. Registar a app Web e copiar a configuração

1. Na página inicial do projeto, toca no ícone **`</>`** (Web).
2. Alcunha: `Casa`. **Não** marques o Firebase Hosting. Toca em **Registar app**.
3. Aparece um bloco `const firebaseConfig = { ... }`. Copia esses valores para
   [`docs/firebase-config.js`](docs/firebase-config.js) (`apiKey`, `authDomain`, `projectId`, `storageBucket`,
   `messagingSenderId`, `appId`). No GitHub, abre o ficheiro e usa o lápis ✏️ para o editar.
   Estes valores não são secretos; quem protege os dados são as regras do Firestore.

### 3. Ativar a autenticação anónima

1. Menu **Criação → Authentication → Começar**.
2. Separador **Método de início de sessão → Anónimo → Ativar → Guardar**.
3. Separador **Definições → Domínios autorizados → Adicionar domínio**: `luis331martins-cyber.github.io`.

### 4. Criar a base de dados Firestore e publicar as regras

1. Menu **Criação → Firestore Database → Criar base de dados**.
2. Edição **Standard**, localização **`europe-west1` (Bélgica)** (ou outra na Europa).
3. Começa em **modo de produção**.
4. Separador **Regras**: apaga o que lá está, cola todo o conteúdo de [`firestore.rules`](firestore.rules)
   e toca em **Publicar**.

### 5. Ativar o Cloud Messaging (notificações)

1. Engrenagem ⚙️ → **Definições do projeto → Cloud Messaging**.
2. Confirma que a **API Firebase Cloud Messaging (V1)** está **Ativada**.
3. Em baixo, **Configuração Web → Certificados push da Web → Gerar par de chaves**.
4. Copia a chave (começa por `B...`) para `self.FIREBASE_VAPID_KEY` em [`docs/firebase-config.js`](docs/firebase-config.js).

### 6. Dar ao GitHub a chave para enviar notificações

O GitHub precisa de uma chave da conta de serviço do Firebase para ler a agenda, as contas e as validades, e para
enviar as notificações.

1. Firebase: engrenagem ⚙️ → **Definições do projeto → Contas de serviço → Gerar nova chave privada → Gerar chave**.
   Descarrega um ficheiro `.json`. **Esta chave é secreta**: dá acesso total ao projeto. Não a envies a ninguém
   nem a ponhas no código.
2. GitHub: no repositório, **Settings → Secrets and variables → Actions → New repository secret**.
   - Name: `FIREBASE_SERVICE_ACCOUNT`
   - Secret: abre o ficheiro `.json` num editor de texto, copia **todo** o conteúdo e cola aqui.
   - **Add secret**.
3. Apaga o ficheiro `.json` do computador.

Os segredos do GitHub ficam encriptados e não aparecem a ninguém, mesmo com o repositório público.

### 7. Publicar a app no GitHub Pages

1. O GitHub Pages grátis só funciona em repositórios **públicos**: **Settings → General → Danger Zone →
   Change visibility → Public**. Não há nada secreto no repositório: os dados estão no Firebase, a chave está nos
   segredos e o código da casa não fica no GitHub.
2. **Settings → Pages → Build and deployment → Source: Deploy from a branch →
   Branch: `claude/app-casa-firebase-pwa-y2ehpo`, pasta `/docs` → Save**.
3. Ao fim de 1–2 minutos a app fica em **<https://luis331martins-cyber.github.io/Casa-Martins/>**.
4. Separador **Actions**: se aparecer um aviso, toca em **I understand my workflows, go ahead and enable them**.
   Para testar já, abre **Notificações → Run workflow**. Deve ficar com um visto verde ✅.

Sempre que mudares `docs/firebase-config.js` ou outro ficheiro da app, sobe a versão em
[`docs/sw.js`](docs/sw.js) (`casa-v1` → `casa-v2`) para os telemóveis irem buscar a versão nova.

### 8. Instalar nos dois iPhones

**No teu telemóvel**

1. Abre <https://luis331martins-cyber.github.io/Casa-Martins/> no **Safari**.
2. **Partilhar** (quadrado com a seta) → **Adicionar ao ecrã principal** → **Adicionar**.
3. Abre a app **pelo ícone "Casa"** no ecrã principal.
4. Toca em **Criar casa nova**. Aparece o código no ecrã **⚙️ Esta casa** (botão ⚙️ no canto do Início). Toca em **Partilhar** para o enviar à tua esposa.
5. Em **Notificações**, toca em **Ativar** e aceita.

**No telemóvel da tua esposa**

1. Os mesmos passos 1 a 3.
2. Escreve o código da casa e toca em **Entrar** (maiúsculas, espaços e traços não importam).
3. Em **Notificações**, toca em **Ativar** e aceita.

---

## Notificações

O GitHub Actions corre [`notificacoes/index.js`](notificacoes/index.js) de 15 em 15 minutos e decide o que enviar:

| Quando | O quê |
|---|---|
| A partir das 9h, **numa só notificação "Bom dia"** | **Contas a pagar**: atrasadas, a vencer hoje e nos próximos 3 dias (as que ainda não estão marcadas como pagas) |
| Cerca de 1 hora depois de uma marcação (sem hora: às 20h) | **✅ Já está feito?** — toca para confirmar na app |
| No dia de um débito direto ou entrada automática, às 18h | **🏦 Saiu da conta? / 💶 Entrou?** — toca para confirmar na app |
| A partir das 9h, no "Bom dia" | **✅ Por confirmar**: débitos diretos e entradas automáticas que já passaram e marcações dos últimos 7 dias ainda sem confirmação |
| A partir das 9h, no "Bom dia" | **✈️ Viagens**: uma semana antes e na véspera, com o que falta arrumar na mala |
| A partir das 9h, no "Bom dia" | **🎂 Aniversários**: 7 dias antes, na véspera e no dia |
| A partir das 9h, no "Bom dia" | **📟 Dar a contagem** (água, luz, gás…): nos 3 dias antes do dia limite e no próprio dia, até a marcares como dada (em Contas → editar a despesa → "Dar a contagem até ao dia") |
| A partir das 9h, uma vez por dia | **Validades a terminar**: produtos que terminam nos próximos 3 dias ou já passaram do prazo |
| A partir das 9h, uma vez por dia | **Resumo**: marcações de hoje e de amanhã e quantos produtos há para comprar |
| Cerca de 1 hora antes | **Lembrete** de cada marcação com hora |
| Até ~15 min depois de alguém marcar algo | **Nova marcação** no outro telemóvel (quem marcou não recebe) |
| A partir das 9h, uma vez por dia | **Prazos**: seguro, inspeção, IUC e revisão do carro (30, 7 e 1 dia antes), validade dos documentos (90, 30 e 7 dias antes) e dos cartões (30 e 7 dias antes) |
| Até ~15 min depois de alguém juntar algo | **🏠 Bianca juntou**: contas, medicamentos, consultas, documentos, carro, créditos, pratos, plano, vídeos e produtos que entram nas compras (quem juntou não recebe) |
| Até ~15 min depois de uma mensagem | **💬 Mensagem** do chat da casa no outro telemóvel (quem escreveu não recebe) |

Se não houver nada para dizer, a notificação desse tipo não é enviada.
Tocar numa notificação abre a app no separador certo (Contas, Despensa, Calendário, Compras ou Mensagens).

### Limites do GitHub Actions

- O GitHub não garante a hora exata: com muito movimento, uma execução pode atrasar alguns minutos ou falhar.
  O resumo das 9h pode chegar às 9h10 ou 9h20; se a execução das 9h falhar, sai na seguinte (até às 21h).
- Os lembretes saem entre ~60 e ~75 minutos antes da marcação.
- Em repositórios públicos, o GitHub desliga os agendamentos quando não há alterações há 60 dias. Para isso não
  acontecer, se passarem 45 dias sem alterações o próprio workflow grava a data em `.github/ativo.txt`. Se mesmo assim
  for desligado, recebes um email do GitHub e voltas a ligá-lo em **Actions → Notificações → Enable workflow**.
- Os registos do Actions são públicos, por isso o script não escreve neles o código da casa nem o conteúdo das notificações.

### Limites do iPhone

- **iOS/iPadOS 16.4 ou mais recente.** Em versões anteriores, as apps Web não recebem notificações.
- **Só com a app no ecrã principal.** No separador normal do Safari não há notificações; a app avisa disso no ecrã
  **⚙️ Esta casa**. Usa o Safari para a adicionar.
- **A permissão só pode ser pedida depois de um toque** (por isso há o botão **Ativar**). Se tocares em "Não permitir",
  só se volta a ativar em **Definições → Notificações → Casa**.
- **Cada telemóvel ativa as suas.** O código da casa partilha os dados, não as notificações.
- **Se apagares a app do ecrã principal**, perdes o registo de notificações e os dados guardados nesse telemóvel
  (os da casa continuam no Firebase): volta a adicioná-la e a escrever o código.
- **Não há sons personalizados** e as notificações podem chegar com atraso se o telemóvel estiver em poupança de
  energia ou em modo Foco.
- As notificações chegam mesmo com a app fechada, mas o telemóvel precisa de internet para as receber.

## Funcionamento sem rede

- A app fica guardada no telemóvel pelo service worker e abre mesmo sem internet.
- O Firestore guarda uma cópia dos dados no telemóvel. O que mudares sem rede aparece logo e é enviado quando a ligação voltar.
- Para entrar numa casa pela primeira vez é preciso internet.

## Usar sem Firebase

Enquanto `apiKey` estiver vazio em `docs/firebase-config.js`, a app funciona como antes: tudo guardado só neste aparelho
(localStorage). Também é possível escolher **Usar só neste aparelho** no ecrã do código e partilhar mais tarde.

## Sair de uma casa

**⚙️ (no Início) → Sair desta casa neste telemóvel.** O telemóvel deixa de ter acesso e de receber notificações.
Os dados continuam no Firebase para quem tem o código.

## Para programadores (opcional)

`firebase.json` e `.firebaserc` permitem publicar as regras pela linha de comandos
(`firebase deploy --only firestore:rules`) e testar com os emuladores (`firebase emulators:start`).
Com `self.FIREBASE_EMULATORS = true` em `docs/firebase-config.js`, a app liga-se aos emuladores locais.

## Créditos das imagens

Os ícones 3D do Início (`docs/icons/3d/`) são do [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) da Microsoft (licença MIT), copiados do pacote `@lobehub/fluent-emoji-3d@1.1.0`. Em ⚙️ → Estilo dos ícones também se pode escolher o estilo "iPhone" (símbolo branco sobre cor viva).
