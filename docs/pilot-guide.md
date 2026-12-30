# Guia de piloto: teia em um ambiente real

Como rodar o teia por uma ou duas semanas em um cluster Kubernetes de verdade, antes da primeira release: instalar,
conferir se ele diz a verdade, mostrar às pessoas certas e remover. Os detalhes de cada passo estão em
[kubernetes.md](kubernetes.md).

O piloto usa a **página do próprio teia**. O plugin do Grafana ainda não tem assinatura pública, então fica de fora.

## 1. Combinar antes

Leve estas respostas para quem cuida do ambiente:

| Pergunta | Resposta |
|---|---|
| O que ele instala? | Um pod, sem agente, sidecar, CRD ou operador |
| O que ele lê no cluster? | Nomes, labels, imagens, donos e IPs de pods, Services e namespaces |
| O que ele não consegue ler? | Secrets e logs de pods. Também não executa comandos nem altera nada no cluster |
| Há algo a saber sobre a permissão de listar pods? | Ela devolve o pod inteiro, inclusive variáveis de ambiente escritas em texto. O teia não usa essas variáveis, mas a conta de serviço tem esse acesso |
| O que ele consulta? | Prometheus, Tempo, Loki e o que mais for configurado, só com leitura |
| Ele manda dados para fora? | Só se alguém configurar um webhook em `notify`. No piloto, deixe sem |
| O que é sensível nele? | O mapa mostra os nomes dos serviços e quem chama quem. Trate como documento interno |

Combine também:

- quem aprova e quem acompanha pelo lado do ambiente;
- um ambiente para começar, de preferência homologação **com tráfego**, porque sem tráfego o mapa fica quase vazio;
- a data de remoção;
- duas ou três jornadas que importam, como "checkout" ou "login", e quem responde por elas.

**Nada do ambiente vai para um repositório público:** nem nomes, endereços, valores do Helm, imagens de tela ou JSON.

## 2. Gerar a imagem

Ainda não há imagem publicada. Gere uma do código e guarde no registro de quem vai rodar. Anote o commit.

```sh
git clone https://github.com/nilum-br/teia && cd teia
git rev-parse --short HEAD
docker build --build-arg VERSION=pilot-1 -t registry.example.com/platform/teia:pilot-1 .
docker push registry.example.com/platform/teia:pilot-1
```

## 3. Instalar

Confira o contexto antes: `kubectl config current-context`.

```sh
kubectl create namespace teia
kubectl -n teia create secret generic teia-auth --from-literal=token="$(openssl rand -hex 32)"
```

```yaml
# pilot-values.yaml: guarde fora de repositório público
image:
  repository: registry.example.com/platform/teia
  tag: pilot-1
auth:
  existingSecret: teia-auth
persistence:
  enabled: true        # guarda o histórico, para comparar com dias atrás
config:
  interval: 60s        # metade das consultas do padrão, para começar com calma
  sources:
    kubernetes:
      namespaces: [loja]   # os namespaces das aplicações do piloto
```

Escolha os namespaces: sem isso, o teia lê quase todos, e ferramentas como Istio e Argo CD, que também usam a label
`app.kubernetes.io/part-of`, podem aparecer como se fossem jornadas. Quem tem tráfego medido entra no mapa mesmo fora da lista.

Sem Ingress no piloto: o acesso é por `port-forward`, para quem já tem acesso ao cluster.

```sh
helm install teia ./charts/teia -n teia -f pilot-values.yaml
helm test teia -n teia
kubectl -n teia port-forward svc/teia 8480:8080
```

O `helm test` usa a imagem `busybox`. Se o cluster só puxa de um registro interno, mude `test.image`.

Abra `http://localhost:8480/?token=<token>` uma vez. Depois use:

- `http://localhost:8480/` para o mapa;
- `http://localhost:8480/answer.html` para as [jornadas em palavras](answer.md).

O token dá acesso ao mapa inteiro: passe por um cofre de senhas, não por chat.

## 4. Ligar os sinais

Pergunte ao teia o que os sistemas de lá oferecem. Ele só consulta e sugere a configuração:

```sh
kubectl -n teia exec deploy/teia -- teia detect --kubernetes \
  --prometheus http://prometheus-operated.monitoring:9090 --tempo http://tempo.monitoring:3200 \
  --loki http://loki.monitoring:3100
```

Se o Tempo ou o Loki responder 401, ele provavelmente separa os dados por cliente (tenant). Peça o nome a quem cuida
dele e acrescente `--tempo-header "X-Scope-OrgID: nome"` ou `--loki-header "X-Scope-OrgID: nome"`.

**Loki:** o teia precisa de um log de acesso com o IP de quem chamou, e a consulta sugerida é só um começo. Ajuste ao
formato do log de lá e tire as verificações de saúde do Kubernetes, por exemplo com `| path !~ "/healthz|/readyz"`. Sem
isso, elas aparecem como um cliente desconhecido que chama tudo. Veja
[Access logs in Loki](sources.md#access-logs-in-loki).

Copie o que funcionou para `config.sources`, uma fonte por vez, e rode
`helm upgrade teia ./charts/teia -n teia -f pilot-values.yaml`. Depois de cada uma, veja a aba **Sources** e pergunte
a quem cuida do Prometheus se a carga mudou. Se pesar, aumente `interval`.

Para as telas fazerem sentido a um gestor, os serviços precisam dizer de que jornada e de que time são. Se já existe
uma label como `app.kubernetes.io/part-of`, o teia usa. Outra label serve com `?journeyKey=nome-da-label` no endereço.
Veja [journeys.md](journeys.md). O time vem da label `team`.

Com **Istio sem sidecar (ambient)**, só há erro e latência onde existe um waypoint. Sem ele, o Istio informa conexões:
o teia desenha as chamadas, mas diz "cannot tell" em vez de dizer se a jornada funciona.

## 5. Conferir se ele diz a verdade

Faça **antes** de mostrar a um gestor. Sente com alguém que conhece bem o ambiente e escolha uma jornada:

| Confira | Certo quando |
|---|---|
| Serviços | Os que a pessoa lembra estão no mapa, sem duplicados nem nomes estranhos |
| Chamadas | Cinco chamadas conhecidas existem, na direção certa |
| Números | Tráfego, erro e p95 de dois serviços batem com o painel que o time já usa, na mesma janela |
| Um problema conhecido | Um serviço que o time sabe que é lento ou falha aparece assim |
| O que ele não vê | Os pontos cegos fazem sentido, e nada que ninguém mede aparece como saudável |

Anote cada diferença com o que era esperado. Um número errado pesa mais do que uma tela bonita: se dois não baterem,
pare e descubra por quê.

## 6. Mostrar às pessoas

Uma pessoa por vez, sem explicar a tela antes. Peça que pense em voz alta.

| Quem | Comece em | Pergunte |
|---|---|---|
| CTO | `answer.html` | "Está tudo bem? O que você perguntaria, e a quem?" |
| Gestor | `answer.html`, depois **By team** | "Quem precisa agir, e sobre o quê?" |
| Tech lead | o mapa | "O que quebra se este serviço cair? Que chamada ninguém tinha declarado?" |

Para todos: "o que esta página **não** te diz?" e "você abriria de novo amanhã? Por quê?". O roteiro com critérios de
sucesso, sobre dados inventados, está em [usability-levels.md](usability-levels.md).

## 7. Anotar

Guarde junto de quem contratou o piloto, não no repositório do teia:

- commit, datas, ambiente e quantidade de serviços e chamadas;
- o que não bateu no passo 5;
- as frases das pessoas, com as palavras delas, e o papel de cada uma;
- memória e CPU do pod, e se alguém notou carga nas fontes;
- **o que alguém fez por causa do teia:** um problema achado, uma chamada declarada, um dono definido.

O piloto valeu se o mapa bateu com a realidade no passo 5 e se alguém fez algo por causa dele. Esse critério é uma
proposta nossa, não um padrão.

Achou um defeito? Abra uma issue refeita com nomes inventados.

## 8. Remover

O histórico fica em um volume que o Helm **mantém de propósito**, e o Secret foi criado à mão. Se o namespace `teia`
foi criado só para o piloto, apague tudo:

```sh
kubectl -n teia get all,pvc,secret      # confira que só há teia aqui
helm uninstall teia -n teia
kubectl delete namespace teia           # apaga também o volume do histórico e o token
kubectl get clusterrole,clusterrolebinding | grep teia   # não deve listar nada
```

Se a classe de armazenamento usa `Retain`, o disco continua existindo depois disso: peça a remoção a quem cuida dele.
Apague também a imagem do registro e as telas salvas.

## O que já foi testado neste guia

- **Testado** do passo 2 ao 4 e no 8, em clusters descartáveis de um nó (k3s, Kubernetes 1.37, Helm 4.3.1), com três
  serviços de exemplo e um Prometheus: imagem, instalação, `helm test`, `port-forward`, token, permissões, `detect`,
  histórico e remoção.
- **Testado com Istio 1.32.2 de verdade:** com sidecar, e sem sidecar (ambient) com e sem waypoint. Chamadas e erros
  bateram com o Prometheus; a latência apareceu, mas não foi comparada.
- **Testado com Tempo 3.1.2 e Loki 3.7.11 de verdade**, em um cluster kind, os dois com tenant obrigatório e os logs
  coletados dos pods pelo Alloy: chamadas, tráfego e erros bateram com o log, e um serviço sem rastreamento apareceu
  só pelo log. Também: pod recriado, tráfego parado, Tempo
  ou Loki fora do ar, tenant errado e uma NetworkPolicy que limita o que o teia alcança. A latência não foi comparada.
- **Não testado:** envio a um registro (a imagem foi carregada direto no nó), Linkerd, um cluster com muitos serviços e
  um ambiente de cliente.
