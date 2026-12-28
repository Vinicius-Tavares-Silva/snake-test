# Cobrinha 3D

Jogo da cobrinha em 3D feito com [Three.js](https://threejs.org) e [Vite](https://vite.dev). Só front-end.

## Rodar

```bash
npm install
npm run dev
```

`npm test` roda os testes das regras e `npm run build` gera o site estático em `dist/`.

## Controles

- **Teclado:** setas ou WASD para virar; espaço, P ou Esc para pausar.
- **Toque:** deslize o dedo na direção desejada.

Cada maçã vale 1 ponto. A cada cinco aparece uma dourada, que vale 3.

## Publicar na Vercel

Importe o repositório em [vercel.com/new](https://vercel.com/new). O Vite é detectado sozinho e não há variáveis de ambiente.

## Código

- `src/game.js`: regras, sem renderização
- `src/scene.js`: cena Three.js
- `src/main.js`: loop, controles e interface
- `src/audio.js`: efeitos sonoros sintetizados
