# Céu no bolso

Aponte o iPhone para o céu e veja quais planetas, estrelas e constelações estão naquela direção. Sem câmera, sem conta, sem App Store. Depois da primeira abertura funciona sem internet, e a localização não sai do aparelho. Quando há conexão, o celular baixa dois arquivos públicos de órbitas para mostrar satélites e cometas.

## Instalar no iPhone

1. Abra a página no Safari.
2. Toque em Compartilhar e depois em Adicionar à Tela de Início.
3. Abra pelo ícone, toque em **Abrir o céu** e permita movimento e localização.
4. Deite o celular um instante para a bússola achar o norte. Depois erga e aponte.

Se a direção parecer errada, toque em **Alinhar** e centralize a Lua ou um planeta que você está vendo.

### Widget (app gratuito Scriptable)

1. Instale o Scriptable pela App Store.
2. Copie todo o conteúdo de [`widget/ceu-no-bolso.js`](widget/ceu-no-bolso.js), crie um script novo no Scriptable e cole.
3. Rode uma vez e permita a localização.
4. Na tela de início, adicione um widget do Scriptable (pequeno ou médio), segure nele, toque em Editar Widget e escolha o script.

## O que tem

- Sol, Lua com a fase e os planetas, com posição, brilho, distância e hora de nascer e se pôr.
- 8.920 estrelas até magnitude 6,5, as 88 constelações, a Via Láctea e 158 aglomerados, nebulosas e galáxias.
- Chuvas de meteoros, só no período em que estão ativas.
- Estação Espacial, satélites brilhantes com a próxima passagem visível, e cometas ao alcance de binóculo. Somem quando os dados ficam velhos.
- Catálogo com busca, filtro "visível agora" e a seta "Onde está?".

## Precisão

| Conferência | Fonte | Maior erro |
| --- | --- | --- |
| Sol, Lua e 7 planetas, 3 cidades, 4 datas | JPL Horizons | 0,02° |
| 57 estrelas, 3 cidades, 4 datas | Observatório Naval dos EUA | 0,03° |
| Declinação magnética, 100 pontos | Valores de teste do WMM2025 | 0,005° |
| Estação Espacial, 3 cidades, até 2 dias depois dos dados | JPL Horizons | 0,006° |
| 4 cometas, até 45 dias | JPL Horizons | 0,002° |

Isso mede a conta, não a bússola do celular, que costuma errar vários graus perto de metal e ímãs.

## Desenvolver

A pasta `docs/` é o site pronto: arquivos estáticos com caminhos relativos.

```sh
npm install
npm run montar     # refaz o modo offline e o widget; rode sempre que mudar docs/
npm test
npm run capturas   # abre num Chrome com tela de iPhone e grava capturas/
```

O endereço usado pelo widget fica em `scripts/pagina.txt`. O modelo magnético vale até o fim de 2029; depois, troque os coeficientes em `docs/js/wmm.js`.

## Créditos e licenças

- Estrelas: [HYG Database v4](https://github.com/astronexus/HYG-Database), astronexus, CC BY-SA 4.0. `docs/dados/estrelas.js` é uma adaptação sob a mesma licença.
- Céu profundo: [OpenNGC](https://github.com/mattiaverga/OpenNGC), Mattia Verga, CC BY-SA 4.0. `docs/dados/ceuprofundo.js` é uma adaptação sob a mesma licença.
- Linhas das constelações e Via Láctea: [d3-celestial](https://github.com/ofrohn/d3-celestial), © 2015 Olaf Frohn, BSD de 3 cláusulas.
- Cálculo dos astros: [Astronomy Engine](https://github.com/cosinekitty/astronomy), © 2019-2023 Don Cross, MIT.
- Norte magnético: [World Magnetic Model 2025](https://www.ncei.noaa.gov/products/world-magnetic-model), NOAA/NCEI e BGS, domínio público.
- Chuvas de meteoros: datas do calendário 2027 da [International Meteor Organization](https://www.imo.net).
- Satélites: órbitas do [CelesTrak](https://celestrak.org), baixadas no máximo a cada 6 horas; conta do [satellite.js](https://github.com/shashwatak/satellite-js), MIT.
- Cometas: órbitas do [IAU Minor Planet Center](https://www.minorplanetcenter.net), baixadas no máximo a cada 3 dias.

Textos completos em [`docs/LICENCAS.txt`](docs/LICENCAS.txt).
