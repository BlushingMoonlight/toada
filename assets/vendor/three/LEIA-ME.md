# O Three.js do site (assets/vendor/three)

O que é: o motor do 3D da página inicial (o Pulso, DEC-290 do `toada-sistema`). Fica copiado aqui, servido pelo
próprio site: nada vem de CDN nem de outro endereço. Só a página inicial carrega, e só no aparelho que aguenta o 3D
(`assets/site/pulso.js`); a versão leve, o "Reduzir movimento" e quem está sem JavaScript nunca baixam este arquivo.

| Arquivo | De onde vem | Licença |
| --- | --- | --- |
| `three-toada.min.js` | `three` 0.187.0 no npm, montado só com as peças que o site usa (`entrada.mjs`) pelo `esbuild` 0.25.0, minificado, sem mudança no código | MIT (`LICENSE.txt`; o aviso também fica no topo do arquivo) |
| `entrada.mjs` | a lista das peças do Three.js que o site usa | — |

- Peso: cerca de 535 KB, 133 KB comprimido (o Pages entrega comprimido). O Three.js inteiro tem 2,1 MB.
- SHA-256 de conferência: `three-toada.min.js` `0d759c54946a85c0d458fe86d08c6e8c04f181963878dd6002e26cb43b73284d`.
- Para trocar de versão ou acrescentar uma peça: numa pasta de fora do repositório,
  `npm i three@X esbuild@0.25.0`, copie a `entrada.mjs` e rode
  `npx esbuild entrada.mjs --bundle --minify --format=esm --legal-comments=inline --outfile=three-toada.min.js`;
  copie o arquivo e a licença, troque a versão e o SHA-256 aqui e teste no iPhone.
